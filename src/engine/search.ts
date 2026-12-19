// Hybrid search: date filter, then photos that have the words (text, title, tags, category, source), then CLIP meaning.
import { db } from './db';
import { fold } from './text';
import { categories, QUERY_EXTRA, SUB_TAGS, VOCAB, type Item } from '../app/data';

const SEM_MIN = 0.24; // tune after real-phone tests
const SEM_GUESS = 0.26; // a clear match, for pictures that are easily mistaken
const TEXT_PAGE = 60; // letters of text that make a picture a page of text
const GUESSES = 3; // words we cannot translate: only a few clear matches, and only if nothing else is found
const SEM_NEAR = 0.03; // a meaning-only match must score within this of the best match
// Everything here is compared in the spelling of fold().
const STOP = ['fotograf', 'goster', 'bul', 'cektigim', 'kaydettigim', 'resim', 'gorsel', 'olan', 'icin'];

const DATE_PHRASES: [RegExp, string, (d: Date) => [Date, Date]][] = [
  [/gecen ay/, 'Geçen ay', (d) => [new Date(d.getFullYear(), d.getMonth() - 1, 1), new Date(d.getFullYear(), d.getMonth(), 1)]],
  [/bu ay/, 'Bu ay', (d) => [new Date(d.getFullYear(), d.getMonth(), 1), new Date(+d + 864e5)]],
  [/gecen hafta/, 'Geçen hafta', (d) => [new Date(+d - 14 * 864e5), new Date(+d - 7 * 864e5)]],
  [/bu hafta/, 'Bu hafta', (d) => [new Date(+d - 7 * 864e5), new Date(+d + 864e5)]],
  [/\bdun\b/, 'Dün', (d) => [new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1), new Date(d.getFullYear(), d.getMonth(), d.getDate())]],
  [/bugun/, 'Bugün', (d) => [new Date(d.getFullYear(), d.getMonth(), d.getDate()), new Date(+d + 864e5)]],
];
const DICT = [...VOCAB, ...QUERY_EXTRA].map(([tr, en]) => ({ tr, key: fold(tr), en }));
const EN_WORDS = new Set(DICT.flatMap((d) => d.en.split(' ')));
// Drops Turkish suffixes but keeps at least 5 letters of longer words, so "yürüyüş" does not match "yürütmek".
const stem = (w: string) => w.slice(0, Math.min(w.length, Math.max(w.length >= 6 ? 5 : 4, w.length - 3)));

export interface SearchResult { hits: Item[]; what: string[]; when?: string }

export async function searchPhotos(q: string, items: Item[]): Promise<SearchResult> {
  let text = fold(q);
  let when: { label: string; range: [Date, Date] } | undefined;
  for (const [re, label, range] of DATE_PHRASES) {
    if (re.test(text)) { when = { label, range: range(new Date()) }; text = text.replace(re, ' '); }
  }
  const all = text.split(/[^\p{L}\d]+/u).filter((w) => w.length >= 2 && !STOP.some((s) => w.startsWith(s)));
  const words = all.filter((w) => w.length >= 3); // keyword search; short words ("iş") only help the dictionary below
  // Turkish words → English for CLIP ("kahve fotoğrafları" → "a photo of coffee").
  const matched = DICT.filter(({ key }) => key.split(' ').every((part) => all.some((w) => (w.length < 3 ? w === part : w.startsWith(part) || part.startsWith(stem(w))))));
  const en = matched.map((d) => d.en);

  const inRange = (m: Item) => !when || (new Date(m.date) >= when.range[0] && new Date(m.date) < when.range[1]);
  if (when && !words.length) {
    const hits = items.filter(inRange).sort((a, b) => +new Date(b.date) - +new Date(a.date)).slice(0, 30);
    return { hits, what: [], when: when.label };
  }
  const { embedTexts, dot } = await import('./models');
  const [qe] = await embedTexts([en.length ? `a photo of ${en.join(' ')}` : q]);
  const embs = new Map<number, Float32Array | undefined>();
  await db.photos.where('status').equals(1).each((r) => { embs.set(r.id!, r.emb); });

  // Words count from their start, so "giriş" does not match "iş"; Turkish suffixes are dropped.
  const has = (hay: string[], w: string) => { const s = w.length < 4 ? w : stem(w); return hay.some((x) => x.startsWith(s)); };
  const scored = items.filter(inRange).map((m) => {
    const emb = embs.get(m.id);
    const hay = fold([m.title, m.ocr, m.sub, categories.find((c) => c.id === m.cat)?.name, m.source, ...m.tags].join(' ')).split(/[^\p{L}\d]+/u);
    return { m, sem: emb ? dot(qe, emb) : 0, kw: words.filter((w) => has(hay, w)).length };
  });
  const best = Math.max(0, ...scored.map((h) => h.sem));
  // Sub-categories the question is about ("müze" → Müzeler). A match by meaning alone must be from one of
  // them (a cafe is not a museum just because both are places); a photo whose text has the word always counts.
  const aimed = new Set(categories.flatMap((c) => c.subs).filter((s) => matched.some(({ tr }) => SUB_TAGS[s.name]?.includes(tr))).map((s) => s.name));
  // A question naming a whole category ("alışveriş", "kariyer", "etkinlikler") aims at all of its sub-categories.
  for (const c of categories) {
    const name = fold(c.name);
    if (words.some((w) => name.startsWith(stem(w)) || w.startsWith(name))) c.subs.forEach((s) => aimed.add(s.name));
  }
  const fits = (m: Item) => !m.cat || !aimed.size || aimed.has(m.sub);
  // Photos with every word of the question; without any, those with some of the words.
  const need = Math.max(1, ...scored.map((h) => h.kw));
  // Meaning only helps for words the picture model understands: an unknown Turkish word matched almost everything.
  const known = en.length > 0 || words.some((w) => EN_WORDS.has(w));
  // A page of text looks a little like anything, so its picture must match clearly.
  const least = (m: Item) => ((m.ocr ?? '').length >= TEXT_PAGE ? SEM_GUESS : SEM_MIN);
  const means = (h: (typeof scored)[number]) => known && fits(h.m) && h.sem >= least(h.m) && h.sem >= best - SEM_NEAR;
  const bySem = (a: (typeof scored)[number], b: (typeof scored)[number]) => b.kw - a.kw || b.sem - a.sem;
  let found = scored.filter((h) => h.kw >= need || means(h)).sort(bySem);
  if (!found.length) found = scored.filter((h) => h.sem >= SEM_GUESS).sort(bySem).slice(0, GUESSES);
  const hits = found.slice(0, 30).map((h) => h.m);
  return { hits, what: matched.map(({ tr }) => tr), when: when?.label };
}
