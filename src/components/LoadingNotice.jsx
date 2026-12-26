// Shown while waiting for the database, and when it can't be reached.
export default function LoadingNotice({ trouble, message, onRetry }) {
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-5 min-h-screen px-4 text-center bg-navy text-silver font-black text-xl tracking-widest uppercase italic">
      {trouble ? (
        <>
          <p>Having trouble connecting</p>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-12 px-8 rounded-xl bg-gold text-navy text-base font-black uppercase tracking-widest hover:bg-white transition-colors"
          >
            Try again
          </button>
        </>
      ) : (
        <p className="animate-pulse">{message}</p>
      )}
    </div>
  );
}
