// Local database: photos stay on the phone, only a thumbnail and the analysis are stored.
import Dexie, { type Table } from 'dexie';
import type { CategoryId, Item } from '../app/data';

export interface PhotoRec {
  id?: number; name: string; size: number; lastMod: number;
  taken?: number; lat?: number; lon?: number; camera: boolean; png: boolean;
  // Images are stored as ArrayBuffers: iOS Safari sometimes cannot open Blobs read back from IndexedDB
  // (they show as a broken "?" image). Older records may still hold Blobs.
  thumb: ArrayBuffer | Blob; work?: ArrayBuffer | Blob; // work: larger copy for OCR, kept for the detail screen
  status: 0 | 1;                  // 0 = waiting, 1 = analyzed
  ocr?: string; emb?: Float32Array; title?: string; desc?: string;
  cat?: CategoryId | null; sub?: string; source?: string; tags?: string[]; kept?: 0 | 1;
  score?: number; margin?: number; // match strength, and how sure the category choice was (near copies follow the surer)
  page?: string; // the kind of page it shows (engine/page.ts), if its text tells
  edited?: 0 | 1; // 1 = the user chose the category or tags; missing on older records, where it is not known
  perf?: { ocr: number; clip: number; total: number }; // ms per photo, for speed tuning
  tries?: number; // analysis attempts; a photo that closed the app twice is skipped, so a scan never loops on it
}

export const db = new Dexie('visual-memory') as Dexie & { photos: Table<PhotoRec, number> };
db.version(1).stores({ photos: '++id, status, [name+size+lastMod]' });

/** A fresh Blob for a stored image, made in memory each time it is read. */
export const asBlob = (b: ArrayBuffer | Blob) => (b instanceof Blob ? b : new Blob([b], { type: 'image/jpeg' }));

export function toItem(r: PhotoRec): Item {
  return {
    id: r.id!, title: r.title ?? r.name, cat: r.cat ?? null, sub: r.sub ?? '', source: r.source ?? '',
    date: new Date(r.taken ?? r.lastMod).toISOString(), tags: r.tags ?? [], desc: r.desc ?? '',
    ocr: r.ocr || undefined, kept: r.kept !== 0, thumb: asBlob(r.thumb),
    place: r.lat != null && r.lon != null ? `${r.lat.toFixed(4)}, ${r.lon.toFixed(4)}` : undefined,
  };
}

export async function loadItems() {
  const rows = await db.photos.where('status').equals(1).reverse().sortBy('lastMod');
  for (const r of rows) { // move older Blob thumbnails to ArrayBuffers, once
    if (!(r.thumb instanceof Blob)) continue;
    try { r.thumb = await r.thumb.arrayBuffer(); await db.photos.update(r.id!, { thumb: r.thumb }); } catch { /* unreadable: shows its icon */ }
  }
  return rows.map(toItem);
}
export const pendingCount = () => db.photos.where('status').equals(0).count();

/** Saves the user's corrections (category, tags, keep/release). */
export function saveEdit(id: number, patch: Partial<Item>) {
  const p: Partial<PhotoRec> = {};
  if ('cat' in patch) p.cat = patch.cat;
  if ('sub' in patch) p.sub = patch.sub;
  if (patch.tags) p.tags = patch.tags;
  if ('kept' in patch) p.kept = patch.kept ? 1 : 0;
  if ('cat' in patch || 'sub' in patch || patch.tags) p.edited = 1; // the scan never changes it again
  if ('cat' in patch) p.margin = 2; // a scan gives 1 at most, so copies follow the user's choice
  return db.photos.update(id, p as any);
}
