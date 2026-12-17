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
