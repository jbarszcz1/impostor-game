# Impostor

Imprezowa gra słowna na jeden telefon. Wszyscy poza impostorem widzą to samo tajne słowo. Telefon krąży z rąk do rąk, każdy sprawdza swoją rolę, a potem rozmawiacie i szukacie impostora.

**Adres gry: https://jbarszcz1.github.io/impostor-game/**

Gra to zwykła statyczna strona (HTML, CSS, JavaScript) bez serwera, kont i reklam. Wszystkie dane (gracze, ustawienia, słowa) zostają tylko na telefonie.

## Jak grać

1. Dodaj co najmniej 3 graczy. Lista zostaje zapamiętana.
2. W **Ustawieniach** wybierz kategorie (*Losowo* albo *Wybrane*), liczbę impostorów i to, co widzi impostor. W trybie *Losowo* możesz zaznaczyć **Bez kategorii 18+**, np. gdy grają dzieci.
3. **Rozpocznij grę.** Ekran mówi, komu podać telefon. Ta osoba stuka „To ja – pokaż kartę” i **przytrzymuje kartę**: rola jest widoczna tylko, dopóki trzyma palec. Potem „Gotowe – podaj dalej”.
   - **Nie znam hasła:** kto nie wie, co znaczy jego słowo, puszcza kartę i stuka ten przycisk. Wystarczy jedna taka osoba: gra od razu losuje nowe hasło i nowe role, a wszyscy oglądają karty od nowa od pierwszego gracza. Impostor tego przycisku nie używa, bo z założenia nie zna hasła. Mówi mu to jego karta.
4. Po rozdaniu gra losuje, kto zaczyna rozmowę. Zaczynać może każdy, także impostor.
5. Na koniec **przytrzymajcie** przycisk „Sprawdź, kto był impostorem”. Zwykłe stuknięcie nie wystarczy, więc nie pokaże się przypadkiem.
6. „Nowa runda” losuje od razu od nowa. „Gracze i ustawienia” wraca do listy graczy.

## Dodanie do ekranu głównego

Najpierw otwórz grę raz z internetem. Potem działa też w trybie samolotowym.

**Android (Chrome):** otwórz adres gry, stuknij menu **⋮**, a potem **Dodaj do ekranu głównego** lub **Zainstaluj aplikację**.

**iPhone / iPad (Safari):** otwórz adres gry, stuknij **Udostępnij** (kwadrat ze strzałką), wybierz **Do ekranu początkowego**, a potem **Dodaj**.

> **Uwaga dla iOS:** Safari i gra dodana do ekranu początkowego mają **osobne dane**. Graczy i słowa dodane w Safari trzeba przenieść: w Safari *Słowa i kategorie → Pokaż eksport jako tekst → Kopiuj*, a potem w grze z ekranu początkowego *Importuj z wklejonego tekstu*. Najprościej dodać grę do ekranu od razu i używać tylko jej.

## Kopia zapasowa i przenoszenie słów

W **Słowa i kategorie → Kopia zapasowa**:

- **Pobierz plik z eksportem:** zapisuje plik `impostor-slowa-RRRR-MM-DD.json`.
- **Udostępnij plik:** wysyła plik np. do Plików, na Dysk albo do wiadomości. Przydaje się, gdy pobieranie nie działa, na przykład w grze z ekranu głównego na iOS.
- **Pokaż eksport jako tekst → Kopiuj tekst:** tekst można wkleić np. do notatek.
- **Importuj z pliku** albo **z wklejonego tekstu:** gra najpierw sprawdza dane, a potem pyta, czy dołączyć je do obecnych słów, czy je zastąpić. Uszkodzony lub obcy plik niczego nie zmienia.

Eksport zawiera kategorie i słowa, bez imion graczy.

## Słowa i kategorie

- Gotowa baza: 15 kategorii, razem 685 słów, każde z podpowiedzią:
  - Zwierzęta, Jedzenie, Miejsca, Zawody, Przedmioty domowe, Sport, Transport, Ubrania (po ok. 42 słowa);
  - Postacie z filmów i bajek (70), Internet i telefon, PRL i lata 90., Kraje i miasta, Święta i okazje, Czynności;
  - **Humor 18+** (69): przekleństwa, alkohol, sprawy łóżkowe i polskie typy z memów (Janusz, Grażyna, parawan, paragon grozy). Inspiracją były m.in. lista Młodzieżowych Słów Roku PWN i klasyka polskich memów. Wulgaryzmy są tylko w tej kategorii.
- **Podpowiedzi** są celowo trudniejsze. Każda pasuje do kilku słów z kategorii, więc impostor dostaje trop, ale nie zgadnie słowa na pewno. Często to gra słów albo nawiązanie, np. *Autobus → Spóźnienie* (zamiast *Przystanek*), *Siatkówka → Oko*, *Golf → Sweter*, *Prom → Kosmos*. Podpowiedź nigdy nie zawiera słowa i nie jest innym słowem z tej samej kategorii (pilnują tego testy).
- Możesz dodawać, edytować i usuwać słowa i kategorie. „Wklej wiele słów naraz” przyjmuje jedno słowo w wierszu, a podpowiedź opcjonalnie po średniku: `Pies; Spacer`.
- Słowa nie powtarzają się, dopóki nie wyczerpie się pula z wybranych kategorii. Potem gra zaczyna od nowa, ale hasło wraca najwcześniej po połowie puli, więc nigdy nie padnie w dwóch kolejnych rundach.
- Pustej kategorii nie da się wybrać do gry.
- **Uzupełnij gotowe słowa** przywraca gotowe kategorie i słowa, które usunięto. Twoich słów nie usuwa.

## Uruchomienie na komputerze

Potrzebny jest dowolny serwer statycznych plików. Service worker nie działa po otwarciu pliku `index.html` bezpośrednio z dysku.

```bash
npx serve -l 8080 .
```

Potem otwórz `http://localhost:8080`.

## Publikacja

Gra publikuje się sama przez GitHub Actions (`.github/workflows/pages.yml`) po każdym wypchnięciu zmian na gałąź `main`. Workflow najpierw uruchamia testy logiki, więc wersja z błędem w losowaniu nie trafi na telefon. Postęp widać w zakładce **Actions** repozytorium.

Ustawienia, których to wymaga, są już zrobione:

- Repozytorium jest **publiczne**, bo darmowy GitHub Pages tego wymaga. Nie ma w nim żadnych prywatnych danych: imiona graczy i własne słowa zostają tylko na telefonie.
- W **Settings → Pages → Build and deployment → Source** jest wybrane **GitHub Actions**. Gdyby kiedyś trzeba było ustawić to od nowa, wystarczy wybrać tam tę opcję i w zakładce **Actions** uruchomić ponownie workflow „Publikacja na GitHub Pages”.

## Aktualizacja gry

1. Zmień pliki i wypchnij je na `main`. GitHub Actions uruchomi testy i opublikuje nową wersję. Do pliku `sw.js` trafi wtedy nowy numer wersji, czyli skrót commita.
2. Na telefonie przy następnym otwarciu gra pobierze nową wersję w tle. Na ekranie startowym pojawi się pasek **„Jest nowa wersja gry. Odśwież”**. Gra nie przeładowuje się sama w trakcie rundy.
3. Aktualizacja nie kasuje graczy, ustawień ani słów. Gdy nowa wersja ma nowszą gotową bazę, telefon przy pierwszym otwarciu sam dopisuje nowe kategorie i słowa oraz poprawia podpowiedzi gotowych słów. Słowa dodane, zmienione lub usunięte przez gracza zostają tak, jak je zostawił. Usunięta kategoria też nie wraca.
4. Gdy zmieniasz gotową bazę w `js/words.js`, zwiększ w tym pliku `BASE_VERSION`. Bez tego telefony nie wgrają zmian.

GitHub Pages może trzymać stare pliki w pamięci podręcznej do około 10 minut, więc nowa wersja może pojawić się z małym opóźnieniem.

## Testy

```bash
node --test test/game.test.mjs
```

Te testy sprawdzają:
- losowania ról: każdy gracz ma tę samą szansę na bycie impostorem i na zaczynanie rozmowy (test chi-kwadrat i dziesiątki tysięcy rund), także w kolejnych rundach i po „Nie znam hasła”. Poprzedni impostor ma taką samą szansę jak inni, a impostor może zaczynać;
- losowania słów: tryby kategorii, pomijanie kategorii 18+, brak powtórzeń do wyczerpania puli, odstęp po wyczerpaniu i to, że „Nie znam hasła” nie wylosuje tego samego hasła;
- gotową bazę: brak powtórzeń, długości słów i to, że podpowiedź nie zdradza słowa;
- aktualizację bazy na telefonach z danymi z poprzedniej wersji;
- limity, walidację, eksport i import.

Test w przeglądarce (Playwright, Chromium, ekran 360 px) rozgrywa pełne rundy i sprawdza prywatność ról, zapis danych, import oraz działanie offline. Gra musi być serwowana z podkatalogu, tak jak na GitHub Pages:

```bash
mkdir -p /tmp/site && ln -sfn "$PWD" /tmp/site/impostor-game && (cd /tmp/site && python3 -m http.server 8080)
```

```bash
BASE=http://localhost:8080/impostor-game/ node test/e2e.cjs
```

## Struktura

- `index.html`, `css/style.css`: strona i wygląd.
- `js/app.js`: ekrany i obsługa dotyku.
- `js/game.js`: logika gry (losowanie, walidacja, import). Nie zależy od strony, więc da się ją testować w Node.
- `js/words.js`: gotowa baza słów i jej wersja (`BASE_VERSION`).
- `js/words-v1.js`: baza z pierwszej wersji gry. Służy tylko do rozpoznania niezmienionych słów na telefonach z danymi z tamtej wersji.
- `js/storage.js`: zapis w `localStorage`.
- `sw.js`, `manifest.webmanifest`, `icons/`: działanie offline i dodawanie do ekranu głównego.

## Zmiany względem planu

- **Publikacja** idzie przez GitHub Actions zamiast prosto z gałęzi, bo dzięki temu każda wersja dostaje nowy numer w service workerze i telefony nie zostają przy starej wersji.
- **Service worker** jest napisany ręcznie, bez biblioteki PWA. Jest krótki, a nowa wersja pobiera pliki z dopiskiem `?v=…`, żeby ominąć pamięć podręczną GitHub Pages.
- **Odkrywanie roli** to przytrzymanie karty, zgodnie z planem. Na iOS wyłączone jest zaznaczanie tekstu i menu przytrzymania. Dodatkowo przez pół sekundy po zmianie ekranu stuknięcia są ignorowane, a karta zakrywa się po wyjściu z aplikacji, po cofnięciu i po odświeżeniu. Na zakrytej karcie widać imię jej właściciela, więc nikt nie odkryje cudzej karty przez pomyłkę, nawet gdy poprzednia osoba zapomni stuknąć „Gotowe”.
- **Eksport** ma trzy drogi: pobranie pliku, udostępnienie pliku i kopiowanie tekstu. W grze z ekranu głównego na iOS pobieranie bywa zawodne.
- **Losowanie słowa** (zmiana podejścia): każde nieużyte słowo z puli ma teraz tę samą szansę. Wcześniej gra losowała najpierw kategorię, ale przy zasadzie „bez powtórzeń” małe kategorie szybko się wyczerpywały i pod koniec puli przez kilkadziesiąt rund padały prawie same największe (Postacie i Humor 18+). W całej puli każda kategoria i tak trafia się tyle razy, ile ma słów, a teraz kategorie mieszają się równo cały czas.
- **Po wyczerpaniu puli** (dodatek): ostatnio użyta połowa puli jeszcze czeka. Wcześniej to samo hasło mogło wypaść w dwóch kolejnych rundach.
- **Liczba impostorów** może wynosić najwyżej ⌊(gracze − 1) / 2⌋, np. 1 przy 3–4 graczach i 4 przy 10 graczach.
- **Dodatki spoza planu:** przycisk „Przerwij rundę”, runda przetrwa przypadkowe odświeżenie (wraca do ekranu „Podaj telefon”, nigdy do odkrytej karty) i przycisk „Uzupełnij gotowe słowa”.
- **Gotowa baza aktualizuje się sama** (zmiana podejścia): wcześniej trafiała na telefon tylko przy pierwszym uruchomieniu, ale wtedy telefony z zapisanymi danymi nie dostałyby nowych słów ani trudniejszych podpowiedzi. Teraz gra oznacza niezmienione gotowe słowa i tylko je poprawia, a zmian gracza nie rusza.
- **„Nie znam hasła”** losuje nowe hasło od razu po pierwszym stuknięciu i rozdaje role od nowa. Gra nie zbiera głosów wszystkich, bo wystarczy jedna osoba, a nowe role sprawiają, że to, kto stuknął, nic nie zdradza.
- **„Bez kategorii 18+”** to dodatek spoza planu. Pomija w trybie „Losowo” każdą kategorię z „18+” w nazwie, także własną.
