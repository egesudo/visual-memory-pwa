import { useEffect, useMemo, useState } from 'preact/hooks';
import { Fish } from './Lake';
import { CatIcon } from './Ornaments';
import type { CategoryId } from './data';

/** Shows the stored thumbnail; if there is none or it cannot be opened, the category icon (or a fish). */
export function Thumb({ blob, color, cat, alt = '' }: { blob?: Blob; color: string; cat?: CategoryId | null; alt?: string }) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : ''), [blob]);
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); return () => { if (url) URL.revokeObjectURL(url); }; }, [url]);
  if (url && !broken) return <img src={url} alt={alt} decoding="async" onError={() => setBroken(true)} />;
  return cat ? <CatIcon cat={cat} color={color} class="thumb-icon" /> : <Fish color={color} />;
}
