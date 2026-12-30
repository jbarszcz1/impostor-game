// Zapis w localStorage. Jeden klucz, wersjonowany. Gotowa baza słów jest kopiowana
// do zapisu tylko przy pierwszym uruchomieniu, więc aktualizacja gry nie nadpisuje
// słów użytkownika.
import { BUILTIN_CATEGORIES } from './words.js';

const KEY = 'impostor.dane.v1';

export function defaultState() {
  return {
    v: 1,
    players: [],
    settings: { catMode: 'random', selected: [], impostors: 1, impostorView: 'category' },
    categories: BUILTIN_CATEGORIES.map((c) => ({ id: c.id, name: c.name, words: c.words.map((w) => ({ ...w })) })),
    used: [],
    round: null,
  };
}

export function load() {
  const def = defaultState();
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { /* np. tryb prywatny */ }
  if (!raw) return def;
  try {
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return def;
    return {
      v: 1,
      players: Array.isArray(s.players) ? s.players.filter((p) => typeof p === 'string') : [],
      settings: { ...def.settings, ...(s.settings || {}) },
      categories: Array.isArray(s.categories) ? s.categories : def.categories,
      used: Array.isArray(s.used) ? s.used : [],
      round: s.round && typeof s.round === 'object' ? s.round : null,
    };
  } catch {
    // Uszkodzony zapis: nie kasujemy go, tylko odkładamy kopię i startujemy od zera.
    try { localStorage.setItem(KEY + '.uszkodzony', raw); } catch { /* trudno */ }
    return def;
  }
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
