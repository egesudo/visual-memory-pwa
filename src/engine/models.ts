// AI models, loaded on first use only (keeps the app's first screen fast).
import { createWorker, type Worker as OcrWorker } from 'tesseract.js';

let ocrP: Promise<OcrWorker> | undefined;
export const getOcr = () => (ocrP ??= createWorker(['tur', 'eng']));
/** Drops a failed or stuck OCR worker; the next getOcr() starts a fresh one. */
export const resetOcr = () => { ocrP?.then((w) => w.terminate()).catch(() => {}); ocrP = undefined; };

// CLIP lives in a Web Worker (clip.worker.ts); these calls just pass messages to it.
type Pending = { ok: (v: Float32Array[]) => void; fail: (e: Error) => void; onPct?: (pct: number) => void };
let worker: Worker | undefined, seq = 0;
const waiting = new Map<number, Pending>();

/** The worker died or hangs (e.g. out of memory, or iOS paused it): fail what waits, start fresh next time. */
function restart(err: Error) {
  waiting.forEach((p) => p.fail(err));
  waiting.clear();
  worker?.terminate();
  worker = undefined;
}

const LOAD_IDLE = 120000, RUN_LIMIT = 45000;

function call(op: 'load' | 'loadText' | 'image' | 'texts', arg?: Float32Array | string[], onPct?: (pct: number) => void) {
  if (!worker) {
    worker = new Worker(new URL('./clip.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const p = waiting.get(data.id);
      if (!p) return;
      if ('pct' in data) return p.onPct?.(data.pct);
      waiting.delete(data.id);
      if (data.err) p.fail(new Error(data.err)); else p.ok(data.out);
    };
    worker.onerror = (e) => restart(new Error(e.message || 'Yapay zekâ modeli durdu'));
  }
  return new Promise<Float32Array[]>((ok, fail) => {
    const id = ++seq;
    // Stuck (out of memory, or iOS paused it): restart, so the next try gets a fresh worker. A download may take
    // long on a slow network, so a load only fails after 2 minutes without any progress.
    const loading = op === 'load' || op === 'loadText';
    let t = 0;
    const arm = () => {
      clearTimeout(t);
      t = window.setTimeout(() => restart(new Error(loading ? 'Yapay zekâ modeli 2 dakikadır ilerlemiyor (internet bağlantısı ya da telefon belleği)' : 'Yapay zekâ yanıt vermedi')), loading ? LOAD_IDLE : RUN_LIMIT);
    };
    arm();
    waiting.set(id, { ok: (v) => { clearTimeout(t); ok(v); }, fail: (e) => { clearTimeout(t); fail(e); }, onPct: (p) => { arm(); onPct?.(p); } });
    worker!.postMessage({ id, op, arg }, arg instanceof Float32Array ? [arg.buffer] : []);
  });
}

/** Loads the picture half of CLIP once. onPct reports the first download (later visits use the browser cache). */
export const loadClip = (onPct?: (pct: number) => void) => call('load', undefined, onPct);
/** pixels: CLIP input from clipPixels() in analyze.ts (handed over to the worker, not copied). */
export const embedImage = async (pixels: Float32Array) => (await call('image', pixels))[0];
/** Loads the text half on first use (a search, or labels.json out of date), then embeds. */
export const embedTexts = async (texts: string[]) => { await call('loadText'); return call('texts', texts); };

export const dot = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
