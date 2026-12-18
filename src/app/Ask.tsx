import { useEffect, useState } from 'preact/hooks';
import { Thumb } from './Thumb';
import { stageFloat } from './Stage';
import { colorOf, type Item } from './data';
import { searchPhotos, type SearchResult } from '../engine/search';

// The waiting steps mirror the real hybrid search: parse → keyword/OCR → semantic → rank.
const STAGES = ['Sorunu anlıyorum', 'Görsellerdeki yazılara bakıyorum', 'Benzer görselleri arıyorum', 'Sonuçları sıralıyorum'];
const STAGE_MS = 850;

interface AskProps {
  query: string; items: Item[]; instant: boolean;
  onBack: () => void; onAsk: (q: string) => void; onOpen: (id: number) => void;
}

export function Ask({ query, items, instant, onBack, onAsk, onOpen }: AskProps) {
  // instant: coming back from a photo detail shows the results without replaying the wait.
  const [stage, setStage] = useState(instant ? STAGES.length : 0);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState('');
  const done = stage >= STAGES.length && (!!result || !!error);

  // The 3D float nibbles while the search runs and is pulled under when the answer arrives.
  useEffect(() => { stageFloat(instant ? 'cycle' : done ? 'caught' : 'wait'); }, [done]);
  useEffect(() => () => stageFloat('cycle'), []);
  useEffect(() => {
    searchPhotos(query, items).then(setResult, (e) => setError(e?.message ?? String(e)));
  }, []);
  // The float keeps nibbling on the last step until the real search has answered.
  useEffect(() => {
    if (stage >= STAGES.length || (stage === STAGES.length - 1 && !result && !error)) return;
    const t = setTimeout(() => setStage((s) => s + 1), STAGE_MS);
    return () => clearTimeout(t);
  }, [stage, result, error]);

  return (
    <section class="ask">
      <div class="ask-top"><button class="back" onClick={onBack}>Özete dön</button></div>
      <p class="question">{query}</p>
      {result && (result.what.length > 0 || result.when) && (
        <ul class="parsed" aria-label="Sorudan anlaşılanlar">
          {result.what.length > 0 && <li>Ne: <b>{result.what.join(', ')}</b></li>}
          {result.when && <li>Ne zaman: <b>{result.when}</b></li>}
        </ul>
      )}
      <p class="stage" aria-live="polite">
        {error ? `Arama yapılamadı: ${error}`
          : done && result ? (result.hits.length ? `${result.hits.length} anı yakalandı` : '')
          : `${STAGES[Math.min(stage, STAGES.length - 1)]}…`}
      </p>
      {done && result && (result.hits.length ? (
        <ul class="results">{result.hits.map((m) => <Result m={m} onOpen={onOpen} />)}</ul>
      ) : (
        <p class="empty">Bu soruya uyan anı yok. Başka kelimelerle dene, örneğin “kahve” ya da “konser”.</p>
      ))}
      <AskBar onAsk={onAsk} placeholder="Devam sorusu sor" />
    </section>
  );
}

function Result({ m, onOpen }: { m: Item; onOpen: (id: number) => void }) {
  const color = colorOf(m.cat);
  const date = new Date(m.date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
  return (
    <li class="result" style={{ '--c': color }}>
      <button class="result-btn" onClick={() => onOpen(m.id)}>
        <div class="tile"><Thumb blob={m.thumb} color={color} cat={m.cat} /></div>
        <div><h3>{m.title}</h3><p>{[m.sub, m.source, date].filter(Boolean).join(', ')}</p></div>
      </button>
    </li>
  );
}

export function AskBar({ onAsk, placeholder }: { onAsk: (q: string) => void; placeholder: string }) {
  return (
    <form class="askbar" onSubmit={(e) => {
      e.preventDefault();
      const input = (e.currentTarget as HTMLFormElement).elements.namedItem('q') as HTMLInputElement;
      if (input.value.trim()) { onAsk(input.value.trim()); input.value = ''; input.blur(); }
    }}>
      <input name="q" type="search" placeholder={placeholder} enterkeyhint="search" aria-label={placeholder} />
      <button>Sor</button>
    </form>
  );
}
