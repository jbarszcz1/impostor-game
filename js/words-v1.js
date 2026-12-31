// Gotowa baza słów z pierwszej wersji gry (v1), bez żadnych zmian.
// Potrzebna tylko raz: zapisy z tamtej wersji nie mają znaczników słów z gotowej bazy,
// więc po podpowiedziach rozpoznajemy, których słów gracz nie zmieniał (te można
// zaktualizować), a których brakuje, bo gracz je usunął (tych nie przywracamy).
import { parseRaw } from './words.js';

const RAW = [
  ['zwierzeta', 'Zwierzęta',
    'Pies:Spacer|Kot:Parapet|Koń:Wyścig|Krowa:Pastwisko|Świnia:Błoto|Owca:Sweter|Kura:Podwórko|Kaczka:Staw|Lew:Sawanna|Tygrys:Pasy|' +
    'Słoń:Pamięć|Żyrafa:Wysokość|Zebra:Kontrast|Małpa:Drzewo|Niedźwiedź:Miód|Wilk:Księżyc|Lis:Spryt|Zając:Uszy|Wiewiórka:Orzech|Jeż:Jabłko|' +
    'Sowa:Noc|Orzeł:Godło|Pingwin:Lód|Delfin:Inteligencja|Rekin:Płetwa|Żółw:Skorupa|Wąż:Jad|Krokodyl:Łzy|Kangur:Australia|Wielbłąd:Pustynia'],
  ['jedzenie', 'Jedzenie',
    'Pizza:Włochy|Pierogi:Farsz|Schabowy:Panierka|Rosół:Niedziela|Bigos:Myśliwy|Żurek:Wielkanoc|Barszcz:Uszka|Naleśnik:Patelnia|Kanapka:Śniadanie|Jajecznica:Rano|' +
    'Hamburger:Bułka|Frytki:Ketchup|Spaghetti:Widelec|Sushi:Pałeczki|Kebab:Noc|Zapiekanka:Bar|Pączek:Tłusty czwartek|Sernik:Twaróg|Szarlotka:Jabłka|Lody:Lato|' +
    'Czekolada:Kakao|Popcorn:Kino|Zupa pomidorowa:Makaron|Gołąbki:Liście|Placki ziemniaczane:Tarka|Arbuz:Pestki|Truskawka:Czerwiec|Chleb:Piekarnia|Ser:Dziury|Tort:Urodziny'],
  ['miejsca', 'Miejsca',
    'Szkoła:Dzwonek|Szpital:Dyżur|Lotnisko:Odprawa|Dworzec:Rozkład|Plaża:Ręcznik|Kino:Bilet|Teatr:Kurtyna|Muzeum:Eksponat|Biblioteka:Cisza|Kościół:Niedziela|' +
    'Restauracja:Napiwek|Siłownia:Ciężary|Basen:Czepek|Zoo:Klatka|Park:Ławka|Las:Grzyby|Góry:Szlak|Supermarket:Koszyk|Apteka:Recepta|Poczta:Kolejka|' +
    'Bank:Sejf|Więzienie:Krata|Cmentarz:Znicz|Stadion:Trybuny|Hotel:Recepcja|Dyskoteka:Parkiet|Lodowisko:Łyżwy|Zamek:Rycerz|Plac zabaw:Huśtawka|Stacja benzynowa:Hot dog'],
  ['zawody', 'Zawody',
    'Lekarz:Fartuch|Nauczyciel:Klasówka|Policjant:Mandat|Strażak:Syrena|Kucharz:Przepis|Kelner:Taca|Fryzjer:Nożyczki|Pilot:Kokpit|Kierowca:Trasa|Listonosz:Torba|' +
    'Piekarz:Świt|Rolnik:Traktor|Mechanik:Smar|Programista:Komputer|Dentysta:Wiertło|Weterynarz:Zwierzęta|Prawnik:Paragraf|Sędzia:Wyrok|Aktor:Rola|Piosenkarz:Mikrofon|' +
    'Malarz:Pędzel|Fotograf:Obiektyw|Dziennikarz:Wywiad|Żołnierz:Mundur|Ratownik:Gwizdek|Sprzedawca:Kasa|Architekt:Projekt|Elektryk:Kabel|Hydraulik:Rura|Astronauta:Rakieta'],
  ['dom', 'Przedmioty domowe',
    'Lodówka:Zimno|Pralka:Wirowanie|Odkurzacz:Kurz|Telewizor:Pilot|Żelazko:Koszula|Czajnik:Herbata|Mikrofalówka:Podgrzewanie|Toster:Śniadanie|Lampa:Światło|Łóżko:Sen|' +
    'Kanapa:Salon|Szafa:Wieszak|Lustro:Odbicie|Poduszka:Pierze|Koc:Ciepło|Zegar:Czas|Parasol:Deszcz|Klucze:Drzwi|Nożyczki:Papier|Garnek:Kuchenka|' +
    'Patelnia:Olej|Widelec:Talerz|Kubek:Ucho|Szczoteczka do zębów:Pasta|Ręcznik:Kąpiel|Dywan:Podłoga|Firanka:Okno|Wazon:Kwiaty|Suszarka do włosów:Łazienka|Zmywarka:Naczynia'],
  ['sport', 'Sport',
    'Piłka nożna:Bramka|Koszykówka:Kosz|Siatkówka:Zagrywka|Tenis:Rakieta|Pływanie:Kraul|Boks:Rękawice|Narciarstwo:Stok|Skoki narciarskie:Zakopane|Kolarstwo:Peleton|Bieganie:Maraton|' +
    'Golf:Dołek|Hokej:Krążek|Szachy:Mat|Łyżwiarstwo figurowe:Piruet|Gimnastyka:Równoważnia|Judo:Kimono|Szermierka:Szpada|Żużel:Motocykl|Formuła 1:Bolid|Rugby:Jajko|' +
    'Baseball:Kij|Badminton:Lotka|Ping-pong:Stół|Surfing:Fala|Wspinaczka:Lina|Jazda konna:Siodło|Łucznictwo:Strzała|Kręgle:Kula|Rzutki:Tarcza|Wioślarstwo:Jezioro'],
  ['transport', 'Transport',
    'Samochód:Garaż|Rower:Pedały|Autobus:Przystanek|Tramwaj:Szyny|Pociąg:Wagon|Samolot:Skrzydła|Helikopter:Śmigło|Statek:Port|Motocykl:Kask|Hulajnoga:Chodnik|' +
    'Metro:Podziemie|Taksówka:Kurs|Ciężarówka:Naczepa|Karetka:Sygnał|Wóz strażacki:Drabina|Radiowóz:Koguty|Łódź podwodna:Peryskop|Kajak:Wiosło|Żaglówka:Wiatr|Balon:Kosz|' +
    'Kolej linowa:Kasprowy|Deskorolka:Triki|Rolki:Ochraniacze|Sanie:Mikołaj|Prom:Morze|Quad:Błoto|Skuter:Wakacje|Limuzyna:Gala|Traktor:Pole|Gondola:Wenecja'],
  ['ubrania', 'Ubrania',
    'Koszula:Guziki|Spodnie:Pasek|Sukienka:Bal|Spódnica:Fałdy|Kurtka:Zamek|Płaszcz:Jesień|Sweter:Wełna|Bluza:Kaptur|T-shirt:Nadruk|Jeansy:Przetarcia|' +
    'Szorty:Lato|Garnitur:Ślub|Krawat:Węzeł|Czapka:Pompon|Kapelusz:Rondo|Szalik:Kibic|Rękawiczki:Palce|Skarpetki:Para|Buty:Sznurówki|Kalosze:Kałuża|' +
    'Kapcie:Dom|Piżama:Łóżko|Strój kąpielowy:Woda|Szlafrok:Hotel|Kamizelka:Odblask|Fartuch:Kuchnia|Kombinezon:Narty|Sandały:Upał|Trampki:Płótno|Bielizna:Szuflada'],
];

export const LEGACY_V1 = parseRaw(RAW);
