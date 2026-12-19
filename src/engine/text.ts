// Text matching shared by the scan and the search.

/**
 * One spelling for matching: lower case, no accents, every i alike. Turkish lower-casing alone turned "AI" into
 * "aı" and "HIRING" into "hırıng", so capitals never matched. Keywords in data.ts are written in this spelling.
 */
export const fold = (s: string) =>
  s.replace(/İ/g, 'i').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');

export const wordsOf = (folded: string) => new Set(folded.split(/[^a-z0-9]+/).filter((w) => w.length > 2));
/** Share of the shorter text's words that the other one has too (a scrolled or cropped copy keeps most of them). */
export function sharedWords(a: Set<string>, b: Set<string>) {
  let n = 0;
  a.forEach((w) => { if (b.has(w)) n++; });
  return n / (Math.min(a.size, b.size) || 1);
}
