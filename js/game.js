// Czysta logika gry: losowanie, walidacja, import. Bez dostępu do DOM,
// dzięki czemu da się ją testować w Node (test/game.test.mjs).

export const MIN_PLAYERS = 3;
export const MAX_NAME = 20;
export const MAX_WORD = 40;
export const MAX_HINT = 60;
export const MAX_CATEGORY = 30;

/** Losowa liczba całkowita 0..n-1, równomiernie (crypto + odrzucanie). */
export function randInt(n) {
  if (!(n >= 1)) throw new Error('randInt: n musi być >= 1');
  const c = globalThis.crypto;
  if (!c || !c.getRandomValues) return Math.floor(Math.random() * n);
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do { c.getRandomValues(buf); } while (buf[0] >= limit);
  return buf[0] % n;
}

/** Tasowanie Fishera-Yatesa (zwraca nową tablicę). */
export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Impostorów musi być mniej niż pozostałych graczy. */
export function maxImpostors(playerCount) {
  return Math.max(0, Math.floor((playerCount - 1) / 2));
}

export const norm = (s) => String(s).trim().replace(/\s+/g, ' ');
export const key = (s) => norm(s).toLocaleLowerCase('pl');

/** Zwraca komunikat błędu albo null, gdy imię jest poprawne. */
export function validatePlayerName(name, players) {
  const n = norm(name);
  if (!n) return 'Wpisz imię gracza.';
  if (n.length > MAX_NAME) return `Imię może mieć najwyżej ${MAX_NAME} znaków.`;
  if (players.some((p) => key(p) === key(n))) return `Gracz „${n}” już jest na liście.`;
  return null;
}

/** Kategorie, z których można losować przy danych ustawieniach (tylko niepuste). */
export function eligibleCategories(categories, settings) {
  const nonEmpty = categories.filter((c) => c.words.length > 0);
  if (settings.catMode === 'selected') {
    const sel = new Set(settings.selected || []);
    return nonEmpty.filter((c) => sel.has(c.id));
  }
  return nonEmpty;
}

export const usedKey = (catId, word) => `${catId}|${key(word)}`;

/**
 * Losuje kategorię (równomiernie spośród tych, które mają jeszcze niewykorzystane słowa),
 * a potem słowo z niej. Gdy pula się wyczerpie, zaczyna od nowa.
 * Zwraca { category, word, used } (used = nowa lista wykorzystanych kluczy) albo null.
 */
export function pickWord(categories, settings, used = []) {
  const cats = eligibleCategories(categories, settings);
  if (cats.length === 0) return null;
  let usedSet = new Set(used);
  const fresh = (c) => c.words.filter((w) => !usedSet.has(usedKey(c.id, w.w)));
  let withFresh = cats.filter((c) => fresh(c).length > 0);
  if (withFresh.length === 0) {
    // Pula z tych kategorii wyczerpana: zapominamy tylko ich słowa.
    const poolIds = new Set(cats.map((c) => c.id));
    usedSet = new Set([...usedSet].filter((k) => !poolIds.has(k.split('|')[0])));
    withFresh = cats;
  }
  const category = withFresh[randInt(withFresh.length)];
  const options = fresh(category);
  const word = options[randInt(options.length)];
  usedSet.add(usedKey(category.id, word.w));
  return { category, word, used: [...usedSet] };
}

/** Losuje impostorów i osobę zaczynającą rozmowę. */
export function dealRoles(playerCount, impostorCount) {
  const impostors = shuffle([...Array(playerCount).keys()]).slice(0, impostorCount).sort((a, b) => a - b);
  const starter = randInt(playerCount);
  return { impostors, starter };
}

/** Sprawdza, czy można zacząć rundę. Zwraca komunikat błędu albo null. */
export function checkCanStart(players, settings, categories) {
  if (players.length < MIN_PLAYERS) return `Potrzeba co najmniej ${MIN_PLAYERS} graczy (teraz: ${players.length}).`;
  const k = settings.impostors;
  const max = maxImpostors(players.length);
  if (k < 1) return 'Musi być co najmniej jeden impostor.';
  if (k > max) return `Przy ${players.length} graczach może być najwyżej ${max} ${max === 1 ? 'impostor' : 'impostorów'} – impostorów musi być mniej niż pozostałych graczy.`;
  if (settings.catMode === 'selected') {
    const sel = categories.filter((c) => (settings.selected || []).includes(c.id));
    if (sel.length === 0) return 'Zaznacz w ustawieniach co najmniej jedną kategorię albo wybierz tryb „Losowo”.';
    if (sel.every((c) => c.words.length === 0)) return 'Zaznaczone kategorie są puste. Dodaj do nich słowa albo zaznacz inne kategorie.';
  } else if (categories.every((c) => c.words.length === 0)) {
    return 'Wszystkie kategorie są puste. Dodaj słowa w „Słowa i kategorie”.';
  }
  return null;
}

/** Co zobaczy impostor przy danym trybie. */
export function impostorInfo(mode, categoryName, hint) {
  if (mode === 'category') return { label: 'Kategoria', text: categoryName };
  if (mode === 'hint') {
    if (hint) return { label: 'Podpowiedź', text: hint };
    return { label: 'Kategoria', text: categoryName };
  }
  return null;
}

/**
 * Wklejona lista: jedno słowo w wierszu, opcjonalnie podpowiedź po średniku
 * (np. „Pies; Spacer”). Zwraca { words, errors }.
 */
export function parseBulk(text) {
  const words = [];
  const errors = [];
  String(text).split(/\r?\n/).forEach((line, i) => {
    const raw = line.trim();
    if (!raw) return;
    const idx = raw.search(/[;|]/);
    const w = norm(idx >= 0 ? raw.slice(0, idx) : raw);
    const h = idx >= 0 ? norm(raw.slice(idx + 1)) : '';
    if (!w) { errors.push(`Wiersz ${i + 1}: brak słowa.`); return; }
    if (w.length > MAX_WORD) { errors.push(`Wiersz ${i + 1}: słowo jest za długie.`); return; }
    words.push({ w, h: h.slice(0, MAX_HINT) });
  });
  return { words, errors };
}

/** Dodaje słowa do kategorii, pomijając duplikaty. Zwraca liczbę dodanych. */
export function addWords(category, words) {
  const have = new Set(category.words.map((x) => key(x.w)));
  let added = 0;
  for (const { w, h } of words) {
    const k = key(w);
    if (!k || have.has(k)) continue;
    have.add(k);
    category.words.push(h ? { w: norm(w), h: norm(h) } : { w: norm(w) });
    added++;
  }
  return added;
}

export const EXPORT_APP = 'impostor-slowa';

export function exportData(categories) {
  return {
    app: EXPORT_APP,
    version: 1,
    exported: new Date().toISOString(),
    categories: categories.map((c) => ({
      name: c.name,
      words: c.words.map((x) => (x.h ? { w: x.w, h: x.h } : { w: x.w })),
    })),
  };
}

/**
 * Sprawdza dane importu. Niczego nie zmienia.
 * Zwraca { categories } (oczyszczone) albo { error }.
 */
export function validateImport(text) {
  let data;
  try {
    data = JSON.parse(String(text).replace(/^\uFEFF/, ''));
  } catch {
    return { error: 'To nie jest poprawny plik eksportu (błędny format JSON).' };
  }
  if (!data || typeof data !== 'object' || data.app !== EXPORT_APP || !Array.isArray(data.categories)) {
    return { error: 'Ten plik nie pochodzi z eksportu słów gry Impostor.' };
  }
  const out = [];
  const names = new Set();
  for (const [i, c] of data.categories.entries()) {
    if (!c || typeof c.name !== 'string' || !norm(c.name)) return { error: `Kategoria nr ${i + 1} nie ma nazwy.` };
    const name = norm(c.name).slice(0, MAX_CATEGORY);
    if (names.has(key(name))) return { error: `Kategoria „${name}” występuje dwa razy.` };
    names.add(key(name));
    if (!Array.isArray(c.words)) return { error: `Kategoria „${name}” ma błędną listę słów.` };
    const cat = { name, words: [] };
    for (const x of c.words) {
      if (!x || typeof x.w !== 'string' || !norm(x.w)) return { error: `W kategorii „${name}” jest puste lub błędne słowo.` };
      if (x.h != null && typeof x.h !== 'string') return { error: `W kategorii „${name}” jest błędna podpowiedź.` };
    }
    addWords(cat, c.words.map((x) => ({ w: norm(x.w).slice(0, MAX_WORD), h: x.h ? norm(x.h).slice(0, MAX_HINT) : '' })));
    out.push(cat);
  }
  return { categories: out };
}

export function newId() {
  return 'c' + Date.now().toString(36) + randInt(1e6).toString(36);
}

/**
 * Łączy zaimportowane kategorie z obecnymi.
 * mode 'replace' – baza = dokładnie to, co w pliku; 'merge' – dopisuje brakujące kategorie i słowa.
 * Zwraca nową tablicę kategorii (obecnej nie modyfikuje).
 */
export function mergeCategories(current, incoming, mode) {
  const result = mode === 'replace' ? [] : current.map((c) => ({ ...c, words: c.words.map((w) => ({ ...w })) }));
  for (const inc of incoming) {
    let target = result.find((c) => key(c.name) === key(inc.name));
    if (!target) {
      const old = current.find((c) => key(c.name) === key(inc.name));
      target = { id: old ? old.id : newId(), name: inc.name, words: [] };
      result.push(target);
    }
    addWords(target, inc.words);
  }
  return result;
}
