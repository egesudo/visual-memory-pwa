// Draws the home-screen icons (the 記憶 hanko seal) into public/. Usage: node scripts/icons.mjs
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';

// The app's own mincho (Japanese subset), so the icon matches the in-app seal.
const font = pathToFileURL('node_modules/@fontsource/shippori-mincho-b1/japanese-800.css').href;

const html = (size) => `<!doctype html><html><head><link rel="stylesheet" href="${font}"></head><body style="margin:0">
<div style="width:${size}px;height:${size}px;background:#C0392B;display:grid;place-items:center">
  <div style="width:62%;height:76%;border:${size * 0.03}px solid #F4F4F0;border-radius:${size * 0.04}px;
    display:grid;place-items:center;box-sizing:border-box">
    <div style="writing-mode:vertical-rl;font:800 ${size * 0.3}px/1 \'Shippori Mincho B1\',serif;color:#F4F4F0;letter-spacing:${size * 0.02}px">記憶</div>
  </div>
</div></body></html>`;

const browser = await chromium.launch({ channel: 'msedge' });
for (const size of [180, 192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.goto(pathToFileURL('public/').href); // file:// base so the font css can load
  await page.setContent(html(size));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `public/icon-${size}.png` });
  await page.close();
  console.log('saved public/icon-' + size + '.png');
}
await browser.close();
