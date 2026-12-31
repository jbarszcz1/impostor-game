// Zapis w localStorage. Jeden klucz, wersjonowany. Gotowa baza słów jest kopiowana
// do zapisu przy pierwszym uruchomieniu. Gdy nowa wersja gry ma nowszą bazę
// (BASE_VERSION), load() dopisuje nowe słowa i kategorie oraz poprawia podpowiedzi
// niezmienionych gotowych słów. Słów dodanych, zmienionych i usuniętych przez gracza
// aktualizacja nie rusza (zob. upgradeBuiltin w game.js).
import { BUILTIN_CATEGORIES, BASE_VERSION } from './words.js';
import { LEGACY_V1 } from './words-v1.js';
import { upgradeBuiltin, usedKey } from './game.js';

const KEY = 'impostor.dane.v1';

export function defaultState() {
  return {
    v: 1,
    base: BASE_VERSION,
    players: [],
    settings: { catMode: 'random', selected: [], impostors: 1, impostorView: 'category', skipAdult: false },
    categories: BUILTIN_CATEGORIES.map((c) => ({ id: c.id, name: c.name, words: c.words.map((w) => ({ ...w, b: 1 })) })),
    seen: BUILTIN_CATEGORIES.flatMap((c) => c.words.map((w) => usedKey(c.id, w.w))),
    seenCats: BUILTIN_CATEGORIES.map((c) => c.id),
    used: [],
    round: null,
  };
}

export function load() {
  const def = defaultState();
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { /* np. tryb prywatny */ }
  if (!raw) return def;
  let s;
  try {
    s = JSON.parse(raw);
  } catch {
    // Uszkodzony zapis: nie kasujemy go, tylko odkładamy kopię i startujemy od zera.
    try { localStorage.setItem(KEY + '.uszkodzony', raw); } catch { /* trudno */ }
    return def;
  }
  if (!s || typeof s !== 'object') return def;
  const own = Array.isArray(s.categories);
  const list = (x) => (Array.isArray(x) ? x : []);
  const state = {
    v: 1,
    // Zapis z wersji 1 nie ma pola base (0 = trzeba rozpoznać słowa po starej bazie).
    base: own ? (Number.isInteger(s.base) ? s.base : 0) : def.base,
    players: list(s.players).filter((p) => typeof p === 'string'),
    settings: { ...def.settings, ...(s.settings || {}) },
    categories: own ? s.categories : def.categories,
    seen: own ? list(s.seen) : def.seen,
    seenCats: own ? list(s.seenCats) : def.seenCats,
    used: list(s.used),
    round: s.round && typeof s.round === 'object' ? s.round : null,
  };
  // Aktualizacja na kopii: gdyby coś poszło nie tak, gra startuje na danych bez zmian.
  try {
    const up = JSON.parse(JSON.stringify(state));
    if (upgradeBuiltin(up, BUILTIN_CATEGORIES, BASE_VERSION, LEGACY_V1)) {
      save(up);
      return up;
    }
  } catch { /* zostają dane bez aktualizacji */ }
  return state;
}

let warned = false;
export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    if (!warned) { warned = true; alert('Nie udało się zapisać danych na telefonie (brak miejsca lub tryb prywatny).'); }
    return false;
  }
}

/** Prosi przeglądarkę, żeby nie czyściła danych przy braku miejsca. */
export function requestPersist() {
  try { navigator.storage?.persist?.(); } catch { /* nieobsługiwane */ }
}
