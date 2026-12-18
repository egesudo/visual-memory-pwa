// Welcome illustration: a sumi brush ensō; inside it a koi leaps out of seigaiha waves toward a
// photo card drifting out of the circle's open end. The app's idea in one picture: catching a memory.

const WAVES = [24, 46, 68, 90, 112]; // seigaiha centres along the bottom of the circle

export function WelcomeArt() {
  return (
    <svg class="welcome-art" viewBox="0 0 140 160" aria-hidden="true">
      <defs>
        <clipPath id="enso-in"><circle cx="70" cy="80" r="47" /></clipPath>
      </defs>
      {/* waves, clipped to the inside of the circle */}
      <g clip-path="url(#enso-in)" class="wa-waves">
        {[0, 1].map((row) => WAVES.map((x) => (
          <g transform={`translate(${x + (row ? 11 : 0)} ${118 + row * 10})`}>
            {[11, 7.5, 4].map((r) => <path d={`M${-r} 0A${r} ${r} 0 0 1 ${r} 0`} />)}
          </g>
        )))}
        <rect x="0" y="128" width="140" height="40" class="wa-deep" />
      </g>
      {/* splash where the koi left the water */}
      <g class="wa-splash">
        <path d="M34 114Q38 104 44 112M48 112Q53 102 57 110" />
        <circle cx="40" cy="100" r="1.6" /><circle cx="54" cy="98" r="1.3" /><circle cx="47" cy="94" r="1" />
      </g>
      {/* the koi: body sways, tail flicks */}
      <g transform="translate(46 104) rotate(-40)">
        <g class="wa-koi">
          <g class="wa-tail"><path d="M2 1.5L-13 -8Q-8.5 1.5 -13 11Z" class="wa-red" /></g>
          <path d="M0 0C10 -9 34 -10 46 -2C50 0 50 3 46 5C34 12 10 10 0 3Z" class="wa-white" />
          <path d="M12 -5.5C18 -8 26 -8 30 -4C26 -1 18 -1 12 -5.5ZM34 -5C38 -6 42 -5 44 -2.5C41 -1.5 37 -2 34 -5Z" class="wa-red" />
          <path d="M30 6Q26 14 19 13Q23 8 27 5Z" class="wa-red" />
          <circle cx="42" cy="0.2" r="1.2" class="wa-eye" />
        </g>
      </g>
      {/* the ensō: one brush stroke, open at the top right, heavier where the brush pressed */}
      <path d="M104 38A52 52 0 1 0 118.5 59" class="wa-enso" />
      <path d="M44 35A49 49 0 0 0 96 123" class="wa-press" />
      {/* the memory: a photo card drifting out of the open end of the circle */}
      <g class="wa-card">
        <g transform="translate(98 8) rotate(12)">
          <rect width="30" height="36" rx="1.5" class="wa-paper" />
          <rect x="3" y="3" width="24" height="22" class="wa-sky" />
          <circle cx="20" cy="9" r="3.2" class="wa-sun" />
          <path d="M3 25L12 13.5Q15 11.5 18 13.5L27 25Z" class="wa-fuji" />
          <path d="M12 13.5Q15 11.5 18 13.5L16.6 15.2L15 14L13.4 15.2Z" class="wa-snow" />
        </g>
      </g>
      <path d="M92 44l1.6 3.4 3.4 1.6-3.4 1.6-1.6 3.4-1.6-3.4-3.4-1.6 3.4-1.6z" class="wa-glint" />
      {/* two sakura petals on the wind */}
      <path d="M0 0C3 -4 8 -3 8 1C5 2 2 3 0 0Z" class="wa-petal wa-p1" />
      <path d="M0 0C3 -4 8 -3 8 1C5 2 2 3 0 0Z" class="wa-petal wa-p2" />
    </svg>
  );
}
