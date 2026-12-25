# Worker Tower Crawlera: wyniki i zgłoszenia diagnostyczne

Cloudflare Worker + baza D1. Gra wysyła wynik po śmierci i pobiera najlepsze wyniki wszystkich graczy (`/scores`), a tester może wysłać autorowi raport diagnostyczny z klawisza F9 (`/reports`, krok 57).

## Wdrożenie (raz)

1. `cd worker`
2. `npx wrangler login`
3. `npx wrangler d1 create tower-crawler-scores` — skopiuj `database_id` do `wrangler.toml`.
4. `npx wrangler d1 execute tower-crawler-scores --remote --file=schema.sql`
5. `npx wrangler deploy` — zapisz adres workera, np. `https://tower-crawler-scores.<konto>.workers.dev`.
6. W katalogu gry utwórz `.env.production` (i ewentualnie `.env.local` do `npm run dev`):
   `VITE_SCORES_URL=https://tower-crawler-scores.<konto>.workers.dev`
7. `npm run deploy:pages` — nowa wersja gry korzysta ze wspólnej listy.

Bez `VITE_SCORES_URL` gra działa jak dawniej: tylko lista lokalna.

## Ochrona

- Wynik liczy przeglądarka, więc da się go sfałszować. Worker odrzuca tylko oczywiste bzdury
  (ujemne, ponad 1 000 000 złota, piętro poza 1–100, data spoza ±1 doby, imię z niedozwolonymi znakami lub dłuższe niż 12).
- Zapis tylko z adresów w `ALLOWED_ORIGINS` (strona gry i `localhost:5173`).
- Do 10 wpisów na 10 minut z jednego adresu IP (IP trzymamy jako skrót SHA-256 z sekretną solą `IP_SALT`: `npx wrangler secret put IP_SALT`; bez soli skrót da się odwrócić brute-forcem).
- Darmowy plan Cloudflare (Workers + D1) z zapasem wystarcza na grę testerów.

## Aktualizacja bazy utworzonej przed imionami

Schemat od początku ma kolumnę `name`, więc nic nie trzeba migrować — wystarczy `npx wrangler deploy`.

## Bohater przy wpisie (krok 89) — wymaga migracji przed wdrożeniem

Gra wysyła pole `hero` (`barbarian` / `sorceress` / `archer`), a worker je zapisuje i zwraca w `GET /scores`.
Kolejność jest ważna — **najpierw migracja, potem wdrożenie** (nowy worker czyta kolumnę `hero`; bez niej `GET /scores` zwróci 500):

1. `cd worker`
2. `npx wrangler d1 execute tower-crawler-scores --remote --file=migrations/0002_scores_hero.sql` (jednorazowo; dla nowej bazy wystarczy `schema.sql`)
3. `npx wrangler deploy`

Zgodność: stare wpisy mają `hero = null` i na tablicy są bez oznaczenia. Stary worker ignoruje pole `hero`, więc nowa gra działa z nim dalej (tylko bez oznaczeń na wspólnej liście); stara gra działa z nowym workerem (wpisy bez bohatera).

## Zgłoszenia diagnostyczne (`/reports`, krok 57)

| Metoda i ścieżka | Kto | Działanie |
|---|---|---|
| `POST /reports` | gra (tylko z `ALLOWED_ORIGINS`) | przyjęcie koperty zgłoszenia: `201 {ok,id}`, `200 {duplicate}`, `400 {reason}`, `403`, `413`, `429` + `Retry-After`, `503` |
| `GET /reports?limit&kind&since&floor` | autor (nagłówek `Authorization: Bearer <REPORTS_TOKEN>` albo `X-Reports-Token: <REPORTS_TOKEN>`) | lista metadanych, najnowsze pierwsze |
| `GET /reports/:id` | autor | pełne zgłoszenie (tekst + załączniki, bez skrótu IP) |
| `DELETE /reports/:id` | autor | usunięcie |
| cron 03:17 UTC | Cloudflare | usuwa zgłoszenia starsze niż 30 dni |

Bez ustawionego sekretu `REPORTS_TOKEN` (albo z błędnym tokenem) trasy autora zwracają 404 — nie wiadomo, że istnieją.

### Wdrożenie (po aktualizacji kodu)

1. `cd worker`
2. `npx wrangler d1 execute tower-crawler-scores --remote --file=schema.sql` — dopisuje tabelę `reports` (polecenie jest bezpieczne do powtórzenia).
3. `npx wrangler secret put REPORTS_TOKEN` — wpisz długi losowy token (to hasło do odczytu zgłoszeń).
4. `npx wrangler deploy` — publikuje też cron czyszczący.
5. W katalogu gry `.env.production` zostaje bez zmian (`VITE_SCORES_URL`); przycisk „Wyślij autorowi” w F9 pojawia się, gdy adres jest ustawiony. `npm run deploy:pages` publikuje grę.

### Odczyt zgłoszeń

Nagłówek `X-Reports-Token: $TOKEN` (ma pierwszeństwo) albo `Authorization: Bearer $TOKEN` — w przykładach niżej wystarczy zamienić jedno na drugie.

```
curl -H "Authorization: Bearer $TOKEN" "https://<worker>/reports?limit=20"
curl -H "Authorization: Bearer $TOKEN" "https://<worker>/reports?kind=crash&since=1800000000000"
curl -H "Authorization: Bearer $TOKEN" "https://<worker>/reports/42"          # pełny wpis
curl -H "Authorization: Bearer $TOKEN" "https://<worker>/reports/42" | jq -r '.attachments[0].data' > nagranie.json   # nagranie wejść → __replay w trybie dev
```

### Limity (`worker/src/reports.js`, `REPORT_LIMITS`)

- Rozmiar: całość ≤ 262 144 znaków, tekst ≤ 80 000, do 2 załączników po ≤ 150 000 znaków; większe → 400/413 (odrzucane już po nagłówku `Content-Length`, zanim treść trafi do pamięci).
- Z jednego adresu IP (skrót): 5 zgłoszeń na godzinę, 20 na dobę. Globalny bezpiecznik: 1000 zgłoszeń na dobę (503).
- Deduplikacja: ta sama treść od tego samego klienta w ciągu 24 h nie jest zapisywana (200 `duplicate`) i nie zużywa limitu.
- Retencja: 30 dni (cron + sprzątanie co ok. 50. zgłoszenie).
- Gra dodatkowo ogranicza wysyłkę: co najmniej minuta odstępu i 3 zgłoszenia na sesję, wyłącznie ręcznie.
- Orientacyjnie (darmowy plan Cloudflare — sprawdź aktualne limity w ich dokumentacji): to kilka zapisów na zgłoszenie, a limity zostały dobrane tak, by nawet zalew nie zbliżył się do dobowych limitów żądań i zapisów D1.

## Tablica aren bossów (krok 91a)

Areny bossów mają osobną listę: `GET /arena-scores?limit=N` i `POST /arena-scores` (ten sam kształt wpisu co `/scores`; `floor` = osiągnięta arena). Kolejność: najpierw arena, potem złoto. Limity (10 wpisów / 10 min z adresu, 500 na dobę) liczone osobno dla każdej tablicy.
Kolejność wdrożenia — **najpierw migracja, potem worker**:
1. `npx wrangler d1 execute tower-crawler-scores --remote --file=migrations/0003_arena_scores.sql` (bezpieczne do powtórzenia)
2. `npx wrangler deploy`

## Tablica co-op (krok 108)

Co-op ma osobną listę drużyn: `GET /coop-scores?limit=N` i `POST /coop-scores` (kształt jak `/scores` plus opcjonalne `partner` — bohater P2, ten sam wzorzec co `hero`). Kolejność: złoto, potem piętro. Limity liczone osobno.
Kolejność wdrożenia — **najpierw migracja, potem worker**:
1. `npx wrangler d1 execute tower-crawler-scores --remote --file=migrations/0004_coop_scores.sql` (bezpieczne do powtórzenia)
2. `npx wrangler deploy`

## Czat „Napisz do autora” i ukryta tablica współtwórców (krok 133) — wymaga migracji przed wdrożeniem

Gra wysyła wiadomości testerów jako zgłoszenia `kind: "feedback"` na `POST /reports` (z imieniem w `client.name`). Wiadomości nie są kasowane po 30 dniach i mają własne limity (12 na godzinę, 40 na dobę z adresu).

| Metoda i ścieżka | Kto | Działanie |
|---|---|---|
| `GET /inbox` | autor (w przeglądarce) | strona „Skrzynka autora”: wiadomości z gwiazdkami, współtwórcy, raporty F9; token wpisuje się na stronie |
| `PATCH /reports/:id` ← `{ "stars": 0–3 }` | autor (token) | gwiazdki za wiadomość; suma trafia do tablicy współtwórców |
| `GET /contributors` | autor (token) | ukryta tablica: `client_id, name, stars, feedback_count, report_count, first_at, last_at` |

Wdrożenie (kolejność ważna — nowy worker zapisuje kolumnę `player_name`):

1. `cd worker`
2. `npx wrangler d1 execute tower-crawler-scores --remote --file=migrations/0005_feedback.sql` (jednorazowo)
3. `npx wrangler deploy`
4. Skrzynka: `https://<worker>/inbox`

Stara gra działa z nowym workerem (zgłoszenia bez imienia), a nowa gra ze starym workerem wysyła wiadomości, tylko bez imienia i z 30-dniową retencją.

## Czas runu i rekordy bossów (krok 247)

Wpisy tablic wyników mają opcjonalne pole `time` (czas runu w ms, kolumna `time_ms`). `GET /boss-times` zwraca najlepszy czas na bossa i tryb (`[{ boss, coop, time, name, hero, partner }]`), `POST /boss-times` ← `{ boss, coop, time, name?, hero?, partner? }` zapisuje tylko czas lepszy od rekordu (201; słabszy → 200 `{ kept: true }`).

Kolejność ważna — **najpierw migracja, potem wdrożenie** (nowy worker czyta `time_ms`; bez kolumny `GET /scores` zwróci 500):

1. `cd worker`
2. `npx wrangler d1 execute tower-crawler-scores --remote --file=migrations/0006_times.sql` (jednorazowo; dla nowej bazy wystarczy `schema.sql`)
3. `npx wrangler deploy`

## Reset tablic wyników (krok 202)

`CF_ACCOUNT_ID=<konto> worker/scripts/reset-scores.sh` zlicza wiersze `scores`, `arena_scores`, `coop_scores` i `boss_times` (próba na sucho); z `--apply [--backup-dir katalog]` najpierw zapisuje kopię (JSON + `przywroc-<data>.sql`), potem kasuje te cztery tabele i wypisuje liczby przed i po. Tabele `reports` i `contributors` zostają. Po resecie podbij wersję kluczy tablic w `HIGHSCORE_BOARDS` (`config/lootConfig.ts`), żeby przeglądarki graczy nie przywracały starych wyników.
