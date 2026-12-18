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

function call(op: 'load' | 'image' | 'texts', arg?: Float32Array | string[], onPct?: (pct: number) => void) {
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
    const t = op === 'load' ? 0 : window.setTimeout(() => restart(new Error('Yapay zekâ yanıt vermedi')), 45000); // stuck: restart, the next photo gets a fresh worker
    waiting.set(id, { ok: (v) => { clearTimeout(t); ok(v); }, fail: (e) => { clearTimeout(t); fail(e); }, onPct });
    worker!.postMessage({ id, op, arg }, arg instanceof Float32Array ? [arg.buffer] : []);
  });
}

/** Loads CLIP once. onPct reports the first download (later visits use the browser cache). */
export const loadClip = (onPct?: (pct: number) => void) => call('load', undefined, onPct);
/** pixels: CLIP input from clipPixels() in analyze.ts (handed over to the worker, not copied). */
export const embedImage = async (pixels: Float32Array) => (await call('image', pixels))[0];
export const embedTexts = (texts: string[]) => call('texts', texts);

export const dot = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
