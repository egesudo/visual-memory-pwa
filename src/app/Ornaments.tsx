// Ornaments: the floral page frame (indigo leaves, gold accents) and one icon per category.
import type { CategoryId } from './data';

// Leaf: a pointed lens, 18 long, pointing along +x from the origin.
const LEAF = 'M0 0C4-5.5 13-5.5 18 0C13 5.5 4 5.5 0 0Z';
const leaf = (x: number, y: number, deg: number, scale = 1, cls = '') => (
  <path d={LEAF} class={cls} transform={`translate(${x} ${y}) rotate(${deg}) scale(${scale})`} />
);

/**
 * Corner spray, drawn for the top-left corner: a scroll that curls at both ends, leaves fanning from it,
 * one gold leaf and a few dots. Leaves follow the screen's color (currentColor), gold stays gold.
 */
export const Sprig = ({ at, class: cls = 'sprig' }: { at: 'tl' | 'tr' | 'bl' | 'br'; class?: string }) => (
  <svg class={`${cls} ${at}`} viewBox="0 0 88 88" aria-hidden="true">
    <path class="vine" d="M9 52C9 30 30 9 52 9M52 9c7 0 10 5 7 9c-2 3-7 2-6-2M9 52c0 7 5 10 9 7c3-2 2-7-2-6" />
    <path class="vine thin" d="M22 66c0-8 4-14 10-17M66 22c-8 0-14 4-17 10" />
    {leaf(16, 16, -135, 1.15)}{leaf(12, 26, -100, 1)}{leaf(26, 12, -170, 1)}
    {leaf(22, 22, 45, 1.2)}{leaf(30, 18, 20, 0.9)}{leaf(18, 30, 70, 0.9)}
    {leaf(40, 34, 40, 0.75, 'gold')}{leaf(34, 40, 50, 0.65, 'gold')}
    <circle cx="62" cy="14" r="1.8" /><circle cx="68" cy="19" r="1.3" class="gold" /><circle cx="14" cy="62" r="1.8" />
    <circle cx="19" cy="68" r="1.3" class="gold" /><circle cx="44" cy="22" r="1.2" /><circle cx="22" cy="44" r="1.2" />
  </svg>
);

/** Center ornament on the top and bottom lines: a three-leaf crown between two scrolls. */
const Crown = ({ at }: { at: 'top' | 'bottom' }) => (
  <svg class={`crown ${at}`} viewBox="0 0 72 22" aria-hidden="true">
    <path class="vine" d="M30 15C22 15 18 9 11 11c-4 1-4 6 0 6M42 15C50 15 54 9 61 11c4 1 4 6 0 6M4 13H1M68 13h3" />
    {leaf(36, 17, -90, 0.8)}{leaf(35, 16, -130, 0.6)}{leaf(37, 16, -50, 0.6)}
    <circle cx="36" cy="18.5" r="1.4" class="gold" />
  </svg>
);

/** Small ornament in the middle of the side lines. */
const Knot = ({ at }: { at: 'left' | 'right' }) => (
  <svg class={`knot ${at}`} viewBox="0 0 16 40" aria-hidden="true">
    <path class="vine" d="M8 6c-5 3-5 8 0 10M8 34c-5-3-5-8 0-10M8 6c5 3 5 8 0 10M8 34c5-3 5-8 0-10" />
    <path class="gold" d="M8 16l3 4-3 4-3-4z" />
  </svg>
);

/** The page frame: a gold outer line, a colored inner line and the ornaments. Color follows the screen. */
export const Frame = () => (
  <div class="frame" aria-hidden="true">
    <Sprig at="tl" /><Sprig at="tr" /><Sprig at="bl" /><Sprig at="br" />
    <Crown at="top" /><Crown at="bottom" /><Knot at="left" /><Knot at="right" />
  </div>
);

const ICON: Record<CategoryId, preact.JSX.Element> = {
  places: ( // torii gate
    <>
      <path d="M2 7.5Q16 4 30 7.5V10.5Q16 7.5 2 10.5Z" />
      <rect x="6" y="10" width="20" height="2.6" />
      <rect x="4.5" y="15.5" width="23" height="2.4" />
      <rect x="8.6" y="11" width="2.8" height="18" />
      <rect x="20.6" y="11" width="2.8" height="18" />
    </>
  ),
  events: ( // paper lantern (chōchin)
    <>
      <path d="M16 1V4" fill="none" />
      <rect x="11.5" y="4" width="9" height="3" rx="1" />
      <ellipse cx="16" cy="16.5" rx="9" ry="9.5" />
      <path d="M8 13.5H24M7.2 17H24.8M8 20.5H24" class="rib" fill="none" />
      <rect x="11.5" y="25.5" width="9" height="3" rx="1" />
    </>
  ),
  lessons: ( // open book
    <>
      <path d="M3 8Q10 5.5 16 9Q22 5.5 29 8V26Q22 23.5 16 27Q10 23.5 3 26Z" />
      <path d="M16 9V27M6.5 12.5Q10 11.5 13 13M6.5 16.5Q10 15.5 13 17M19 13Q22 11.5 25.5 12.5M19 17Q22 15.5 25.5 16.5" class="rib" fill="none" />
    </>
  ),
  activities: ( // Mount Fuji with the sun
    <>
      <circle cx="24.5" cy="8" r="3.6" />
      <path d="M2 27L11.5 13.5Q16 10.5 20.5 13.5L30 27Z" />
      <path d="M11.5 13.5Q16 10.5 20.5 13.5L19 15.5L17.5 14.2L16 15.8L14.5 14.2L13 15.5Z" class="snow" />
    </>
  ),
  career: ( // koinobori: carp streamers, a wish for rising and success
    <>
      <path d="M5 3V30" fill="none" />
      <circle cx="5" cy="2.6" r="1.6" />
      <path d="M6 4.5Q18 3.5 24 7.5L29.5 5L27 10L29.5 15L24 12.5Q18 16.5 6 15.5Z" />
      <path d="M11.5 6Q13.5 10 11.5 14M16.5 5.8Q18.5 10 16.5 14.2" class="rib" fill="none" />
      <path d="M6 18Q15 17.2 20 20L24.5 18.2L22.8 22L24.5 25.8L20 24Q15 26.8 6 26Z" />
      <path d="M11.5 19Q13 22 11.5 25" class="rib" fill="none" />
    </>
  ),
  shopping: ( // furoshiki: a cloth-wrapped bundle tied on top
    <>
      <path d="M11 12.5Q7.5 6.5 11.5 4Q15 6 15.2 11.5ZM21 12.5Q24.5 6.5 20.5 4Q17 6 16.8 11.5Z" />
      <path d="M5 15Q3.5 28 16 28.5Q28.5 28 27 15Q22 11.2 16 11.2Q10 11.2 5 15Z" />
      <path d="M8.5 19Q16 23 23.5 19M8 23.5Q16 27.5 24 23.5" class="rib" fill="none" />
      <circle cx="16" cy="11.8" r="2.2" />
    </>
  ),
};

/** Category icon: color fill with a sumi ink outline, like the rest of the app. */
export const CatIcon = ({ cat, color, class: cls = 'cat-icon' }: { cat: CategoryId; color: string; class?: string }) => (
  <svg class={cls} viewBox="0 0 32 32" style={{ fill: color }} aria-hidden="true">{ICON[cat]}</svg>
);
