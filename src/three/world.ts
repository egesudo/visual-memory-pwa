// The shared 3D lake world: fisherman in a wooden boat, koi, torii, pine, lantern, baskets, petals.
// Every mesh has a "role"; a style swaps all materials at once, so the three looks share one scene.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STYLES, type Role, type Style, type StyleId } from './palette';
import { createWater } from './water';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Camera stations: each app screen looks at a different part of the same lake. */
export type Station = 'wide' | 'net' | 'baskets' | 'float' | 'sky';
const STATIONS: Record<Station, { pos: THREE.Vector3; look: THREE.Vector3; follow?: boolean }> = {
  wide: { pos: V(0, 2.4, 9.5), look: V(0, 1.0, 0) },     // welcome
  net: { pos: V(0.85, 2.8, 7.6), look: V(0.6, 0.4, -0.2) }, // scanning: cards fall, koi swim into the net
  baskets: { pos: V(1.9, 2.4, 4.3), look: V(0.8, 0.4, 0.1) }, // sorting: photos leap from the net into the six baskets
  float: { pos: V(3.0, 1.7, 0.9), look: V(0, 0, 0), follow: true }, // AI answer: float close-up
  sky: { pos: V(0, 3.4, 10.5), look: V(0, 2.6, -6) },    // summary header band
};

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const weave = canvasTexture(128, 128, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#a89c8a'; g.lineWidth = 5;
  for (let i = -128; i < 256; i += 16) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke();
    g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke();
  }
});
weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
weave.repeat.set(6, 2);

const dot = canvasTexture(32, 32, (g) => {
  g.fillStyle = '#fff';
  g.beginPath(); g.ellipse(16, 16, 14, 9, 0.6, 0, Math.PI * 2); g.fill();
});

function toonRamp(steps: number) {
  const data = new Uint8Array(steps).map((_, i) => Math.round(70 + (185 * i) / Math.max(1, steps - 1)));
  const t = new THREE.DataTexture(data, steps, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** Hull: side profile extruded, then tapered toward bow, stern and keel. */
function hullGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-1.5, 0.42); s.lineTo(1.3, 0.42);
  s.quadraticCurveTo(1.7, 0.5, 1.85, 0.82);
  s.quadraticCurveTo(1.45, 0.06, 0.95, 0); s.lineTo(-1.25, 0);
  s.quadraticCurveTo(-1.55, 0.08, -1.5, 0.42);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 10, steps: 1 });
  g.translate(0, -0.2, -0.5);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + 0.2;
    const t = Math.min(1, Math.abs(x) / 1.85);
    p.setZ(i, p.getZ(i) * (1 - t ** 3) * (0.5 + 0.5 * Math.min(1, y / 0.42)) * 0.92);
  }
  g.computeVertexNormals();
  return g;
}

function koiGeometry() {
  const body = new THREE.SphereGeometry(0.5, 24, 12);
  body.scale(1, 0.26, 0.34);
  const tail = new THREE.Shape();
  tail.moveTo(0, 0); tail.lineTo(-0.36, 0.2); tail.quadraticCurveTo(-0.27, 0, -0.36, -0.2); tail.lineTo(0, 0);
  const tg = new THREE.ShapeGeometry(tail);
  tg.rotateX(-Math.PI / 2); tg.translate(-0.4, 0, 0);
  const fin = new THREE.Shape();
  fin.moveTo(0, 0); fin.lineTo(-0.16, 0.22); fin.lineTo(0.06, 0.06);
  const f1 = new THREE.ShapeGeometry(fin); f1.rotateX(-Math.PI / 2); f1.translate(0.12, 0, 0.12);
  const f2 = f1.clone(); f2.scale(1, 1, -1); f2.translate(0, 0, 0);
  const dorsal = new THREE.Shape();
  dorsal.moveTo(0.12, 0); dorsal.quadraticCurveTo(-0.02, 0.13, -0.22, 0.05); dorsal.lineTo(-0.2, 0);
  const dg = new THREE.ShapeGeometry(dorsal); dg.translate(0, 0.11, 0);
  const g = mergeGeometries([body.toNonIndexed(), tg.toNonIndexed(), f1.toNonIndexed(), f2.toNonIndexed(), dg.toNonIndexed()])!;
  g.scale(0.62, 0.62, 0.62);
  g.computeVertexNormals();
  // Fixed red-patch pattern; colors are painted per style.
  const p = g.attributes.position;
  const patch = new Uint8Array(p.count).map((_, i) => {
    const x = p.getX(i), z = p.getZ(i);
    return Math.sin(x * 14 + 1.3) * Math.cos(z * 20) + Math.sin(x * 9) > 0.45 ? 1 : 0;
  });
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3), 3));
  return { g, patch };
}

function ridge(width: number, height: number, seed: number, peak = 0) {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, -2);
  for (let i = 0; i <= 48; i++) {
    const x = -width / 2 + (width * i) / 48, t = i / 48;
    let y = height * (0.45 + 0.25 * Math.sin(t * 7 + seed) + 0.15 * Math.sin(t * 19 + seed * 2) + 0.08 * Math.sin(t * 41 + seed));
    if (peak) y = Math.max(y, height * peak * (1 - Math.abs(t - 0.62) * 4.2));
    s.lineTo(x, y);
  }
  s.lineTo(width / 2, -2);
  return new THREE.ShapeGeometry(s);
}

export type Category = 'places' | 'events' | 'lessons' | 'activities' | 'career' | 'shopping';

export interface World {
  setStyle(id: StyleId): void;
  setReducedMotion(on: boolean): void;
  setStation(s: Station): void;
  setActive(on: boolean): void; // false: stage hidden, stop rendering
  setBusy(on: boolean): void;   // true: AI is analyzing, render lighter
  /** Scanning: a photo card drops onto the water, becomes a koi and swims into the net. */
  catchPhoto(thumb: Blob | undefined, cat: Category | null): void;
  /** Sorting: the photo leaps like a fish from the net into its category's basket; onLand fires as it drops in. */
  leap(cat: Category, thumb: Blob | undefined, onLand?: () => void): void;
  /** End of sorting: every basket that got photos spills over. */
  overflow(): void;
  /** Ask: 'wait' = quick nibbles while searching, 'caught' = float pulled under, 'cycle' = normal casting. */
  setFloatMode(mode: 'cycle' | 'wait' | 'caught'): void;
  stats(): { fps: number; triangles: number; calls: number };
  dispose(): void;
}

export function createWorld(canvas: HTMLCanvasElement): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 220);
  let station: Station = 'wide', active = true;
  // Resolution: up to 2× pixels; lowered while scanning and on devices that cannot keep up.
  const MAX_RATIO = Math.min(devicePixelRatio, 2);
  let ratio = MAX_RATIO, ratioCap = MAX_RATIO, slow = 0;
  const setRatio = () => { renderer.setPixelRatio(Math.min(ratio, ratioCap)); resize(); };
  // Opening shot: the camera starts high in the sky and glides down to the lake.
  const camPos = V(0, 7, 14), camLook = V(0, 4, -10), goalPos = V(0, 0, 0), goalLook = V(0, 0, 0);
  const time = { value: 0 };
  let style: Style = STYLES.ukiyoe, styleId: StyleId = 'ukiyoe';

  // --- materials -------------------------------------------------------------------------
  const outlineU = { value: 0.02 };
  const outlineMat = new THREE.MeshBasicMaterial({ color: '#000', side: THREE.BackSide });
  outlineMat.onBeforeCompile = (s) => {
    s.uniforms.uOutline = outlineU;
    s.vertexShader = 'uniform float uOutline;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * uOutline;');
  };
  const cache = new Map<string, THREE.Material>();
  const material = (role: Role, opts: { koi?: boolean } = {}) => {
    const key = styleId + role + (opts.koi ? 'k' : '');
    let m = cache.get(key);
    if (m) return m;
    const params = {
      color: opts.koi ? '#fff' : style.colors[role], vertexColors: !!opts.koi,
      map: role === 'basket' ? weave : null, flatShading: role === 'pine' || role === 'stone',
    };
    m = style.shading === 'toon'
      ? new THREE.MeshToonMaterial({ ...params, gradientMap: toonRamp(style.steps) })
      : new THREE.MeshStandardMaterial({ ...params, roughness: 0.82, metalness: 0 });
    if (opts.koi) {
      // Swim: a travelling sine wave bends the body, stronger toward the tail.
      m.onBeforeCompile = (s) => {
        s.uniforms.uTime = time;
        s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nfloat ph = float(gl_InstanceID) * 1.7;\nfloat tw = clamp(0.3 - position.x, 0.0, 0.9);\ntransformed.z += sin(position.x * 7.0 - uTime * 7.0 + ph) * 0.12 * tw * tw + sin(uTime * 7.0 + ph) * 0.008;');
      };
    }
    cache.set(key, m);
    return m;
  };

  const parts: { mesh: THREE.Mesh; role: Role; outline?: THREE.Mesh }[] = [];
  const part = (geo: THREE.BufferGeometry, role: Role, parent: THREE.Object3D, outline = true) => {
    const mesh = new THREE.Mesh(geo);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    const o = outline ? new THREE.Mesh(geo, outlineMat) : undefined;
    if (o) mesh.add(o);
    parts.push({ mesh, role, outline: o });
    return mesh;
  };
  const at = <T extends THREE.Object3D>(m: T, x: number, y: number, z: number, ry = 0, rz = 0, rx = 0) => {
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m;
  };

  // --- sky, sun, mountains -----------------------------------------------------------------
  const sun = new THREE.Mesh(new THREE.CircleGeometry(5, 48), new THREE.MeshBasicMaterial({ fog: false }));
  at(sun, 9, 16, -70);
  scene.add(sun);
  const mountains = [
    { g: ridge(120, 13, 1.2, 1.25), z: -52 }, { g: ridge(100, 8, 2.7), z: -40 }, { g: ridge(80, 4.5, 4.1), z: -30 },
  ].map(({ g, z }) => {
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ fog: false }));
    m.position.set(0, -0.6, z);
    scene.add(m);
    return m;
  });

  // --- water ------------------------------------------------------------------------------
  const water = createWater(time);
  scene.add(water.mesh);

  // --- boat, fisherman, rod, float --------------------------------------------------------
  const boat = at(new THREE.Group(), 0.3, 0.02, 0.6, -0.42);
  scene.add(boat);
  part(hullGeometry(), 'hull', boat);
  at(part(new THREE.BoxGeometry(2.6, 0.04, 0.5), 'wood', boat), -0.1, 0.2, 0);
  const man = at(new THREE.Group(), -0.75, 0.22, 0, 0.15);
  boat.add(man);
  at(part(new THREE.CylinderGeometry(0.3, 0.34, 0.14, 14), 'kimono', man), 0, 0.07, 0);
  const torso = at(new THREE.Group(), 0, 0.12, 0);
  man.add(torso);
  at(part(new THREE.CylinderGeometry(0.14, 0.27, 0.52, 18), 'kimono', torso), 0, 0.26, 0);
  at(part(new THREE.CapsuleGeometry(0.05, 0.26, 4, 10), 'kimono', torso), 0.12, 0.3, -0.16, 0, -0.9); // resting arm
  const head = at(new THREE.Group(), 0.02, 0.62, 0);
  torso.add(head);
  at(part(new THREE.SphereGeometry(0.12, 20, 14), 'skin', head), 0, 0, 0);
  at(part(new THREE.ConeGeometry(0.38, 0.2, 28), 'straw', head), 0, 0.16, 0);
  at(part(new THREE.TorusGeometry(0.3, 0.012, 6, 28), 'ink', head, false), 0, 0.08, 0, 0, 0, Math.PI / 2).rotation.x = Math.PI / 2; // hat band
  // The casting arm pivots at the shoulder and holds the rod, so arm and rod swing together.
  const arm = at(new THREE.Group(), 0.12, 0.44, 0.06);
  torso.add(arm);
  at(part(new THREE.CapsuleGeometry(0.05, 0.22, 4, 10), 'kimono', arm), 0.12, -0.07, 0, 0, -2.1);
  at(part(new THREE.SphereGeometry(0.045, 10, 8), 'skin', arm), 0.24, -0.14, 0);
  const rod = at(new THREE.Group(), 0.24, -0.14, 0);
  arm.add(rod);
  const rodCurve = new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(0.95, 1.05, 0), V(1.8, 1.1, 0));
  const rodGeo = new THREE.TubeGeometry(rodCurve, 32, 0.018, 6);
  const rodRest = Float32Array.from(rodGeo.attributes.position.array as Float32Array);
  part(rodGeo, 'wood', rod, false);
  const tip = at(new THREE.Object3D(), 1.8, 1.1, 0);
  rod.add(tip);
  /** Bends the rod toward its tip (b > 0: tip pulled down, as by a fish or the line's weight). */
  function bendRod(b: number) {
    const p = rodGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = rodRest[i * 3], y = rodRest[i * 3 + 1], s = Math.min(1, Math.max(0, x / 1.8)) ** 2;
      p.setXY(i, x - b * s * 0.12, y - b * s * 0.5);
    }
    p.needsUpdate = true;
    tip.position.set(1.8 - b * 0.12, 1.1 - b * 0.5, 0);
  }

  const float = new THREE.Group();
  scene.add(float);
  part(new THREE.SphereGeometry(0.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 'vermilion', float);
  part(new THREE.SphereGeometry(0.1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 'floatWhite', float);
  at(part(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 6), 'ink', float, false), 0, 0.15, 0);
  const LINE_PTS = 16;
  const lineGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: LINE_PTS }, () => V(0, 0, 0)));
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial());
  scene.add(line);

  // Six bamboo baskets (bikku) in the boat, one per category, tied with a colored cord, water at the mouth.
  const basketGeo = new THREE.LatheGeometry(
    [[0, 0], [0.28, 0.02], [0.38, 0.2], [0.35, 0.4], [0.22, 0.54], [0.15, 0.6], [0.18, 0.66]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
  // A forked koi tail sticking out of each basket (extruded, so it shows from both sides).
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0); tailShape.lineTo(-0.15, 0.26); tailShape.quadraticCurveTo(0, 0.14, 0.15, 0.26); tailShape.lineTo(0, 0);
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.025, bevelEnabled: false });
  tailGeo.translate(0, 0, -0.0125);
  const basketByCat = new Map<Category, THREE.Group>();
  const basketWater = new Map<THREE.Group, { mesh: THREE.Mesh; bump: number }>();
  const pondGeo = new THREE.CircleGeometry(0.165, 24).rotateX(-Math.PI / 2);
  const pondMat = new THREE.MeshBasicMaterial();
  (['places', 'events', 'lessons', 'activities', 'career', 'shopping'] as const).forEach((cat, i) => {
    const b = at(new THREE.Group(), 0.08 + (i % 3) * 0.4, 0.2, (i < 3 ? -0.18 : 0.19), i * 0.7);
    b.scale.setScalar(0.4);
    const pond = at(new THREE.Mesh(pondGeo, pondMat), 0, 0.61, 0);
    b.add(pond);
    basketWater.set(b, { mesh: pond, bump: 0 });
    boat.add(b);
    part(basketGeo, 'basket', b);
    at(part(new THREE.TorusGeometry(0.2, 0.04, 8, 20), cat, b, false), 0, 0.57, 0, 0, 0, Math.PI / 2);
    at(part(tailGeo, 'koiRed', b, false), 0.03, 0.62, 0, 0.4, 0.25);
    basketByCat.set(cat, b);
  });

  // --- shore: rocks, stone lantern, pine branch framing the top-left -----------------------
  const islet = at(new THREE.Group(), -1.9, 0, 2.2);
  scene.add(islet);
  at(part(new THREE.SphereGeometry(1, 18, 10), 'grass', islet), 0, -0.55, 0).scale.set(1.3, 0.75, 1);
  at(part(new THREE.DodecahedronGeometry(0.42), 'stone', islet), 0.75, 0.0, 0.35);
  at(part(new THREE.DodecahedronGeometry(0.28), 'stone', islet), -0.4, 0.02, 0.6);
  const lantern = at(new THREE.Group(), 0.1, 0.18, 0);
  islet.add(lantern);
  at(part(new THREE.CylinderGeometry(0.2, 0.26, 0.12, 6), 'stone', lantern), 0, 0, 0);
  at(part(new THREE.CylinderGeometry(0.07, 0.08, 0.42, 8), 'stone', lantern), 0, 0.27, 0);
  at(part(new THREE.CylinderGeometry(0.18, 0.15, 0.1, 6), 'stone', lantern), 0, 0.52, 0);
  at(part(new THREE.BoxGeometry(0.22, 0.2, 0.22), 'stone', lantern), 0, 0.67, 0);
  at(part(new THREE.BoxGeometry(0.1, 0.09, 0.24), 'lotus', lantern, false), 0, 0.68, 0);
  at(part(new THREE.ConeGeometry(0.33, 0.22, 6), 'stone', lantern), 0, 0.88, 0);
  at(part(new THREE.SphereGeometry(0.05, 8, 6), 'stone', lantern), 0, 1.02, 0);

  const pine = at(new THREE.Group(), -2.5, -0.4, 4.6);
  scene.add(pine);
  const trunk = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0.35, 1.6, 0), V(0.75, 3.0, -0.2), V(1.6, 3.9, -0.5)]);
  part(new THREE.TubeGeometry(trunk, 30, 0.16, 8), 'trunk', pine);
  // Cloud-pruned pads (niwaki), each on its own branch so none of them floats.
  ([[0.55, 3.35, 0.05, 0.75, 0.7], [1.45, 4.15, -0.45, 0.7, 0.95], [2.3, 4.4, -0.6, 0.6, 1], [0.05, 2.45, 0.3, 0.5, 0.5]] as const).forEach(([x, y, z, s, t]) => {
    const from = trunk.getPoint(t);
    const branch = new THREE.QuadraticBezierCurve3(from, V((from.x + x) / 2, Math.max(from.y, y) + 0.05, (from.z + z) / 2), V(x, y - 0.08, z));
    part(new THREE.TubeGeometry(branch, 10, 0.06, 6), 'trunk', pine);
    const f = at(part(new THREE.IcosahedronGeometry(0.75, 1), 'pine', pine), x, y, z);
    f.scale.set(1.25 * s, 0.36 * s, 0.95 * s);
  });

  // --- torii standing in the water, far left ---------------------------------------------
  const torii = at(new THREE.Group(), -1.8, 0, -9, 0.25);
  torii.scale.setScalar(1.25);
  scene.add(torii);
  [-1, 1].forEach((sx) => {
    at(part(new THREE.CylinderGeometry(0.11, 0.14, 2.8, 10), 'vermilion', torii), sx * 1.05, 1.4, 0);
    at(part(new THREE.CylinderGeometry(0.16, 0.16, 0.25, 10), 'ink', torii), sx * 1.05, 0.12, 0);
  });
  at(part(new THREE.BoxGeometry(3.1, 0.13, 0.16), 'vermilion', torii), 0, 2.25, 0);
  const kasagi = new THREE.BoxGeometry(3.7, 0.16, 0.28, 12, 1, 1);
  const kp = kasagi.attributes.position;
  for (let i = 0; i < kp.count; i++) kp.setY(i, kp.getY(i) + (kp.getX(i) / 1.85) ** 4 * 0.22); // curved-up ends
  kasagi.computeVertexNormals();
  at(part(kasagi, 'ink', torii), 0, 2.78, 0);
  at(part(new THREE.BoxGeometry(3.4, 0.12, 0.22), 'vermilion', torii), 0, 2.62, 0);

  // --- lotus pads, koi, petals -------------------------------------------------------------
  [[-0.4, 5.6, 0.5], [0.55, 6.3, 0.38], [-0.9, 4.4, 0.32], [0.9, 4.9, 0.3]].forEach(([x, z, r], i) => {
    at(part(new THREE.CylinderGeometry(r, r, 0.02, 22, 1, false, 0.3, Math.PI * 2 - 0.6), 'pad', scene, false), x, 0.03, z, i);
    if (i === 0) {
      const flower = at(new THREE.Group(), x + 0.1, 0.06, z);
      scene.add(flower);
      for (let k = 0; k < 6; k++) at(part(new THREE.ConeGeometry(0.07, 0.2, 4), 'lotus', flower, false), 0, 0.07, 0, (k / 6) * Math.PI * 2, 0.5);
    }
  });

  const { g: koiGeo, patch } = koiGeometry();
  const KOI = 9;
  const koi = new THREE.InstancedMesh(koiGeo, undefined, KOI);
  koi.renderOrder = 0;
  scene.add(koi);
  const school = Array.from({ length: KOI }, (_, i) => ({
    cx: i % 2 ? 0.2 : 0.8, cz: i % 2 ? 3.0 : -1.2,
    r: 0.7 + (i % 4) * 0.35, speed: (0.22 + (i % 5) * 0.05) * (i % 2 ? 1 : -1), phase: i * 1.3, y: -0.09 - (i % 3) * 0.05,
    flee: new THREE.Vector2(), prev: new THREE.Vector2(NaN, NaN), yaw: 0,
  }));
  const dummy = new THREE.Object3D();

  const PETALS = 70;
  const petalPos = new Float32Array(PETALS * 3).map((_, i) => (i % 3 === 0 ? (Math.random() - 0.5) * 9 : i % 3 === 1 ? Math.random() * 6 : Math.random() * 12 - 6));
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
  const petals = new THREE.Points(petalGeo, new THREE.PointsMaterial({ size: 0.11, map: dot, transparent: true, alphaTest: 0.4, depthWrite: false }));
  scene.add(petals);

  // --- hand net (tamo) off the bow, and photo catches during scanning ----------------------
  const net = at(new THREE.Group(), 2.0, 0.04, 0.5, 0.3);
  scene.add(net);
  at(part(new THREE.TorusGeometry(0.34, 0.025, 8, 28), 'wood', net), 0, 0, 0, 0, 0, 0.12).rotation.x = Math.PI / 2;
  at(part(new THREE.CylinderGeometry(0.022, 0.022, 1.3, 6), 'wood', net), -0.75, 0.3, 0, 0, 1.1);
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.55, 14, 4, true), new THREE.MeshBasicMaterial({ color: '#F2EBDA', wireframe: true, transparent: true, opacity: 0.5 }));
  at(mesh, 0, -0.28, 0, 0, 0, Math.PI);
  net.add(mesh);
  const netMouth = V(2.0, -0.08, 0.5);
  let netJiggle = 0;

  const loader = new THREE.TextureLoader();
  const frameGeo = new THREE.PlaneGeometry(0.46, 0.58), photoGeo = new THREE.PlaneGeometry(0.4, 0.5);
  interface Catch { card: THREE.Group; koi: THREE.Mesh; t: number; from: THREE.Vector3; splash?: THREE.Vector3; mats: THREE.MeshBasicMaterial[]; tex: THREE.Texture | null }
  const catches: Catch[] = [];
  function photoCard(blob: Blob | undefined, cat: Category | null) {
    const url = blob ? URL.createObjectURL(blob) : '';
    const tex = url ? loader.load(url, () => URL.revokeObjectURL(url), undefined, () => URL.revokeObjectURL(url)) : null;
    if (tex) tex.colorSpace = THREE.SRGBColorSpace;
    const mats = [
      new THREE.MeshBasicMaterial({ color: cat ? style.colors[cat] : style.colors.floatWhite, side: THREE.DoubleSide, transparent: true }),
      new THREE.MeshBasicMaterial({ map: tex, color: tex ? '#ffffff' : style.colors.floatWhite, side: THREE.DoubleSide, transparent: true }),
    ];
    const card = new THREE.Group();
    card.add(new THREE.Mesh(frameGeo, mats[0]));
    card.add(at(new THREE.Mesh(photoGeo, mats[1]), 0, 0, 0.003));
    return { card, mats, tex };
  }
  function catchPhoto(blob: Blob | undefined, cat: Category | null) {
    if (reduced || catches.length >= 6) return;
    const { card, mats, tex } = photoCard(blob, cat);
    const from = V(0.8 + Math.random() * 1.0, 2.8, -1.3 + Math.random() * 1.1);
    card.position.copy(from);
    const koiMesh = new THREE.Mesh(koiGeo, material('koiWhite', { koi: true }));
    koiMesh.visible = false;
    scene.add(card, koiMesh);
    catches.push({ card, koi: koiMesh, t: 0, from, mats, tex });
  }
  const FALL = 1.8, SINK = 0.5, SWIM = 2.0;
  function updateCatches(dt: number) {
    for (let i = catches.length - 1; i >= 0; i--) {
      const c = catches[i];
      c.t += dt;
      if (c.t < FALL) { // flutters down like a leaf, settling flat on the water
        const e = (c.t / FALL) ** 2;
        c.card.position.set(c.from.x + Math.sin(c.t * 3) * 0.25, THREE.MathUtils.lerp(c.from.y, 0.03, e), c.from.z);
        c.card.rotation.set(-Math.PI / 2 * e + Math.sin(c.t * 4) * 0.3 * (1 - e), c.t * 1.2, Math.sin(c.t * 5) * 0.4 * (1 - e));
      } else if (c.t < FALL + SINK) { // splash: the card sinks, a koi appears
        if (!c.splash) {
          c.splash = c.card.position.clone().setY(-0.12);
          water.ripple(c.splash.x, c.splash.z, 1);
          splash(c.splash.clone().setY(0.02), 10, 0.45, 1.1);
          c.koi.visible = true;
        }
        const k = (c.t - FALL) / SINK;
        c.card.position.y = 0.03 - k * 0.15;
        c.mats.forEach((m) => { m.opacity = 1 - k; });
        c.koi.position.copy(c.splash);
        c.koi.scale.setScalar(k);
      } else if (c.t < FALL + SINK + SWIM) { // swims along a curve into the net
        c.card.visible = false;
        const k = (c.t - FALL - SINK) / SWIM, u = 1 - k, s = c.splash!;
        const cx = (s.x + netMouth.x) / 2 - 0.6, cz = (s.z + netMouth.z) / 2 + 0.7;
        c.koi.position.set(u * u * s.x + 2 * u * k * cx + k * k * netMouth.x, -0.12, u * u * s.z + 2 * u * k * cz + k * k * netMouth.z);
        c.koi.rotation.y = -Math.atan2(2 * u * (cz - s.z) + 2 * k * (netMouth.z - cz), 2 * u * (cx - s.x) + 2 * k * (netMouth.x - cx));
        c.koi.scale.setScalar(k > 0.85 ? 1 - (k - 0.85) / 0.15 : 1);
      } else {
        scene.remove(c.card, c.koi);
        c.mats.forEach((m) => m.dispose());
        c.tex?.dispose();
        catches.splice(i, 1);
        netJiggle = 1;
        water.ripple(netMouth.x, netMouth.z, 0.5);
      }
    }
    net.rotation.z = Math.sin(time.value * 22) * 0.07 * netJiggle;
    netJiggle *= 0.94;
  }

  // --- koi leaps: net → basket while sorting, float → net when the AI answers ------------------
  interface Leap {
    koi: THREE.Object3D; t: number; from: THREE.Vector3; to: THREE.Vector3; h: number; size: number;
    onLand?: () => void; basket?: THREE.Group; tail?: THREE.Mesh; mats?: THREE.Material[]; tex?: THREE.Texture | null;
  }
  const leaps: Leap[] = [], wobble = new Map<THREE.Group, number>(), filled = new Set<THREE.Group>();
  const LEAP = 0.95;
  function jump(from: THREE.Vector3, to: THREE.Vector3, size: number, h: number, onLand?: () => void, basket?: THREE.Group, photo?: { blob?: Blob; cat: Category }) {
    let k: THREE.Object3D = new THREE.Mesh(koiGeo, material('koiWhite', { koi: true }));
    let tail: THREE.Mesh | undefined, mats: THREE.Material[] | undefined, tex: THREE.Texture | null | undefined;
    if (photo) { // the photo itself is the fish: card body, koi tail flicking behind it
      const c = photoCard(photo.blob, photo.cat);
      ({ mats, tex } = c);
      tail = at(new THREE.Mesh(tailGeo, material('koiRed')), -0.22, 0, 0, 0, Math.PI / 2);
      tail.scale.setScalar(1.3);
      c.card.add(tail);
      k = c.card;
    }
    k.rotation.order = 'YZX'; // yaw toward the target, then pitch along the arc
    k.scale.setScalar(size);
    scene.add(k);
    leaps.push({ koi: k, t: 0, from, to, h, size, onLand, basket, tail, mats, tex });
    water.ripple(from.x, from.z, 0.8);
    splash(from.clone().setY(0.02), 7, 0.35, 1.0);
  }
  function updateLeaps(dt: number) {
    for (let i = leaps.length - 1; i >= 0; i--) {
      const l = leaps[i];
      l.t += dt;
      const k = Math.min(1, l.t / LEAP);
      const dx = l.to.x - l.from.x, dz = l.to.z - l.from.z;
      const dy = l.to.y - l.from.y + Math.cos(k * Math.PI) * l.h * Math.PI;
      l.koi.position.lerpVectors(l.from, l.to, k);
      l.koi.position.y += Math.sin(k * Math.PI) * l.h;
      l.koi.rotation.set(0, -Math.atan2(dz, dx) + Math.sin(l.t * 24) * 0.25 * (1 - k), Math.atan2(dy, Math.hypot(dx, dz)));
      if (l.tail) l.tail.rotation.y = Math.sin(l.t * 30) * 0.7;
      if (l.basket) l.koi.scale.setScalar(l.size * (k > 0.8 ? 1 - (k - 0.8) / 0.2 * 0.85 : 1)); // dives into the narrow mouth
      if (k >= 1) {
        scene.remove(l.koi);
        l.mats?.forEach((m) => m.dispose());
        l.tex?.dispose();
        leaps.splice(i, 1);
        if (l.basket) {
          wobble.set(l.basket, 1);
          filled.add(l.basket);
          const w = basketWater.get(l.basket);
          if (w) w.bump = 1;
          splash(l.to, 12, 0.55, 1.3); // water jumps out over the rim
        } else water.ripple(l.to.x, l.to.z, 0.6);
        l.onLand?.();
      }
    }
    basketWater.forEach((w) => { // the water swells at the mouth, then settles
      w.mesh.position.y = 0.61 + w.bump * 0.06;
      w.mesh.scale.setScalar(1 + w.bump * 0.12);
      w.bump *= 0.9;
    });
    wobble.forEach((w, b) => { // the basket rocks as the koi drops in
      b.rotation.z = Math.sin(time.value * 18) * 0.14 * w;
      if (w < 0.01) { wobble.delete(b); b.rotation.z = 0; } else wobble.set(b, w * 0.93);
    });
  }

  // --- splash drops: one pool of points for every splash (cards, leaps, overflowing baskets) ----
  const DROPS = 240;
  const dropPos = new Float32Array(DROPS * 3).fill(-99), dropVel = new Float32Array(DROPS * 3), dropLife = new Float32Array(DROPS);
  const dropGeo = new THREE.BufferGeometry();
  dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  const drops = new THREE.Points(dropGeo, new THREE.PointsMaterial({ size: 0.045, map: dot, transparent: true, alphaTest: 0.3, depthWrite: false }));
  drops.frustumCulled = false;
  scene.add(drops);
  let nextDrop = 0;
  function splash(p: THREE.Vector3, n: number, speed: number, up: number) {
    if (reduced) return;
    for (let i = 0; i < n; i++) {
      const j = nextDrop; nextDrop = (nextDrop + 1) % DROPS;
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.8);
      dropPos.set([p.x, p.y, p.z], j * 3);
      dropVel.set([Math.cos(a) * s, up * (0.5 + Math.random() * 0.7), Math.sin(a) * s], j * 3);
      dropLife[j] = 1.6;
    }
  }
  function updateDrops(dt: number) {
    let any = false;
    for (let j = 0; j < DROPS; j++) {
      if (dropLife[j] <= 0) continue;
      any = true;
      dropLife[j] -= dt;
      dropVel[j * 3 + 1] -= 5.5 * dt;
      for (let a = 0; a < 3; a++) dropPos[j * 3 + a] += dropVel[j * 3 + a] * dt;
      if (dropPos[j * 3 + 1] < -0.02 || dropLife[j] <= 0) { dropLife[j] = 0; dropPos[j * 3 + 1] = -99; }
    }
    if (any) dropGeo.attributes.position.needsUpdate = true;
  }
  function overflow() {
    filled.forEach((b) => {
      b.updateWorldMatrix(true, false);
      const mouth = b.localToWorld(V(0, 0.66, 0));
      splash(mouth, 22, 0.75, 1.5);
      wobble.set(b, 1);
      const w = basketWater.get(b);
      if (w) w.bump = 1.4;
    });
    filled.clear();
  }

  // --- lights -------------------------------------------------------------------------------
  const hemi = new THREE.HemisphereLight('#ffffff', '#8a8a8a', 1);
  const sunLight = new THREE.DirectionalLight('#ffffff', 2);
  sunLight.position.set(-6, 10, 6);
  Object.assign(sunLight.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
  sunLight.shadow.mapSize.set(1024, 1024);
  scene.add(hemi, sunLight);

  // --- style switching ----------------------------------------------------------------------
  function setStyle(id: StyleId) {
    styleId = id; style = STYLES[id];
    const [top, mid, low] = style.sky;
    scene.background = canvasTexture(4, 256, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, top); gr.addColorStop(0.55, mid); gr.addColorStop(1, low);
      g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    });
    scene.fog = new THREE.Fog(style.fog, style.fogNear, style.fogFar);
    renderer.shadowMap.enabled = style.shadows;
    sunLight.castShadow = style.shadows;
    sunLight.intensity = style.light;
    hemi.intensity = style.ambient;
    hemi.color.set(style.hemi?.[0] ?? '#ffffff');
    hemi.groundColor.set(style.hemi?.[1] ?? '#8a8a8a');
    for (const p of parts) {
      p.mesh.material = material(p.role);
      if (p.outline) p.outline.visible = style.outline > 0;
    }
    outlineU.value = style.outline;
    outlineMat.color.set(style.colors.ink);
    mountains.forEach((m, i) => (m.material as THREE.MeshBasicMaterial).color.set(style.mountains[i]));
    (sun.material as THREE.MeshBasicMaterial).color.set(style.sun);
    koi.material = material('koiWhite', { koi: true });
    const white = new THREE.Color(style.colors.koiWhite), red = new THREE.Color(style.colors.koiRed);
    const col = koiGeo.attributes.color as THREE.BufferAttribute;
    patch.forEach((p, i) => col.setXYZ(i, ...((p ? red : white).toArray() as [number, number, number])));
    col.needsUpdate = true;
    (line.material as THREE.LineBasicMaterial).color.set(style.colors.ink);
    (petals.material as THREE.PointsMaterial).color.set(style.colors.lotus);
    (drops.material as THREE.PointsMaterial).color.set(style.water.line);
    pondMat.color.set(style.water.shallow);
    water.setStyle(style);
    resize();
  }

  // --- interaction: tap the water for a ripple, koi flee; pointer gives gentle parallax --------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), parallax = new THREE.Vector2(), target = new THREE.Vector2();
  const waterPlane = new THREE.Plane(V(0, 1, 0), 0), hit = new THREE.Vector3();
  const onDown = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(waterPlane, hit)) return;
    water.ripple(hit.x, hit.z, 1);
    for (const f of school) {
      const p = koiPos(f);
      const away = new THREE.Vector2(p.x - hit.x, p.z - hit.z);
      const d = away.length();
      if (d < 3) f.flee.add(away.normalize().multiplyScalar((3 - d) * 0.9));
    }
  };
  const onMove = (e: PointerEvent) => {
    target.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  };
  canvas.addEventListener('pointerdown', onDown);
  addEventListener('pointermove', onMove);

  function koiPos(f: (typeof school)[number]) {
    const a = f.phase + time.value * f.speed;
    const w = 1 + 0.22 * Math.sin(a * 2.3 + f.phase), v = 1 + 0.18 * Math.cos(a * 1.7 + f.phase); // wandering loops, not circles
    return { x: f.cx + Math.cos(a) * f.r * w + f.flee.x, z: f.cz + Math.sin(a) * f.r * 0.6 * v + f.flee.y, a };
  }

  // --- casting cycle: rod swings back, the float flies out, lands, then nibbles -----------------
  const CAST = 10;
  const landing = V(1.4, 0, -1.2), tipWorld = new THREE.Vector3();
  let landed = false;
  let floatMode: 'cycle' | 'wait' | 'caught' = 'cycle', castClock = 0, caughtAt = 0;
  function animateCast(t: number) {
    const c = (t % CAST) / CAST;
    let swing = c < 0.08 ? (c / 0.08) * 0.5 : c < 0.16 ? 0.5 - ((c - 0.08) / 0.08) * 0.65 : -0.15 + Math.min(1, (c - 0.16) / 0.1) * 0.15;
    let bend = c < 0.08 ? -0.2 * (c / 0.08) : c < 0.2 ? 0.45 * Math.sin(((c - 0.08) / 0.12) * Math.PI) : 0.06;
    let sag = c < 0.3 ? 0.04 : 0.16;
    if (c >= 0.3 && floatMode === 'caught') { // strike: the arm lifts, the rod arcs and trembles
      const k = Math.min(1, (time.value - caughtAt) / 0.4);
      swing = 0.35 * k; bend = 0.75 * k + Math.sin(time.value * 21) * 0.06 * k; sag = 0.01;
    } else if (c >= 0.3) bend += Math.max(0, Math.sin(time.value * (floatMode === 'wait' ? 4.4 : 2.6))) ** 12 * 0.12;
    arm.rotation.z = swing * 0.6;
    rod.rotation.z = swing * 0.4;
    bendRod(bend);
    torso.rotation.z = -swing * 0.12; // the body leans into the cast
    tip.getWorldPosition(tipWorld);
    if (c < 0.14) {
      float.position.copy(tipWorld).add(V(0, -0.35, 0));
      landed = false;
      if (c < 0.01) landing.set(1.0 + Math.random() * 0.8, 0, -0.6 - Math.random() * 1.2);
    } else if (c < 0.3) {
      const k = (c - 0.14) / 0.16;
      float.position.lerpVectors(tipWorld, landing, k);
      float.position.y = THREE.MathUtils.lerp(tipWorld.y, 0, k) + Math.sin(k * Math.PI) * 1.2;
    } else {
      if (!landed) { landed = true; water.ripple(landing.x, landing.z, 1); }
      const now = time.value;
      if (floatMode === 'caught') { // strike: the float is pulled under
        const k = Math.min(1, (now - caughtAt) / 0.4);
        float.position.set(landing.x, -0.32 * k, landing.z);
      } else {
        const nib = Math.max(0, Math.sin(now * (floatMode === 'wait' ? 4.4 : 2.6))) ** 12; // nibbles, quicker while the AI searches
        float.position.set(landing.x, Math.sin(now * 2) * 0.02 - nib * 0.07, landing.z);
        if (nib > 0.95) water.ripple(landing.x, landing.z, 0.45);
      }
    }
    const pos = lineGeo.attributes.position as THREE.BufferAttribute;
    const fy = float.position.y + 0.25;
    for (let i = 0; i < LINE_PTS; i++) { // a slack line hangs in a curve; a taut one is straight
      const u = i / (LINE_PTS - 1);
      pos.setXYZ(i, THREE.MathUtils.lerp(tipWorld.x, float.position.x, u),
        THREE.MathUtils.lerp(tipWorld.y, fy, u) - sag * 4 * u * (1 - u) * Math.min(1, Math.max(0, tipWorld.y - fy + 0.3)),
        THREE.MathUtils.lerp(tipWorld.z, float.position.z, u));
    }
    pos.needsUpdate = true;
    head.rotation.y = Math.sin(time.value * 0.35) * 0.12; // he glances around, breathes, watches the float
    head.rotation.z = -0.08 - Math.max(0, swing) * 0.15;
    torso.scale.y = 1 + Math.sin(time.value * 1.6) * 0.012;
  }

  // --- loop -----------------------------------------------------------------------------------
  let reduced = false, raf = 0, last = performance.now(), fps = 60, frames = 0, fpsT = last;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 1 ? 58 : 40; // portrait phones need a taller view
    camera.updateProjectionMatrix();
  }
  // While the stage height animates between screens, resize at most every 100 ms: reallocating the
  // drawing buffer on every frame is what made transitions stutter on phones.
  let lastResize = 0, resizeT = 0;
  const ro = new ResizeObserver(() => {
    clearTimeout(resizeT);
    const wait = 100 - (performance.now() - lastResize);
    if (wait <= 0) { lastResize = performance.now(); resize(); } else resizeT = window.setTimeout(() => { lastResize = performance.now(); resize(); }, wait);
  });
  ro.observe(canvas);

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (document.hidden || !active) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!reduced) time.value += dt;
    const t = time.value;

    parallax.lerp(target, 0.04);
    const st = STATIONS[station], k = reduced ? 1 : 1 - Math.exp(-dt * 2.4); // smooth glide between stations
    goalPos.copy(st.pos);
    if (station === 'wide') goalPos.y = style.cameraY;
    goalLook.copy(st.follow ? float.position : st.look);
    camPos.lerp(goalPos, k);
    camLook.lerp(goalLook, k);
    camera.position.set(camPos.x + parallax.x * 0.5, camPos.y - parallax.y * 0.25, camPos.z);
    camera.lookAt(camLook);
    water.setCamera(camera.position);

    boat.position.y = 0.02 + Math.sin(t * 1.1) * 0.03;
    boat.rotation.z = Math.sin(t * 0.9) * 0.025;
    if (!reduced && !(floatMode !== 'cycle' && landed)) castClock += dt; // hold the float in place while asking
    animateCast(castClock);
    updateCatches(dt);
    updateLeaps(dt);
    updateDrops(dt);

    school.forEach((f, i) => {
      f.flee.multiplyScalar(0.985);
      const { x, z } = koiPos(f);
      const dx = x - f.prev.x, dz = z - f.prev.y;
      if (dx * dx + dz * dz > 1e-9) { // turn smoothly toward where it is actually going
        const want = -Math.atan2(dz, dx);
        f.yaw += Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw)) * Math.min(1, dt * 6);
      }
      f.prev.set(x, z);
      dummy.position.set(x, f.y + Math.sin(t * 0.7 + i) * 0.025, z);
      dummy.rotation.set(0, f.yaw, Math.sin(t * 0.9 + i) * 0.05);
      dummy.updateMatrix();
      koi.setMatrixAt(i, dummy.matrix);
    });
    koi.instanceMatrix.needsUpdate = true;

    if (!reduced) {
      for (let i = 0; i < PETALS; i++) {
        petalPos[i * 3 + 1] -= dt * (0.25 + (i % 5) * 0.06);
        petalPos[i * 3] += Math.sin(t + i) * dt * 0.25;
        if (petalPos[i * 3 + 1] < 0) petalPos[i * 3 + 1] = 6;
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

  setStyle('hybrid');
  raf = requestAnimationFrame(frame);

  return {
    setStyle,
    setReducedMotion(on) { reduced = on; },
    setStation(s) { station = s; },
    catchPhoto,
    leap(cat, thumb, onLand) {
      const b = basketByCat.get(cat);
      if (!b || reduced || !active) return onLand?.();
      b.updateWorldMatrix(true, false);
      jump(netMouth.clone().setY(0), b.localToWorld(V(0, 0.66, 0)), 0.38, 0.75, onLand, b, { blob: thumb, cat });
    },
    overflow,
    setFloatMode(mode) {
      if (mode === floatMode) return;
      floatMode = mode;
      const c = castClock % CAST;
      if (mode !== 'cycle' && !landed) castClock += (mode === 'caught' ? 0.3 * CAST : Math.max(c, 0.14 * CAST)) - c;
      if (mode === 'caught') {
        caughtAt = time.value;
        water.ripple(landing.x, landing.z, 1);
        if (!reduced) setTimeout(() => jump(landing.clone().setY(-0.1), netMouth.clone(), 0.36, 0.9), 350);
      }
    },
    setActive(on) { active = on; if (on) { last = fpsT = performance.now(); frames = 0; } },
    setBusy(on) { ratioCap = on ? 1.5 : MAX_RATIO; setRatio(); }, // scanning: the AI shares the phone's CPU
    stats: () => ({ fps: Math.round(fps), triangles: renderer.info.render.triangles, calls: renderer.info.render.calls }),
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); clearTimeout(resizeT);
      canvas.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove);
      renderer.dispose();
    },
  };
}
