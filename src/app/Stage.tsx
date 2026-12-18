import { useEffect, useRef, useState } from 'preact/hooks';
import { Lake } from './Lake';
import type { Category, Station, World } from '../three/world';

export type StageStation = Station | 'off';

// The live world, so screens outside this component (scan) can trigger 3D moments.
let live: World | null = null;
export const stageCatch = (thumb: Blob | undefined, cat: Category | null) => live?.catchPhoto(thumb, cat);
/** Without a 3D world (no WebGL yet or at all) the landing fires at once, so counts still fill. */
export const stageLeap = (cat: Category, thumb: Blob | undefined, onLand: () => void) => (live ? live.leap(cat, thumb, onLand) : onLand());
export const stageOverflow = () => live?.overflow();
export const stageFloat = (mode: 'cycle' | 'wait' | 'caught') => live?.setFloatMode(mode);

const hasWebGL = (() => {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
})();

/**
 * The persistent 3D lake behind the top of every screen. three.js loads lazily, so the
 * first screen paints fast; without WebGL the flat SVG lake is shown instead.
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
    <div class="lake-stage" role="img" aria-label="Sisli bir gölde, ahşap teknesinde olta tutan balıkçı; suda tori kapısı ve koi balıkları">
      {failed ? <Lake /> : <canvas ref={canvas} />}
      <div class="paper" />
    </div>
  );
}
