// Builds the lake scene's layers from the painting (src/assets/lake/source.jpg):
// - base.jpg: the painting without its printed frame, corner ornaments, swimming koi and hanging lantern
//   (their places filled with the water pattern / sky around them), drawn as the scene's background
// - sprites.png + layout.ts: the koi and the lantern cut out, so they can swim and swing on top
// Run after replacing source.jpg: node scripts/make-lake.mjs   (uses the installed Edge, no server needed)
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../src/assets/lake/', import.meta.url);
const src = readFileSync(new URL('source.jpg', dir)).toString('base64');
// Everything below is in source-image pixels.
const job = {
  crop: { x: 44, y: 8, w: 1374, h: 1592 }, // inside the printed navy/gold frame
  corners: [{ x: 44, y: 8, w: 200, h: 210 }, { x: 1216, y: 8, w: 202, h: 210 }, { x: 600, y: 17, w: 280, h: 60 }], // + the top-centre flourish
  topLine: { y0: 8, y1: 20 }, // the frame's top rule runs inside the crop: replaced by the sky just under it
  // The fourth koi, resting under the island's glassy water, stays painted: no clean water to fill it with.
  koi: [ // bbox and which way the head points in the sprite
    { id: 'a', x: 670, y: 1064, w: 156, h: 54, head: [1, 0] },
    { id: 'b', x: 814, y: 1040, w: 152, h: 50, head: [1, 0] },
    { id: 'c', x: 838, y: 1120, w: 152, h: 84, head: [-0.9, -0.43] },
  ],
  lantern: { x: 904, y: 588, w: 50, h: 66 }, halo: { x: 928, y: 620, r: 64, bottom: 659 }, horizon: 666, string: { x: 924, y: 568, w: 11, h: 24 },
  // The rod above the fisherman's hands and its fishing line, traced from the painting: taken out so the app can
  // draw them moving (casting). The reel and the butt below the hands stay painted.
  rod: [[747, 822], [765, 760], [800, 701], [849, 629], [890, 587], [933, 556], [938, 553]],
  line: [[752, 826], [771, 763], [802, 702], [850, 629], [890, 598], [927, 562]],
};

const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage();
const out = await p.evaluate(async ({ src, job }) => {
  const img = new Image(); img.src = 'data:image/jpeg;base64,' + src; await img.decode();
  const W = img.width, H = img.height;
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const orig = g.getImageData(0, 0, W, H), d = new Uint8ClampedArray(orig.data); // d: the cleaned copy
  const at = (x, y) => (y * W + x) * 4;

  // 1. Ornaments: navy and gold strokes become the sky colour of their row; then the frame rule along the top.
  for (const r of job.corners) {
    const key = new Uint8Array(r.w * r.h);
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
      const i = at(r.x + x, r.y + y), R = d[i], G = d[i + 1], B = d[i + 2];
      const navy = R < 54 && B - R > 40, gold = R - B > 70 && G > 100; // sky here is about (64, 93, 126), the navy (30, 58, 98)
      if (navy || gold) key[y * r.w + x] = 1;
    }
    const grown = key.slice(); // also the soft edge pixels around each stroke
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (key[y * r.w + x])
      for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const X = x + u, Y = y + v; if (X >= 0 && Y >= 0 && X < r.w && Y < r.h) grown[Y * r.w + X] = 1; }
    for (let y = 0; y < r.h; y++) {
      const row = [];
      for (let x = 0; x < r.w; x++) { const i = at(r.x + x, r.y + y); if (!grown[y * r.w + x] && d[i + 2] >= d[i + 1]) row.push([d[i], d[i + 1], d[i + 2]]); }
      if (!row.length) continue;
      const med = [0, 1, 2].map((c) => row.map((q) => q[c]).sort((a, z) => a - z)[row.length >> 1]);
      for (let x = 0; x < r.w; x++) if (grown[y * r.w + x]) { const i = at(r.x + x, r.y + y); d[i] = med[0]; d[i + 1] = med[1]; d[i + 2] = med[2]; }
    }
  }

  for (let y = job.topLine.y0; y < job.topLine.y1; y++) for (let x = 0; x < W; x++) { const i = at(x, y), j = at(x, job.topLine.y1 + 3 + (y % 3)); for (let c = 0; c < 3; c++) d[i + c] = d[j + c]; }

  // 2. Koi: fill each with the same water a pattern-period away (best match around its edge), keep the cut-out.
  const inEllipse = (k, x, y, grow = 0) => (((x - k.x - k.w / 2) / (k.w / 2 + grow)) ** 2 + ((y - k.y - k.h / 2) / (k.h / 2 + grow)) ** 2) <= 1;
  const busy = (k, dx) => job.koi.some((o) => k.x + dx < o.x + o.w + 10 && k.x + dx + k.w > o.x - 10 && k.y < o.y + o.h && k.y + k.h > o.y);
  const pieces = [];
  for (const k of job.koi) {
    let best = { e: Infinity, dx: 0, dy: 0 };
    for (let dy = -2; dy <= 2; dy++) for (let dx = -320; dx <= 320; dx++) {
      if (Math.abs(dx) < k.w * 0.6 || busy(k, dx) || k.x + dx < 0 || k.x + dx + k.w >= W) continue;
      let e = 0;
      for (let y = k.y - 14; y < k.y + k.h + 14; y += 2) for (let x = k.x - 14; x < k.x + k.w + 14; x += 2) {
        if (inEllipse(k, x, y, 2) || !inEllipse(k, x, y, 16)) continue;
        const i = at(x, y), j = at(x + dx, y + dy);
        e += (orig.data[i] - orig.data[j]) ** 2 + (orig.data[i + 1] - orig.data[j + 1]) ** 2 + (orig.data[i + 2] - orig.data[j + 2]) ** 2;
      }
      if (e < best.e) best = { e, dx, dy };
    }
    for (let y = k.y - 12; y < k.y + k.h + 12; y++) for (let x = k.x - 12; x < k.x + k.w + 12; x++) {
      const r = Math.hypot((x - k.x - k.w / 2) / (k.w / 2 + 10), (y - k.y - k.h / 2) / (k.h / 2 + 10));
      const a = Math.min(1, Math.max(0, (1 - r) / 0.18)); // soft edge
      if (a <= 0) continue;
      const i = at(x, y), j = at(x + best.dx, y + best.dy);
      for (let c = 0; c < 3; c++) d[i + c] = d[i + c] * (1 - a) + orig.data[j + c] * a;
    }
    pieces.push({ ...k, match: best });
  }

  // 3. Rod, line, the lantern's cord and the lantern with its halo: filled point by point along the stripe running through it (mountain
  // ridge, horizon, water streaks): of several slopes, the one whose two clean ends on either side match best.
  {
    const m = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d');
    m.lineCap = m.lineJoin = 'round'; m.strokeStyle = '#fff';
    m.lineWidth = 28; m.beginPath(); job.rod.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y))); m.stroke();
    m.lineWidth = 21; m.beginPath(); job.line.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y))); m.stroke();
    m.fillStyle = '#fff'; m.fillRect(898, 545, 46, 28); // the tip's ring and the cord's knot
    m.fillRect(job.string.x - 2, job.string.y, job.string.w + 4, job.string.h + 4);
    // the lantern with its whole halo (the app draws its own glow, which moves with it), down to the horizon
    m.save(); m.beginPath(); m.rect(0, 0, W, job.halo.bottom); m.clip();
    m.beginPath(); m.arc(job.halo.x, job.halo.y, job.halo.r, 0, Math.PI * 2); m.fill(); m.restore();
    const mk = m.getImageData(0, 0, W, H).data, hole = (x, y) => mk[at(Math.round(x), Math.round(y)) + 3] > 0; // slopes give fractional y
    const src = new Uint8ClampedArray(d);
    const px = (x, y) => { const i = at(Math.round(x), Math.round(y)); return [src[i], src[i + 1], src[i + 2]]; };
    for (let y = 536; y < 850; y++) for (let x = 690; x < 990; x++) {
      if (!hole(x, y)) continue;
      let best = null;
      for (let sl = -0.42; sl <= 0.421; sl += 0.06) {
        let l = 1, r = 1;
        while (l < 170 && hole(x - l, y - sl * l)) l++;
        while (r < 170 && hole(x + r, y + sl * r)) r++;
        // both ends on this pixel's side of the horizon: the sky never borrows the water's glints, or the reverse
        if ((y - sl * (l + 6) >= job.horizon) !== (y >= job.horizon) || (y + sl * (r + 6) >= job.horizon) !== (y >= job.horizon)) continue;
        // ends taken a few pixels clear of the band: the rod's dark outline can reach just past it
        const L = px(x - l - 3, y - sl * (l + 3)), R = px(x + r + 3, y + sl * (r + 3));
        const L2 = px(x - l - 6, y - sl * (l + 6)), R2 = px(x + r + 6, y + sl * (r + 6));
        const e = [0, 1, 2].reduce((t, c) => t + Math.abs(L[c] - R[c]) + 0.5 * Math.abs(L2[c] - R2[c]), 0) + Math.abs(sl) * 8;
        if (!best || e < best.e) best = { e, L, R, t: l / (l + r) };
      }
      if (!best) continue;
      const i = at(x, y);
      for (let c = 0; c < 3; c++) d[i + c] = best.L[c] * (1 - best.t) + best.R[c] * best.t;
    }
  }

  pieces.push({ id: 'lantern', ...job.lantern });

  // 4. Cut-outs: alpha from how much the original differs from the filled background (no hand-drawn masks).
  const atlas = Object.assign(document.createElement('canvas'), { width: 512, height: 256 });
  const ag = atlas.getContext('2d');
  let ax = 2, ay = 2, rowH = 0;
  const layout = {};
  for (const k of pieces) {
    const pad = 4, w = k.w + pad * 2, h = k.h + pad * 2;
    if (ax + w > 510) { ax = 2; ay += rowH + 2; rowH = 0; }
    const im = ag.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = k.x - pad + x, Y = k.y - pad + y, i = at(X, Y), o = (y * w + x) * 4;
      if (k.id !== 'lantern' && !inEllipse(k, X, Y, 4)) continue;
      const diff = Math.max(...[0, 1, 2].map((c) => Math.abs(orig.data[i + c] - d[i + c])));
      // the lantern keeps its body only: its soft halo would show the cut-out's edges once it swings
      const edge = Math.min(1, Math.min(x, w - 1 - x, y, h - 1 - y) / 7); // fades out before the cut-out's border
      const a = edge * (k.id === 'lantern' ? Math.min(1, Math.max(0, (diff - 45) / 40)) : Math.min(1, Math.max(0, (diff - 10) / 34)));
      if (a <= 0) continue;
      for (let c = 0; c < 3; c++) im.data[o + c] = Math.min(255, Math.max(0, d[i + c] + (orig.data[i + c] - d[i + c]) / a));
      im.data[o + 3] = Math.round(a * 255);
    }
    ag.putImageData(im, ax, ay);
    // u, v, w, h in the atlas; x, y = sprite centre in the cropped painting
    layout[k.id] = { u: ax, v: ay, w, h, x: k.x - job.crop.x + k.w / 2, y: k.y - job.crop.y + k.h / 2, head: k.head };
    ax += w + 2; rowH = Math.max(rowH, h);
  }

  g.putImageData(new ImageData(d, W, H), 0, 0);
  const base = Object.assign(document.createElement('canvas'), { width: job.crop.w, height: job.crop.h });
  base.getContext('2d').drawImage(cv, job.crop.x, job.crop.y, job.crop.w, job.crop.h, 0, 0, job.crop.w, job.crop.h);
  return {
    base: base.toDataURL('image/jpeg', 0.9).split(',')[1], sprites: atlas.toDataURL('image/png').split(',')[1],
    layout: { size: [job.crop.w, job.crop.h], atlas: [512, 256], sprites: layout,
      rod: job.rod.map(([x, y]) => [x - job.crop.x, y - job.crop.y]), line: job.line.map(([x, y]) => [x - job.crop.x, y - job.crop.y]) }, matches: pieces.map((k) => k.id + ' ' + JSON.stringify(k.match ?? '')),
  };
}, { src, job });
await b.close();
writeFileSync(new URL('base.jpg', dir), Buffer.from(out.base, 'base64'));
writeFileSync(new URL('sprites.png', dir), Buffer.from(out.sprites, 'base64'));
writeFileSync(new URL('layout.ts', dir), `// Written by scripts/make-lake.mjs: sprite places in sprites.png (u, v, w, h) and in base.jpg (x, y = centre).\nexport const LAYOUT = ${JSON.stringify(out.layout)} as const;\n`);
console.log(out.matches.join('\n'));
