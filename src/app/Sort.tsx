import { useEffect, useState } from 'preact/hooks';
import { CatIcon } from './Ornaments';
import { stageLeap } from './Stage';
import { fmt, total, type Pond } from './data';

const START_MS = 900; // let the camera glide to the baskets first
const GAP_MS = 320;

/** One leap per sub-category, round-robin across categories so every basket fills together. */
function flights(cats: Pond[]) {
  const out: { c: Pond; n: number }[] = [];
  const longest = Math.max(0, ...cats.map((c) => c.items.length));
  for (let i = 0; i < longest; i++) for (const c of cats) if (c.items[i]?.count) out.push({ c, n: c.items[i].count });
  return out;
}

/** Sorting: in the 3D lake, koi leap from the net into the four category baskets in the boat. */
export function Sort({ ponds: all, onDone }: { ponds: Pond[]; onDone: () => void }) {
  const cats = all.filter((c) => total(c) > 0);
  const caughtTotal = cats.reduce((s, c) => s + total(c), 0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const placed = Object.values(counts).reduce((a, b) => a + b, 0);

  useEffect(() => {
    const list = flights(cats);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCounts(Object.fromEntries(cats.map((c) => [c.id, total(c)])));
      const t = setTimeout(onDone, 1200);
      return () => clearTimeout(t);
    }
    let live = true;
    const timers = list.map((f, k) => window.setTimeout(() => stageLeap(f.c.id, () => {
      if (live) setCounts((s) => ({ ...s, [f.c.id]: (s[f.c.id] ?? 0) + f.n }));
    }), START_MS + k * GAP_MS));
    const end = window.setTimeout(onDone, START_MS + list.length * GAP_MS + 2400);
    return () => { live = false; timers.forEach(clearTimeout); clearTimeout(end); };
  }, []);

  return (
    <section class="copy sort">
      <h1 class="sort-title">{placed >= caughtTotal ? 'Her anı sepetine yerleşti' : 'Anılar sepetlere ayrılıyor'}</h1>
      <p class="meta" aria-live="polite">{fmt(placed)} / {fmt(caughtTotal)} yerleşti</p>
      <ul class="sort-list">
        {cats.map((c) => (
          <li style={{ '--c': c.color }}>
            <CatIcon cat={c.id} color={c.color} class="pond-fish" />
            <span class="pond-name">{c.name}</span>
            {/* key changes on every landing, so the seal replays its stamp animation */}
            <span class="hanko" key={counts[c.id] ?? 0}>{counts[c.id] ?? 0}</span>
          </li>
        ))}
      </ul>
      <button class="skip" onClick={onDone}>Animasyonu atla</button>
    </section>
  );
}
