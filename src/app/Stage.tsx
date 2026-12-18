import { useEffect, useRef, useState } from 'preact/hooks';
import painting from '../assets/lake/base.jpg';
import type { Category, Station, World } from '../three/world';

export type StageStation = Station | 'off';

// The live world, so screens outside this component (scan) can trigger 3D moments.
let live: World | null = null;
export const stageCatch = (thumb: Blob | undefined, cat: Category | null) => live?.catchPhoto(thumb, cat);
/** Without a 3D world (no WebGL yet or at all) the landing fires at once, so counts still fill. */
export const stageLeap = (cat: Category, thumb: Blob | undefined, onLand: () => void) => (live ? live.leap(cat, thumb, onLand) : onLand());
export const stageOverflow = () => live?.overflow();
/** A live, moving lake is on screen (WebGL works and motion is not reduced): its koi can be tapped. */
export const stageLive = () => !!live && !matchMedia('(prefers-reduced-motion: reduce)').matches;
export const stageFloat = (mode: 'cycle' | 'wait' | 'caught') => live?.setFloatMode(mode);

const hasWebGL = (() => {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
})();

/**
 * The painted lake behind the top of every screen, brought to life with three.js (loaded lazily, so the
 * first screen paints fast). Without WebGL the painting is shown still.
 */
export function Stage({ station, busy = false }: { station: StageStation; busy?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const latest = useRef({ station, busy });
  const [failed, setFailed] = useState(!hasWebGL);
  latest.current = { station, busy };

  const apply = () => {
    const w = world.current, { station: s, busy: b } = latest.current;
    if (!w) return;
    w.setActive(s !== 'off');
    if (s !== 'off') w.setStation(s);
    w.setBusy(b);
  };

  useEffect(() => {
    if (failed) return;
    let alive = true;
    import('../three/world').then(({ createWorld }) => {
      if (!alive || !canvas.current) return;
      world.current = live = createWorld(canvas.current);
      world.current.setReducedMotion(matchMedia('(prefers-reduced-motion: reduce)').matches);
      apply();
    }).catch(() => setFailed(true));
    return () => { alive = false; world.current?.dispose(); world.current = live = null; };
  }, []);
  useEffect(apply, [station, busy]);

  return (
    <div class="lake-stage" role="img" aria-label="Fuji dağı ve batan güneşin önünde bir göl: teknesinde olta tutan balıkçı, sudaki tori kapısı, taş fener, nilüferler ve koi balıkları">
      {failed ? <img class="still" src={painting} alt="" /> : <canvas ref={canvas} />}
      <div class="paper" />
    </div>
  );
}
