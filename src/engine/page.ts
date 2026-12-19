// What kind of page a screenshot shows, read from several independent signs in its text (folded, see text.ts).
import type { CategoryId } from '../app/data';

type PageId = 'shop' | 'job' | 'grant' | 'place' | 'app' | 'travel' | 'museum' | 'concert' | 'theatre' | 'menu' | 'ai' | 'study' | 'bill' | 'recipe' | 'chat';
/** What a page is about. cat null: not a memory (a bill, a chat). sub left out: the picture and the words choose it. */
export interface Page { id: PageId; cat: CategoryId | null; sub?: string; cues: number }

const PRICE = /\d ?(₺|tl\b|€|\$)|[₺€$] ?\d/;
// Each cue is an independent sign. One sign proves little ("kargo" in a news story); two or more make the page.
const PAGES: { id: PageId; cat: CategoryId | null; sub?: string; cues: RegExp[] }[] = [
  { id: 'shop', cat: 'shopping', cues: [/sepet|add to (cart|bag)|satin al|buy now|checkout/, /kargo|teslimat|shipping|delivery|iade/, PRICE, /\bbeden|\bstok|in stock|size guide|taksit|% ?\d+ ?indirim|\d+ ?% off/] },
  { id: 'job', cat: 'career', sub: 'İş fırsatları', cues: [/is ilan|job description|about the job/, /basvur|easy apply|\bapply\b/, /ariyoruz|hiring|aranan|nitelik|deneyim|experience/, /linkedin|\bkariyer/, /tam zamanli|yari zamanli|(full|part)[- ]time/] },
  { id: 'grant', cat: 'career', sub: 'Staj, burs ve yarışmalar', cues: [/\bburs(u|lar|lari)?\b|scholarship|\bstaj|internship|hackathon|bootcamp|yarisma/, /basvur|apply|son tarih|deadline|register|kayit ol|stipend|odul/] },
  { id: 'place', cat: 'places', cues: [/yol tarifi|directions/, /\d\)? ?(yorum|reviews)|\(\d[\d.,]*/, /kapanis|acilis|open (now|until)|closes/] },
  { id: 'app', cat: 'career', sub: 'Uygulamalar ve araçlar', cues: [/app store|google play/, /\b(yukle|indir|install|get)\b/, /\bpuan|yildiz|\bstars?\b|degerlendirme|ratings|downloads|indirme/] },
  { id: 'travel', cat: 'activities', sub: 'Seyahat', cues: [/\bucus|\bflight|binis|boarding|\btren\b|\btrain\b|otobus/, /koltuk|\bkapi\b|\bgate\b|peron|platform|kalkis|direkt|aktarma/, /\botel|\bhotel|hostel|resort/, /rezervasyon|reservation|\d (gece|nights?)\b|check-?in|\biptal/] },
  { id: 'museum', cat: 'places', sub: 'Müzeler', cues: [/m(u|ii)zesi|museum|oren yeri/, /\bbilet|ticket|giris|ziyaret|admission/] },
  { id: 'concert', cat: 'events', sub: 'Konserler', cues: [/konser|concert|canli muzik|live music/, /\bbilet|ticket|\d\d[:.]\d\d|arena|acikhava|sahne/] },
  { id: 'theatre', cat: 'events', sub: 'Tiyatro', cues: [/tiyatro|theat(re|er)/, /\bbilet|ticket|salon|koltuk|sezon|promiyer|premiere|oyuncu/] },
  { id: 'menu', cat: 'places', cues: [/\bmenu/, /(\d ?(₺|tl\b|€|\$)|\d[.,]\d\d)[^\n]*\n[^\n]*(\d ?(₺|tl\b|€|\$)|\d[.,]\d\d)/] },
  { id: 'ai', cat: 'career', sub: 'Yapay zekâ gündemi', cues: [/yapay ze[kx]|\bai\b|artificial intelligence|openai|anthropic|chatgpt|\bllm/, /\bmodel|algoritma|machine learning|makine ogren/] },
  { id: 'study', cat: 'lessons', sub: 'Ders notları', cues: [/\bsinav|\bexams?\b|\bodev|homework|\bvize/, /\bders|takvim|\bkonu|lecture|course/] },
  { id: 'bill', cat: null, cues: [/fatura|\bfis\b|receipt|invoice|dekont/, /\bkdv\b|toplam|\btotal\b|tutar/, /odeme|odenecek|abone|nakit|\biban\b/] },
  { id: 'recipe', cat: null, cues: [/malzemeler|ingredients/, /pisir|kavur|\bfirin|\bbake|\bcook|su bardagi|yemek kasigi/] },
];

/** The kinds of page whose signs are there, strongest first. A chat talks about things; it is not one of them. */
export function pagesOf(folded: string): Page[] {
  const questions = folded.split('\n').filter((l) => /\?\s*$/.test(l)).length;
  if (questions >= 2 && !PRICE.test(folded)) return [{ id: 'chat', cat: null, cues: 2 }];
  return PAGES.map(({ id, cat, sub, cues }) => ({ id, cat, sub, cues: cues.filter((c) => c.test(folded)).length }))
    .filter((p) => p.cues >= 2).sort((a, b) => b.cues - a.cues);
}
