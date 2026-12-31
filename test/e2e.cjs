// Test w przeglądarce (Playwright, Chromium): pełne rundy, prywatność ról, zapis, offline.
// Uruchomienie: serwer statyczny pod BASE (np. http://localhost:8080/impostor-game/), potem
//   BASE=http://localhost:8080/impostor-game/ node test/e2e.cjs
const { chromium } = require('playwright');
const assert = require('assert/strict');

const BASE = process.env.BASE || 'http://localhost:8080/impostor-game/';
const SHOTS = process.env.SHOTS || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LOCK = 650; // blokada po zmianie ekranu to 500 ms

let page, ctx;
let dialogAnswer = true; // odpowiedź na okienka confirm()
const text = () => page.locator('#app').innerText();
const roundState = () => page.evaluate(() => JSON.parse(localStorage.getItem('impostor.dane.v1')).round);
const screen = () => page.evaluate(() => document.body.dataset.screen);
async function shot(name) { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); }
async function noOverflow(where) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(w <= 360, `poziome przewijanie na ekranie ${where}: ${w}px`);
}

async function addPlayers(names) {
  for (const n of names) {
    await page.fill('#playerName', n);
    await page.press('#playerName', 'Enter');
  }
}

async function holdCard() {
  const box = await page.locator('#card').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await sleep(80);
  const face = await page.locator('#face').innerText();
  await page.mouse.up();
  assert.equal(await page.locator('#face').innerText(), '', 'karta zakrywa się po puszczeniu');
  return face;
}

/** Rozdaje role wszystkim graczom, zwraca listę tego, co każdy zobaczył. */
async function dealAll(names, { shots = false } = {}) {
  const seen = [];
  for (let i = 0; i < names.length; i++) {
    assert.equal(await screen(), 'pass');
    assert.ok((await text()).includes(names[i]), `ekran podania dla ${names[i]}`);
    if (shots && i === 0) { await noOverflow('pass'); await shot('2-podaj'); }
    await sleep(LOCK);
    await page.click('[data-act="iam"]');
    assert.equal(await screen(), 'reveal');
    assert.ok(await page.locator('#doneBtn').isDisabled(), '„dalej” wyłączone przed obejrzeniem');
    assert.ok(await page.locator('#unknownBtn').isDisabled(), '„Nie znam hasła” wyłączone przed obejrzeniem');
    assert.equal(await page.locator('#face').innerText(), '', 'karta zakryta na start');
    await sleep(LOCK);
    if (shots && i === 0) await shot('3-karta-zakryta');
    if (shots && i === 0) {
      const box = await page.locator('#card').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down(); await shot('4-karta-odkryta'); await page.mouse.up();
    }
    seen.push(await holdCard());
    await page.click('#doneBtn');
  }
  return seen;
}

async function revealResult() {
  assert.equal(await screen(), 'discuss');
  await sleep(LOCK);
  const btn = page.locator('#holdBtn');
  // Zwykłe stuknięcie nie odkrywa wyniku.
  await btn.click();
  await sleep(300);
  assert.equal(await screen(), 'discuss', 'krótkie stuknięcie nie pokazuje wyniku');
  const box = await btn.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await sleep(1500);
  await page.mouse.up();
  assert.equal(await screen(), 'result');
}

async function round(names, k, view, { shots = false } = {}) {
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('impostor.dane.v1')));
  assert.equal(st.settings.impostorView, view);
  const seen = await dealAll(names, { shots });
  const imps = seen.map((s, i) => [s, i]).filter(([s]) => /Impostor/i.test(s.split('\n')[1] || s));
  const r = await page.evaluate(() => JSON.parse(localStorage.getItem('impostor.dane.v1')).round);
  assert.equal(r.impostors.length, k);
  assert.deepEqual(imps.map(([, i]) => i), r.impostors, 'karty impostorów zgadzają się z losowaniem');
  for (const [s] of imps) {
    if (view === 'label') {
      assert.ok(/Nie znasz słowa/.test(s), s);
      assert.ok(!s.includes(r.category), 'tryb „tylko napis” nie pokazuje kategorii');
    }
    if (view === 'category') assert.ok(s.includes(`Kategoria: ${r.category}`), s);
    if (view === 'hint') assert.ok(r.hint ? s.includes(`Podpowiedź: ${r.hint}`) : s.includes(`Kategoria: ${r.category}`), s);
    assert.ok(!s.includes(r.word), 'impostor nie widzi słowa');
    assert.ok(/nie stukaj „Nie znam hasła”/.test(s), 'impostor wie, że przycisk nie jest dla niego');
    // Impostor nie dowiaduje się o innych impostorach.
    for (const n of names) assert.ok(!s.split(/[\s:]+/).includes(n), 'karta impostora nie wymienia graczy');
  }
  for (const [i, s] of seen.entries()) {
    if (r.impostors.includes(i)) continue;
    assert.ok(s.includes(r.word), 'zwykły gracz widzi słowo');
    assert.ok(/stuknij „Nie znam hasła”/.test(s), 'zwykły gracz wie o przycisku „Nie znam hasła”');
  }
  // W trybie „tylko napis” kategoria nie pojawia się nigdzie w trakcie rundy.
  if (view === 'label') assert.ok(!(await text()).includes(r.category), 'ekran rozmowy nie zdradza kategorii');
  if (shots) { await noOverflow('discuss'); await shot('5-rozmowa'); }
  assert.ok((await text()).includes(r.players[r.starter]), 'pokazuje, kto zaczyna');
  await revealResult();
  const res = await text();
  for (const i of r.impostors) assert.ok(res.includes(names[i]));
  assert.ok(res.includes(r.word));
  if (shots) { await noOverflow('result'); await shot('6-wynik'); }
  return r;
}

async function setSettings({ mode, cats = [], imps, view }) {
  await page.click('[data-act="go"][data-to="settings"]');
  if (mode) await page.click(`[data-act="catMode"][data-v="${mode}"]`);
  if (mode === 'selected') {
    while (await page.locator('[data-cat]:checked').count()) await page.locator('[data-cat]:checked').first().uncheck();
    for (const c of cats) await page.check(`[data-cat="${c}"]`);
  }
  if (imps) {
    while (Number(await page.locator('.stepval').innerText()) > imps) await page.click('[data-act="imp"][data-d="-1"]');
    while (Number(await page.locator('.stepval').innerText()) < imps) await page.click('[data-act="imp"][data-d="1"]');
  }
  if (view) await page.check(`input[data-view][value="${view}"]`);
  await page.click('.bar [data-act="go"][data-to="setup"]');
}

(async () => {
  const browser = await chromium.launch();
  ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, locale: 'pl-PL' });
  page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('dialog', (d) => (dialogAnswer ? d.accept() : d.dismiss()));
  await page.goto(BASE);

  // --- Gracze ---
  await page.press('#playerName', 'Enter');
  assert.ok((await text()).includes('Wpisz imię gracza'));
  await addPlayers(['Kuba', 'Ola']);
  await page.click('[data-act="start"]');
  assert.ok((await text()).includes('co najmniej 3 graczy'));
  await addPlayers(['kuba ']);
  assert.ok((await text()).includes('już jest na liście'));
  await addPlayers(['Ania']);
  await noOverflow('setup'); await shot('1-start');

  // --- Bez kategorii 18+ (tryb „Losowo”) ---
  await page.click('[data-act="go"][data-to="settings"]');
  await page.check('[data-adult]');
  assert.ok((await text()).includes('kategorie 18+ są pomijane'));
  await noOverflow('settings');
  await page.click('.bar [data-act="go"][data-to="setup"]');
  assert.ok((await page.locator('.summary').innerText()).includes('Losowo, bez 18+'));
  const adultOff = await page.evaluate(() => JSON.parse(localStorage.getItem('impostor.dane.v1')).settings.skipAdult);
  assert.equal(adultOff, true);
  await page.click('[data-act="go"][data-to="settings"]');
  await page.uncheck('[data-adult]');
  await page.click('.bar [data-act="go"][data-to="setup"]');
  assert.ok((await page.locator('.summary').innerText()).includes('Losowo ze wszystkich'));
  console.log('✓ przełącznik „Bez kategorii 18+”');

  // --- 3 graczy, 1 impostor, „kategoria” (domyślne) ---
  await page.click('[data-act="start"]');
  const names3 = ['Kuba', 'Ola', 'Ania'];
  await round(names3, 1, 'category', { shots: true });
  console.log('✓ runda: 3 graczy, 1 impostor, widok kategorii');

  // Nowa runda od razu losuje od nowa.
  await sleep(LOCK);
  await page.click('[data-act="newRound"]');
  assert.equal(await screen(), 'pass');
  await round(names3, 1, 'category');
  console.log('✓ nowa runda z tymi samymi graczami');

  // --- „Nie znam hasła”: nowe hasło i nowe role, wszyscy oglądają karty od nowa ---
  await sleep(LOCK);
  await page.click('[data-act="newRound"]');
  for (let i = 0; i < 2; i++) {               // drugi gracz zdąży obejrzeć kartę, trzeci nie znał hasła
    await sleep(LOCK);
    await page.click('[data-act="iam"]');
    await sleep(LOCK);
    await holdCard();
    if (i === 0) await page.click('#doneBtn');
  }
  const r0 = await roundState();
  assert.equal(r0.idx, 1);
  dialogAnswer = false;                       // „Anuluj” w okienku niczego nie zmienia
  await page.click('#unknownBtn');
  dialogAnswer = true;
  assert.equal(await screen(), 'reveal');
  assert.equal((await roundState()).word, r0.word);
  await page.click('#unknownBtn');
  assert.equal(await screen(), 'pass', 'po „Nie znam hasła” wraca ekran podania');
  const r1 = await roundState();
  assert.notEqual(r1.word, r0.word, 'nowe hasło');
  assert.equal(r1.idx, 0, 'karty od pierwszego gracza');
  assert.equal(r1.redraws, 1);
  assert.equal(r1.impostors.length, 1);
  assert.ok((await text()).includes('Nowe hasło!'), 'komunikat o nowym haśle');
  assert.ok((await text()).includes(names3[0]));
  const usedNow = await page.evaluate(() => JSON.parse(localStorage.getItem('impostor.dane.v1')).used);
  assert.ok(usedNow.includes(`${r0.catId}|${r0.word.toLocaleLowerCase('pl')}`), 'pominięte hasło nie wróci od razu');
  await noOverflow('pass'); await shot('10-nowe-haslo');
  await round(names3, 1, 'category');
  console.log('✓ „Nie znam hasła”: nowe hasło, nowe role, wszyscy od nowa');

  // --- Powrót do ustawień: 10 graczy, 3 impostorów, „tylko napis”, wybrane kategorie ---
  await sleep(LOCK);
  await page.click('[data-act="toSetup"]');
  const more = ['Bartek', 'Celina', 'Darek', 'Ewa', 'Franek', 'Gosia', 'Henryk'];
  await addPlayers(more);
  const names10 = [...names3, ...more];
  await setSettings({ mode: 'selected', cats: ['zwierzeta', 'sport'], imps: 3, view: 'label' });
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('impostor.dane.v1')).settings);
  assert.equal(st.impostors, 3);
  await page.click('[data-act="start"]');
  let r = await round(names10, 3, 'label');
  assert.ok(['Zwierzęta', 'Sport'].includes(r.category));
  console.log('✓ runda: 10 graczy, 3 impostorów, tylko napis, wybrane kategorie');

  // --- Podpowiedź + kilka rund, kategorie tylko z wybranych ---
  await sleep(LOCK);
  await page.click('[data-act="toSetup"]');
  await setSettings({ view: 'hint', imps: 4 });
  await page.click('[data-act="start"]');
  r = await round(names10, 4, 'hint');
  assert.ok(['Zwierzęta', 'Sport'].includes(r.category));
  console.log('✓ runda: 10 graczy, 4 impostorów, podpowiedź');

  // Za dużo impostorów przy 3 graczach -> komunikat.
  await sleep(LOCK);
  await page.click('[data-act="toSetup"]');
  for (let i = 0; i < 7; i++) await page.click('[data-act="removePlayer"][data-i="3"]');
  await page.click('[data-act="start"]');
  assert.ok((await text()).includes('najwyżej 1 impostor'));
  await setSettings({ imps: 1 });
  console.log('✓ limit impostorów z komunikatem');

  // --- Własna kategoria bez podpowiedzi, wklejona lista ---
  await page.click('[data-act="go"][data-to="words"]');
  await page.fill('#catName', 'Znajomi');
  await page.press('#catName', 'Enter');
  assert.equal(await screen(), 'category');
  await page.click('summary');
  await page.fill('#bulk', 'Wesele\nSylwester\nwesele\nGrill; Kiełbasa');
  await page.click('[data-act="bulkAdd"]');
  assert.ok((await text()).includes('Dodano 3 słowa'));
  await noOverflow('category'); await shot('8-kategoria');
  // Pusta kategoria:
  await page.click('.subtop [data-act="go"]');
  await page.fill('#catName', 'Pusta');
  await page.press('#catName', 'Enter');
  await page.click('.subtop [data-act="go"]');
  await noOverflow('words'); await shot('7-slowa');
  await page.click('.subtop [data-act="go"]');
  await page.click('[data-act="go"][data-to="settings"]');
  assert.ok(await page.locator('[data-cat]:disabled').count() >= 1, 'pusta kategoria jest wyłączona');
  assert.ok((await text()).includes('pusta – dodaj słowa'));
  await shot('9-ustawienia'); await noOverflow('settings');
  // Tylko „Znajomi”, podpowiedź – słowa bez podpowiedzi pokazują kategorię.
  while (await page.locator('[data-cat]:checked').count()) await page.locator('[data-cat]:checked').first().uncheck();
  await page.check('[data-cat]:not(:disabled) >> nth=-1');
  await page.click('.bar [data-act="go"]');
  await page.click('[data-act="start"]');
  const seenWords = new Set();
  for (let i = 0; i < 3; i++) {
    r = await round(names3, 1, 'hint');
    assert.equal(r.category, 'Znajomi');
    seenWords.add(r.word);
    await sleep(LOCK);
    await page.click('[data-act="newRound"]');
  }
  assert.equal(seenWords.size, 3, 'słowa nie powtarzają się w puli 3 słów');
  console.log('✓ własna kategoria, wklejanie listy, słowo bez podpowiedzi, brak powtórzeń');

  // --- Prywatność: podwójne stuknięcie, odświeżenie, wstecz ---
  assert.equal(await screen(), 'pass');
  await sleep(LOCK);
  await page.dblclick('[data-act="iam"]');
  assert.equal(await screen(), 'reveal');
  assert.equal(await page.locator('#face').innerText(), '');
  await sleep(LOCK);
  await holdCard();
  // Podwójne stuknięcie w „dalej”: drugie stuknięcie nie może otworzyć karty kolejnej osoby.
  await page.dblclick('#doneBtn');
  await sleep(100);
  assert.equal(await screen(), 'pass', 'po podwójnym stuknięciu jest ekran podania, nie karta');
  await page.locator('[data-act="iam"]').tap().catch(() => {});
  await sleep(LOCK);
  if (await screen() !== 'reveal') { await page.click('[data-act="iam"]'); await sleep(LOCK); }
  // Odświeżenie przy odkrytej karcie:
  const box = await page.locator('#card').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  assert.notEqual(await page.locator('#face').innerText(), '');
  await page.reload();
  await page.mouse.up();
  assert.equal(await screen(), 'pass', 'po odświeżeniu: ekran podania');
  assert.equal(await page.locator('#face').count(), 0);
  // Wstecz:
  await sleep(LOCK);
  await page.click('[data-act="iam"]');
  await sleep(LOCK);
  await holdCard();
  await page.goBack();
  await sleep(200);
  assert.equal(await screen(), 'pass', 'wstecz zakrywa kartę i zostaje w grze');
  assert.ok(page.url().startsWith(BASE));
  // Ukrycie aplikacji zakrywa kartę.
  await sleep(LOCK);
  await page.click('[data-act="iam"]');
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  assert.equal(await screen(), 'pass');
  await page.evaluate(() => { delete document.visibilityState; });
  console.log('✓ prywatność: podwójne stuknięcie, odświeżenie, wstecz, ukrycie aplikacji');

  // --- Przerwanie rundy i zapis po ponownym otwarciu ---
  await sleep(LOCK);
  await page.click('[data-act="abort"]');
  assert.equal(await screen(), 'setup');
  await page.reload();
  assert.equal(await page.locator('.players li').count(), 3, 'gracze zapamiętani');
  const st2 = await page.evaluate(() => JSON.parse(localStorage.getItem('impostor.dane.v1')).settings);
  assert.equal(st2.impostorView, 'hint');
  console.log('✓ gracze i ustawienia po ponownym otwarciu');

  // --- Eksport / import ---
  await page.click('[data-act="go"][data-to="words"]');
  await page.click('[data-act="exportText"]');
  const exported = await page.locator('#exportArea').inputValue();
  const before = await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('impostor.dane.v1')).categories));
  await page.click('summary');
  await page.fill('#importText', exported.slice(0, 200));
  await page.click('[data-act="importText"]');
  assert.ok((await text()).includes('Import przerwany'));
  const after = await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('impostor.dane.v1')).categories));
  assert.equal(after, before, 'uszkodzony import niczego nie zmienił');
  // Pobieranie pliku:
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="exportFile"]')]);
  const fileText = require('fs').readFileSync(await dl.path(), 'utf8');
  // Nowy „telefon”: czyste dane, import z pliku, zastąpienie.
  const ctx2 = await browser.newContext({ viewport: { width: 360, height: 740 } });
  const p2 = await ctx2.newPage();
  await p2.goto(BASE);
  await p2.click('[data-act="go"][data-to="words"]');
  await p2.setInputFiles('#importFile', { name: 'k.json', mimeType: 'application/json', buffer: Buffer.from(fileText) });
  await p2.click('[data-act="doImport"][data-mode="replace"]');
  const restored = await p2.evaluate(() => JSON.parse(localStorage.getItem('impostor.dane.v1')).categories);
  const strip = (cs) => cs.map((c) => ({ name: c.name, words: c.words.map((w) => [w.w, w.h || '']) }));
  assert.deepEqual(strip(restored), strip(JSON.parse(before)), 'import odtworzył te same słowa');
  await ctx2.close();
  console.log('✓ eksport do pliku i import na „innym telefonie”');

  // --- Telefon z danymi z poprzedniej wersji: baza aktualizuje się sama ---
  const ctx3 = await browser.newContext({ viewport: { width: 360, height: 740 } });
  const p3 = await ctx3.newPage();
  p3.on('pageerror', (e) => errors.push(String(e)));
  await p3.goto(BASE);
  await p3.evaluate(async () => {
    const { LEGACY_V1 } = await import('./js/words-v1.js');
    const cats = JSON.parse(JSON.stringify(LEGACY_V1));
    const zw = cats.find((c) => c.id === 'zwierzeta');
    zw.words = zw.words.filter((w) => w.w !== 'Kot');
    zw.words.find((w) => w.w === 'Pies').h = 'Mój Burek';
    cats.push({ id: 'cx', name: 'Znajomi', words: [{ w: 'Wesele' }] });
    localStorage.setItem('impostor.dane.v1', JSON.stringify({
      v: 1, players: ['Ala', 'Ela', 'Ola'], used: ['transport|autobus'], round: null,
      settings: { catMode: 'selected', selected: ['zwierzeta', 'cx'], impostors: 1, impostorView: 'hint' },
      categories: cats,
    }));
  });
  await p3.reload();
  const up = await p3.evaluate(() => JSON.parse(localStorage.getItem('impostor.dane.v1')));
  const w3 = (cat, w) => up.categories.find((c) => c.id === cat).words.find((x) => x.w === w);
  assert.equal(up.base, 2);
  assert.equal(up.categories.length, 16, '15 gotowych + własna');
  assert.ok(up.categories.some((c) => c.name === 'Humor 18+') && up.categories.some((c) => c.name === 'Postacie z filmów i bajek'));
  assert.notEqual(w3('transport', 'Autobus').h, 'Przystanek', 'nowa podpowiedź');
  assert.equal(w3('zwierzeta', 'Pies').h, 'Mój Burek', 'zmiana gracza zostaje');
  assert.equal(w3('zwierzeta', 'Kot'), undefined, 'usunięte słowo nie wraca');
  assert.ok(w3('zwierzeta', 'Leniwiec'), 'nowe słowo');
  assert.deepEqual(up.categories.find((c) => c.id === 'cx').words, [{ w: 'Wesele' }]);
  assert.deepEqual(up.players, ['Ala', 'Ela', 'Ola']);
  assert.deepEqual(up.settings.selected, ['zwierzeta', 'cx']);
  assert.deepEqual(up.used, ['transport|autobus']);
  // „Uzupełnij gotowe słowa” przywraca usunięte słowo.
  await p3.click('[data-act="go"][data-to="words"]');
  await p3.click('[data-act="restoreBuiltin"]');
  assert.ok((await p3.locator('#app').innerText()).includes('Dodano 1 słowo'));
  // Kolejne otwarcie niczego już nie zmienia.
  const once = await p3.evaluate(() => localStorage.getItem('impostor.dane.v1'));
  await p3.reload();
  assert.equal(await p3.evaluate(() => localStorage.getItem('impostor.dane.v1')), once);
  await ctx3.close();
  console.log('✓ aktualizacja gotowej bazy na telefonie z danymi z poprzedniej wersji');

  // --- Offline (service worker) ---
  await page.goto(BASE);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await ctx.setOffline(true);
  await page.reload();
  assert.equal(await screen(), 'setup');
  assert.equal(await page.locator('.players li').count(), 3);
  await page.click('[data-act="start"]');
  assert.equal(await screen(), 'pass');
  await ctx.setOffline(false);
  console.log('✓ działa offline po pierwszym uruchomieniu');

  assert.deepEqual(errors, [], 'błędy JS na stronie');
  await browser.close();
  console.log('WSZYSTKO OK');
})().catch((e) => { console.error(e); process.exit(1); });
