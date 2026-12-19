// Import → OCR → CLIP → category, tags, source. One photo at a time to stay inside iPhone memory limits.
import exifr from 'exifr';
import { db, asBlob } from './db';
import { fold, sharedWords, wordsOf } from './text';
import { pagesOf } from './page';
import { BRANDS, categories, OTHER_PROMPTS, PAGE_TAGS, SUB_TAGS, VOCAB, type CategoryId } from '../app/data';

// Tuning values: CLIP cosine scores usually sit between 0.15 and 0.35. Adjust after real-phone tests.
const MIN_CATEGORY = 0.2; // the best concept must at least look like this much of a match
const LOGIT_SCALE = 100; // CLIP's own temperature: turns cosine scores into probabilities
const PHOTO_TIMEOUT = 45000; // ms: a photo that hangs (e.g. iOS paused the app) is skipped, not waited on forever
const MIN_TAG = 0.22, OWN_TAG = 0.2, CLEAR_TAG = 0.26; // similarity a tag needs: any, the category's own, one of another category
const WORD_SURE = 60; // 0-100 per word: real text is kept even beside a picture, patterns in photos are not
const OCR_MAX_SIDE = 1400; // px: enough for screen text, about half the pixels of the detail copy
const KW_BOOST = 0.04; // words read in the photo (e.g. "müze"): ×55 in probability for that sub-category
// What kind of page a screenshot is (page.ts) outweighs the picture: a coffee machine in a shop is shopping, not a cafe.
const PAGE_BOOST = 0.06, PAGE_CUE = 0.02; // for the first two signs, and for each further one
// Copies of one picture (saved again, cropped, scrolled, dark mode) are kept together. Pictures without text must look
// alike; screens with text look alike anyway, so they must also share their words.
const COPY_LOOK = 0.92, COPY_LOOK_TEXT = 0.8, COPY_WORDS = 0.7, TEXT_WORDS = 6;
// Each concept is framed both ways and averaged, so a screenshot is not pulled toward concepts that say "screenshot".
const TEMPLATES = ['a photo of {}.', 'a phone screenshot showing {}.'];
const RUN_KEY = 'vm-analyzing';
const OCR_START = 90000; // the text reader's download and start
export const LAST_ERROR = 'vm-last-error'; // why the last scan stopped, shown on the summary
const MAX_TRIES = 2;
// CLIP ViT-B/32 input: 224 px, normalized with the model's own mean and spread.
const CLIP_SIZE = 224, MEAN = [0.48145466, 0.4578275, 0.40821073], STD = [0.26862954, 0.26130258, 0.27577711];

export interface Progress {
  stage: 'import' | 'models' | 'analyze' | 'done'; done: number; total: number; caught: number; pct?: number;
  step?: string; // what the preparation is doing right now, shown under the bar
  last?: { thumb: Blob; cat: CategoryId | null }; // the photo just analyzed (drives the 3D catch)
}
type OnProgress = (p: Progress) => void;

/** Decodes once, draws a 512 px thumbnail and a sharp copy for OCR and the detail screen. */
async function shrink(file: Blob) {
  const bmp = await createImageBitmap(file);
  const draw = async (max: number) => {
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s);
    c.height = Math.round(bmp.height * s);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.85));
    c.width = c.height = 0; // free canvas memory on iOS
    if (!blob) throw new Error('Görsel küçültülemedi');
    return blob;
  };
  // Tall screenshots get a longer copy (about 945 px wide), so their text stays readable on the detail screen.
  const tall = bmp.height >= bmp.width * 1.6;
  try { return { thumb: await draw(512), work: await draw(tall ? 2048 : 1600) }; } finally { bmp.close(); }
}

export async function importFiles(files: File[], on: OnProgress) {
  navigator.storage?.persist?.().catch(() => {}); // ask the browser not to evict our data
  for (const [i, f] of files.entries()) {
    on({ stage: 'import', done: i, total: files.length, caught: 0 });
    if (await db.photos.where('[name+size+lastMod]').equals([f.name, f.size, f.lastModified]).first()) continue;
    let meta: any = {};
    try { meta = (await exifr.parse(f)) ?? {}; } catch { /* no EXIF */ }
    let shrunk;
    try { shrunk = await shrink(f); } catch { continue; } // not an image the phone can open: skip it
    const { thumb, work } = shrunk;
    await db.photos.add({
      name: f.name, size: f.size, lastMod: f.lastModified,
      taken: meta.DateTimeOriginal instanceof Date ? +meta.DateTimeOriginal : undefined,
      lat: meta.latitude, lon: meta.longitude, camera: !!(meta.Make || meta.Model), png: f.type === 'image/png',
      thumb: await thumb.arrayBuffer(), work: await work.arrayBuffer(), status: 0,
    });
  }
}

interface Labels {
  subs: { cat: CategoryId; sub: string; kw?: RegExp; embs: Float32Array[] }[]; // embs: one per concept
  other: Float32Array[];
  vocab: { tr: string; en: string; emb: Float32Array }[];
}
let labelsP: Promise<Labels> | undefined;
/** Text comes folded (text.ts). "konser" also matches "konserler", but "km" no longer matches inside "ekmek": keywords match at word starts. */
const atWordStart = (re: RegExp) => new RegExp(`(?:^|[^\\p{L}\\d])(?:${re.source})`, 'u');

/** Mean of the normalized embeddings of one concept's framings, normalized again. */
function blend(v: Float32Array[]) {
  const out = new Float32Array(v[0].length);
  for (const e of v) for (let i = 0; i < out.length; i++) out[i] += e[i];
  let n = 0;
  for (const x of out) n += x * x;
  n = Math.sqrt(n) || 1;
  return out.map((x) => x / n);
}

// Label embeddings depend only on the texts: computed once, then kept on the phone (≈150 texts less per scan).
const LABEL_CACHE = 'vm-labels';
const pack = (v: Float32Array[]) => { const b = new Uint8Array(v.length * v[0].length * 4); v.forEach((e, i) => b.set(new Uint8Array(e.buffer, e.byteOffset, e.byteLength), i * e.byteLength)); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const unpack = (s: string, n: number) => { const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); const f = new Float32Array(b.buffer); const d = f.length / n; return Array.from({ length: n }, (_, i) => f.slice(i * d, (i + 1) * d)); };
async function embedCached(texts: string[], embedTexts: (t: string[]) => Promise<Float32Array[]>) {
  const key = texts.join('|');
  try {
    const c = JSON.parse(localStorage.getItem(LABEL_CACHE) ?? 'null');
    if (c?.key === key) return unpack(c.data, texts.length);
  } catch { /* unreadable cache: recompute */ }
  // Shipped with the app (scripts/make-labels.mjs): no text model needed to scan. Out of date → computed below.
  try {
    const f = await (await fetch(import.meta.env.BASE_URL + 'labels.json')).json();
    if (f?.key === key) {
      try { localStorage.setItem(LABEL_CACHE, JSON.stringify(f)); } catch { /* storage full: fine */ }
      return unpack(f.data, texts.length);
    }
  } catch { /* offline or missing: recompute */ }
  // In chunks: each call stays far below the worker's 45 s limit, even on a slow phone.
  const e: Float32Array[] = [];
  for (let i = 0; i < texts.length; i += 32) e.push(...await embedTexts(texts.slice(i, i + 32)));
  try { localStorage.setItem(LABEL_CACHE, JSON.stringify({ key, data: pack(e) })); } catch { /* storage full: fine */ }
  return e;
}

export function labels(embedTexts: (t: string[]) => Promise<Float32Array[]>) {
  return (labelsP ??= (async () => {
    const subs = categories.flatMap((c) => c.subs.map((s) => ({ cat: c.id, sub: s.name, kw: s.kw, prompts: s.prompts })));
    const framed = (concepts: string[]) => concepts.flatMap((c) => TEMPLATES.map((t) => t.replace('{}', c)));
    const texts = [...subs.flatMap((s) => framed(s.prompts)), ...framed(OTHER_PROMPTS), ...VOCAB.map(([, en]) => `a photo of ${en}`)];
    const e = await embedCached(texts, embedTexts);
    let k = 0;
    const take = () => blend(TEMPLATES.map(() => e[k++]));
    return {
      subs: subs.map((s) => ({ cat: s.cat, sub: s.sub, kw: s.kw && atWordStart(s.kw), embs: s.prompts.map(take) })),
      other: OTHER_PROMPTS.map(take),
      vocab: VOCAB.map(([tr, en]) => ({ tr, en, emb: e[k++] })),
    };
  })().catch((err) => { labelsP = undefined; throw err; }));
}

/**
 * The category is decided as a whole: every sub-category's match becomes a probability (softmax, like CLIP's own
 * zero-shot), and the probabilities are summed per category. A category that several of its sub-categories
 * support beats a single lucky match, so near-identical photos land in the same place.
 */
export function classify(L: Labels, emb: Float32Array, text: string, dot: (a: Float32Array, b: Float32Array) => number) {
  // A word in a heading-like short line ("KAHVE MENÜSÜ", "Uzaktan") says more than the same word inside a
  // sentence of a story or a caption: full weight there, half weight elsewhere.
  const short = text.split('\n').filter((l) => l.trim() && l.trim().split(/\s+/).length <= 4);
  const boostOf = (kw?: RegExp) => (!kw || !kw.test(text) ? 0 : short.some((l) => kw.test(l)) ? KW_BOOST : KW_BOOST / 2);
  const pages = pagesOf(text);
  const pageOf = (fits: (p: (typeof pages)[number]) => boolean) => Math.max(0, ...pages.filter(fits).map((p) => PAGE_BOOST + PAGE_CUE * (p.cues - 2)));
  const subs = L.subs.map((s) => {
    const look = Math.max(...s.embs.map((e) => dot(e, emb)));
    // On a known kind of page, words of other categories are only what it talks about.
    const word = !pages.length || pages.some((p) => p.cat === s.cat) ? boostOf(s.kw) : 0;
    return { ...s, look, score: look + word + pageOf((p) => p.cat === s.cat && (!p.sub || p.sub === s.sub)) };
  });
  const other = Math.max(...L.other.map((e) => dot(e, emb))) + pageOf((p) => p.cat === null);
  const peak = Math.max(other, ...subs.map((s) => s.score));
  const w = subs.map((s) => Math.exp((s.score - peak) * LOGIT_SCALE)), wOther = Math.exp((other - peak) * LOGIT_SCALE);
  const sum = w.reduce((a, b) => a + b, wOther);
  const byCat = new Map<CategoryId, number>();
  subs.forEach((s, i) => byCat.set(s.cat, (byCat.get(s.cat) ?? 0) + w[i] / sum));
  const ranked = [...byCat].sort((a, b) => b[1] - a[1]);
  const [cat, p] = ranked[0], pOther = wOther / sum;
  const inCat = subs.filter((s) => s.cat === cat).sort((a, b) => b.score - a.score)[0];
  let best = { score: inCat.look, cat: cat as CategoryId | null, sub: inCat.sub };
  if (pOther >= p || (inCat.look < MIN_CATEGORY && !pages.length)) best = { score: other, cat: null, sub: '' };
  // How sure the decision is (probability lead over the runner-up): near copies follow the surer one.
  const margin = Math.round((best.cat ? p - Math.max(ranked[1]?.[1] ?? 0, pOther) : pOther - p) * 1000) / 1000;
  return { cat: best.cat, sub: best.sub, page: pages[0]?.id as string | undefined, score: Math.round(best.score * 1000) / 1000, margin };
}
const NAMING = new Set(Object.values(SUB_TAGS).flat()); // tags that name a category, like "konser" or "kahve"
const BRAND_RE = BRANDS.map((b) => [b, new RegExp(`\\b${fold(b)}\\b`)] as const);
/** Tags for the final category: its own ones first, then what else is seen or read, never one that names another category. */
export function tagsOf(L: Labels, emb: Float32Array, text: string, c: { cat: CategoryId | null; sub: string; page?: string }, dot: (a: Float32Array, b: Float32Array) => number) {
  const own = new Set(categories.find((x) => x.id === c.cat)?.subs.flatMap((s) => SUB_TAGS[s.name] ?? []));
  const ofSub = SUB_TAGS[c.sub] ?? [];
  const seen = L.vocab.map((v) => ({ tr: v.tr, en: v.en, s: dot(v.emb, emb) })).sort((a, b) => b.s - a.s);
  const top = seen[0]?.s ?? 0;
  const wordy = text.replace(/\s+/g, '').length >= 20;
  // Words of 3 letters are left out ("not" is also English, "kod" is in every message about a code), and "Pazar" is a day.
  const read = (w: string) => w.length > 3 && w !== 'pazar' && new RegExp(`\\b${fold(w)}`).test(text);
  const best = seen.find((t) => ofSub.includes(t.tr) && t.s >= OWN_TAG)?.tr;
  const kept = seen.filter((t) => {
    if (t.s < MIN_TAG) return false;
    if (NAMING.has(t.tr) && !own.has(t.tr)) return !c.cat && !wordy && t.s >= CLEAR_TAG;
    if (!wordy) return t.s >= top - 0.015;
    return ofSub.includes(t.tr) || (c.page !== 'chat' && (read(t.tr) || read(t.en))); // a chat only talks about things
  }).map((t) => t.tr);
  const page = c.page && PAGE_TAGS[c.page];
  const brands = c.page === 'chat' ? [] : BRAND_RE.filter(([, re]) => re.test(text)).map(([b]) => b).slice(0, 2);
  return [...new Set([...(best ? [best] : []), ...(page ? [page] : []), ...kept.slice(0, 4 - brands.length), ...brands])].slice(0, 5);
}
const descOf = (tags: string[], text: string) =>
  (tags.length ? `Öne çıkanlar: ${tags.join(', ')}.` : 'Belirgin bir öğe bulunamadı.') + (text ? ' Görselde okunabilir yazı var.' : '');

export function sourceOf(text: string, camera: boolean, png: boolean) {
  // The app's own bar or buttons, not a page that mentions it ("followed", "8 bin beğeni" on X).
  const bar = text.split('\n').slice(0, 4).join('\n');
  const follow = /takip et\b|takiptesin|\bfollow(ing)?\b/.test(text);
  if (/^\W*instagram\W*$/m.test(bar) || (follow && /\d[^\n]{0,4} ?(begenme\b|likes\b)|begenen/.test(text) && !/\brepost|yeniden gonderi/.test(text))) return 'Instagram';
  if (/^\W*tiktok\W*$/m.test(bar) || (/sana ozel|for you/.test(bar) && follow)) return 'TikTok';
  return png || !camera ? 'Ekran görüntüsü' : 'Kamera';
}

// Lines that name the app or the screen, not what is on it.
const APP_LINE = /^\W*(instagram|tiktok|linkedin|google play|app store|urun detayi|product details?|gonderi|post|ara|search|[^ ]+ ara|geri|back|paylas|share|kampanyalar|\d[\d., ]*\S{0,3} ?(begenme|begeni|likes))\W*$/;
const PRICE = /\.{3,}|\d\s*[₺£$€]|[₺£$€]\s*\d|\d+[.,]\d{2}\b/;
export function titleOf(ocr: string, date: number) {
  const read = ocr.split('\n').map((l) => l.replace(/\s*\S?\s*(takip et|takiptesin|follow(ing)?)\s*$/i, '').replace(/^[^\p{L}\d]+/u, '').trim())
    .filter((l, i, all) => l && !PRICE.test(l) && /\p{L}{3,}/u.test(l) && !(i && all[i - 1].length > 30 && /^\p{Ll}/u.test(l))); // not the second half of a sentence
  const named = read.filter((l) => !APP_LINE.test(fold(l)));
  const lines = named.length ? named : read;
  const words = (l: string) => l.split(/\s+/).filter((w) => /\p{L}{3,}/u.test(w)).length;
  if (lines.length >= 2 && words(lines[0]) === 1 && words(lines[1]) === 1 && (lines[0] + lines[1]).length <= 40) {
    return `${lines[0]} ${lines[1]}`; // a big heading wrapped onto two lines
  }
  const line = lines.find((l) => l.length >= 6 && l.length <= 48 && words(l) >= 2) ?? lines.find((l) => l.length >= 5 && l.length <= 48);
  if (line) return line;
  if (lines[0]?.length > 48) return lines[0].slice(0, 46).replace(/\s+\S*$/, '') + '…'; // only long sentences: the start of the first
  return `${new Date(date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} fotoğrafı`;
}

/** A smaller copy for reading text: screen text stays legible, and OCR time follows the pixel count. */
async function ocrInput(work: Blob) {
  const bmp = await createImageBitmap(work);
  const s = Math.min(1, OCR_MAX_SIDE / Math.max(bmp.width, bmp.height));
  const screen = bmp.height >= bmp.width * 1.6;
  if (s === 1) { bmp.close(); return { img: work, screen }; }
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
  c.width = c.height = 0;
  return { img: b ?? work, screen };
}

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

/** CLIP input for one region of an image: shortest side scaled to 224, centre-cropped, normalized, channels first. */
export function clipPixels(src: ImageBitmap, sx: number, sy: number, sw: number, sh: number) {
  const c = document.createElement('canvas');
  c.width = c.height = CLIP_SIZE;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  const s = CLIP_SIZE / Math.min(sw, sh), dw = sw * s, dh = sh * s;
  g.drawImage(src, sx, sy, sw, sh, (CLIP_SIZE - dw) / 2, (CLIP_SIZE - dh) / 2, dw, dh);
  const d = g.getImageData(0, 0, CLIP_SIZE, CLIP_SIZE).data;
  c.width = c.height = 0;
  const n = CLIP_SIZE * CLIP_SIZE, out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[k * n + i] = (d[i * 4 + k] / 255 - MEAN[k]) / STD[k];
  return out;
}

/**
 * CLIP embedding. For tall screenshots (Instagram, TikTok…) the middle band, where the post's photo
 * sits, is embedded too and blended in, so the app's bars and captions don't decide the category.
 */
async function embedPhoto(embedImage: (px: Float32Array) => Promise<Float32Array>, thumb: Blob) {
  const bmp = await createImageBitmap(thumb);
  try {
    const full = await embedImage(clipPixels(bmp, 0, 0, bmp.width, bmp.height)); // models.ts restarts a stuck worker after 45 s
    if (bmp.height < bmp.width * 1.6) return full;
    const y0 = Math.round(bmp.height * 0.18), h = Math.round(bmp.height * 0.55);
    const mid = await embedImage(clipPixels(bmp, 0, y0, bmp.width, h));
    const v = full.map((x, k) => x + mid[k]);
    const n = Math.hypot(...v) || 1;
    return v.map((x) => x / n);
  } finally { bmp.close(); }
}

/** Analyzes every waiting photo. Survives the app being closed: waiting photos stay waiting. */
interface Seen { id: number; emb: Float32Array; words: Set<string>; cat: CategoryId | null; sub: string; margin: number }
function isCopy(a: Seen, b: Seen, dot: (a: Float32Array, b: Float32Array) => number) {
  const few = Math.min(a.words.size, b.words.size), many = Math.max(a.words.size, b.words.size);
  if (few < TEXT_WORDS && many >= 2 * TEXT_WORDS) return false; // one is a page of text, the other is not
  const look = dot(a.emb, b.emb);
  if (look < (few < TEXT_WORDS ? COPY_LOOK : COPY_LOOK_TEXT)) return false;
  return few < 2 || sharedWords(a.words, b.words) >= COPY_WORDS; // almost empty pages look alike too: their words tell
}
/** The photo and every copy of it, and their copies: the same group whatever order they were analyzed in. */
function copiesOf(p: Seen, seen: Seen[], dot: (a: Float32Array, b: Float32Array) => number) {
  const group = new Set([p]);
  for (const a of group) for (const b of seen) if (!group.has(b) && isCopy(a, b, dot)) group.add(b);
  return [...group];
}

export async function analyzeAll(on: OnProgress, stopped: () => boolean) {
  // If iOS killed the app mid-photo last time, skip that photo instead of crashing again.
  const crashed = Number(localStorage.getItem(RUN_KEY));
  if (crashed) {
    await db.photos.update(crashed, { status: 1, cat: null, desc: 'Bu fotoğraf analiz edilirken uygulama kapandı.' } as any);
    localStorage.removeItem(RUN_KEY);
  }
  const ids = await db.photos.where('status').equals(0).primaryKeys();
  let caught = await db.photos.where('status').equals(1).filter((p) => !!p.cat).count();
  if (!ids.length) return on({ stage: 'done', done: 0, total: 0, caught });

  const m = await import('./models');
  // Each step says on screen what it is doing and has its own time limit, so a stop names its cause.
  const prep = (step: string, pct = 0) => on({ stage: 'models', done: 0, total: ids.length, caught, pct, step });
  prep('Kategoriler hazırlanıyor');
  const L = await labels(m.embedTexts);
  prep('Metin okuyucu hazırlanıyor', 0.05);
  // Reading text is a bonus: if the reader cannot start, photos are still sorted by what they show.
  const startOcr = () => withTimeout(m.getOcr(), OCR_START).catch(() => { m.resetOcr(); return null; });
  let ocr = await startOcr();
  prep('Görsel modeli hazırlanıyor', 0.1);
  await m.loadClip((pct) => prep(pct < 1 ? `Görsel modeli indiriliyor, %${Math.round(pct * 100)}` : 'Görsel modeli açılıyor', 0.1 + 0.9 * pct));
  // Photos analyzed so far (this scan and earlier ones): copies all follow the surest decision among them.
  const seen: Seen[] = [];
  await db.photos.where('status').equals(1).each((p) => { if (p.emb && typeof p.margin === 'number') seen.push({ id: p.id!, emb: p.emb, words: wordsOf(fold(p.ocr ?? '')), cat: p.cat ?? null, sub: p.sub ?? '', margin: p.margin }); });

  for (const [i, id] of ids.entries()) {
    if (stopped()) return;
    on({ stage: 'analyze', done: i, total: ids.length, caught });
    const r = await db.photos.get(id);
    if (!r) continue;
    if ((r.tries ?? 0) >= MAX_TRIES) { // it closed the app before: keep it uncategorized and go on
      await db.photos.update(id, { status: 1, cat: null, sub: '', tags: [], kept: 1, title: titleOf('', r.taken ?? r.lastMod),
        desc: 'Bu fotoğraf analiz edilirken uygulama kapandı.', source: r.png || !r.camera ? 'Ekran görüntüsü' : 'Kamera' } as any);
      on({ stage: 'analyze', done: i + 1, total: ids.length, caught });
      continue;
    }
    await db.photos.update(id, { tries: (r.tries ?? 0) + 1 }); // stored before the work: survives the app being killed
    localStorage.setItem(RUN_KEY, String(id));
    const thumb = asBlob(r.thumb);
    const t0 = performance.now();
    let t1 = t0, t2 = t0;
    // One model at a time: reading text, then looking at the picture. Running both at once doubled the memory
    // peak and iOS closed the app mid-scan.
    const text = await (async () => {
      try { // reading text is a bonus: if it fails, the photo is still sorted by what it shows
        if (!ocr) return '';
        const { img, screen } = await ocrInput(asBlob(r.work ?? r.thumb));
        return await withTimeout(m.readText(ocr, img, screen, WORD_SURE), PHOTO_TIMEOUT);
      } catch { m.resetOcr(); ocr = await startOcr(); return ''; } finally { t1 = performance.now(); }
    })();
    let emb: Float32Array;
    try {
      emb = await embedPhoto(m.embedImage, thumb);
      t2 = performance.now();
    } catch { // this photo cannot be analyzed: keep it, uncategorized, and go on with the rest
      await db.photos.update(id, { status: 1, cat: null, sub: '', tags: [], kept: 1, ocr: text,
        title: titleOf(text, r.taken ?? r.lastMod), desc: 'Bu fotoğraf analiz edilemedi.', source: sourceOf(fold(text), r.camera, r.png) } as any);
      localStorage.removeItem(RUN_KEY);
      on({ stage: 'analyze', done: i + 1, total: ids.length, caught });
      continue;
    }
    const perf = { ocr: Math.round(t1 - t0), clip: Math.round(t2 - t1), total: Math.round(performance.now() - t0) }; // ms, for tuning speed
    const lower = fold(text);
    const c = classify(L, emb, lower, m.dot);
    const self: Seen = { id, emb, words: wordsOf(lower), cat: c.cat, sub: c.sub, margin: c.margin };
    const group = copiesOf(self, seen, m.dot);
    const { cat, sub, margin } = group.reduce((a, b) => (b.margin > a.margin ? b : a));
    Object.assign(c, { cat, sub, margin });
    const tags = tagsOf(L, emb, lower, c, m.dot);
    for (const p of group) {
      if (p !== self && (p.cat !== cat || p.sub !== sub)) {
        // edited is missing on photos from before it was recorded: they may hold the user's choice, so they stay too.
        let changed = false;
        await db.photos.where(':id').equals(p.id).modify((x) => { 
          if (x.edited !== 0) return;
          const t = tagsOf(L, p.emb, fold(x.ocr ?? ''), { cat, sub, page: x.page }, m.dot);
          Object.assign(x, { cat, sub, margin, tags: t, desc: descOf(t, x.ocr ?? '') });
          changed = true;
        });
        if (!changed) continue;
        caught += Number(!!cat) - Number(!!p.cat);
      }
      Object.assign(p, { cat, sub, margin });
    }
    seen.push(self);
    if (cat) caught++;
    await db.photos.update(id, {
      status: 1, ocr: text, emb, ...c, tags, desc: descOf(tags, text), kept: 1, edited: 0, perf,
      source: sourceOf(lower, r.camera, r.png), title: titleOf(text, r.taken ?? r.lastMod),
    } as any);
    localStorage.removeItem(RUN_KEY);
    on({ stage: 'analyze', done: i + 1, total: ids.length, caught, last: { thumb, cat: c.cat } });
  }
  on({ stage: 'done', done: ids.length, total: ids.length, caught });
}
