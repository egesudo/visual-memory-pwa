// AI models, loaded on first use only (keeps the app's first screen fast).
import { createWorker, type Worker as OcrWorker } from 'tesseract.js';

let ocrP: Promise<OcrWorker> | undefined;
export const getOcr = () => (ocrP ??= createWorker(['tur', 'eng']));

// CLIP lives in a Web Worker (clip.worker.ts); these calls just pass messages to it.
type Pending = { ok: (v: Float32Array[]) => void; fail: (e: Error) => void; onPct?: (pct: number) => void };
let worker: Worker | undefined, seq = 0;
const waiting = new Map<number, Pending>();

function call(op: 'load' | 'image' | 'texts', arg?: Blob | string[], onPct?: (pct: number) => void) {
  if (!worker) {
    worker = new Worker(new URL('./clip.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const p = waiting.get(data.id);
      if (!p) return;
      if ('pct' in data) return p.onPct?.(data.pct);
      waiting.delete(data.id);
      if (data.err) p.fail(new Error(data.err)); else p.ok(data.out);
    };
    worker.onerror = (e) => { // the worker died (e.g. out of memory): fail what is waiting, start fresh next time
      waiting.forEach((p) => p.fail(new Error(e.message || 'Yapay zekâ modeli durdu')));
      waiting.clear();
      worker?.terminate();
      worker = undefined;
    };
  }
  return new Promise<Float32Array[]>((ok, fail) => {
    const id = ++seq;
    waiting.set(id, { ok, fail, onPct });
    worker!.postMessage({ id, op, arg });
  });
}

/** Loads CLIP once. onPct reports the first download (later visits use the browser cache). */
export const loadClip = (onPct?: (pct: number) => void) => call('load', undefined, onPct);
export const embedImage = async (blob: Blob) => (await call('image', blob))[0];
export const embedTexts = (texts: string[]) => call('texts', texts);

export const dot = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
