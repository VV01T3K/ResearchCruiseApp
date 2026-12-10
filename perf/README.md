# Pomiary wydajności listy zgłoszeń (old vs new)

Narzędzia i surowe wyniki badania wydajności widoku **Zgłoszenia** (`/applications`),
opisanego w pracy inżynierskiej (sekcja o paginacji listy zgłoszeń).
Katalog jest samodzielny: nie importuje kodu aplikacji i nie jest częścią builda ani CI.

| wariant | wersja                                                | lista                                                                                                                                         |
| ------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `old`   | tag `v2.5.1`                                          | `GET /api/CruiseApplications`: wszystkie zgłoszenia naraz, filtrowanie i sortowanie w przeglądarce                                            |
| `new`   | branch `staging` (październik 2026, obecnie w `main`) | `GET /v2/applications`: paginacja kursorowa po 20, doczytywanie przy przewijaniu, wirtualizacja wierszy, filtrowanie i sortowanie na serwerze |

Szczegóły metodyki: [METODYKA.md](METODYKA.md).

## Zawartość

| plik              | rola                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| `seed.mjs`        | deterministyczny generator zgłoszeń zapisujący bezpośrednio do SQL Server (ziarno 42, data referencyjna 2026-09-01) |
| `measure-ui.mjs`  | pomiary w przeglądarce (Playwright, Chromium headless) → `results/results.csv`                                      |
| `measure-api.mjs` | pomiary samego endpointu listy → `results/api-results.csv`, `results/api-all-pages.csv`                             |
| `aggregate.mjs`   | mediana, p95, odchylenie standardowe i wykresy → `summary.csv`, `api-summary.csv`, `charts/`                        |
| `lib/`            | parametry (flagi / zmienne środowiskowe) i logowanie                                                                |

## Wyniki

| plik                                                     | zawartość                                                                                                   |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `results/results.csv`                                    | surowe pomiary w przeglądarce, jeden wiersz = jeden przebieg scenariusza (także odrzucone: `status` ≠ `ok`) |
| `results/api-results.csv`                                | surowe pomiary API                                                                                          |
| `results/api-all-pages.csv`, `api-all-pages-warmups.csv` | ponowny pomiar przypadku „wszystkie strony” (3 rozgrzewkowe + 30) wraz z przebiegami rozgrzewkowymi         |
| `results/raw-backup-20261004-083406/`                    | kopia surowych danych z dnia pomiarów głównych (tylko do odczytu) z sumami `SHA256SUMS`                     |
| `results/final/`                                         | zagregowane wyniki, z których pochodzą tabele w pracy (`key-metrics.md` – zestawienie median)               |

Kontrola integralności:

```bash
cd results/raw-backup-20261004-083406 && sha256sum -c SHA256SUMS
# pomiary Slow 4G zostały wyłącznie dopisane na końcu results.csv:
head -1375 ../results.csv | cmp - results.csv
```

Wykresy nie są przechowywane; można je odtworzyć z surowych danych:

```bash
node aggregate.mjs --out-dir results/regen --individual true          # oś liniowa
node aggregate.mjs --out-dir results/regen/log-y --log-y true --individual true
```

## Uruchomienie

Wymagane: Docker, .NET 10 SDK, Node.js ≥ 20 oraz menedżer pakietów frontendu danej wersji
(Bun dla `staging`, pnpm dla `v2.5.1`).

```bash
cd perf
npm install
npx playwright install chromium
```

1. **Baza i konto administratora** (na branchu `staging`, ma nowszy schemat; v2.5.1 działa na nim bez zmian):
   uruchom bazę z `docker/docker-compose.infra.yml`, raz uruchom backend w trybie Development
   (migracje i konta) i ustaw hasło administratora w `PERF_PASSWORD`
   (alternatywnie `mise run seed`, który tworzy `credentials.log` w katalogu głównym repo).
2. **Dane:** `node seed.mjs --n 1000` (usuwa poprzednie dane testowe i wstawia dokładnie N zgłoszeń),
   `node seed.mjs --remove` sprząta.
3. **Aplikacja w trybie produkcyjnym:** backend `dotnet publish -c Release`, `ASPNETCORE_ENVIRONMENT=Production`
   na `http://localhost:3000`, frontend `build` + `preview` na `http://localhost:4173`.
4. **Pomiary** dla każdego N, osobno dla każdego wariantu:

   ```bash
   node measure-ui.mjs  --variant new --n 1000
   node measure-api.mjs --variant new --n 1000
   node measure-ui.mjs  --variant new --n 1000 --network slow4g --runs 10 \
     --scenarios initial_load,filter_change,sort_change
   ```

Pełna lista parametrów: `node measure-ui.mjs --help`. Każdy parametr można też podać jako zmienną środowiskową.

Dane są deterministyczne, np. dla N = 3000 seeder wypisuje
`Per cruise year: 2022=61, 2023=384, 2024=745, 2025=742, 2026=670, 2027=398`,
a lista administratora ma 2754 wiersze (cudze wersje robocze są niewidoczne).
