// Screenshots at iPhone size. Usage: node scripts/shots.mjs [url] [lake:station:demo:height,...] [app]
//   lab shots: node scripts/shots.mjs http://localhost:5173 lake:wide,lake:net::844,lake:baskets:leap:422
//   app shot:  node scripts/shots.mjs http://localhost:5173 - app
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const list = process.argv[3] && process.argv[3] !== '-' ? process.argv[3].split(',') : ['lake:wide'];
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && console.log('CONSOLE', m.text()));
if (process.argv[4] === 'app') {
  await page.goto(base);
  await page.waitForTimeout(5000);
  await page.screenshot({ path: 'shots/app-welcome.png' });
  console.log('saved shots/app-welcome.png');
} else if (process.argv[4] === 'summary') {
  // Seeds sample records into this throwaway browser profile, then shoots the summary screen.
  await page.goto(base);
  await page.waitForTimeout(1500);
  await page.evaluate(async () => {
    const cats = ['places', 'places', 'places', 'events', 'events', 'lessons', 'activities', 'activities', null];
    const subs = ['Kafeler', 'Müzeler', 'Kafeler', 'Konserler', 'Sergiler', 'Kod', 'Spor', 'Yürüyüş', ''];
    const db = await new Promise((ok) => { const r = indexedDB.open('visual-memory'); r.onsuccess = () => ok(r.result); });
    const tx = db.transaction('photos', 'readwrite');
    cats.forEach((cat, i) => tx.objectStore('photos').add({ name: `p${i}.jpg`, size: i, lastMod: Date.now() - i * 864e5, camera: true,
      png: false, thumb: new Blob([]), status: 1, cat, sub: subs[i], source: i % 3 ? 'camera' : 'screenshot', tags: [], kept: 1 }));
    await new Promise((ok) => { tx.oncomplete = ok; });
  });
  await page.reload();
  await page.waitForTimeout(4500);
  await page.screenshot({ path: 'shots/app-summary.png', fullPage: true });
  console.log('saved shots/app-summary.png');
  if (process.argv[5] === 'collection') { // then open the collection
    await page.getByText('Koleksiyonumu aç').click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: 'shots/app-collection.png' });
    console.log('saved shots/app-collection.png');
  }
} else {
  for (const item of list) {
    const [style, station = 'wide', demo = '', h = '844'] = item.split(':'); // h: stage height in the app, e.g. 422
    await page.setViewportSize({ width: 390, height: +h });
    await page.goto(`${base}/lab.html?station=${station}&demo=${demo}`);
    await page.waitForTimeout(+(process.env.WAIT ?? (demo ? 3300 : 4500))); // WAIT=ms on a slow machine
    if (h !== '844') await page.evaluate(() => { const p = document.getElementById('styles').parentElement; p.style.visibility = 'hidden'; }); // short shots: hide the panel
    const file = `shots/lab-${style}-${station}${demo ? '-' + demo : ''}-${h}.png`;
    await page.screenshot({ path: file });
    console.log('saved', file, await page.textContent('#stats'));
  }
}
await browser.close();
