// CLIP runs here, off the main thread, so the 3D lake keeps animating smoothly while photos are analyzed.
import {
  AutoProcessor, AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage,
} from '@huggingface/transformers';

const MODEL = 'Xenova/clip-vit-base-patch32';
interface Clip { proc: any; tok: any; vis: any; txt: any }
let clipP: Promise<Clip> | undefined;

/** Loads CLIP once; download progress is reported to the request that started the load. */
function load(id: number) {
  return (clipP ??= (async () => {
    const files = new Map<string, [number, number]>();
    const progress_callback = (p: any) => {
      if (p.status !== 'progress' || !p.total) return;
      files.set(p.file, [p.loaded, p.total]);
      let l = 0, t = 0;
      files.forEach(([a, b]) => { l += a; t += b; });
      postMessage({ id, pct: l / t });
    };
    // WASM + 8-bit models: the safest choice for iPhone memory.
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

self.onmessage = async ({ data: { id, op, arg } }: MessageEvent<{ id: number; op: 'load' | 'image' | 'texts'; arg?: any }>) => {
  try {
    const c = await load(id);
    let out: Float32Array[] = [];
    if (op === 'image') {
      const { image_embeds } = await c.vis(await c.proc(await RawImage.fromBlob(arg as Blob)));
      out = [norm(image_embeds.data as Float32Array)];
    } else if (op === 'texts') {
      const texts = arg as string[];
      const { text_embeds } = await c.txt(c.tok(texts, { padding: true, truncation: true }));
      const d = text_embeds.data as Float32Array, n = d.length / texts.length;
      out = texts.map((_, i) => norm(d.slice(i * n, (i + 1) * n)));
    }
    postMessage({ id, out });
  } catch (e: any) {
    postMessage({ id, err: e?.message ?? String(e) });
  }
};
