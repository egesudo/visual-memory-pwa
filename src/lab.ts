// Scene lab: compare styles and camera stations of the 3D lake.
// ?style=hybrid|ukiyoe|clay|sumi&station=wide|net|baskets|float|sky (used by the screenshot script).
import '@fontsource/zen-kaku-gothic-new/latin-400.css';
import { createWorld, type Station } from './three/world';
import { STYLES, type StyleId } from './three/palette';

const world = createWorld(document.getElementById('c') as HTMLCanvasElement);
const box = document.getElementById('styles')!;
const paper = document.getElementById('paper')!;
const STATIONS: Station[] = ['wide', 'net', 'baskets', 'float', 'sky'];
const q = new URLSearchParams(location.search);
let style = (q.get('style') as StyleId) in STYLES ? (q.get('style') as StyleId) : 'hybrid';
let station = STATIONS.includes(q.get('station') as Station) ? (q.get('station') as Station) : 'wide';

function apply() {
  world.setStyle(style);
  world.setStation(station);
  paper.style.setProperty('--paper', String(STYLES[style].paper));
  box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === style || b.dataset.id === station)));
  history.replaceState(null, '', `?style=${style}&station=${station}`);
}
const button = (label: string, id: string, onClick: () => void) => {
  const b = document.createElement('button');
  b.textContent = label; b.dataset.id = id; b.onclick = () => { onClick(); apply(); };
  box.append(b, ' ');
};
for (const id of Object.keys(STYLES) as StyleId[]) button(STYLES[id].name, id, () => { style = id; });
box.append(document.createElement('br'));
for (const s of STATIONS) button(s, s, () => { station = s; });

const calm = document.getElementById('calm') as HTMLInputElement;
calm.checked = matchMedia('(prefers-reduced-motion: reduce)').matches;
world.setReducedMotion(calm.checked);
calm.onchange = () => world.setReducedMotion(calm.checked);

const stats = document.getElementById('stats')!;
setInterval(() => { const s = world.stats(); stats.textContent = `${s.fps} fps · ${s.triangles.toLocaleString('tr-TR')} üçgen`; }, 1000);
apply();

// ?demo=catch: fake photo cards drop in every 0.9 s, as during a real scan.
if (q.get('demo') === 'catch') {
  const cats = ['places', 'events', 'lessons', 'activities', 'career', 'shopping'] as const;
  let n = 0;
  setInterval(() => {
    const c = document.createElement('canvas');
    c.width = 120; c.height = 150;
    const g = c.getContext('2d')!, h = (n * 67) % 360;
    const gr = g.createLinearGradient(0, 0, 120, 150);
    gr.addColorStop(0, `hsl(${h} 45% 70%)`); gr.addColorStop(1, `hsl(${h + 40} 40% 40%)`);
    g.fillStyle = gr; g.fillRect(0, 0, 120, 150);
    c.toBlob((b) => world.catchPhoto(b ?? undefined, cats[n++ % 6]));
  }, 900);
}
// ?demo=leap: koi leap from the net into each category basket; ?demo=wait|caught: float modes.
if (q.get('demo') === 'leap') {
  const cats = ['places', 'events', 'lessons', 'activities', 'career', 'shopping'] as const;
  let n = 0;
  setInterval(() => {
    const c = document.createElement('canvas');
    c.width = 120; c.height = 150;
    const g = c.getContext('2d')!;
    g.fillStyle = `hsl(${(n * 67) % 360} 45% 60%)`; g.fillRect(0, 0, 120, 150);
    c.toBlob((b) => world.leap(cats[n++ % 6], b ?? undefined, () => {}));
  }, 320);
  setInterval(() => world.overflow(), 4000);
}
if (q.get('demo') === 'wait' || q.get('demo') === 'caught') world.setFloatMode('wait');
if (q.get('demo') === 'caught') setTimeout(() => world.setFloatMode('caught'), 2100);
