import { useState } from 'preact/hooks';
import { CatIcon } from './Ornaments';
import { Thumb } from './Thumb';
import { categories, colorOf, fmt, type CategoryId, type Item } from './data';

type Filter = CategoryId | 'all' | 'other';

interface Props { items: Item[]; start?: Filter; onBack: () => void; onOpen: (id: number) => void }

/** The saved memories as a photo grid, filtered by category. "Diğer" holds photos without a category. */
export function Collection({ items, start = 'all', onBack, onOpen }: Props) {
  const [filter, setFilter] = useState<Filter>(start);
  const kept = items.filter((m) => m.kept);
  const count = (f: Filter) => kept.filter((m) => (f === 'all' ? true : f === 'other' ? !m.cat : m.cat === f)).length;
  const shown = kept.filter((m) => (filter === 'all' ? true : filter === 'other' ? !m.cat : m.cat === filter));
  const chips = ([
    { id: 'all', name: 'Tümü' },
    ...categories.map((c) => ({ id: c.id, name: c.name })),
    { id: 'other', name: 'Diğer' },
  ] as { id: Filter; name: string }[]).filter((c) => c.id === 'all' || count(c.id) > 0);

  return (
    <section class="collection">
      <div class="ask-top"><button class="back" onClick={onBack}>Özete dön</button></div>
      <div class="copy">
        <h1 class="sort-title">Koleksiyonum</h1>
        <p class="meta">{fmt(kept.length)} anı</p>
        <div class="chips" role="tablist" aria-label="Kategoriye göre süz">
          {chips.map((c) => (
            <button role="tab" aria-selected={filter === c.id} class="chip" onClick={() => setFilter(c.id)}
              style={{ '--c': c.id === 'all' || c.id === 'other' ? 'var(--kincha)' : colorOf(c.id) }}>
              {c.id !== 'all' && c.id !== 'other' && <CatIcon cat={c.id} color={colorOf(c.id)} />}
              {c.name} <span>{count(c.id)}</span>
            </button>
          ))}
        </div>
        {shown.length ? (
          <ul class="grid">
            {shown.map((m) => (
              <li><button onClick={() => onOpen(m.id)} style={{ '--c': colorOf(m.cat) }} aria-label={m.title}>
                <span class="tile"><Thumb blob={m.thumb} color={colorOf(m.cat)} cat={m.cat} alt="" /></span>
                <span class="cap">{m.title}</span>
              </button></li>
            ))}
          </ul>
        ) : (
          <p>Bu bölümde henüz anı yok. Gözden geçirme ekranında onayladığın fotoğraflar burada görünür.</p>
        )}
      </div>
    </section>
  );
}
