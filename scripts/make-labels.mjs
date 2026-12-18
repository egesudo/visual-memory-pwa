// Writes public/labels.json: the CLIP embeddings of every category concept and tag word, so phones scan without
// downloading or running CLIP's text model. Run it after changing prompts, OTHER_PROMPTS, VOCAB or TEMPLATES
// (the app notices an out-of-date file and computes the labels itself, only slower).
// Needs the dev server: npx vite --port 5173, then: node scripts/make-labels.mjs [http://localhost:5173/]
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';

const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage();
await p.goto(process.argv[2] ?? 'http://localhost:5173/');
const json = await p.evaluate(async () => {
  localStorage.removeItem('vm-labels');
  const m = await import('/src/engine/models.ts'), a = await import('/src/engine/analyze.ts');
  // labels.json itself is skipped, so this always computes from the current texts.
  const real = window.fetch;
  window.fetch = (u, o) => (String(u).endsWith('labels.json') ? Promise.reject(new Error('skip')) : real(u, o));
  await a.labels(m.embedTexts);
  window.fetch = real;
  return localStorage.getItem('vm-labels');
});
await b.close();
writeFileSync(new URL('../public/labels.json', import.meta.url), json);
console.log('public/labels.json', Math.round(json.length / 1024), 'KB');
