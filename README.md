# Zew Warszawy

365 dni, 52 śledztwa. Warszawa, rok 1926.

## Jak dodać wpis

1. W folderze `content/wpisy/` utwórz plik o nazwie `RRRR-MM-DD-krotka-nazwa.md`, np. `2027-01-08-kamienica-na-brzeskiej.md`. Najprościej skopiować `_szablon.md`.
2. Na górze pliku uzupełnij:
   ```
   ---
   tytul: Kamienica na Brzeskiej
   data: 2027-01-08
   ---
   ```
3. Pod spodem napisz tekst. Pusta linia oznacza nowy akapit.
4. Wrzuć plik na GitHuba (na stronie repozytorium: **Add file → Upload files** albo **Create new file**).

Resztę strona robi sama:
- **kategorię** wylicza z daty (piątek Miejsce, sobota Społeczeństwo, niedziela Postać, poniedziałek Artefakt, wtorek Przeciwnik, środa Mity, czwartek Trop);
- **numer śledztwa** też wylicza z daty (tydzień od piątku do czwartku); 31 grudnia to Finał;
- **daty fabularnej nie dodaje sama.** Jeśli wpis dotyczy konkretnego dnia albo pory, dopisz na górze pole `kiedy:`, np. `kiedy: czwartek, 7 stycznia 1926` albo `kiedy: zima 1926`, a strona pokaże je przy wpisie. Bez tego pola daty nie ma. (Kalendarze 1926 i 2027 są identyczne, więc dzień tygodnia zawsze się zgadza.)

## Publikacja z wyprzedzeniem

Wpis z przyszłą datą czeka w repozytorium i nie jest widoczny. Strona przebudowuje się codziennie około 6:00 (zimą) / 7:00 (latem) i pokazuje wpisy, których dzień właśnie nadszedł. Możesz więc wrzucić cały tydzień w niedzielę.

Szkic, który ma nie wyjść nawet po terminie: dodaj na górze `szkic: tak`.

Pliki zaczynające się od `_` nigdy nie trafiają na stronę.

## Formatowanie

| Wpisujesz | Dostajesz |
|---|---|
| `**tekst**` | **pogrubienie** |
| `*tekst*` | *kursywa* |
| `> tekst` | wyróżniony cytat, list, wycinek z gazety (handout) |
| `- punkt` | lista |
| `***` w osobnej linii | ozdobny przerywnik |
| `[opis](https://adres)` | link |
| `## Nagłówek` | śródtytuł |

## Fiszka ze statystykami

Statystyki BN-a, przeciwnika, istoty albo zaklęcia wpisujesz między `:::fiszka` a `:::`, każde w osobnej linii:

```
:::fiszka Konstanty Orkan, muzealnik
SIŁ 60 · KON 65 · ZR 70 · INT 75 · MOC 60
PW: 12
Poczytalność: 55
Umiejętności: Historia 70%, Ukrywanie 60%, Broń krótka 45%
Walka: Pistolet — 45%, obrażenia 1K10
:::
```

- Tekst po `:::fiszka` to tytuł fiszki (można go pominąć).
- Linia z dwukropkiem staje się wierszem „etykieta | wartość”. Dlatego w jednej linii dawaj jedną etykietę z dwukropkiem.
- Linia bez dwukropka (np. cechy) idzie na całą szerokość.
- Puste linie w środku fiszki nie przeszkadzają.

Dla Mitów przydają się np. `Utrata Poczytalności: 1/1K6`, `Pancerz: 2`, `Koszt: 8 PM, 1K6 Poczytalności`, `Czas rzucania: 1 runda`.

Fiszka nie trafia do skrótów wpisu na listach, więc liczby nie mieszają się z opisem.

## Postaci historyczne

Prawdziwą osobę oznaczasz w tekście podwójnymi nawiasami kwadratowymi:

```
[[Bronisław Gembarzewski]]
[[Bronisław Gembarzewski|pułkownika Bronisława Gembarzewskiego]]
```

Pierwsza wersja pokazuje imię i nazwisko bez zmian, druga pozwala wpisać formę odmienioną. Przy pierwszym wystąpieniu w danym wpisie pojawia się małe „h”, które prowadzi do strony **Postaci historyczne**.

Hasła postaci trzymasz w pliku `content/postaci-historyczne.md`:

```
## Bronisław Gembarzewski
lata: 1872–1941
opis: Pułkownik, historyk wojskowości, dyrektor Muzeum Narodowego (1916–1936).
wikipedia: https://pl.wikipedia.org/wiki/Bronisław_Gembarzewski
```

**Zasada:** „h” dostaje prawdziwa osoba, której w tekście dopisujesz coś zmyślonego (działa w historii, ma przypisaną rolę). Osoby, które padają tylko jako tło albo odniesienie (np. czyje regalia, czyj obraz), zostają bez oznaczenia.

Nazwa po `##` musi być taka sama jak w nawiasach (wielkość liter i polskie znaki nie mają znaczenia). Na stronie indeksu widać tylko postaci z już opublikowanych wpisów, razem z listą wpisów, w których się pojawiają. Jeśli oznaczysz w tekście kogoś, kogo nie ma w pliku, publikacja się uda, a w logu pojawi się ostrzeżenie.

## Tytuł i wstęp śledztwa (opcjonalnie)

Plik `content/sledztwa/01.md` (02, 03… oraz `final.md`):
```
---
tytul: Zegarmistrz z Brzeskiej
---
Krótki wstęp dla Strażnika.
```
Bez tego pliku śledztwo nazywa się „Śledztwo nr 1”.

## Ustawienia

W `config.json`: tytuł, podtytuł, opis, autor i **adres strony** (potrzebny do RSS). Po kupnie domeny zmień `adres` na nową domenę.

## Pierwsze uruchomienie (jednorazowo)

1. Na GitHubie utwórz publiczne repozytorium `zew-warszawy` i wrzuć do niego wszystkie pliki z tego folderu (łącznie z ukrytym folderem `.github`).
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. W `config.json` zamień `LOGIN` na swoją nazwę użytkownika.
4. Zakładka **Actions**: pierwsza publikacja ruszy sama po wrzuceniu plików. Strona będzie pod adresem `https://LOGIN.github.io/zew-warszawy/` (u nas: https://zewwarszawy.pl – domena ustawiona w Settings → Pages → Custom domain).
5. (Zrobione) Przykładowe wpisy zostały usunięte, a `content/sledztwa/01.md` ma już tytuł pierwszego śledztwa.

Uwaga: GitHub wyłącza zaplanowane, codzienne przebudowy w repozytorium, w którym przez 60 dni nic się nie zmieniło. Przy codziennym pisaniu to nie problem, ale jeśli wrzucisz wpisy na dwa miesiące do przodu i zrobisz przerwę, zajrzyj do zakładki Actions.

## Własna domena (później)

**Settings → Pages → Custom domain**, wpisz domenę, a u rejestratora domeny ustaw rekordy DNS według instrukcji GitHuba. Potem zmień `adres` w `config.json`.

## Podgląd na własnym komputerze (opcjonalnie)

Z zainstalowanym Node.js:
- `node build.js --wszystko` buduje stronę do folderu `public/` razem z przyszłymi wpisami;
- `node build.js --dzis=2027-01-03` buduje stronę tak, jak będzie wyglądać danego dnia.

Otwórz `public/index.html` w przeglądarce.
