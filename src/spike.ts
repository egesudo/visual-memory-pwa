// Phase 1 spike: measures what an iPhone PWA can do (picker, EXIF, OCR, CLIP, storage, memory).
import Dexie, { type Table } from 'dexie';
import exifr from 'exifr';
import { createWorker, type Worker as OcrWorker } from 'tesseract.js';
import {
  AutoProcessor, AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage,
} from '@huggingface/transformers';

interface Photo {
  id?: number; name: string; type: string; size: number; lastMod: number;
  taken?: number; lat?: number; lon?: number;
  thumb: Blob; work?: Blob; // work = larger copy for OCR, deleted after analysis
  done?: 1; ocr?: string; emb?: Float32Array;
}
const db = new Dexie('vm-spike') as Dexie & { photos: Table<Photo, number> };
db.version(1).stores({ photos: '++id, done' });

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const logEl = $('log');
const secs = (t: number) => ((performance.now() - t) / 1000).toFixed(1);
const mb = (n = 0) => (n / 1048576).toFixed(1) + ' MB';
function log(msg: string) {
  logEl.textContent += `${new Date().toTimeString().slice(0, 8)} ${msg}\n`;
  logEl.scrollTop = logEl.scrollHeight;
}
window.onerror = (m) => log('ERROR ' + m);
window.onunhandledrejection = (e) => log('ERROR ' + (e.reason?.message ?? e.reason));

// iOS kills tabs that use too much memory without any event; a leftover flag reveals it.
const RUN_KEY = 'vm-running';
const killed = localStorage.getItem(RUN_KEY);
if (killed) log(`!! Previous run was killed during: ${killed} (probably out of memory)`);
const busy = (task?: string) => (task ? localStorage.setItem(RUN_KEY, task) : localStorage.removeItem(RUN_KEY));

async function stats() {
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  log(`UA: ${navigator.userAgent}`);
  log(`standalone=${standalone} webgpu=${'gpu' in navigator} isolated=${crossOriginIsolated} cores=${navigator.hardwareConcurrency}`);
  const est = await navigator.storage?.estimate?.();
  if (est) log(`storage used ${mb(est.usage)} / quota ${mb(est.quota)} · persisted=${await navigator.storage.persisted?.()}`);
  const all = await db.photos.count();
  const done = await db.photos.where('done').equals(1).count();
  log(`photos: ${all} imported, ${done} analyzed`);
}

async function resize(file: Blob, max: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.85));
  c.width = c.height = 0; // free canvas memory on iOS
  if (!blob) throw new Error('toBlob failed');
  return blob;
}

$<HTMLInputElement>('pick').onchange = async (e) => {
  const files = [...((e.target as HTMLInputElement).files ?? [])];
  if (!files.length) return;
  log(`Picked ${files.length} files · first: ${files[0].name} (${files[0].type}, ${mb(files[0].size)})`);
  const t0 = performance.now();
  let dated = 0, gps = 0;
  for (const [i, f] of files.entries()) {
    busy(`import ${f.name}`);
    let meta: any = {};
    try { meta = (await exifr.parse(f)) ?? {}; } catch { /* no EXIF */ }
    if (i === 0) log(`EXIF keys of first file: ${Object.keys(meta).slice(0, 25).join(', ') || 'none'}`);
    const taken = meta.DateTimeOriginal instanceof Date ? +meta.DateTimeOriginal : undefined;
    if (taken) dated++;
    if (meta.latitude != null) gps++;
    const thumb = await resize(f, 384);
    const work = await resize(f, 1600);
    await db.photos.add({ name: f.name, type: f.type, size: f.size, lastMod: f.lastModified, taken, lat: meta.latitude, lon: meta.longitude, thumb, work });
  }
  busy();
  log(`Imported ${files.length} in ${secs(t0)}s · with EXIF date: ${dated} · with GPS: ${gps}`);
  (e.target as HTMLInputElement).value = '';
};

let ocr: OcrWorker | undefined;
async function getOcr() {
  if (!ocr) {
    const t = performance.now();
    ocr = await createWorker(['tur', 'eng']);
    log(`OCR ready in ${secs(t)}s`);
  }
  return ocr;
}

const MODEL = 'Xenova/clip-vit-base-patch32';
let clip: { proc: any; vis: any; tok: any; txt: any } | undefined;
async function getClip() {
  if (clip) return clip;
  const useGpu = $<HTMLInputElement>('gpu').checked && 'gpu' in navigator;
  const opts = { device: useGpu ? 'webgpu' : 'wasm', dtype: useGpu ? 'fp16' : 'q8' } as const;
  const t = performance.now();
  busy('load CLIP');
  const proc = await AutoProcessor.from_pretrained(MODEL);
  const vis = await CLIPVisionModelWithProjection.from_pretrained(MODEL, opts);
  const tok = await AutoTokenizer.from_pretrained(MODEL);
  const txt = await CLIPTextModelWithProjection.from_pretrained(MODEL, opts);
  busy();
  log(`CLIP ${opts.device}/${opts.dtype} ready in ${secs(t)}s`);
  return (clip = { proc, vis, tok, txt });
}

function normalize(v: Float32Array) {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return v.map((x) => x / n);
}
const dot = (a: Float32Array, b: Float32Array) => a.reduce((s, x, i) => s + x * b[i], 0);

$('analyze').onclick = async () => {
  const pending = await db.photos.filter((p) => !p.done).primaryKeys();
  if (!pending.length) return log('Nothing to analyze');
  log(`Analyzing ${pending.length} photos…`);
  const w = await getOcr();
  const c = await getClip();
  let tOcr = 0, tClip = 0;
  for (const [i, id] of pending.entries()) {
    const p = (await db.photos.get(id))!;
    busy(`analyze ${p.name}`);
    let t = performance.now();
    const { data } = await w.recognize(p.work ?? p.thumb);
    const dOcr = performance.now() - t;
    t = performance.now();
    const img = await RawImage.fromBlob(p.thumb);
    const { image_embeds } = await c.vis(await c.proc(img));
    const emb = normalize(image_embeds.data as Float32Array);
    const dClip = performance.now() - t;
    tOcr += dOcr; tClip += dClip;
    await db.photos.update(id, { done: 1, ocr: data.text.trim(), emb, work: undefined });
    log(`${i + 1}/${pending.length} ${p.name}: OCR ${(dOcr / 1000).toFixed(1)}s (${data.text.trim().length} chars), CLIP ${(dClip / 1000).toFixed(1)}s`);
  }
  busy();
  const n = pending.length;
  log(`Done · avg OCR ${(tOcr / n / 1000).toFixed(2)}s · avg CLIP ${(tClip / n / 1000).toFixed(2)}s per photo`);
  await stats();
};

let urls: string[] = [];
async function search() {
  const q = $<HTMLInputElement>('q').value.trim();
  if (!q) return;
  const c = await getClip();
  const t = performance.now();
  const { text_embeds } = await c.txt(c.tok([q], { padding: true, truncation: true }));
  const qe = normalize(text_embeds.data as Float32Array);
  const words = q.toLocaleLowerCase('tr').split(/\s+/).filter((w) => w.length > 2);
  const scored = (await db.photos.where('done').equals(1).toArray())
    .map((p) => {
      const text = (p.ocr ?? '').toLocaleLowerCase('tr');
      const kw = words.length ? words.filter((w) => text.includes(w)).length / words.length : 0;
      const sem = dot(qe, p.emb!);
      return { p, sem, kw, score: sem + 0.15 * kw };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
  log(`Search "${q}" in ${Math.round(performance.now() - t)}ms · top: ${scored.slice(0, 3).map((s) => s.p.name).join(', ')}`);
  urls.forEach(URL.revokeObjectURL);
  urls = scored.map((s) => URL.createObjectURL(s.p.thumb));
  $('results').innerHTML = scored
    .map((s, i) => `<figure><img src="${urls[i]}"><figcaption>sem ${s.sem.toFixed(3)} · kw ${s.kw.toFixed(1)}</figcaption></figure>`)
    .join('');
}
$('go').onclick = search;
$<HTMLInputElement>('q').onkeydown = (e) => { if (e.key === 'Enter') search(); };

$('stats').onclick = stats;
$('persist').onclick = async () => log(`persist() granted: ${await navigator.storage?.persist?.()}`);
$('copy').onclick = async () => { await navigator.clipboard.writeText(logEl.textContent ?? ''); log('Log copied'); };
$('clear').onclick = async () => {
  if (!confirm('Delete all spike data (not your photos)?')) return;
  await db.delete();
  location.reload();
};

stats();
