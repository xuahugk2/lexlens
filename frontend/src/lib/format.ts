export function resultsLine(total: number, totalDocuments: number): string {
  if (total === 0) return 'No results';
  const results = total === 1 ? '1 result' : `${total} results`;
  const documents = totalDocuments === 1 ? '1 document' : `${totalDocuments} documents`;
  return `${results} in ${documents}`;
}

export function relaxedLine(maxMatched: number, termTotal: number): string {
  return maxMatched < termTotal
    ? `No result has all ${termTotal} words; showing the best matches (${maxMatched} of ${termTotal})`
    : 'Not every word was required; results are ordered by how many words they match.';
}

/** "512 B", "1.5 KB", "1.5 MB", "3.0 GB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(1)} ${units[i]}`;
}
