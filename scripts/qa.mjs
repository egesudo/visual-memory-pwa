// QA run: 18 synthetic photos with known expected categories → scan → sort → summary → review → ask → detail.
// Measures accuracy, timing, frame gaps, image accessibility. Screenshots: project shots/qa-*.png
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
const out = 'shots/'; // run from the project folder, against: npx vite preview --port 4173
const base = 'http://localhost:4173/';
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text().slice(0, 160)));

// ---- synthetic photos: [expected category, expected sub, html body]
const S = (bg, css, html) => `<body style="margin:0;width:600px;height:800px;background:${bg};${css}">${html}</body>`;
const cases = [
  ['lessons', 'Kod', S('#1e1e1e', 'font:22px/1.6 Consolas,monospace;color:#d4d4d4;padding:40px;box-sizing:border-box', '<pre style="margin:0"><span style="color:#569cd6">function</span> <span style="color:#dcdcaa">add</span>(a, b) {\n  <span style="color:#c586c0">return</span> a + b;\n}\n\n<span style="color:#569cd6">const</span> list = [1, 2, 3];\nlist.map((x) => add(x, 2));\n<span style="color:#6a9955">// TODO: test yaz</span></pre>')],
  ['lessons', 'Slaytlar', S('#fff', 'font:28px sans-serif;color:#222;padding:50px;box-sizing:border-box', '<h1 style="color:#1d3a63">Hafta 3: Türev</h1><ul><li>Limit tanımı</li><li>Türev kuralları</li><li>Zincir kuralı</li></ul><p style="position:absolute;bottom:30px;font-size:18px">Matematik 101 - Ders sunumu</p>')],
  ['lessons', 'Ders notları', S('repeating-linear-gradient(#fdfbf2 0 38px,#9cc 38px 40px)', 'font:30px/40px "Segoe Print",cursive;color:#2a3f8f;padding:40px 50px;box-sizing:border-box', 'Ders notları - İntegral<br>∫ x dx = x²/2 + C<br>Kısmi integrasyon<br>Sınav: 12 Mart')],
  ['lessons', 'Kitap sayfaları', S('#f5efe0', 'font:21px/1.7 Georgia,serif;color:#333;padding:60px;box-sizing:border-box;text-align:justify', '<p style="text-align:center">— 47 —</p>Bir zamanlar, uzak bir kasabada, kitaplarla dolu bir evde yaşayan yaşlı bir adam vardı. Her sabah penceresinin önüne oturur, kahvesini içerken sayfaları yavaşça çevirirdi. Kasabanın çocukları onu merak eder, kapısının önünden geçerken içeriye bakarlardı.')],
  ['events', 'Konserler', S('radial-gradient(#4a1070,#0a0014)', 'font:800 64px sans-serif;color:#ff4fd8;text-align:center;padding-top:160px;box-sizing:border-box', 'KONSER<div style="font-size:34px;color:#fff;margin-top:30px">Canlı müzik<br>Cumartesi 21:00<br>Açıkhava Sahnesi</div>')],
  ['events', 'Tiyatro', S('#7a1f1f', 'font:700 40px Georgia,serif;color:#f4d27a;text-align:center;padding-top:220px;box-sizing:border-box', 'TİYATRO BİLETİ<div style="font-size:30px;margin-top:24px;color:#fff">Hamlet<br>Salon A, Sıra 5, Koltuk 12</div>')],
  ['events', 'Sergiler', S('#eeeae2', 'display:grid;grid-template-columns:1fr 1fr;gap:40px;padding:80px 60px;box-sizing:border-box', '<div style="background:#c0392b;border:12px solid #6b4a2b;height:220px"></div><div style="background:#1d3a63;border:12px solid #6b4a2b;height:220px"></div><div style="background:#c4973b;border:12px solid #6b4a2b;height:220px"></div><div style="font:28px serif;color:#333;align-self:center">Resim sergisi<br>Modern sanat</div>')],
  ['places', 'Kafeler', S('#3b2a20', 'font:30px/1.8 Georgia,serif;color:#f1e3c8;padding:60px;box-sizing:border-box', '<h1 style="text-align:center">KAHVE MENÜSÜ</h1>Espresso ........ 60 ₺<br>Latte ............ 90 ₺<br>Cappuccino ...... 85 ₺<br>Filtre kahve .... 70 ₺<br>Cheesecake ...... 120 ₺')],
  ['places', 'Restoranlar', S('#fff8ee', 'font:28px/1.8 sans-serif;color:#333;padding:60px;box-sizing:border-box', '<h1 style="color:#c0392b">Restoran Menü</h1>Izgara köfte ... 280 ₺<br>Mantı ............ 220 ₺<br>Çoban salata .... 90 ₺<br>Künefe .......... 150 ₺<br><br>Rezervasyon: masa 4 kişi')],
  ['places', 'Müzeler', S('#e8e2d0', 'font:700 36px Georgia,serif;color:#333;text-align:center;padding-top:200px;box-sizing:border-box', 'MÜZE GİRİŞ BİLETİ<div style="font-size:28px;font-weight:400;margin-top:24px">Arkeoloji Müzesi<br>Tek giriş - Yetişkin</div>')],
  ['places', 'Doğa ve manzara', null], // 3D lake screenshot
  ['activities', 'Yürüyüş', S('#cfe3c0', 'font:700 30px sans-serif;color:#234;padding:40px;box-sizing:border-box', '<svg width="520" height="520" style="display:block"><path d="M40 480 C 150 380, 120 250, 260 220 S 400 80, 480 40" stroke="#c0392b" stroke-width="8" fill="none" stroke-dasharray="18 10"/><circle cx="40" cy="480" r="14" fill="#1d3a63"/><circle cx="480" cy="40" r="14" fill="#1d3a63"/></svg>Yürüyüş rotası: 12 km, 4 saat')],
  ['activities', 'Spor', S('#111', 'font:700 34px/1.7 sans-serif;color:#fff;padding:60px;box-sizing:border-box', '<h1 style="color:#ffb400">ANTRENMAN PROGRAMI</h1>Squat 4 x 10<br>Bench press 4 x 8<br>Deadlift 3 x 6<br>Koşu bandı 20 dk')],
  ['places', 'Kafeler', S('#fff', 'font:20px sans-serif;color:#222', '<div style="padding:16px;font-weight:700;font-size:26px">Instagram</div><div style="padding:0 16px 10px">kahvedukkani · Takip et</div><div style="height:560px;background:radial-gradient(circle at 50% 45%,#f3e6d0 0 18%,#8b5a3c 19% 24%,#d9b38c 25%)"></div><div style="padding:16px">♥ 1.204 beğenme<br><b>kahvedukkani</b> Yeni latte art 🍂</div>')],
  ['career', 'İş fırsatları', S('#f3f2ef', 'font:24px/1.6 sans-serif;color:#222;padding:40px;box-sizing:border-box', '<div style="background:#fff;border-radius:10px;padding:30px"><b style="color:#0a66c2;font-size:28px">LinkedIn</b><h2>Senior Frontend Developer</h2>Remote · Full-time<br>We are hiring! Uzaktan çalışma fırsatı.<br>Maaş: 3.500 $ / ay<div style="margin-top:24px;background:#0a66c2;color:#fff;border-radius:30px;padding:12px 24px;display:inline-block">Hemen başvur</div></div>')],
  ['career', 'Yapay zekâ gündemi', S('#0d0d0d', 'font:26px/1.6 sans-serif;color:#eee;padding:50px;box-sizing:border-box', '<div style="color:#10a37f;font-weight:700">AI NEWS</div><h1 style="font-size:42px">Yeni yapay zeka modeli duyuruldu</h1>LLM artık daha hızlı ve yazılım geliştirmede daha iyi. Machine learning ekipleri için yeni API.')],
  ['shopping', 'Online sepet', S('#fff', 'font:24px/1.6 sans-serif;color:#222;padding:40px;box-sizing:border-box', '<div style="height:360px;background:linear-gradient(#eee,#ddd);border-radius:12px;display:grid;place-items:center;font-size:120px">👟</div><h2>Koşu ayakkabısı</h2><b style="font-size:32px;color:#e65100">1.299 ₺</b> <s>1.899 ₺</s> %30 indirim<br>Beden: 42<div style="margin-top:16px;background:#e65100;color:#fff;border-radius:8px;padding:14px;text-align:center">Sepete ekle</div>')],
  [null, '', S('linear-gradient(135deg,#ff9a9e,#a18cd1)', '', '')], // abstract: should be uncategorized
];

const maker = await browser.newPage({ viewport: { width: 600, height: 800 } });
const photos = [];
for (const [i, [, , html]] of cases.entries()) {
  await maker.setViewportSize(i === 13 ? { width: 450, height: 975 } : { width: 600, height: 800 }); // #13: a tall phone screenshot
  if (html) await maker.setContent(html); else { await maker.goto(base + 'lab.html?style=hybrid&station=wide'); await maker.waitForTimeout(3500); await maker.evaluate(() => document.getElementById('styles').parentElement.remove()); }
  photos.push({ name: `qa-${String(i).padStart(2, '0')}.jpg`, mimeType: 'image/jpeg', buffer: await maker.screenshot({ type: 'jpeg', quality: 85 }) });
}
await maker.close();

const r = { errors };
await page.goto(base);
await page.waitForTimeout(3000);
await page.setInputFiles('input[type=file]', photos);
await page.evaluate(() => { // frame gaps during the whole scan
  const w = window; w.__gaps = []; let last = performance.now();
  const tick = (t) => { w.__gaps.push(t - last); last = t; if (!w.__stop) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
const t0 = Date.now();
let analyzeStart = 0;
await page.waitForTimeout(6000);
await page.screenshot({ path: out + 'qa-1-scan.png' });
while (!(await page.getByText('Sonuçları gör').count())) {
  if (!analyzeStart && new RegExp(`\\d+ / ${cases.length} tarandı`).test(await page.textContent('.scan-card'))) analyzeStart = Date.now();
  await page.waitForTimeout(250);
  if (Date.now() - t0 > 400000) throw new Error('scan timeout');
}
r.scanTotalS = (Date.now() - t0) / 1000;
r.analyzeS = analyzeStart ? (Date.now() - analyzeStart) / 1000 : null;
r.frames = await page.evaluate(() => {
  window.__stop = true;
  const g = window.__gaps.slice(5).sort((a, b) => a - b);
  return { n: g.length, p50: Math.round(g[g.length >> 1]), p95: Math.round(g[Math.floor(g.length * 0.95)]), max: Math.round(g.at(-1)), over100: g.filter((x) => x > 100).length };
});
r.scanCard = (await page.textContent('.scan-card')).replace(/\s+/g, ' ').trim();

// stored results straight from IndexedDB
r.rows = await page.evaluate(async () => {
  const db = await new Promise((ok) => { const q = indexedDB.open('visual-memory'); q.onsuccess = () => ok(q.result); });
  const all = await new Promise((ok) => { const q = db.transaction('photos').objectStore('photos').getAll(); q.onsuccess = () => ok(q.result); });
  return all.map((p) => ({ name: p.name, cat: p.cat ?? null, sub: p.sub ?? '', score: p.score, source: p.source, title: p.title, tags: p.tags, thumbType: p.thumb?.constructor?.name, thumbBytes: p.thumb?.byteLength ?? p.thumb?.size, work: !!p.work, ocr: (p.ocr || '').length }));
});

await page.getByText('Sonuçları gör').click();
await page.waitForTimeout(2500);
await page.screenshot({ path: out + 'qa-2-sort.png' });
const ts = Date.now();
await page.getByText('Anıların sepetlerinde').waitFor({ timeout: 30000 }).catch(() => {});
r.sortS = (Date.now() - ts) / 1000 + 2.5;
await page.waitForTimeout(2500);
r.sorted = await page.$$eval('.sort-thumbs li', (l) => ({ thumbs: l.length, imgs: l.filter((li) => li.querySelector('img')?.naturalWidth > 0).length }));
await page.screenshot({ path: out + 'qa-2b-sorted.png' });
await page.getByText('Özete geç').click().catch(() => {});
await page.waitForTimeout(1500);
r.afterSort = await page.evaluate(() => document.querySelector('.summary') ? 'summary' : 'still sort');
await page.screenshot({ path: out + 'qa-3-summary.png' });
r.summaryText = (await page.textContent('.catch')).replace(/\s+/g, ' ').trim();

const imgCheck = () => page.$$eval('img', (l) => ({ total: l.length, ok: l.filter((i) => i.complete && i.naturalWidth > 0).length }));
await page.getByText('Anıları gözden geçir').click();
await page.waitForTimeout(1500);
r.reviewImgs = await imgCheck();
r.reviewIcons = await page.$$eval('.thumb-icon', (l) => l.length);
await page.screenshot({ path: out + 'qa-4-review.png', fullPage: true });
await page.click('.savebar button'); // save → opens the collection
await page.waitForTimeout(1500);
r.collection = { screen: !!(await page.$('.collection')), tiles: await page.$eval('.grid li', (l) => l.length), imgs: await imgCheck() };
await page.screenshot({ path: out + 'qa-4b-collection.png' });
await page.getByText('Özete dön').click().catch(() => {});
await page.waitForTimeout(1200);

r.searches = [];
for (const q of ['konser', 'kahve', 'kod', 'yürüyüş', 'müze', 'iş ilanı', 'alışveriş', 'geçen ay', 'bugün']) {
  await page.fill('.askbar input', q);
  await page.click('.askbar button');
  await page.waitForFunction(() => document.querySelector('.results, .empty'), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(800);
  const res = await page.$$eval('.result h3', (l) => l.map((h) => h.textContent));
  r.searches.push({ q, n: res.length, top: res.slice(0, 3), imgs: await imgCheck() });
  if (q === 'konser') await page.screenshot({ path: out + 'qa-5-ask.png' });
  if (q === 'kahve' && res.length) {
    await page.click('.result-btn');
    await page.waitForTimeout(1200);
    r.detailImgs = await imgCheck();
    r.detailBigWidth = await page.$eval('.photo img', (i) => i.naturalWidth).catch(() => 0);
    await page.screenshot({ path: out + 'qa-6-detail.png' });
    await page.click('.back');
    await page.waitForTimeout(800);
  }
  await page.click('.back').catch(() => {});
  await page.waitForTimeout(800);
}
writeFileSync('shots/qa.json', JSON.stringify(r, null, 1));
const exp = cases.map(([c, s]) => ({ c, s }));
let catOk = 0, subOk = 0;
r.rows.forEach((row) => { const i = +row.name.slice(3, 5); if (row.cat === exp[i].c) catOk++; if (row.cat === exp[i].c && row.sub === exp[i].s) subOk++;
  console.log(row.name, 'expected', exp[i].c, '/', exp[i].s, '→ got', row.cat, '/', row.sub, '|', row.source, '|', row.title, '|', row.score, '|', row.thumbType, row.work ? 'work-kept' : 'NO-WORK'); });
console.log(`category ${catOk}/${cases.length}, sub ${subOk}/${cases.length}`);
const { rows, ...rest } = r;
console.log(JSON.stringify(rest, null, 1));
await browser.close();
