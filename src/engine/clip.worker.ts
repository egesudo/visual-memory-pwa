// CLIP runs here, off the main thread, so the 3D lake keeps animating smoothly while photos are analyzed.
// Images arrive as ready CLIP input (224×224, normalized, made on the page by analyze.ts), so the worker needs
// no image decoding or OffscreenCanvas, which some iPhone Safari versions lack.
import { AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, Tensor } from '@huggingface/transformers';

const MODEL = 'Xenova/clip-vit-base-patch32';

/** Download progress of one load, reported to the request that started it. */
function progress(id: number) {
  const files = new Map<string, [number, number]>();
  return (p: any) => {
    if (p.status !== 'progress' || !p.total) return;
    files.set(p.file, [p.loaded, p.total]);
    let l = 0, t = 0;
    files.forEach(([a, b]) => { l += a; t += b; });
    postMessage({ id, pct: l / t });
  };
}
// WASM + 8-bit models: the safest choice for iPhone memory.
const opts = (id: number) => ({ device: 'wasm', dtype: 'q8', progress_callback: progress(id) }) as const;

// The two halves load separately: a scan needs only the picture half (label texts come ready in labels.json),
// the text half loads on the first search. Half the download and half the memory while scanning.
let visP: Promise<any> | undefined, txtP: Promise<{ tok: any; txt: any }> | undefined;
const vision = (id: number) => (visP ??= CLIPVisionModelWithProjection.from_pretrained(MODEL, opts(id)).catch((e) => { visP = undefined; throw e; }));
const text = (id: number) => (txtP ??= (async () => ({
  tok: await AutoTokenizer.from_pretrained(MODEL, { progress_callback: progress(id) }),
  txt: await CLIPTextModelWithProjection.from_pretrained(MODEL, opts(id)),
}))().catch((e) => { txtP = undefined; throw e; }));

const norm = (v: Float32Array) => {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return v.map((x) => x / n);
};

self.onmessage = async ({ data: { id, op, arg } }: MessageEvent<{ id: number; op: 'load' | 'loadText' | 'image' | 'texts'; arg?: any }>) => {
  try {
    let out: Float32Array[] = [];
    if (op === 'load') await vision(id);
    else if (op === 'loadText') await text(id);
    else if (op === 'image') {
      const { image_embeds } = await (await vision(id))({ pixel_values: new Tensor('float32', arg as Float32Array, [1, 3, 224, 224]) });
      out = [norm(image_embeds.data as Float32Array)];
    } else if (op === 'texts') {
      const texts = arg as string[], c = await text(id);
      const { text_embeds } = await c.txt(c.tok(texts, { padding: true, truncation: true }));
      const d = text_embeds.data as Float32Array, n = d.length / texts.length;
      out = texts.map((_, i) => norm(d.slice(i * n, (i + 1) * n)));
    }
    postMessage({ id, out });
  } catch (e: any) {
    postMessage({ id, err: e?.message ?? String(e) });
  }
};
