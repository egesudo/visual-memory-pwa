// Import → OCR → CLIP → category, tags, source. One photo at a time to stay inside iPhone memory limits.
import exifr from 'exifr';
import { db, asBlob } from './db';
import { categories, OTHER_PROMPTS, VOCAB, type CategoryId } from '../app/data';

// Tuning values: CLIP cosine scores usually sit between 0.15 and 0.35. Adjust after real-phone tests.
const MIN_CATEGORY = 0.2;
const OTHER_MARGIN = 0.01; // "not a memory" must win clearly, so real photos are not thrown out on a tie
const PHOTO_TIMEOUT = 45000; // ms: a photo that hangs (e.g. iOS paused the app) is skipped, not waited on forever
const MIN_TAG = 0.22;
const OCR_MIN_CONFIDENCE = 55;
const KW_BOOST = 0.04; // words read in the photo (e.g. "müze") outweigh a close visual match
const RUN_KEY = 'vm-analyzing';

export interface Progress {
  stage: 'import' | 'models' | 'analyze' | 'done'; done: number; total: number; caught: number; pct?: number;
  last?: { thumb: Blob; cat: CategoryId | null }; // the photo just analyzed (drives the 3D catch)
}
type OnProgress = (p: Progress) => void;

/** Decodes once, draws a 512 px thumbnail and a 1600 px copy for OCR. */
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
  try { return { thumb: await draw(512), work: await draw(1600) }; } finally { bmp.close(); }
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
  subs: { cat: CategoryId; sub: string; kw?: RegExp; embs: Float32Array[] }[];
  other: Float32Array[];
  vocab: { tr: string; en: string; emb: Float32Array }[];
}
let labelsP: Promise<Labels> | undefined;
function labels(embedTexts: (t: string[]) => Promise<Float32Array[]>) {
  return (labelsP ??= (async () => {
    const subs = categories.flatMap((c) => c.subs.map((s) => ({ cat: c.id, sub: s.name, kw: s.kw, prompts: s.prompts })));
    const texts = [...subs.flatMap((s) => s.prompts), ...OTHER_PROMPTS, ...VOCAB.map(([, en]) => `a photo of ${en}`)];
    const e = await embedTexts(texts);
    let k = 0;
    return {
      subs: subs.map((s) => ({ cat: s.cat, sub: s.sub, kw: s.kw, embs: s.prompts.map(() => e[k++]) })),
      other: OTHER_PROMPTS.map(() => e[k++]),
      vocab: VOCAB.map(([tr, en]) => ({ tr, en, emb: e[k++] })),
    };
  })());
}

/** Tags that fit each sub-category (only names from VOCAB count). */
const SUB_TAGS: Record<string, string[]> = {
  'Kafeler': ['kafe', 'kahve', 'tatlı'], 'Restoranlar': ['restoran', 'yemek', 'tatlı'], 'Barlar': ['kokteyl', 'bira'],
  'Müzeler': ['müze', 'tablo', 'bilet'], 'Doğa ve manzara': ['manzara', 'deniz', 'dağ', 'orman', 'plaj', 'gün batımı', 'çiçek'],
  'Konserler': ['konser', 'sahne', 'afiş', 'bilet'], 'Sergiler': ['tablo', 'afiş'], 'Tiyatro': ['tiyatro', 'sahne', 'bilet'],
  'Pazar ve festival': ['pazar'], 'Ders notları': ['not'], 'Kod': ['kod'], 'Slaytlar': ['slayt'], 'Kitap sayfaları': ['kitap'],
  'Spor': ['spor', 'bisiklet'], 'Yürüyüş': ['yürüyüş', 'harita', 'orman', 'dağ'], 'Seyahat': ['uçak', 'şehir', 'plaj'],
  'Alışveriş': ['ayakkabı', 'sneaker', 'kıyafet'],
};

function classify(L: Labels, emb: Float32Array, text: string, dot: (a: Float32Array, b: Float32Array) => number) {
  let best = { score: -1, cat: null as CategoryId | null, sub: '' };
  for (const s of L.subs) {
    const score = Math.max(...s.embs.map((e) => dot(e, emb))) + (s.kw?.test(text) ? KW_BOOST : 0);
    if (score > best.score) best = { score, cat: s.cat, sub: s.sub };
  }
  const other = Math.max(...L.other.map((e) => dot(e, emb)));
  if (other > best.score + OTHER_MARGIN || best.score < MIN_CATEGORY) best = { score: other, cat: null, sub: '' };
  const tags = L.vocab.map((v) => ({ ...v, s: dot(v.emb, emb) })).filter((t) => t.s >= MIN_TAG).sort((a, b) => b.s - a.s);
  const top = tags[0]?.s ?? 0;
  const wordy = text.replace(/\s+/g, '').length >= 20;
  const fits = (t: { tr: string; en: string }) =>
    text.includes(t.tr.slice(0, Math.max(4, t.tr.length - 2))) || text.includes(t.en) || !!SUB_TAGS[best.sub]?.includes(t.tr);
  const kept = tags.filter((t) => (wordy ? fits(t) : t.s >= top - 0.015)).slice(0, 4).map((t) => t.tr);
  return { cat: best.cat, sub: best.sub, tags: kept, score: Math.round(best.score * 1000) / 1000 };
}

function sourceOf(text: string, camera: boolean, png: boolean) {
  if (/instagram|takip et|beğen|follow|likes/.test(text)) return 'Instagram';
  if (/tiktok|sana özel|for you/.test(text)) return 'TikTok';
  return png || !camera ? 'Ekran görüntüsü' : 'Kamera';
}

const PRICE = /\.{3,}|\d\s*[₺£$€]|[₺£$€]\s*\d|\d+[.,]\d{2}\b/;
function titleOf(ocr: string, date: number) {
  const lines = ocr.split('\n').map((l) => l.trim()).filter((l) => l && !PRICE.test(l) && /\p{L}{3,}/u.test(l));
  const words = (l: string) => l.split(/\s+/).filter((w) => /\p{L}{3,}/u.test(w)).length;
  if (lines.length >= 2 && words(lines[0]) === 1 && words(lines[1]) === 1 && (lines[0] + lines[1]).length <= 40) {
    return `${lines[0]} ${lines[1]}`; // a big heading wrapped onto two lines
  }
  const line = lines.find((l) => l.length >= 6 && l.length <= 48 && words(l) >= 2) ?? lines.find((l) => l.length >= 5 && l.length <= 48);
  return line ?? `${new Date(date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} fotoğrafı`;
}

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

/**
 * CLIP embedding. For tall screenshots (Instagram, TikTok…) the middle band, where the post's photo
 * sits, is embedded too and blended in, so the app's bars and captions don't decide the category.
 */
async function embedPhoto(embedImage: (b: Blob) => Promise<Float32Array>, thumb: Blob) {
  const full = await embedImage(thumb); // models.ts restarts a stuck worker after 45 s
  const bmp = await createImageBitmap(thumb);
  if (bmp.height < bmp.width * 1.6) { bmp.close(); return full; }
  const y0 = Math.round(bmp.height * 0.18), h = Math.round(bmp.height * 0.55);
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = h;
  c.getContext('2d')!.drawImage(bmp, 0, y0, bmp.width, h, 0, 0, bmp.width, h);
  bmp.close();
  const band = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
  c.width = c.height = 0;
  if (!band) return full;
  const mid = await embedImage(band);
  const v = full.map((x, k) => x + mid[k]);
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}

/** Analyzes every waiting photo. Survives the app being closed: waiting photos stay waiting. */
export async function analyzeAll(on: OnProgress, stopped: () => boolean) {
  // If iOS killed the app mid-photo last time, skip that photo instead of crashing again.
  const crashed = Number(localStorage.getItem(RUN_KEY));
  if (crashed) {
    await db.photos.update(crashed, { status: 1, work: undefined, cat: null, desc: 'Bu fotoğraf analiz edilirken uygulama kapandı.' } as any);
    localStorage.removeItem(RUN_KEY);
  }
  const ids = await db.photos.where('status').equals(0).primaryKeys();
  let caught = await db.photos.where('status').equals(1).filter((p) => !!p.cat).count();
  if (!ids.length) return on({ stage: 'done', done: 0, total: 0, caught });

  const m = await import('./models');
  on({ stage: 'models', done: 0, total: ids.length, caught, pct: 0 });
  await m.loadClip((pct) => on({ stage: 'models', done: 0, total: ids.length, caught, pct }));
  let ocr = await m.getOcr();
  const L = await labels(m.embedTexts);

  for (const [i, id] of ids.entries()) {
    if (stopped()) return;
    on({ stage: 'analyze', done: i, total: ids.length, caught });
    const r = await db.photos.get(id);
    if (!r) continue;
    localStorage.setItem(RUN_KEY, String(id));
    const thumb = asBlob(r.thumb);
    let text = '';
    try { // reading text is a bonus: if it fails, the photo is still sorted by what it shows
      const { data } = await withTimeout(ocr.recognize(asBlob(r.work ?? r.thumb)), PHOTO_TIMEOUT);
      if (data.confidence >= OCR_MIN_CONFIDENCE) text = data.text.replace(/\n{2,}/g, '\n').trim();
    } catch { m.resetOcr(); ocr = await m.getOcr(); }
    let emb: Float32Array;
    try {
      emb = await embedPhoto(m.embedImage, thumb);
    } catch { // this photo cannot be analyzed: keep it, uncategorized, and go on with the rest
      await db.photos.update(id, { status: 1, work: undefined, cat: null, sub: '', tags: [], kept: 1, ocr: text,
        title: titleOf(text, r.taken ?? r.lastMod), desc: 'Bu fotoğraf analiz edilemedi.', source: sourceOf(text.toLocaleLowerCase('tr'), r.camera, r.png) } as any);
      localStorage.removeItem(RUN_KEY);
      on({ stage: 'analyze', done: i + 1, total: ids.length, caught });
      continue;
    }
    const lower = text.toLocaleLowerCase('tr');
    const c = classify(L, emb, lower, m.dot);
    if (c.cat) caught++;
    const desc = (c.tags.length ? `Öne çıkanlar: ${c.tags.join(', ')}.` : 'Belirgin bir öğe bulunamadı.') + (text ? ' Görselde okunabilir yazı var.' : '');
    await db.photos.update(id, {
      status: 1, work: undefined, ocr: text, emb, ...c, desc, kept: 1,
      source: sourceOf(lower, r.camera, r.png), title: titleOf(text, r.taken ?? r.lastMod),
    } as any);
    localStorage.removeItem(RUN_KEY);
    on({ stage: 'analyze', done: i + 1, total: ids.length, caught, last: { thumb, cat: c.cat } });
  }
  on({ stage: 'done', done: ids.length, total: ids.length, caught });
}
