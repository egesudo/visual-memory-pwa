import { useEffect, useState } from 'preact/hooks';
import { CatIcon } from './Ornaments';
import { Thumb } from './Thumb';
import { stageLeap, stageOverflow } from './Stage';
import { fmt, total, type CategoryId, type Item, type Pond } from './data';

const START_MS = 900; // let the camera glide to the baskets first
const MAX_LEAPS = 28; // more photos than this: each leap carries a few, so the show stays short
const LAND_MS = 1000; // a leap takes ~0.95 s

/** Photos in leap order, round-robin across categories so every basket fills together. */
function flights(cats: Pond[], items: Item[]) {
  const per = cats.map((c) => items.filter((m) => m.cat === c.id && c.items.some((i) => i.name === m.sub)));
  const step = Math.max(1, Math.ceil(per.reduce((s, l) => s + l.length, 0) / MAX_LEAPS));
  const out: { cat: CategoryId; thumb?: Blob; n: number }[] = [];
  const longest = Math.max(0, ...per.map((l) => l.length));
  for (let i = 0; i < longest; i += step) {
    per.forEach((l, k) => { if (i < l.length) out.push({ cat: cats[k].id, thumb: l[i].thumb, n: Math.min(step, l.length - i) }); });
  }
  return out;
}

interface Props {
  ponds: Pond[]; items: Item[]; done: boolean;
  onDone: () => void; onOpen: (id: number) => void; onCollection: (cat?: CategoryId) => void; onSummary: () => void;
}

/**
 * Sorting: each photo leaps like a fish from the net into its category's basket in the boat,
 * the baskets overflow, then the camera rises and the photos come out of their baskets as a list.
 */
export function Sort({ ponds: all, items, done, onDone, onOpen, onCollection, onSummary }: Props) {
  const cats = all.filter((c) => total(c) > 0);
  const caughtTotal = cats.reduce((s, c) => s + total(c), 0);
  const full = () => Object.fromEntries(cats.map((c) => [c.id, total(c)]));
  const [counts, setCounts] = useState<Record<string, number>>(done ? full : {});
  const placed = Object.values(counts).reduce((a, b) => a + b, 0);

  useEffect(() => {
    if (done) { setCounts(full()); return; }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCounts(full());
      const t = setTimeout(onDone, 1200);
      return () => clearTimeout(t);
    }
    const list = flights(cats, items);
    const gap = Math.max(170, Math.min(380, 4800 / Math.max(1, list.length)));
    let live = true;
    const timers = list.map((f, k) => window.setTimeout(() => stageLeap(f.cat, f.thumb, () => {
      if (live) setCounts((s) => ({ ...s, [f.cat]: (s[f.cat] ?? 0) + f.n }));
    }), START_MS + k * gap));
    const landed = START_MS + list.length * gap + LAND_MS;
    timers.push(window.setTimeout(stageOverflow, landed + 150), window.setTimeout(onDone, landed + 1300));
    return () => { live = false; timers.forEach(clearTimeout); };
  }, [done]);

  return (
    <section class={`copy sort${done ? ' sorted' : ''}`}>
      <h1 class="sort-title">{done ? 'Anıların sepetlerinde' : placed >= caughtTotal ? 'Sepetler taşıyor' : 'Anılar sepetlere sıçrıyor'}</h1>
      <p class="meta" aria-live="polite">{done ? `${fmt(caughtTotal)} anı, ${cats.length} sepette` : `${fmt(placed)} / ${fmt(caughtTotal)} yerleşti`}</p>
      <ul class="sort-list">
        {cats.map((c, k) => {
          const mine = items.filter((m) => m.cat === c.id && c.items.some((i) => i.name === m.sub));
          const head = (
            <>
              <CatIcon cat={c.id} color={c.color} class="pond-fish" />
              <span class="pond-name">{c.name}</span>
              {/* key changes on every landing, so the seal replays its stamp animation */}
              <span class="hanko" key={counts[c.id] ?? 0}>{counts[c.id] ?? 0}</span>
            </>
          );
          return (
            <li style={{ '--c': c.color, '--k': k }}>
              {done ? <button class="sort-head" onClick={() => onCollection(c.id)} aria-label={`${c.name}: koleksiyonda aç`}>{head}</button> : <div class="sort-head">{head}</div>}
              {done && (
                <ul class="sort-thumbs">
                  {mine.slice(0, 12).map((m, j) => (
                    <li style={{ '--j': j }}>
                      <button onClick={() => onOpen(m.id)} aria-label={m.title}><Thumb blob={m.thumb} color={c.color} cat={c.id} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {done ? (
        <>
          <button class="primary" onClick={() => onCollection()}>Koleksiyonumu aç</button>
          <button class="primary secondary" onClick={onSummary}>Özete geç</button>
        </>
      ) : <button class="skip" onClick={onDone}>Animasyonu atla</button>}
    </section>
  );
}
