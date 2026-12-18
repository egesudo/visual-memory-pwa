// Welcome illustration: a hanging scroll (kakejiku) with "koi no takinobori", the koi that climbs the
// waterfall. Photo cards flow down the falls and the koi leaps to catch one: catching a hidden memory.

const CARDS = [0, 1, 2]; // photo cards falling one after another
const FALL_LINES = [38, 42, 46, 50];

export function WelcomeArt() {
  return (
    <svg class="welcome-art" viewBox="0 0 100 214" aria-hidden="true">
      <defs>
        <clipPath id="ka-panel"><rect x="22" y="30" width="56" height="152" /></clipPath>
      </defs>
      <g class="ka-scroll">
        {/* cord and hook */}
        <path d="M24 14L50 3L76 14" class="ka-cord" />
        <circle cx="50" cy="3" r="2" class="ka-gold" />
        {/* mounting: indigo silk with gold ichimonji bands */}
        <rect x="15" y="16" width="70" height="178" class="ka-silk" />
        <rect x="22" y="26" width="56" height="3" class="ka-gold" />
        <rect x="22" y="183" width="56" height="3" class="ka-gold" />
        <rect x="22" y="30" width="56" height="152" class="ka-paper" />
        <g clip-path="url(#ka-panel)">
          <circle cx="63" cy="48" r="9" class="ka-moon" />
          <path d="M22 78Q32 66 40 72Q50 60 60 70Q70 62 78 68V96H22Z" class="ka-far" />
          {/* cliffs either side of the falls */}
          <path d="M22 70Q30 76 34 92Q31 120 36 150L22 156Z" class="ka-rock" />
          <path d="M78 74Q66 80 56 92Q60 122 54 150L78 156Z" class="ka-rock" />
          <path d="M25 80Q30 86 31 96M24 104Q29 110 30 122M70 84Q64 90 60 100M75 110Q66 116 62 128" class="ka-crack" />
          {/* a pine clinging to the left cliff */}
          <path d="M28 76Q31 70 36 68" class="ka-branch" />
          <ellipse cx="37" cy="66" rx="6" ry="2.6" class="ka-pine" />
          <ellipse cx="31" cy="71" rx="4.5" ry="2" class="ka-pine" />
          {/* the waterfall */}
          <rect x="35" y="84" width="20" height="78" class="ka-water" />
          {FALL_LINES.map((x) => <path d={`M${x} 84V162`} class="ka-fall" />)}
          {/* photo cards riding the falls */}
          {CARDS.map((k) => (
            <g class={`ka-card ka-c${k}`}>
              <rect x="-5" y="-6" width="10" height="12" rx=".8" class="ka-card-paper" />
              <rect x="-3.6" y="-4.6" width="7.2" height="6.6" class={k === 1 ? 'ka-card-red' : 'ka-card-sky'} />
            </g>
          ))}
          {/* pool with seigaiha */}
          <rect x="22" y="160" width="56" height="24" class="ka-pool" />
          {[26, 40, 54, 68].map((x) => (
            <g transform={`translate(${x} 172)`}>{[7, 4.5, 2].map((r) => <path d={`M${-r} 0A${r} ${r} 0 0 1 ${r} 0`} class="ka-wave" />)}</g>
          ))}
          <ellipse cx="45" cy="160" rx="16" ry="5" class="ka-mist" />
          <ellipse cx="45" cy="162" rx="9" ry="2.2" class="ka-ring" />
          {/* the koi, head up, leaping up the falls */}
          <g class="ka-koi">
            <g transform="translate(45 150) rotate(-90)">
              <path d="M2 1.5L-9 -6Q-6 1.5 -9 9Z" class="ka-red ka-tail" />
              <path d="M0 0C7 -6 22 -7 30 -1.5C33 0 33 2.5 30 3.5C22 8 7 7 0 2.5Z" class="ka-white" />
              <path d="M8 -3.8C12 -5.5 17 -5.5 20 -2.8C17 -0.8 12 -0.8 8 -3.8ZM22 -3.2C25 -4 27.5 -3.2 29 -1.5C27 -1 24.5 -1.2 22 -3.2Z" class="ka-red" />
              <circle cx="27.5" cy="0.2" r=".9" class="ka-eye" />
            </g>
          </g>
          <path d="M66 172h7v7h-7z" class="ka-seal" />
        </g>
        {/* wooden rods with end knobs */}
        <rect x="11" y="12" width="78" height="5" rx="2.5" class="ka-wood" />
        <rect x="11" y="193" width="78" height="7" rx="3.5" class="ka-wood" />
        <circle cx="10" cy="196.5" r="4.5" class="ka-knob" />
        <circle cx="90" cy="196.5" r="4.5" class="ka-knob" />
      </g>
    </svg>
  );
}
