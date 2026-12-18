import { CatIcon } from './Ornaments';
import { Thumb } from './Thumb';
import { categories, type CategoryId, type Item } from './data';

interface Props {
  items: Item[];
  onBack: () => void; onOpen: (id: number) => void; onSave: (count: number) => void;
  onToggle: (id: number) => void; onSetAll: (cat: CategoryId, kept: boolean) => void;
}

export function Review({ items, onBack, onOpen, onSave, onToggle, onSetAll }: Props) {
  const kept = items.filter((m) => m.kept && m.cat).length;
  return (
    <section class="review">
      <div class="ask-top"><button class="back" onClick={onBack}>Özete dön</button></div>
      <div class="copy">
        <h1 class="sort-title">Koleksiyona eklemeden önce bak</h1>
        <p class="meta">İşaretini kaldırdıkların göle geri bırakılır. Galerindeki fotoğraflar silinmez.</p>
        {categories.map((c) => {
          const group = items.filter((m) => m.cat === c.id);
          if (!group.length) return null;
          const all = group.every((m) => m.kept);
          return (
            <section class="review-group" style={{ '--c': c.color }}>
              <h2>
                <CatIcon cat={c.id} color={c.color} class="pond-fish" />{c.name}
                <button class="link" onClick={() => onSetAll(c.id, !all)}>{all ? 'Hiçbirini seçme' : 'Tümünü seç'}</button>
              </h2>
              <ul>
                {group.map((m) => (
                  <li class="review-row">
                    <input type="checkbox" checked={m.kept} onChange={() => onToggle(m.id)} aria-label={`${m.title} koleksiyona eklensin`} />
                    <span class="tile"><Thumb blob={m.thumb} color={c.color} cat={c.id} /></span>
                    <button onClick={() => onOpen(m.id)}><b>{m.title}</b><span>{m.sub}, {m.source}</span></button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <div class="savebar">
        <button class="primary" disabled={!kept} onClick={() => onSave(kept)}>{kept} anıyı koleksiyona ekle</button>
      </div>
    </section>
  );
}
