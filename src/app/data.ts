// Category system, label prompts for the AI, and shared UI helpers.
export type CategoryId = 'places' | 'events' | 'lessons' | 'activities' | 'career' | 'shopping';

/** prompts: English concepts CLIP compares each photo against (analyze.ts frames each one both as a photo and as a
 * phone screenshot, so being a screenshot favours no category). kw: OCR words that nudge the choice (word starts),
 * written in the spelling of fold() (engine/text.ts): lower case, no accents, i for every ı.
 * Only words that mean the sub-category by themselves; what needs company ("indir", a price) is a cue in engine/page.ts. */
export interface Sub { name: string; prompts: string[]; kw?: RegExp }
export interface Category { id: CategoryId; name: string; color: string; subs: Sub[] }

export const categories: Category[] = [
  { id: 'places', name: 'Yerler', color: 'var(--ai)', subs: [
    { name: 'Kafeler', prompts: ['a cafe interior', 'a cup of coffee on a cafe table'], kw: /kahve|coffee|latte|espresso/ },
    { name: 'Restoranlar', prompts: ['a plate of food in a restaurant', 'a restaurant dining table'], kw: /menu|restoran|restaurant/ },
    { name: 'Barlar', prompts: ['cocktails at a bar', 'a bar counter at night'], kw: /kokteyl|cocktail|bira|beer|happy hour/ },
    { name: 'Müzeler', prompts: ['a museum gallery hall', 'a historic museum building', 'a museum entrance ticket'], kw: /muze|museum|oren yeri|sarayi\b/ },
    { name: 'Doğa ve manzara', prompts: ['a scenic landscape', 'a sea view at sunset', 'a lake surrounded by mountains'] },
  ] },
  { id: 'events', name: 'Etkinlikler', color: 'var(--shu)', subs: [
    { name: 'Konserler', prompts: ['a concert stage with lights', 'a concert poster'], kw: /konser|concert|canli muzik|live music|dj set/ },
    { name: 'Sergiler', prompts: ['an art exhibition with paintings on walls', 'an exhibition poster'], kw: /sergi|exhibition/ },
    { name: 'Tiyatro', prompts: ['a theater stage performance', 'a theater ticket'], kw: /tiyatro|theatre|theater/ },
    { name: 'Pazar ve festival', prompts: ['a street market with stalls', 'a festival crowd'], kw: /festival|semt pazar|street market|flea market/ },
  ] },
  { id: 'lessons', name: 'Dersler', color: 'var(--sumi)', subs: [
    { name: 'Ders notları', prompts: ['handwritten lecture notes', 'study notes on lined notebook paper'], kw: /ders not|lecture notes|sinav|exam\b|odev/ },
    { name: 'Kod', prompts: ['a code editor with programming code', 'a terminal window with commands'], kw: /\b(function|def|class)\s+\w+\s*[(:{]|\b(const|let|var)\s+\w+\s*=|\breturn\b[^\n]*;|console\.log|print\(|=>|<\/\w+>/ },
    { name: 'Slaytlar', prompts: ['a presentation slide with a title and bullet points', 'a lecture slide'], kw: /slayt|slide|hafta \d|week \d|ders.sunum/ },
    { name: 'Kitap sayfaları', prompts: ['a page of a printed book', 'an open book held in hands'], kw: /bolum|chapter|sayfa \d|page \d|— ?\d{1,4} ?—/ },
  ] },
  { id: 'activities', name: 'Aktiviteler', color: 'var(--moss)', subs: [
    { name: 'Spor', prompts: ['people doing sports', 'a gym workout plan', 'people skiing on a snowy slope'], kw: /antrenman|workout|futbol|basketbol|squat|deadlift|bench press/ },
    { name: 'Yürüyüş', prompts: ['a hiking trail in a forest', 'a hiking route map'], kw: /yuruyus|parkur|rota|route|trail|hiking/ },
    { name: 'Seyahat', prompts: ['an airplane at an airport', 'a travel destination with tourists', 'a flight boarding pass'], kw: /ucus|flight|otel|hotel|boarding|tren bilet|train ticket/ },
  ] },
  { id: 'career', name: 'Kariyer', color: 'var(--fuji)', subs: [
    { name: 'İş fırsatları', prompts: ['a job posting', 'a remote job listing on LinkedIn', 'a we are hiring announcement'],
      kw: /is ilan|job\b|hiring|remote (job|work)|uzaktan calis|basvur|apply\b|pozisyon|maas|salary|linkedin|freelance|ise alim/ },
    { name: 'Yapay zekâ gündemi', prompts: ['a news post about artificial intelligence', 'an announcement of a new AI model'],
      kw: /yapay zek|\bai\b|\bgpt|llm|openai|anthropic|claude|gemini|chatgpt|machine learning|makine ogren/ },
    { name: 'Uygulamalar ve araçlar', prompts: ['an app store page', 'a software tool website with a sign up button'],
      kw: /app store|google play|sign up|waitlist|early access|uygulamayi (indir|dene)/ },
    { name: 'Staj, burs ve yarışmalar', prompts: ['an internship or scholarship announcement', 'a hackathon poster'],
      kw: /staj|internship|burs(u|lar|lari)?\b|scholarship|hackathon|bootcamp|hibe|yarisma/ },
  ] },
  { id: 'shopping', name: 'Alışveriş', color: 'var(--asagi)', subs: [
    { name: 'Giyim ve ayakkabı', prompts: ['shoes or clothes for sale', 'a fashion product'],
      kw: /beden\b|kiyafet|elbise|ayakkabi|sneaker|ceket|tisort|t-shirt|jean|sweater|jacket|kazak|botu?\b/ },
    { name: 'Elektronik', prompts: ['a phone, headphones or a gadget for sale', 'a laptop for sale'],
      kw: /kulaklik|headphone|iphone|laptop|tablet|bluetooth|akilli (telefon|saat)|smart ?(phone|watch)/ },
    { name: 'Ev ve yaşam', prompts: ['furniture or home decor for sale', 'a kitchen product for sale', 'a furnished living room at home'], kw: /mobilya|dekor|furniture|ikea|koltuk takim|kahve makine/ },
    { name: 'Online sepet', prompts: ['an online shop product page with prices', 'a shopping cart with an add to cart button'],
      kw: /sepet|add to (cart|bag)|kargo|siparis|kupon|indirim/ },
  ] },
];

/** Tags that fit each sub-category (only names from VOCAB count). Also tells search which
 * category a question is about ("konser" → Konserler → Etkinlikler). */
export const SUB_TAGS: Record<string, string[]> = {
  'Kafeler': ['kafe', 'kahve', 'tatlı'], 'Restoranlar': ['restoran', 'yemek', 'tatlı'], 'Barlar': ['kokteyl', 'bira'],
  'Müzeler': ['müze', 'tablo', 'bilet'], 'Doğa ve manzara': ['manzara', 'deniz', 'dağ', 'orman', 'plaj', 'gün batımı', 'çiçek'],
  'Konserler': ['konser', 'sahne', 'afiş', 'bilet'], 'Sergiler': ['tablo', 'afiş'], 'Tiyatro': ['tiyatro', 'sahne', 'bilet'],
  'Pazar ve festival': ['pazar'], 'Ders notları': ['not'], 'Kod': ['kod'], 'Slaytlar': ['slayt'], 'Kitap sayfaları': ['kitap'],
  'Spor': ['spor', 'bisiklet'], 'Yürüyüş': ['yürüyüş', 'harita', 'orman', 'dağ'], 'Seyahat': ['uçak', 'şehir', 'plaj'],
  'İş fırsatları': ['iş ilanı', 'kariyer'], 'Yapay zekâ gündemi': ['yapay zeka'], 'Uygulamalar ve araçlar': ['uygulama'],
  'Staj, burs ve yarışmalar': ['staj', 'burs'], 'Giyim ve ayakkabı': ['ayakkabı', 'sneaker', 'kıyafet'],
  'Elektronik': ['telefon', 'kulaklık', 'bilgisayar'], 'Ev ve yaşam': ['mobilya'], 'Online sepet': ['alışveriş'],
};

/** Tags that say what kind of page it is (kinds: engine/page.ts). */
export const PAGE_TAGS: Record<string, string> = { chat: 'sohbet', bill: 'fatura', recipe: 'tarif', place: 'harita', menu: 'menü' };
/** Names that become a tag when the text has them as a whole word. No names that are also plain words ("Getir", "Booking"). */
export const BRANDS = [
  'Nike', 'Adidas', 'Puma', 'New Balance', 'Zara', 'H&M', 'IKEA', 'Apple', 'iPhone', 'MacBook', 'Samsung', 'Xiaomi', 'Sony', 'Philips', 'Dyson',
  'Trendyol', 'Hepsiburada', 'Amazon', 'Yemeksepeti', 'Starbucks', 'Spotify', 'Netflix', 'YouTube', 'LinkedIn', 'Airbnb', 'Biletix',
  'OpenAI', 'ChatGPT', 'Anthropic', 'Claude', 'Gemini', 'Copilot', 'Midjourney', 'GitHub', 'Notion', 'Figma', 'Canva',
];

/** Photos that are not saved "memories": these win over the categories above. */
export const OTHER_PROMPTS = [
  'a selfie of a person', 'a pet', 'a blurry random picture', 'a chat conversation', 'a receipt', 'a group of friends posing',
  'an abstract colorful gradient', 'a plain colored background', 'a phone home screen with app icons', 'a phone settings menu',
];

/** Turkish words → English CLIP phrases. Used for tags and for translating Turkish questions. */
export const VOCAB: [tr: string, en: string][] = [
  ['kahve', 'coffee'], ['kafe', 'cafe'], ['yemek', 'food'], ['restoran', 'restaurant'], ['tatlı', 'dessert'],
  ['kokteyl', 'cocktail'], ['bira', 'beer'], ['deniz', 'sea'], ['manzara', 'landscape'], ['gün batımı', 'sunset'],
  ['orman', 'forest'], ['dağ', 'mountain'], ['plaj', 'beach'], ['şehir', 'city street'], ['köprü', 'bridge'],
  ['cami', 'mosque'], ['müze', 'museum'], ['tablo', 'painting'], ['konser', 'concert'], ['sahne', 'stage'],
  ['afiş', 'poster'], ['tiyatro', 'theater'], ['pazar', 'market'], ['kod', 'programming code'], ['not', 'handwritten notes'],
  ['kitap', 'book'], ['slayt', 'presentation slide'], ['ayakkabı', 'shoes'], ['sneaker', 'sneakers'], ['kıyafet', 'clothes'],
  ['spor', 'sports'], ['yürüyüş', 'hiking'], ['bisiklet', 'bicycle'], ['uçak', 'airplane'], ['araba', 'car'],
  ['kedi', 'cat'], ['köpek', 'dog'], ['çiçek', 'flowers'], ['harita', 'map'], ['bilet', 'ticket'], ['menü', 'menu'],
  ['telefon', 'smartphone'], ['kulaklık', 'headphones'], ['bilgisayar', 'laptop computer'], ['mobilya', 'furniture'],
  ['alışveriş', 'online shopping'], ['iş ilanı', 'job posting'], ['kariyer', 'career'], ['yapay zeka', 'artificial intelligence'],
  ['uygulama', 'mobile app'], ['staj', 'internship'], ['burs', 'scholarship'],
];
/** Query-only words (not used as tags). */
export const QUERY_EXTRA: [string, string][] = [
  ['beyaz', 'white'], ['siyah', 'black'], ['kırmızı', 'red'], ['mavi', 'blue'], ['yeşil', 'green'],
  ['ekran görüntüsü', 'screenshot'], ['gece', 'night'], ['kar', 'snow'],
  ['kanepe', 'sofa'], ['koltuk', 'armchair'], ['masa', 'table'], ['ev', 'house interior'], ['bina', 'building'], ['göl', 'lake'], ['nehir', 'river'],
  ['ağaç', 'tree'], ['kuş', 'bird'], ['bebek', 'baby'], ['çocuk', 'child'], ['insan', 'person'], ['arkadaş', 'group of friends'], ['tekne', 'boat'],
  ['gemi', 'ship'], ['kahvaltı', 'breakfast'], ['pizza', 'pizza'], ['hamburger', 'burger'], ['çay', 'tea'], ['saat', 'watch'], ['çanta', 'bag'],
  ['elbise', 'dress'], ['fatura', 'invoice'], ['fiş', 'receipt'], ['hava durumu', 'weather forecast'], ['futbol', 'football match'],
];

export const SOURCES = ['Instagram', 'TikTok', 'Ekran görüntüsü', 'Kamera'];

/** A photo as the screens see it. */
export interface Item {
  id: number; title: string; cat: CategoryId | null; sub: string; source: string; date: string;
  tags: string[]; desc: string; ocr?: string; place?: string; kept: boolean; thumb?: Blob;
}

/** Category with live counts per sub-category (ponds on the summary and sorting screens). */
export interface Pond { id: CategoryId; name: string; color: string; items: { name: string; count: number }[] }
export const pondsOf = (items: Item[]): Pond[] => categories.map((c) => ({
  id: c.id, name: c.name, color: c.color,
  items: c.subs.map((s) => ({ name: s.name, count: items.filter((m) => m.cat === c.id && m.sub === s.name).length })),
}));
export const total = (p: Pond) => p.items.reduce((s, i) => s + i.count, 0);
export const fmt = (n: number) => n.toLocaleString('tr-TR');
export const colorOf = (cat: CategoryId | null) => categories.find((c) => c.id === cat)?.color ?? 'var(--kincha)';
