// Safari engine: scans 6 photos through the built app (npx vite preview --port 4173), prints progress, errors and stored categories.
// Needs the WebKit build once: npx playwright-core install webkit
import { webkit } from 'playwright-core';
const b = await webkit.launch();
const maker = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
const photos = [];
const bodies = ['<h1>KONSER</h1>Canlı müzik 21:00', '<pre>function add(a,b){\n return a+b;\n}</pre>', '<h1>KAHVE MENÜSÜ</h1>Latte 90 ₺', '<h1>Senior Developer</h1>Remote · We are hiring', '<div style="font-size:200px">👟</div>Sepete ekle 1.299 ₺', '<h1>Hafta 3: Türev</h1><ul><li>Limit</li></ul>'];
for (const [i, h] of bodies.entries()) {
  await maker.setContent(`<body style="margin:0;padding:40px;font:24px sans-serif">${h}</body>`);
  photos.push({ name: `wk-${i}.jpg`, mimeType: 'image/jpeg', buffer: await maker.screenshot({ type: 'jpeg', quality: 85 }) });
}
await maker.close();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const log = [];
p.on('pageerror', (e) => log.push('PAGEERROR ' + e.message));
p.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && log.push(m.type() + ': ' + m.text().slice(0, 300)));
p.on('crash', () => log.push('CRASH'));
p.on('worker', (w) => w.on('console', (m) => log.push('worker ' + m.type() + ': ' + m.text().slice(0, 300))));
await p.goto(process.argv[2] ?? 'http://localhost:4173/');
await p.waitForTimeout(3000);
await p.setInputFiles('input[type=file]', photos);
const t0 = Date.now(); let last = '';
while (Date.now() - t0 < 420000) {
  const card = await p.textContent('.scan-card').catch(() => null);
  const s = card ? card.replace(/\s+/g, ' ').trim() : 'NO SCAN CARD: ' + (await p.textContent('main').catch(() => '?')).replace(/\s+/g, ' ').slice(0, 120);
  if (s !== last) { console.log(Math.round((Date.now() - t0) / 1000) + 's', s); last = s; }
  if (/Sonuçları gör|Tarama durdu|NO SCAN CARD/.test(s)) break;
  await p.waitForTimeout(1000);
}
console.log(log.slice(0, 30).join('\n'));
console.log(JSON.stringify(await p.evaluate(async () => { const db = await new Promise((ok) => { const q = indexedDB.open('visual-memory'); q.onsuccess = () => ok(q.result); }); const all = await new Promise((ok) => { const q = db.transaction('photos').objectStore('photos').getAll(); q.onsuccess = () => ok(q.result); }); return all.map((p) => [p.name, p.cat, p.sub, p.tries, p.perf?.total]); })));
await b.close();
