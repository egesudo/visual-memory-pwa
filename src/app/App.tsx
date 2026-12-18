import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { CatIcon, Frame, Sprig } from './Ornaments';
import { Stage, stageCatch, stageLive, type StageStation } from './Stage';
import { Ask, AskBar } from './Ask';
import { Sort } from './Sort';
import { WelcomeArt } from './WelcomeArt';
import { Review } from './Review';
import { Detail } from './Detail';
import { Collection } from './Collection';
import { fmt, pondsOf, SOURCES, total, type CategoryId, type Item } from './data';
import { db, loadItems, pendingCount, saveEdit } from '../engine/db';
import { analyzeAll, importFiles, LAST_ERROR, type Progress } from '../engine/analyze';

type Screen = 'welcome' | 'scan' | 'sort' | 'sorted' | 'summary' | 'ask' | 'review' | 'detail' | 'collection';
const BACK_LABEL: Partial<Record<Screen, string>> = { ask: 'Sonuçlara dön', review: 'Gözden geçirmeye dön', collection: 'Koleksiyona dön', sorted: 'Sepetlere dön' };

// Which part of the 3D lake each screen shows, and how tall the lake band is.
const STATION: Record<Screen, StageStation> = {
  welcome: 'wide', scan: 'net', sort: 'baskets', sorted: 'wide', summary: 'wide', ask: 'float', review: 'off', detail: 'off', collection: 'off',
};
// Frame color per screen: neighbouring screens differ, so each transition reads as a new page.
const FRAME: Record<Screen, string> = {
  welcome: 'var(--ai)', scan: 'var(--shu)', sort: 'var(--moss)', sorted: 'var(--moss)', summary: 'var(--sumi)', ask: 'var(--ai)', review: 'var(--moss)', detail: 'var(--shu)', collection: 'var(--ai)',
};
const STAGE_H: Record<StageStation, string> = { wide: '62svh', net: '100svh', baskets: '50svh', float: '44svh', sky: '30svh', off: '0px' };
// Results: the whole painting, uncropped (its height is 1.159 × its width).
const FULL_H = 'calc(min(100vw, 480px) * 1.159)';
const stageHeight = (s: Screen) => (s === 'summary' || s === 'sorted' ? FULL_H : STAGE_H[STATION[s]]);

export function App() {
  const [screen, setScreen] = useState<Screen | null>(null);
  const [files, setFiles] = useState<File[] | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [pending, setPending] = useState(0);
  const [query, setQuery] = useState('');
  const [replay, setReplay] = useState(true); // false: returning to ask results without the wait animation
  const [openId, setOpenId] = useState(0);
  const [back, setBack] = useState<Screen>('summary');
  const [toast, setToast] = useState('');
  const [shelf, setShelf] = useState<CategoryId | 'all'>('all'); // collection filter to open with

  const refresh = async () => { setItems(await loadItems()); setPending(await pendingCount()); };
  useEffect(() => {
    (async () => { await refresh(); setScreen((await db.photos.count()) ? 'summary' : 'welcome'); })();
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [screen, openId]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const scan = (f: File[] | null) => { setFiles(f); setScreen('scan'); };
  const collection = (cat: CategoryId | 'all' = 'all') => { setShelf(cat); setScreen('collection'); };
  const ask = (q: string) => { setQuery(q); setReplay(true); setScreen('ask'); };
  const open = (id: number) => {
    if (screen !== 'detail') setBack(screen === 'sort' ? 'summary' : screen!);
    setOpenId(id); setReplay(false); setScreen('detail');
  };
  const update = (match: (m: Item) => boolean, patch: (m: Item) => Partial<Item>) => setItems((list) => list.map((m) => {
    if (!match(m)) return m;
    const p = patch(m);
    saveEdit(m.id, p);
    return { ...m, ...p };
  }));
  const clear = async () => {
    if (!confirm('Uygulamanın oluşturduğu tüm analiz verileri silinsin mi? Galerindeki fotoğraflar silinmez.')) return;
    await db.delete();
    location.reload();
  };
  const item = items.find((m) => m.id === openId);

  if (!screen) return null;
  return (
    <main class="screen" style={{ '--stage-h': stageHeight(screen), '--frame': FRAME[screen] }}>
      <Stage station={STATION[screen]} busy={screen === 'scan'} />
      <Frame />
      {toast && <p class="toast" role="status">{toast}</p>}
      {screen === 'welcome' && <Welcome onPick={scan} />}
      {screen === 'scan' && <Scan files={files} onDone={async () => { await refresh(); setScreen('sort'); }} />}
      {(screen === 'sort' || screen === 'sorted') && (
        <Sort ponds={pondsOf(items)} items={items} done={screen === 'sorted'} onDone={() => setScreen('sorted')}
          onOpen={open} onCollection={collection} onSummary={() => setScreen('summary')} />
      )}
      {screen === 'summary' && (
        <Summary items={items} pending={pending} onPick={scan} onResume={() => scan(null)}
          onAsk={ask} onReview={() => setScreen('review')} onCollection={collection} onClear={clear} />
      )}
      {screen === 'ask' && <Ask key={query} query={query} items={items} instant={!replay} onAsk={ask} onOpen={open} onBack={() => setScreen('summary')} />}
      {screen === 'review' && (
        <Review items={items} onBack={() => setScreen('summary')} onOpen={open}
          onToggle={(id) => update((m) => m.id === id, (m) => ({ kept: !m.kept }))}
          onSetAll={(cat, kept) => update((m) => m.cat === cat, () => ({ kept }))}
          onSave={(n) => { setToast(`${n} anı koleksiyona eklendi`); collection(); }} />
      )}
      {screen === 'collection' && (
        <Collection key={shelf} items={items} start={shelf} onBack={() => setScreen('summary')} onOpen={open} />
      )}
      {screen === 'detail' && item && (
        <Detail item={item} items={items} backLabel={BACK_LABEL[back] ?? 'Geri'} onBack={() => setScreen(back)}
          onOpen={open} onUpdate={(p) => update((m) => m.id === item.id, () => p)} />
      )}
    </main>
  );
}

function Seal() {
  return <span class="seal" aria-hidden="true">記憶</span>;
}

/** A button that opens the iPhone photo picker (multi-select). */
function PickButton({ onPick, class: cls, children }: { onPick: (f: File[]) => void; class: string; children: ComponentChildren }) {
  return (
    <label class={`${cls} picker`}>
      {children}
      <input type="file" accept="image/*" multiple onChange={(e) => {
        const f = [...(e.currentTarget.files ?? [])];
        e.currentTarget.value = '';
        if (f.length) onPick(f);
      }} />
    </label>
  );
}

function Welcome({ onPick }: { onPick: (f: File[]) => void }) {
  return (
    <>
      <section class="copy welcome">
        {/* seal and headline on the left; the scroll hangs beside them, centered on the pair */}
        <div class="welcome-head">
          <Seal />
          <h1>Ekran görüntülerinde saklı olanı yakala</h1>
          <WelcomeArt />
        </div>
        <p>Kaydettiğin yerleri, etkinlikleri, ders notlarını, aktiviteleri, kariyer fırsatlarını ve alışverişlerini bulur, kendi göllerine ayırır. Fotoğrafların telefonundan çıkmaz.</p>
        <PickButton class="primary" onPick={onPick}>Fotoğrafları seç</PickButton>
      </section>
    </>
  );
}

function Scan({ files, onDone }: { files: File[] | null; onDone: () => void }) {
  const [p, setP] = useState<Progress>({ stage: files ? 'import' : 'models', done: 0, total: files?.length ?? 0, caught: 0 });
  const [error, setError] = useState('');
  const [run, setRun] = useState(0);

  useEffect(() => {
    let stopped = false;
    let lock: { release: () => Promise<void> } | null = null;
    // Anything that stops the scan is kept, so the summary can say why photos are still waiting.
    const remember = (msg: string) => { try { localStorage.setItem(LAST_ERROR, msg.slice(0, 200)); } catch { /* full */ } };
    const onErr = (e: ErrorEvent | PromiseRejectionEvent) => remember(String(('reason' in e ? e.reason?.message ?? e.reason : e.message) ?? 'Bilinmeyen hata'));
    addEventListener('error', onErr); addEventListener('unhandledrejection', onErr);
    (async () => {
      try {
        lock = await (navigator as any).wakeLock?.request('screen').catch(() => null); // keep the screen awake while scanning
        // Each analyzed photo also drops into the 3D lake as a card that becomes a koi.
        const onP = (next: Progress) => { setP(next); if (next.last) stageCatch(next.last.thumb, next.last.cat); };
        if (files && run === 0) await importFiles(files, onP);
        await analyzeAll(onP, () => stopped);
        if (!stopped) localStorage.removeItem(LAST_ERROR);
      } catch (e: any) {
        remember(e?.message ?? String(e));
        if (!stopped) setError(e?.message ?? String(e));
      } finally {
        lock?.release().catch(() => {});
      }
    })();
    return () => { stopped = true; removeEventListener('error', onErr); removeEventListener('unhandledrejection', onErr); };
  }, [run]);

  const done = p.stage === 'done';
  const part = p.total ? p.done / p.total : 1;
  const pct = { import: 0.1 * part, models: 0.1 + 0.2 * (p.pct ?? 0), analyze: 0.3 + 0.7 * part, done: 1 }[p.stage];
  const status = {
    import: `Fotoğraflar alınıyor, ${fmt(p.done)} / ${fmt(p.total)}`,
    models: p.step ?? 'Hazırlanıyor',
    analyze: `${fmt(p.done)} / ${fmt(p.total)} tarandı`,
    done: `${fmt(p.total)} görsel tarandı`,
  }[p.stage];

  return (
    <>
      <section class="scan-card" aria-live="polite">
        <Sprig at="tl" class="sprig mini" /><Sprig at="br" class="sprig mini" />
        <p class="count"><strong>{fmt(p.caught)}</strong> anı yakalandı</p>
        <div class="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)}>
          <span style={{ width: `${pct * 100}%` }} />
        </div>
        <p class="meta">{status}</p>
        {!done && !error && stageLive() && <p class="hint">Beklerken bir koiye dokun</p>}
        {error ? (
          <>
            <p class="note">Tarama durdu: {error}</p>
            <button class="primary" onClick={() => { setError(''); setRun((r) => r + 1); }}>Taramayı yeniden başlat</button>
          </>
        ) : done ? (
          <button class="primary" onClick={onDone}>Sonuçları gör</button>
        ) : null}
      </section>
    </>
  );
}

interface SummaryProps {
  items: Item[]; pending: number;
  onPick: (f: File[]) => void; onResume: () => void; onAsk: (q: string) => void; onReview: () => void; onClear: () => void;
  onCollection: (cat?: CategoryId | 'all') => void;
}

function Summary({ items, pending, onPick, onResume, onAsk, onReview, onCollection, onClear }: SummaryProps) {
  const saved = items.filter((m) => m.kept).length;
  const ponds = pondsOf(items).filter((p) => total(p) > 0);
  const caught = ponds.reduce((s, p) => s + total(p), 0);
  const sources = SOURCES.map((name) => ({ name, count: items.filter((m) => m.cat && m.source === name).length })).filter((s) => s.count);
  return (
    <section class="copy summary">
      <header class="catch">
        <Seal />
        <p class="count"><strong>{fmt(caught)}</strong> anı yakalandı</p>
        <p class="meta">{fmt(items.length)} görselden ayıklandı</p>
      </header>
      {pending > 0 && (
        <div class="pending">
          <p>{fmt(pending)} fotoğraf taranmayı bekliyor.</p>
          {localStorage.getItem(LAST_ERROR) && <p class="note">Son tarama durdu: {localStorage.getItem(LAST_ERROR)}</p>}
          <button class="primary" onClick={onResume}>Taramaya devam et</button>
        </div>
      )}
      {sources.length > 0 && (
        <ul class="sources" aria-label="Kaynaklar">
          {sources.map((s) => <li>{s.name} <b>{s.count}</b></li>)}
        </ul>
      )}
      {ponds.length ? (
        <div class="ponds">
          {ponds.map((c) => (
            <section class="pond" style={{ '--c': c.color }}>
              <button class="pond-open" onClick={() => onCollection(c.id)} aria-label={`${c.name} anılarını aç`} />
              <div class="pond-top"><CatIcon cat={c.id} color={c.color} class="pond-fish" /><span class="hanko">{total(c)}</span></div>
              <h2>{c.name}</h2>
              <ul>{c.items.filter((i) => i.count).map((i) => <li>{i.name}<span>{i.count}</span></li>)}</ul>
              <span class="pond-more">Fotoğrafları gör</span>
            </section>
          ))}
        </div>
      ) : (
        <p>Bu fotoğraflarda yer, etkinlik, ders, aktivite, kariyer ya da alışveriş bulunamadı. Başka fotoğraflar ekleyebilir ya da yine de soru sorabilirsin.</p>
      )}
      {saved > 0 && <button class="primary" onClick={() => onCollection()}>Koleksiyonumu aç</button>}
      {caught > 0 && <button class="primary secondary" onClick={onReview}>Anıları gözden geçir</button>}
      <PickButton class="primary secondary" onPick={onPick}>Fotoğraf ekle</PickButton>
      <button class="skip" onClick={onClear}>Tüm analiz verilerini sil</button>
      <AskBar onAsk={onAsk} placeholder="Örneğin: geçen ay kahve fotoğrafları" />
    </section>
  );
}
