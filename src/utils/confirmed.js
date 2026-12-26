/**
 * Wraps a Firestore snapshot handler so it only hears answers the server has confirmed.
 * On a bad connection Firestore gives up after about 10 seconds and reports "nothing
 * there", marked fromCache; taking that at face value drew an empty board.
 * After the first confirmed answer everything passes, so a later drop in signal keeps
 * showing the data already loaded. Use with { includeMetadataChanges: true }: otherwise
 * Firestore stays silent when the server confirms that nothing changed.
 */
export const confirmedOnly = (handler) => {
  let confirmed = false;
  return (snapshot) => {
    if (!snapshot.metadata.fromCache) confirmed = true;
    if (confirmed) handler(snapshot);
  };
};
