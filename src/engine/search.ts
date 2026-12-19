// Hybrid search: date filter + keyword (OCR, tags, title) + CLIP meaning match.
import { db } from './db';
import { fold } from './text';
import { categories, QUERY_EXTRA, SUB_TAGS, VOCAB, type Item } from '../app/data';

const SEM_MIN = 0.24; // tune after real-phone tests
const KW_WEIGHT = 0.05;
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

  // Short words ("iş") only count at the start of a word, so "giriş" or "yaşayan" do not match.
  const has = (hay: string, w: string) => (w.length < 4
    ? new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u').test(hay)
    : hay.includes(stem(w)));
  const scored = items
    .filter(inRange)
    .map((m) => {
      const emb = embs.get(m.id);
      const sem = emb ? dot(qe, emb) : 0;
      const hay = fold(`${m.title} ${m.ocr ?? ''} ${m.sub}`);
      const tagHay = fold(m.tags.join(' '));
      const kw = words.filter((w) => has(hay, w)).length;
      const tag = words.filter((w) => has(tagHay, w)).length;
      return { m, sem, kw, tag, score: sem + KW_WEIGHT * (kw + 0.5 * tag) };
    })
;
  const best = Math.max(0, ...scored.map((h) => h.sem));
  // Sub-categories the question is about ("müze" → Müzeler). A match by meaning alone must be from one of
  // them (a cafe is not a museum just because both are places); a photo whose text has the word always counts.
  const aimed = new Set(categories.flatMap((c) => c.subs).filter((s) => matched.some(({ tr }) => SUB_TAGS[s.name]?.includes(tr))).map((s) => s.name));
  // A question naming a whole category ("alışveriş", "kariyer", "etkinlikler") aims at all of its sub-categories.
  for (const c of categories) {
    const name = fold(c.name);
    if (words.some((w) => name.startsWith(stem(w)) || w.startsWith(name))) c.subs.forEach((s) => aimed.add(s.name));
  }
  const fits = (m: Item) => !!m.cat && (!aimed.size || aimed.has(m.sub));
  const hits = scored
    .filter((h) => h.kw > 0 || (fits(h.m) && h.sem >= SEM_MIN && h.sem >= best - SEM_NEAR)) // tags only help the order
    .sort((a, b) => b.score - a.score)
    .slice(0, 30)
    .map((h) => h.m);
  return { hits, what: matched.map(({ tr }) => tr), when: when?.label };
}
