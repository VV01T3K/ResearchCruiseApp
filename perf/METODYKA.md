# Metodyka pomiarów

Skrócony opis tego, co i jak mierzą skrypty w tym katalogu. Wyniki: `results/`, zestawienie median:
`results/final/key-metrics.md`.

## Środowisko

| element      | wartość                                                                            |
| ------------ | ---------------------------------------------------------------------------------- |
| sprzęt       | AMD Ryzen 5 9600X (6 rdzeni / 12 wątków), DDR5 6000 MT/s; WSL2: 15 GB RAM, 12 vCPU |
| system       | Windows → WSL2 (Linux 6.18) → kontener deweloperski                                |
| baza danych  | SQL Server 2022 (kontener Docker), ta sama baza i te same dane dla obu wariantów   |
| backend      | ASP.NET Core, .NET 10, `dotnet publish -c Release`, środowisko `Production`        |
| frontend     | build produkcyjny Vite serwowany przez `vite preview`                              |
| przeglądarka | Chromium 153 (Playwright 1.63), headless, okno 1920×1080                           |

Wszystkie komponenty działały na jednym komputerze; odpowiedzi nie były kompresowane w żadnej wersji.

## Dane testowe

`seed.mjs` generuje zgłoszenia bezpośrednio w bazie. Każde zgłoszenie _i_ ma własny generator
pseudolosowy (mulberry32) zainicjowany z (ziarno 42, _i_), a daty liczone są od 2026-09-01,
więc dla danego N dane są identyczne przy każdym uruchomieniu, a mniejsze N jest podzbiorem większego.

- 30 kierowników o aktywności zbliżonej do rozkładu Zipfa;
- daty złożenia z 4 lat przed datą referencyjną, rok rejsu zwykle rok następny;
- status zależny od roku rejsu; okresy rejsu (80%) albo dokładne daty (20%);
- bez rejsów i bez kolekcji formularza A (zadania, publikacje, umowy).

N ∈ {100, 1000, 3000, 5000, 10 000}. Administrator nie widzi cudzych wersji roboczych,
więc lista ma odpowiednio 94, 916, 2754, 4601 i 9189 wierszy.

## Przebieg pomiarów w przeglądarce

- Logowanie raz, przez API, poza pomiarem. Sesja przekazywana do każdego kontekstu
  (old: `localStorage`; new: lokalna odpowiedź na żądanie odświeżenia tokenu, bo refresh token jest rotowany
  i endpoint ma limit żądań). Pozostałe żądania trafiają do prawdziwego backendu.
- Każde wykonanie scenariusza w **nowym kontekście przeglądarki** (pusta pamięć podręczna, brak ciasteczek).
- 3 przebiegi rozgrzewkowe (niezapisywane) + 30 pomiarowych; scenariusze przeplatane w ramach przebiegu.
- Instrumentacja wstrzykiwana przed kodem aplikacji: `PerformanceObserver` (`longtask`, `paint`, LCP)
  i `MutationObserver` (pierwszy wiersz, ostatnia zmiana listy). Pamięć i liczba węzłów DOM z CDP.
- **Koniec operacji:** brak żądań listy w toku i brak zmian DOM listy przez 500 ms; czasem zakończenia jest
  moment ostatniej zmiany DOM (okno ciszy nie jest wliczane).

| scenariusz      | mierzony czas                                                                         |
| --------------- | ------------------------------------------------------------------------------------- |
| `initial_load`  | od startu nawigacji do pierwszego wiersza (`first_row_ms`) i do ustabilizowania listy |
| `scroll_pages`  | przewijanie, aż 60. wiersz znajdzie się w oknie (new: doczytanie 3 stron)             |
| `scroll_all`    | przewijanie do końca listy (new: wszystkie strony), limit 300 s                       |
| `filter_change` | od kliknięcia filtra „Rok rejsu = 2025” do ustabilizowania listy                      |
| `sort_change`   | od kliknięcia sortowania po dacie złożenia do ustabilizowania listy                   |

Główne metryki: czas trwania, Total Blocking Time (suma nadwyżek ponad 50 ms długich zadań w oknie scenariusza),
sterta JS, liczba węzłów DOM, liczba i rozmiar odpowiedzi endpointu listy.

Pomiar uzupełniający Slow 4G (presety Chrome DevTools): N = 1000 i 5000, scenariusze
`initial_load`, `filter_change`, `sort_change`, 3 + 10 przebiegów.

## Pomiary API

Bezpośrednie żądania HTTP (Node.js, jedno połączenie keep-alive, sekwencyjnie), 3 rozgrzewkowe + 30:

| przypadek                                        | wariant | znaczenie                                                      |
| ------------------------------------------------ | ------- | -------------------------------------------------------------- |
| `list_full`                                      | old     | cała lista jednym żądaniem                                     |
| `page_first`, `page_last`                        | new     | pierwsza i ostatnia **pełna** strona                           |
| `page_middle`, `filtered_first`, `filtered_last` | new     | strona ze środka; filtr roku z sortowaniem po dacie            |
| `all_pages`                                      | new     | przejście przez wszystkie strony (`results/api-all-pages.csv`) |

## Agregacja

Statystyki liczone są tylko z przebiegów `status=ok`; liczby pozostałych statusów są w `summary.csv`.
Jako niepełne odrzucane są przebiegi `scroll_all`, które nie dotarły do końca listy. Surowe dane nie są modyfikowane.
Podawane: mediana (główna miara), 95. percentyl (interpolacja liniowa), odchylenie standardowe, średnia, min, max.

## Zdarzenia nietypowe

- **old, N = 10 000:** lista nie wyświetliła się w żadnej próbie (5 × limit 3 min, 2 × limit 10 min),
  mimo że endpoint odpowiadał poprawnie po ok. 19 s.
- **new, `scroll_all`:** przy N = 5000 i 10 000 doczytywanie kilka razy zatrzymało się przed końcem listy;
  przebiegi te wyłączono z obliczeń.

## Ograniczenia

- Wszystko na jednym komputerze; brak opóźnień sieci (poza pomiarem Slow 4G).
- Dane uproszczone (bez rejsów i kolekcji formularza), więc odpowiedzi są lżejsze niż w produkcji.
- Przewijanie jest syntetyczne (stały krok co dwie klatki); czasy przewijania służą do porównania wersji.
- Wersja new różni się od old paginacją, wirtualizacją wierszy oraz implementacją i formatem odpowiedzi endpointu.
