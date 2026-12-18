// Welcome illustration check: at 390/375/360 px widths, measures whether the scroll overlaps the headline and
// whether it is centered on it, then saves shots/app-welcome*.png and a 3x close-up shots/art.png. Needs the dev server.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'msedge' });
for (const w of [390, 375, 360]) {
  const p = await b.newPage({ viewport: { width: w, height: 844 }, deviceScaleFactor: w === 390 ? 1 : 1 });
  await p.goto('http://localhost:5173'); await p.waitForTimeout(3000);
  const m = await p.evaluate(() => {
    const art = document.querySelector('.welcome-art').getBoundingClientRect();
    const r = document.createRange(); const h = document.querySelector('.welcome-head h1');
    const rects = [...(() => { r.selectNodeContents(h); return r.getClientRects(); })()];
    const head = document.querySelector('.welcome-head').getBoundingClientRect();
    return { artL: Math.round(art.left), artR: Math.round(art.right), artMid: Math.round((art.top + art.bottom) / 2), headMid: Math.round((head.top + head.bottom) / 2),
      textR: Math.round(Math.max(...rects.map((x) => x.right))), overlap: rects.some((x) => x.right > art.left && x.bottom > art.top && x.top < art.bottom), vw: innerWidth };
  });
  console.log(w, JSON.stringify(m));
  if (w === 390) await p.screenshot({ path: 'shots/app-welcome.png' });
  if (w === 360) await p.screenshot({ path: 'shots/app-welcome-360.png' });
}
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
await p.goto('http://localhost:5173'); await p.waitForTimeout(3000);
await p.locator('.welcome-head').screenshot({ path: 'shots/art.png' });
await b.close();
