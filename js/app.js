import {
  MIN_PLAYERS, MAX_NAME, MAX_WORD, MAX_HINT, MAX_CATEGORY,
  norm, key, maxImpostors, validatePlayerName, checkCanStart, pickWord, dealRoles, usedKey,
  eligibleCategories, isAdult, impostorInfo, parseBulk, addWords, exportData, validateImport,
  mergeCategories, newId, restoreBuiltin,
} from './game.js';
import { BUILTIN_CATEGORIES } from './words.js';
import { load, save, requestPersist } from './storage.js';

const S = load();
const ui = {
  screen: 'setup',
  catId: null,
  msg: null,          // { text, kind: 'ok' | 'err' }
  playerError: '',
  startError: '',
  editWord: -1,
  confirmDeleteCat: false,
  pendingImport: null,
  exportText: '',
  focus: null,
};

// Po odświeżeniu wracamy do rundy, ale nigdy na odkrytą kartę.
if (S.round) ui.screen = S.round.phase === 'pass' ? 'pass' : S.round.phase;

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const persist = () => save(S);
const VIEW_LABEL = { label: 'Tylko napis „Impostor”', category: 'Kategorię słowa', hint: 'Podpowiedź do słowa' };
const plural = (n, one, few, many) => {
  if (n === 1) return one;
  const d = n % 10, t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
};

// --- Blokada przed przypadkowym podwójnym stuknięciem po zmianie ekranu ---
let lockUntil = 0;
let lastScreen = null;
const locked = () => Date.now() < lockUntil;

// --- Historia przeglądarki: przycisk „wstecz” nie wychodzi z rundy ---
let pushed = false;
function ensurePushed() {
  if (!pushed) { history.pushState({ impostor: 1 }, ''); pushed = true; }
}
window.addEventListener('popstate', () => {
  pushed = false;
  if (S.round) {
    // W trakcie rundy „wstecz” tylko zakrywa kartę.
    ensurePushed();
    if (ui.screen === 'reveal') ui.screen = 'pass';
    render();
    return;
  }
  if (ui.screen === 'category') { ui.screen = 'words'; ensurePushed(); }
  else ui.screen = 'setup';
  clearTransient();
  render();
});

function go(screen) {
  clearTransient();
  ui.screen = screen;
  if (screen !== 'setup') ensurePushed();
  render();
  window.scrollTo(0, 0);
}
function clearTransient() {
  ui.msg = null; ui.editWord = -1; ui.confirmDeleteCat = false; ui.pendingImport = null; ui.exportText = '';
  ui.playerError = ''; ui.startError = '';
}

// ===================== EKRANY =====================

function viewSetup() {
  const n = S.players.length;
  const st = S.settings;
  const max = maxImpostors(n);
  const catText = st.catMode === 'random'
    ? (st.skipAdult && S.categories.some(isAdult) ? 'Losowo, bez 18+' : 'Losowo ze wszystkich')
    : `Wybrane: ${S.categories.filter((c) => st.selected.includes(c.id)).map((c) => esc(c.name)).join(', ') || '<em>żadna</em>'}`;
  const impWarn = n >= MIN_PLAYERS && st.impostors > max ? ` <span class="warn">(za dużo – maks. ${max})</span>` : '';
  return `
  <header class="top">
    <h1 class="logo">IMPOSTOR</h1>
    <p class="tag">Kto z was nie zna słowa?</p>
  </header>
  <section class="panel">
    <h2>Gracze <span class="pill">${n}</span></h2>
    <form id="addPlayer" class="row" autocomplete="off">
      <input id="playerName" name="name" maxlength="${MAX_NAME}" placeholder="Imię gracza" enterkeyhint="done" autocapitalize="words" aria-label="Imię gracza">
      <button class="btn btn-add" type="submit">Dodaj</button>
    </form>
    ${ui.playerError ? `<p class="msg err" role="alert">${esc(ui.playerError)}</p>` : ''}
    ${n ? `<ol class="players">${S.players.map((p, i) => `
      <li><span class="pname">${esc(p)}</span><button class="icon-btn" data-act="removePlayer" data-i="${i}" aria-label="Usuń ${esc(p)}">✕</button></li>`).join('')}</ol>`
    : `<p class="hint">Dodaj co najmniej ${MIN_PLAYERS} osoby. Lista zostanie zapamiętana.</p>`}
    ${n > 0 && n < MIN_PLAYERS ? `<p class="hint">Brakuje jeszcze ${MIN_PLAYERS - n} ${plural(MIN_PLAYERS - n, 'gracza', 'graczy', 'graczy')}.</p>` : ''}
  </section>
  <section class="panel">
    <h2>Ustawienia</h2>
    <dl class="summary">
      <div><dt>Kategorie</dt><dd>${catText}</dd></div>
      <div><dt>Impostorzy</dt><dd>${st.impostors}${impWarn}</dd></div>
      <div><dt>Impostor widzi</dt><dd>${VIEW_LABEL[st.impostorView]}</dd></div>
    </dl>
    <div class="stack">
      <button class="btn btn-ghost" data-act="go" data-to="settings">Zmień ustawienia</button>
      <button class="btn btn-ghost" data-act="go" data-to="words">Słowa i kategorie</button>
    </div>
  </section>
  <div id="updateBanner" class="update" hidden>
    <span>Jest nowa wersja gry.</span><button class="btn btn-sm" data-act="applyUpdate">Odśwież</button>
  </div>
  <div class="bar">
    ${ui.startError ? `<p class="msg err" role="alert">${esc(ui.startError)}</p>` : ''}
    <button class="btn btn-primary btn-big" data-act="start">Rozpocznij grę</button>
  </div>`;
}

function viewSettings() {
  const st = S.settings;
  const n = S.players.length;
  const max = maxImpostors(n);
  const nonEmpty = eligibleCategories(S.categories, { catMode: 'random', skipAdult: st.skipAdult }).length;
  const hasAdult = S.categories.some(isAdult);
  const skippedWhat = [
    st.skipAdult && S.categories.some((c) => c.words.length && isAdult(c)) ? 'kategorie 18+' : '',
    S.categories.some((c) => !c.words.length) ? 'puste' : '',
  ].filter(Boolean).join(' i ');
  const cats = st.catMode === 'selected' ? `
    <p class="hint">Zaznacz kategorie, z których gra ma losować słowa.</p>
    <div class="checks">${S.categories.map((c) => {
      const empty = c.words.length === 0;
      return `<label class="check${empty ? ' disabled' : ''}">
        <input type="checkbox" data-cat="${esc(c.id)}" ${st.selected.includes(c.id) && !empty ? 'checked' : ''} ${empty ? 'disabled' : ''}>
        <span>${esc(c.name)}</span><small>${empty ? 'pusta – dodaj słowa, aby jej użyć' : `${c.words.length} ${plural(c.words.length, 'słowo', 'słowa', 'słów')}`}</small>
      </label>`;
    }).join('')}</div>`
    : `<p class="hint">W każdej rundzie gra losuje jedną z ${nonEmpty} ${plural(nonEmpty, 'kategorii', 'kategorii', 'kategorii')}${skippedWhat ? ` (${skippedWhat} są pomijane)` : ''}.</p>
    ${hasAdult ? `<div class="checks"><label class="check">
      <input type="checkbox" data-adult ${st.skipAdult ? 'checked' : ''}>
      <span>Bez kategorii 18+</span>
    </label></div>
    <p class="hint">Pomija kategorie z „18+” w nazwie, np. gdy grają dzieci.</p>` : ''}`;

  return `
  ${backHeader('Ustawienia', 'setup')}
  <section class="panel">
    <h2>Kategorie słów</h2>
    <div class="seg" role="radiogroup">
      <button role="radio" aria-checked="${st.catMode === 'random'}" class="${st.catMode === 'random' ? 'on' : ''}" data-act="catMode" data-v="random">Losowo</button>
      <button role="radio" aria-checked="${st.catMode === 'selected'}" class="${st.catMode === 'selected' ? 'on' : ''}" data-act="catMode" data-v="selected">Wybrane</button>
    </div>
    ${cats}
  </section>
  <section class="panel">
    <h2>Liczba impostorów</h2>
    <div class="stepper">
      <button class="btn step" data-act="imp" data-d="-1" ${st.impostors <= 1 ? 'disabled' : ''} aria-label="Mniej">−</button>
      <output class="stepval">${st.impostors}</output>
      <button class="btn step" data-act="imp" data-d="1" ${n >= MIN_PLAYERS && st.impostors >= max ? 'disabled' : ''} aria-label="Więcej">+</button>
    </div>
    <p class="hint">${n >= MIN_PLAYERS
      ? `Przy ${n} graczach można mieć najwyżej ${max} ${plural(max, 'impostora', 'impostorów', 'impostorów')}, bo musi ich być mniej niż pozostałych graczy.`
      : `Impostorów musi być mniej niż pozostałych graczy. Najpierw dodaj graczy.`}
      ${n >= MIN_PLAYERS && st.impostors > max ? `<br><span class="warn">Teraz ustawiono za dużo – zmniejsz liczbę.</span>` : ''}</p>
  </section>
  <section class="panel">
    <h2>Co widzi impostor</h2>
    <div class="radios">
      ${['label', 'category', 'hint'].map((v) => `
      <label class="radio${st.impostorView === v ? ' on' : ''}">
        <input type="radio" name="view" value="${v}" data-view ${st.impostorView === v ? 'checked' : ''}>
        <span><b>${VIEW_LABEL[v]}</b><small>${{
          label: 'Najtrudniej. Impostor nie wie nawet, z jakiej kategorii jest słowo.',
          category: 'Impostor zna kategorię, np. „Zwierzęta”.',
          hint: 'Impostor dostaje skojarzenie ze słowem. Gdy słowo nie ma podpowiedzi, zobaczy kategorię.',
        }[v]}</small></span>
      </label>`).join('')}
    </div>
  </section>
  <div class="bar"><button class="btn btn-primary btn-big" data-act="go" data-to="setup">Gotowe</button></div>`;
}

function backHeader(title, to) {
  return `<header class="subtop">
    <button class="back" data-act="go" data-to="${to}" aria-label="Wróć">‹</button>
    <h1>${esc(title)}</h1>
  </header>`;
}

function msgHtml() {
  return ui.msg ? `<p class="msg ${ui.msg.kind}" role="status">${esc(ui.msg.text)}</p>` : '';
}

function viewWords() {
  const total = S.categories.reduce((a, c) => a + c.words.length, 0);
  const pi = ui.pendingImport;
  return `
  ${backHeader('Słowa i kategorie', 'setup')}
  ${msgHtml()}
  ${pi ? `
  <section class="panel accent">
    <h2>Import</h2>
    <p>W pliku: ${pi.length} ${plural(pi.length, 'kategoria', 'kategorie', 'kategorii')}, ${pi.reduce((a, c) => a + c.words.length, 0)} słów.</p>
    <div class="stack">
      <button class="btn btn-primary" data-act="doImport" data-mode="merge">Dołącz do obecnych słów</button>
      <button class="btn btn-danger" data-act="doImport" data-mode="replace">Zastąp wszystkie obecne słowa</button>
      <button class="btn btn-ghost" data-act="cancelImport">Anuluj</button>
    </div>
  </section>` : ''}
  <section class="panel">
    <h2>Kategorie <span class="pill">${S.categories.length}</span></h2>
    <p class="hint">Razem ${total} ${plural(total, 'słowo', 'słowa', 'słów')}. Stuknij kategorię, aby edytować jej słowa.</p>
    <ul class="cats">${S.categories.map((c) => `
      <li><button class="cat" data-act="openCat" data-id="${esc(c.id)}">
        <span>${esc(c.name)}</span>
        <small class="${c.words.length ? '' : 'warn'}">${c.words.length ? `${c.words.length} ${plural(c.words.length, 'słowo', 'słowa', 'słów')}` : 'pusta'}</small>
      </button></li>`).join('')}
    </ul>
    <form id="addCat" class="row" autocomplete="off">
      <input id="catName" maxlength="${MAX_CATEGORY}" placeholder="Nazwa nowej kategorii" aria-label="Nazwa nowej kategorii" enterkeyhint="done">
      <button class="btn btn-add" type="submit">Dodaj</button>
    </form>
  </section>
  <section class="panel">
    <h2>Kopia zapasowa</h2>
    <p class="hint">Eksport zapisuje wszystkie kategorie i słowa (bez imion graczy). Import z uszkodzonego pliku niczego nie zmienia.</p>
    <div class="stack">
      <button class="btn btn-ghost" data-act="exportFile">Pobierz plik z eksportem</button>
      ${navigator.canShare ? '<button class="btn btn-ghost" data-act="shareFile">Udostępnij plik (np. do Plików lub Dysku)</button>' : ''}
      <button class="btn btn-ghost" data-act="exportText">Pokaż eksport jako tekst</button>
      ${ui.exportText ? `<textarea class="code" readonly rows="6" id="exportArea">${esc(ui.exportText)}</textarea>
        <button class="btn btn-sm" data-act="copyExport">Kopiuj tekst</button>` : ''}
      <label class="btn btn-ghost file-btn">Importuj z pliku<input type="file" id="importFile" accept=".json,application/json,text/plain"></label>
      <details>
        <summary>Importuj z wklejonego tekstu</summary>
        <textarea id="importText" rows="5" placeholder="Wklej tu tekst eksportu"></textarea>
        <button class="btn btn-sm" data-act="importText">Sprawdź i importuj</button>
      </details>
    </div>
  </section>
  <section class="panel">
    <h2>Gotowe słowa</h2>
    <p class="hint">Nowe gotowe słowa i kategorie dochodzą same po aktualizacji gry. Ten przycisk przywraca też te, które usunięto. Twoich słów nie rusza.</p>
    <button class="btn btn-ghost" data-act="restoreBuiltin">Uzupełnij gotowe słowa</button>
  </section>`;
}

function viewCategory() {
  const c = S.categories.find((x) => x.id === ui.catId);
  if (!c) { ui.screen = 'words'; return viewWords(); }
  return `
  ${backHeader(c.name, 'words')}
  ${msgHtml()}
  <section class="panel">
    <h2>Dodaj słowo</h2>
    <form id="addWord" class="form" autocomplete="off">
      <input id="wordW" maxlength="${MAX_WORD}" placeholder="Słowo" aria-label="Słowo" enterkeyhint="next">
      <input id="wordH" maxlength="${MAX_HINT}" placeholder="Podpowiedź (opcjonalnie)" aria-label="Podpowiedź" enterkeyhint="done">
      <button class="btn btn-primary" type="submit">Dodaj słowo</button>
    </form>
    <details>
      <summary>Wklej wiele słów naraz</summary>
      <p class="hint">Jedno słowo w wierszu. Podpowiedź możesz dopisać po średniku, np. <code>Pies; Spacer</code>. Powtórzone słowa zostaną pominięte.</p>
      <textarea id="bulk" rows="6" placeholder="Pies; Spacer&#10;Kot&#10;Chomik; Kołowrotek"></textarea>
      <button class="btn btn-sm" data-act="bulkAdd">Dodaj wszystkie</button>
    </details>
  </section>
  <section class="panel">
    <h2>Słowa <span class="pill">${c.words.length}</span></h2>
    ${c.words.length === 0 ? '<p class="hint warn">Kategoria jest pusta, więc nie da się jej użyć w grze. Dodaj co najmniej jedno słowo.</p>' : ''}
    <ul class="words">${c.words.map((w, i) => ui.editWord === i ? `
      <li class="editing"><form id="editWord" class="form" data-i="${i}" autocomplete="off">
        <input id="editW" maxlength="${MAX_WORD}" value="${esc(w.w)}" aria-label="Słowo">
        <input id="editH" maxlength="${MAX_HINT}" value="${esc(w.h || '')}" placeholder="Podpowiedź (opcjonalnie)" aria-label="Podpowiedź">
        <div class="row"><button class="btn btn-primary btn-sm" type="submit">Zapisz</button><button class="btn btn-ghost btn-sm" type="button" data-act="cancelEdit">Anuluj</button></div>
      </form></li>` : `
      <li><div class="wtext"><b>${esc(w.w)}</b><small>${w.h ? esc(w.h) : '<i>bez podpowiedzi</i>'}</small></div>
        <button class="icon-btn" data-act="editWord" data-i="${i}" aria-label="Edytuj ${esc(w.w)}">✎</button>
        <button class="icon-btn" data-act="delWord" data-i="${i}" aria-label="Usuń ${esc(w.w)}">✕</button></li>`).join('')}
    </ul>
  </section>
  <section class="panel">
    <h2>Kategoria</h2>
    <form id="renameCat" class="row" autocomplete="off">
      <input id="renameInput" maxlength="${MAX_CATEGORY}" value="${esc(c.name)}" aria-label="Nazwa kategorii">
      <button class="btn btn-add" type="submit">Zmień nazwę</button>
    </form>
    ${ui.confirmDeleteCat
      ? `<p class="warn">Usunąć kategorię „${esc(c.name)}” razem z ${c.words.length} ${plural(c.words.length, 'słowem', 'słowami', 'słowami')}?</p>
         <div class="row"><button class="btn btn-danger" data-act="delCat">Tak, usuń</button><button class="btn btn-ghost" data-act="cancelDelCat">Nie</button></div>`
      : '<button class="btn btn-ghost danger-text" data-act="askDelCat">Usuń kategorię</button>'}
  </section>`;
}

// --- Ekrany rundy ---

function gameTop(left) {
  return `<div class="gtop"><span class="gstep">${left}</span><button class="link" data-act="abort">Przerwij rundę</button></div>`;
}

function viewPass() {
  const r = S.round;
  const name = r.players[r.idx];
  return `<div class="game">
    ${gameTop(`Gracz ${r.idx + 1} z ${r.players.length}`)}
    <div class="center">
      ${r.redraws ? `<p class="redraw" role="status"><b>Nowe hasło!</b> Ktoś nie znał poprzedniego, więc gra wylosowała nowe hasło i nowe role. Każdy ogląda swoją kartę od nowa.</p>` : ''}
      <p class="lead">Podaj telefon:</p>
      <p class="bigname">${esc(name)}</p>
      <p class="sub">Tylko ${esc(name)} patrzy teraz na ekran.</p>
    </div>
    <div class="bar"><button class="btn btn-primary btn-big" data-act="iam">To ja – pokaż kartę</button></div>
  </div>`;
}

function viewReveal() {
  const r = S.round;
  const name = esc(r.players[r.idx]);
  // Imię na zakrytej karcie: gdy ktoś zapomni stuknąć „Gotowe”, następna osoba
  // widzi, że to nie jej karta, i nie odkryje jej przez pomyłkę.
  return `<div class="game">
    ${gameTop(`Gracz ${r.idx + 1} z ${r.players.length}`)}
    <div class="center">
      <div id="card" class="card" role="button" aria-label="Karta gracza ${name}. Przytrzymaj, aby zobaczyć rolę">
        <div class="card-cover">
          <small class="flabel">Karta gracza</small>
          <b class="cover-name">${name}</b>
          <span class="lock">●●●</span>
          <b>Przytrzymaj kartę</b>
          <small>Tylko jeśli to Ty. Puść, aby zakryć.</small>
        </div>
        <div class="card-face" id="face"></div>
      </div>
    </div>
    <div class="bar">
      <button class="btn btn-primary btn-big" id="doneBtn" data-act="done" disabled>Gotowe – podaj dalej</button>
      <button class="btn btn-ghost btn-sm btn-unknown" id="unknownBtn" data-act="unknown" disabled>Nie znam hasła</button>
      <p class="hint center-text" id="doneHint">Przyciski zadziałają, gdy obejrzysz swoją kartę.</p>
    </div>
  </div>`;
}

function roleFaceHtml() {
  const r = S.round;
  const isImp = r.impostors.includes(r.idx);
  // Obie wersje karty mają po cztery wiersze podobnej długości, więc z daleka wyglądają tak samo.
  if (!isImp) {
    return `<small class="flabel">Tajne słowo</small><b class="fbig">${esc(r.word)}</b><small class="fsub">Nie jesteś impostorem</small>
      <small class="fnote">Nie wiesz, co to? Puść kartę i stuknij „Nie znam hasła”.</small>`;
  }
  const info = impostorInfo(r.view, r.category, r.hint);
  return `<small class="flabel">Twoja rola</small><b class="fbig">Impostor</b><small class="fsub">${info ? `${info.label}: <b>${esc(info.text)}</b>` : 'Nie znasz słowa'}</small>
      <small class="fnote">Ty masz nie znać hasła – nie stukaj „Nie znam hasła”.</small>`;
}

function viewDiscuss() {
  const r = S.round;
  return `<div class="game">
    ${gameTop('Rozmowa')}
    <div class="center">
      <p class="lead">Wszyscy znają swoje role.</p>
      <p class="sub">Rozmowę zaczyna</p>
      <p class="bigname">${esc(r.players[r.starter])}</p>
      <p class="sub">Mówcie po kolei skojarzenia ze słowem i szukajcie impostora.</p>
    </div>
    <div class="bar">
      <button class="btn btn-reveal btn-big hold" id="holdBtn"><span class="fill"></span><span class="hl">Sprawdź, kto był impostorem</span><small id="holdHint">Przytrzymaj przez chwilę</small></button>
    </div>
  </div>`;
}

function viewResult() {
  const r = S.round;
  const imps = r.impostors.map((i) => r.players[i]);
  return `<div class="game">
    <div class="gtop"><span class="gstep">Wynik</span></div>
    <div class="center">
      <p class="lead">${imps.length > 1 ? 'Impostorami byli' : 'Impostorem był(a)'}</p>
      <ul class="impnames">${imps.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
      <div class="secret"><small>Tajne słowo</small><b>${esc(r.word)}</b><small>Kategoria: ${esc(r.category)}${r.hint ? ` · Podpowiedź: ${esc(r.hint)}` : ''}</small></div>
    </div>
    <div class="bar stack">
      <button class="btn btn-primary btn-big" data-act="newRound">Nowa runda</button>
      <button class="btn btn-ghost" data-act="toSetup">Gracze i ustawienia</button>
    </div>
  </div>`;
}

const VIEWS = {
  setup: viewSetup, settings: viewSettings, words: viewWords, category: viewCategory,
  pass: viewPass, reveal: viewReveal, discuss: viewDiscuss, result: viewResult,
};

function render() {
  if (['pass', 'reveal', 'discuss', 'result'].includes(ui.screen) && !S.round) ui.screen = 'setup';
  if (ui.screen !== lastScreen) {
    lockUntil = Date.now() + 500;
    lastScreen = ui.screen;
  }
  document.body.dataset.screen = ui.screen;
  app.innerHTML = VIEWS[ui.screen]();
  if (ui.screen === 'reveal') bindCard();
  if (ui.screen === 'discuss') bindHold();
  if (ui.screen === 'setup' && updateReady) showUpdateBanner();
  if (ui.focus) {
    const el = document.getElementById(ui.focus);
    ui.focus = null;
    el?.focus();
  }
}

// ===================== RUNDA =====================

function startRound() {
  const err = checkCanStart(S.players, S.settings, S.categories);
  if (err) { ui.startError = err; ui.screen = 'setup'; render(); return; }
  const pick = pickWord(S.categories, S.settings, S.used);
  const { impostors, starter } = dealRoles(S.players.length, S.settings.impostors);
  S.used = pick.used;
  S.round = {
    players: [...S.players],
    impostors,
    starter,
    word: pick.word.w,
    hint: pick.word.h || '',
    category: pick.category.name,
    catId: pick.category.id,
    view: S.settings.impostorView,
    idx: 0,
    phase: 'pass',
  };
  persist();
  clearTransient();
  ui.screen = 'pass';
  ensurePushed();
  render();
  window.scrollTo(0, 0);
}

/**
 * „Nie znam hasła”: nowe hasło (inne niż obecne), nowe role i nowa osoba zaczynająca.
 * Role losujemy od nowa, więc to, kto stuknął przycisk, nic nie zdradza.
 */
function redrawWord() {
  const r = S.round;
  const catId = r.catId ?? S.categories.find((c) => c.name === r.category)?.id;
  const pick = pickWord(S.categories, S.settings, S.used, catId ? usedKey(catId, r.word) : null);
  if (!pick) {
    alert('Nie ma innego hasła do wylosowania. Dodaj słowa albo zaznacz więcej kategorii.');
    return;
  }
  const { impostors, starter } = dealRoles(r.players.length, r.impostors.length);
  S.used = pick.used;
  S.round = {
    ...r,
    impostors,
    starter,
    word: pick.word.w,
    hint: pick.word.h || '',
    category: pick.category.name,
    catId: pick.category.id,
    idx: 0,
    phase: 'pass',
    redraws: (r.redraws || 0) + 1,
  };
  persist();
  ui.screen = 'pass';
  render();
  window.scrollTo(0, 0);
}

function bindCard() {
  const card = document.getElementById('card');
  const face = document.getElementById('face');
  let shown = false;
  const show = (e) => {
    e.preventDefault();
    if (locked() || shown) return;
    shown = true;
    face.innerHTML = roleFaceHtml();
    card.classList.add('shown');
    document.getElementById('doneBtn').disabled = false;
    document.getElementById('unknownBtn').disabled = false;
    document.getElementById('doneHint').textContent = 'Puść kartę i podaj telefon dalej.';
  };
  const hide = () => {
    shown = false;
    card.classList.remove('shown');
    face.innerHTML = '';
  };
  card.addEventListener('pointerdown', show);
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) card.addEventListener(ev, hide);
  card.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  card.addEventListener('contextmenu', (e) => e.preventDefault());
  // Klawiatura (np. w komputerze): przytrzymanie spacji.
  card.tabIndex = 0;
  card.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') show(e); });
  card.addEventListener('keyup', hide);
  card.addEventListener('blur', hide);
  hideCard = hide;
}
let hideCard = () => {};

function bindHold() {
  const btn = document.getElementById('holdBtn');
  const hint = document.getElementById('holdHint');
  const MS = 1200;
  let t = null;
  const start = (e) => {
    e.preventDefault();
    if (locked() || t) return;
    btn.classList.add('holding');
    hint.textContent = 'Trzymaj…';
    t = setTimeout(() => {
      t = null;
      S.round.phase = 'result';
      persist();
      ui.screen = 'result';
      render();
    }, MS);
  };
  const stop = () => {
    if (!t) return;
    clearTimeout(t);
    t = null;
    btn.classList.remove('holding');
    hint.textContent = 'Trzymaj dłużej – aż pasek się zapełni';
  };
  btn.style.setProperty('--hold', MS + 'ms');
  btn.addEventListener('pointerdown', start);
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, stop);
  btn.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') start(e); });
  btn.addEventListener('keyup', stop);
}

// Gdy gra znika z ekranu (przełączenie aplikacji, blokada), karta wraca do zakrytej.
function coverRole() {
  hideCard();
  if (ui.screen === 'reveal') { ui.screen = 'pass'; render(); }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') coverRole();
  else swReg?.update().catch(() => {});
});
window.addEventListener('pagehide', coverRole);
window.addEventListener('pageshow', (e) => { if (e.persisted) coverRole(); });

// ===================== AKCJE =====================

const actions = {
  go: (el) => go(el.dataset.to),
  removePlayer: (el) => {
    S.players.splice(Number(el.dataset.i), 1);
    persist();
    ui.playerError = ''; ui.startError = '';
    render();
  },
  start: startRound,
  catMode: (el) => {
    S.settings.catMode = el.dataset.v;
    persist(); render();
  },
  imp: (el) => {
    const max = Math.max(1, maxImpostors(S.players.length));
    const v = S.settings.impostors + Number(el.dataset.d);
    S.settings.impostors = Math.max(1, S.players.length >= MIN_PLAYERS ? Math.min(max, v) : Math.min(v, 9));
    persist(); render();
  },
  openCat: (el) => { ui.catId = el.dataset.id; go('category'); },
  editWord: (el) => { ui.editWord = Number(el.dataset.i); ui.msg = null; ui.focus = 'editW'; render(); },
  cancelEdit: () => { ui.editWord = -1; render(); },
  delWord: (el) => {
    const c = currentCat();
    const [w] = c.words.splice(Number(el.dataset.i), 1);
    persist();
    ui.editWord = -1;
    ui.msg = { kind: 'ok', text: `Usunięto „${w.w}”.` };
    render();
  },
  bulkAdd: () => {
    const c = currentCat();
    const { words, errors } = parseBulk(document.getElementById('bulk').value);
    if (!words.length) { ui.msg = { kind: 'err', text: errors[0] || 'Wklej co najmniej jedno słowo.' }; render(); return; }
    const added = addWords(c, words);
    persist();
    const skipped = words.length - added;
    ui.msg = { kind: 'ok', text: `Dodano ${added} ${plural(added, 'słowo', 'słowa', 'słów')}.${skipped ? ` Pominięto powtórzone: ${skipped}.` : ''}${errors.length ? ` Błędne wiersze: ${errors.length}.` : ''}` };
    render();
  },
  askDelCat: () => { ui.confirmDeleteCat = true; render(); },
  cancelDelCat: () => { ui.confirmDeleteCat = false; render(); },
  delCat: () => {
    const c = currentCat();
    S.categories = S.categories.filter((x) => x.id !== c.id);
    S.settings.selected = S.settings.selected.filter((id) => id !== c.id);
    persist();
    go('words');
    ui.msg = { kind: 'ok', text: `Usunięto kategorię „${c.name}”.` };
    render();
  },
  exportFile: () => downloadExport(),
  shareFile: () => shareExport(),
  exportText: () => { ui.exportText = JSON.stringify(exportData(S.categories)); render(); },
  copyExport: async () => {
    const area = document.getElementById('exportArea');
    try {
      await navigator.clipboard.writeText(area.value);
      ui.msg = { kind: 'ok', text: 'Skopiowano. Wklej tekst np. do notatek lub wiadomości do siebie.' };
    } catch {
      area.select();
      ui.msg = { kind: 'err', text: 'Nie udało się skopiować automatycznie. Zaznacz tekst i skopiuj go ręcznie.' };
    }
    render();
  },
  importText: () => checkImport(document.getElementById('importText').value),
  doImport: (el) => {
    const before = S.categories;
    S.categories = mergeCategories(before, ui.pendingImport, el.dataset.mode);
    const ids = new Set(S.categories.map((c) => c.id));
    S.settings.selected = S.settings.selected.filter((id) => ids.has(id));
    persist();
    ui.pendingImport = null;
    ui.msg = { kind: 'ok', text: el.dataset.mode === 'replace' ? 'Zastąpiono słowa danymi z importu.' : 'Dołączono słowa z importu.' };
    render();
  },
  cancelImport: () => { ui.pendingImport = null; render(); },
  restoreBuiltin: () => {
    const added = restoreBuiltin(S, BUILTIN_CATEGORIES);
    persist();
    ui.msg = { kind: 'ok', text: added ? `Dodano ${added} ${plural(added, 'słowo', 'słowa', 'słów')}.` : 'Wszystkie gotowe słowa już są na liście.' };
    render();
  },
  // Runda
  iam: () => { ui.screen = 'reveal'; render(); },
  done: () => {
    const r = S.round;
    hideCard();
    if (r.idx + 1 < r.players.length) { r.idx++; r.phase = 'pass'; ui.screen = 'pass'; }
    else { r.phase = 'discuss'; ui.screen = 'discuss'; }
    persist();
    render();
  },
  unknown: () => {
    hideCard();
    if (!confirm('Nie znasz hasła? Gra wylosuje nowe hasło i nowe role, a wszyscy obejrzą karty od nowa.')) return;
    redrawWord();
  },
  abort: () => {
    if (!confirm('Przerwać rundę? Role zostaną zapomniane.')) return;
    S.round = null; persist(); go('setup');
  },
  newRound: startRound,
  toSetup: () => { S.round = null; persist(); go('setup'); },
  applyUpdate: () => {
    if (swReg?.waiting) swReg.waiting.postMessage('SKIP_WAITING');
    else location.reload();
  },
};

function currentCat() { return S.categories.find((x) => x.id === ui.catId); }

app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (locked() && ['pass', 'reveal', 'discuss', 'result'].includes(ui.screen)) return;
  const fn = actions[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el); }
});

app.addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches('[data-cat]')) {
    const id = t.dataset.cat;
    const sel = new Set(S.settings.selected);
    if (t.checked) sel.add(id); else sel.delete(id);
    S.settings.selected = S.categories.map((c) => c.id).filter((x) => sel.has(x));
    persist();
  } else if (t.matches('[data-adult]')) {
    S.settings.skipAdult = t.checked;
    persist(); render();
  } else if (t.matches('[data-view]')) {
    S.settings.impostorView = t.value;
    persist(); render();
  } else if (t.id === 'importFile' && t.files[0]) {
    const file = t.files[0];
    if (file.size > 2_000_000) { ui.msg = { kind: 'err', text: 'Plik jest za duży jak na eksport słów.' }; render(); return; }
    file.text().then(checkImport, () => { ui.msg = { kind: 'err', text: 'Nie udało się odczytać pliku.' }; render(); });
  }
});

app.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'addPlayer') {
    const input = document.getElementById('playerName');
    const err = validatePlayerName(input.value, S.players);
    ui.startError = '';
    if (err) { ui.playerError = err; ui.focus = 'playerName'; render(); return; }
    S.players.push(norm(input.value));
    persist();
    ui.playerError = '';
    ui.focus = 'playerName';
    render();
  } else if (f.id === 'addCat') {
    const name = norm(document.getElementById('catName').value);
    if (!name) { ui.msg = { kind: 'err', text: 'Wpisz nazwę kategorii.' }; render(); return; }
    if (S.categories.some((c) => key(c.name) === key(name))) { ui.msg = { kind: 'err', text: `Kategoria „${name}” już istnieje.` }; render(); return; }
    const c = { id: newId(), name, words: [] };
    S.categories.push(c);
    persist();
    ui.catId = c.id;
    go('category');
    ui.msg = { kind: 'ok', text: 'Kategoria utworzona. Dodaj do niej słowa.' };
    ui.focus = 'wordW';
    render();
  } else if (f.id === 'addWord') {
    const c = currentCat();
    const w = norm(document.getElementById('wordW').value);
    const h = norm(document.getElementById('wordH').value);
    if (!w) { ui.msg = { kind: 'err', text: 'Wpisz słowo.' }; ui.focus = 'wordW'; render(); return; }
    if (c.words.some((x) => key(x.w) === key(w))) { ui.msg = { kind: 'err', text: `Słowo „${w}” już jest w tej kategorii.` }; ui.focus = 'wordW'; render(); return; }
    addWords(c, [{ w, h }]);
    persist();
    ui.msg = { kind: 'ok', text: `Dodano „${w}”.` };
    ui.focus = 'wordW';
    render();
  } else if (f.id === 'editWord') {
    const c = currentCat();
    const i = Number(f.dataset.i);
    const w = norm(document.getElementById('editW').value);
    const h = norm(document.getElementById('editH').value);
    if (!w) { ui.msg = { kind: 'err', text: 'Słowo nie może być puste.' }; render(); return; }
    if (c.words.some((x, j) => j !== i && key(x.w) === key(w))) { ui.msg = { kind: 'err', text: `Słowo „${w}” już jest w tej kategorii.` }; render(); return; }
    // Słowo bez zmian zachowuje znacznik gotowej bazy (aktualizacje gry mogą mu poprawić podpowiedź).
    const old = c.words[i];
    if (old.w !== w || (old.h || '') !== h) c.words[i] = h ? { w, h } : { w };
    persist();
    ui.editWord = -1;
    ui.msg = { kind: 'ok', text: 'Zapisano zmiany.' };
    render();
  } else if (f.id === 'renameCat') {
    const c = currentCat();
    const name = norm(document.getElementById('renameInput').value);
    if (!name) { ui.msg = { kind: 'err', text: 'Nazwa kategorii nie może być pusta.' }; render(); return; }
    if (S.categories.some((x) => x !== c && key(x.name) === key(name))) { ui.msg = { kind: 'err', text: `Kategoria „${name}” już istnieje.` }; render(); return; }
    c.name = name;
    persist();
    ui.msg = { kind: 'ok', text: 'Zmieniono nazwę.' };
    render();
  }
});

// ===================== EKSPORT / IMPORT =====================

function exportFile() {
  const text = JSON.stringify(exportData(S.categories), null, 1);
  const date = new Date().toISOString().slice(0, 10);
  return new File([text], `impostor-slowa-${date}.json`, { type: 'application/json' });
}

function downloadExport() {
  const file = exportFile();
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  ui.msg = { kind: 'ok', text: `Zapisano plik ${file.name}. Jeśli pobieranie nie ruszyło, użyj „Udostępnij plik” albo eksportu jako tekst.` };
  render();
}

async function shareExport() {
  const file = exportFile();
  try {
    if (!navigator.canShare?.({ files: [file] })) throw new Error('no-share');
    await navigator.share({ files: [file], title: 'Impostor – słowa' });
  } catch (e) {
    if (e?.name === 'AbortError') return;
    ui.msg = { kind: 'err', text: 'Ten telefon nie pozwala udostępnić pliku. Użyj pobierania albo eksportu jako tekst.' };
    render();
  }
}

function checkImport(text) {
  const res = validateImport(text);
  if (res.error) {
    ui.pendingImport = null;
    ui.msg = { kind: 'err', text: `Import przerwany: ${res.error} Obecne słowa zostały bez zmian.` };
  } else if (!res.categories.length) {
    ui.msg = { kind: 'err', text: 'Plik nie zawiera żadnych kategorii. Obecne słowa zostały bez zmian.' };
  } else {
    ui.pendingImport = res.categories;
    ui.msg = null;
  }
  render();
  window.scrollTo(0, 0);
}

// ===================== AKTUALIZACJE (service worker) =====================

let swReg = null;
let updateReady = false;
function showUpdateBanner() {
  const b = document.getElementById('updateBanner');
  if (b) b.hidden = false;
}
function markUpdate() {
  updateReady = true;
  if (ui.screen === 'setup') showUpdateBanner();
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    swReg = reg;
    if (reg.waiting && navigator.serviceWorker.controller) markUpdate();
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) markUpdate();
      });
    });
  }).catch(() => {});
  // Przeładowanie tylko przy aktualizacji, nie przy pierwszej instalacji.
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !hadController) return;
    reloading = true;
    location.reload();
  });
}

requestPersist();
history.replaceState({ impostor: 0 }, '');
if (ui.screen !== 'setup') ensurePushed();
render();
