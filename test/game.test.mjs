// Testy logiki: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  randInt, dealRoles, maxImpostors, validatePlayerName, pickWord, checkCanStart,
  impostorInfo, parseBulk, exportData, validateImport, mergeCategories, eligibleCategories,
} from '../js/game.js';
import { BUILTIN_CATEGORIES } from '../js/words.js';

const clone = (x) => JSON.parse(JSON.stringify(x));

// Test chi-kwadrat: czy rozkład jest zgodny z równomiernym (próg ~ p=0.001).
function chiOk(counts, expected) {
  const chi = counts.reduce((a, c) => a + (c - expected) ** 2 / expected, 0);
  const df = counts.length - 1;
  const crit = df + 3.1 * Math.sqrt(2 * df) + 6; // przybliżenie, z dużym zapasem
  return { ok: chi < crit, chi, crit };
}

test('baza słów: 8 kategorii po 30 słów, każde z podpowiedzią, bez powtórzeń', () => {
  assert.equal(BUILTIN_CATEGORIES.length, 8);
  for (const c of BUILTIN_CATEGORIES) {
    assert.equal(c.words.length, 30, c.name);
    const seen = new Set();
    for (const w of c.words) {
      assert.ok(w.w && w.h, `${c.name}: ${w.w}`);
      assert.ok(!w.h.toLowerCase().includes(w.w.toLowerCase()), `podpowiedź zdradza słowo: ${w.w}`);
      assert.ok(!seen.has(w.w.toLowerCase()), `powtórzone: ${w.w}`);
      seen.add(w.w.toLowerCase());
    }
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
  for (let i = 0; i < 2000; i++) {
    const p = pickWord(cats, st, used);
    used = p.used;
    hits.set(p.category.id, (hits.get(p.category.id) || 0) + 1);
  }
  assert.equal(hits.size, 8);
  for (const v of hits.values()) assert.ok(v > 150, 'każda kategoria pojawia się często');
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
  let used = [];
  for (let cycle = 0; cycle < 3; cycle++) {
    const seen = new Set();
    for (let i = 0; i < 60; i++) {
      const p = pickWord(cats, st, used);
      used = p.used;
      const k = p.category.id + p.word.w;
      assert.ok(!seen.has(k), `powtórka przed wyczerpaniem: ${k} (cykl ${cycle}, runda ${i})`);
      seen.add(k);
    }
    assert.equal(seen.size, 60);
  }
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
