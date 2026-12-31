// Gotowa baza słów. BASE_VERSION rośnie przy każdej zmianie bazy: telefony z zapisanymi
// danymi same dopisują wtedy nowe słowa i kategorie oraz poprawiają podpowiedzi
// (zob. upgradeBuiltin w game.js). Słów zmienionych lub usuniętych przez gracza to nie rusza.
//
// Format: "słowo:podpowiedź | słowo:podpowiedź | ...".
// Zasady podpowiedzi (impostor widzi ją zamiast słowa):
// - pasuje do kilku słów z kategorii, więc impostor ma trop, ale nie zgadnie słowa na pewno;
// - nie jest najprostszym skojarzeniem (za łatwe: Autobus → Przystanek);
// - chętnie gra słów, powiedzenie albo nawiązanie do filmu, bajki czy polskiej codzienności;
// - nie zawiera słowa i nie jest innym słowem z tej samej kategorii.
// Kategorie z „18+” w nazwie można pominąć w ustawieniach (tryb „Losowo”).

export const BASE_VERSION = 2;

/** Zamienia zapis [id, nazwa, "słowo:podpowiedź | ..."] na listę kategorii. */
export function parseRaw(raw) {
  return raw.map(([id, name, list]) => ({
    id,
    name,
    words: list.split('|').map((s) => s.trim()).filter(Boolean).map((pair) => {
      const i = pair.indexOf(':');
      return { w: pair.slice(0, i).trim(), h: pair.slice(i + 1).trim() };
    }),
  }));
}

const RAW = [
  ['zwierzeta', 'Zwierzęta', `
    Pies:Węch | Kot:Wąsy | Koń:Siano | Krowa:Dzwonek | Świnia:Trufle |
    Owca:Strzyżenie | Kura:Grzęda | Kaczka:Kąpiel | Lew:Horoskop | Tygrys:Dżungla |
    Słoń:Szary | Żyrafa:Plamy | Zebra:Czarno-biała | Małpa:Naśladowanie | Niedźwiedź:Sen zimowy |
    Wilk:Bajki | Lis:Rudy | Zając:Wielkanoc | Wiewiórka:Zapasy | Jeż:Ogród |
    Sowa:Poczta | Orzeł:Herb | Pingwin:Madagaskar | Delfin:Sonar | Rekin:Płetwa |
    Żółw:Tempo | Wąż:Jad | Krokodyl:Torebka | Kangur:Kieszeń | Wielbłąd:Plucie |
    Chomik:Policzki | Królik:Kapelusz | Papuga:Klatka | Osioł:Upór | Pająk:Osiem |
    Komar:Swędzenie | Pszczoła:Królowa | Mrówka:Kolonia | Ślimak:Deszcz | Foka:Cyrk |
    Bóbr:Mem | Leniwiec:Drzemka`],

  ['jedzenie', 'Jedzenie', `
    Pizza:Dostawa | Pierogi:Okrasa | Schabowy:Niedziela | Rosół:Lekarstwo | Bigos:Odgrzewanie |
    Żurek:Zakwas | Barszcz:Czerwony | Naleśnik:Rulon | Kanapka:Szkoła | Jajecznica:Szczypiorek |
    Hamburger:Klaun | Frytki:Belgia | Spaghetti:Western | Sushi:Ryż | Kebab:Noc |
    Zapiekanka:Okienko | Pączek:Róża | Sernik:Rodzynki | Szarlotka:Kruszonka | Lody:Mózg |
    Czekolada:Kostka | Popcorn:Mikrofalówka | Zupa pomidorowa:Poniedziałek | Gołąbki:Ptaki | Placki ziemniaczane:Cukier |
    Arbuz:Plaża | Truskawka:Szampan | Chleb:Sól | Ser:Pleśń | Tort:Piętra |
    Kluski śląskie:Dziurka | Kopytka:Podkowa | Oscypek:Dym | Kiełbasa:Ognisko | Śledź:Wigilia |
    Karp:Ości | Jajko:Wielkanoc | Ogórek kiszony:Kac | Galaretka:Trzęsienie | Lizak:Policjant |
    Mizeria:Smutek | Pasztet:Kłopot | Flaki:Nuda`],

  ['miejsca', 'Miejsca', `
    Szkoła:Tablica | Szpital:Dyżur | Lotnisko:Bramka | Dworzec:Rozkład | Plaża:Krem |
    Kino:Ostatni rząd | Teatr:Szatnia | Muzeum:Kapcie | Biblioteka:Kara | Kościół:Organy |
    Restauracja:Rezerwacja | Siłownia:Lustro | Basen:Klapki | Zoo:Karmienie | Park:Gołębie |
    Las:Kleszcz | Góry:Schronisko | Supermarket:Gazetka | Apteka:Ulotka | Poczta:Kolejka |
    Bank:Sejf | Więzienie:Tunel | Cmentarz:Listopad | Stadion:Fala | Hotel:Gwiazdki |
    Dyskoteka:Kula | Lodowisko:Siniaki | Zamek:Klucz | Plac zabaw:Babka | Stacja benzynowa:Hot dog |
    Kawiarnia:Laptop | Bar mleczny:Kompot | Sauna:Pot | Myjnia samochodowa:Piana | Warsztat samochodowy:Kanał |
    Lunapark:Wata cukrowa | Uczelnia:Sesja | Latarnia morska:Mgła | Toaleta publiczna:Złotówka | Piwnica:Słoiki |
    Urząd:Pieczątka | Działka:Altanka`],

  ['zawody', 'Zawody', `
    Lekarz:Pismo | Nauczyciel:Wakacje | Policjant:Pączek | Strażak:Kalendarz | Kucharz:Szczur |
    Kelner:Muszka | Fryzjer:Plotki | Pilot:Telewizor | Kierowca:Pas | Listonosz:Pies |
    Piekarz:Świt | Rolnik:Protest | Mechanik:Kombinezon | Programista:Robak | Dentysta:Uśmiech |
    Weterynarz:Kaganiec | Prawnik:Paragraf | Sędzia:Gwizdek | Aktor:Dubbing | Piosenkarz:Playback |
    Malarz:Drabina | Fotograf:Ślub | Dziennikarz:Źródło | Żołnierz:Kamasze | Ratownik:Boja |
    Sprzedawca:Reklamacja | Architekt:Makieta | Elektryk:Kopnięcie | Hydraulik:Zalanie | Astronauta:Kask |
    Kasjer:Paragon | Górnik:Kanarek | Kominiarz:Guzik | Rzeźnik:Hak | Ogrodnik:Kret |
    Kosmetyczka:Torebka | Detektyw:Fajka | DJ:Wesele | Tłumacz:Wieża Babel | Pszczelarz:Dym |
    Ksiądz:Taca | Kurier:Domofon`],

  ['dom', 'Przedmioty domowe', `
    Lodówka:Światełko | Pralka:Bęben | Odkurzacz:Kot | Telewizor:Antena | Żelazko:Para |
    Czajnik:Kamień | Mikrofalówka:Karuzela | Toster:Okruchy | Lampa:Ćma | Łóżko:Potwór |
    Kanapa:Monety | Szafa:Mole | Lustro:Pech | Poduszka:Bitwa | Koc:Piknik |
    Zegar:Wskazówki | Parasol:Drink | Klucze:Wycieraczka | Nożyczki:Wstęga | Garnek:Hełm |
    Patelnia:Broń | Widelec:Gniazdko | Kubek:Napis | Szczoteczka do zębów:Włosie | Ręcznik:Leżak |
    Dywan:Latanie | Firanka:Sąsiadka | Wazon:Skorupy | Suszarka do włosów:Wiatr | Zmywarka:Tabletki |
    Budzik:Kogut | Mop:Dredy | Śrubokręt:Krzyżak | Młotek:Licytacja | Świeczka:Awaria |
    Kalendarz:Adwent | Deska do prasowania:Surfing | Waga łazienkowa:Prawda | Kosz na śmieci:Segregacja | Kaloryfer:Skarpetki |
    Prześcieradło:Duch | Miotła:Kurz`],

  ['sport', 'Sport', `
    Piłka nożna:Kartka | Koszykówka:Wzrost | Siatkówka:Oko | Tenis:Łokieć | Pływanie:Chlor |
    Boks:Gong | Narciarstwo:Gogle | Skoki narciarskie:Wiatr | Kolarstwo:Doping | Bieganie:Endorfiny |
    Golf:Sweter | Hokej:Zęby | Szachy:Wieża | Łyżwiarstwo figurowe:Cekiny | Gimnastyka:Szpagat |
    Judo:Pas | Szermierka:Maska | Żużel:Hamulce | Formuła 1:Opony | Rugby:Młyn |
    Baseball:Czapka | Badminton:Ogródek | Ping-pong:Chiny | Surfing:Rekin | Wspinaczka:Magnezja |
    Jazda konna:Ostrogi | Łucznictwo:Jabłko | Kręgle:Buty | Rzutki:Pub | Wioślarstwo:Oxford |
    Karate:Deska | Biathlon:Tarcze | Zapasy:Spiżarnia | Sumo:Pielucha | Bilard:Kreda |
    Paintball:Kombinezon | Triathlon:Pianka | Curling:Czajnik | Skok w dal:Piasek | Nurkowanie:Rafa |
    Joga:Oddech | E-sport:Myszka`],

  ['transport', 'Transport', `
    Samochód:Przegląd | Rower:Dzwonek | Autobus:Spóźnienie | Tramwaj:Pętla | Pociąg:Przesiadka |
    Samolot:Orzeszki | Helikopter:Rodzice | Statek:Butelka | Motocykl:Kurtka | Hulajnoga:Aplikacja |
    Metro:Linia | Taksówka:Kurs | Ciężarówka:Radio | Karetka:Lusterko | Wóz strażacki:Kot |
    Radiowóz:Koguty | Łódź podwodna:Żółta | Kajak:Mazury | Żaglówka:Szanty | Balon:Kosz |
    Kolej linowa:Krzesełko | Deskorolka:Triki | Rolki:Bulwar | Sanie:Dzwoneczki | Prom:Kosmos |
    Quad:Wydmy | Skuter:Pizza | Limuzyna:Studniówka | Traktor:Błoto | Gondola:Wyciąg |
    Jacht:Milioner | Wózek dziecięcy:Spacer | Rakieta:Tenis | Kombajn:Sierpień | Tandem:Randka |
    Monocykl:Żongler | Autostop:Karton | Dorożka:Rynek | Kamper:Emeryci | Gokart:Kask |
    Arka Noego:Para | Wózek sklepowy:Moneta`],

  ['ubrania', 'Ubrania', `
    Koszula:Krata | Spodnie:Rozporek | Sukienka:Wesele | Spódnica:Szkocja | Kurtka:Zamek |
    Płaszcz:Detektyw | Sweter:Babcia | Bluza:Merch | T-shirt:Koncert | Jeansy:Kowboj |
    Szorty:Komary | Garnitur:Rekrutacja | Krawat:Windsor | Czapka:Pompon | Kapelusz:Rondo |
    Szalik:Kibic | Rękawiczki:Pojedynek | Skarpetki:Pralka | Buty:Pasta | Kalosze:Festiwal |
    Kapcie:Pies | Piżama:Impreza | Strój kąpielowy:Miss | Szlafrok:Sauna | Kamizelka:Odblask |
    Fartuch:Laboratorium | Kombinezon:Narty | Sandały:Rzym | Trampki:Płótno | Bielizna:Komplet |
    Marynarka:Morze | Rajstopy:Oczko | Dres:Paski | Kalesony:Mróz | Biustonosz:Miseczka |
    Smoking:Pingwin | Poncho:Deszcz | Muszka:Owad | Klapki:Prysznic | Szpilki:Pęcherze |
    Kominiarka:Napad | Kimono:Gejsza`],

  ['postacie', 'Postacie z filmów i bajek', `
    Shrek:Bagno | Kubuś Puchatek:Balonik | Myszka Miki:Rękawiczki | Kaczor Donald:Marynarz | Królewna Śnieżka:Siedem |
    Kopciuszek:But | Czerwony Kapturek:Koszyk | Pinokio:Wieloryb | Piotruś Pan:Cień | Kapitan Hak:Krokodyl |
    Simba:Wujek | Nemo:Ukwiał | Elsa:Siostra | Olaf:Lato | Spider-Man:Fotograf |
    Batman:Kamerdyner | Superman:Okulary | Hulk:Spodnie | Iron Man:Miliarder | Harry Potter:Blizna |
    Hermiona:Biblioteka | Voldemort:Nos | Gandalf:Fajerwerki | Gollum:Zagadki | Frodo:Palec |
    Darth Vader:Oddech | Yoda:Gramatyka | Indiana Jones:Węże | James Bond:Martini | Rocky:Schody |
    Terminator:Powrót | Jack Sparrow:Rum | Sherlock Holmes:Skrzypce | Drakula:Lustro | King Kong:Wieżowiec |
    E.T.:Rower | Smerfy:Grzyb | Garfield:Poniedziałek | Scooby-Doo:Furgonetka | Pszczółka Maja:Łąka |
    Reksio:Buda | Bolek i Lolek:Bracia | Koziołek Matołek:Podkowy | Krecik:Czechy | Muminki:Hipopotam |
    Minionki:Banan | Pikachu:Piorun | Homer Simpson:Elektrownia | SpongeBob:Krab | Świnka Peppa:Dinozaur |
    Ferdek Kiepski:Kanapa | Kiler:Pomyłka | Pan Kleks:Szpak | Janosik:Bogaci | Smok Wawelski:Siarka |
    Wiedźmin:Płotka | Joker:Karty | Grinch:Zielony | Mario:Księżniczka | Mała Syrenka:Głos |
    Aladyn:Życzenia | Kot w butach:Oczy | Buzz Astral:Nieskończoność | Kung Fu Panda:Pierożki | Kevin:Polsat |
    Forrest Gump:Czekoladki | Neo:Pigułka | Tom i Jerry:Pułapka | Kargul i Pawlak:Miedza | Bob Budowniczy:Kask`],

  ['internet', 'Internet i telefon', `
    Mem:Szablon | Selfie:Dzióbek | Hashtag:Trend | Lajk:Serduszko | Emotka:Żółty |
    Influencer:Kod rabatowy | Youtuber:Dzwoneczek | Streamer:Donejt | Spam:Konserwa | Hasło do Wi-Fi:Naklejka |
    Ładowarka:Procent | Powerbank:Festiwal | Bluetooth:Ząb | Captcha:Hydranty | Ciasteczka:Zgoda |
    Aktualizacja:Restart | Tryb samolotowy:Bateria | Zrzut ekranu:Dowód | Autokorekta:Wpadka | Grupa rodzinna:Ciocia |
    Tinder:Ogień | Netflix:Pytanie | Spotify:Reklama | TikTok:Zegar | Instagram:Filtr |
    Facebook:Wspomnienia | Clickbait:Miniaturka | Hejter:Komentarz | Troll:Most | Fake news:Łańcuszek |
    Phishing:Wędka | Wirus komputerowy:Załącznik | Kod QR:Menu | Smartwatch:Kroki | Nawigacja GPS:Zawracanie |
    Sztuczna inteligencja:Halucynacje | Spoiler:Zakończenie | Bitcoin:Bańka | Podcast:Słuchawki | Ghosting:Cisza |
    Unboxing:Folia | Wideorozmowa:Piżama | E-mail:Małpa | Chmura:Zdjęcia | Nasza Klasa:Zjazd |
    Cringe:Ciarki`],

  ['prl', 'PRL i lata 90.', `
    Maluch:Przedszkole | Polonez:Taniec | Syrenka:Ogon | Kaseta magnetofonowa:Ołówek | Kaseta VHS:Wypożyczalnia |
    Discman:Wstrząsy | Pegasus:Skrzydła | Tamagotchi:Jajko | Gumy Turbo:Kolekcja | Kartki na mięso:Pieczątka |
    Saturator:Szklanka | Trzepak:Fikołki | Pewex:Dolary | Dobranocka:Piżama | Teleranek:Niedziela |
    Disco polo:Remiza | Ortalion:Szelest | Bazar:Szczęki | Budka telefoniczna:Żeton | Modem:Pisk |
    Gadu-Gadu:Słoneczko | Oranżada w proszku:Język | Kapsle:Wyścig | Gra w gumę:Kolana | Meblościanka:Kryształy |
    Wersalka:Pościel | Tazos:Chipsy | Game Boy:Klocki | Papier toaletowy:Sznurek | Kolonie:Pasta |
    Getry:Aerobik | Nerka:Organ | Milicja:Pałka | Nokia 3310:Wąż | Jojo:Dieta |
    Kostka Rubika:Węgry | Lody Bambino:Patyk | Pomarańcze:Święta | Ptasie mleczko:Bombonierka | Telegazeta:Pilot`],

  ['kraje', 'Kraje i miasta', `
    Japonia:Ukłon | Chiny:Pałeczki | Włochy:Gesty | Hiszpania:Sjesta | Grecja:Talerze |
    Niemcy:Autostrada | Holandia:Rowery | Szwajcaria:Ser | Brazylia:Karnawał | Australia:Do góry nogami |
    Kanada:Łoś | Meksyk:Ostre | Indie:Krowa | Turcja:All inclusive | Egipt:Kot |
    Islandia:Zorza | Norwegia:Łosoś | Szwecja:Meble | Czechy:Piwo | USA:Gwiazdy |
    Węgry:Papryka | Irlandia:Rudy | Wielka Brytania:Lewa strona | Chorwacja:Jeżowce | Francja:Żaby |
    Paryż:Kłódki | Rzym:Fontanna | Londyn:Zmywak | Nowy Jork:Jabłko | Wenecja:Kanały |
    Las Vegas:Ślub | Berlin:Mur | Dubaj:Szejk | Hawaje:Wulkan | Kraków:Smog |
    Warszawa:Pałac | Gdańsk:Stocznia | Zakopane:Narty | Wrocław:Mosty | Toruń:Astronomia |
    Poznań:Targi | Łódź:Fabryki | Sopot:Molo | Hel:Balon | Malbork:Krzyżacy |
    Wieliczka:Kopalnia | Częstochowa:Pielgrzymka | Katowice:Węgiel`],

  ['swieta', 'Święta i okazje', `
    Wigilia:Dwanaście | Wielkanoc:Koszyczek | Śmigus-dyngus:Wiadro | Andrzejki:Wosk | Walentynki:Luty |
    Sylwester:Odliczanie | Halloween:Przebranie | Dzień Matki:Laurka | Dzień Dziecka:Czerwiec | Dzień Kobiet:Goździk |
    Mikołajki:But | Urodziny:Świeczki | Imieniny:Kalendarz | Wesele:Koperta | Chrzciny:Woda |
    Komunia:Rower | Osiemnastka:Dowód | Studniówka:Czerwona bielizna | Matura:Maj | Wszystkich Świętych:Korek |
    Tłusty czwartek:Kalorie | Dzień Ojca:Krawat | Dzień Babci:Styczeń | Pierwszy dzień wiosny:Wagary | Noc Kupały:Wianek |
    Emerytura:Działka | Parapetówka:Klucze | Juwenalia:Studenci | Karnawał:Maska | Majówka:Grill |
    Choinka:Odkurzacz | Dzień Chłopaka:Skarpetki | Zaręczyny:Kolano | Pępkowe:Tata`],

  ['czynnosci', 'Czynności', `
    Chrapanie:Zatyczki | Ziewanie:Zaraźliwe | Kichanie:Pyłki | Czkawka:Strach | Gotowanie:Pokrywka |
    Prasowanie:Kant | Odkurzanie:Sobota | Zmywanie:Gąbka | Pranie:Pieniądze | Tankowanie:Pistolet |
    Parkowanie równoległe:Krawężnik | Golenie:Zacięcie | Opalanie:Rak | Śpiewanie pod prysznicem:Szampon | Spanie:Owce |
    Wstawanie rano:Drzemka | Ściąganie na egzaminie:Udo | Plotkowanie:Klatka | Kłótnia:Drzwi | Przytulanie:Miś |
    Całowanie:Jemioła | Flirt:Mrugnięcie | Zakupy:Lista | Przeprowadzka:Kartony | Remont:Ekipa |
    Grillowanie:Kiełbasa | Wędkowanie:Cierpliwość | Grzybobranie:Atlas | Medytacja:Lotos | Kłamanie:Nos |
    Płakanie:Cebula | Śmianie się:Łaskotki | Drapanie się:Komar | Zamiatanie:Dywan | Szycie:Naparstek |
    Podlewanie kwiatów:Urlop | Mycie zębów:Dwie minuty | Czesanie:Kołtun | Lepienie bałwana:Marchewka | Lepienie pierogów:Wałek |
    Ścielenie łóżka:Wojsko`],

  // Dla dorosłych: przekleństwa, alkohol, sprawy łóżkowe i polskie typy z memów.
  ['humor', 'Humor 18+', `
    Kurwa:Przecinek | Chuj:Płot | Dupa:Blada | Pierdnięcie:Winda | Kac:Klin |
    Zgon:Flamaster | Rzyganie:Paw | Bekanie:Alfabet | Gówno:Wentylator | Kupa:Gołąb |
    Sraczka:Faraon | Teściowa:Kawały | Szwagier:Grill | Kochanek:Szafa | Rogacz:Listonosz |
    Prezerwatywa:Portfel | Cycki:Silikon | Stringi:Nitka | Striptiz:Rura | Wieczór kawalerski:Świadek |
    Nudysta:Chałupy | Hemoroidy:Poduszka | Pijany SMS:Była | Friendzone:Ramię | Kryzys wieku średniego:Motocykl |
    Łysina:Grzebień | Brzuch piwny:Kaloryfer | Wódka:Śledź | Piwo:Ogródek | Bimber:Piwnica |
    Tequila:Limonka | Małpka:Żabka | Flaszka:Trzech | Domówka:Policja | Sąsiad:Wiertarka |
    Kierowca BMW:Kierunkowskaz | Janusz:Sandały | Grażyna:Kierownik | Karyna:Paznokcie | Dresiarz:Kucanie |
    Cebulak:Promocja | Paragon grozy:Gofry | Parawan:Twierdza | Dzban:Ucho | Sigma:Wilk |
    Pierwsza randka:Rachunek | Bakłażan:Brzoskwinia | Kapitan Bomba:Kosmos | Pierdolnik:Szuflada | Burdel:Mama |
    Zadupie:Zasięg | Tryb incognito:Historia | Bramkarz:Lista | Pryszcz:Nastolatek | Glut:Rękaw |
    Pijany wujek:Krawat | Wkurw:Korek | Maminsynek:Słoiki | L4:Ryby | Kanar:Ptak |
    Chujnia:Grzybnia | Pierdolenie:Szopen | Zapierdalać:Samochodzik | Wyjebane:Luz | Ciotka na weselu:Pytania |
    Orgazm:Udawanie | Wibrator:Baterie | Kajdanki:Futerko | Pornos:Hydraulik`],
];

export const BUILTIN_CATEGORIES = parseRaw(RAW);
