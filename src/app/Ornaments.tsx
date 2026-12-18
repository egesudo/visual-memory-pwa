// Japanese ornaments: the screen frame with kanamono corner fittings, and one icon per category.
import type { CategoryId } from './data';

/** Corner fitting (kanamono) as on a tansu chest, drawn for the top-left corner. */
const Corner = ({ at }: { at: 'tl' | 'tr' | 'bl' | 'br' }) => (
  <svg class={`kanamono ${at}`} viewBox="0 0 40 40" aria-hidden="true">
    <path d="M0 0H40V6Q31 6 28 10Q25 13 20 13Q13 13 13 20Q13 25 10 28Q6 31 6 40H0Z" />
    <circle cx="7" cy="7" r="3.2" class="rivet" />
    <circle cx="7" cy="7" r="1.2" />
    <circle cx="33" cy="3" r="1.2" />
    <circle cx="3" cy="33" r="1.2" />
  </svg>
);

/** A thin framed border around the screen; its color follows the current screen. */
export const Frame = ({ color }: { color: string }) => (
  <div class="frame" style={{ '--frame': color }} aria-hidden="true">
    <Corner at="tl" /><Corner at="tr" /><Corner at="bl" /><Corner at="br" />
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
};

/** Category icon: color fill with a sumi ink outline, like the rest of the app. */
export const CatIcon = ({ cat, color, class: cls = 'cat-icon' }: { cat: CategoryId; color: string; class?: string }) => (
  <svg class={cls} viewBox="0 0 32 32" style={{ fill: color }} aria-hidden="true">{ICON[cat]}</svg>
);
