// Safari engine: kills the app mid-scan, reopens it, marks a photo as having closed the app twice, and checks the scan resumes and skips it.
// Needs the WebKit build once: npx playwright-core install webkit
import { webkit } from 'playwright-core';
const b = await webkit.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const maker = await ctx.newPage();
const photos = [];
for (let i = 0; i < 6; i++) {
  await maker.setContent(`<body style="margin:0;padding:40px;font:28px sans-serif;background:hsl(${i * 50} 40% 90%)"><h1>KONSER ${i}</h1>Canlı müzik 21:00</body>`);
  photos.push({ name: `c-${i}.jpg`, mimeType: 'image/jpeg', buffer: await maker.screenshot({ type: 'jpeg', quality: 85 }) });
}
await maker.close();
const rows = (p) => p.evaluate(async () => { const db = await new Promise((ok) => { const q = indexedDB.open('visual-memory'); q.onsuccess = () => ok(q.result); }); return new Promise((ok) => { const q = db.transaction('photos').objectStore('photos').getAll(); q.onsuccess = () => ok(q.result.map((r) => [r.id, r.status, r.cat, r.tries ?? 0, r.desc?.slice(0, 30)])); }); });
const card = async (p) => ((await p.textContent('.scan-card').catch(() => '')) ?? '').replace(/\s+/g, ' ');
let p = await ctx.newPage();
await p.goto('http://localhost:4173/'); await p.waitForTimeout(2500);
await p.setInputFiles('input[type=file]', photos);
for (let t = 0; t < 300 && !/[1-9] \/ 6 tarandı/.test(await card(p)); t++) await p.waitForTimeout(500);
console.log('1) before kill:', await card(p));
await p.close(); // the app is killed mid-scan
p = await ctx.newPage();
await p.goto('http://localhost:4173/'); await p.waitForTimeout(3000);
console.log('2) reopened:', (await p.textContent('.pending').catch(() => 'no pending box'))?.replace(/\s+/g, ' '));
// pretend the next waiting photo already closed the app twice: it must be skipped, not loop forever
await p.evaluate(async () => { const db = await new Promise((ok) => { const q = indexedDB.open('visual-memory'); q.onsuccess = () => ok(q.result); }); await new Promise((ok) => { const s = db.transaction('photos', 'readwrite').objectStore('photos'); const q = s.getAll(); q.onsuccess = () => { const w = q.result.find((r) => r.status === 0); if (w) { w.tries = 2; s.put(w); } ok(); }; }); });
await p.getByText('Taramaya devam et').click();
for (let t = 0; t < 300 && !/Sonuçları gör|Tarama durdu/.test(await card(p)); t++) await p.waitForTimeout(500);
console.log('3) resumed:', await card(p));
console.log('4) rows [id,status,cat,tries,desc]:', JSON.stringify(await rows(p)));
await b.close();
