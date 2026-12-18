// QA run: synthetic photos with known expected categories → scan → sort → summary → review → ask → detail.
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
// A phone screen: status bar, an app's top bar, then the page.
const P = (bar, html, bg = '#fff', fg = '#111') => `<body style="margin:0;width:390px;height:844px;overflow:hidden;font:15px/1.45 'Segoe UI',sans-serif;background:${bg};color:${fg}">
  <div style="display:flex;justify-content:space-between;padding:12px 24px 6px;font-weight:600">9:41<span>▮▮▮ 􀙇 82%</span></div>${bar}${html}</body>`;
const IG = (acct, emoji, bg, cap) => P('<div style="padding:6px 14px;font:700 24px Georgia,serif">Instagram</div>',
  `<div style="display:flex;gap:10px;align-items:center;padding:8px 14px"><span style="width:32px;height:32px;border-radius:50%;background:#c13584"></span><b>${acct}</b> · Takip et</div>
  <div style="height:390px;background:${bg};display:grid;place-items:center;font-size:170px">${emoji}</div>
  <div style="padding:10px 14px;font-size:22px">♡ 💬 ➤</div><div style="padding:0 14px"><b>1.204 beğenme</b><br><b>${acct}</b> ${cap}<br><span style="color:#888">48 yorumun tümünü gör</span></div>`);
const LI = (title, co, where, desc) => P('<div style="padding:8px 14px;background:#fff;border-bottom:1px solid #ddd;font-weight:700;color:#0a66c2;font-size:22px">in  Ara</div>',
  `<div style="padding:18px"><div style="width:56px;height:56px;background:#e8e0d0;border-radius:6px"></div><h2 style="margin:12px 0 4px">${title}</h2>${co} · ${where}<br><span style="color:#057642">Aktif olarak işe alım yapıyor</span>
  <div style="margin:16px 0;display:flex;gap:8px"><span style="background:#0a66c2;color:#fff;padding:8px 18px;border-radius:20px">Kolay Başvuru</span><span style="border:1px solid #0a66c2;color:#0a66c2;padding:8px 18px;border-radius:20px">Kaydet</span></div>
  <h3>İş ilanı hakkında</h3>${desc}</div>`, '#f3f2ef');
const SHOP = (emoji, name, price, bg) => P('<div style="padding:8px 14px;font-weight:700;font-size:20px">‹  Ürün detayı  ♡</div>',
  `<div style="height:420px;background:${bg};display:grid;place-items:center;font-size:200px">${emoji}</div><div style="padding:16px"><h2 style="margin:0">${name}</h2>
  <b style="font-size:26px;color:#e65100">${price}</b> <s>2.499 ₺</s> %25 indirim<br>Ücretsiz kargo · 2 günde teslimat<div style="margin-top:18px;background:#e65100;color:#fff;border-radius:10px;padding:14px;text-align:center;font-weight:700">Sepete ekle</div></div>`);
const CODE = (file, lines) => P(`<div style="padding:8px 14px;background:#252526;color:#ccc">${file}</div>`,
  `<pre style="margin:0;padding:14px;font:15px/1.6 Consolas,monospace;color:#d4d4d4">${lines}</pre>`, '#1e1e1e', '#ddd');
const SLIDE = (title, items) => P('<div style="padding:8px 14px;background:#333;color:#fff">Ders_sunumu.pdf   3 / 24</div>',
  `<div style="margin:120px 10px;background:#fff;aspect-ratio:16/9;padding:18px;box-shadow:0 0 0 1px #ccc"><h2 style="margin:0 0 8px;color:#1d3a63">${title}</h2><ul style="margin:0;padding-left:18px">${items.map((i) => '<li>' + i + '</li>').join('')}</ul></div>`, '#555');
const CONCERT = (name, date, place, bg) => P('<div style="padding:8px 14px;color:#fff">‹ Etkinlik</div>',
  `<div style="margin:20px;height:560px;background:${bg};border-radius:14px;color:#fff;text-align:center;padding-top:150px;box-sizing:border-box"><div style="font:800 46px sans-serif">${name}</div>
  <div style="font-size:22px;margin-top:10px">CANLI KONSER</div><div style="font-size:20px;margin-top:30px">${date}<br>${place}</div></div><div style="margin:0 20px;background:#fff;color:#111;text-align:center;padding:14px;border-radius:10px;font-weight:700">Bilet al</div>`, '#111', '#fff');
const NEWS = (who, text) => P('<div style="padding:8px 14px;font-weight:800;font-size:22px">𝕏</div>',
  `<div style="padding:14px;display:flex;gap:10px"><span style="flex:none;width:44px;height:44px;border-radius:50%;background:#333"></span><div><b>${who}</b> <span style="color:#666">@${who.toLowerCase().replace(/\s/g, '')} · 2s</span><p style="font-size:19px;margin:6px 0">${text}</p>
  <div style="height:200px;border-radius:14px;background:linear-gradient(135deg,#10172a,#3b2a6b);color:#fff;display:grid;place-items:center;font:700 30px sans-serif">AI</div><div style="color:#666;margin-top:8px">💬 312   🔁 1,2B   ♡ 8,4B</div></div></div>`);
const BOARD = (from, to, flight) => P('<div style="padding:8px 14px;font-weight:700">Cüzdan</div>',
  `<div style="margin:20px;border-radius:16px;background:#1d3a63;color:#fff;padding:22px"><div style="font-size:14px">BOARDING PASS · BİNİŞ KARTI</div><div style="display:flex;justify-content:space-between;font:800 48px sans-serif;margin:18px 0">${from}<span>✈</span>${to}</div>
  Uçuş ${flight} · Kapı B12 · Koltuk 14C<br>Biniş 08:40<div style="margin-top:22px;height:120px;background:#fff"></div></div>`, '#eee');
const T = (c, s, html, pair) => [c, s, html, { tall: true, pair }];
function twins() {
  return [
    T('places', 'Kafeler', IG('kahvedukkani', '☕', 'linear-gradient(#e9d8c4,#b08968)', "Kadıköy'de yeni kahve durağımız açıldı #kahve"), 'ig'),
    T('places', 'Kafeler', IG('moda.coffee', '☕', 'linear-gradient(#efe3d3,#a47551)', 'Sabah latte keyfi, filtre kahve de var #latte'), 'ig'),
    T('career', 'İş fırsatları', LI('Backend Developer', 'Atlas Yazılım', 'Uzaktan', 'Node.js ve PostgreSQL deneyimi olan, tam zamanlı uzaktan çalışacak ekip arkadaşı arıyoruz. Maaş aralığı paylaşılacaktır.'), 'li'),
    T('career', 'İş fırsatları', LI('Product Designer', 'Nova Labs', 'Remote', 'We are hiring a product designer to join our remote team. Figma, user research and design systems experience required.'), 'li'),
    T('shopping', 'Giyim ve ayakkabı', SHOP('👟', 'Koşu ayakkabısı', '1.874 ₺', '#f1f1f1'), 'shop'),
    T('shopping', 'Giyim ve ayakkabı', SHOP('👕', 'Pamuklu tişört', '349 ₺', '#eef2f5'), 'shop'),
    T('lessons', 'Kod', CODE('main.py', 'def fibonacci(n):\n    if n < 2:\n        return n\n    return fibonacci(n - 1) + fibonacci(n - 2)\n\nfor i in range(10):\n    print(fibonacci(i))'), 'code'),
    T('lessons', 'Kod', CODE('app.js', 'const total = items\n  .filter((x) => x.active)\n  .map((x) => x.price)\n  .reduce((a, b) => a + b, 0);\n\nconsole.log(total);'), 'code'),
    T('lessons', 'Slaytlar', SLIDE('Hafta 5: Olasılık', ['Örneklem uzayı', 'Koşullu olasılık', 'Bayes teoremi']), 'slide'),
    T('lessons', 'Slaytlar', SLIDE('Week 7: Graph Algorithms', ['BFS and DFS', 'Shortest paths', 'Minimum spanning tree']), 'slide'),
    T('events', 'Konserler', CONCERT('MOR VE ÖTESİ', '24 Ocak Cuma 21:00', 'Zorlu PSM', 'linear-gradient(#3a0ca3,#f72585)'), 'concert'),
    T('events', 'Konserler', CONCERT('DUMAN', '8 Şubat Cumartesi 20:30', 'Volkswagen Arena', 'linear-gradient(#03045e,#00b4d8)'), 'concert'),
    T('career', 'Yapay zekâ gündemi', NEWS('Tech Daily', 'Yeni yapay zeka modeli duyuruldu: kod yazma ve akıl yürütmede büyük sıçrama. LLM yarışı hızlanıyor.'), 'news'),
    T('career', 'Yapay zekâ gündemi', NEWS('AI Weekly', 'A new open-source AI model just dropped. Benchmarks show big gains for machine learning teams.'), 'news'),
    T('activities', 'Seyahat', BOARD('IST', 'AMS', 'TK1951'), 'board'),
    T('activities', 'Seyahat', BOARD('SAW', 'BER', 'PC1023'), 'board'),
  ];
}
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
  // Twins: real phone-size screenshots (1170×2532), same layout and different text. Each pair must land in the same category.
  ...twins(),
];

const maker = await browser.newPage({ viewport: { width: 600, height: 800 } });
const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
const photos = [];
for (const [i, [, , html, opt]] of cases.entries()) {
  if (opt?.tall) {
    await phone.setContent(html);
    photos.push({ name: `qa-${String(i).padStart(2, '0')}.jpg`, mimeType: 'image/jpeg', buffer: await phone.screenshot({ type: 'jpeg', quality: 85, timeout: 120000 }) });
    continue;
  }
  await maker.setViewportSize(i === 13 ? { width: 450, height: 975 } : { width: 600, height: 800 }); // #13: a tall phone screenshot
  if (html) await maker.setContent(html); else { await maker.goto(base + 'lab.html?style=hybrid&station=wide'); await maker.waitForTimeout(3500); await maker.evaluate(() => document.getElementById('styles').parentElement.remove()); }
  photos.push({ name: `qa-${String(i).padStart(2, '0')}.jpg`, mimeType: 'image/jpeg', buffer: await maker.screenshot({ type: 'jpeg', quality: 85, timeout: 120000 }) });
}
await maker.close(); await phone.close();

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
await page.screenshot({ timeout: 120000, path: out + 'qa-1-scan.png' });
while (!(await page.getByText('Sonuçları gör').count())) {
  if (!analyzeStart && new RegExp(`\\d+ / ${cases.length} tarandı`).test(await page.textContent('.scan-card'))) analyzeStart = Date.now();
  await page.waitForTimeout(250);
  if (Date.now() - t0 > 900000) { console.log('STUCK AT', (await page.textContent('.scan-card')).replace(/\s+/g, ' ')); await page.screenshot({ path: out + 'qa-stuck.png', timeout: 120000 }); throw new Error('scan timeout'); }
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
  return all.map((p) => ({ name: p.name, cat: p.cat ?? null, sub: p.sub ?? '', score: p.score, source: p.source, title: p.title, tags: p.tags, thumbType: p.thumb?.constructor?.name, thumbBytes: p.thumb?.byteLength ?? p.thumb?.size, work: !!p.work, ocr: (p.ocr || '').length, perf: p.perf, margin: p.margin, emb: p.emb ? Array.from(p.emb) : null }));
});

await page.getByText('Sonuçları gör').click();
await page.waitForTimeout(2500);
await page.screenshot({ timeout: 120000, path: out + 'qa-2-sort.png' });
const ts = Date.now();
await page.getByText('Anıların sepetlerinde').waitFor({ timeout: 30000 }).catch(() => {});
r.sortS = (Date.now() - ts) / 1000 + 2.5;
await page.waitForTimeout(2500);
r.sorted = await page.$$eval('.sort-thumbs li', (l) => ({ thumbs: l.length, imgs: l.filter((li) => li.querySelector('img')?.naturalWidth > 0).length }));
await page.screenshot({ timeout: 120000, path: out + 'qa-2b-sorted.png' });
await page.getByText('Özete geç').click().catch(() => {});
await page.waitForTimeout(1500);
r.afterSort = await page.evaluate(() => document.querySelector('.summary') ? 'summary' : 'still sort');
await page.screenshot({ timeout: 120000, path: out + 'qa-3-summary.png' });
r.summaryText = (await page.textContent('.catch')).replace(/\s+/g, ' ').trim();

const imgCheck = () => page.$$eval('img', (l) => ({ total: l.length, ok: l.filter((i) => i.complete && i.naturalWidth > 0).length }));
await page.getByText('Anıları gözden geçir').click();
await page.waitForTimeout(1500);
r.reviewImgs = await imgCheck();
r.reviewIcons = await page.$$eval('.thumb-icon', (l) => l.length);
await page.screenshot({ timeout: 120000, path: out + 'qa-4-review.png', fullPage: true });
await page.click('.savebar button'); // save → opens the collection
await page.waitForTimeout(1500);
r.collection = { screen: !!(await page.$('.collection')), tiles: await page.$eval('.grid li', (l) => l.length), imgs: await imgCheck() };
await page.screenshot({ timeout: 120000, path: out + 'qa-4b-collection.png' });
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
  if (q === 'konser') await page.screenshot({ timeout: 120000, path: out + 'qa-5-ask.png' });
  if (q === 'kahve' && res.length) {
    await page.click('.result-btn');
    await page.waitForTimeout(1200);
    r.detailImgs = await imgCheck();
    r.detailBigWidth = await page.$eval('.photo img', (i) => i.naturalWidth).catch(() => 0);
    await page.screenshot({ timeout: 120000, path: out + 'qa-6-detail.png' });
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
const byPair = {};
r.rows.forEach((row) => { const p = cases[+row.name.slice(3, 5)][3]?.pair; if (p) (byPair[p] ??= []).push(row.cat); });
const embOf = {};
r.rows.forEach((row) => { const p = cases[+row.name.slice(3, 5)][3]?.pair; if (p && row.emb) (embOf[p] ??= []).push(row.emb); });
const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
console.log('twin similarity', Object.entries(embOf).map(([p, [a, b]]) => p + ' ' + (b ? cos(a, b).toFixed(3) : '-')).join(', '));
const allE = r.rows.filter((x) => x.emb); let maxOther = 0;
allE.forEach((x, i) => allE.forEach((y, j) => { if (j > i) { const px = cases[+x.name.slice(3, 5)][3]?.pair, py = cases[+y.name.slice(3, 5)][3]?.pair; if (!px || px !== py) maxOther = Math.max(maxOther, cos(x.emb, y.emb)); } }));
console.log('highest similarity between non-twins', maxOther.toFixed(3));
r.rows.forEach((x) => delete x.emb);
const split = Object.entries(byPair).filter(([, c]) => new Set(c).size > 1);
console.log(`twins together ${Object.keys(byPair).length - split.length}/${Object.keys(byPair).length}`, split.length ? 'split: ' + JSON.stringify(split) : '');
const perf = r.rows.map((x) => x.perf).filter(Boolean), avg = (k) => Math.round(perf.reduce((a, p) => a + p[k], 0) / (perf.length || 1));
console.log(`per photo: ocr ${avg('ocr')} ms, clip ${avg('clip')} ms, analyze total ${r.analyzeS}s for ${cases.length}`);
const { rows, ...rest } = r;
console.log(JSON.stringify(rest, null, 1));
await browser.close();
