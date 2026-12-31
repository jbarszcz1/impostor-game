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

/** Kategoria dla dorosłych: ma „18+” w nazwie (np. „Humor 18+”). */
export const isAdult = (category) => /18\+/.test(category.name);

/**
 * Kategorie, z których można losować przy danych ustawieniach (tylko niepuste).
 * W trybie „Losowo” z ustawieniem skipAdult pomija kategorie 18+.
 */
export function eligibleCategories(categories, settings) {
  const nonEmpty = categories.filter((c) => c.words.length > 0);
  if (settings.catMode === 'selected') {
    const sel = new Set(settings.selected || []);
    return nonEmpty.filter((c) => sel.has(c.id));
  }
  return settings.skipAdult ? nonEmpty.filter((c) => !isAdult(c)) : nonEmpty;
}

export const usedKey = (catId, word) => `${catId}|${key(word)}`;

/**
 * Losuje hasło. Każde nieużyte słowo z puli (kategorie z ustawień) ma tę samą szansę,
 * więc kategorie mieszają się równo przez całą pulę. (Gdyby najpierw losować kategorię,
 * małe kategorie szybko by się wyczerpały i pod koniec puli zostałyby tylko największe.)
 * Słowa nie powtarzają się, dopóki pula się nie wyczerpie. Potem gra zaczyna od nowa,
 * ale ostatnio użyta połowa puli jeszcze czeka: hasło wraca najwcześniej po tylu
 * losowaniach, ile wynosi połowa puli, więc nie padnie w dwóch kolejnych rundach.
 * `avoid` (klucz usedKey) to słowo, którego nie wolno wylosować, np. hasło, którego
 * ktoś nie znał.
 * Zwraca { category, word, used } albo null. `used` to nowa lista wykorzystanych
 * kluczy, od najstarszego do najnowszego (kolejność jest potrzebna po wyczerpaniu puli).
 */
export function pickWord(categories, settings, used = [], avoid = null) {
  const cats = eligibleCategories(categories, settings);
  if (cats.length === 0) return null;
  const poolIds = new Set(cats.map((c) => c.id));
  const inPool = (k) => poolIds.has(k.split('|')[0]);
  // Pominięte hasło liczy się jako wykorzystane, więc nie wróci od razu.
  let usedSet = new Set(used);
  if (avoid) usedSet.add(avoid);
  const freshWords = () => cats.flatMap((c) => c.words
    .filter((w) => !usedSet.has(usedKey(c.id, w.w)))
    .map((w) => ({ category: c, word: w })));
  let options = freshWords();
  if (options.length === 0) {
    // Pula wyczerpana: zaczynamy od nowa, ale najnowsza połowa puli jeszcze czeka.
    const poolSize = cats.reduce((a, c) => a + c.words.length, 0);
    const keep = Math.floor(poolSize / 2);
    const recent = keep > 0 ? [...usedSet].filter(inPool).slice(-keep) : [];
    usedSet = new Set([...[...usedSet].filter((k) => !inPool(k)), ...recent]);
    if (avoid) usedSet.add(avoid);
    options = freshWords();
    if (options.length === 0) return null; // w puli jest tylko słowo, którego unikamy
  }
  const { category, word } = options[randInt(options.length)];
  usedSet.add(usedKey(category.id, word.w));
  return { category, word, used: [...usedSet] };
}

/**
 * Losuje impostorów i osobę zaczynającą rozmowę. Każde rozdanie jest niezależne:
 * nie zależy od poprzednich rund, więc poprzedni impostor ma taką samą szansę jak
 * inni, a zaczynać może każdy, także impostor.
 */
export function dealRoles(playerCount, impostorCount) {
  const impostors = shuffle([...Array(playerCount).keys()]).slice(0, impostorCount).sort((a, b) => a - b);
  const starter = randInt(playerCount);
  return { impostors, starter };
}

/** Rozdanie z nowym hasłem: wspólna część nowej rundy i „Nie znam hasła”. */
function dealt(pick, playerCount, impostorCount) {
  const { impostors, starter } = dealRoles(playerCount, impostorCount);
  return {
    impostors,
    starter,
    word: pick.word.w,
    hint: pick.word.h || '',
    category: pick.category.name,
    catId: pick.category.id,
    idx: 0,
    phase: 'pass',
  };
}

/**
 * Nowa runda: hasło, role i osoba zaczynająca.
 * Zwraca { round, used } (used = nowa lista wykorzystanych słów) albo null.
 */
export function newRound(players, settings, categories, used) {
  const pick = pickWord(categories, settings, used);
  if (!pick) return null;
  return {
    used: pick.used,
    round: { players: [...players], view: settings.impostorView, ...dealt(pick, players.length, settings.impostors) },
  };
}

/**
 * „Nie znam hasła”: inne hasło, nowe role i nowa osoba zaczynająca, tak jak w nowej
 * rundzie. Role losujemy od nowa, więc to, kto stuknął przycisk, nic nie zdradza.
 * Zwraca { round, used } albo null, gdy nie ma innego hasła.
 */
export function redrawRound(round, settings, categories, used) {
  const catId = round.catId ?? categories.find((c) => c.name === round.category)?.id;
  const pick = pickWord(categories, settings, used, catId ? usedKey(catId, round.word) : null);
  if (!pick) return null;
  return {
    used: pick.used,
    round: { ...round, ...dealt(pick, round.players.length, round.impostors.length), redraws: (round.redraws || 0) + 1 },
  };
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
  } else if (eligibleCategories(categories, settings).length === 0) {
    return 'Słowa są tylko w kategoriach 18+. Wyłącz w ustawieniach „Bez kategorii 18+” albo dodaj słowa do innych kategorii.';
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

// ===================== GOTOWA BAZA SŁÓW: AKTUALIZACJE =====================
//
// W zapisie na telefonie słowo z gotowej bazy, którego gracz nie zmieniał, ma znacznik
// b: 1. Takiemu słowu nowa wersja gry może poprawić podpowiedź albo je usunąć.
// Słowa dodane lub zmienione przez gracza nie mają znacznika i zostają bez zmian.
// state.seen (klucze usedKey) i state.seenCats (id kategorii) pamiętają, co z gotowej
// bazy już kiedyś trafiło na telefon, więc słowo lub kategoria usunięta przez gracza
// nie wraca przy kolejnej aktualizacji. state.base to wersja ostatnio wgranej bazy.

const builtinCopy = (w) => (w.h ? { w: w.w, h: w.h, b: 1 } : { w: w.w, b: 1 });

/** Nazwa kategorii, której jeszcze nie ma (np. „Humor 18+ (2)”). */
function freeName(categories, name) {
  const taken = new Set(categories.map((c) => key(c.name)));
  if (!taken.has(key(name))) return name;
  for (let i = 2; ; i++) {
    const suffix = ` (${i})`;
    const n = name.slice(0, MAX_CATEGORY - suffix.length).trimEnd() + suffix;
    if (!taken.has(key(n))) return n;
  }
}

/**
 * Wgrywa nową wersję gotowej bazy do zapisanych danych (zmienia `state`).
 * `legacy` to baza z wersji 1: tamte zapisy nie mają znaczników, więc niezmienione
 * słowa rozpoznajemy po podpowiedzi z tamtej bazy.
 * Zwraca true, gdy coś zmieniono; ponowne wywołanie dla tej samej wersji nic nie robi.
 */
export function upgradeBuiltin(state, builtin, version, legacy = []) {
  if ((state.base || 0) >= version) return false;
  const seen = new Set(state.seen || []);
  const seenCats = new Set(state.seenCats || []);
  if (!state.base) {
    for (const lc of legacy) {
      seenCats.add(lc.id);
      const oldHint = new Map(lc.words.map((w) => [key(w.w), w.h || '']));
      for (const w of lc.words) seen.add(usedKey(lc.id, w.w));
      const c = state.categories.find((x) => x.id === lc.id);
      for (const w of c ? c.words : []) {
        if (oldHint.get(key(w.w)) === (w.h || '')) w.b = 1;
      }
    }
  }
  for (const bc of builtin) {
    let c = state.categories.find((x) => x.id === bc.id);
    if (!c) {
      // Kategoria usunięta przez gracza nie wraca; nowa kategoria trafia na koniec listy.
      if (seenCats.has(bc.id)) continue;
      c = { id: bc.id, name: freeName(state.categories, bc.name), words: [] };
      state.categories.push(c);
    }
    seenCats.add(bc.id);
    const fresh = new Map(bc.words.map((w) => [key(w.w), w]));
    // Niezmienione gotowe słowa: nowa podpowiedź albo usunięcie, gdy zniknęły z bazy.
    c.words = c.words.filter((w) => !w.b || fresh.has(key(w.w)));
    c.words = c.words.map((w) => (w.b ? builtinCopy(fresh.get(key(w.w))) : w));
    // Nowe słowa z bazy, których na tym telefonie jeszcze nigdy nie było.
    const have = new Set(c.words.map((w) => key(w.w)));
    for (const w of bc.words) {
      const k = usedKey(bc.id, w.w);
      if (!have.has(key(w.w)) && !seen.has(k)) {
        c.words.push(builtinCopy(w));
        have.add(key(w.w));
      }
      seen.add(k);
    }
  }
  state.seen = [...seen];
  state.seenCats = [...seenCats];
  state.base = version;
  return true;
}

/**
 * „Uzupełnij gotowe słowa”: dopisuje brakujące gotowe kategorie i słowa, także te
 * wcześniej usunięte. Słów zmienionych przez gracza nie rusza. Zmienia `state`,
 * zwraca liczbę dodanych słów.
 */
export function restoreBuiltin(state, builtin) {
  const seen = new Set(state.seen || []);
  const seenCats = new Set(state.seenCats || []);
  let added = 0;
  for (const bc of builtin) {
    let c = state.categories.find((x) => x.id === bc.id)
      || state.categories.find((x) => key(x.name) === key(bc.name));
    if (!c) {
      c = { id: bc.id, name: bc.name, words: [] };
      state.categories.push(c);
    }
    seenCats.add(bc.id);
    const have = new Set(c.words.map((w) => key(w.w)));
    for (const w of bc.words) {
      seen.add(usedKey(bc.id, w.w));
      if (have.has(key(w.w))) continue;
      c.words.push(builtinCopy(w));
      have.add(key(w.w));
      added++;
    }
  }
  state.seen = [...seen];
  state.seenCats = [...seenCats];
  return added;
}
