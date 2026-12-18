// AI models, loaded on first use only (keeps the app's first screen fast).
import { createWorker, type Worker as OcrWorker } from 'tesseract.js';
import {
  AutoProcessor, AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage,
} from '@huggingface/transformers';

const MODEL = 'Xenova/clip-vit-base-patch32';

let ocrP: Promise<OcrWorker> | undefined;
export const getOcr = () => (ocrP ??= createWorker(['tur', 'eng']));

interface Clip { proc: any; tok: any; vis: any; txt: any }
let clipP: Promise<Clip> | undefined;

/** Loads CLIP once. onPct reports the first download (later visits use the browser cache). */
export function loadClip(onPct?: (pct: number) => void) {
  return (clipP ??= (async () => {
    const files = new Map<string, [number, number]>();
    const progress_callback = (p: any) => {
      if (p.status !== 'progress' || !p.total) return;
      files.set(p.file, [p.loaded, p.total]);
      let l = 0, t = 0;
      files.forEach(([a, b]) => { l += a; t += b; });
      onPct?.(l / t);
    };
    // WASM + 8-bit models: the safest choice for iPhone memory. Revisit after the spike log.
    const opts = { device: 'wasm', dtype: 'q8', progress_callback } as const;
    const proc = await AutoProcessor.from_pretrained(MODEL, { progress_callback });
    const tok = await AutoTokenizer.from_pretrained(MODEL, { progress_callback });
    const vis = await CLIPVisionModelWithProjection.from_pretrained(MODEL, opts);
    const txt = await CLIPTextModelWithProjection.from_pretrained(MODEL, opts);
    return { proc, tok, vis, txt };
  })().catch((e) => { clipP = undefined; throw e; }));
}

const norm = (v: Float32Array) => {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return v.map((x) => x / n);
};
export const dot = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

export async function embedImage(blob: Blob) {
  const c = await loadClip();
  const { image_embeds } = await c.vis(await c.proc(await RawImage.fromBlob(blob)));
  return norm(image_embeds.data as Float32Array);
}

export async function embedTexts(texts: string[]) {
  const c = await loadClip();
  const { text_embeds } = await c.txt(c.tok(texts, { padding: true, truncation: true }));
  const d = text_embeds.data as Float32Array, n = d.length / texts.length;
  return texts.map((_, i) => norm(d.slice(i * n, (i + 1) * n)));
}
