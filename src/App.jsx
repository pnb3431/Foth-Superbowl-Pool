import { useState, useEffect, useMemo, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { getFirestore, doc, setDoc, onSnapshot, collection, updateDoc, writeBatch, getDocFromServer, getDocsFromServer, increment, disableNetwork, enableNetwork } from 'firebase/firestore';
import { CheckCircle, AlertTriangle, Info } from 'lucide-react';
import Header from './components/Header';
import GridPicker from './components/GridPicker';
import GridStatus from './components/GridStatus';
import PayCard from './components/PayCard';
import AdminPanel from './components/AdminPanel';
import SquareFinder from './components/SquareFinder';
import SquareGrid from './components/SquareGrid';
import Modals from './components/Modals';
import LoadingNotice from './components/LoadingNotice';
import YourSquares from './components/YourSquares';
import LiveBanner from './components/LiveBanner';
import PrintSheet from './components/PrintSheet';
import OwedModal from './components/OwedModal';
import TabCard from './components/TabCard';
import PaymentsModal from './components/PaymentsModal';
import { useLiveGame } from './hooks/useLiveGame';
import {
  PERIODS, PERIOD_LABELS, DEFAULT_GRIDS, emptyScores, shuffledNumbers, isRevealed, hasScore,
  computeResults, soldCount, personKey, cleanName, formatMoney, findLiveLeader, buildPeople, computeOwed
} from './utils/pool';
import { findSuperBowl, teamsFromEvent, finishedPeriodScores, scoresToWrite } from './utils/espn';
import { deviceTabs } from './utils/payments';
import { confirmedOnly } from './utils/confirmed';
import { teamInfo } from './utils/teams';

// --- Firebase Setup (same project and commissioner login as the Packer pool) ---
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const appId = 'foth-superbowl-pool';

// --- Firestore paths ---
const DATA = ['artifacts', appId, 'public', 'data'];
const globalConfigDoc = (name) => doc(db, ...DATA, 'config', name);
const yearConfigDoc = (year, name) => doc(db, ...DATA, 'years', year, 'config', name);
const gridsCollection = (year) => collection(db, ...DATA, 'years', year, 'grids');
const gridDoc = (year, gridId) => doc(db, ...DATA, 'years', year, 'grids', gridId);
const gridCollection = (year, gridId, coll) => collection(db, ...DATA, 'years', year, 'grids', gridId, coll);
// Payments read from the commissioner's Venmo and PayPal emails. Outside the public data:
// only the commissioner can read them (the server writes them).
const paymentsCollection = (year) => collection(db, 'artifacts', appId, 'private', 'data', 'years', year, 'payments');
const paymentDoc = (year, id) => doc(db, 'artifacts', appId, 'private', 'data', 'years', year, 'payments', id);
const gridItemDoc = (year, gridId, coll, id) => doc(db, ...DATA, 'years', year, 'grids', gridId, coll, String(id));

// Listens for data the page is built from, skipping answers the server hasn't confirmed
// (on a bad connection Firestore reports "nothing there", which would draw empty grids).
const listen = (what, ref, onData, onFail) => onSnapshot(ref, { includeMetadataChanges: true }, confirmedOnly(onData), (err) => {
  console.error(`Error fetching ${what}:`, err);
  onFail?.();
});

// How long to wait for the database before offering Try again.
const SLOW_AFTER_MS = 10000;
// One phone or computer can claim this many squares in each grid (the commissioner isn't
// limited). Keep in step with sbMaxClaims() in ~/foth-packer-pools/firestore.rules.
const MAX_CLAIMS_PER_VISITOR = 10;

const GRID_IDS = Object.keys(DEFAULT_GRIDS);
const DEFAULT_YEAR = '2027';
// ESPN's date for each Super Bowl, used to seed a new year. Editable in the admin panel.
const SUPER_BOWL_DATES = { 2027: '2027-02-14' };
const EMPTY = {};
const EMPTY_LIST = [];
const SAVED_CLAIMER = 'sb-pool-claimer';

const snapshotToMap = (snapshot) => {
  const data = {};
  snapshot.forEach(d => { data[d.id] = d.data(); });
  return data;
};

// Snapshot data is stored with the year it was loaded for, so data from a
// previous year is never shown (or acted on) after switching.
const forKey = (tagged, key, fallback) => (tagged.key === key ? tagged.value : fallback);
const untagged = { key: null, value: null };

const _initParams = new URLSearchParams(window.location.search);

// The people this phone or computer remembers ("Your squares"): names only, kept in the
// browser's own storage, never in the database.
const SAVED_PEOPLE = 'fothSuperBowlPool.me';
const MAX_SAVED_PEOPLE = 12;
const readSavedPeople = () => {
  try {
    const list = JSON.parse(localStorage.getItem(SAVED_PEOPLE));
    return Array.isArray(list) ? list.filter(p => p?.key && p?.name).slice(0, MAX_SAVED_PEOPLE) : [];
  } catch { return []; }
};

const readSavedClaimer = () => {
  try { return JSON.parse(localStorage.getItem(SAVED_CLAIMER)) || {}; } catch { return {}; }
};

// The squares claimed on this phone or computer, with the email typed for each, so the
// pay screen can show one total and code per email. Kept in the browser only.
const SAVED_CLAIMS = 'fothSuperBowlPool.claims';
const readSavedClaims = () => {
  try {
    const list = JSON.parse(localStorage.getItem(SAVED_CLAIMS));
    return Array.isArray(list) ? list.filter(c => c?.year && c?.gridId && c?.email) : [];
  } catch { return []; }
};

const TOAST_STYLES = {
  success: { className: 'bg-gold text-navy border-navy', Icon: CheckCircle },
  error: { className: 'bg-red-600 text-white border-red-900', Icon: AlertTriangle },
  info: { className: 'bg-navy text-white border-silver', Icon: Info }
};

const App = () => {
  const [user, setUser] = useState(null);
  const [authError, setAuthError] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState(null);
  const [paymentLinks, setPaymentLinks] = useState({ venmo: '', paypal: '', zelle: '' });
  const [gameSnap, setGameSnap] = useState(untagged);
  const [scoresSnap, setScoresSnap] = useState(untagged);
  const [gridsSnap, setGridsSnap] = useState(untagged);
  const [squaresSnap, setSquaresSnap] = useState({});
  const [contactsSnap, setContactsSnap] = useState({});
  const [claimCountsSnap, setClaimCountsSnap] = useState({});
  const [connectTry, setConnectTry] = useState(0);
  const [failedTry, setFailedTry] = useState(null);
  const [slowKey, setSlowKey] = useState(null);

  const [currentGridId, setCurrentGridId] = useState(GRID_IDS.includes(_initParams.get('grid')) ? _initParams.get('grid') : GRID_IDS[0]);
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [adminSquare, setAdminSquare] = useState(null);
  const [inspectedSquare, setInspectedSquare] = useState(null);
  const [finderQuery, setFinderQuery] = useState('');
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [showOwed, setShowOwed] = useState(false);
  const [savedPeople, setSavedPeople] = useState(readSavedPeople);
  const [savedClaims, setSavedClaims] = useState(readSavedClaims);
  const [paymentsSnap, setPaymentsSnap] = useState(untagged);
  const [showPayments, setShowPayments] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const seeded = useRef({});

  const activeYear = settings?.activeYear || DEFAULT_YEAR;
  const urlYear = _initParams.get('year');
  const year = urlYear && /^\d{4}$/.test(urlYear) ? urlYear : activeYear;
  const isLocked = year !== activeYear;

  const game = forKey(gameSnap, year, null);
  const scores = useMemo(() => {
    // Scores are written one field at a time, so fill in any periods not saved yet.
    const raw = forKey(scoresSnap, year, EMPTY);
    return Object.fromEntries(Object.entries(emptyScores()).map(([p, blank]) => [p, { ...blank, ...raw[p] }]));
  }, [scoresSnap, year]);
  const savedGrids = forKey(gridsSnap, year, null);
  const grids = useMemo(() => Object.fromEntries(GRID_IDS.map(id => [id, { ...DEFAULT_GRIDS[id], ...savedGrids?.[id] }])), [savedGrids]);
  const squaresByGrid = useMemo(() => Object.fromEntries(GRID_IDS.map(id => [id, forKey(squaresSnap[id] || untagged, year, EMPTY)])), [squaresSnap, year]);
  const contactsByGrid = useMemo(() => Object.fromEntries(GRID_IDS.map(id => [id, isAdmin ? forKey(contactsSnap[id] || untagged, year, EMPTY) : EMPTY])), [contactsSnap, year, isAdmin]);

  const grid = grids[currentGridId];
  const squares = squaresByGrid[currentGridId];
  const contacts = contactsByGrid[currentGridId];
  const revealed = isRevealed(grid);
  const topTeam = teamInfo(game?.top, 'top');
  const sideTeam = teamInfo(game?.side, 'side');

  // URL Sync — only pin the grid and year in the URL when they aren't the defaults.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (currentGridId !== GRID_IDS[0]) params.set('grid', currentGridId);
    else params.delete('grid');
    const searchString = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${searchString ? '?' + searchString : ''}`);
  }, [currentGridId]);

  // 1. Auth Initialization
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      if (u) {
        setUser(u);
        setIsAdmin(!u.isAnonymous);
        setLoading(false);
      } else {
        try {
          await signInAnonymously(auth);
        } catch (err) {
          console.error("Auth error:", err);
          setAuthError(true);
          setLoading(false);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  // 2. Global config (active year, payment links)
  useEffect(() => {
    if (!user) return;
    const failed = () => setFailedTry(connectTry);
    const unsubSettings = listen('settings', globalConfigDoc('settings'), (snap) => {
      setSettings(snap.exists() ? snap.data() : { activeYear: DEFAULT_YEAR });
    }, failed);
    const unsubPayment = onSnapshot(globalConfigDoc('payment'), (snap) => {
      if (snap.exists()) setPaymentLinks(snap.data());
    }, (err) => console.error("Error fetching payments:", err));
    return () => { unsubSettings(); unsubPayment(); };
  }, [user, connectTry]);

  // 3. Year data: game info, scores, grid settings
  useEffect(() => {
    if (!user || !settings) return;
    const failed = () => setFailedTry(connectTry);
    const unsubGame = listen('game', yearConfigDoc(year, 'game'), (snap) => {
      setGameSnap({ key: year, value: snap.exists() ? snap.data() : { date: SUPER_BOWL_DATES[year] || '', top: '', side: '' } });
    }, failed);

    const unsubScores = listen('scores', yearConfigDoc(year, 'scores'), (snap) => {
      setScoresSnap({ key: year, value: snap.exists() ? snap.data() : {} });
    }, failed);

    const unsubGrids = listen('grids', gridsCollection(year), (snapshot) => {
      setGridsSnap({ key: year, value: snapshotToMap(snapshot) });
    }, failed);

    return () => { unsubGame(); unsubScores(); unsubGrids(); };
  }, [user, settings, year, connectTry]);

  // 4. Squares for every grid (so the picker can show what's left and the finder can search them all)
  useEffect(() => {
    if (!user || !settings) return;
    const unsubs = GRID_IDS.map(id => listen(`${id} squares`, gridCollection(year, id, 'squares'), (snapshot) => {
      setSquaresSnap(prev => ({ ...prev, [id]: { key: year, value: snapshotToMap(snapshot) } }));
    }, () => setFailedTry(connectTry)));
    return () => unsubs.forEach(u => u());
  }, [user, settings, year, connectTry]);

  // 5. Participant emails — only the commissioner can read these.
  useEffect(() => {
    if (!isAdmin || !settings) return;
    const unsubs = GRID_IDS.map(id => listen(`${id} contacts`, gridCollection(year, id, 'contacts'), (snapshot) => {
      setContactsSnap(prev => ({ ...prev, [id]: { key: year, value: snapshotToMap(snapshot) } }));
    }));
    return () => unsubs.forEach(u => u());
  }, [isAdmin, settings, year, connectTry]);

  // 5a. Venmo and PayPal payments — only the commissioner can read these.
  useEffect(() => {
    if (!isAdmin || !settings) return;
    return onSnapshot(paymentsCollection(year), (snapshot) => {
      const list = [];
      snapshot.forEach(d => list.push({ id: d.id, ...d.data() }));
      setPaymentsSnap({ key: year, value: list });
    }, (err) => console.error('Error fetching payments:', err));
  }, [isAdmin, settings, year, connectTry]);

  // 5b. How many squares this visitor has claimed in each grid (see MAX_CLAIMS_PER_VISITOR).
  // The database rules keep the real count; this is only so the page can say why.
  const uid = user?.uid;
  useEffect(() => {
    if (!uid || isAdmin || !settings) return;
    const countKey = `${year}/${uid}`;
    const unsubs = GRID_IDS.map(id => onSnapshot(gridItemDoc(year, id, 'claimCounts', uid), (snap) => {
      setClaimCountsSnap(prev => ({ ...prev, [id]: { key: countKey, value: snap.exists() ? snap.data().count || 0 : 0 } }));
    }, (err) => console.error(`Error fetching ${id} claim count:`, err)));
    return () => unsubs.forEach(u => u());
  }, [uid, isAdmin, settings, year]);

  // 6. The commissioner's visit creates whatever the year still needs. Sign-ups only work once
  // the settings and grid documents exist (the security rules check them). This asks the
  // server directly: a listener can report a cached "missing" and never update.
  useEffect(() => {
    if (!isAdmin || !settings || isLocked || seeded.current[year]) return;
    seeded.current[year] = true;
    (async () => {
      const batch = writeBatch(db);
      let writes = 0;
      if (!(await getDocFromServer(globalConfigDoc('settings'))).exists()) {
        batch.set(globalConfigDoc('settings'), { activeYear: year }, { merge: true });
        writes++;
      }
      if (!(await getDocFromServer(yearConfigDoc(year, 'game'))).exists()) {
        batch.set(yearConfigDoc(year, 'game'), { date: SUPER_BOWL_DATES[year] || '', top: '', side: '' }, { merge: true });
        writes++;
      }
      const existingGrids = new Set((await getDocsFromServer(gridsCollection(year))).docs.map(d => d.id));
      GRID_IDS.filter(id => !existingGrids.has(id)).forEach(id => {
        batch.set(gridDoc(year, id), { ...DEFAULT_GRIDS[id], revealed: false }, { merge: true });
        writes++;
      });
      if (writes) {
        await batch.commit();
        console.info(`Set up ${writes} missing pool documents for ${year}.`);
      }
    })().catch(err => {
      console.error("Error setting up the pool:", err);
      seeded.current[year] = false;
    });
  }, [isAdmin, settings, year, isLocked]);

  // Until every piece has loaded from the server, a grid can't be told apart from an empty one.
  const boardReady = Boolean(settings) && gameSnap.key === year && scoresSnap.key === year && gridsSnap.key === year
    && GRID_IDS.every(id => squaresSnap[id]?.key === year);
  const waitKey = `${connectTry}/${year}`;
  const connectionTrouble = authError || failedTry === connectTry || slowKey === waitKey;

  useEffect(() => {
    if (boardReady) return;
    const timer = setTimeout(() => setSlowKey(waitKey), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [boardReady, waitKey]);

  const retryConnection = async () => {
    setAuthError(false);
    setConnectTry(n => n + 1);
    try {
      // Drops a stuck connection so the next one starts right away.
      await disableNetwork(db);
      await enableNetwork(db);
      if (!auth.currentUser) await signInAnonymously(auth);
    } catch (err) {
      console.error("Error reconnecting:", err);
      if (!auth.currentUser) setAuthError(true);
    }
  };

  const myClaims = isAdmin ? 0 : forKey(claimCountsSnap[currentGridId] || untagged, `${year}/${uid}`, 0);
  const atClaimLimit = !isAdmin && myClaims >= MAX_CLAIMS_PER_VISITOR;
  const claimLimitMessage = `You've claimed ${MAX_CLAIMS_PER_VISITOR} squares in ${grid.name} from this phone or computer. Ask the commissioner if you need more.`;

  const results = useMemo(() => computeResults(grid, scores, squares), [grid, scores, squares]);

  const gridSummaries = useMemo(() => Object.fromEntries(GRID_IDS.map(id => {
    const sold = soldCount(squaresByGrid[id]);
    return [id, { ...grids[id], id, sold, revealed: isRevealed(grids[id]) }];
  })), [grids, squaresByGrid]);

  // Everyone on the grids, by name, with their squares in every grid and what they've won.
  const people = useMemo(() => buildPeople(GRID_IDS, grids, scores, squaresByGrid), [grids, scores, squaresByGrid]);

  // "Find my squares": everyone whose name matches.
  const finderMatches = useMemo(() => {
    const query = personKey(finderQuery);
    if (query.length < 2) return [];
    return Object.values(people).filter(p => p.key.includes(query)).sort((a, b) => a.displayName.localeCompare(b.displayName)).slice(0, 6);
  }, [finderQuery, people]);

  // "Your squares": the people remembered on this device (shown even before they have a square).
  const myPeople = useMemo(
    () => savedPeople.map(saved => people[saved.key] || { key: saved.key, displayName: saved.name, squares: [], winnings: 0 }),
    [savedPeople, people]
  );

  const highlightedSquares = useMemo(() => new Set(
    [...finderMatches, ...myPeople].flatMap(p => p.squares.filter(s => s.gridId === currentGridId).map(s => s.squareId))
  ), [finderMatches, myPeople, currentGridId]);

  // Live score during the game, and the square that would win each grid if the period ended now.
  // Display only: nothing is saved, and the recorded score replaces it as soon as it is in.
  const live = useLiveGame(game, boardReady && !isLocked);
  const leaders = useMemo(
    () => Object.fromEntries(GRID_IDS.map(id => [id, findLiveLeader(grids[id], scores, squaresByGrid[id], live)])),
    [grids, scores, squaresByGrid, live]
  );

  const owed = useMemo(
    () => (isAdmin ? computeOwed(GRID_IDS, grids, scores, squaresByGrid, contactsByGrid) : null),
    [isAdmin, grids, scores, squaresByGrid, contactsByGrid]
  );

  // The pay screen: what this phone or computer claimed, one total and code per email.
  const myTabs = useMemo(
    () => (isAdmin ? [] : deviceTabs(savedClaims, year, GRID_IDS, grids, squaresByGrid)),
    [isAdmin, savedClaims, year, grids, squaresByGrid]
  );

  const payments = isAdmin ? forKey(paymentsSnap, year, EMPTY_LIST) : EMPTY_LIST;
  const paymentsWaiting = payments.filter(p => p.status === 'confirm' || p.status === 'unmatched').length;

  const showToast = (msg, tone = 'success') => {
    clearTimeout(toastTimer.current);
    setToast({ msg, tone });
    toastTimer.current = setTimeout(() => setToast(null), tone === 'error' ? 5000 : 3000);
  };

  // Runs a Firestore write and reports failures instead of leaving an unhandled rejection.
  const attempt = async (fn, errorMsg) => {
    try {
      await fn();
      return true;
    } catch (err) {
      console.error(err);
      showToast(errorMsg, 'error');
      return false;
    }
  };

  const savePeople = (list) => {
    setSavedPeople(list);
    try { localStorage.setItem(SAVED_PEOPLE, JSON.stringify(list)); } catch { /* private window */ }
  };

  const rememberPerson = (name, { quiet = false } = {}) => {
    const key = personKey(name);
    if (!key || savedPeople.some(p => p.key === key)) return;
    if (savedPeople.length >= MAX_SAVED_PEOPLE) {
      if (!quiet) showToast(`This phone or computer already remembers ${MAX_SAVED_PEOPLE} people. Remove one first.`, 'error');
      return;
    }
    savePeople([...savedPeople, { key, name: cleanName(name) }]);
    if (!quiet) showToast(`${cleanName(name)} added to your squares`);
  };

  const forgetPerson = (key) => savePeople(savedPeople.filter(p => p.key !== key));

  const copyText = async (text, doneMsg) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(doneMsg);
    } catch (err) {
      console.error('Failed to copy:', err);
      showToast("Couldn't copy to the clipboard", 'error');
    }
  };

  const selectGrid = (gridId) => {
    setCurrentGridId(gridId);
    setInspectedSquare(null);
  };

  const handleSquareClick = (squareId) => {
    const claimed = Boolean(squares[squareId]);
    if (isAdmin && claimed) return setAdminSquare(squareId);
    if (claimed || (revealed && !isAdmin)) return setInspectedSquare(prev => (prev === squareId ? null : squareId));
    if (isLocked) return;
    if (!savedGrids[currentGridId]) return showToast("Sign-ups for this grid aren't open yet. Check back soon!", 'info');
    if (atClaimLimit) return showToast(claimLimitMessage, 'error');
    setInspectedSquare(null);
    setSelectedSquare(squareId);
  };

  const handleAdminLogin = async (email, password) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
      setShowAdminLogin(false);
      showToast("Access Granted, Commissioner");
      return true;
    } catch (err) {
      console.error(err);
      showToast("Invalid Credentials", 'error');
      return false;
    }
  };

  // Signing out drops back to an anonymous session via onAuthStateChanged.
  const handleExitAdmin = () => attempt(async () => {
    await signOut(auth);
    showToast("Logged out of admin mode");
  }, "Error logging out.");

  const handleClaimSquare = async (name, email) => {
    const claimName = cleanName(name);
    const claimEmail = email.trim().toLowerCase();
    if (selectedSquare === null || !claimName || !claimEmail) return;
    if (isLocked) return showToast("This pool is closed.", 'error');
    if (revealed && !isAdmin) return showToast("Numbers are out, so this grid is closed.", 'error');
    const squareId = selectedSquare;
    if (squares[squareId]) return showToast("Someone just took that square!", 'error');
    if (atClaimLimit) return showToast(claimLimitMessage, 'error');
    const batch = writeBatch(db);
    // Each visitor's claims in a grid are counted, so one phone can't take the whole grid
    // (the database rules check the same count). The commissioner isn't limited.
    if (!isAdmin) batch.set(gridItemDoc(year, currentGridId, 'claimCounts', user.uid), { count: increment(1) }, { merge: true });
    batch.set(gridItemDoc(year, currentGridId, 'squares', squareId), {
      name: claimName,
      claimedBy: user.uid,
      timestamp: Date.now(),
      paid: false
    });
    // Email is stored separately so only the commissioner can read it.
    batch.set(gridItemDoc(year, currentGridId, 'contacts', squareId), { email: claimEmail, claimedBy: user.uid });
    // The grid shows the square as soon as the write starts; the server confirms it
    // (or the rules refuse it, e.g. someone else got there first) a moment later.
    const saving = batch.commit();
    setSelectedSquare(null);
    try { localStorage.setItem(SAVED_CLAIMER, JSON.stringify({ name: claimName, email: claimEmail })); } catch { /* private window */ }
    // Remember whoever was just signed up on this device (a family often claims several
    // names from one phone). Not for the commissioner, who claims for everybody.
    if (!isAdmin) rememberPerson(claimName, { quiet: true });
    try {
      await saving;
      // The commissioner claims for other people, so those aren't this device's to pay.
      if (!isAdmin) {
        const claims = [...readSavedClaims(), { year, gridId: currentGridId, squareId, email: claimEmail, uid: user.uid }].slice(-200);
        setSavedClaims(claims);
        try { localStorage.setItem(SAVED_CLAIMS, JSON.stringify(claims)); } catch { /* private window */ }
      }
      showToast(`Square #${squareId + 1} is yours!`);
    } catch (err) {
      console.error(err);
      showToast(err?.code === 'permission-denied'
        ? `Square #${squareId + 1} couldn't be claimed. Someone may have just taken it. Please pick another.`
        : "Couldn't claim that square. Please try again.", 'error');
    }
  };

  // --- Commissioner actions ---
  const updatePayment = (method) => {
    if (!isAdmin || adminSquare === null) return;
    const squareRef = gridItemDoc(year, currentGridId, 'squares', adminSquare);
    return attempt(async () => {
      if (method === 'unpaid') {
        await updateDoc(squareRef, { paid: false, paymentMethod: null });
        showToast("Marked as Unpaid");
      } else {
        await updateDoc(squareRef, { paid: true, paymentMethod: method });
        showToast(`Marked Paid via ${method}`);
      }
      setAdminSquare(null);
    }, "Error updating payment.");
  };

  const clearSquare = () => {
    if (!isAdmin || adminSquare === null) return;
    const name = squares[adminSquare]?.name || 'this person';
    if (!window.confirm(`Remove ${name} from square #${adminSquare + 1}? This can't be undone.`)) return;
    return attempt(async () => {
      const batch = writeBatch(db);
      batch.delete(gridItemDoc(year, currentGridId, 'squares', adminSquare));
      batch.delete(gridItemDoc(year, currentGridId, 'contacts', adminSquare));
      await batch.commit();
      showToast("Square has been cleared!");
      setAdminSquare(null);
    }, "Error clearing square.");
  };

  const updateSquareInfo = (name, email) => {
    if (!isAdmin || adminSquare === null) return;
    return attempt(async () => {
      const batch = writeBatch(db);
      batch.update(gridItemDoc(year, currentGridId, 'squares', adminSquare), { name: cleanName(name) });
      batch.set(gridItemDoc(year, currentGridId, 'contacts', adminSquare), { email: email.trim().toLowerCase() }, { merge: true });
      await batch.commit();
      showToast("Square info updated!");
    }, "Error updating square.");
  };

  const updateGridConfig = (field, val) => attempt(
    () => setDoc(gridDoc(year, currentGridId), { [field]: field === 'price' ? parseFloat(val) || 0 : val.trim() }, { merge: true }),
    "Error updating grid."
  );

  const updateGame = (fields) => attempt(
    () => setDoc(yearConfigDoc(year, 'game'), fields, { merge: true }),
    "Error updating the game."
  );

  const updatePaymentLink = (method, val) => attempt(
    () => setDoc(globalConfigDoc('payment'), { [method]: val.trim() }, { merge: true }),
    "Error updating payment link."
  );

  const anyScores = PERIODS.some(p => hasScore(scores[p].top) || hasScore(scores[p].side));

  // Numbers are locked once revealed. A mistaken reveal can be undone only until the first
  // score is in (the database rules enforce the same thing; keep the two in step).
  const canUnlock = revealed && !anyScores;

  const revealNumbers = () => {
    if (revealed) return;
    const sold = soldCount(squares);
    const unsoldNote = sold < 100 ? `Only ${sold} of 100 squares are sold, and if an unsold square wins, its money rolls to the next quarter. ` : '';
    if (!window.confirm(`Reveal ${grid.name}'s numbers? ${unsoldNote}Sign-ups close and the numbers are locked. You can unlock them only until the first score is in.`)) return;
    return attempt(async () => {
      // Numbers are drawn on the way out, never before: grid documents are readable by everyone.
      await setDoc(gridDoc(year, currentGridId), { revealed: true, numbers: shuffledNumbers() }, { merge: true });
      showToast(`${grid.name} numbers are out and locked!`);
    }, "Error revealing numbers.");
  };

  const unlockNumbers = () => {
    if (!canUnlock) return;
    if (!window.confirm(`Unlock ${grid.name}? Its numbers are thrown out and sign-ups reopen; a new set is drawn when you reveal again. Everyone may already have seen the current ones.`)) return;
    return attempt(async () => {
      await setDoc(gridDoc(year, currentGridId), { revealed: false, numbers: null }, { merge: true });
      showToast("Numbers unlocked and hidden");
    }, "Error unlocking numbers.");
  };

  // A score typed here is marked as hand-typed, so automatic scores won't change it.
  // Clearing both boxes of a period hands it back to automatic scores.
  const updateScore = (p, team, val) => {
    const other = scores[p][team === 'top' ? 'side' : 'top'];
    const manual = hasScore(val) || hasScore(other);
    return attempt(
      () => setDoc(yearConfigDoc(year, 'scores'), { [p]: { [team]: val, manual } }, { merge: true }),
      "Error saving score."
    );
  };

  const releaseScore = (p) => attempt(async () => {
    await setDoc(yearConfigDoc(year, 'scores'), { [p]: { manual: false } }, { merge: true });
    showToast("Automatic scores can update this one again. Press Sync ESPN to update it now.", 'info');
  }, "Error saving score.");

  const togglePaidOut = (p) => {
    const newStatus = !grid.paidOut?.[p];
    return attempt(async () => {
      await setDoc(gridDoc(year, currentGridId), { paidOut: { [p]: newStatus } }, { merge: true });
      showToast(`${grid.name} ${p === 'final' ? 'Final' : p.toUpperCase()} winner marked ${newStatus ? 'PAID' : 'UNPAID'}`);
    }, "Error updating payout.");
  };

  // Who Owes What: mark (or unmark) a list of wins paid, the same record as the Paid buttons.
  const setWinsPaidOut = (wins, paid) => attempt(async () => {
    const batch = writeBatch(db);
    wins.forEach(w => batch.set(gridDoc(year, w.gridId), { paidOut: { [w.period]: paid } }, { merge: true }));
    await batch.commit();
    showToast(paid ? 'Marked paid' : 'Marked unpaid');
  }, "Error updating payout.");

  // A payment with no code that fits one person: the commissioner's OK marks the squares paid.
  const confirmPayment = (payment) => attempt(async () => {
    const batch = writeBatch(db);
    payment.squares.forEach(s => batch.update(gridItemDoc(year, s.gridId, 'squares', s.squareId), { paid: true, paymentMethod: payment.method }));
    batch.update(paymentDoc(year, payment.id), { status: 'matched', settledAt: Date.now(), settledBy: 'commissioner' });
    await batch.commit();
    showToast(`${payment.tabName} marked paid via ${payment.method}`);
  }, "Error marking the payment.");

  const dismissPayment = (payment) => attempt(
    () => updateDoc(paymentDoc(year, payment.id), { status: 'dismissed', settledAt: Date.now(), settledBy: 'commissioner' }),
    "Error updating the payment."
  );

  const openOwed = () => {
    // On a bad connection the emails aren't in yet; the list would be wrong without them.
    if (!GRID_IDS.every(id => contactsSnap[id]?.key === year)) return showToast("Still loading. Try again in a moment.", 'info');
    setShowOwed(true);
  };

  const pullTeamsFromEspn = async () => {
    if (!game?.date) return showToast("Set the game date first.", 'error');
    try {
      showToast("Checking ESPN...", 'info');
      const found = await findSuperBowl(game.date);
      if (!found) return showToast(`ESPN has no Super Bowl on ${game.date}. Check the game date.`, 'error');
      const teams = teamsFromEvent(found);
      if (!teams.top && !teams.side) {
        await updateGame({ kickoff: teams.kickoff });
        return showToast("ESPN still lists both teams as TBD. Kickoff time saved.", 'info');
      }
      await updateGame({ kickoff: teams.kickoff, ...(teams.top ? { top: teams.top } : {}), ...(teams.side ? { side: teams.side } : {}) });
      showToast(`Teams set: ${teamInfo(teams.top, 'top').name} vs ${teamInfo(teams.side, 'side').name}`);
    } catch (e) {
      console.error(e);
      showToast("Couldn't reach ESPN.", 'error');
    }
  };

  const syncLiveScores = async () => {
    if (!game?.top || !game?.side) return showToast("Pick both teams first.", 'error');
    try {
      showToast("Fetching scores from ESPN...", 'info');
      const found = await findSuperBowl(game.date, game.top, game.side);
      if (!found) return showToast(`Couldn't find the game on ESPN for ${game.date}.`, 'error');
      // Only finished periods are written, so in-progress quarters aren't overwritten.
      const newScores = finishedPeriodScores(found, game.top, game.side);
      if (Object.keys(newScores).length === 0) {
        return showToast(found.comp.status?.type?.state === 'pre' ? "The game hasn't started yet." : "No completed quarters yet.", 'info');
      }
      // Scores typed by hand are left alone.
      const { write, kept } = scoresToWrite(scores, newScores);
      const keptNote = kept.length ? ` Kept your hand-typed ${kept.map(p => PERIOD_LABELS[p]).join(', ')}.` : '';
      if (Object.keys(write).length === 0) return showToast(kept.length ? `Nothing changed.${keptNote}` : "Scores are already up to date.", 'info');
      await setDoc(yearConfigDoc(year, 'scores'), write, { merge: true });
      showToast(`Scores synced!${keptNote}`);
    } catch (e) {
      console.error(e);
      showToast("Error syncing scores.", 'error');
    }
  };

  const copyEmails = async () => {
    try {
      // On a bad connection the list isn't in yet; don't report that as "no emails".
      if (!GRID_IDS.every(id => contactsSnap[id]?.key === year)) return showToast("Emails are still loading. Try again in a moment.", 'info');
      const emails = [...new Set(GRID_IDS.flatMap(id => Object.values(contactsByGrid[id]).map(c => c.email).filter(Boolean)))];
      if (emails.length === 0) return showToast("No emails yet!", 'info');
      await navigator.clipboard.writeText(emails.join(', '));
      showToast(`Copied ${emails.length} emails from all grids!`);
    } catch (err) {
      console.error('Failed to copy emails:', err);
      showToast("Failed to copy emails to clipboard", 'error');
    }
  };

  const startNextYear = () => {
    const next = String(Number(activeYear) + 1);
    if (!window.confirm(`Start a fresh pool for the ${next} Super Bowl? The ${activeYear} grids will be closed and everyone will see the new, empty ones.`)) return;
    return attempt(async () => {
      await setDoc(globalConfigDoc('settings'), { activeYear: next }, { merge: true });
      showToast(`The ${next} pool is open!`);
    }, "Error starting the new year.");
  };

  if (authError || loading || !boardReady || !game || !savedGrids) {
    return <LoadingNotice trouble={connectionTrouble} message="Super Bowl Pool Loading..." onRetry={retryConnection} />;
  }

  const toastStyle = toast && (TOAST_STYLES[toast.tone] || TOAST_STYLES.success);
  const paidCount = Object.values(squares).filter(s => s.paid).length;
  const signupsOpen = !revealed && !isLocked;

  return (
    <>
    <div className="min-h-screen text-slate-900 pb-24 font-sans selection:bg-gold selection:text-navy print:hidden">
      {toast && (
        <div role={toast.tone === 'error' ? 'alert' : 'status'} className={`fixed top-4 left-1/2 -translate-x-1/2 z-[300] w-[calc(100%-2rem)] max-w-md font-black px-5 py-4 rounded-2xl shadow-2xl flex items-center gap-3 border-2 uppercase italic tracking-tight text-sm ${toastStyle.className}`}>
          <toastStyle.Icon size={22} className="shrink-0" /> {toast.msg}
        </div>
      )}

      <Header
        year={year}
        game={game}
        topTeam={topTeam}
        sideTeam={sideTeam}
        isAdmin={isAdmin}
        onExitAdmin={handleExitAdmin}
        setShowAdminLogin={setShowAdminLogin}
      />

      <main className="max-w-5xl mx-auto px-4 mt-6 space-y-6">
        {isLocked && (
          <div className="bg-red-50 border-2 border-red-200 text-red-700 p-4 rounded-2xl text-center font-black uppercase tracking-widest text-sm">
            {year} pool — closed (read-only)
          </div>
        )}

        <YourSquares
          people={myPeople}
          grids={grids}
          gridIds={GRID_IDS}
          currentGridId={currentGridId}
          selectGrid={selectGrid}
          topTeam={topTeam}
          sideTeam={sideTeam}
          leaders={leaders}
          forgetPerson={forgetPerson}
        />

        <GridPicker grids={gridSummaries} currentGridId={currentGridId} selectGrid={selectGrid} />

        <LiveBanner live={live} leader={leaders[currentGridId]} grid={grid} topTeam={topTeam} sideTeam={sideTeam} />

        <GridStatus
          grid={grid}
          sold={soldCount(squares)}
          results={results}
          scores={scores}
          topTeam={topTeam}
          sideTeam={sideTeam}
          revealed={revealed}
        />

        {isAdmin && !isLocked && (
          <AdminPanel
            year={year}
            game={game}
            updateGame={updateGame}
            pullTeamsFromEspn={pullTeamsFromEspn}
            grid={grid}
            updateGridConfig={updateGridConfig}
            sold={soldCount(squares)}
            paidCount={paidCount}
            revealed={revealed}
            revealNumbers={revealNumbers}
            unlockNumbers={unlockNumbers}
            canUnlock={canUnlock}
            releaseScore={releaseScore}
            scores={scores}
            updateScore={updateScore}
            syncLiveScores={syncLiveScores}
            topTeam={topTeam}
            sideTeam={sideTeam}
            results={results}
            togglePaidOut={togglePaidOut}
            paymentLinks={paymentLinks}
            updatePaymentLink={updatePaymentLink}
            copyEmails={copyEmails}
            startNextYear={startNextYear}
            openOwed={openOwed}
            openPayments={() => setShowPayments(true)}
            paymentsWaiting={paymentsWaiting}
          />
        )}

        {myTabs.length > 0 && !isLocked
          ? <TabCard tabs={myTabs} grids={grids} gridIds={GRID_IDS} paymentLinks={paymentLinks} copyText={copyText} />
          : signupsOpen && <PayCard paymentLinks={paymentLinks} price={grid.price} />}

        <SquareFinder
          query={finderQuery}
          setQuery={setFinderQuery}
          matches={finderMatches}
          grids={grids}
          currentGridId={currentGridId}
          selectGrid={selectGrid}
          topTeam={topTeam}
          sideTeam={sideTeam}
          leaders={leaders}
          savedKeys={savedPeople.map(p => p.key)}
          rememberPerson={rememberPerson}
          canRemember
        />

        <SquareGrid
          grid={grid}
          squares={squares}
          revealed={revealed}
          signupsOpen={signupsOpen}
          isAdmin={isAdmin}
          isLocked={isLocked}
          scores={scores}
          results={results}
          topTeam={topTeam}
          sideTeam={sideTeam}
          onSquareClick={handleSquareClick}
          inspectedSquare={inspectedSquare}
          closeDetails={() => setInspectedSquare(null)}
          highlightedSquares={highlightedSquares}
          leader={leaders[currentGridId]}
          onPrint={() => window.print()}
        />

        <p className="text-center text-xs font-bold text-slate-500 px-4">
          On a full grid, Q1, Q2 and Q3 each pay {formatMoney(grid.price * 20)} and the Final pays {formatMoney(grid.price * 40)}. The Final includes overtime.
        </p>
      </main>

      <Modals
        showAdminLogin={showAdminLogin}
        setShowAdminLogin={setShowAdminLogin}
        handleAdminLogin={handleAdminLogin}
        selectedSquare={selectedSquare}
        setSelectedSquare={setSelectedSquare}
        grid={grid}
        handleClaimSquare={handleClaimSquare}
        savedClaimer={readSavedClaimer}
        adminSquare={adminSquare}
        setAdminSquare={setAdminSquare}
        squares={squares}
        contacts={contacts}
        updatePayment={updatePayment}
        clearSquare={clearSquare}
        updateSquareInfo={updateSquareInfo}
      />

      {showPayments && isAdmin && (
        <PaymentsModal payments={payments} grids={grids} gridIds={GRID_IDS} squaresByGrid={squaresByGrid} onClose={() => setShowPayments(false)} confirmPayment={confirmPayment} dismissPayment={dismissPayment} />
      )}

      {showOwed && isAdmin && owed && (
        <OwedModal owed={owed} grids={grids} gridIds={GRID_IDS} onClose={() => setShowOwed(false)} setWinsPaidOut={setWinsPaidOut} copyText={copyText} />
      )}
    </div>

    <PrintSheet year={year} grid={grid} squares={squares} revealed={revealed} scores={scores} results={results} topTeam={topTeam} sideTeam={sideTeam} />
    </>
  );
};

export default App;
