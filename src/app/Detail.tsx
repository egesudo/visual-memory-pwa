import { useEffect, useState } from 'preact/hooks';
import { asBlob, db } from '../engine/db';
import { Thumb } from './Thumb';
import { categories, colorOf, type CategoryId, type Item } from './data';

interface Props {
  item: Item; items: Item[]; backLabel: string;
  onBack: () => void; onOpen: (id: number) => void; onUpdate: (patch: Partial<Item>) => void;
}

export function Detail({ item, items, backLabel, onBack, onOpen, onUpdate }: Props) {
  const [tag, setTag] = useState('');
  // The sharp copy (up to 2048 px) loads after the screen opens; the thumbnail shows until then.
  const [big, setBig] = useState<Blob | undefined>();
  const [view, setView] = useState(false);
  useEffect(() => {
    let alive = true;
    setBig(undefined);
    db.photos.get(item.id).then((r) => { if (alive && r?.work) setBig(asBlob(r.work)); }).catch(() => {});
    return () => { alive = false; };
  }, [item.id]);
  const color = colorOf(item.cat);
  const shared = (m: Item) => m.tags.filter((t) => item.tags.includes(t)).length + (m.cat === item.cat ? 1 : 0);
  const similar = items.filter((m) => m.id !== item.id && shared(m) > 0).sort((a, b) => shared(b) - shared(a)).slice(0, 6);
  const date = new Date(item.date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

  const addTag = (e: Event) => {
    e.preventDefault();
    const t = tag.trim().toLocaleLowerCase('tr');
    if (t && !item.tags.includes(t)) onUpdate({ tags: [...item.tags, t] });
    setTag('');
  };

  return (
    <section class="detail" style={{ '--c': color }}>
      <div class="ask-top"><button class="back" onClick={onBack}>{backLabel}</button></div>
      <button class="photo" onClick={() => setView(true)} aria-label="Fotoğrafı tam ekran aç">
        <Thumb blob={big ?? item.thumb} color={color} cat={item.cat} alt={item.title} />
      </button>
      {view && (
        <div class="viewer" role="dialog" aria-modal="true" aria-label={item.title}>
          <button class="viewer-close" onClick={() => setView(false)}>Kapat</button>
          <Thumb blob={big ?? item.thumb} color={color} cat={item.cat} alt={item.title} />
        </div>
      )}
      <div class="copy">
        <h1 class="detail-title">{item.title}</h1>
        <dl class="facts">
          <dt>Tarih</dt><dd>{date}</dd>
          {item.place && <><dt>Konum</dt><dd>{item.place}</dd></>}
          <dt>Kaynak</dt><dd>{item.source}</dd>
          <dt><label for="cat">Kategori</label></dt>
          <dd>
            <select id="cat" value={`${item.cat}|${item.sub}`} onChange={(e) => {
              const [cat, sub] = e.currentTarget.value.split('|');
              onUpdate({ cat: (cat || null) as CategoryId | null, sub });
            }}>
              <option value="|">Kategorisiz</option>
              {categories.map((c) => (
                <optgroup label={c.name}>{c.subs.map((s) => <option value={`${c.id}|${s.name}`}>{s.name}</option>)}</optgroup>
              ))}
            </select>
          </dd>
        </dl>

        <h2>Yapay zekânın gördüğü</h2>
        <p>{item.desc}</p>

        {item.ocr && <><h2>Görseldeki yazı</h2><blockquote class="ocr">{item.ocr}</blockquote></>}

        <h2>Etiketler</h2>
        <ul class="tags">
          {item.tags.map((t) => (
            <li>{t}<button aria-label={`${t} etiketini kaldır`} onClick={() => onUpdate({ tags: item.tags.filter((x) => x !== t) })}>×</button></li>
          ))}
        </ul>
        <form class="tag-add" onSubmit={addTag}>
          <input value={tag} onInput={(e) => setTag(e.currentTarget.value)} placeholder="Etiket ekle" aria-label="Etiket ekle" />
          <button>Ekle</button>
        </form>

        {similar.length > 0 && <>
          <h2>Benzer anılar</h2>
          <ul class="similar">
            {similar.map((m) => (
              <li><button onClick={() => onOpen(m.id)} style={{ '--c': colorOf(m.cat) }}>
                <span class="tile"><Thumb blob={m.thumb} color={colorOf(m.cat)} cat={m.cat} /></span>{m.title}
              </button></li>
            ))}
          </ul>
        </>}
      </div>
    </section>
  );
}
