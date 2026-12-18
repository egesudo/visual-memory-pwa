// Local database: photos stay on the phone, only a thumbnail and the analysis are stored.
import Dexie, { type Table } from 'dexie';
import type { CategoryId, Item } from '../app/data';

export interface PhotoRec {
  id?: number; name: string; size: number; lastMod: number;
  taken?: number; lat?: number; lon?: number; camera: boolean; png: boolean;
  thumb: Blob; work?: Blob;       // work: larger copy for OCR, deleted after analysis
  status: 0 | 1;                  // 0 = waiting, 1 = analyzed
  ocr?: string; emb?: Float32Array; title?: string; desc?: string;
  cat?: CategoryId | null; sub?: string; source?: string; tags?: string[]; kept?: 0 | 1;
}

export const db = new Dexie('visual-memory') as Dexie & { photos: Table<PhotoRec, number> };
db.version(1).stores({ photos: '++id, status, [name+size+lastMod]' });

export function toItem(r: PhotoRec): Item {
  return {
    id: r.id!, title: r.title ?? r.name, cat: r.cat ?? null, sub: r.sub ?? '', source: r.source ?? '',
    date: new Date(r.taken ?? r.lastMod).toISOString(), tags: r.tags ?? [], desc: r.desc ?? '',
    ocr: r.ocr || undefined, kept: r.kept !== 0, thumb: r.thumb,
    place: r.lat != null && r.lon != null ? `${r.lat.toFixed(4)}, ${r.lon.toFixed(4)}` : undefined,
  };
}

export const loadItems = async () => (await db.photos.where('status').equals(1).reverse().sortBy('lastMod')).map(toItem);
export const pendingCount = () => db.photos.where('status').equals(0).count();

/** Saves the user's corrections (category, tags, keep/release). */
export function saveEdit(id: number, patch: Partial<Item>) {
  const p: Partial<PhotoRec> = {};
  if ('cat' in patch) p.cat = patch.cat;
  if ('sub' in patch) p.sub = patch.sub;
  if (patch.tags) p.tags = patch.tags;
  if ('kept' in patch) p.kept = patch.kept ? 1 : 0;
  return db.photos.update(id, p as any);
}
