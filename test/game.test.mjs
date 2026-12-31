// Testy logiki: node --test test/game.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  randInt, dealRoles, maxImpostors, validatePlayerName, pickWord, checkCanStart,
  impostorInfo, parseBulk, exportData, validateImport, mergeCategories, eligibleCategories,
  upgradeBuiltin, restoreBuiltin, usedKey, isAdult, key, MAX_WORD, MAX_HINT, MAX_CATEGORY,
} from '../js/game.js';
import { BUILTIN_CATEGORIES, BASE_VERSION } from '../js/words.js';
import { LEGACY_V1 } from '../js/words-v1.js';

const clone = (x) => JSON.parse(JSON.stringify(x));

// Test chi-kwadrat: czy rozkład jest zgodny z równomiernym (próg ~ p=0.001).
function chiOk(counts, expected) {
  const chi = counts.reduce((a, c) => a + (c - expected) ** 2 / expected, 0);
  const df = counts.length - 1;
  const crit = df + 3.1 * Math.sqrt(2 * df) + 6; // przybliżenie, z dużym zapasem
  return { ok: chi < crit, chi, crit };
}

test('baza słów: co najmniej 15 kategorii, każde słowo z podpowiedzią, bez powtórzeń', () => {
  assert.ok(BUILTIN_CATEGORIES.length >= 15);
  const ids = new Set(BUILTIN_CATEGORIES.map((c) => c.id));
  assert.equal(ids.size, BUILTIN_CATEGORIES.length, 'id kategorii są unikalne');
  const wordCat = new Map();
  for (const c of BUILTIN_CATEGORIES) {
    assert.ok(c.words.length >= 30, `${c.name}: ${c.words.length} słów`);
    assert.ok(c.name.length <= MAX_CATEGORY, c.name);
    const words = new Set(c.words.map((w) => key(w.w)));
    assert.equal(words.size, c.words.length, `${c.name}: powtórzone słowo`);
    for (const w of c.words) {
      assert.ok(w.w && w.h, `${c.name}: ${w.w}`);
      assert.ok(w.w.length <= MAX_WORD && w.h.length <= MAX_HINT, `za długie: ${w.w}`);
      assert.ok(!key(w.h).includes(key(w.w)), `podpowiedź zdradza słowo: ${w.w} / ${w.h}`);
      assert.ok(!words.has(key(w.h)), `podpowiedź to inne słowo z tej kategorii: ${w.w} / ${w.h}`);
      assert.ok(!wordCat.has(key(w.w)), `słowo w dwóch kategoriach: ${w.w}`);
      wordCat.set(key(w.w), c.id);
    }
  }
  // Kategorię 18+ da się pominąć w ustawieniach.
  assert.ok(BUILTIN_CATEGORIES.some(isAdult));
});

test('stara baza (v1) jest kompletna, a nowa zawiera wszystkie jej słowa', () => {
  assert.equal(LEGACY_V1.length, 8);
  for (const lc of LEGACY_V1) {
    assert.equal(lc.words.length, 30, lc.name);
    const bc = BUILTIN_CATEGORIES.find((c) => c.id === lc.id);
    assert.ok(bc, `brak kategorii ${lc.id}`);
    for (const w of lc.words) assert.ok(bc.words.some((x) => key(x.w) === key(w.w)), `zniknęło: ${w.w}`);
  }
});

test('randInt jest równomierny', () => {
  const n = 7, N = 70000, counts = Array(n).fill(0);
  for (let i = 0; i < N; i++) counts[randInt(n)]++;
  const r = chiOk(counts, N / n);
  assert.ok(r.ok, JSON.stringify(r));
});

for (const [players, k] of [[3, 1], [5, 2], [10, 1], [10, 3], [10, 4]]) {
  test(`impostor i osoba zaczynająca losowani równomiernie (${players} graczy, ${k} imp.)`, () => {
    const N = 30000;
    const imp = Array(players).fill(0), start = Array(players).fill(0);
    for (let i = 0; i < N; i++) {
      const r = dealRoles(players, k);
      assert.equal(r.impostors.length, k);
      assert.equal(new Set(r.impostors).size, k);
      r.impostors.forEach((x) => imp[x]++);
      start[r.starter]++;
    }
    const a = chiOk(imp, (N * k) / players);
    const b = chiOk(start, N / players);
    assert.ok(a.ok, 'impostorzy ' + JSON.stringify({ imp, ...a }));
    assert.ok(b.ok, 'zaczynający ' + JSON.stringify({ start, ...b }));
  });
}

test('limit impostorów: mniej niż pozostałych graczy', () => {
  assert.equal(maxImpostors(3), 1);
  assert.equal(maxImpostors(4), 1);
  assert.equal(maxImpostors(5), 2);
  assert.equal(maxImpostors(10), 4);
  for (let n = 3; n <= 20; n++) assert.ok(maxImpostors(n) < n - maxImpostors(n));
  const cats = clone(BUILTIN_CATEGORIES);
  const base = { catMode: 'random', selected: [], impostorView: 'label' };
  assert.equal(checkCanStart(['a', 'b', 'c'], { ...base, impostors: 1 }, cats), null);
  assert.match(checkCanStart(['a', 'b', 'c'], { ...base, impostors: 2 }, cats), /najwyżej 1/);
  assert.match(checkCanStart(['a', 'b'], { ...base, impostors: 1 }, cats), /co najmniej 3/);
});

test('walidacja imion', () => {
  assert.match(validatePlayerName('   ', []), /Wpisz/);
  assert.match(validatePlayerName('kuba', ['Kuba']), /już jest/);
  assert.match(validatePlayerName(' KUBA ', ['Kuba']), /już jest/);
  assert.equal(validatePlayerName('Ola', ['Kuba']), null);
});

test('tryb „Losowo” korzysta z różnych kategorii', () => {
  const cats = clone(BUILTIN_CATEGORIES);
  const st = { catMode: 'random', selected: [] };
  let used = [];
  const hits = new Map();
  for (let i = 0; i < 3000; i++) {
    const p = pickWord(cats, st, used);
    used = p.used;
    hits.set(p.category.id, (hits.get(p.category.id) || 0) + 1);
  }
  assert.equal(hits.size, cats.length);
  for (const v of hits.values()) assert.ok(v > 100, 'każda kategoria pojawia się często');
});

test('„Bez kategorii 18+” pomija je tylko w trybie „Losowo”', () => {
  const cats = clone(BUILTIN_CATEGORIES);
  const adult = cats.filter(isAdult).map((c) => c.id);
  assert.ok(adult.length >= 1);
  const st = { catMode: 'random', selected: [], skipAdult: true, impostors: 1 };
  assert.ok(eligibleCategories(cats, st).every((c) => !isAdult(c)));
  let used = [];
  for (let i = 0; i < 1500; i++) {
    const p = pickWord(cats, st, used);
    used = p.used;
    assert.ok(!adult.includes(p.category.id), 'wylosowano kategorię 18+');
  }
  // Bez tego ustawienia kategoria 18+ jest w puli.
  assert.ok(eligibleCategories(cats, { catMode: 'random' }).some(isAdult));
  // W trybie „Wybrane” decyduje zaznaczenie.
  assert.deepEqual(eligibleCategories(cats, { catMode: 'selected', selected: adult, skipAdult: true }).map((c) => c.id), adult);
  // Same kategorie 18+ mają słowa -> czytelny komunikat.
  const onlyAdult = cats.map((c) => (isAdult(c) ? c : { ...c, words: [] }));
  assert.match(checkCanStart(['a', 'b', 'c'], st, onlyAdult), /18\+/);
  assert.equal(checkCanStart(['a', 'b', 'c'], { ...st, skipAdult: false }, onlyAdult), null);
});

test('tryb „Wybrane” nigdy nie wychodzi poza zaznaczone', () => {
  const cats = clone(BUILTIN_CATEGORIES);
  const st = { catMode: 'selected', selected: ['zwierzeta', 'jedzenie'] };
  let used = [];
  const ids = new Set();
  for (let i = 0; i < 1000; i++) {
    const p = pickWord(cats, st, used);
    used = p.used;
    ids.add(p.category.id);
  }
  assert.deepEqual([...ids].sort(), ['jedzenie', 'zwierzeta']);
});

test('słowa nie powtarzają się, dopóki pula się nie wyczerpie', () => {
  const cats = clone(BUILTIN_CATEGORIES);
  const st = { catMode: 'selected', selected: ['zwierzeta', 'sport'] };
  const pool = cats.filter((c) => st.selected.includes(c.id)).reduce((a, c) => a + c.words.length, 0);
  let used = [];
  for (let cycle = 0; cycle < 3; cycle++) {
    const seen = new Set();
    for (let i = 0; i < pool; i++) {
      const p = pickWord(cats, st, used);
      used = p.used;
      const k = p.category.id + p.word.w;
      assert.ok(!seen.has(k), `powtórka przed wyczerpaniem: ${k} (cykl ${cycle}, runda ${i})`);
      seen.add(k);
    }
    assert.equal(seen.size, pool);
  }
});

test('„Nie znam hasła”: nowe losowanie nie zwraca pominiętego hasła', () => {
  const cats = [{ id: 'a', name: 'A', words: [{ w: 'Jeden' }, { w: 'Dwa' }, { w: 'Trzy' }] }];
  const st = { catMode: 'random' };
  const avoid = usedKey('a', 'Jeden');
  for (let i = 0; i < 200; i++) {
    // Świeża pula, pula w połowie i pula wyczerpana.
    for (const used of [[], [avoid], [avoid, usedKey('a', 'Dwa'), usedKey('a', 'Trzy')]]) {
      const p = pickWord(cats, st, used, avoid);
      assert.notEqual(p.word.w, 'Jeden');
      assert.ok(p.used.includes(avoid), 'pominięte hasło liczy się jako wykorzystane');
    }
  }
  // Po wyczerpaniu puli pominięte hasło nie wraca w pierwszym losowaniu nowej puli.
  const p = pickWord(cats, st, [avoid, usedKey('a', 'Dwa'), usedKey('a', 'Trzy')], avoid);
  const next = pickWord(cats, st, p.used);
  assert.notEqual(next.word.w, 'Jeden');
  // Jedyne słowo w puli: nie ma czego wylosować.
  assert.equal(pickWord([{ id: 'x', name: 'X', words: [{ w: 'Solo' }] }], st, [], usedKey('x', 'Solo')), null);
});

test('pusta kategoria nie jest używana i daje czytelny komunikat', () => {
  const cats = [{ id: 'a', name: 'Pusta', words: [] }, { id: 'b', name: 'Pełna', words: [{ w: 'X' }] }];
  const players = ['a', 'b', 'c'];
  assert.match(checkCanStart(players, { catMode: 'selected', selected: ['a'], impostors: 1 }, cats), /puste/);
  assert.match(checkCanStart(players, { catMode: 'selected', selected: [], impostors: 1 }, cats), /Zaznacz/);
  assert.equal(eligibleCategories(cats, { catMode: 'random' }).length, 1);
  for (let i = 0; i < 50; i++) assert.equal(pickWord(cats, { catMode: 'random' }, []).category.id, 'b');
});

test('widok impostora: trzy warianty, także dla słowa bez podpowiedzi', () => {
  assert.equal(impostorInfo('label', 'Zwierzęta', 'Spacer'), null);
  assert.deepEqual(impostorInfo('category', 'Zwierzęta', 'Spacer'), { label: 'Kategoria', text: 'Zwierzęta' });
  assert.deepEqual(impostorInfo('hint', 'Zwierzęta', 'Spacer'), { label: 'Podpowiedź', text: 'Spacer' });
  assert.deepEqual(impostorInfo('hint', 'Moje', ''), { label: 'Kategoria', text: 'Moje' });
});

test('wklejanie listy słów', () => {
  const { words, errors } = parseBulk('Pies; Spacer\n\n  Kot  \nChomik|Kołowrotek\n; sama podpowiedź');
  assert.deepEqual(words, [{ w: 'Pies', h: 'Spacer' }, { w: 'Kot', h: '' }, { w: 'Chomik', h: 'Kołowrotek' }]);
  assert.equal(errors.length, 1);
});

test('eksport i import odtwarzają te same słowa', () => {
  const cats = clone(BUILTIN_CATEGORIES);
  cats.push({ id: 'x', name: 'Moje', words: [{ w: 'Kubuś' }, { w: 'Ala', h: 'Kot' }] });
  const text = JSON.stringify(exportData(cats));
  const res = validateImport(text);
  assert.ok(!res.error, res.error);
  const restored = mergeCategories([], res.categories, 'replace');
  const strip = (cs) => cs.map((c) => ({ name: c.name, words: c.words.map((w) => ({ w: w.w, h: w.h || '' })) }));
  assert.deepEqual(strip(restored), strip(cats));
  // Dołączenie do tych samych danych nic nie dubluje.
  const merged = mergeCategories(cats, res.categories, 'merge');
  assert.deepEqual(strip(merged), strip(cats));
});

test('uszkodzony import nie zmienia danych', () => {
  const cats = clone(BUILTIN_CATEGORIES);
  const before = JSON.stringify(cats);
  for (const bad of ['', '{', 'null', '[]', '{"app":"inna","categories":[]}',
    '{"app":"impostor-slowa","categories":[{"name":"","words":[]}]}',
    '{"app":"impostor-slowa","categories":[{"name":"A","words":[{"w":5}]}]}',
    '{"app":"impostor-slowa","categories":[{"name":"A","words":"x"}]}',
    '{"app":"impostor-slowa","categories":[{"name":"A","words":[]},{"name":"a","words":[]}]}']) {
    const res = validateImport(bad);
    assert.ok(res.error, 'powinien być błąd dla: ' + bad);
  }
  assert.equal(JSON.stringify(cats), before);
});

// --- Aktualizacja gotowej bazy na telefonach z zapisanymi danymi ---

/** Zapis tak, jak zostawiła go wersja 1 gry: kopia starej bazy, bez znaczników. */
function v1State() {
  return {
    v: 1,
    players: ['Kuba'],
    settings: { catMode: 'random', selected: [], impostors: 1, impostorView: 'hint' },
    categories: clone(LEGACY_V1),
    used: ['zwierzeta|pies'],
    round: null,
  };
}
const find = (s, catId, w) => s.categories.find((c) => c.id === catId)?.words.find((x) => key(x.w) === key(w));
const builtinWord = (catId, w) => BUILTIN_CATEGORIES.find((c) => c.id === catId).words.find((x) => key(x.w) === key(w));

test('aktualizacja z wersji 1: nowe kategorie, nowe słowa i nowe podpowiedzi', () => {
  const s = v1State();
  assert.equal(upgradeBuiltin(s, BUILTIN_CATEGORIES, BASE_VERSION, LEGACY_V1), true);
  assert.equal(s.base, BASE_VERSION);
  assert.deepEqual(s.categories.map((c) => c.id), BUILTIN_CATEGORIES.map((c) => c.id));
  for (const bc of BUILTIN_CATEGORIES) {
    const c = s.categories.find((x) => x.id === bc.id);
    assert.deepEqual(c.words.map((w) => [w.w, w.h]).sort(), bc.words.map((w) => [w.w, w.h]).sort(), bc.name);
    assert.ok(c.words.every((w) => w.b === 1));
  }
  assert.equal(find(s, 'transport', 'Autobus').h, builtinWord('transport', 'Autobus').h);
  assert.notEqual(find(s, 'transport', 'Autobus').h, 'Przystanek');
  // Gracze, ustawienia i wykorzystane słowa zostają.
  assert.deepEqual(s.players, ['Kuba']);
  assert.equal(s.settings.impostorView, 'hint');
  assert.deepEqual(s.used, ['zwierzeta|pies']);
});

test('aktualizacja nie rusza zmian gracza', () => {
  const s = v1State();
  const zw = s.categories.find((c) => c.id === 'zwierzeta');
  zw.words.find((w) => w.w === 'Pies').h = 'Mój Burek';           // zmieniona podpowiedź
  zw.words = zw.words.filter((w) => w.w !== 'Kot');               // usunięte słowo
  zw.words.push({ w: 'Chomik' });                                 // własne słowo (też w nowej bazie)
  zw.words.push({ w: 'Alpaka', h: 'Peru' });                      // własne słowo spoza bazy
  zw.name = 'Zwierzaki';                                          // zmieniona nazwa
  s.categories = s.categories.filter((c) => c.id !== 'sport');    // usunięta kategoria
  s.categories.push({ id: 'moje', name: 'Postacie z filmów i bajek', words: [{ w: 'Ciocia Basia' }] });
  upgradeBuiltin(s, BUILTIN_CATEGORIES, BASE_VERSION, LEGACY_V1);
  assert.equal(find(s, 'zwierzeta', 'Pies').h, 'Mój Burek');
  assert.equal(find(s, 'zwierzeta', 'Pies').b, undefined);
  assert.equal(find(s, 'zwierzeta', 'Kot'), undefined, 'usunięte słowo nie wraca');
  assert.deepEqual(find(s, 'zwierzeta', 'Chomik'), { w: 'Chomik' }, 'własne słowo bez zmian');
  assert.deepEqual(find(s, 'zwierzeta', 'Alpaka'), { w: 'Alpaka', h: 'Peru' });
  assert.ok(find(s, 'zwierzeta', 'Leniwiec'), 'nowe słowo dopisane');
  assert.equal(s.categories.find((c) => c.id === 'zwierzeta').name, 'Zwierzaki');
  assert.ok(!s.categories.some((c) => c.id === 'sport'), 'usunięta kategoria nie wraca');
  // Własna kategoria o tej samej nazwie zostaje, gotowa dostaje inną nazwę.
  assert.deepEqual(s.categories.find((c) => c.id === 'moje').words, [{ w: 'Ciocia Basia' }]);
  assert.equal(s.categories.find((c) => c.id === 'postacie').name, 'Postacie z filmów i bajek (2)');
  // Druga aktualizacja do tej samej wersji niczego nie zmienia.
  const snap = JSON.stringify(s);
  assert.equal(upgradeBuiltin(s, BUILTIN_CATEGORIES, BASE_VERSION, LEGACY_V1), false);
  assert.equal(JSON.stringify(s), snap);
});

test('kolejna wersja bazy: poprawia i usuwa tylko niezmienione gotowe słowa', () => {
  const s = v1State();
  upgradeBuiltin(s, BUILTIN_CATEGORIES, BASE_VERSION, LEGACY_V1);
  const zw = s.categories.find((c) => c.id === 'zwierzeta');
  // Gracz zmienia podpowiedź (edytor zapisuje wtedy słowo bez znacznika).
  zw.words[zw.words.findIndex((w) => w.w === 'Lis')] = { w: 'Lis', h: 'Spryt' };
  zw.words = zw.words.filter((w) => w.w !== 'Bóbr');              // gracz usuwa słowo
  const next = clone(BUILTIN_CATEGORIES);
  const nz = next.find((c) => c.id === 'zwierzeta');
  nz.words.find((w) => w.w === 'Pies').h = 'Nowa podpowiedź';
  nz.words.find((w) => w.w === 'Lis').h = 'Inna podpowiedź';
  nz.words = nz.words.filter((w) => w.w !== 'Krowa');            // słowo znika z bazy
  nz.words.push({ w: 'Wydra', h: 'Rzeka' });                      // nowe słowo
  next.push({ id: 'nowa', name: 'Nowa kategoria', words: [{ w: 'Coś', h: 'Tam' }] });
  assert.equal(upgradeBuiltin(s, next, BASE_VERSION + 1, LEGACY_V1), true);
  assert.equal(find(s, 'zwierzeta', 'Pies').h, 'Nowa podpowiedź');
  assert.equal(find(s, 'zwierzeta', 'Lis').h, 'Spryt', 'zmiana gracza zostaje');
  assert.equal(find(s, 'zwierzeta', 'Krowa'), undefined, 'niezmienione słowo usunięte z bazy znika');
  assert.equal(find(s, 'zwierzeta', 'Bóbr'), undefined, 'usunięte przez gracza nie wraca');
  assert.ok(find(s, 'zwierzeta', 'Wydra'));
  assert.ok(s.categories.some((c) => c.id === 'nowa'));
});

test('nowa instalacja nie potrzebuje aktualizacji', () => {
  const s = {
    base: BASE_VERSION,
    categories: clone(BUILTIN_CATEGORIES).map((c) => ({ ...c, words: c.words.map((w) => ({ ...w, b: 1 })) })),
    seen: BUILTIN_CATEGORIES.flatMap((c) => c.words.map((w) => usedKey(c.id, w.w))),
    seenCats: BUILTIN_CATEGORIES.map((c) => c.id),
  };
  assert.equal(upgradeBuiltin(s, BUILTIN_CATEGORIES, BASE_VERSION, LEGACY_V1), false);
});

test('„Uzupełnij gotowe słowa” przywraca usunięte, nie rusza zmian gracza', () => {
  const s = v1State();
  upgradeBuiltin(s, BUILTIN_CATEGORIES, BASE_VERSION, LEGACY_V1);
  const zw = s.categories.find((c) => c.id === 'zwierzeta');
  zw.words = zw.words.filter((w) => w.w !== 'Kot');
  zw.words.find((w) => w.w === 'Pies').h = 'Mój Burek';
  delete zw.words.find((w) => w.w === 'Pies').b;
  const sport = s.categories.find((c) => c.id === 'sport');
  s.categories = s.categories.filter((c) => c.id !== 'sport');
  assert.equal(restoreBuiltin(s, BUILTIN_CATEGORIES), 1 + sport.words.length);
  assert.ok(find(s, 'zwierzeta', 'Kot'));
  assert.equal(find(s, 'zwierzeta', 'Pies').h, 'Mój Burek');
  assert.equal(s.categories.find((c) => c.id === 'sport').words.length, sport.words.length);
  assert.equal(restoreBuiltin(s, BUILTIN_CATEGORIES), 0);
});

test('eksport nie zawiera znaczników gotowej bazy', () => {
  const cats = [{ id: 'a', name: 'A', words: [{ w: 'X', h: 'Y', b: 1 }, { w: 'Z', b: 1 }] }];
  assert.deepEqual(exportData(cats).categories, [{ name: 'A', words: [{ w: 'X', h: 'Y' }, { w: 'Z' }] }]);
});
