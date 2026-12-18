// The koi mark used in thumbnails and lists.
export const FISH_PATH = 'M2 10 Q14 0 28 6 L38 1 L35 10 L38 19 L28 14 Q14 20 2 10Z';

export function Fish({ color = 'var(--shu)', class: cls, style }: { color?: string; class?: string; style?: Record<string, string> }) {
  return (
    <svg class={cls} style={style} viewBox="0 0 40 20" aria-hidden="true">
      {/* fill via style: CSS variables are not reliable in SVG presentation attributes */}
      <path d={FISH_PATH} style={{ fill: color }} />
      <circle cx="9" cy="9" r="1.3" fill="#F4F4F0" />
    </svg>
  );
}
