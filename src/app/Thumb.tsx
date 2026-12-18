import { useEffect, useMemo } from 'preact/hooks';
import { Fish } from './Lake';

/** Shows the stored thumbnail, or a fish in the category color if there is none. */
export function Thumb({ blob, color, alt = '' }: { blob?: Blob; color: string; alt?: string }) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : ''), [blob]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url ? <img src={url} alt={alt} loading="lazy" decoding="async" /> : <Fish color={color} />;
}
