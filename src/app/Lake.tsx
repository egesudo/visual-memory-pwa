import type { ComponentChildren } from 'preact';

/** Woodblock-style lake: mist, ink mountains, seigaiha water, a small boat and a fisherman. */
export function Lake({ children }: { children?: ComponentChildren }) {
  return (
    <div class="lake">
      <svg viewBox="0 0 390 260" role="img" aria-label="Sisli bir gölde küçük bir teknede olta tutan balıkçı">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#F1F4F1" />
            <stop offset="1" stop-color="#DCE5E1" />
          </linearGradient>
          <pattern id="seigaiha" width="20" height="10" patternUnits="userSpaceOnUse">
            {[[10, 5], [0, 10], [20, 10]].map(([cx, cy]) => (
              <g fill="#C6D4D1" stroke="#1D3A63" stroke-width="0.6" stroke-opacity="0.35">
                <circle cx={cx} cy={cy} r="10" /><circle cx={cx} cy={cy} r="7" /><circle cx={cx} cy={cy} r="4" />
              </g>
            ))}
          </pattern>
        </defs>
        <rect width="390" height="260" fill="url(#sky)" />
        <circle cx="306" cy="58" r="26" fill="#C4973B" opacity="0.3" />
        <path d="M0 150 L52 104 L88 126 L140 84 L196 132 L238 112 L290 150Z" fill="#24262B" opacity="0.1" />
        <path d="M150 150 L214 118 L252 136 L318 96 L390 140 L390 150Z" fill="#24262B" opacity="0.18" />
        <rect y="150" width="390" height="110" fill="url(#seigaiha)" />
        <rect y="150" width="390" height="14" fill="#DCE5E1" opacity="0.7" />
        <g class="boat">
          <path d="M126 158 H214 Q206 174 178 176 H160 Q132 174 126 158Z" fill="#24262B" />
          <path d="M164 158 V140 Q166 132 172 132 Q178 132 179 140 V158Z" fill="#1D3A63" />
          <path d="M156 134 L172 118 L188 134Z" fill="#B9975B" />
          <path d="M178 142 Q232 92 290 118" fill="none" stroke="#24262B" stroke-width="1.4" />
          <path d="M290 118 L290 172" stroke="#24262B" stroke-width="0.6" opacity="0.6" />
        </g>
        <g class="bobber">
          <circle cx="290" cy="174" r="4" fill="#F4F4F0" />
          <path d="M286 174 A4 4 0 0 1 294 174Z" fill="#C0392B" />
        </g>
        <path d="M268 182 Q290 178 312 182" fill="none" stroke="#F4F4F0" stroke-width="1" opacity="0.8" />
      </svg>
      {children}
    </div>
  );
}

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
