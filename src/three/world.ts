// The lake: the painting (src/assets/lake, layers made by scripts/make-lake.mjs) brought to life. The water
// shimmers and its reflections ripple, the boat rocks, the pine sways, the fisherman casts his rod (drawn here: it
// was taken out of the painting) and the lantern swings from its tip, koi swim, petals fall; photo cards drop in while scanning, leap
// into the six jars on the boat while sorting, and the lantern answers while asking. Each app screen frames a
// part of the painting. Everything is placed in the painting's own pixels (x right, y down; drawn at (x, -y)).
import * as THREE from 'three';
import baseUrl from '../assets/lake/base.jpg';
import spritesUrl from '../assets/lake/sprites.png';
import { LAYOUT } from '../assets/lake/layout';

export type Station = 'wide' | 'net' | 'baskets' | 'float' | 'sky';
export type Category = 'places' | 'events' | 'lessons' | 'activities' | 'career' | 'shopping';

export interface World {
  setReducedMotion(on: boolean): void;
  setStation(s: Station): void;
  setActive(on: boolean): void; // false: stage hidden, stop rendering
  setBusy(on: boolean): void;   // true: AI is analyzing, render lighter
  /** Scanning: a photo card drops onto the water, becomes a koi and swims into the net. */
  catchPhoto(thumb: Blob | undefined, cat: Category | null): void;
  /** Sorting: the photo leaps like a fish from the net into its category's jar; onLand fires as it drops in. */
  leap(cat: Category, thumb: Blob | undefined, onLand?: () => void): void;
  /** End of sorting: every jar that got photos spills over. */
  overflow(): void;
  /** Ask: 'wait' = the float is cast and twitches while searching, 'caught' = it is pulled under and a koi leaps, 'cycle' = calm. */
  setFloatMode(mode: 'cycle' | 'wait' | 'caught'): void;
  /** koi: where the koi are now, in canvas CSS px (for the lab and tests). */
  stats(): { fps: number; triangles: number; calls: number; koi: [number, number][] };
  dispose(): void;
}

// --- the painting's places --------------------------------------------------------------------------
const [W, H] = LAYOUT.size;
const HORIZON = 660;
/** How big things look at a water line y (1 = the boat's water line; the lake recedes toward the horizon). */
const depth = (y: number) => Math.min(4, Math.max(0.12, (y - 652) / 330));
const NET = { x: 1021, y: 960 };
/** Where the cast float lands (the sun's path, clear of the lantern) and where it is reeled to before it is lifted out. */
const LAND = { x: 990, y: 798 }, NEAR = { x: 960, y: 850 };
/** The rod at rest, from the fisherman's hands (its pivot) to the tip, and the fishing line's guides along it. */
const ROD = [[704, 826], ...LAYOUT.rod.slice(0, -1)] as const;
const ROD_TIP = { x: ROD[ROD.length - 1][0], y: ROD[ROD.length - 1][1] };
const STONE_LANTERN = { x: 278, y: 895 };
const SUN = { x: 916, y: 282 };
const BOAT = { x: 786, y: 942 };
/** The six jars on the boat, one per category: where a leaping photo drops in. */
const JARS: Record<Category, { x: number; y: number }> = {
  places: { x: 729, y: 897 }, events: { x: 758, y: 885 }, lessons: { x: 792, y: 906 },
  activities: { x: 818, y: 889 }, career: { x: 854, y: 910 }, shopping: { x: 881, y: 897 },
};
const CAT_COLOR: Record<Category, string> = {
  places: '#1F4068', events: '#CC4430', lessons: '#2A2D33', activities: '#6F7F47', career: '#6A4C8C', shopping: '#2E7A74',
};
const CARD_WHITE = '#F7F2E8', FOAM = '#F2EBDA';
// Regions (painting px) that move: boat with fisherman and jars, lily pads; the water is the rest below the horizon.
const BOAT_POLY = [[502, 922], [556, 897], [568, 812], [596, 757], [696, 754], [716, 822], [746, 848], [956, 868], [1022, 905], [1072, 940], [1068, 984], [996, 998], [656, 998], [556, 979]];
const ISLAND_POLY = [[96, 1102], [116, 1022], [216, 982], [256, 792], [336, 792], [356, 982], [476, 982], [521, 1052], [516, 1102], [356, 1114], [206, 1114]];
const TRUNK_POLY = [[0, 592], [70, 630], [96, 900], [70, 1300], [0, 1300]];
const PADS = [[392, 1224, 92, 42], [899, 1302, 95, 47], [461, 1414, 180, 97], [806, 1552, 165, 80]];
const TORII_LEGS = [[449, 652, 37, 115], [656, 652, 38, 115]];
// Where the water mirrors something (torii, boat, the sun's path): those reflections ripple more.
const REFLECTIONS = [[440, 662, 260, 200], [520, 990, 560, 70], [830, 662, 230, 240]];
const PINE = [[333, 169, 190, 62], [583, 106, 158, 62], [546, 310, 158, 58], [118, 378, 128, 62], [260, 551, 132, 52]];
/** What each screen shows: the smallest view of the screen's shape that holds this part of the painting. */
const FOCUS: Record<Station, { x0: number; y0: number; x1: number; y1: number }> = {
  wide: { x0: 0, y0: 0, x1: W, y1: H },
  net: { x0: 470, y0: 560, x1: 1150, y1: 1130 },
  baskets: { x0: 560, y0: 700, x1: 1110, y1: 1040 },
  float: { x0: 720, y0: 470, x1: 1100, y1: 1040 },
  sky: { x0: 560, y0: 120, x1: W, y1: 700 },
};

// --- small helpers -----------------------------------------------------------------------------------
function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d')!);
  return new THREE.CanvasTexture(c);
}
const glowTex = canvasTexture(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
});
const dotTex = canvasTexture(32, 32, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(16, 16, 14, 9, 0.6, 0, Math.PI * 2); g.fill(); });
// The cast float: red cap, white body, a short dark stem.
const floatTex = canvasTexture(32, 48, (g) => {
  g.fillStyle = '#3A2A20'; g.fillRect(15, 0, 2, 12);
  g.fillStyle = '#D23B2A'; g.beginPath(); g.ellipse(16, 24, 9, 12, 0, Math.PI, 0); g.fill();
  g.fillStyle = '#F4EEE2'; g.beginPath(); g.ellipse(16, 24, 9, 14, 0, 0, Math.PI); g.fill();
  g.strokeStyle = 'rgba(40,25,15,.55)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(16, 25, 9, 13, 0, 0, Math.PI * 2); g.stroke();
});
// A forked koi tail for leaping photo cards.
const tailTex = canvasTexture(64, 64, (g) => {
  g.fillStyle = '#E0592F';
  g.beginPath(); g.moveTo(64, 32); g.quadraticCurveTo(30, 20, 2, 4); g.quadraticCurveTo(18, 32, 2, 60); g.quadraticCurveTo(30, 44, 64, 32); g.fill();
});

/** Which parts of the painting move, as a soft mask: red = water (full where it mirrors something), green = boat,
 *  blue = lily pads, alpha = pine foliage. */
function motionMask() {
  const S = 0.125, w = Math.ceil(W * S), h = Math.ceil(H * S);
  const layer = (draw: (g: CanvasRenderingContext2D) => void) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = c.getContext('2d')!;
    g.scale(S, S); g.fillStyle = g.strokeStyle = '#fff';
    draw(g);
    return g.getImageData(0, 0, w, h).data;
  };
  const poly = (g: CanvasRenderingContext2D, pts: number[][]) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  const pads = (g: CanvasRenderingContext2D) => PADS.forEach(([x, y, rx, ry]) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); });
  const boat = (g: CanvasRenderingContext2D) => poly(g, BOAT_POLY);
  const water = layer((g) => {
    g.fillStyle = 'rgba(255,255,255,.6)';
    g.fillRect(0, HORIZON, W, H - HORIZON);
    g.fillStyle = '#fff';
    REFLECTIONS.forEach(([x, y, rw, rh]) => g.fillRect(x, y, rw, rh));
    g.globalCompositeOperation = 'destination-out';
    poly(g, BOAT_POLY); poly(g, ISLAND_POLY); poly(g, TRUNK_POLY); pads(g);
    TORII_LEGS.forEach(([x, y, lw, lh]) => g.fillRect(x, y, lw, lh));
  });
  const boatM = layer(boat), padM = layer(pads);
  const pineM = layer((g) => PINE.forEach(([x, y, rx, ry]) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); }));
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // canvas rows run top-down, texture rows bottom-up
    const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4;
    data[o] = water[i + 3]; data[o + 1] = boatM[i + 3]; data[o + 2] = padM[i + 3]; data[o + 3] = pineM[i + 3];
  }
  const t = new THREE.DataTexture(data, w, h);
  t.magFilter = t.minFilter = THREE.LinearFilter; // the low resolution plus smooth filtering softens every edge
  t.needsUpdate = true;
  return t;
}

export function createWorld(canvas: HTMLCanvasElement): World {
  // The painting's colours pass through untouched: no colour-space conversion anywhere.
  THREE.ColorManagement.enabled = false;
  const FOAM_C = new THREE.Color(FOAM), PETAL = new THREE.Color('#F2B9C4');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor('#5C7088');
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, W, 0, -H, -10, 10);
  let station: Station = 'wide', active = true, reduced = false;
  const MAX_RATIO = Math.min(devicePixelRatio, 2);
  let ratio = MAX_RATIO, ratioCap = MAX_RATIO, slow = 0;
  const time = { value: 0 };
  const loader = new THREE.TextureLoader();
  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { owned.push(x); return x; };
  const put = <T extends THREE.Object3D>(o: T, x: number, y: number, order: number): T => { o.position.set(x, -y, 0); o.renderOrder = order; scene.add(o); return o; };

  // --- the painting, with water, boat and lily pads gently moving ------------------------------------
  const baseTex = keep(loader.load(baseUrl));
  baseTex.minFilter = THREE.LinearMipmapLinearFilter;
  const painting = new THREE.Mesh(keep(new THREE.PlaneGeometry(W, H)), keep(new THREE.ShaderMaterial({
    uniforms: { uMap: { value: baseTex }, uMask: { value: keep(motionMask()) }, uTime: time, uBob: { value: 0 }, uRock: { value: 0 }, uSharp: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D uMap, uMask; uniform float uTime, uBob, uRock, uSharp; varying vec2 vUv;
      const vec2 SIZE = vec2(${W}.0, ${H}.0), BOAT = vec2(${BOAT.x}.0, ${BOAT.y}.0);
      void main() {
        vec2 px = vec2(vUv.x, 1.0 - vUv.y) * SIZE;
        vec4 m = texture2D(uMask, vUv);
        float near = clamp((px.y - 652.0) / 330.0, 0.0, 3.0);
        float water = smoothstep(0.3, 0.55, m.r), mirror = smoothstep(0.65, 0.95, m.r);
        vec2 d = water * near * vec2(sin(px.y * 0.09 + uTime * 1.7 + 2.0 * sin(px.x * 0.013 + uTime * 0.6)) * 1.1, sin(px.x * 0.03 - uTime * 1.3) * 0.35);
        d.x += mirror * sin(px.y * 0.32 + uTime * 2.6) * (1.0 + near * 0.8); // reflections break into wavy strips
        float gust = 0.7 + 0.3 * sin(uTime * 0.23);
        d += m.a * gust * vec2(sin(uTime * 0.9 + px.x * 0.004) * 1.5 + sin(uTime * 2.3 + px.y * 0.05) * 0.35, sin(uTime * 1.1 + px.x * 0.006) * 0.7);
        d += m.g * (vec2(0.0, uBob) + uRock * vec2(-(px.y - BOAT.y), px.x - BOAT.x));
        d += m.b * vec2(sin(uTime * 0.6 + px.x * 0.01) * 1.2, cos(uTime * 0.5 + px.y * 0.01) * 0.6);
        vec2 uv = vec2(px.x - d.x, SIZE.y - px.y + d.y) / SIZE, t = 1.0 / SIZE;
        vec4 c = texture2D(uMap, uv);
        // close-ups enlarge the painting: a light unsharp mask keeps its lines crisp
        vec4 blur = 0.25 * (texture2D(uMap, uv + vec2(t.x, 0.0)) + texture2D(uMap, uv - vec2(t.x, 0.0)) + texture2D(uMap, uv + vec2(0.0, t.y)) + texture2D(uMap, uv - vec2(0.0, t.y)));
        gl_FragColor = vec4(clamp(c.rgb + (c.rgb - blur.rgb) * uSharp, 0.0, 1.0), 1.0);
      }`,
  })));
  const paintMat = painting.material as THREE.ShaderMaterial;
  put(painting, W / 2, H / 2, 0);

  // --- sprites cut from the painting (koi, lantern) ----------------------------------------------------
  const atlas = keep(loader.load(spritesUrl));
  type SpriteId = keyof typeof LAYOUT.sprites;
  /** A plane showing one sprite; koi bend with a travelling wave, stronger toward the tail. */
  function sprite(id: SpriteId, swim = false) {
    const s = LAYOUT.sprites[id], [AW, AH] = LAYOUT.atlas;
    const geo = new THREE.PlaneGeometry(s.w, s.h, swim ? 12 : 1, 1);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (s.u + uv.getX(i) * s.w) / AW, 1 - (s.v + (1 - uv.getY(i)) * s.h) / AH);
    const head = 'head' in s ? new THREE.Vector2(s.head[0], -s.head[1]).normalize() : new THREE.Vector2(1, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: atlas }, uTime: time, uPhase: { value: Math.random() * 6 }, uAmp: { value: swim ? 5 : 0 }, uHead: { value: head }, uLen: { value: s.w / 2 }, uOpacity: { value: 1 } },
      vertexShader: `uniform float uTime, uPhase, uAmp, uLen; uniform vec2 uHead; varying vec2 vUv;
        void main() {
          vUv = uv; vec3 p = position;
          float along = dot(uHead, p.xy) / uLen, tail = clamp(0.35 - along, 0.0, 1.3);
          p.xy += vec2(-uHead.y, uHead.x) * sin(along * 5.0 - uTime * 7.0 + uPhase) * uAmp * tail * tail;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: 'uniform sampler2D uMap; uniform float uOpacity; varying vec2 vUv; void main() { vec4 c = texture2D(uMap, vUv); gl_FragColor = vec4(c.rgb, c.a * uOpacity); }',
      transparent: true, depthTest: false, depthWrite: false,
    });
    return new THREE.Mesh(geo, mat);
  }
  const glow = (color: string, size: number, order: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
    m.renderOrder = order;
    return m;
  };

  // --- koi swimming in the open water (paths keep clear of the boat, island and lily pads). While a scan
  // runs, more rise from the deep (extra = 1), one by one, and sink away when it ends ---------------------
  const school = ([
    ['a', 716, 1102, 80, 18, 0.25, 0], ['b', 886, 1114, 95, 24, -0.2, 0], ['a', 1136, 1142, 130, 38, 0.18, 0],
    ['a', 1176, 1420, 105, 32, -0.22, 0], ['b', 716, 1272, 60, 16, 0.3, 0],
    ['b', 590, 1160, 70, 20, 0.28, 1], ['a', 1010, 1196, 110, 26, -0.24, 1], ['b', 830, 1206, 80, 20, 0.2, 1],
    ['a', 960, 786, 70, 14, 0.18, 1], ['b', 1080, 864, 50, 12, -0.22, 1], ['a', 560, 1228, 56, 14, -0.3, 1],
  ] as const).map(([id, cx, cy, rx, ry, speed, extra], i) => {
    const mesh = sprite(id, true);
    put(mesh, cx, cy, 3);
    mesh.visible = !extra;
    return {
      mesh, id, cx, cy, rx, ry, speed, phase: i * 1.7, flee: new THREE.Vector2(), prev: new THREE.Vector2(NaN, NaN), yaw: 0,
      extra: !!extra, delay: (i - 5) * 0.9, vis: extra ? 0 : 1, // shown (0..1) as an extra
      away: 0, rise: 1, hooked: false, // caught: hidden for a while, then rises again
      mat: mesh.material as THREE.ShaderMaterial,
    };
  });
  type Koi = (typeof school)[number];
  const koiAt = (f: (typeof school)[number]) => {
    const a = f.phase + time.value * f.speed;
    const w = 1 + 0.22 * Math.sin(a * 2.3 + f.phase), v = 1 + 0.18 * Math.cos(a * 1.7 + f.phase); // wandering loops, not circles
    return { x: f.cx + Math.cos(a) * f.rx * w + f.flee.x, y: f.cy + Math.sin(a) * f.ry * v + f.flee.y };
  };
  /** Turns a sprite (head along +x in its picture) to swim along (vx, vy) in painting px, staying upright. */
  function face(m: THREE.Object3D, vx: number, vy: number, size: number) {
    const ang = Math.atan2(-vy, vx), left = Math.abs(ang) > Math.PI / 2;
    m.rotation.z = left ? ang - Math.PI * Math.sign(ang) : ang;
    m.scale.set(left ? -size : size, size, 1);
  }

  // --- the rod: a bamboo ribbon that bends; the fishing line runs along its guides to the tip -------------
  const ROD_N = 30;
  const rest = new THREE.CatmullRomCurve3(ROD.map(([x, y]) => new THREE.Vector3(x - ROD[0][0], -(y - ROD[0][1]), 0))).getSpacedPoints(ROD_N - 1);
  const guides = LAYOUT.line.map(([x, y]) => { // each line point rides on the nearest point of the rod
    const p = new THREE.Vector3(x - ROD[0][0], -(y - ROD[0][1]), 0);
    let at = 0;
    rest.forEach((q, i) => { if (q.distanceToSquared(p) < rest[at].distanceToSquared(p)) at = i; });
    return { at, off: p.sub(rest[at]) };
  });
  /** A strip of quads along points, width w(s) (s = 0..1 along it); aSide runs -1..1 across, aS along. */
  function ribbon(n: number, mat: THREE.Material, order: number) {
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    geo.setAttribute('aSide', new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? 1 : -1)), 1));
    geo.setAttribute('aS', new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => Math.floor(i / 2) / (n - 1)), 1));
    geo.setIndex(Array.from({ length: n - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = order; mesh.frustumCulled = false;
    scene.add(mesh);
    return Object.assign((pts: THREE.Vector3[], w: (s: number) => number) => {
      const pos = geo.attributes.position as THREE.BufferAttribute;
      pts.forEach((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1, half = w(i / (pts.length - 1)) / 2;
        pos.setXYZ(i * 2, p.x - (ty / l) * half, p.y + (tx / l) * half, 0);
        pos.setXYZ(i * 2 + 1, p.x + (ty / l) * half, p.y - (tx / l) * half, 0);
      });
      pos.needsUpdate = true;
    }, { mesh });
  }
  const ribbonVS = 'attribute float aSide, aS; varying float vSide, vS; void main() { vSide = aSide; vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const drawRod = ribbon(ROD_N, keep(new THREE.ShaderMaterial({
    vertexShader: ribbonVS,
    fragmentShader: `varying float vSide, vS;
      void main() { // bamboo: dark outline, warm body, a light streak, darker rings at the nodes
        vec3 ink = vec3(0.17, 0.09, 0.03), body = vec3(0.52, 0.35, 0.17), hi = vec3(0.78, 0.60, 0.37); // sampled from the painting
        float e = abs(vSide), rim = smoothstep(0.5, 0.92, e);
        vec3 c = mix(body, hi, (1.0 - smoothstep(0.0, 0.28, abs(vSide + 0.3))) * 0.65);
        float node = 0.0;
        for (int i = 0; i < 3; i++) node = max(node, 1.0 - smoothstep(0.0, 0.011, abs(vS - (0.25 + float(i) * 0.23))));
        gl_FragColor = vec4(mix(c, ink, max(rim, node * 0.75)), 1.0 - smoothstep(0.9, 1.0, e) * 0.7);
      }`,
    transparent: true, depthTest: false, depthWrite: false,
  })), 4.5);
  const drawLine = ribbon(guides.length, keep(new THREE.ShaderMaterial({
    vertexShader: ribbonVS,
    fragmentShader: 'varying float vSide, vS; void main() { gl_FragColor = vec4(0.93, 0.92, 0.88, 0.85 * (1.0 - smoothstep(0.4, 1.0, abs(vSide)))); }',
    transparent: true, depthTest: false, depthWrite: false,
  })), 4.6);
  const rodPts = rest.map((p) => p.clone()), linePts = guides.map(() => new THREE.Vector3());
  const tip = new THREE.Vector3(), tipVel = new THREE.Vector2(NaN, NaN);
  // Casting: every CAST seconds the fisherman lifts the rod back, whips it forward and lets it settle.
  const CAST = 16, smooth = (x: number) => x * x * (3 - 2 * x);
  const castAngle = (c: number) => c < 0.8 ? 0.14 * smooth(c / 0.8) : c < 1.1 ? 0.14 - 0.24 * smooth((c - 0.8) / 0.3) : c < 2.6 ? -0.1 * (1 - smooth((c - 1.1) / 1.5)) : 0;
  // Within a cycle: the float leaves the tip at REL, lands FLY later, rides the swell, is reeled in from REEL and is
  // back at the tip at REST.
  const REL = 0.95, FLY = 1.1, REEL = 11, REST = 13.2;
  const reelLift = (c: number) => (c >= REEL && c < REST ? 0.07 * Math.sin((Math.PI * (c - REEL)) / (REST - REEL)) : 0);
  let castClock = REST; // the first cast comes a few seconds after the scene opens
  const flex = { b: 0, v: 0, th: 0, thv: 0 }, pend = { a: 0, v: 0 };
  /** Rod pose for this frame: swing th (radians, + = back toward him), bend (tip lags or dips), on a pivot that rides the boat. */
  function poseRod(th: number, bend: number, bob: number, rock: number) {
    const px = ROD[0][0] - rock * (ROD[0][1] - BOAT.y), py = ROD[0][1] + bob + rock * (ROD[0][0] - BOAT.x);
    rest.forEach((p, i) => {
      const a = th + bend * (i / (ROD_N - 1)) ** 2, c = Math.cos(a), sn = Math.sin(a);
      rodPts[i].set(px + p.x * c - p.y * sn, -py + p.x * sn + p.y * c, 0);
    });
    guides.forEach((g, k) => {
      const a = th + bend * (g.at / (ROD_N - 1)) ** 2, c = Math.cos(a), sn = Math.sin(a);
      linePts[k].set(rodPts[g.at].x + g.off.x * c - g.off.y * sn, rodPts[g.at].y + g.off.x * sn + g.off.y * c, 0);
    });
    drawRod(rodPts, (u) => 7.5 - 4.7 * u);
    drawLine(linePts, () => 1.6);
    tip.copy(rodPts[ROD_N - 1]);
  }

  // --- lantern hanging from the rod tip ---------------------------------------------------------------
  const L = LAYOUT.sprites.lantern;
  const lanternPivot = put(new THREE.Group(), ROD_TIP.x, ROD_TIP.y, 5);
  const lantern = sprite('lantern');
  lantern.position.set(L.x - ROD_TIP.x, -(L.y - ROD_TIP.y), 0);
  lantern.renderOrder = 5;
  const lanternTop = -(L.y - L.h / 2 + 4 - ROD_TIP.y);
  const cordGeo = keep(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(L.x - ROD_TIP.x, lanternTop, 0)]));
  const cord = new THREE.Line(cordGeo, keep(new THREE.LineBasicMaterial({ color: '#4A3526' })));
  cord.renderOrder = 5;
  lanternPivot.add(cord, lantern);
  const lanternGlow = glow('#FFB070', 150, 6); // also stands in for the halo taken out of the painting
  lantern.add(lanternGlow);
  const stoneGlow = put(glow('#FFC27A', 80, 6), STONE_LANTERN.x, STONE_LANTERN.y, 6);
  const sunGlow = put(glow('#FFB48A', 520, 1), SUN.x, SUN.y, 1);
  let floatMode: 'cycle' | 'wait' | 'caught' = 'cycle', caughtAt = -9;

  // --- the cast line and its float ------------------------------------------------------------------------
  const lerp = THREE.MathUtils.lerp;
  const bobber = new THREE.Mesh(keep(new THREE.PlaneGeometry(10, 15)), keep(new THREE.MeshBasicMaterial({ map: floatTex, transparent: true, depthTest: false, depthWrite: false })));
  bobber.renderOrder = 4.4; bobber.visible = false; scene.add(bobber);
  const CAST_N = 24;
  const drawCast = ribbon(CAST_N, drawLine.mesh.material as THREE.Material, 4.6);
  const castPts = Array.from({ length: CAST_N }, () => new THREE.Vector3());
  /** The float this frame (painting px; s = its scale) and the end of the cast line, if one is out. */
  const flt = { x: 0, y: 0, s: 1, v: false };
  const floatScale = (y: number) => 1 + depth(y); // a little larger than true size, so it reads on a phone
  /** Draws the line from the rod tip to (x, y), sagging by sag × its length. */
  function castLine(x: number, y: number, sag: number) {
    const ax = tip.x, ay = tip.y, bx = x, by = -y, len = Math.hypot(bx - ax, by - ay);
    const mx = (ax + bx) / 2, my = (ay + by) / 2 - len * sag * 2;
    castPts.forEach((p, i) => {
      const u = i / (CAST_N - 1), a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
      p.set(a * ax + b * mx + c * bx, a * ay + b * my + c * by, 0);
    });
    drawCast(castPts, () => 1.3);
    drawCast.mesh.visible = true;
  }

  // --- fishing while a scan runs: tap a koi, the fisherman casts to it, hooks it and swings it into the net -----
  interface Hook { f: Koi; t: number; from: { x: number; y: number } | null; at: { x: number; y: number }; aim: number; splashT: number }
  let hook: Hook | null = null, busy = false, busyFor = 0, fished = false, hintT = 0, wakeT = 0, nibUp = false;
  const ROD_A0 = Math.atan2(ROD[0][1] - ROD_TIP.y, ROD_TIP.x - ROD[0][0]);
  const koiSize = (f: Koi, y: number) => depth(y) / depth(LAYOUT.sprites[f.id].y);
  function startHook(f: Koi) {
    const p = koiAt(f);
    // the rod leans toward the koi, as far as a seated fisherman can
    const aim = Math.max(-0.3, Math.min(0.08, 0.3 * (Math.atan2(ROD[0][1] - p.y, p.x - ROD[0][0]) - ROD_A0)));
    hook = { f, t: 0, from: flt.v ? { x: flt.x, y: flt.y } : null, at: p, aim, splashT: 0 };
    fished = true;
  }
  /** The rod's swing and bend while catching: wind up, whip toward the koi, strain while it fights, lift it out, settle. */
  function hookRod(h: Hook) {
    const t = h.t;
    if (t < 0.3) return { th: 0.12 * smooth(t / 0.3), bend: 0 };
    if (t < 0.5) return { th: 0.12 + (h.aim - 0.12) * smooth((t - 0.3) / 0.2), bend: 0 };
    if (t < 1.8) { const k = t < 0.9 ? 0 : Math.min(1, (t - 0.9) / 0.15); return { th: h.aim + k * Math.sin(t * 17) * 0.035, bend: k * (-0.18 + Math.sin(t * 23) * 0.04) }; }
    if (t < 2.9) { const k = (t - 1.8) / 1.1; return { th: h.aim + (0.16 - h.aim) * smooth(k), bend: -0.2 * (1 - k) }; }
    return { th: 0.16 * (1 - smooth(Math.min(1, (t - 2.9) / 0.9))), bend: 0 };
  }
  /** Places the float, the koi and the line for this moment of the catch; ends the catch when it has settled. */
  function updateHook(h: Hook, dt: number) {
    const t = (h.t += dt), f = h.f, m = f.mesh;
    if (t < 0.4) { // still winding up: the float waits where it was
      if (h.from) { Object.assign(flt, { x: h.from.x, y: h.from.y, s: floatScale(h.from.y), v: true }); castLine(flt.x, flt.y - 11 * flt.s, 0.1); }
      else flt.v = false;
      return;
    }
    if (t < 0.9) { // the float flies to the koi (still swimming)
      const k = (t - 0.4) / 0.5, p = koiAt(f), s0 = h.from ?? { x: tip.x, y: -tip.y };
      flt.x = lerp(s0.x, p.x, k); flt.y = lerp(s0.y, p.y, k) - Math.sin(k * Math.PI) * (h.from ? 45 : 70);
      flt.s = lerp(h.from ? floatScale(h.from.y) : 1.3, floatScale(p.y), k); flt.v = true;
      castLine(flt.x, flt.y - 11 * flt.s, 0.04);
      return;
    }
    flt.v = false;
    if (!f.hooked) { // hooked: it stops where it was and fights
      f.hooked = true; h.at = koiAt(f);
      ripple(h.at.x, h.at.y, 0.8); splash(h.at.x, h.at.y, 10, 0.35, 1.1);
    }
    const sz = koiSize(f, h.at.y);
    let x = h.at.x, y = h.at.y;
    if (t < 1.8) {
      x += Math.sin(t * 26) * 4 * depth(y); y += Math.cos(t * 19) * 1.5;
      if ((h.splashT -= dt) < 0) { h.splashT = 0.16; splash(x, y, 3, 0.25, 0.8); }
      face(m, Math.cos(f.yaw), Math.sin(f.yaw) * 0.45, sz);
      m.rotation.z += Math.sin(t * 20) * 0.3;
    } else if (t < 2.9) { // lifted out and swung over into the net
      const k = (t - 1.8) / 1.1, e = smooth(k);
      if (k < 0.05 && h.splashT > -1) { h.splashT = -9; ripple(x, y, 1); splash(x, y, 14, 0.4, 1.4); }
      x = lerp(h.at.x, NET.x, e); y = lerp(h.at.y, NET.y, e) - Math.sin(e * Math.PI) * 170;
      face(m, NET.x - h.at.x || 1, NET.y - h.at.y - Math.cos(e * Math.PI) * Math.PI * 170, lerp(sz, koiSize(f, NET.y), e));
      m.rotation.z += Math.sin(t * 14) * 0.35;
    } else if (m.visible && f.hooked) { // in the net: water jumps out, a few petals fly up
      f.hooked = false; f.away = 3.5; m.visible = false;
      splash(NET.x, NET.y, 14, 0.5, 1.2); ripple(NET.x, NET.y + 8, 0.9);
      splash(NET.x, NET.y - 10, 16, 0.6, 1.6, PETAL, 0.25);
    }
    if (t < 2.9) { m.position.set(x, -y, 0); m.renderOrder = 8; castLine(x, y, 0); }
    if (t >= 3.8) { hook = null; m.renderOrder = 3; castClock = Math.floor(castClock / CAST) * CAST + REST; }
  }

  // --- light on the water: sparkles in the sun's path --------------------------------------------------
  const GLINTS = 70;
  const glintGeo = keep(new THREE.BufferGeometry());
  const glintAt = new Float32Array(GLINTS * 3);
  for (let i = 0; i < GLINTS; i++) glintAt.set([856 + Math.random() * 170, -(666 + Math.random() ** 1.6 * 190), 0], i * 3); // denser toward the horizon
  glintGeo.setAttribute('position', new THREE.BufferAttribute(glintAt, 3));
  glintGeo.setAttribute('aPhase', new THREE.BufferAttribute(Float32Array.from({ length: GLINTS }, () => Math.random() * 40), 1));
  const pxScale = { value: 1 };
  const glints = new THREE.Points(glintGeo, keep(new THREE.ShaderMaterial({
    uniforms: { uTime: time, uScale: pxScale },
    vertexShader: `attribute float aPhase; uniform float uTime, uScale; varying float vA;
      void main() { vA = pow(max(0.0, sin(uTime * 2.2 + aPhase)), 10.0); gl_PointSize = (2.0 + 3.0 * vA) * uScale; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(1.0, 0.93, 0.74, vA * smoothstep(0.5, 0.1, d)); }',
    transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
  })));
  glints.renderOrder = 2;
  glints.frustumCulled = false;
  scene.add(glints);

  // --- ripples: rings spreading on the water, flattened by the view ------------------------------------
  const ringGeo = keep(new THREE.RingGeometry(0.9, 1, 48));
  const rings = Array.from({ length: 14 }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: FOAM, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    m.visible = false; m.renderOrder = 1; scene.add(m);
    return { m, t: 9, x: 0, y: 0, s: 1 };
  });
  let nextRing = 0;
  function ripple(x: number, y: number, s = 1) {
    if (reduced || y < HORIZON) return;
    const r = rings[nextRing]; nextRing = (nextRing + 1) % rings.length;
    Object.assign(r, { t: 0, x, y, s });
    r.m.visible = true;
  }
  function updateRings(dt: number) {
    for (const r of rings) {
      if (r.t > 1.6) { r.m.visible = false; continue; }
      r.t += dt;
      const k = r.t / 1.6, rad = (6 + 70 * r.s * k) * depth(r.y);
      r.m.position.set(r.x, -r.y, 0);
      r.m.scale.set(rad, rad * 0.3, 1);
      (r.m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.55;
    }
  }

  // --- splash drops: one pool of points (cards, leaps, overflowing jars) -------------------------------
  const DROPS = 240;
  const dropPos = new Float32Array(DROPS * 3), dropCol = new Float32Array(DROPS * 3), drop = Array.from({ length: DROPS }, () => ({ life: 0, x: 0, y: 0, h: 0, vx: 0, vy: 0, vh: 0, s: 1, g: 1 }));
  const dropGeo = keep(new THREE.BufferGeometry());
  dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  dropGeo.setAttribute('color', new THREE.BufferAttribute(dropCol, 3));
  const dropMat = keep(new THREE.PointsMaterial({ vertexColors: true, map: dotTex, size: 3, sizeAttenuation: false, transparent: true, alphaTest: 0.3, depthTest: false, depthWrite: false }));
  const drops = new THREE.Points(dropGeo, dropMat);
  drops.renderOrder = 7; drops.frustumCulled = false; scene.add(drops);
  let nextDrop = 0;
  /** n drops from (x, y) on the water (or a jar's mouth), thrown out and up; speed and up in "boat lengths".
   *  Petals: another colour, falling slower (g = share of gravity). */
  function splash(x: number, y: number, n: number, speed: number, up: number, color = FOAM_C, g = 1) {
    if (reduced) return;
    const s = depth(y);
    for (let i = 0; i < n; i++) {
      const j = nextDrop, d = drop[j]; nextDrop = (nextDrop + 1) % DROPS;
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8) * 170 * s;
      Object.assign(d, { life: g < 1 ? 2.6 : 1.6, x, y, h: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.3, vh: up * (0.5 + Math.random() * 0.7) * 170 * s, s, g });
      color.toArray(dropCol, j * 3);
    }
  }
  function updateDrops(dt: number) {
    drop.forEach((d, j) => {
      if (d.life > 0) {
        d.life -= dt; d.vh -= 940 * d.s * d.g * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.h += d.vh * dt;
        if (d.h < 0 || d.life <= 0) d.life = 0;
      }
      dropPos.set(d.life > 0 ? [d.x, -(d.y - d.h), 0] : [-9999, 0, 0], j * 3);
    });
    dropGeo.attributes.position.needsUpdate = true;
    dropGeo.attributes.color.needsUpdate = true;
  }

  // --- petals drifting down ----------------------------------------------------------------------------
  const PETALS = 45;
  const petalPos = new Float32Array(PETALS * 3).map((_, i) => (i % 3 === 0 ? Math.random() * W : i % 3 === 1 ? -Math.random() * H * 0.8 : 0));
  const petalGeo = keep(new THREE.BufferGeometry());
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
  const petalMat = keep(new THREE.PointsMaterial({ color: '#F2B9C4', map: dotTex, size: 5, sizeAttenuation: false, transparent: true, alphaTest: 0.4, depthTest: false, depthWrite: false }));
  const petals = new THREE.Points(petalGeo, petalMat);
  petals.renderOrder = 9; petals.frustumCulled = false; scene.add(petals);

  // --- photo cards: drop in while scanning, then a koi swims into the net -------------------------------
  function photoCard(blob: Blob | undefined, cat: Category | null, w: number) {
    const url = blob ? URL.createObjectURL(blob) : '';
    const tex = url ? loader.load(url, () => URL.revokeObjectURL(url), undefined, () => URL.revokeObjectURL(url)) : null;
    const mats = [
      new THREE.MeshBasicMaterial({ color: cat ? CAT_COLOR[cat] : CARD_WHITE, transparent: true, depthTest: false, depthWrite: false }),
      new THREE.MeshBasicMaterial({ map: tex, color: tex ? '#ffffff' : CARD_WHITE, transparent: true, depthTest: false, depthWrite: false }),
    ];
    const card = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 1.26), mats[0]), pic = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, w * 1.08), mats[1]);
    frame.renderOrder = 8; pic.renderOrder = 8.1;
    card.add(frame, pic);
    const dispose = () => { mats.forEach((m) => m.dispose()); tex?.dispose(); frame.geometry.dispose(); pic.geometry.dispose(); };
    return { card, mats, dispose };
  }
  interface Catch { card: THREE.Group; koi: THREE.Mesh; t: number; x0: number; y0: number; x: number; y: number; splashed: boolean; mats: THREE.MeshBasicMaterial[]; dispose: () => void }
  const catches: Catch[] = [];
  const FALL = 1.8, SINK = 0.5, SWIM = 2.0;
  function catchPhoto(blob: Blob | undefined, cat: Category | null) {
    if (reduced || catches.length >= 6) return;
    const x = 790 + Math.random() * 170, y = 1022 + Math.random() * 40;
    const c = photoCard(blob, cat, 70);
    const koi = sprite('a', true);
    koi.visible = false;
    scene.add(c.card, koi);
    catches.push({ ...c, koi, t: 0, x0: x + (Math.random() - 0.5) * 80, y0: view.cy - view.vh / 2 - 90, x, y, splashed: false });
  }
  function updateCatches(dt: number) {
    for (let i = catches.length - 1; i >= 0; i--) {
      const c = catches[i];
      c.t += dt;
      const s = depth(c.y);
      if (c.t < FALL) { // flutters down like a leaf, settling flat on the water
        const e = (c.t / FALL) ** 2;
        c.card.position.set(THREE.MathUtils.lerp(c.x0, c.x, e) + Math.sin(c.t * 3) * 18 * (1 - e), -THREE.MathUtils.lerp(c.y0, c.y, e), 0);
        c.card.rotation.z = Math.sin(c.t * 4) * 0.35 * (1 - e);
        c.card.scale.set(s, s * THREE.MathUtils.lerp(1, 0.32, e), 1);
      } else if (c.t < FALL + SINK) { // splash: the card sinks, a koi appears
        if (!c.splashed) { c.splashed = true; ripple(c.x, c.y, 1); splash(c.x, c.y, 10, 0.45, 1.1); c.koi.visible = true; }
        const k = (c.t - FALL) / SINK;
        c.card.position.y = -(c.y + k * 5);
        c.mats.forEach((m) => { m.opacity = 1 - k; });
        c.koi.position.set(c.x, -c.y, 0);
        c.koi.renderOrder = 4;
        face(c.koi, 1, 0, k * s * 0.8);
      } else if (c.t < FALL + SINK + SWIM) { // swims along a curve into the net
        c.card.visible = false;
        const k = (c.t - FALL - SINK) / SWIM, u = 1 - k;
        const cx = (c.x + NET.x) / 2 - 50, cy = (c.y + NET.y) / 2 + 45;
        const x = u * u * c.x + 2 * u * k * cx + k * k * NET.x, y = u * u * c.y + 2 * u * k * cy + k * k * NET.y;
        c.koi.position.set(x, -y, 0);
        face(c.koi, 2 * u * (cx - c.x) + 2 * k * (NET.x - cx), (2 * u * (cy - c.y) + 2 * k * (NET.y - cy)) * 0.45, depth(y) * 0.8 * (k > 0.85 ? 1 - (k - 0.85) / 0.15 : 1)); // flat on the water: turns look shallow
      } else {
        scene.remove(c.card, c.koi);
        c.dispose(); c.koi.geometry.dispose(); (c.koi.material as THREE.Material).dispose();
        catches.splice(i, 1);
        ripple(NET.x, NET.y + 8, 0.5);
      }
    }
  }

  // --- leaps: net → jar while sorting, lantern water → net when the AI answers ---------------------------
  interface Leap { obj: THREE.Object3D; t: number; from: { x: number; y: number }; to: { x: number; y: number }; h: number; size: number; onLand?: () => void; cat?: Category; tail?: THREE.Mesh; dispose: () => void }
  const leaps: Leap[] = [];
  const LEAP = 0.95;
  const jarGlow = new Map<Category, { m: THREE.Mesh; v: number }>();
  (Object.keys(JARS) as Category[]).forEach((cat) => jarGlow.set(cat, { m: put(glow(CAT_COLOR[cat], 70, 6), JARS[cat].x, JARS[cat].y, 6), v: 0 }));
  const filled = new Set<Category>();
  function jump(from: { x: number; y: number }, to: { x: number; y: number }, size: number, h: number, onLand?: () => void, photo?: { blob?: Blob; cat: Category }) {
    let obj: THREE.Object3D, tail: THREE.Mesh | undefined, dispose: () => void;
    if (photo) { // the photo itself is the fish: card body, koi tail flicking behind it
      const c = photoCard(photo.blob, photo.cat, 40);
      tail = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: tailTex, transparent: true, depthTest: false, depthWrite: false }));
      tail.position.set(-30, 0, 0); tail.renderOrder = 8;
      c.card.add(tail);
      obj = c.card;
      dispose = () => { c.dispose(); tail!.geometry.dispose(); (tail!.material as THREE.Material).dispose(); };
    } else {
      const k = sprite('a', true);
      k.renderOrder = 8;
      obj = k;
      dispose = () => { k.geometry.dispose(); (k.material as THREE.Material).dispose(); };
    }
    scene.add(obj);
    leaps.push({ obj, t: 0, from, to, h, size, onLand, cat: photo?.cat, tail, dispose });
    ripple(from.x, from.y, 0.8);
    splash(from.x, from.y, 7, 0.35, 1.0);
  }
  function updateLeaps(dt: number) {
    for (let i = leaps.length - 1; i >= 0; i--) {
      const l = leaps[i];
      l.t += dt;
      const k = Math.min(1, l.t / LEAP);
      const x = THREE.MathUtils.lerp(l.from.x, l.to.x, k), y = THREE.MathUtils.lerp(l.from.y, l.to.y, k) - Math.sin(k * Math.PI) * l.h;
      const vx = l.to.x - l.from.x, vy = l.to.y - l.from.y - Math.cos(k * Math.PI) * Math.PI * l.h;
      const s = l.size * depth(THREE.MathUtils.lerp(l.from.y, l.to.y, k)) * (l.cat && k > 0.8 ? 1 - (k - 0.8) / 0.2 * 0.85 : 1); // dives into the jar's mouth
      l.obj.position.set(x, -y, 0);
      if (l.tail) { // the card stays upright (never mirrored), only tilting along the arc; the tail trails behind
        const dir = vx < 0 ? -1 : 1;
        l.obj.rotation.z = dir * Math.atan2(-vy, Math.abs(vx)) + Math.sin(l.t * 24) * 0.2 * (1 - k);
        l.obj.scale.setScalar(s);
        l.tail.position.x = -30 * dir; l.tail.scale.x = dir; l.tail.rotation.z = Math.sin(l.t * 30) * 0.6;
      }
      else face(l.obj, vx, vy, s);
      if (k >= 1) {
        scene.remove(l.obj);
        l.dispose();
        leaps.splice(i, 1);
        if (l.cat) {
          filled.add(l.cat);
          jarGlow.get(l.cat)!.v = 1;
          splash(l.to.x, l.to.y, 12, 0.5, 1.2); // water jumps out over the rim
        } else ripple(l.to.x, l.to.y + 8, 0.6);
        l.onLand?.();
      }
    }
    jarGlow.forEach((g) => { (g.m.material as THREE.MeshBasicMaterial).opacity = g.v * 0.9; g.m.scale.setScalar(0.6 + g.v * 0.6); g.v *= 0.94; });
  }
  function overflow() {
    filled.forEach((cat) => { splash(JARS[cat].x, JARS[cat].y, 22, 0.7, 1.5); jarGlow.get(cat)!.v = 1.3; });
    filled.clear();
  }

  // --- framing: each screen glides to its part of the painting -------------------------------------------
  const view: { cx: number; cy: number; vw: number; vh: number } = { cx: W / 2, cy: 300, vw: W, vh: H };
  let aspect = 1, first = true;
  function goal(s: Station) {
    const f = FOCUS[s];
    let vw = Math.max(f.x1 - f.x0, (f.y1 - f.y0) * aspect);
    if (vw / aspect > H) vw = H * aspect;
    vw = Math.min(vw, W);
    return { cx: (f.x0 + f.x1) / 2, cy: (f.y0 + f.y1) / 2, vw };
  }
  function place(cx: number, cy: number, vw: number) {
    vw = Math.min(vw, W, H * aspect); // never wider or taller than the painting, even while the stage resizes
    const vh = vw / aspect;
    view.vw = vw; view.vh = vh;
    view.cx = Math.min(W - vw / 2, Math.max(vw / 2, cx));
    view.cy = Math.min(H - vh / 2, Math.max(vh / 2, cy));
  }
  const parallax = new THREE.Vector2(), target = new THREE.Vector2(), buffer = new THREE.Vector2();
  function frameView(dt: number) {
    const g = goal(station), k = reduced ? 1 : 1 - Math.exp(-dt * 2.4); // smooth glide between screens
    if (first) { const sky = goal('sky'); place(sky.cx, sky.cy, sky.vw); first = false; } // opening: from the sky down to the lake
    parallax.lerp(target, 0.04);
    place(view.cx + (g.cx - view.cx) * k, view.cy + (g.cy - view.cy) * k, Math.exp(Math.log(view.vw) + (Math.log(g.vw) - Math.log(view.vw)) * k));
    const px = parallax.x * 6, py = parallax.y * 4;
    camera.left = view.cx - view.vw / 2 + px; camera.right = view.cx + view.vw / 2 + px;
    camera.top = -(view.cy - view.vh / 2) - py; camera.bottom = -(view.cy + view.vh / 2) - py;
    camera.updateProjectionMatrix();
    pxScale.value = renderer.getDrawingBufferSize(buffer).x / view.vw;
    paintMat.uniforms.uSharp.value = Math.min(0.5, Math.max(0, (pxScale.value - 0.9) * 0.6));
    dropMat.size = 3.2 * pxScale.value;
    petalMat.size = 5 * pxScale.value;
  }

  // --- interaction: tap the water for a ripple, koi flee; the pointer gives a gentle parallax -------------
  const onDown = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const x = view.cx - view.vw / 2 + ((e.clientX - r.left) / r.width) * view.vw, y = view.cy - view.vh / 2 + ((e.clientY - r.top) / r.height) * view.vh;
    if (y < HORIZON) return;
    if (busy && !reduced && !hook) { // scanning: a tap on (or near) a koi catches it
      const reach = 30 * view.vw / Math.max(1, r.width);
      let best: Koi | null = null, bd = Infinity;
      for (const f of school) {
        if (!f.mesh.visible || f.away > 0 || f.rise < 0.6 || f.vis < 0.6) continue;
        const p = koiAt(f), d = Math.hypot(p.x - x, (p.y - y) * 1.3);
        if (d < reach + 40 * depth(p.y) && d < bd) { best = f; bd = d; }
      }
      if (best) return startHook(best);
    }
    ripple(x, y, 1);
    for (const f of school) {
      const p = koiAt(f), away = new THREE.Vector2(p.x - x, p.y - y), d = away.length();
      if (d < 260) f.flee.add(away.normalize().multiplyScalar((260 - d) * 0.5));
    }
  };
  const onMove = (e: PointerEvent) => target.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  canvas.addEventListener('pointerdown', onDown);
  addEventListener('pointermove', onMove);

  // --- loop ------------------------------------------------------------------------------------------
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    aspect = w / h;
  }
  const setRatio = () => { renderer.setPixelRatio(Math.min(ratio, ratioCap)); resize(); };
  // While the stage height animates between screens, resize at most every 100 ms: reallocating the
  // drawing buffer on every frame is what made transitions stutter on phones.
  let lastResize = 0, resizeT = 0;
  const ro = new ResizeObserver(() => {
    clearTimeout(resizeT);
    const wait = 100 - (performance.now() - lastResize);
    if (wait <= 0) { lastResize = performance.now(); resize(); } else resizeT = window.setTimeout(() => { lastResize = performance.now(); resize(); }, wait);
  });
  ro.observe(canvas);

  let raf = 0, last = performance.now(), fps = 60, frames = 0, fpsT = last;
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (document.hidden || !active) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!reduced) time.value += dt;
    const t = time.value;
    frameView(dt);

    paintMat.uniforms.uBob.value = Math.sin(t * 1.1) * 2.2; // the boat rides the swell
    paintMat.uniforms.uRock.value = Math.sin(t * 0.9) * 0.004;

    // Rod: casts in a cycle, flexes as it swings; nibbles and a strike bend it down. While asking, the cycle only
    // finishes its cast (the float stays out); while scanning it ends reeled in, leaving the line free to catch koi.
    const since = t - caughtAt, nib = Math.max(0, Math.sin(t * (floatMode === 'wait' ? 4.4 : 2.6))) ** 12;
    let c = castClock % CAST;
    const prevC = c, caught = hook ? hookRod(hook) : null;
    if (!reduced && !hook && (floatMode === 'cycle' ? !(busy && c >= REST) : c < REL + FLY + 0.55)) { castClock += dt; c = castClock % CAST; }
    let th = reduced ? 0 : (caught ? caught.th : castAngle(c) + reelLift(c)) + Math.sin(t * 0.7) * 0.012 + Math.sin(t * 1.9) * 0.004;
    if (floatMode === 'caught' && since < 4) th += 0.16 * Math.min(1, since / 0.3) * Math.exp(-Math.max(0, since - 1.2) * 1.4); // the strike
    if (dt > 0) { // the tip lags behind the swing, then overshoots: a spring driven by the swing's acceleration
      const thv = (th - flex.th) / dt, tha = Math.max(-40, Math.min(40, (thv - flex.thv) / dt));
      flex.th = th; flex.thv = thv;
      flex.v += (-140 * flex.b - 10 * flex.v - 1.2 * tha) * dt; flex.b += flex.v * dt;
    }
    let bend = flex.b - nib * (floatMode === 'wait' ? 0.06 : 0.02) + (caught ? caught.bend : 0);
    if (floatMode === 'caught' && since < 4) bend += (-0.22 + Math.sin(since * 21) * 0.04) * Math.min(1, since / 0.3) * Math.exp(-Math.max(0, since - 1.2) * 1.4);
    poseRod(th, bend, paintMat.uniforms.uBob.value, paintMat.uniforms.uRock.value);
    // The float: flies from the tip to mid-lake, rides the swell (nibbles dip it, a bite pulls it under), is reeled back.
    drawCast.mesh.visible = false;
    bobber.rotation.z = 0;
    if (hook) updateHook(hook, dt);
    else {
      flt.v = false;
      const tx = tip.x, ty = -tip.y;
      if (c >= REL && c < REL + FLY) {
        const k = (c - REL) / FLY;
        Object.assign(flt, { x: lerp(tx, LAND.x, k), y: lerp(ty, LAND.y, k) - Math.sin(k * Math.PI) * 80, s: lerp(1.3, floatScale(LAND.y), k), v: true });
        castLine(flt.x, flt.y - 11 * flt.s, 0.04);
      } else if (c >= REL + FLY && c < REEL) {
        if (prevC < REL + FLY && prevC >= REL) { ripple(LAND.x, LAND.y, 0.7); splash(LAND.x, LAND.y, 6, 0.25, 0.8); }
        const bite = floatMode === 'caught' && since < 1.4;
        if (floatMode === 'wait' && nib > 0.5 !== nibUp) { nibUp = !nibUp; if (nibUp) ripple(LAND.x, LAND.y, 0.3); }
        Object.assign(flt, { x: LAND.x, y: LAND.y + Math.sin(t * 2.2) * 0.8 + nib * (floatMode === 'wait' ? 4 : 1.2) + (bite ? 8 : 0), s: floatScale(LAND.y), v: !bite || since < 0.12 });
        castLine(flt.x, flt.y - (flt.v ? 11 * flt.s : 0), bite ? 0 : 0.14);
        bobber.rotation.z = Math.sin(t * 1.7) * 0.12;
      } else if (c >= REEL && c < REST) {
        const k = (c - REEL) / (REST - REEL);
        if (k < 0.6) {
          const e = smooth(k / 0.6);
          flt.x = lerp(LAND.x, NEAR.x, e); flt.y = lerp(LAND.y, NEAR.y, e); flt.s = floatScale(flt.y);
          if (t - wakeT > 0.3) { wakeT = t; ripple(flt.x, flt.y, 0.25); }
        } else {
          const e = (k - 0.6) / 0.4;
          flt.x = lerp(NEAR.x, tx, e); flt.y = lerp(NEAR.y, ty, e) - Math.sin(e * Math.PI) * 40; flt.s = lerp(floatScale(NEAR.y), 1.3, e);
        }
        flt.v = true;
        castLine(flt.x, flt.y - 11 * flt.s, 0.06);
      }
    }
    bobber.visible = flt.v;
    if (flt.v) { bobber.position.set(flt.x, -(flt.y - 4 * flt.s), 0); bobber.scale.setScalar(flt.s); }
    // Lantern: a pendulum hanging from the moving tip, nudged by the breeze; it dips when tugged.
    if (Number.isNaN(tipVel.x)) tipVel.set(0, 0);
    const vx = dt > 0 ? (tip.x - lanternPivot.position.x) / dt : 0, ax = dt > 0 ? Math.max(-3000, Math.min(3000, (vx - tipVel.x) / dt)) : 0;
    tipVel.set(vx, 0);
    lanternPivot.position.copy(tip);
    const breeze = reduced ? 0 : Math.sin(t * 1.3) * 0.35 + Math.sin(t * 0.37) * 0.2 + nib * (floatMode === 'wait' ? 6 : 1.5);
    pend.v += (-77 * Math.sin(pend.a) - 1.6 * pend.v - ax / 80 + breeze) * dt; pend.a += pend.v * dt;
    if (Math.abs(pend.a) > 0.7) { pend.a = Math.sign(pend.a) * 0.7; pend.v *= -0.3; } // a hard whip swings it, never over the tip
    lanternPivot.rotation.z = pend.a;
    const dip = nib * (floatMode === 'wait' ? 3 : 1) + (floatMode === 'caught' && since < 3 ? 14 * Math.exp(-since * 3) : 0);
    lantern.position.y = -(L.y - ROD_TIP.y) - dip; // the cord stretches, the rod tip stays on the rod
    (cordGeo.attributes.position as THREE.BufferAttribute).setY(1, lanternTop - dip);
    cordGeo.attributes.position.needsUpdate = true;
    const flick = 0.75 + Math.sin(t * 7.3) * 0.08 + Math.sin(t * 13.1) * 0.06;
    (lanternGlow.material as THREE.MeshBasicMaterial).opacity = flick * (floatMode === 'caught' && since < 1.5 ? 1.4 : 0.6);
    (stoneGlow.material as THREE.MeshBasicMaterial).opacity = 0.5 * (flick + Math.sin(t * 5.1 + 1) * 0.05);
    (sunGlow.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(t * 0.4) * 0.04;

    if (busy) busyFor += dt;
    school.forEach((f) => {
      if (f.extra) f.vis = Math.min(1, Math.max(0, f.vis + ((busy && busyFor > f.delay) || f.hooked ? 1 : -1) * dt / 1.4));
      if (f.away > 0) { f.away -= dt; f.rise = 0; } else f.rise = Math.min(1, f.rise + dt / 1.2); // caught: back after a while, rising from the deep
      f.mat.uniforms.uAmp.value = f.hooked ? 12 : 5;
      if (f.hooked) return;
      const o = f.away > 0 ? 0 : f.vis * f.rise;
      f.mesh.visible = o > 0.01;
      f.mat.uniforms.uOpacity.value = o;
      f.flee.multiplyScalar(0.985);
      const { x, y } = koiAt(f);
      const dx = x - f.prev.x, dy = y - f.prev.y;
      if (dx * dx + dy * dy > 1e-6) { // turn smoothly toward where it is actually going
        const want = Math.atan2(dy, dx);
        f.yaw += Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw)) * Math.min(1, dt * 6);
      }
      f.prev.set(x, y);
      f.mesh.position.set(x, -y, 0);
      face(f.mesh, Math.cos(f.yaw), Math.sin(f.yaw) * 0.45, koiSize(f, y) * (0.75 + 0.25 * f.rise));
    });
    // Nobody has tried yet: now and then a ring opens around a koi in view, as a hint.
    if (busy && !hook && !fished && !reduced && (hintT += dt) > 6) {
      hintT = 3;
      const near = school.filter((f) => f.mesh.visible && f.vis > 0.9).map(koiAt).filter((p) => Math.abs(p.x - view.cx) < view.vw * 0.42 && p.y > view.cy - view.vh * 0.3 && p.y < view.cy + view.vh * 0.22);
      const p = near[Math.floor(Math.random() * near.length)];
      if (p) ripple(p.x, p.y, 0.45);
    }

    updateCatches(dt);
    updateLeaps(dt);
    updateDrops(dt);
    updateRings(dt);
    if (!reduced) {
      for (let i = 0; i < PETALS; i++) {
        petalPos[i * 3 + 1] -= dt * (26 + (i % 5) * 7);
        petalPos[i * 3] += Math.sin(t + i) * dt * 22;
        if (petalPos[i * 3 + 1] < -H) { petalPos[i * 3 + 1] = 10; petalPos[i * 3] = Math.random() * W; }
      }
      petalGeo.attributes.position.needsUpdate = true;
    }
    renderer.render(scene, camera);
    frames++;
    if (now - fpsT > 1000) {
      const span = now - fpsT;
      fps = (frames * 1000) / span; frames = 0; fpsT = now;
      // Two slow seconds in a row: render fewer pixels (never below 1×) so motion stays smooth.
      if (span < 1500 && fps < 42 && ratio > 1) { if (++slow >= 2) { ratio = Math.max(1, ratio - 0.25); slow = 0; setRatio(); } } else slow = 0;
    }
  }
  setRatio();
  raf = requestAnimationFrame(frame);

  return {
    setReducedMotion(on) { reduced = on; },
    setStation(s) { station = s; },
    catchPhoto,
    leap(cat, thumb, onLand) {
      if (reduced || !active) return onLand?.();
      jump({ x: NET.x, y: NET.y + 6 }, JARS[cat], 1, 120, onLand, { blob: thumb, cat });
    },
    overflow,
    setFloatMode(mode) {
      if (mode === floatMode) return;
      floatMode = mode;
      const c = castClock % CAST;
      if (mode !== 'cycle' && c >= REEL) castClock += CAST - c; // asking: cast the float out now, and leave it there
      if (mode === 'caught') {
        caughtAt = time.value;
        ripple(LAND.x, LAND.y, 1); // the koi bites where the float is (or is just landing)
        if (!reduced) setTimeout(() => jump(LAND, { x: NET.x, y: NET.y + 6 }, 0.7, 120), 350);
      }
    },
    setActive(on) { active = on; if (on) { last = fpsT = performance.now(); frames = 0; } },
    setBusy(on) { // scanning: the AI shares the phone's CPU; more koi come up, and they can be caught
      if (on && !busy) { busyFor = 0; fished = false; hintT = 0; }
      busy = on;
      ratioCap = on ? 1.5 : MAX_RATIO; setRatio();
    },
    stats: () => ({
      fps: Math.round(fps), triangles: renderer.info.render.triangles, calls: renderer.info.render.calls,
      koi: school.filter((f) => f.mesh.visible && !f.hooked).map((f) => {
        const p = koiAt(f);
        return [((p.x - view.cx) / view.vw + 0.5) * canvas.clientWidth, ((p.y - view.cy) / view.vh + 0.5) * canvas.clientHeight] as [number, number];
      }),
    }),
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); clearTimeout(resizeT);
      canvas.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove);
      scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
      owned.forEach((x) => x.dispose());
      renderer.dispose();
    },
  };
}
