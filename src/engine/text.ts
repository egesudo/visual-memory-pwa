// Text matching shared by the scan and the search.

/**
 * One spelling for matching: lower case, no accents, every i alike. Turkish lower-casing alone turned "AI" into
 * "aı" and "HIRING" into "hırıng", so capitals never matched. Keywords in data.ts are written in this spelling.
 */
export const fold = (s: string) =>
  s.replace(/İ/g, 'i').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
