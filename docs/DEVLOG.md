# TOP DOWN — dziennik rozwoju

Dokumentacja zmian i procesu tworzenia gry. Aktualizowana po każdym kroku.

- **Projekt gry (GDD):** [`docs/GDD.md`](GDD.md)
- **Zasady kodu:** [`docs/ZASADY_KODU.md`](ZASADY_KODU.md)
- **Instrukcje dla Claude:** [`CLAUDE.md`](../CLAUDE.md), wczytywane automatycznie w każdej sesji
- **Repozytorium:** `github.com/wvytz/topdown` (prywatne)
- **Znaczniki do wyszukiwania** (Ctrl+F albo `grep`):
  - `#ocena` — oceny i feedback właściciela po testach w grze;
  - `#decyzja` — decyzje projektowe właściciela;
  - temat, np. `#matka-pajakow`, `#pajecze-leze`, `#grzybnia`, `#krol-pajakow`, `#mrok`, `#cmentarzysko`, `#wampirzy-lord`, `#grzybowy-pozeracz`, `#ekran-startowy`, `#ekran-smierci`, `#czarodziejka`, `#lucznik`, `#pieklo`, `#kat-otchlani`, `#palacz`, `#baron-dymu`, `#zadymiona-palarnia`, `#nazwa`, `#upgrade`, `#przemiany`, `#elity`, `#wieza`, `#ruiny`, `#zasadzka`, `#hud`, `#areny-bossow`, `#areny-zmienne`, `#balans`, `#sterowanie`, `#coop`, `#wydajnosc`, `#dzwiek`, `#obraz`, `#gniazdownik`, `#czyhacz`, `#sprzataczki`, `#lustrzana-komnata`, `#feedback`, `#ikonka`, `#brudna-wiedzma`, `#bociani-ogrod`, `#przegladarki`, `#mieszkanie-gracza`, `#minimapa`, `#bot-partner`, `#krol-szlamu`, `#lore`, `#zywe-otoczenie`, `#zaduch`, `#ukryta-komnata`, `#zatopiona-cysterna`, `#komnaty-pulapek`, `#wystroj-biomow`, `#galareta`, `#trudnosc` — wszystko o danym bossie albo biomie (łącz z `#ocena`).

---

## Jak pracujemy

### Cykl jednego kroku

1. **Wybór kroku** z pętli rozgrywki opisanej w GDD. Najpierw solidne podstawy, potem rozbudowa i balans.
2. **Warstwa czysta.** Najpierw powstają typy, zasady i decyzje w czystym TypeScripcie, bez importu Phasera.
3. **Testy logiki (Vitest, `tests/`).** Każdy nowy czysty moduł dostaje testy. Dla generatorów piszemy testy właściwości („dla każdego z setek pięter…”).
4. **Warstwa Phasera.** Encje i menedżery tylko *wykonują* decyzje i rysują.
5. **Weryfikacja w przeglądarce.** Sterujemy grą skryptem przez `window.__game` (tylko w trybie dev): teleport, wymuszone akcje, ręczne kroki pętli. Do tego zrzuty ekranu.
6. **Sprawdzenie i budowanie:** `npm run build`, czyli `tsc --noEmit`, testy i `vite build`. Build nie przejdzie, jeśli testy nie przechodzą.
7. **Wpis w tym pliku.**

### Architektura: izolacja od silnika

| Warstwa | Foldery | Zależy od Phasera? |
|---|---|---|
| Typy domenowe | `src/core/` | nie |
| Zasady i obliczenia | `src/systems/` (HP, cooldowny, dash, geometria walki, skalowanie) | nie |
| Decyzje AI | `src/ai/` (maszyny stanów, plany ataków bossa) | nie |
| Generowanie świata | `src/dungeon/DungeonGenerator.ts`, `EncounterPlanner.ts`, `ShrinePlanner.ts`, `ThronePlanner.ts`, `arenaGates.ts`, `lineOfSight.ts`, `rooms.ts` | nie |
| Strojenie liczb | `src/config/` | nie |
| Encje (widok + fizyka) | `src/entities/` | tak |
| Koordynacja walki | `src/combat/` (EnemyManager, ProjectileManager, BossFight) | tak |
| Renderowanie mapy, efekty, sceny | `src/dungeon/DungeonView.ts`, `src/effects/`, `src/scenes/` | tak |
| Wejście | `src/input/` (klawiatura i mysz zamieniane na abstrakcyjne `PlayerActions`) | tak |
| Obiekty otoczenia | `src/world/` (kapliczka, kraty areny) | tak |
| Zapis danych | `src/persistence/` (rekordy w `localStorage`, magazyn wstrzykiwany) | nie, ale korzysta z API przeglądarki |

**Zasady:**
- Logika zwraca *decyzje*: wektor ruchu, „zacznij atak”, plan ataku. Encja Phasera je wykonuje.
- Czas przekazujemy jawnie jako `now` (ms), więc logika nie zna zegara silnika i da się ją testować.
- Losowość jest deterministyczna (`core/random.ts`, mulberry32): seed runu, z niego seed piętra, z niego osobne seedy dla spotkań i bossa. Ten sam seed daje to samo piętro.
- Wszystkie liczby do balansu siedzą w `src/config/`, nie w logice.
- Grafika to placeholdery geometryczne generowane w `BootScene`.
- TypeScript w trybie strict, łącznie z `noUncheckedIndexedAccess` i `exactOptionalPropertyTypes`.
- **Izolację pilnuje test** `tests/architecture.test.ts`. Plik z warstwy czystej, który zaimportuje Phasera albo moduł silnika (także pośrednio), wywala testy.
  - Warstwa czysta to `core/`, `systems/`, `ai/`, `config/` oraz pliki `dungeon/DungeonGenerator.ts`, `EncounterPlanner.ts`, `lineOfSight.ts` i `rooms.ts`.
  - Nowy czysty plik w `dungeon/` trzeba dopisać do listy w tym teście.

### Uruchamianie

```
npm install
npm run dev          # serwer deweloperski (Vite)
npm test             # testy jednorazowo
npm run test:watch   # testy w trybie obserwacji (przy pracy nad logiką)
npm run build        # typy + testy + build produkcyjny
```

Debug (tylko `npm run dev`): klawisz **B** pokonuje bossa, `window.__game` daje dostęp do gry z konsoli.

---

## Krok 1 — Szkielet projektu

*(Zrobiony w osobnej sesji. Tu tylko podsumowanie stanu, który zastaliśmy.)*

- Vite, TypeScript i Phaser 3 (fizyka Arcade), rozdzielczość logiczna 960×540, skalowanie FIT.
- Gracz (kwadrat) chodzi na WASD i strzałkach. Ruch po skosie ma tę samą prędkość (`MovementSystem`).
- Kamera z interpolacją, zoomem i martwą strefą.
- **Poprawka:** instalacja zależności w tamtej sesji się przerwała (pusty `node_modules`). Zrobiliśmy ponownie `npm install`.

## Krok 2 — Generator pięter

**Cel (GDD §3):** siatka kafli, pokoje łączone korytarzami, punkt startowy i komnata bossa.

- **`DungeonGenerator` (czysty):**
  - Losowe rozmieszczenie pokojów bez nakładania się, z odstępem między nimi.
  - Połączenia: minimalne drzewo rozpinające (algorytm Prima) gwarantuje, że całe piętro jest spójne. Do tego około 25% dodatkowych korytarzy, które tworzą pętle.
  - Korytarze w kształcie litery L, szerokie na 2 kafle.
- Komnata bossa ma schody na środku, najpierw zamknięte (kraty), potem otwarte (złote).
- **`DungeonView`:** tilemapa Phasera z danych, kolizja ze ścianami, podmiana kafla schodów.
- **Przejście piętra:** wejście na otwarte schody, potem wyciemnienie i `scene.restart` z kolejnym numerem piętra.
- **Skalowanie z piętrem:** mapa i liczba pokojów rosną (limit na piętrze 7).
- `HudScene` to osobna scena nakładki, więc nie podlega zoomowi kamery.
- **Weryfikacja:** 500 pięter (piętra 1–10). Każde pole podłogi jest osiągalne ze startu, a start i boss to różne pokoje. W grze potwierdziliśmy kolizje ze ścianami w 4 kierunkach i przejście piętra.

## Krok 3 — Walka (podstawy)

**Cel (GDD §3):** HP, obrażenia, cooldowny, hitboxy, AI jako maszyna stanów, archetypy wręcz i dystansowy.

**Gracz:**
- Cios wręcz w łuku 110° w stronę kursora (LPM).
- Dash na Spacji lub PPM, w trakcie nietykalny.
- Nietykalność po trafieniu (miganie) i odrzut.
- Śmierć, potem R zaczyna nowy run (nowy seed, piętro 1).

**Czyste systemy:**
- `Timer`, `Health`, `AttackCycle` (zamach, potem uderzenie dokładnie raz, potem odnowienie), `DashController`.
- `CombatMath` (łuk ciosu z uwzględnieniem promienia celu, odrzut, skalowanie).
- `EnemyScaling`, `lineOfSight`, `EncounterPlanner`.

**AI (`EnemyBrain`):**
- Stany IDLE, CHASE i ATTACK. Gracza wykrywa tylko w linii wzroku.
- Po jej utracie idzie do ostatniej znanej pozycji gracza, a potem wraca do IDLE. Trafiony wróg rusza do pościgu.
- **Rusher:** podchodzi, przed ciosem świeci na pomarańczowo, trafienie sprawdzane jest dopiero w chwili uderzenia, więc da się uciec.
- **Kiter:** utrzymuje dystans, ucieka z bliska, strzela pociskami.

**Pozostałe:**
- Pociski zatrzymują się na ścianach. Dash przelatuje przez nie bez obrażeń.
- HUD: pasek HP, pasek gotowości dasha, liczba wrogów, ekran śmierci.

**Decyzje:**
- **Mało wrogów:** 1–2 na pokój. Pokój startowy i komnata bossa są puste. Trudność rośnie przez statystyki: +15% HP i +10% obrażeń na piętro.
- **Brak kolizji gracz–zwykły wróg:** gracz nie jest przepychany ani blokowany przez tłum.

**Weryfikacja:**
- Testy logiki przeszły. Wykryły błąd: AI zgłaszało stan sprzed decyzji o rezygnacji z pościgu (poprawione).
- W grze potwierdziliśmy pościg, telegraf, trafienia w obie strony, unik dashem, śmierć i restart.

**Odczucia gracza:** tempo i walka w porządku. Balans robimy później, gdy będzie gotowe podstawowe środowisko.

## Krok 4 — Boss i zamknięcie pętli piętra

**Cel (GDD §2 i §3):** komnata bossa z zablokowanym wyjściem, boss z sekwencyjnymi atakami obszarowymi, a jego pokonanie odblokowuje schody na kolejne piętro.

**Generator:**
- Arena bossa jest teraz umieszczana jako pierwsza i jest duża (11–13 kafli).
- Start to pokój najdalszy od areny, liczony po ścieżce.
- Wcześniej boss trafiał do „najdalszego” pokoju, który bywał mały (5×5).

**Boss „Strażnik Piętra”:**
- **`BossBrain` (czysty):** uśpiony, dopóki gracz nie wejdzie na arenę (albo go nie uderzy). Potem w kółko wykonuje sekwencję **Uderzenie → Nova → Ostrzał**.
- W trakcie ataku stoi w miejscu. Między atakami powoli podchodzi do gracza.
- **Wściekłość** poniżej 50% HP: telegrafy ×0,75, przerwy ×0,6, dodatkowa fala Novy i dodatkowa strefa Ostrzału.

**Plan ataku (`bossAttacks.ts`, czysta funkcja):**
- Cały atak jest rozpisany z góry w czasie: strefy (`AreaStrike`) i fale pocisków (`ProjectileBurst`).
- **Uderzenie:** strefa wokół bossa.
- **Nova:** pierścień 12 pocisków, kolejne fale obrócone o pół kroku, żeby nie było bezpiecznych linii.
- **Ostrzał:** 4 strefy wybuchające kolejno. Pierwsza celuje dokładnie w gracza, pozostałe losowo wokół niego.

**Wykonanie (`BossFight`, Phaser):**
- Rysuje telegrafy: czerwony okrąg z rosnącym wypełnieniem, pulsujący pierścień przed Novą.
- W chwili uderzenia rozstrzyga trafienie (`isHitByAreaStrike`) i wystrzeliwuje pociski.
- Po zwycięstwie otwiera schody.

**Pozostałe:**
- **Wspólny `MeleeResolver`:** cios gracza trafia wszystko, co implementuje `MeleeTarget` (zwykłych wrogów i bossa), bez powielania logiki.
- Boss jest ciężki: nie da się go przepchnąć ani odrzucić, a gracz nie przechodzi przez niego.
- HUD: pasek HP bossa u dołu ekranu, oznaczenie wściekłości, podpowiedź w trakcie walki.
- Skalowanie bossa z piętrem tymi samymi współczynnikami co zwykłych wrogów.
- `ProjectileSpec` przyjmuje teraz kierunek zamiast celu (potrzebne do pierścienia Novy).
- Klawisz B w trybie dev pokonuje bossa, czyli przechodzi tę samą ścieżkę co prawdziwe zwycięstwo.

**Weryfikacja:**
- 480 pięter: arena zawsze co najmniej 11×11, całe piętro spójne, start ≠ arena.
- Testy `BossBrain`:
  - kolejność sekwencji;
  - stanie w miejscu w trakcie ataku;
  - przestrzeganie przerw;
  - wściekłość;
  - czasy i skrócone telegrafy;
  - rozrzut stref;
  - skalowanie z piętrem.
- **W grze:**
  - Boss budzi się po wejściu gracza na arenę i wykonuje wszystkie 3 ataki.
  - Stojący w miejscu gracz traci 56 HP w 9 s.
  - Wściekłość zaczyna się przy 144/300 HP.
  - Po pokonaniu bossa schody się otwierają.
  - Piętro 2 ma silniejszego bossa (345 HP).

## Krok 5 — Testy w repozytorium (Vitest)

**Cel:** testy logiki zapisane na stałe w projekcie. Mają pilnować, żeby kolejne zmiany (balans, nowe mechaniki) niczego po cichu nie zepsuły.

**Narzędzia:**
- **Vitest 4.1.11** w `vitest.config.ts`. Dziedziczy aliasy `@/` z konfiguracji Vite i działa w środowisku Node, bez przeglądarki i bez Phasera.
- **Dlaczego nie Vitest 3:** najpierw zainstalował się Vitest 3, ale `npm audit` pokazał w nim znane podatności (m.in. krytyczną w `tinypool`). Wersja 4.1.11 jest poza zakresem podatności i wspiera Vite 6. Wynik: `found 0 vulnerabilities`.

**Skrypty i konfiguracja:**
- `npm test` i `npm run test:watch`.
- `npm run build` uruchamia teraz także testy.
- `tsconfig.json` obejmuje `tests/`, więc testy też są sprawdzane typami.

**Zestaw testów: 98 testów w 9 plikach.**

| Plik | Co sprawdza |
|---|---|
| `core/random` | determinizm, zakresy, rozróżnianie seedów pięter |
| `dungeon/DungeonGenerator` | 240 pięter: spójność, rodzaje pokojów, rozmiar areny, schody w arenie, ściany na krawędzi, determinizm, skalowanie, błąd przy za małej mapie |
| `dungeon/lineOfSight` | precyzyjne przypadki na mapie z rysunku ASCII |
| `dungeon/EncounterPlanner` | wrogowie tylko w zwykłych pokojach, limity, brak dwóch wrogów na jednym kaflu, proporcje typów |
| `systems/timing` | Timer, AttackCycle (fazy, uderzenie raz), DashController |
| `systems/combat` | Health, CombatMath (łuk przez ±π, promień celu), skalowanie, MeleeResolver |
| `ai/EnemyBrain` | wszystkie przejścia IDLE/CHASE/ATTACK, telegraf, szukanie gracza, `alert`, kiting |
| `ai/BossBrain` | uśpienie, sekwencja, przerwy, stanie w trakcie ataku, wściekłość, plany 3 ataków, trafienie strefą, skalowanie |
| `architecture` | izolacja warstwy czystej od Phasera |

**Pomocnik:** `tests/helpers/floors.ts` buduje piętro z rysunku ASCII, liczy osiągalne pola i daje zestaw wygenerowanych pięter.

**Weryfikacja, że testy łapią błędy:** celowo psuliśmy kod w dwóch miejscach, potem przywróciliśmy pliki.
- Import Phasera w `systems/Timer.ts` wyłapał test architektury.
- Wyłączenie korytarzy w generatorze wyłapały 2 testy spójności pięter.

**Przy pisaniu testów** dwa testy padły z powodu błędów w samych testach, nie w grze:
- Kierunek `-0` zamiast `0` (matematycznie to samo). Kierunki porównujemy teraz po składowych.
- Źle dobrana para punktów w teście linii wzroku: odcinek faktycznie przechodził przez ścianę. Zamieniliśmy go na osobny test zasłonięcia po skosie.

## Krok 6 — Łupy i postęp runu

**Cel (GDD §2):** zbieranie złota i przedmiotów w trakcie eksploracji i walki.

**Co wypada:**

| Źródło | Złoto | Mikstura (+HP) | Przedmiot |
|---|---|---|---|
| Rusher | 1–3 (80%) | 15 HP (12%) | 4% |
| Kiter | 2–4 (80%) | 15 HP (12%) | 5% |
| Boss | 15–25 (zawsze) | 30 HP (zawsze) | zawsze |

Złota przybywa o +20% na każde piętro.

**Przedmioty pasywne** (kumulują się, losowane według wag):

| Przedmiot | Efekt |
|---|---|
| Ostrze | +3 obrażeń |
| Serce | +20 maks. HP |
| Buty | +10% prędkości |
| Rękawice | -12% czasu ataku |
| Klepsydra | -20% odnowienia dasha |

**Limity statystyk:** cooldowny nie spadną poniżej 50% bazowych, a prędkość ruchu nie przekroczy +60%.

**Run przenoszony między piętrami:** `RunSnapshot` (złoto, przedmioty, HP) trafia do `scene.restart`.
- Wcześniej każde piętro zaczynało się od pełnego HP. Teraz HP się przenosi, więc mikstury i Serce mają znaczenie.
- Śmierć zaczyna run od zera.

**Warstwa czysta (bez Phasera, z testami):**
- `core/lootTypes.ts` — typy łupów i postępu.
- `systems/Loot.ts`:
  - `rollLoot`: każdy rodzaj łupu losowany niezależnie;
  - `pickWeightedItem`: losowanie ważone;
  - `splitGold`: podział złota na monety, suma zawsze się zgadza.
- `systems/PlayerLoadout.ts` — `computeLoadout`: bazowe statystyki + przedmioty → finalne statystyki, z limitami.
- `systems/RunState.ts` — złoto, przedmioty, migawka do przeniesienia.
- `Health` umie wystartować z przeniesionym HP i zmienić maksimum. Wzrost maksimum leczy o tę samą wartość.
- Liczby do strojenia są w `config/lootConfig.ts`.

**Warstwa Phasera:**
- `entities/Pickup.ts` i `combat/LootManager.ts`:
  - łupy rozsypują się z miejsca śmierci;
  - po 0,3 s przyciąga je magnes, gdy gracz jest bliżej niż 80 px;
  - zbierają się przy dotknięciu.
- **Mikstury zostają na ziemi, gdy gracz ma pełne HP**, więc można po nie wrócić.
- **Przedmiot:** natychmiastowa podmiana statystyk gracza (`Player.applyLoadout`) i komunikat na ekranie, np. „Ostrze: +3 obrażeń”.
- **Unoszące się napisy:** „+3” przy złocie, „+15 HP” przy miksturze.
- **HUD:** złoto, lista przedmiotów (z krotnością) i podsumowanie po śmierci („Piętro N · złoto X”).
- **Podpięcie:** `EnemyManager` ma callback `onEnemyKilled`, a `BossFight.onDefeated` przekazuje miejsce śmierci bossa. RNG łupów to osobny strumień od seeda piętra.

**Testy: +33, razem 131.**
- Zakresy i szanse zrzutów, w tym statystycznie na 5000 losowaniach.
- Proporcje wag przedmiotów.
- `splitGold` dla wielu kwot.
- Poprawność konfiguracji.
- Każdy przedmiot zmienia właściwą statystykę, kumulowanie, limity, brak mutacji bazowych obiektów.
- Przenoszenie HP i `setMax`.
- `RunState` i migawki.
- Test architektury objął nowe pliki automatycznie.

**Weryfikacja w grze:**
- 7 złota → 5 monet, zebrane.
- Mikstura ignorowana przy pełnym HP, zebrana po obrażeniach (70 → 85).
- Ostrze: obrażenia 12 → 15. Serce: 85/100 → 105/120.
- Zabity wróg zostawia łupy z tabeli.
- Boss: 5 monet, mikstura i przedmiot.
- Przejście na piętro 2 zachowuje złoto, 3 przedmioty i HP 95/120.
- Śmierć pokazuje podsumowanie, R zaczyna czysty run.

**Problem środowiska:** serwer Vite raz nie zauważył zmiany pliku (`BootScene.ts`), prawdopodobnie przez synchronizację OneDrive. Przeglądarka dostała starą wersję modułu (`ITEM_POOL is not defined`), mimo że kod na dysku i typy były poprawne.
- **Obejście:** `touch` pliku albo restart `npm run dev`.
- **Gdyby się powtarzało:** w `vite.config.ts` można włączyć `server.watch.usePolling: true` (kosztem CPU) albo przenieść projekt poza folder OneDrive.

## Krok 7 — Wynik, tablica rekordów i kapliczka

**Decyzje gracza (właściciela projektu):**
- Złoto jest końcowym wynikiem runu.
- Na ekranie śmierci jest skrócona tablica rekordów: top 3, a pod nią miejsce tego runu, jeśli nie trafił na podium.
- Kapliczka daje losowy bonus w zamian za ofiarę złota.
- Bonusy pochodzą z tej samej puli 5 bazowych przedmiotów (trzymamy się tego podejścia).
- Tempo gry ocenione jako przyjemne.

**Konsekwencja projektowa:** ofiara w kapliczce *zmniejsza wynik*. To świadomy wybór „moc teraz kontra punkty na koniec”. Gdyby wynik miał liczyć całe zebrane złoto, wystarczy zmiana w jednym miejscu: `handlePlayerDeath` w `GameScene`.

**Tablica rekordów:**
- **`systems/Highscores.ts` (czysty):**
  - ranking: wynik, przy remisie wyższe piętro; przy pełnym remisie starszy rekord zachowuje miejsce;
  - `insertScore` zwraca prawdziwe miejsce, także gdy wynik wypada poza zapisywane 50;
  - `buildScoreboard` daje podium i osobny wiersz dla runu spoza podium.
- **`persistence/HighscoreStorage.ts`:** nowa warstwa wejścia-wyjścia, bez Phasera.
  - Zapis w `localStorage` pod kluczem `tower-crawler.highscores.v1`.
  - Magazyn jest wstrzykiwany, więc w testach to atrapa.
  - Odporny na brak magazynu (tryb prywatny), uszkodzony JSON i błąd zapisu. Wtedy działa w pamięci, a gra toczy się dalej.
- **Panel śmierci w HUD:** wynik, piętro, miejsce, podium. Bieżący run jest wyróżniony (`► … ◄`, złoty kolor). Run spoza podium pojawia się pod `· · ·`.

**Kapliczka:**
- **`systems/Shrine.ts` (czysty):**
  - koszt: 15 złota na piętrze 1, +30% na każde kolejne;
  - `makeOffering` rozstrzyga ofiarę: odmowa przy użytej kapliczce, braku złota albo pustej puli, w przeciwnym razie losowy przedmiot z wagami jak przy łupach.
- **`dungeon/ShrinePlanner.ts` (czysty):** jedna kapliczka na piętro, na środku losowego zwykłego pokoju. Dopisany do listy warstwy czystej w teście architektury.
- **`world/ShrineSite.ts` (Phaser) i `entities/Shrine.ts`:**
  - w promieniu 40 px pojawia się podpowiedź: `[E] Ofiara: X złota` albo na czerwono `potrzeba X złota`;
  - **E** składa ofiarę;
  - po użyciu kula gaśnie (jedna ofiara na piętro);
  - na ekranie pojawia się komunikat z otrzymanym bonusem.
- `PlayerActions` ma nowe pole `interact` (klawisz E). Obsługuje je scena, nie gracz.
- **Nowy folder `world/`:** obiekty otoczenia, z którymi gracz wchodzi w interakcję. GameScene dostaje gotowy obiekt, zamiast rosnąć o kolejną logikę.

**Testy: +26, razem 157.**
- **Ranking:**
  - kolejność, remisy;
  - miejsce poza limitem zapisu;
  - brak mutacji listy wejściowej.
- **Widok tablicy:** run na podium, run poza podium, mniej wyników niż 3.
- **Magazyn:**
  - trwałość między instancjami;
  - podium i miejsce runu;
  - uszkodzone dane, brak magazynu, błąd zapisu.
- **Kapliczka:**
  - koszt rośnie z piętrem;
  - granica „dokładnie tyle złota, ile kosztuje”;
  - jedna ofiara na piętro, pusta pula;
  - z czasem wypada każdy z 5 przedmiotów;
  - kapliczka stoi tylko w zwykłym pokoju, a bez zwykłych pokojów jej nie ma.
- `RunState.spendGold`.

**Weryfikacja w grze:**
- **Kapliczka:**
  - przy 0 złota pokazuje „potrzeba 15 złota” i E nic nie robi;
  - przy 40 złota E zabiera 15 i daje przedmiot (komunikat „Kapliczka: Klepsydra — -20% odnowienia dasha”), a kula gaśnie;
  - druga ofiara na tym samym piętrze nic nie robi;
  - podpowiedź znika po odejściu.
- **Tablica rekordów (5 runów: 25, 80, 50, 10, 65 złota):**
  - miejsca 1, 1, 2, 4, 2;
  - run z 10 złota wyświetla się pod podium jako „► 4. … ◄”;
  - wyniki przetrwały przeładowanie strony.
- Testowe wpisy usunęliśmy z przeglądarki po weryfikacji.

---

## Krok 8 — Zamykanie areny bossa

**Cel:** walka z bossem bez odwrotu. Po rozpoczęciu walki wejścia do areny zamykają kraty, a po zwycięstwie kraty się podnoszą.

**Decyzja właściciela:** `#decyzja` wyszukiwanie drogi dla wrogów odkładamy na później, bo na razie jest mało istotne.

**Warstwa czysta: `dungeon/arenaGates.ts`** (dopisany do `PURE_FILES` w teście architektury):
- **`findRoomEntrances(floor, room)`:** kafle podłogi w pierścieniu tuż za obrysem pokoju, łącznie z narożnikami (przejście po skosie). To są miejsca na kraty.
- **`isDeepInsideRoom(room, tile, margin)`:** czy kafel leży co najmniej `margin` kafli od krawędzi pokoju.
- **`ArenaGateLock`:** maszyna stanów `Open → Sealed → Released`. `update()` zwraca zmianę do wykonania (`'seal'`, `'release'` albo `null`).
  - Kraty opadają, gdy boss walczy, a gracz stoi w głębi areny (margines 1 kafla). Dzięki temu krata nigdy nie spada na gracza stojącego w przejściu. Boss budzi się już na krawędzi areny, więc przez chwilę da się jeszcze wycofać.
  - Po pokonaniu bossa kraty podnoszą się na stałe.
  - Boss pokonany przed zamknięciem krat (np. klawisz B) nie zamyka ich już nigdy.

**Warstwa Phasera:**
- Nowy kafel `TileType.Gate`: żelazne pręty z pomarańczową obwódką, celowo inne niż czerwone kraty zamkniętych schodów.
  - `DungeonView` nadaje kolizję ścianom i kratom.
  - Krata blokuje gracza, wrogów, bossa, łupy i pociski, bo wszystkie zderzają się z tą samą warstwą.
- **`world/ArenaGates.ts`:** wykonuje decyzje `ArenaGateLock`.
  - Przy zamknięciu: podmiana kafli, błysk na każdej kracie, wstrząs kamery i komunikat „Kraty opadły — nie ma odwrotu!”.
  - Przy otwarciu: przywraca kafle z danych piętra.
- `BossFight` wystawia `isFighting` i `isDefeated`.
- Liczby (margines, wstrząs) są w `ARENA_GATES` w `config/bossConfig.ts`.
- `.claude/launch.json`: druga konfiguracja `dev-alt` na porcie 5174, gdy 5173 zajmuje inny serwer.

**Testy: +12, razem 169.**
- Wejścia na mapach ASCII: korytarze z dwóch stron, pokój bez wejść, wejście po skosie przez narożnik.
- **Test właściwości na 240 piętrach:** arena zawsze ma co najmniej jedno wejście, żadne nie leży w środku areny. Po zamknięciu wejść da się dojść tylko do kafli areny.
- `isDeepInsideRoom`: granice przy marginesie 1 i 0.
- `ArenaGateLock`:
  - śpiący boss nie zamyka krat;
  - kraty czekają, aż gracz zejdzie z krawędzi;
  - zamknięcie następuje tylko raz;
  - otwarcie po zwycięstwie jest trwałe;
  - zwycięstwo przed zamknięciem.

**Weryfikacja w grze (port 5174, ręczne `game.step()`):**
- Gracz na skrajnym kaflu areny budzi bossa, ale kraty zostają otwarte. W głębi areny kraty opadają (2 kafle, kolizja włączona) i pojawia się komunikat.
- Próba ucieczki: gracz pchany w stronę kraty zatrzymuje się na niej (y = 21,4 przy kracie na y = 20). Po zwycięstwie ten sam ruch wyprowadza go z areny (y = 18,5).
- Po pokonaniu bossa kafle wracają do podłogi, stan `released`.

**Znane ograniczenie:** jeśli zwykły wróg stoi w przejściu dokładnie w chwili opadnięcia krat, fizyka wypycha go na jedną ze stron. Zdarza się rzadko i nie psuje gry.

---

## Krok 9 — Atak dystansowy gracza (PPM)

**Cel:** druga broń gracza pod PPM, z własnym ograniczeniem niezależnym od ciosu wręcz.

**Decyzje właściciela:** `#decyzja`
- Strzał ma **ładunki odnawiające się z czasem**: 3 ładunki, każdy wraca po 1,4 s.
- Odrzucone warianty: osobny cooldown (za mało decyzji) i amunicja z łupów (zmieniałaby ekonomię łupów).

**Konsekwencja w sterowaniu:** PPM był dotąd drugim klawiszem dasha. Teraz dash jest tylko pod Spacją, a PPM to strzał. Zgadza się to z GDD, gdzie PPM to „dash lub umiejętność”. README jest zaktualizowane.

**Warstwa czysta:**
- **`systems/ChargePool.ts`:** pula ładunków liczona leniwie z jawnego `now`.
  - Ładunki wracają po jednym.
  - Zużycie w trakcie ładowania nie zeruje postępu kolejnego ładunku.
  - Po napełnieniu odliczanie startuje od następnego strzału.
- **`systems/ShotResolver.ts`:** `resolvePlayerShot` trafia najbliższy cel stykający się z pociskiem, tylko jeden.
  - Odrzut działa w kierunku lotu.
  - Źródłem alarmu dla wroga jest miejsce wystrzału, więc trafiony wróg odwraca się do strzelca.
  - Korzysta z tego samego interfejsu `MeleeTarget` co cios wręcz, więc trafia zwykłych wrogów i bossa bez powielania logiki.
- **`RangedConfig` w `PLAYER_COMBAT.ranged`:** 7 obrażeń (cios wręcz zadaje 12), prędkość 460 px/s, lot 650 ms (ok. 300 px), odstęp między strzałami 200 ms.
  - Strzał celowo jest słabszy od ciosu: ma uzupełniać walkę (Kitery, dobijanie), a nie ją zastępować.
  - Test pilnuje tej relacji.

**Warstwa Phasera:**
- **`InputController`:** nowe pole `shoot`. Przytrzymanie PPM daje serię co 200 ms, dopóki są ładunki. Krótki klik jest zapamiętywany do najbliższej klatki.
- **`Player.tick`:** zwraca teraz `{ struck, shot }` zamiast samego `boolean`.
  - Ładunki przetrwają zdobycie przedmiotu.
  - Przedmioty na razie nie wpływają na strzał.
- **`combat/PlayerShotManager.ts`:** lot pocisków gracza, rozbijanie o ściany i kraty areny, wygasanie.
  - Trafienia rozstrzyga resolver przekazany przez scenę: najpierw wrogowie, potem boss.
  - `EnemyManager` i `BossFight` mają metodę `resolvePlayerShot`.
- **Wygląd:**
  - Pocisk gracza jest turkusowy, odróżnia się od pomarańczowych pocisków wrogów.
  - W HUD pod paskiem dasha są 3 segmenty ładunków w tym samym kolorze. Ładowany segment wypełnia się stopniowo.
  - Linia pomocy u dołu ekranu jest zaktualizowana.

**Testy: +14, razem 183.**
- `ChargePool`:
  - seria do opróżnienia;
  - odnawianie po jednym;
  - limit przy długiej przerwie;
  - zużycie w trakcie ładowania;
  - start odliczania po napełnieniu;
  - gotowość pełnej puli.
- `resolvePlayerShot`:
  - pudło;
  - trafienie na styku promieni;
  - tylko najbliższy cel;
  - kierunek odrzutu i źródło alarmu;
  - zabicie;
  - strzał słabszy od ciosu.

**Weryfikacja w grze (port 5174, ręczne `game.step()`):**
- Przytrzymanie PPM przez ok. 1 s daje dokładnie 3 strzały, potem pula jest pusta i się ładuje.
- Rusher: 30 → 23 HP. Boss: 300 → 293 HP, a strzał go budzi.
- Strzał w ścianę z 1 kafla znika po ok. 130 ms, nie leci przez całe 650 ms.
- HUD pokazuje 1 pełny ładunek, 1 ładowany i 1 pusty.

**Otwarte pytania (balans):**
- **Boss z korytarza:** strzał budzi i rani bossa, zanim gracz wejdzie na arenę, a kraty opadają dopiero wtedy, gdy gracz jest w środku. Teoretycznie da się więc ostrzeliwać bossa z korytarza. Boss podchodzi do gracza, więc w praktyce to trudne, ale warto to sprawdzić w grze.
- **Przedmioty a strzał:** czy Ostrze albo Rękawice mają wzmacniać strzał? Na razie nie wzmacniają.

---

## Krok 10 — Przedmioty z efektem broni

**Cel:** 7 nowych, rzadszych przedmiotów, które zmieniają działanie broni, a nie tylko liczby.

**Decyzje właściciela:** `#decyzja`
- **Zmiana zasady puli.** Do 5 bazowych przedmiotów dochodzi 7 z efektem. Pula ma teraz 12 pozycji i jest opisana w CLAUDE.md.
- **Przedmioty:**
  - trzy zamówione przez właściciela: Szuriken, Elektryczna strzała, Ognista pięść;
  - wszystkie 4 propozycje Claude'a: Kołczan, Wampirzy kieł, Burzowy pęd, Lodowy odłamek.
- **Kumulacja:** kolejne kopie wzmacniają efekt.
- **Elektryczna strzała** działa na wszystkich. Bossa ogłusza krócej i po ogłuszeniu daje mu odporność.
- **Ewolucje przedmiotów** (np. stały ognisty promień, grad ciosów wręcz) to następny krok, do zaprojektowania razem.

**Przedmioty** (pierwsza kopia / każda kolejna; wszystkie liczby w `ITEM_EFFECTS` w `config/lootConfig.ts`):

| Przedmiot | Efekt | Kolejna kopia |
|---|---|---|
| Szuriken | strzał przebija 1 wroga (wiruje w locie) | +1 przebity wróg |
| Elektryczna strzała | strzał ogłusza na 900 ms (boss: 40% czasu, potem 3 s odporności) | +300 ms |
| Ognista pięść | cios podpala: 3 obrażenia co 0,5 s przez 2 s | +2 obrażenia na tyknięcie |
| Kołczan | +1 ładunek strzału (limit 6) | +1 ładunek |
| Wampirzy kieł | cios, który trafi, leczy 2 HP (raz na cios) | +2 HP |
| Burzowy pęd | dash zadaje 10 obrażeń dotkniętym wrogom (każdemu raz na dash) | +6 |
| Lodowy odłamek | strzał spowalnia o 40% na 1,5 s (boss: połowa siły) | +10%, limit 70% |

- **Rzadkość:** każdy przedmiot z efektem ma wagę 3, bazowe mają 5–10. Test pilnuje, żeby przedmiot z efektem był rzadszy od każdego bazowego.
- **Wygląd na ziemi:** przedmiot z efektem to gwiazda ze złotym obrysem, bazowy to romb.

**Warstwa czysta:**
- **`systems/StatusEffects.ts`:** podpalenie, spowolnienie i ogłuszenie na celu.
  - Ten sam status się nie sumuje. Silniejszy lub dłuższy zastępuje słabszy, a ponowne podpalenie odświeża czas, ale nie przyspiesza tykania.
  - Odporność celu (`StatusResistance`) skraca ogłuszenie, osłabia spowolnienie i po ogłuszeniu daje okno odporności.
  - Wrogowie mają `ENEMY_STATUS_RESISTANCE`, a boss `BOSS_STATUS_RESISTANCE`.
- **`systems/WeaponEffects.ts`:** `computeWeaponEffects` zamienia listę przedmiotów na `WeaponEffects`, czyli przebicie, statusy strzału i ciosu, leczenie i obrażenia dasha.
- **`PlayerLoadout`:** niesie teraz `effects`. Kołczan działa jako zwykły modyfikator (`rangedCharges`) z limitem w `STAT_LIMITS`.
- **`Hit`:** ma opcjonalne `status`. Cios, strzał i dash korzystają z tego samego interfejsu `MeleeTarget`.
- **`resolveMeleeSwing`:** zwraca `{ hit, killed }`, bo Wampirzy kieł potrzebuje wiedzieć, czy cios trafił.
- **`resolvePlayerShot`:** pomija cele z `ignore`, czyli już przebite.
- **Nowy `systems/DashStrike.ts`:** `resolveDashSweep` rani dotknięte cele raz na dash.
- **Pozostałe:**
  - `ChargePool.resize`: nowe miejsca od Kołczanu przychodzą naładowane, a trwające ładowanie nie jest przerywane;
  - `AttackCycle.interrupt`: ogłuszenie przerywa zamach wroga;
  - `BossBrain.delay`: ogłuszenie odsuwa kolejny atak bossa. Atak już rozpisany w czasie, z widocznymi telegrafami, dobiega końca.

**Warstwa Phasera:**
- **Wróg:** ogłuszony stoi i nie atakuje, spowolniony chodzi wolniej. Podpalenie tyka w `EnemyManager.update`, a śmierć od ognia przechodzi tą samą ścieżką co zabicie, łącznie z łupami.
- **Boss:**
  - ogłuszony stoi;
  - każdy kolejny atak przesuwa się o czas ogłuszenia;
  - podpalenie może go dobić, wtedy otwierają się schody i kraty.
- **Kolory statusów** (`effects/statusTints.ts`): ogłuszenie żółte, podpalenie migocze pomarańczowo, spowolnienie błękitne. Obrażenia od ognia i od dasha pokazują się jako unoszące się liczby.
- **`PlayerShotManager`:** pocisk pamięta trafione cele i liczbę pozostałych przebić.
- **`GameScene`:** podaje statusy do ciosu, leczy po trafionym ciosie i śledzi trafienia Burzowym pędem osobno dla każdego dasha.
- **HUD:** lista przedmiotów zawija się, bo nazwy są teraz dłuższe.

**Testy: +26, razem 209.**
- Pula: 5 + 7, unikalne id, przedmiot z efektem rzadszy od bazowego, każdy przedmiot ma realne działanie.
- `computeWeaponEffects`:
  - brak efektów bez przedmiotów;
  - każdy przedmiot daje swój efekt;
  - kumulacja;
  - limit spowolnienia;
  - ogłuszenie i spowolnienie naraz.
- Kołczan: limit ładunków, `resize`.
- `StatusEffects`:
  - tykanie podpalenia;
  - odświeżanie;
  - silniejsze podpalenie wygrywa;
  - spowolnienie;
  - odporność bossa;
  - pełne ogłuszenie zwykłego wroga.
- Trafienia przenoszą statusy, przebicie pomija trafione cele, dash rani raz na dash.
- `AttackCycle.interrupt`, `BossBrain.delay`.

**Weryfikacja w grze (port 5174, ręczne `game.step()`, nieśmiertelność gracza podmieniona w konsoli tylko na czas testu):**
- **Szuriken:** strzał trafia dwóch ustawionych w linii wrogów (30 → 23 obaj). Bez Szurikena dostaje tylko pierwszy.
- **Elektryczna i lodowa strzała:** wróg ogłuszony i stoi w miejscu, prędkość ×0,6. Po 900 ms ogłuszenie mija, a spowolnienie jeszcze trwa.
- **Ognista pięść:** cios 30 → 18, potem podpalenie 18 → 6 (4 tyknięcia po 3).
- **Wampirzy kieł:** trafiony cios leczy +2 HP.
- **Kołczan:** 3 → 4 ładunki.
- **Burzowy pęd:** dash przez wroga 30 → 20, kolejny dash 20 → 10.
- **Boss:** ogłuszony na 360 ms, następny atak przesunięty o 360 ms. Druga strzała w czasie odporności trafia, ale nie ogłusza.
- Testowy wpis rekordów (śmierć gracza w pierwszej próbie testu) został usunięty z `localStorage`.

---

## Krok 11 — Modyfikatory pięter

**Cel (GDD §2.5):** piętra różnią się nie tylko liczbami. Każde piętro od drugiego ma jeden modyfikator.

**Decyzje właściciela:** `#decyzja`
- Pula 6 modyfikatorów zaakceptowana w całości, razem z Mrokiem.
- **Ewolucje przedmiotów odrzucone na obecnym etapie.** Nie komplikujemy sterowania ani działania broni, a wzmacnianie kolejnymi kopiami zostaje. Zmiana jest zapisana w CLAUDE.md i w backlogu.

| Modyfikator | Efekt |
|---|---|
| Gorączka | wrogowie szybsi o 20% |
| Twarda skóra | wrogowie mają +30% HP |
| Złota żyła | +50% złota z wrogów, ale zadają +15% obrażeń |
| Mrok | widać tylko krąg o promieniu 150 px wokół gracza |
| Wyczerpanie | dash i ładunki strzału odnawiają się o 30% wolniej |
| Kapliczka łaski | ofiara kosztuje o połowę mniej |

**Zasady:**
- **Piętro 1 jest zawsze czyste.** Od piętra 2 (`FLOOR_MODIFIER_CONFIG.firstFloor`) każde piętro ma jeden modyfikator.
- **Ten sam modyfikator nigdy nie wypada dwa piętra z rzędu.**
  - Losowanie jest deterministyczne z seeda runu.
  - `floorModifierFor` liczy kolejne piętra od pierwszego z modyfikatorem, więc nie trzeba przenosić stanu między piętrami.
- **„Wrogowie” to zwykli przeciwnicy.** Boss ma własną krzywą trudności i modyfikatory go nie zmieniają.

**Warstwa czysta:**
- `core/floorModifierTypes.ts`: typy.
- `config/floorModifierConfig.ts`: pula i liczby.
- `systems/FloorModifiers.ts`:
  - `floorModifierFor` losuje modyfikator piętra;
  - `floorEffectsOf` uzupełnia brakujące pola wartościami neutralnymi;
  - funkcje `applyFloorTo*` nakładają efekty na wroga, łupy wroga, loadout gracza i kapliczkę.

**Warstwa Phasera:**
- `GameScene` wybiera modyfikator w `create()` i przekazuje efekty:
  - do `EnemyManager` (definicje wrogów);
  - do łupów wrogów;
  - do `currentLoadout()` (Wyczerpanie);
  - do `ShrineSite`, który dostaje teraz `config` zamiast stałej.
- **`effects/DarknessOverlay.ts`:** tekstura canvas 1800×1800 z gradientem radialnym (miękka krawędź kręgu), przesuwana za graczem. Leży nad encjami i telegrafami, pod liczbami obrażeń. Działa czysto wizualnie.
- **HUD:** nazwa i opis modyfikatora obok numeru piętra. Na start piętra pojawia się komunikat (4,5 s).

**Testy: +14.**
- Piętro 1 jest czyste, od piętra 2 zawsze jest modyfikator.
- Determinizm.
- Brak powtórzeń dwa piętra z rzędu (200 runów × 8 pięter).
- Każdy modyfikator z czasem wypada; pusta pula nic nie daje.
- Efekt każdego modyfikatora z osobna; brak modyfikatora nic nie zmienia.

**Weryfikacja w grze (port 5174):** seedy z każdym modyfikatorem na piętrze 2 znalezione przez import modułu w konsoli.
- **Mrok:** krąg widoczności z miękką krawędzią, opis w HUD (zrzut ekranu).
- **Gorączka:** prędkość Rushera 115 → 138.
- **Twarda skóra:** HP 35 → 46.
- **Złota żyła:** obrażenia 11 → 13.
- **Wyczerpanie:** dash 700 → 910 ms, ładunek 1400 → 1820 ms.
- **Kapliczka łaski:** koszt bazowy 15 → 7,5.

---

## Krok 12 — Karty nagrody za bossa

**Cel (decyzja właściciela):** `#decyzja` po pokonaniu bossa gra się zatrzymuje, a gracz wybiera jeden z 3 losowych przedmiotów.

**Zasady:**
- **Karty:**
  - 3 różne przedmioty (`BOSS_REWARD.choices`) losowane z wagami z całej puli 12;
  - przedmioty z efektem pojawiają się rzadziej, zgodnie z wagami;
  - losowanie jest deterministyczne z seeda piętra (osobna sól).
- **Łup bossa:** boss zostawia już tylko złoto i miksturę (`BOSS_LOOT.itemChance = 0`). Przedmiot pochodzi wyłącznie z kart.
- **Opis karty:** ikona, nazwa i efekt, rodzaj („przedmiot bazowy” albo złoty „efekt broni”) oraz „nowy” albo „masz już: ×N (wzmocni)”.

**Warstwa czysta:** `systems/RewardChoice.ts`, czyli `rollItemChoices`: losowanie z wagami bez powtórzeń, nie zmienia puli wejściowej.

**Warstwa Phasera:**
- **Nowa scena `scenes/RewardScene.ts`:** przyciemnione tło i 3 karty z podświetleniem po najechaniu.
  - Wybór kliknięciem albo klawiszem 1–3.
  - Wybór następuje na *puszczenie* przycisku, żeby klik nie zamienił się w cios po wznowieniu gry.
- **`GameScene.offerBossReward`:** `scene.pause()` wstrzymuje grę (fizykę, wrogów, pociski i czas sceny), a `scene.launch(Reward)` otwiera karty. Po wyborze gra rusza dalej, a przedmiot dodaje wspólna metoda `grantItem` (ta sama co przy podniesieniu łupu).
- Schody otwierają się jeszcze przed wyświetleniem kart, a złoto i mikstura leżą na ziemi.

**Testy: +8, razem 231.**
- `rollItemChoices`:
  - 3 różne karty;
  - determinizm;
  - mała i pusta pula;
  - brak mutacji puli;
  - częstsze przedmioty częściej, a każdy przedmiot czasem trafia na kartę.
- Test łupów bossa zaktualizowany: tylko złoto i mikstura.

**Weryfikacja w grze (port 5174):**
- Klawisz B (pokonanie bossa) wstrzymuje GameScene i pokazuje 3 karty (Ostrze, Serce, Elektryczna strzała; zrzut ekranu).
- Prawdziwy klawisz „3”: Elektryczna strzała dodana, efekt aktywny, komunikat widoczny, gra wznowiona, schody otwarte.
- Kliknięcie myszą w kartę 1 na innym piętrze: Buty dodane, gra wznowiona.

---

## Krok 13 — Sprite'y postaci i ochrona kart nagrody

**Zgłoszenie właściciela z testów:** na pierwszych piętrach karty nagrody mignęły i zniknęły. Przypadkowe kliknięcie LPM wybrało przedmiot mimochodem. Gracz zwykle trzyma LPM w walce, gdy boss pada, a stara wersja wybierała kartę już na samo *puszczenie* przycisku nad kartą.

**Ochrona kart (`RewardScene`):**
- **Uaktywnienie po czasie:** przez `BOSS_REWARD.armDelayMs` (900 ms) karty są przygaszone i nie reagują. Rozjaśniają się, a aktywne stają się dokładnie po zakończeniu rozjaśniania. Podpowiedź „Wybierz nagrodę…” pojawia się dopiero wtedy.
- **Pełne kliknięcie:** wciśnięcie *i* puszczenie przycisku na tej samej karcie, po uaktywnieniu. Puszczenie przycisku trzymanego od walki niczego nie wybiera, a zjechanie z karty kasuje wciśnięcie.
- **Klawisze 1–3:** liczą się tylko wtedy, gdy zostały wciśnięte po uaktywnieniu kart.

**Sprite'y (paczka „Long-handed arcade slasher”, handoff właściciela):**
- **Pliki** są w `public/assets/sprites/`:
  - `blond-barbarian_walk.png`: bohater;
  - `trashcan-man_walk.png`: Rusher;
  - `demon-mage_float-cast.png`: Kiter;
  - `demon-mage_orb.png`: pocisk maga.
- **Format:** komórka 48×48 z pivotem w środku, postać ma ok. 32 px. Wiersze to 8 kierunków (N, NE, … NW), animacje mają 6 fps.
- **Boss** zostaje na razie geometryczny, bo nie ma dla niego sprite'a.
- **`config/spriteConfig.ts` (czysty):**
  - opis arkuszy przepisany z `sprites.json`;
  - przypisanie wyglądu do archetypów (`ENEMY_VISUALS`, `PLAYER_VISUAL`);
  - parametry pocisku maga;
  - `animationKey`.
- **`systems/Facing.ts` (czysty):**
  - `facingDirection` zamienia wektor na wiersz arkusza wg reguły z handoffu `round(kąt/45) % 8`, gdzie 0° to góra, a kąt rośnie zgodnie z zegarem;
  - wektor zerowy zachowuje kierunek;
  - `sheetFrameIndex` liczy indeks klatki w arkuszu.
- **Phaser:**
  - `effects/spriteAnimations.ts`: ładowanie arkuszy w `BootScene.preload` i rejestracja animacji, osobnej dla każdej pary (animacja, kierunek).
  - `entities/DirectionalAnimator.ts`: encja mówi tylko, dokąd patrzy i co robi. Zmiana kierunku w trakcie chodu zachowuje klatkę, a ta sama animacja nie restartuje się co klatkę.
- **Zachowanie postaci:**
  - **Barbarzyńca:** patrzy tam, gdzie celuje mysz, i idzie, gdy się porusza. Ciało fizyczne zostaje 24×24 pośrodku klatki 48×48, więc kolizje są bez zmian.
  - **Wrogowie:** ciało okrągłe o promieniu z definicji, wyśrodkowane w klatce. Patrzą w kierunku ruchu, a stojąc — na widocznego gracza.
  - **Rusher:** chodzi albo stoi. Pomarańczowy telegraf zamachu zostaje.
  - **Mag:** cały czas się unosi. W zamachu odwraca się do gracza i rzuca; animacja rzutu trwa dokładnie `windupMs`, więc kula wylatuje razem z końcem rzutu. Logika walki zostaje nadrzędna, a animacja tylko się do niej dopasowuje.
- **Pocisk maga:** animowana zielona kula (`Projectile` jest teraz animowalnym sprite'em). Startuje 13 px przed magiem, jak w handoffie. Ciało ma ten sam promień co wcześniej, wyśrodkowane w klatce 16×16.
- **Porządki:** usunięte geometryczne placeholdery gracza i wrogów (`TextureKey.Player`, `enemyTextureKey`, `PLAYER_COLOR`).

**Testy: +16, razem 247.**
- `facingDirection`: 8 kierunków, zaokrąglanie do najbliższego, wektor zerowy.
- `sheetFrameIndex`.
- Arkusze:
  - każdy plik PNG istnieje, a jego wymiary odczytane z nagłówka zgadzają się z konfiguracją;
  - wiersze to kierunki, a klatki animacji mieszczą się w wierszu;
  - gracz i wrogowie używają istniejących animacji;
  - klucze animacji są unikalne.

**Weryfikacja w grze (port 5174):**
- **Sprite'y:** barbarzyńca, Rusher i mag używają swoich arkuszy i animacji (zrzut ekranu). Ciała fizyczne: gracz 24×24 z przesunięciem 12, Rusher okrąg 22 px.
- **Rzut maga:** zaczyna się razem z zamachem, 100 ms na klatkę (4 × 100 = 400 ms = `windupMs`). Kula wylatuje po 25 klatkach (400 ms), 13 px przed magiem, z wyśrodkowanym ciałem.
- **Karty:**
  - prawdziwy klik w kartę w pierwszej chwili jest ignorowany;
  - rozjaśnianie trwa 0 → 0,87 s, a karty uaktywniają się przy pełnej widoczności;
  - samo puszczenie przycisku nad kartą jest ignorowane;
  - prawdziwy klik po uaktywnieniu wybiera kartę (Wampirzy kieł) i wznawia grę.
- **Uwaga do testów w panelu w tle:** menedżer tweenów Phasera liczy czas z zegara ściennego, więc przy ręcznym `game.step()` trzeba robić prawdziwe przerwy między krokami.

---

## Krok 14 — Balans: przegląd liczb i testy balansu

**Zlecenie właściciela:** „popraw balans”, bez konkretnych objawów z testów. Właściciel przygotowuje w tym czasie sprite bossa.

**Podejście:** zamiast zgadywać, przeliczyliśmy liczby z `config/` dla pięter 1–10 przy typowym przebiegu runu: ile ciosów potrzeba na wroga i bossa, ile złota daje piętro, ile daje każdy przedmiot z efektem. Zmieniamy tylko to, co wyraźnie odstaje. Resztę stroimy po testach właściciela.

**Wnioski z przeglądu (bez zmian):**
- **Krzywa wrogów jest w porządku:**
  - na piętrze 1 Rusher pada od 3 ciosów, a Kiter od 2;
  - na piętrze 10 bez przedmiotów potrzeba 6 ciosów;
  - z Ostrzami wybieranymi z kart zostaje ok. 3 ciosów, więc trudność zależy od wyborów gracza.
- **Boss na piętrze 1:** 25 ciosów bez przedmiotów, czyli walka, a nie formalność.
- **Ekonomia:** ofiara w kapliczce kosztuje przez cały run ok. 40–45% oczekiwanego złota z piętra, więc wybór „moc teraz kontra wynik” pozostaje realny.
- **Strzał** zostaje bez zmian, bo właściciel ocenił go dobrze. Pełna seria ładunków (3 × 7) zabija Kitera z piętra 1.

**Poprawki (dwa przedmioty z kroku 10 odstawały):**

| Co | Przed | Po | Dlaczego |
|---|---|---|---|
| Wampirzy kieł | 2 HP za każdy trafiony cios (co 0,32 s) = 6,25 HP/s | najwyżej raz na 0,7 s = ok. 2,9 HP/s | wcześniej ok. 60% obrażeń Rushera (10/s); kieł unieważniał zagrożenie zwykłych wrogów |
| Elektryczna strzała na zwykłych wrogach | ogłuszenie 0,9 s + odporność 0,5 s = do 64% czasu w ogłuszeniu | odporność 1,2 s = najwyżej ok. 43% | przy 3 ładunkach dało się trzymać wroga w ogłuszeniu bez przerwy |

**Kod:**
- `ITEM_EFFECTS.vampireFang.cooldownMs`, w `WeaponEffects` jako `meleeHealCooldownMs` (0 bez kła).
- `GameScene` pilnuje odstępu `Timer`em, który resetuje się z piętrem.
- `ENEMY_STATUS_RESISTANCE.stunImmunityMs`: 500 → 1200. Odporność bossa się nie zmienia.

**Nowe testy `tests/balance/balance.test.ts` (+9, razem 256).** Mają szerokie progi: pilnują kształtu krzywej, a nie dokładnych liczb.
- Piętro 1: Rusher od 3 ciosów, Kiter od 2. Piętro 10 bez przedmiotów: ≤ 7 ciosów.
- HP i obrażenia wrogów i bossa nie maleją z piętrem.
- Boss na piętrze 1: 20–30 ciosów.
- Strzał słabszy od ciosu, ale seria ładunków zabija Kitera z piętra 1.
- Ofiara w kapliczce kosztuje 25–60% oczekiwanego złota z piętra, na każdym piętrze 1–10.
- Przedmioty z efektem:
  - Wampirzy kieł leczy ≤ ~1/3 DPS Rushera;
  - Elektryczna strzała (1–2 kopie) ogłusza ≤ 50% czasu;
  - podpalenie daje < 50% DPS ciosów.
- **Sprawdzone:** na starych wartościach testy kła i strzały nie przechodzą, a na nowych przechodzą.

**Korekta w trakcie pracy:** pierwsze szacunki w rozmowie z właścicielem były zawyżone. Podałem ~7,4 obrażeń/s Rushera, a jest 10/s, bo cooldown liczy się od początku zamachu. Podałem też „ponad 150 HP” leczenia w walce z bossem, a jest najwyżej ok. 50 HP, bo leczenie ogranicza liczba trafień, nie czas walki. Wniosek o poprawce się nie zmienił, liczby w tabeli powyżej są poprawne.

**Weryfikacja w grze (port 5174):** gracz z kłem bije wroga bez przerwy. Leczenie pada co 960 ms (pierwszy cios po upływie 0,7 s), czyli co trzeci cios.

**Do decyzji właściciela (backlog):** ostrzał bossa z korytarza przed opadnięciem krat.

**Ocena właściciela po teście:** `#ocena` gra wydaje się trudniejsza, co mu się podoba — kierunek jest dobry. Nie łagodzimy trudności przy kolejnych zmianach bez sygnału z testów.

---

## Krok 15 — Sprite bossa (Sludge King)

**Materiał od właściciela:** `sludge-king_move-spit.png` (768×768) i `sludge-king_glob.png` (64×16), zapisane w `OneDrive\Pictures\sprites`. Tym razem bez `sprites.json`, więc układ odczytaliśmy z obrazu (powiększone wiersze N i S):
- komórka 96×96, czyli dwa razy więcej niż u zwykłych postaci;
- 8 wierszy kierunków jak w pierwszej paczce (0 = N, zgodnie z zegarem);
- kolumny 0–3 to ruch (kołysanie), a kolumny 4–7 plucie (nadymanie, otwarcie paszczy, w kolumnie 7 wylatuje kula);
- kula ma 4 klatki 16×16.

**Zasady ustalone z właścicielem (zapisane w CLAUDE.md):**
- **Sprite'y:** właściciel zapisuje je w `OneDrive\Pictures\sprites`, a Claude kopiuje je do `public/assets/sprites` i opisuje w `config/spriteConfig.ts`. Najlepiej z krótkim opisem układu klatek; bez niego układ odczytujemy z obrazu.
- **Trudność:** gra ma być wymagająca. Nie łagodzimy trudności bez sygnału z testów właściciela (notatka do kroku 14).

**Przypisanie animacji (decyzja Claude'a, do korekty przez właściciela):**
- **Ruch** gra w pętli, także w miejscu, bo działa jak oddech.
- **Uśpiony boss** patrzy w kamerę (S). W walce zawsze patrzy na gracza.
- **Plucie przed Novą i Ostrzałem.** Animacja trwa do pierwszego wystrzału albo wybuchu (`attackLeadTimeMs`, czyli telegraf, krótszy przy wściekłości), a ostatnia klatka trzyma się do końca ataku.
- **Uderzenie bez plucia,** bo strefa wokół bossa jest czytelna sama w sobie.
- **Fale Novy** to animowane kule szlamu zamiast pomarańczowych kółek.
- **Ogłuszony boss** zamiera w bieżącej klatce.

**Kod:**
- `config/spriteConfig.ts`: arkusze `sludgeKing` i `sludgeGlob`, `BOSS_VISUAL` (z listą ataków z pluciem), `BOSS_PROJECTILE_VISUAL`.
- `ai/bossAttacks.ts` (czysty): `attackLeadTimeMs(plan, now)`, czyli czas do pierwszego wystrzału lub wybuchu.
- `entities/Boss.ts`:
  - sprite z arkusza;
  - ciało o promieniu z definicji wyśrodkowane w klatce 96×96, więc kolizje bez zmian;
  - `updateAnimation` wybiera animację.
- `DirectionalAnimator.restart`: kolejne plucie w tym samym kierunku zaczyna się od pierwszej klatki.
- Usunięta geometryczna tekstura bossa (`TextureKey.Boss`).

**Testy: +5, razem 261.**
- `attackLeadTimeMs`: Nova, Uderzenie, Ostrzał, skrócenie przy wściekłości, plan, który już minął, pusty plan.
- Test arkuszy sam objął nowe pliki: wymiary PNG, wiersze i klatki.
- Boss dopisany do testu „używane animacje istnieją”.

**Weryfikacja w grze (port 5174):**
- Uśpiony boss: `move-4` (S), ciało 52 px z przesunięciem 22 w klatce 96×96.
- W walce, z graczem po lewej, kolejno:
  - Uderzenie bez plucia;
  - plucie przed Novą w 3600 ms;
  - 12 kul szlamu w 4304 ms (+700 ms = telegraf Novy);
  - powrót do ruchu w 4608 ms (+300 ms regeneracji);
  - plucie przed Ostrzałem.
- Zrzut ekranu: boss zwrócony do gracza w trakcie plucia, kule Novy, opuszczone kraty.

---

## Krok 16 — Warstwa wizualna: generator kafli v2 i paleta „jasny piaskowiec”

**Zlecenie właściciela:** docelowa warstwa wizualna (tło, głębia, kafelkowanie). Właściciel dostarczył arkusz kafli, JSON, generator w Pythonie i `STYLEGUIDE.md`. Najpierw analiza i plan na kroki 16–19, potem realizacja kroku 16.

**Pomiary z analizy (podstawa decyzji):**
- **Czytelność na podłodze v1:**
  - podłoga v1 ma średnią jasność Y ≈ 0,033;
  - ciało Demon Mage'a ma kontrast z podłogą 1,08:1, czyli praktycznie tę samą jasność;
  - fuga płyt `#1f1c25` ma prawie kolor obrysu postaci `#1b1a22`, więc nawet obrys barbarzyńcy daje tylko 1,4:1;
  - barwa podłogi (~258°) jest w rodzinie fioletu obu ciemnych wrogów.
- **Ściany na wygenerowanych mapach** (20 seedów, piętra 1 i 7):
  - ściany to 75% mapy, a 2/3 z nich leży dalej niż 2 kafle od podłogi;
  - cztery proste maski (7, 11, 13, 14) to ~82% widocznych ścian;
  - ~9% to narożniki, czyli maska 15 z podłogą po skosie, których 4-bitowy autotile nie odróżnia;
  - warianty zniszczeń v1 trafiły w maski 0, 5 i 10, które prawie nie występują.

**Decyzje właściciela (przed krokiem 16):** `#decyzja`
- **Zoom 2,0 (pixel-perfect)** zamiast 1,5. Zasięg Kiterów dostosujemy w logice AI, nie skalowaniem. Wdrożenie w kroku 18.
- **Schody 2×2** (64×64 px). Wdrożenie w generatorze pięter i widoku w krokach 17–18.
- **Cienie środowiska z jedną stałą alfą** — dopisane do STYLEGUIDE.
- **Bez kolidujących obiektów** w krokach 16–19: tylko dekoracje bez wpływu na fizykę i linię wzroku.
- **Paleta C, „jasny piaskowiec”**, wybrana z 4 makiet. Uzasadnienie: gwarancja czytelności walki (WCAG) w centrum akcji; mrok odzyskamy w kroku 19 oświetleniem i winietą.

**Porządki w plikach:**
- generator jest w `tools/tower_ruins_tiles.py`, a jego zależność (Pillow 11.0.0) w `tools/requirements.txt`;
- styleguide jest w `docs/STYLEGUIDE.md`;
- materiały v1 są w `tools/reference/`;
- makiety i robocze arkusze trafiają do `tools/out/` (w `.gitignore`).

**Generator v2:**
- **Paleta to dane:** klasa `Palette` z rolami (podłoga, wierzch, lico i pasma muru, kurz, plamy). Rampy są budowane w OKLCH. Kolory wspólne obsady (złoto, kość, żelazo, błoto) pochodzą ze STYLEGUIDE. Funkcje rysujące nie znają żadnych hexów.
- **Manifest i układ:** arkusz układa się sam (first-fit w 16 kolumnach). Układ jest wspólny dla wszystkich palet, więc zmiana palety lub biomu w grze to tylko inna tekstura przy tych samych indeksach.
- **Stabilne seedy:** `crc32(biom/nazwa)`. Eksport jest deterministyczny: dwa uruchomienia dają identyczne pliki.
- **JSON v2:**
  - indeks klatki, części elementów wielokaflowych (`frames`), warstwa, waga, `flipX`;
  - grupy wariantów;
  - autotile jako dane: maska 4-bit, kafle narożników, pasma odległości, ściany „nad postaciami”, maska cieni.
- **Walidator:**
  - alfa tylko 0 lub 255, poza cieniami o stałej alfie;
  - wszystkie kolory należą do palety;
  - brak czystej czerni i bieli;
  - podłoga nie używa barw zarezerwowanych (fiolet wrogów, zieleń magii).
- **Tryb `--mockup`:**
  - makieta pokoju z korytarzami w zoomie 2,0 z prawdziwymi sprite'ami: mag na zwykłej podłodze, w cieniu pod ścianą i przy kracie;
  - zestawienie palet z wyliczonym kontrastem;
  - pokazuje też przyszłe warstwy, łącznie ze ścianami rysowanymi nad postaciami.
- **Fuga** jest o ton ciemniejsza od płyty, nie w kolorze obrysu. Światło z północy, więc odbijamy kafle tylko w poziomie.

**Arkusz** `public/assets/tilesets/tower_ruins_tileset.{png,json}`: 99 kafli, siatka 16×8 (512×256 px):
- **podłoga:**
  - 8 baz: płyty 16 px, płyty 32 px, płyty mieszane, wytarty środek;
  - 2 wzory 2×2 („wiatraczek”), które łamią siatkę 32 px;
- **nakładki** (przezroczyste, na dowolną bazę): pęknięcia (także 2×1 i 1×2, przez krawędź kafla), wyłomy, gruz, plamy, okruchy, kurz pod ścianami w 3 kierunkach;
- **ściany:**
  - 16 masek;
  - dla masek 7, 11, 13 i 14: drugi wariant oraz pęknięcie i wyłom;
  - maska 15: 4 warianty i 15 kafli narożników wewnętrznych;
  - pasma „przygaszone” (2 kafle od podłogi) i „głębia” (3+);
- **cienie środowiska:** 7 kafli, alfa 0,4;
- **krata:** pozioma i pionowa, każda otwarta, opadająca i zamknięta;
- **schody 2×2** zapieczętowane i otwarte, pieczęć 2×2;
- **rekwizyty z v1:** kolumny, przewrócona kolumna, gruz, kości;
- `floor_pit` usunięty: wyglądał jak przepaść, a w grze nie ma spadania.

**Paleta C — wynik (kontrast WCAG względem średniej jasności podłogi Y = 0,113):**

| Postać | Obrys | Ciało | Δ barwy |
|---|---|---|---|
| Barbarzyńca | 2,68 | 2,58 | 5° |
| Trashcan Man | 2,68 | 2,15 | 176° |
| Demon Mage | 3,01 | 2,10 | 73° |
| Sludge King | 2,68 | 1,53 | 97° |

**STYLEGUIDE:**
- §6: wyjątek dla cieni środowiska (kolor obrysu, stała alfa 0,4, bez gradientów);
- nowa §6a „Kafle otoczenia”: światło z północy, tylko `flipX`, fuga ≠ obrys, barwy zarezerwowane, progi czytelności.

**Testy: +208, razem 469** (`tests/assets/tileset.test.ts` i pomocniczy dekoder `tests/helpers/png.ts`, sam `node:zlib`):
- **Zgodność JSON z PNG:**
  - wymiary arkusza;
  - indeks klatki i części każdego kafla;
  - brak nachodzenia kafli;
  - zawartość zgodna z warstwą: baza podłogi w pełni kryjąca, cienie tylko z alfą 0/0,4, reszta bez półprzezroczystości;
  - grupy i autotile wskazują istniejące kafle;
  - `flipX` tylko dla podłogi i nakładek.
- **Czytelność (progi ze STYLEGUIDE §6a):**
  - każda postać ma obrys ≥ 2:1 oraz ciało ≥ 1,5:1 albo różnicę barwy ≥ 60° przy nasyceniu ≥ 25%;
  - obrys i ciało test wykrywa z obrazu: obrys to najczęstszy kolor krawędzi sylwetki;
  - kontrolnie arkusz v1 z `tools/reference` nie spełnia progów dla żadnej postaci, więc test faktycznie rozróżnia.
- Wartości z testu TS pokrywają się z wyliczeniami generatora.

**Weryfikacja:**
- `npm run build`: typy, 469 testów i build przechodzą;
- makiety obejrzane w powiększeniu: narożniki wewnętrzne domykają obrys, krata, pasy cienia i przejście w głębię działają;
- w grze jeszcze bez zmian, bo arkusz nie jest ładowany — to krok 18.

**Uwaga techniczna:** generator wymaga Pillow (`python -m pip install -r tools/requirements.txt`).

---

## Krok 17 — FloorDressing: czyste dekorowanie piętra i schody 2×2

**Zlecenie właściciela:** czysty moduł FloorDressing z testami jednostkowymi (plan kroków 16–19). Commit kroku 16 wypchnięty jako `cf575f4`.

**`dungeon/FloorDressing.ts` (czysty, w `PURE_FILES`):**
- **Wejście:** `dressFloor(floor, tileset, config, seed)`.
  - Opis arkusza (`TilesetMeta`, typy w `core/tilesetTypes.ts`) dostaje jako obiekt. Plik JSON wczyta warstwa silnika, więc moduł nie robi żadnego wejścia/wyjścia.
  - Seed podaje wywołujący. W kroku 18 będzie to własna sól w `GameScene`, jak przy innych systemach.
- **Wynik:** warstwy do narysowania, każda z indeksami klatek arkusza i flagą odbicia na kafel (`EMPTY_TILE` = nic):
  - `floorBase`, `floorDecal`, `floorFeature`, `envShadow`, `walls`, `overhead`;
  - schody (zamknięte klatki w warstwie elementów, otwarte do podmiany);
  - kraty z orientacją i klatkami trzech stanów.
- **Ściany:**
  - maska 4-bit (brzeg mapy liczy się jako ściana, kraty i schody nie);
  - narożniki: maska 15 z podłogą po skosie dostaje kafel `wall_15_dXX`;
  - pasma odległości Czebyszewa liczone BFS-em w 8 kierunkach: brzeg (1), przygaszone (2), głębia (3+);
  - warianty losujemy wg wag, bez zakazu powtórzeń, bo zakaz zawyżałby udział zniszczeń.
- **Nad postaciami:** `walls` zawiera wszystkie ściany, a `overhead` to kopie murów brzegowych z podłogą od północy, rysowane drugi raz nad postaciami.
- **Podłoga:**
  - najpierw wzory 2×2 w wolnych blokach (odbicie dotyczy całego wzoru, z zamianą części);
  - potem bazy 1×1 pod każdą nie-ścianą, także pod schodami i kratami;
  - sąsiednie bazy (lewa i górna) nigdy nie są tym samym kafelkiem.
- **Nakładki:**
  - tylko na zwykłej podłodze, poza strefą `clearRadius` wokół spawnu, schodów i krat;
  - długie pęknięcia 2×1 i 1×2 kładziemy tylko, gdy oba kafle są wolne;
  - zwykłe nakładki wg wag grup;
  - kurz tylko od strony faktycznego muru (pierwszeństwo: północ, zachód, wschód).
- **Cienie środowiska:** maska N/E/W sąsiednich ścian, zgodnie z arkuszem.
- **Kraty:** na wejściach do areny z `findRoomEntrances`, tych samych co w `ArenaGates`. Wejście z północy lub południa daje kratę poziomą, z boku pionową.
- **Bezpieczniki:** sprawdza zgodność bitów masek z arkuszem i obecność grup oraz kafli. Rozmiar kafla schodów musi być równy `STAIRS_SIZE`. Każda rozbieżność kończy się czytelnym błędem.

**`config/dressingConfig.ts`:**
- gęstości: wzory 2×2 4%, nakładki 10%, długie pęknięcia 1,2%, kurz 35/25/25%, odbicie 50%;
- strefa wolna od nakładek: promień 1;
- nazwy grup i kafli schodów oraz krat.

**Schody 2×2 (decyzja z kroku 16):**
- `STAIRS_SIZE = 2` w `config/gameConfig.ts`;
- generator stawia blok wyśrodkowany w arenie, a `DungeonFloor.stairs` to lewy górny róg bloku;
- czysty `dungeon/stairs.ts` (w `PURE_FILES`): `stairsTiles`, `isStairsTile`, `stairsCenter`;
- `GameScene`: odblokowanie otwiera 4 kafle, wejście na dowolny kafel bloku prowadzi wyżej;
- `BossFight`: boss budzi się na środku bloku;
- do kroku 18 schody rysuje stary tileset, czyli 4 małe schodki.

**Testy: +30, razem 499.**
- **`FloorDressing` (22):**
  - pasma odległości, grupy masek 11, 14, 13, 7 i 4 narożniki;
  - ściany i bazy dokładnie na właściwych kaflach;
  - warstwa nad postaciami;
  - cienie;
  - zakaz powtórzeń baz;
  - kompletne, także odbite, wzory 2×2;
  - nakładki poza strefą wolną;
  - kurz od strony muru;
  - długie pęknięcia;
  - umiarkowana gęstość na wygenerowanych piętrach;
  - schody i kraty z orientacją;
  - determinizm (inny seed = inna podłoga);
  - dane piętra nietknięte;
  - klatki istnieją, a odbite są tylko kafle z `flipX`;
  - konfiguracja wskazuje istniejące grupy;
  - czytelne błędy przy niezgodnym arkuszu.
- **Pozostałe:**
  - `stairs` (3);
  - generator: 4 kafle schodów w arenie i wyśrodkowanie;
  - architektura: +4 czyste pliki.
- **Pomocniki:**
  - `floorFromAscii` rozumie `S` (schody) i `@` (spawn);
  - `tests/helpers/tileset.ts` wczytuje arkusz;
  - test arkusza używa typu z `core/`.
- **Testy mutacyjne (ręcznie, kod przywrócony):** każde z 5 celowych uszkodzeń wywraca właściwy test:
  - wyłączony zakaz powtórzeń baz;
  - zła maska `overhead`;
  - kraty bez strefy wolnej;
  - zły bit narożnika;
  - odbicie wzoru 2×2 bez zamiany części.

**Weryfikacja w grze (port 5174):**
- schody to 4 kafle `StairsLocked` w arenie 11×11, a boss stoi dokładnie na środku bloku (1152, 320);
- po odblokowaniu wszystkie 4 kafle są otwarte;
- wejście na prawy dolny kafel bloku przenosi na piętro 2;
- brak błędów w konsoli.

---

## Krok 18 — Wielowarstwowy DungeonView, arkusz w grze i zoom 2,0

**Zlecenie właściciela:** wielowarstwowy `DungeonView`, ładowanie PNG i JSON arkusza w grze, stały zoom 2,0. Commit kroku 17 wypchnięty jako `8dc81bf`.

**Głębokości rysowania (`config/renderLayers.ts`):**
- `RENDER_DEPTH` to jedno źródło prawdy dla całej sceny;
- wszystkie dotychczasowe liczby w `setDepth` zastąpione nazwami, a wartości rozgrywki bez zmian (telegraf 5 … cios 12);
- tło 0–3,5: podłoga, nakładki, elementy, cienie, ściany, kraty;
- `overhead` 13: nad rozgrywką, pod mrokiem (15) i napisami (20).

**Arkusz w grze:**
- `config/tilesetConfig.ts` opisuje zasób: klucze, ścieżki i wersję formatu;
- `BootScene` ładuje PNG i JSON z `public/assets/tilesets/`;
- geometryczny tileset z `BootScene` i `TILESET_FRAMES` usunięte;
- `GameScene` wywołuje `dressFloor` z solą `DRESSING_SEED_SALT` i przekazuje wynik do widoku.

**`DungeonView` (przepisany):**
- **Warstwy obrazu:** sześć warstw TilemapLayer z FloorDressing (z odbiciem `flipX`) plus warstwa krat, każda na swojej głębokości.
- **Kolizja:** osobna, niewidoczna warstwa logiczna (ściany) z jedną klatką kolizji, więc `putTileAt` nadaje kolizję także kratom opuszczanym w trakcie gry. Menedżery walki i łupów dostają `collisionLayer`.
- **Kraty:**
  - `sealGate` i `releaseGate`: kolizja zmienia się od razu;
  - obraz przechodzi przez klatkę „opada” do „zamknięta” albo „otwarta” (`ARENA_GATES.frameMs` = 90 ms);
  - przed walką widać szczelinę w posadzce.
- **Schody:** `openStairs` podmienia 4 klatki bloku 2×2 na otwarte.
- **`TileType`:** usunięte `StairsOpen` i `Gate`. Stan schodów i krat to stan widoku i kolizji, a dane piętra są stałe.
- **Kontrola arkusza:** niezgodna wersja albo rozmiar kafla kończy się błędem przy starcie piętra.

**Zoom 2,0 (pixel-perfect):**
- **Kamera:** `CAMERA_CONFIG.zoom` = 2. Phaser przy całkowitym zoomie i `roundPixels` przewija kamerę o pełne piksele świata.
- **Martwa strefa:** przeliczona z 80×60 na 60×45 px świata, czyli ta sama część ekranu co przy zoomie 1,5.
- **Skala płótna (`systems/pixelScale.ts`, czysty):**
  - `pixelPerfectScale` dobiera skalę CSS tak, by piksel świata był całkowitą liczbą pikseli urządzenia, z uwzględnieniem `devicePixelRatio`, np. przy skalowaniu Windows 125%;
  - `main.ts` używa `Scale.NONE` i `setZoom` przy każdej zmianie rozmiaru okna;
  - przykłady: 1920×1080 → skala 2 (4 px na piksel świata), 1600×900 → 1,5 (3 px; FIT dałby 1,667 i nierówne piksele);
  - kosztem są cienkie czarne pasy przy krawędziach okna.
- **Mrok:** promień widoczności 150 → 112 px świata, czyli na ekranie tyle samo co wcześniej. To przeliczenie, a nie zmiana trudności.

**Reguła widoku dla wrogów (decyzja właściciela: zasięg Kiterów w logice AI):** `#decyzja`
- **Problem:** przy zoomie 2 widać tylko 480×270 px świata, a Kiter strzela z 280 px (już przy 1,5 mógł strzelać spoza ekranu w pionie).
- **`GUARANTEED_VIEW_HALF`** (`config/gameConfig.ts`): prostokąt wokół gracza, który zawsze jest na ekranie, czyli widok minus luz martwej strefy (210 × 112,5 px).
- **`ENEMY_VIEW_RULE`** (`config/combatConfig.ts`, typ `EnemyViewRule`): margines 16 px i zapas ucieczki 8 px.
- **`EnemyBrain`:**
  - wróg atakuje tylko z tego prostokąta, a spoza niego podchodzi;
  - kiting zeruje składową ucieczki, która wyprowadziłaby go poza ekran, więc nie drga na krawędzi;
  - bez reguły (parametr opcjonalny) zachowanie jest jak dawniej.
- **Liczby wrogów bez zmian** (zasięgi, obrażenia, aggro). Boss bez zmian, bo jego ataki są obszarowe i z telegrafem.

**Drobne:** podpowiedź w HUD „czerwone kraty” → „zakratowane schody”.

**Testy: +17, razem 516.**
- `pixelScale` (5): 1920×1080, 1600×900, DPR 1,25, płótno zawsze w oknie z całkowitym pikselem świata, minimum 1 px.
- `EnemyBrain` (5): poza ekranem w pionie nie strzela, tylko podchodzi; w prostokącie strzela; bez reguły jak dawniej; ucieczka zatrzymana przy krawędzi, także po skosie.
- `RENDER_DEPTH` (3): kolejność tła, tło pod rozgrywką, `overhead` między rozgrywką a mrokiem.
- Arkusz (1): ścieżki z `TILESET_ASSET`, wersja formatu i `TILE_SIZE`.
- Architektura: +3 czyste pliki.

**Weryfikacja w grze** (port 5174, emulowane okno 1600×900, panel w tle, więc ręczne `game.step()`):
- **Skala i kamera:** płótno 1440×810 px wyśrodkowane (skala 1,5), zoom 2, `renderRoundPixels`, przewijanie i widok świata w pełnych pikselach.
- **Warstwy na piętrze 1:**

  | Warstwa | Głębokość | Kafle |
  |---|---|---|
  | floorBase | 0 | 649 (336 odbitych) |
  | floorDecal | 0,5 | 119 |
  | floorFeature | 1 | 4 |
  | envShadow | 2 | 248 |
  | walls | 3 | 1751 |
  | gates | 3,5 | 7 |
  | overhead | 13 | 98 |
  | collision (niewidoczna) | — | 1751 |

- **Kraty:** po wejściu na arenę 7 krat (6 pionowych przy prawej ścianie, 1 pozioma) przechodzi w klatkę „zamknięta” i dostaje kolizję. Po pokonaniu bossa i wyborze karty wracają do „otwartej” bez kolizji.
- **Schody:** po pokonaniu bossa 4 klatki bloku podmienione na otwarte (zrzut ekranu).
- **Overhead:** gracz przy dolnej ścianie pokoju — kafel overhead (głębokość 13) przykrywa wystający dół sprite'a.
- **Wrogowie** mają regułę widoku 210 × 112,5 px.
- Brak błędów w konsoli.

**Uwaga do weryfikacji:** w trakcie testu gracz zginął od bossa (ręczne kroki), więc w pamięci wbudowanej przeglądarki został wpis 0 złota na tablicy rekordów.

---

## Krok 19a — Światło: mrok z winietą, pochodnie, pyłki, cienie postaci

**Zlecenie właściciela:** realizacja planu technicznego. Commit kroku 18 wypchnięty jako `836a9ae`.

**Decyzje właściciela:** `#decyzja`
- podział kroku 19 na 19a (światło, winieta, pochodnie, pyłki, cienie) i 19b (ślady walki, detale ścian, bruk);
- twarde pasma światła bez ditheringu (bez migotania pikseli);
- pochodnie generowane proceduralnie w palecie C;
- najwyżej 30% przyciemnienia na krawędziach kadru, z obrysem wrogów ≥ 2:1.

**Wynik testu WCAG zmienił profil mroku.**
- Mrok nakładany na GPU miesza kolory w sRGB, a to obniża kontrast obrysu szybciej, niż zakładał mój plan:

  | Przyciemnienie | Najsłabszy obrys |
  |---|---|
  | 20% | 2,11 |
  | 25% | 2,01 |
  | 30% | 1,89 |

- Obu warunków nie da się spełnić naraz w całym kadrze. Rozwiązanie zgodne z celem właściciela:
  - 30% zostaje, ale tylko przy samych krawędziach kadru;
  - w prostokącie, z którego wróg może atakować (`GUARANTEED_VIEW_HALF`, reguła widoku z kroku 18), mrok ma najwyżej 20%;
  - stąd `edgeRadius` = 320 i 3 pasma: 10/20/30%.
- Wróg, który dopiero podchodzi z samej krawędzi kadru, może tam mieć obrys 1,89:1, ale stamtąd nie atakuje.

**Generator:**
- rampa ognia `FLAME` w palecie: czerwień → pomarańcz → żółć → blask, bez bieli;
- kafel `torch_sconce` (warstwa `wallDecor`): obejma na licu, trzon przed murem;
- `torch_flame_0..3`: płomień z kołysaniem i oddechem ±1 px, bez ciemnego obrysu, bo świeci;
- JSON dostał `colors` (mrok, popiół, ogień, obrys) i `torch.flameBaseY`, więc gra nie ma hexów zapisanych na sztywno;
- arkusz ma teraz 104 kafle.

**Warstwa czysta:**
- **`systems/lighting.ts`:**
  - `banded` (twarde pasma), `ambientDarkness` (mrok wokół gracza);
  - `playerLightStrength` i `pointLightStrength` (siła światła do wycierania mroku);
  - `darknessModifierProfile` („Mrok” w pasmach zamiast miękkiej krawędzi);
  - `buildLightStamp` (stempel 2r × 2r z alfą pasm);
  - `flickerRadius`, `lightTouchesView` (pomijanie świateł poza kadrem), `pixelEllipse` (maska cienia).
- **`dungeon/LightPlanner.ts`** (w `PURE_FILES`):
  - pochodnie tylko na prostych odcinkach górnej ściany pokoju (mur z trzech stron, pod spodem zwykła podłoga);
  - tasowanie i zachłanny wybór z odstępem;
  - limit 2 na pokój, 4 w arenie;
  - własna sól `TORCH_SEED_SALT`.
- **`config/lightingConfig.ts`:**
  - profil mroku;
  - pochodnia: promień 72, skoki −3/0/0/+3, 3 pasma, poświata 16%;
  - pyłki: do 36 naraz, życie 3–6 s, alfa 0,55;
  - cień postaci: alfa 0,4;
  - `TORCH_PLACEMENT`.
- **`spriteConfig`:** `groundShadow` dla bohatera i Rushera. Mag ma cień w sprite'cie, a boss kałużę, więc oba bez.
- **`RENDER_DEPTH`:**
  - `actorShadow` 2,5, `wallDecor` 3,2;
  - `motes` 14: pod mrokiem, więc gasną na krawędziach;
  - `darkness` 15;
  - `torchGlow` 15,5 i `torchFlame` 15,6: świecą nad mrokiem.

**Phaser:**
- **`effects/LightingOverlay.ts`** (zastępuje `DarknessOverlay`):
  - jedna RenderTexture w rozdzielczości świata, zakotwiczona w pełnych pikselach wokół gracza i pokrywająca kadr z luzem martwej strefy;
  - co klatkę: `fill(kolor mroku, max)`, potem `erase` stempli gracza i pochodni w kadrze;
  - składana w `POST_UPDATE` (po fizyce), więc światło nie zostaje klatkę za graczem;
  - przy „Mroku” alfa 0,94, a pochodnie nie wycierają mroku, bo to mechanika piętra.
- **`world/Torches.ts`:**
  - uchwyt, animowany płomień (6 kl./s, losowa klatka startowa) i poświata ADD w kolorze ognia z palety;
  - migotanie w rytmie klatek płomienia (`Math.random`, czysto wizualnie);
  - przy „Mroku” poświata wyłączona, a płomienie widać przez mrok jako punkty orientacyjne.
- **`effects/DustMotes.ts`:** jeden emiter, cząstki 1 px w kolorach popiołu; obszar emisji jedzie z kadrem, a cząstki zostają w świecie.
- **`effects/GroundShadow.ts`:** pikselowa elipsa 22×12 w kolorze obrysu z alfą 0,4, idzie za postacią po fizyce i znika razem z nią.
- **`effects/lightTextures.ts`:** tekstury ze stempli, tworzone raz na klucz.
- **`BootScene`** ładuje arkusz także jako arkusz klatek 32×32 i rejestruje animację płomienia.

**STYLEGUIDE:** nowa §6b „Światło i efekty otoczenia” — twarde pasma, rozdzielczość świata, limit mroku i strefa walki, płomienie bez obrysu, migotanie skokowe, dopuszczalna półprzezroczystość efektów.

**Testy: +37, razem 553.**
- **`lighting` (10):**
  - pasma: pełne światło do promienia gracza, wartości nie maleją, nie przekraczają 30%, dokładnie 3 poziomy;
  - siła światła gracza odwraca mrok;
  - profil „Mroku”;
  - pochodnia z 3 pasmami;
  - stempel: wymiary i tylko poziomy pasm 0/85/170/255;
  - migotanie tylko o wartości z konfiguracji;
  - pomijanie świateł poza kadrem;
  - symetryczna elipsa.
- **`LightPlanner` (4):**
  - dokładne kolumny na prostym odcinku muru obok wejścia;
  - limit na pokój i odstęp;
  - reguły na wygenerowanych piętrach;
  - determinizm, dane piętra nietknięte.
- **Czytelność w mroku (arkusz):**
  - kolor mroku z palety;
  - każda postać ma obrys ≥ 2:1 w całej strefie walki;
  - pełne 30% przy krawędzi kadru;
  - kontrolnie: przy 30% w strefie walki próg by nie przeszedł.
- **Pozostałe:**
  - arkusz: kafle pochodni i kolory;
  - `RENDER_DEPTH`: kolejność nowych warstw;
  - sprite'y: cień tylko dla chodzących;
  - architektura: +3 czyste pliki;
  - testy per kafel dla 5 nowych kafli arkusza (+10).

**Weryfikacja w grze** (port 5174, emulowane okno 1600×900, ręczne `game.step()`):
- **Piętro 1:**
  - 11 pochodni, a promień skacze przy klatkach płomienia (72 → 75);
  - pyłki na głębokości 14;
  - 3 cienie postaci (gracz i Rushery).
- **Piksele warstwy mroku:**

  | Miejsce | Alfa |
  |---|---|
  | środek (gracz) | 0 |
  | górna i dolna krawędź (153 px) | 0,1 |
  | boczne krawędzie (264 px) | 0,3 |

- **Powiększenie płótna 4×:** ostre pasma światła ze schodkowymi krawędziami, płomień i uchwyt w pikselach świata, ciepła poświata.
- **„Mrok”** (seed 3, piętro 2): krawędź 0,94, środek 0, poświaty wyłączone, płomienie widoczne przez mrok.
- **Wydajność:** mediana kroku gry 0,3 ms z oświetleniem wobec 0,2 ms bez (p95: 0,5 / 0,4 ms), czyli ok. 0,1 ms CPU na klatkę przy 11 pochodniach. GPU nie mierzone.
- Brak nowych błędów w konsoli po świeżym przeładowaniu. Dwa stare wpisy pochodzą z HMR w trakcie edycji w kroku 18.

---

## Krok 19b — Ślady walki, bruk, detale lica, łuki i pajęczyny

**Zlecenie właściciela:** krótki plan techniczny, potem wdrożenie. Commit kroku 19a wypchnięty jako `878100b`.

**Wymagania właściciela i jak je spełniliśmy:**
1. **Trwałe ślady walki w buforze kołowym FIFO** (150–200), na własnej głębokości: nad `floorDecal`, pod cieniami postaci.
   - Czysty `systems/RingBuffer.ts`: `push` zwraca wypchnięty element, do tego `isFull` i `oldest`.
   - `effects/CombatDecals.ts`: pula 180 obrazków; po zapełnieniu najstarszy jest używany ponownie (nowa klatka, pozycja i odbicie), więc w trakcie walki nic nie powstaje ani nie znika.
   - Ślady tylko na podłodze, nigdy na ścianie.
   - Głębokość `combatDecal` = 1,5: nad nakładkami (0,5) i schodami (1), pod cieniami środowiska (2), więc mur nadal je przyciemnia, i pod cieniami postaci (2,5).
2. **Wyłomy −60%:** `decal.broken` 1 → 0,4 i `decal.rubble` 0,5 → 0,2. Test pilnuje, żeby ich łączny udział w wagach nakładek był ≤ 10%.
3. **Łuki i pajęczyny tylko nad postaciami, bez kolizji:**
   - w generatorze mają warstwę `overheadDecor`;
   - FloorDressing oddaje osobną warstwę `overheadDecor` (głębokość 13,2) i kładzie ją wyłącznie na kaflach podłogi;
   - kolizję `DungeonView` buduje tylko z `floor.tiles`.
   - **Łuk:** nad przejściem dokładnie 2 kafle szerokim w górnej lub dolnej ścianie pokoju. Nie nad kratami areny, bo nadproże zasłoniłoby pręty.
   - **Pajęczyna:** w górnym narożniku pokoju z murem z dwóch stron, szansa 35%.
4. **Nowe kafle w palecie C:** bruk (3), detale lica (4), łuk 2×1, pajęczyny (2), ślady walki (3 rodzaje po 2). Arkusz ma 120 kafli w siatce 16×9.

**Generator:**
- **`cobble`:** kamienie w siatce 8 px (krawędzie kafla zawsze w fudze, więc bez szwów), ta sama rampa co płyty.
- **`face_detail`:** sztandar (spływa przez krawędź muru), kratka odpływu, wnęka ze świecą, wypadnięta cegła.
- **`arch`:** wierzch muru i lico z łukową dolną krawędzią.
- **`cobweb`:** nici z narożnika, bez wypełnienia.
- **`combat_mark`:**
  - plama: rampa plam;
  - przypalenie: sadza z rampy błota (pierwsza wersja w chłodnej szczelinie podłogi wyglądała jak niebieski pająk);
  - szlam: rampa `SLIME` ze STYLEGUIDE §4.5, z obrysem najciemniejszym tonem.

**FloorDressing:**
- `dressFloor(…, extras)` przyjmuje `torches`: detal lica nigdy nie trafi na kafel z uchwytem pochodni ani obok niego. `GameScene` planuje pochodnie przed dekorowaniem.
- Korytarze (podłoga poza prostokątami pokojów) dostają bruk. Wzory 2×2 tylko w pokojach.
- Nowe warstwy: `wallDecor` (detale lica na prostych odcinkach muru z licem nad podłogą, także na ślepych końcach korytarzy) i `overheadDecor`.

**Podpięcie śladów:**
- `EnemyManager.kill`: plama;
- `BossFight`: przypalenie po uderzeniu obszarowym, szlam po śmierci bossa;
- `ProjectileManager`: pocisk z `impactDecal` zostawia ślad po zderzeniu ze ścianą albo wygaśnięciu, nie przy trafieniu gracza. Kule Novy bossa dostały `impactDecal: 'slime'`.

**Testy: +50, razem 603.**
- **`RingBuffer` (5):** do zapełnienia nic nie wypycha; FIFO; długi przebieg (1000 → zostaje 180 najnowszych); recykling najstarszego jako najnowszego; walidacja pojemności.
- **FloorDressing (8):**
  - bruk w korytarzach i płyty w pokojach;
  - łuk tylko nad przejściem szerokości 2, nie nad szerokim ani bocznym;
  - łuki i pajęczyny nigdy na ścianie;
  - bez łuków nad kratami;
  - pajęczyny w narożnikach;
  - detale lica: reguła na każdym kafelku, dokładne kolumny i pominięcie pochodni;
  - udział wyłomów ≤ 10%;
  - nowe grupy istnieją, warstwy kafli `overheadDecor` i `wallDecor`.
- **Czytelność WCAG na bruku (4):** każda postać spełnia progi także na bruku.
- **Pozostałe:**
  - testy per kafel dla 16 nowych kafli (+32);
  - architektura +1;
  - `flipX` dozwolony także dla śladów walki.
- **Mapy testowe:** `BOX` ma teraz pokój. Nowa mapa `HALLS` (bez areny) ma wejścia szerokości 2 i 3 oraz korytarz.

**Weryfikacja w grze** (port 5174, okno 1600×900, seed 11, piętro 1):
- **Warstwy:** `wallDecor` 4 kafle (3,2), `overheadDecor` 14 kafli (13,2), wszystkie na podłodze i żaden w warstwie kolizji.
- **Recykling puli:**
  - 400 śladów → dokładnie 180 obiektów utworzonych i 220 ponownych użyć;
  - lista obiektów sceny urosła tylko o 180;
  - ślad na ścianie odrzucony;
  - śmierć wroga (prawdziwe zdarzenie) użyła ponownie najstarszego śladu.
- **Zrzuty:**
  - pokój przy pełnej puli (180 śladów, test obciążeniowy);
  - wejście do pokoju startowego: brukowany korytarz, łuk nad przejściem przykrywający górę gracza, dwie pochodnie, pajęczyny w obu górnych narożnikach;
  - powiększenie płótna 4×: ostre kamienie bruku i krzywizna łuku.
- **Wydajność przy pełnej puli:** krok gry 0,4 ms (mediana) i 0,6 ms (p95), wobec 0,3 i 0,5 ms w 19a.
- Brak nowych błędów w konsoli; dwa stare wpisy z HMR pochodzą z kroku 18.

---

## Krok 20 — Sprite'y łupów, kapliczki, pocisku gracza i znacznika celowania

**Zlecenie właściciela:** zastąpić geometryczne placeholdery łupów (monety, mikstury, przedmioty) i kapliczki spójnymi sprite'ami w palecie C. Backlog uporządkowany commitem `87d120f`.

**Decyzje właściciela:** `#decyzja`
- animacje 4 klatki w 6 kl./s (obrót monety, iskra, puls kapliczki);
- do tego samego arkusza także pocisk gracza i znacznik celowania;
- start od razu, równolegle z testami Kiterów i kamery.

**Generator `tools/loot_sprites.py`:**
- korzysta z palety C i narzędzi `tower_ruins_tiles.py` (rampy, obrys, `Img`);
- wynik to atlas `public/assets/sprites/loot.{png,json}` (256×96, 59 nazwanych klatek, format JSON-hash Phasera);
- **ikony przedmiotów** to siatki ASCII 12×12 (łatwe do ręcznej poprawki); rampa 4 tonów z koloru przedmiotu z `lootConfig` (konwersja sRGB → OKLCH). Generator zapisuje kolory w `meta.items`, a test porównuje je z grą;
- **przedmioty z efektem:** złota obwódka i 4 klatki iskry (brak, punkt, krzyżyk, punkt). Bazowe: jedna klatka;
- **moneta:** 4 klatki obrotu (tarcza → skos → krawędź → skos);
- **mikstura:** kolba z korkiem, ciecz `#ff4f5e` — dawny `#d93a5a` miał na piaskowcu tylko 1,44:1 (test WCAG złapał to w trakcie pracy);
- **kapliczka 32×32:** postument z palety C, złota kula z przerywanym pierścieniem blasku (4 klatki, blask bez obrysu), zgasła kula w wersji zużytej;
- **pocisk gracza:** turkusowy orb z krążącym blaskiem (4 klatki). Pocisk przebijający (Szuriken) to gwiazdka obracana klatkami co 45°;
- **znacznik celowania:** 8 klatek kierunku z obrotu co 45° (najbliższy sąsiad, obrys po obrocie — STYLEGUIDE §1);
- **walidator:** brak pustych klatek, tylko alfa 0/255, brak czystej czerni i bieli.

**Usunięte efekty sprzeczne z pixel artem:**
- pulsowanie przedmiotów skalą do 1,25 — przedmioty wyróżniają teraz ikona, obwódka i iskra;
- obrót znacznika celowania o dowolny kąt — teraz klatka wg `facingDirection`;
- wirowanie przebijającego strzału (`setAngularVelocity`) — teraz animacja gwiazdki;
- pulsowanie kapliczki przezroczystością — teraz klatki.

**Kod:**
- `config/spriteConfig.ts`: `LOOT_ATLAS`, `LOOT_FRAMES`, `LOOT_ANIMATIONS`, `lootAnimationKey`, `itemFrames`;
- `effects/spriteAnimations.ts`: ładowanie atlasu i `registerLootAnimations` (także iskry każdego przedmiotu z efektem);
- `Pickup` (teraz Sprite) z animacją wg rodzaju łupu i losową klatką startową; `itemIconFrame` dla kart nagrody;
- `Shrine` (Sprite): puls klatkami, `markUsed` zatrzymuje animację i ustawia klatkę zgasłą;
- `PlayerShotManager`: klatki atlasu, ciało o promieniu z konfiguracji wyśrodkowane w klatce 16×16;
- `Player`: znacznik celowania z klatek kierunku;
- `RewardScene`: ikona z atlasu w skali 3×;
- `BootScene`: usunięte placeholdery (zostaje domyślny pocisk wroga); `TextureKey` bez nieużywanych kluczy.

**STYLEGUIDE:** nowa §6c „Łupy, kapliczka i elementy interfejsu w świecie”.

**Testy: +24, razem 627.**
- **Atlas (`tests/assets/loot.test.ts`):**
  - rozmiar z meta = PNG;
  - każda klatka w obrazie, niepusta, alfa 0/255;
  - gra używa tylko istniejących klatek;
  - animacje po 4 klatki, znacznik 8 kierunków, 6 kl./s.
- **Ikony:** 12 przedmiotów (bazowe 1 klatka, z efektem 4); wszystkie różne; kolory = `lootConfig`; złota obwódka tylko dla przedmiotów z efektem.
- **Czytelność WCAG** monety, mikstury, pocisku, kapliczki i 12 ikon na płytach i na bruku (16 przypadków).
- **Wspólny pomocnik `tests/helpers/readability.ts`:** progi, wykrywanie obrysu i ciała, ocena. Test arkusza kafli korzysta z niego bez zmiany wyników.

**Weryfikacja w grze** (port 5174, okno 1600×900, seed 11):
- **Łupy:** monety z animacją obrotu, mikstura i przedmioty bazowe statyczne w skali 1, przedmioty z efektem z iskrą.
- **Znacznik celowania:** E → `aim_2`, S → `aim_4`, W → `aim_6`, N → `aim_0`, NE → `aim_1`, SW → `aim_5`, obrót zawsze 0.
- **Strzały:** zwykły z animacją orbu, przebijający z gwiazdką; `angularVelocity` 0; ciało: promień 4, przesunięcie 4 w klatce 16×16.
- **Kapliczka:** puls klatkami przy alfie 1; po `markUsed` animacja stoi, klatka `shrine_used_0`.
- **Karta nagrody:** 3 ikony z atlasu w skali 3× (Elektryczna strzała, Serce, Wampirzy kieł).
- **Zrzuty:** rząd łupów w powiększeniu płótna, kapliczka aktywna i zużyta, karty nagrody.
- Brak nowych błędów w konsoli.

## Krok 20b — Sprite'y bossa „Matka Pająków” i pajączków-kamikaze

**Zlecenie właściciela:** zestaw sprite'ów nowego bossa: wielki pająk, który w trakcie walki wypuszcza małe pajączki, a one wybuchają przy graczu. Styl zgodny ze STYLEGUIDE. Tylko grafika, bez logiki.

**Generator `tools/spider_sprites.py`:**
- korzysta z narzędzi `tower_ruins_tiles.py` i `loot_sprites.py` (`Img`, `outline`, `rotate45`, `ok`, rampy `BONE`, `FLAME`, `DIRT`);
- postać rysuje raz na N, 8 kierunków powstaje z obrotu co 45°, obrys `#1b1a22` po obrocie.

**Arkusze w `public/assets/sprites/`:**

| Plik | Komórka · pivot | Kolumny |
|---|---|---|
| `spider-queen_move-birth.png` (768×768; od kroku 27 `spider-queen_move-birth-lash.png`, 1152×768) | 96×96 · 48,48 | 0–3 chód, 4–7 złożenie pajączka (wylęg 30 px za pivotem w kolumnie 7) |
| `spiderling_walk-prime.png` (384×384) | 48×48 · 24,24 | 0–3 bieg, 4–7 zapłon (telegraf wybuchu) |
| `spiderling_burst.png` (192×48) | 48×48 · 24,24 | 0–3 wybuch, bez kierunków |

**Decyzje:**
- **Chityna:** rampa 5 tonów, cień chłodny (granat-fiolet), światło ciepłe (rdzawy brąz).
- **Akcenty, tylko 2:** czerwone oczy oraz rampa ognia pochodni `FLAME` na jajach bossa, worku-bombie pajączka i w wybuchu. Zasada: „co świeci, to wybucha”.
- **Dominująca cecha bossa:** odwłok z kościaną czaszką i wieńcem jaj.
- **Pajączek:** pomarańczowy worek z ciemną klepsydrą. Pierwsza wersja z pręgami wyglądała jak pszczoła, więc ją odrzuciłem.
- **Zapłon:** puls jasnością rampy (pomarańcz → biel kości), bez przezroczystości i bez skalowania.
- **Wybuch:** ogień bez obrysu, z krawędzią w najciemniejszym tonie rampy (§6b). Dym pasmowy z rampy błota, bez ditheringu. Odłamki chityny mają obrys.
- **Cień:** brak wypalonego cienia; cień daje silnik.

**Walidator generatora:**
- brak pustych klatek;
- alfa tylko 0/255;
- brak czystej czerni i bieli;
- sylwetka w marginesie 8 px (wybuch zwolniony z tego warunku).

**Czytelność na płycie palety C:**
- obrys 2,73 : 1 (próg ≥ 2,0);
- ciało `#3c272a` 2,19 : 1 (próg ≥ 1,5).

**Dokumentacja:** artefakt Design System „Matka Pająków” zawiera:
- paletę jako tokeny;
- zasady animacji;
- podglądy animowane z prędkością gry (6 kl./s);
- arkusze i GIF-y.

**Weryfikacja:**
- generator przechodzi walidację;
- podglądy obejrzane w powiększeniu na podłodze palety C;
- kodu TS nie zmieniono, więc w tym kroku nie było `npm run build`.

**Nie zrobione (wymaga decyzji właściciela):**
- logika bossa i pajączków;
- wpisy w `spriteConfig.ts`;
- liczby w `src/config`: czas złożenia i zapłonu, promień wybuchu (ogień w klatce 2 ma ok. 17 px);
- klatki śmierci bossa.

## Krok 21 — Miecz i animacja ciosu barbarzyńcy

**Decyzje właściciela:** `#decyzja`
- klatki z generatora Pythona (jak pochodnie i łupy), nie ręcznie;
- cios: 4 klatki po 80 ms, czyli razem dokładnie `attackCooldownMs` (320 ms);
- miecz zawsze w dłoni, także przy chodzie i staniu.

**Generator `tools/barbarian_sword.py`:**
- źródło: wiersz N arkusza z paczki (`blond-barbarian_walk.png`, „bez miecza”), rozebrany z obrysu;
- obrót tego źródła odtwarza pozostałe wiersze paczki (różnice tylko w pojedynczych pikselach cieniowania, obejrzane w powiększeniu), więc chód wygląda jak dotąd;
- **chód (kolumny 0–3):** miecz w prawej pięści, ostrze 6 px na wprost; pięść wykrywana automatycznie w każdej klatce;
- **cios (kolumny 4–7):** prawe przedramię zastąpione nowym (skóra 3 px, karwasz z futra, pięść), ostrze 7 px; pięść zatacza łuk przed głową od prawej do lewej:
  - 4 zamach z prawej, 5 ostrze na wprost (chwila trafienia), 6 przeciągnięcie w lewo, 7 powrót;
- paleta ostrza ze STYLEGUIDE §4.4 (dotąd „wyłączona”), jelec w kolorze pasa;
- 8 kierunków z obrotu co 45°, obrys po obrocie;
- walidator: alfa 0/255, brak czystej czerni i bieli, cały sprite w promieniu 21,5 px od pivota (nie dotyka krawędzi komórki po obrocie);
- wynik: `public/assets/sprites/blond-barbarian_walk-attack.png` (384×384). Stary arkusz zostaje jako źródło generatora.

**Warstwa czysta:**
- `systems/PlayerAnimation.ts` → `playerAnimationState(fazaAtaku, ruch)`: cios ma pierwszeństwo przed chodem przez cały cykl ataku.

**Konfiguracja:**
- `spriteConfig`: arkusz barbarzyńcy wskazuje nowy plik, animacja `attack` (kolumny 4–7), `PLAYER_VISUAL.attack`.

**Phaser:**
- `Player.updateAnimation`: nowy cios restartuje animację z czasem `attackCooldownMs` z bieżącego wyposażenia, więc przyspiesza razem z przedmiotami;
- obrót celownika w trakcie ciosu zmienia wiersz bez cofania klatki (`DirectionalAnimator`);
- łuk `CombatEffects.slash` zostaje jako telegraf zasięgu.

**STYLEGUIDE:** paleta ostrza włączona; w §11 dopisane wyjątki barbarzyńcy (tempo ciosu, ostrze w marginesie).

**Narzędzie dev:** `?seed=N&floor=M` w adresie startuje run od danego seeda i piętra (tylko `npm run dev`).

**Testy:** `PlayerAnimation.test.ts` (3 testy: wybór animacji, cios trwa dokładnie `attackCooldownMs`, trafienie w pierwszej klatce). Istniejące testy sprawdzają wymiary nowego arkusza, animacje `PLAYER_VISUAL` i czytelność barbarzyńcy na podłodze.

**Weryfikacja:**
- `npm run build`: 631 testów zielonych;
- w grze (ręczne `game.step()`): po kliknięciu klatki 4→7 po ok. 80 ms, potem powrót do stania;
- podgląd arkusza 4x i animowany GIF w `tools/out/`;
- **ocena właściciela:** `#ocena` miecz wygląda dobrze, zostaje bez zmian.

## Krok 22 — Boss „Matka Pająków” na piętrze 2

**Decyzje właściciela:** `#decyzja` `#matka-pajakow`
- boss sam nie zasypuje ekranu pociskami: w stałym rytmie wypluwa pajączki, które są zagrożeniem i żywą tarczą;
- pajączki wybuchają po chwili i zadają obrażenia; giną od jednego uderzenia, a zabite nie wybuchają;
- Matka Pająków tylko na piętrze 2, pozostałe piętra mają Strażnika;
- exploit z ostrzałem bossa z korytarza zostaje do odwołania;
- następny etap: pajęczy biom.

**Warstwa czysta:**
- **`core/bossTypes.ts`:**
  - `BossId` (wygląd i ślady po walce zależą od bossa);
  - atak `BossAttackKind.Brood` z `BroodAttackDefinition`, pajączek `SpiderlingDefinition`;
  - definicje ataków w `BossDefinition` są opcjonalne: wymagane tylko te z `pattern`, brak definicji to głośny błąd konfiguracji;
  - plan ataku ma `spawns` (pajączek, miejsce, chwila).
- **`ai/bossAttacks.ts` → `planBrood`:**
  - pajączki pojawiają się na końcu złożenia, za bossem (po stronie przeciwnej do gracza), w wachlarzu `spreadDeg`;
  - liczba tylko do limitu żywych `maxAlive`; przy pełnym limicie wylęg jest pusty (bez animacji), a boss odczekuje rytm;
  - wściekłość jak u Strażnika: +1 pajączek, krótsze złożenie, krótsza przerwa.
- **`ai/BossBrain.ts`:** wejście `summonsAlive`; boss podchodzi tylko do `engageDistance` (150 px), czyli trzyma dystans.
- **`ai/SpiderlingBrain.ts`:** pościg → zapłon (przy graczu w `primeRange` albo po `fuseMs` od wylęgu) → wybuch po `primeMs`.

**Konfiguracja (`config/bossConfig.ts`):**
- `SPIDER_QUEEN`: 300 HP (piętro 2: 345), wylęg 2 pajączki co ok. 3,2 s, limit 6;
- pajączek: 1 HP, prędkość 135, zapłon przy 36 px albo po 3,5 s, zapłon 667 ms, wybuch 40 px za 12 (skalowane z piętrem);
- `BOSS_BY_FLOOR` / `bossForFloor`: piętro 2 → Matka Pająków, reszta → Strażnik. Pod biom wystarczy rozszerzyć tę mapę;
- `scaleBossForFloor` jest generyczne i skaluje też obrażenia wybuchu pajączków.

**Sprite'y (`spriteConfig`):**
- arkusze z kroku 20b: `spiderQueen` (chód, złożenie), `spiderling` (bieg, zapłon), `spiderlingBurst` (wybuch, 12 kl./s);
- `BOSS_VISUALS` per `BossId` zastępuje `BOSS_VISUAL`; Strażnik bez zmian, Matka Pająków gra złożenie przed wylęgiem;
- `SPIDERLING_VISUAL`: cień od silnika 14×8;
- ślad po śmierci bossa z wyglądu: szlam (Strażnik), plama (Matka Pająków).

**Phaser:**
- `entities/Spiderling.ts`: ciało fizyczne, animacje biegu i zapłonu (czas zapłonu = `primeMs`), każde trafienie zabija;
- `BossFight`:
  - wylęg w zaplanowanej chwili; miejsce poza areną (boss przy ścianie) zastępuje pozycja bossa;
  - telegraf zapłonu: czerwona strefa wybuchu jak przy atakach Strażnika;
  - wybuch: arkusz wybuchu, przypalenie, obrażenia i odrzut gracza;
  - cios, strzał i Burzowy pęd trafiają pajączki i bossa; strzał trafia najbliższy cel, więc pajączek zasłania matkę;
  - zabity pajączek: plama, bez wybuchu; po śmierci bossa giną wszystkie pajączki, a niewyklute się nie pojawiają.

**Testy:**
- `SpiderQueen.test.ts` (13 testów): miejsce i chwila wylęgu, wachlarz, wściekłość, limit żywych, sam rytm wylęgu i dystans, błąd przy brakującej definicji, pościg, zapłon i wybuch pajączka, zapalnik, wybór bossa na piętro, skalowanie;
- czytelność Matki Pająków i pajączka na podłodze i bruku (testy z kroku 16);
- `sprites.test.ts`: animacje wszystkich bossów i pajączka istnieją.

**Weryfikacja:**
- `npm run build`: 658 testów zielonych;
- w grze (`?seed=7&floor=2`, ręczne `game.step()`):
  - złożenie startuje 0,9 s po wejściu na arenę, 2 pajączki pojawiają się na końcu złożenia, rytm ok. 3,2 s;
  - pajączki dobiegają, odpalają zapłon z czerwoną strefą i wybuchają: gracz −13 HP (drugi wybuch w tej samej chwili blokuje nietykalność po trafieniu);
  - cios w podbiegające pajączki zabił oba bez wybuchu, HP gracza bez zmian;
  - zrzut ekranu: boss, pasek HP, pajączki w zapłonie.

**Do oceny w testach właściciela:** rytm wylęgu, limit 6 pajączków, siła wybuchu, czy boss z pustymi rękami (sam nie atakuje) nie jest za łatwy przy grze strzałami z dystansu.

## Krok 23a — Pajęczy biom: config biomów i arkusz „Pajęcze leże”

**Decyzje właściciela (cały biom, kroki 23a–e):** `#decyzja` `#pajecze-leze`
- biom tylko na piętrze 2 (razem z Matką Pająków);
- nowy arkusz kafli (chłodny, szaro-liliowy kamień) i pajęcze dekoracje;
- trzymamy się małej liczby archetypów: pająki to Rushery, nietoperz z falą uderzeniową to wariant Kitera (lecący półksiężyc);
- pająki spadają losowo z sufitu: rosnący cień na płytce, przy lądowaniu ranią stojącego w cieniu;
- kokony wybuchają przy bliskim kontakcie i spowalniają gracza;
- lepkie pajęczyny na podłodze spowalniają tylko gracza; dash przechodzi bez spowolnienia.

**Generator `tools/tower_ruins_tiles.py`:**
- opcja `--biome` (`tower_ruins` domyślnie, `spider_lair`): od niej zależą nazwy plików, ziarna kafli i dodatki manifestu;
- arkusz ruin wygenerowany po zmianach jest identyczny co do piksela, a JSON bez zmian;
- paleta `pajeczy` (po poprawce właściciela: „ma być fioletowo, zielono, biało, jak z mrocznego leża pająków w starej wieży”):
  - fioletowy kamień (barwa 295–320°); podłoga tylko nieco ciemniejsza niż w C, a mury ciemniejsze i mocniej nasycone (mrok bez utraty czytelności walki);
  - zieleń: posoka i plamy (ciemna, daleko od zieleni magii) oraz upiorny zielony ogień pochodni; poświata i mrok biorą barwy z palety;
  - biel: nici, pajęczyny, kurz i zielonkawobiałe jaja;
  - wyjątek biomu od barw zarezerwowanych (fiolet wrogów, zieleń magii): opcja `reserved_hues` w `BIOMES` generatora i zapis w STYLEGUIDE;
  - pierwsza wersja (chłodny, prawie szary kamień) odrzucona przez właściciela;
- dodatki leża, dopisane na końcu manifestu, więc kafle wspólne z ruinami się nie przesuwają:
  - `face_eggs` (skupisko jaj, każde z obrysem) i `face_webdrape` (nici zwisające z krawędzi muru) w grupie `wallFace.lair`;
  - `decal_husk_a/b`: wyblakłe pancerzyki; pierwsza, ciemna wersja wyglądała jak żywe pajączki, więc ją odrzuciłem;
- celowo bez pajęczyn i kokonów na podłodze, bo w krokach 23d–e będą elementami rozgrywki;
- wynik: `public/assets/tilesets/spider_lair_tileset.{png,json}` (124 kafle);
- makieta (`run_mockups`) ma obsadę per biom: w leżu bohater z mieczem, Matka Pająków w trakcie złożenia i pajączki (jeden w zapłonie); Rusher i Kiter to do kroku 23b Trashcan i mag. Pomiar czytelności obejmuje też Matkę Pająków i pajączka (obrys 2,24, ciało 1,8);
- czytelność na fioletowej podłodze (pomiar generatora): bohater obrys 2,24 / ciało 3,08, Rusher 2,24 / 2,57, mag 2,52 / 1,76 (próg 2,0 / 1,5). Sludge King wypada słabo, ale w leżu nie występuje; Kiter piętra 2 stanie się nietoperzem w kroku 23b.

**Warstwa czysta / config:**
- `config/biomeConfig.ts`: `BiomeId`, `BIOMES` (arkusz i dekorowanie), `BIOME_BY_FLOOR` (piętro 2 → leże), `biomeForFloor`;
- `tilesetConfig`: `TilesetAsset` (klucze tekstur, URL-e, animacja pochodni); `TILESET_ASSET` = ruiny, `SPIDER_LAIR_TILESET_ASSET` = leże;
- `dressingConfig`: `SPIDER_LAIR_DRESSING`: pajęczyny w rogach 70% (ruiny 35%), detale lica 18% z grupy leża, pancerzyki na podłodze.

**Phaser:**
- `BootScene` ładuje arkusze wszystkich biomów i rejestruje animację pochodni każdego;
- `GameScene` wybiera biom piętra; `DungeonView`, `CombatDecals` i `Torches` dostają arkusz biomu zamiast stałej;
- usunięty nieużywany `TextureKey.Tileset`.

**Testy:** `tests/assets/biomes.test.ts`:
- wybór biomu per piętro, unikalne klucze;
- każdy arkusz zgodny z formatem i ma wszystkie grupy używane przez swoje dekorowanie;
- dekoracje leża nie udają elementów rozgrywki;
- czytelność postaci piętra 2 (bohater, Rusher, Kiter, Matka Pająków, pajączek) na podłodze i bruku leża.

**Weryfikacja:**
- `npm run build`: 672 testy zielone;
- w grze piętro 2 ma arkusz leża (tekstura warstw, animacja pochodni leża, 13 pochodni), a piętro 1 nadal ruiny; brak błędów w konsoli;
- zrzut ekranu: fioletowy kamień, białe pajęczyny w narożnikach, zielony płomień pochodni, pancerzyki.

## Krok 23b — Pająk (Rusher) i nietoperz z falą (Kiter) w Pajęczym leżu

**Zgodnie z zasadą małej liczby archetypów:** pająk jaskiniowy to wariant Rushera, a nietoperz wariant Kitera. Logika AI bez zmian.

**Generator `tools/lair_enemies.py`** (narzędzia i rampy z `tower_ruins_tiles.py` / `spider_sprites.py`, obrót co 45°, obrys po obrocie):
- `cave-spider_walk.png` (48×48): chód na 4 klatkach;
  - ciemna chityna jak u Matki Pająków, białe szewrony na odwłoku, zielone oczy;
  - bez worka-bomby, żeby nie mylił się z pajączkiem-kamikaze;
  - nogi skrócone, żeby po obrocie po skosie mieściły się w marginesie 8 px;
- `bat_fly-screech.png` (48×48):
  - kolumny 0–3 lot (skrzydła góra → dół), 4–7 skrzek (skrzydła rozpostarte, zielony pysk, zalążek fali w kolumnach 6–7);
  - ciemna błona, białe kości palców, zielone oczy;
- `bat_wave.png` (32×32): zielono-biały półksiężyc; 8 wierszy kierunku lotu zamiast obrotu o dowolny kąt (jak znacznik celowania), 4 klatki migotania;
- walidator: alfa 0/255, bez czystej czerni i bieli, margines.

**Warstwa czysta:**
- `EnemyVariant` (Trashcan, mag, pająk jaskiniowy, nietoperz); `EnemyDefinition.variant`;
- `ProjectileAttackDefinition.wave` (`WaveShape`: połowa szerokości i grubości);
- `systems/EnemyVariants.ts`:
  - `enemyDefinitionFor`: statystyki archetypu z nadpisaniami wariantu; wariant innego archetypu to błąd;
  - `isHitByWave`: trafienie w układzie lotu, szeroko w poprzek, wąsko wzdłuż.

**Konfiguracja:**
- `combatConfig.ENEMY_VARIANTS`:
  - pająk = Rusher z innym kolorem;
  - nietoperz = Kiter (te same obrażenia 8, zasięg, zamach 400 ms, odnowienie 1,5 s) z falą szerokości 26 px i grubości 8 px, wolniejszą (200 zamiast 240), bo trudniej ją ominąć bokiem;
- `biomeConfig`: `enemyVariants` per biom (ruiny: Trashcan i mag, leże: pająk i nietoperz);
- `spriteConfig`:
  - arkusze `caveSpider`, `bat`, `batWave`;
  - `ENEMY_VISUALS` per wariant (nietoperz ma mały cień od silnika 12 px pod sobą, bo lata);
  - `ENEMY_PROJECTILE_VISUALS` zamiast `KITER_PROJECTILE_VISUAL`.

**Phaser:**
- `EnemyManager` tworzy wrogów w wariancie biomu; fala dostaje wiersz kierunku lotu (`facingDirection`);
- `ProjectileManager`: fale trafiają przez `isHitByWave` (nie przez okrągłe ciało fizyczne); dash i nietykalność przepuszczają falę, która leci dalej;
- `Enemy` bierze wygląd z wariantu;
- makieta leża w generatorze kafli pokazuje pająka, nietoperza w trakcie skrzeku i falę.

**Testy:**
- `enemyVariants.test.ts` (9 testów): mapowanie biomów, warianty bez zmian = archetyp, pająk = Rusher, nietoperz = Kiter z wolniejszą falą, błąd przy złym archetypie, wygląd pocisków, kształt i obrót fali;
- czytelność pająka i nietoperza na podłodze i bruku leża (`biomes.test.ts`); pomiar generatora: pająk obrys 2,24 / ciało 1,8, nietoperz 2,24 / 2,16;
- `sprites.test.ts`: wygląd wszystkich wariantów.

**Weryfikacja:**
- `npm run build`: 688 testów zielonych;
- w grze (`?seed=7&floor=2`): 6 pająków i 2 nietoperze;
  - nietoperz skrzeczy 400 ms, fala leci we właściwym kierunku (wiersz 3 = SE), trafienie −9 HP (8 po skalowaniu piętra), rytm ok. 1,5 s;
  - dash w bok: fala mija gracza bez obrażeń; dash prosto przez falę: bez obrażeń, fala leci dalej;
  - dash pod kątem 45° do lotu fali może zostawić gracza na jej torze po końcu nietykalności (150 ms) — wtedy trafia;
- brak błędów w konsoli.

## Krok 23c — Pająki spadające z sufitu (Pajęcze leże)

**Decyzja właściciela (krok 23a):** `#decyzja` `#pajecze-leze` pająki spadają losowo z sufitu; spadek zapowiada rosnący cień na płytce; przy lądowaniu ranią gracza stojącego w cieniu, potem walczą jak Rusher.

**Reguły i liczby (moje, w `biomeConfig`, do strojenia w testach właściciela):**
- tylko w biomie z `ceilingDrops` (leże); tylko w zwykłych pokojach — pokój startowy zostaje spokojny, arena należy do Matki Pająków;
- pierwszy zrzut 2,5 s po wejściu do pokoju, potem co 5–9 s; najwyżej 2 na pokój (powrót do pokoju nie odnawia limitu) i 3 zrzucone żywe naraz;
- miejsce: 0–40 px od gracza, na podłodze tego samego pokoju (6 prób, bez miejsca zrzut przepada);
- telegraf 1,1 s: cień rośnie do promienia 16 px; pająk widoczny na nici w ostatnich 220 ms;
- lądowanie: 12 obrażeń i odrzut 200 dla gracza w cieniu (skalowane z piętrem jak u wrogów), potem zwykły Rusher w wariancie biomu (pająk jaskiniowy), z normalnymi łupami.

**Warstwa czysta:** `systems/CeilingDrops.ts`:
- `CeilingDropPlanner`: kiedy i gdzie; stan per pokój; własny strumień RNG (`CEILING_DROP_SEED_SALT`);
- `dropShadowRadius`: cień do rysowania.

**Phaser:**
- `combat/CeilingDropManager.ts`:
  - pokój pod graczem (tylko `RoomKind.Normal`);
  - cień w kolorze obrysu z alfą cieni 0,4 (elipsa jak cienie postaci) i cienki czerwony obrys strefy, jak inne telegrafy;
  - spadający pająk (klatka S z arkusza wariantu) na białej nici;
  - lądowanie: błysk, trafienie, `EnemyManager.spawnAt`;
- `EnemyManager`: `spawnAt` (wspólne ze `spawnAll`) i `variantOf`;
- `GameScene`: menedżer tylko, gdy biom ma zrzuty.

**Testy:** `ceilingDrops.test.ts` (9 testów):
- pierwsze opóźnienie, rytm i limit na pokój; korytarz bez zrzutów;
- osobne limity pokojów bez odnawiania; limit żywych nie zużywa limitu pokoju;
- miejsce blisko gracza i tylko dozwolone; determinizm;
- wzrost cienia; zrzuty tylko w leżu; telegraf daje czas na ucieczkę (200 px/s × 1,1 s ≫ promień).

**Weryfikacja:**
- `npm run build`: 698 testów zielonych;
- w grze (`?seed=7&floor=2`, zwykły pokój, pozostali wrogowie usunięci):
  - pierwszy zrzut po 2,5 s, lądowanie 1,1 s później, potem pająk atakuje co ~1 s;
  - drugi zrzut po ~5 s, potem limit pokoju;
  - zrzut wprost na gracza: −13 HP przy lądowaniu;
  - spadający pająk widoczny przez ostatnie 220 ms;
  - zrzut ekranu z pająkiem spadającym na cień;
- brak błędów w konsoli.

**Do oceny w testach właściciela:** częstotliwość zrzutów, czy cień 16 px jest wystarczająco czytelny pod bohaterem (cień rysuje się pod postaciami, a obrys strefy przy graczu częściowo zasłania sprite).

---

## Krok 23d — Kokony (Pajęcze leże)

**Decyzje właściciela (na starcie kroku):** `#decyzja` `#pajecze-leze`
- 0–2 kokony w zwykłym pokoju leża;
- wybuch spowalnia i wypuszcza pajączka-kamikaze (sam wybuch nie rani);
- strzał i cios niszczą kokon (z dystansu bez spowolnienia);
- kokon bez kolizji — nie zmienia linii wzroku Kiterów.

**Reguły i liczby (moje, w `biomeConfig.cocoons`, do strojenia w testach właściciela):**
- miejsce: zwykłe pokoje (nie startowy, nie arena), 1 kafel od ścian (nie w przejściu), poza środkiem 3×3 (kapliczka), odstęp ≥ 3 kafle między kokonami;
- budzi go bliski kontakt: gracz ≤ 26 px od środka; telegraf 300 ms (kokon drży, czerwona strefa jak u pajączka);
- wybuch: strefa 48 px, spowolnienie 40% na 2,5 s, 1 pajączek (definicja z Matki Pająków, obrażenia skalowane z piętrem);
- trafienie (cios, strzał, Burzowy pęd) rozrywa kokon od razu; dash i nietykalność chronią przed spowolnieniem, jak przed obrażeniami;
- ostatnia klatka rozdarcia (strzępy) zostaje na podłodze — pęknięty kokon wygląda inaczej niż cały.

**Warstwa czysta:**
- `dungeon/CocoonPlanner.ts`: `planCocoons` (własna sól RNG `COCOON_SEED_SALT`), dopisany do `PURE_FILES`;
- `systems/Cocoons.ts`: `CocoonConfig`, `CocoonState` (śpi → drży → wybuch, tylko raz), `cocoonBlastCatches`.

**Grafika:** `tools/lair_enemies.py` → `cocoon.png` (32×32, bez kierunków): 0–1 spoczynek z pulsującym zielonym szwem, 2–3 drżenie, 4–7 rozdarcie. `SpriteAnimationDef.fps` — własne tempo animacji (drżenie 14 kl./s, rozdarcie 12 kl./s).

**Phaser:**
- `combat/SpiderlingSwarm.ts`: pajączki-kamikaze wydzielone z `BossFight` (pościg, telegraf, wybuch, plamy) — wspólne dla Matki Pająków i kokonów; `BossFight` bez zmian w zachowaniu;
- `entities/Cocoon.ts`: sprite bez ciała fizycznego, cel `MeleeTarget`;
- `combat/CocoonManager.ts`: rozmieszczenie, telegraf, wybuch, rozstrzyganie ciosu/strzału/dasha (kokon nie liczy się do Wampirzego kła);
- `Player`: `StatusEffects` gracza (`PLAYER_STATUS_RESISTANCE`), `applySlow`, mnożnik prędkości chodu (dash bez zmian), niebieska barwa w czasie spowolnienia;
- `GameScene`: menedżer tylko, gdy biom ma kokony.

**Testy:** `CocoonPlanner.test.ts` (3) i `cocoons.test.ts` (8):
- miejsca tylko w zwykłych pokojach, marginesy, środek wolny, odstęp, limit na pokój, część pokojów pusta; determinizm;
- budzenie bliskością, jeden wybuch po telegrafie, trafienie rozrywa od razu (też w trakcie telegrafu), martwy gracz nie budzi;
- balans: po reakcji ~200 ms chód nie wystarcza do ucieczki, dash wystarcza; strzał sięga spoza strefy; spowolnienie < 100%.

**Weryfikacja:**
- `npm run build`: 713 testów zielonych;
- w grze (`?seed=7&floor=2`, ręczne `game.step()`): 6 kokonów na piętrze;
  - zbliżenie: animacja drżenia, wybuch po 300 ms, gracz spowolniony (mnożnik 0,6), pajączek wybucha przy graczu (−13 HP);
  - strzał z 130 px: kokon pęka, pajączek wychodzi, gracz bez spowolnienia;
  - zrzut ekranu: kokony czytelne na podłodze leża;
- brak nowych błędów w konsoli (jedyny wpis to skutek mojej ręcznej ingerencji w listę wrogów w teście, przed przeładowaniem).

**Do oceny w testach właściciela:** zasięg budzenia (26 px) i telegraf 300 ms, siła/czas spowolnienia, czy strzępy po kokonie są czytelne.

---

## Krok 23e — Lepkie pajęczyny (Pajęcze leże)

**Decyzje właściciela:** `#decyzja` `#pajecze-leze`
- z kroku 23a: spowalniają tylko gracza, dash przechodzi bez spowolnienia, wygląd nie może przypominać dekoracji;
- na starcie kroku: 0–2 w zwykłym pokoju, losowo 1×1 albo 2×2 kafle, spowolnienie 50% w środku i jeszcze 0,5 s po wyjściu, pajęczyn nie da się zniszczyć.

**Reguły (moje, w `biomeConfig.stickyWebs`):**
- miejsce: zwykłe pokoje, cała pajęczyna na podłodze, 1 kafel od ścian, poza środkiem 3×3 (kapliczka), przerwa ≥ 2 kafle od innych pajęczyn i od kokonów (dwie pułapki naraz byłyby nieczytelne); szansa na 2×2 = 50%;
- „w pajęczynie” = środek gracza w jej kwadracie; spowolnienie odnawiane co klatkę, więc `durationMs` (0,5 s) to czas klejenia po wyjściu;
- to teren, nie atak: działa także w nietykalności po trafieniu (`Player.applyTerrainSlow`), chroni tylko dash;
- wrogów nie spowalnia, nie ma kolizji.

**Warstwa czysta:**
- `dungeon/StickyWebPlanner.ts`: `planStickyWebs` (sól `STICKY_WEB_SEED_SALT`, omija kafle kokonów), dopisany do `PURE_FILES`;
- `systems/StickyWebs.ts`: `StickyWebConfig`, `webGap` (przerwa między kwadratami kafli), `isInStickyWeb`.

**Grafika:** `tools/lair_enemies.py` → `sticky-web_small.png` (32×32) i `sticky-web_large.png` (64×64), po 4 klatki w 3 kl./s: pełna okrągła sieć z obrysem i zielonymi kroplami kleju, po których wędruje błysk. Narożne pajęczyny-dekoracje to trójkąty bez obrysu przy murach, więc się nie mylą.

**Phaser:**
- `world/StickyWebField.ts`: sprite'y na nowej głębokości `RENDER_DEPTH.floorHazard` (1,6: nad śladami walki, pod cieniami) i spowalnianie gracza;
- `CocoonManager.tiles`: kafle kokonów dla planera pajęczyn;
- `GameScene`: pole pajęczyn tylko, gdy biom je ma.

**Testy:** `StickyWebPlanner.test.ts` (3) i `stickyWebs.test.ts` (4):
- cała pajęczyna na podłodze zwykłego pokoju, marginesy, wolny środek, limit na pokój, przerwy od pajęczyn i kokonów, oba rozmiary, pokoje bez pajęczyn; determinizm;
- strefa na granicach kafli (1×1 i 2×2), `webGap`;
- spowolnienie trwa w pajęczynie i dokładnie 0,5 s po wyjściu;
- przejście przez 2×2 trwa < 1 s (spowalnia, nie przykleja).

**Weryfikacja:**
- `npm run build`: 726 testów zielonych;
- w grze (`?seed=7&floor=2`, ręczne `game.step()`): 3 pajęczyny na piętrze (na tym seedzie wszystkie 1×1);
  - w pajęczynie mnożnik prędkości 0,5;
  - po wyjściu spowolnienie jeszcze po 0,3 s, zniknęło po 0,55 s;
  - dash przez pajęczynę bez spowolnienia;
  - zrzut ekranu: pajęczyna czytelna na podłodze leża, obok spadający pająk;
- brak nowych błędów w konsoli.

**Do oceny w testach właściciela:** siła spowolnienia, czytelność małej pajęczyny 1×1, czy pajęczyn nie jest za mało/za dużo.

---

## Krok 24 — Klatki śmierci Matki Pająków

**Feedback właściciela po testach leża (kroki 23a–e):** `#ocena` `#pajecze-leze` biom „zajebisty”, dobry feel, spowolnienie fajne, postacie wyglądają super; spadanie pająków z sufitu to dokładnie ta mechanika, o którą chodziło. Następny krok wskazany przez właściciela: klatki śmierci Matki Pająków (backlog p. 3).

**Animacja (moje decyzje):** osobny arkusz `spider-queen_death.png` (96×96, 8 kierunków — zostaje kierunek z chwili śmierci), 8 klatek w 8 kl./s = 1 s, bez pętli:
- 0: wzdrygnięcie (nogi rozrzucone, kły rozwarte, jaja rozbłyskują);
- 1–3: nogi się podkulają (klasyczna poza martwego pająka), oczy i jaja gasną, odwłok wiotczeje, pojawia się posoka;
- 4: odwłok flaczeje, jaja pękają (skorupki z kości);
- 5–7: kałuża posoki rośnie, ciało rozpada się blokami 3×3 (pełne piksele, bez przezroczystości);
- po animacji zostaje dotychczasowa plama `splat`. Zwłok nie zostawiam na stałe: boss ginie gdziekolwiek na arenie, a duży sprite nad podłogą mógłby zasłonić schody.
- Posoka ma własną rampę `ICHOR` (ciemna rdzawa czerwień chityny) — nie myli się z ogniem jaj ani z zielenią leża.

**Generator:** `tools/spider_sprites.py` — rysowanie królowej wydzielone do `queen_pose(...)` z parametrami (podkulenie nóg `curl_leg`, zgasłe oczy, przygaszone/pęknięte jaja, kałuża), `queen_frame` korzysta z niego; arkusz chodu i złożenia wychodzi bajt w bajt taki sam jak wcześniej.

**Gra:**
- `BossVisual.death` (opcjonalne): Matka Pająków ma animację, Strażnik dalej ginie od razu (błysk + ślad);
- `BossFight.defeat`: boss znika z walki od razu (bez celów i ataków, pajączki giną), animacja gra w kierunku `Boss.facing` (`DirectionalAnimator.facing`); łupy, odblokowanie schodów, podniesienie krat i karty nagrody dopiero po jej końcu (`isDefeated` = po animacji). Wcześniej karty zatrzymałyby scenę w pierwszej klatce animacji;
- `GameScene`: karty nagrody tylko, jeśli gracz żyje (mógł zginąć w trakcie animacji od pocisku w locie).

**Testy:** `sprites.test.ts` — animacja śmierci bossa jest kierunkowa, jednorazowa i trwa 0,6–1,5 s (nagroda na nią czeka); rozmiar nowego arkusza sprawdza istniejący test arkuszy.

**Weryfikacja:**
- `npm run build`: 729 testów zielonych;
- w grze (`?seed=7&floor=2`, klawisz B / `debugDefeat`):
  - animacja trwa 1000 ms w kierunku z chwili śmierci (S i E);
  - w trakcie: kraty zamknięte, schody zamknięte, bez kart;
  - po niej: plama, 6 łupów, schody otwarte, karty nagrody;
  - zrzut ekranu w trakcie animacji (podkulone nogi);
- Strażnik (`?seed=7&floor=1`): ginie od razu jak dotąd;
- brak nowych błędów w konsoli.

**Do oceny w testach właściciela:** czy 1 s śmierci nie jest za długo przed nagrodą, czy rozpad w posokę się podoba (alternatywa: zwłoki zostają na stałe pod schodami).

---

## Krok 25 — Rzut siecią Matki Pająków

**Feedback właściciela po kroku 24:** `#ocena` `#matka-pajakow`
- animacja śmierci „w sam raz”; krew mogłaby być jaskrawsza, ale to detal na później (backlog);
- walka z Matką Pająków jest za łatwa. Prośba: nowy atak — sieć rzucana za plecy gracza, która się rozprzestrzenia (jak dawny rozrzut wybuchów Strażnika), żeby było mniej czasu na reakcję, a pajączki szybciej dobiegały.

**Atak „Sieć” (`BossAttackKind.Web`, liczby moje w `SPIDER_QUEEN.web`):**
- wzór ataków: wylęg na przemian z rzutem siecią;
- miejsce: 85 px **za graczem** na linii boss → gracz (tam, dokąd gracz ucieka); od razu czerwony znacznik (obrys pełnego zasięgu + środek);
- zamach 300 ms, lot kłębu łukiem 350 ms (skrócone przy strojeniu: test pokazał, że przy dłuższym czasie uciekający gracz przebiega za plamę);
- po wylądowaniu plama rośnie z 20 do 60 px w 700 ms i leży 6 s; w środku spowolnienie 50% + 0,5 s klejenia (jak pajęczyny leża), dash przechodzi; nie zadaje obrażeń;
- wściekłość: dwie sieci w wachlarzu 70° za graczem i krótszy zamach (mnożnik telegrafu);
- miejsce poza areną (gracz przy ścianie) gra dosuwa w stronę gracza, aż trafi na podłogę areny;
- sieci znikają razem z Matką Pająków.

**Warstwa czysta:** `bossTypes` (`WebAttackDefinition`, `WebShot`, `BossAttackPlan.webs`), `bossAttacks.ts`: `planWeb`, `webPatchRadius`, `isInWebPatch`, `webFlightProgress`; `attackLeadTimeMs` uwzględnia rzut.

**Grafika (`tools/lair_enemies.py`):** `boss-web.png` (128×128: 6 klatek rozrostu o promieniach 20→60 px = hitbox plamy, 2 klatki błysku) i `web-ball.png` (16×16, kłąb w locie, 4 klatki obrotu). Sieć ma ten sam styl co lepkie pajęczyny leża — gracz od razu wie, że spowalnia.

**Phaser (`BossFight`):** znacznik, lot po łuku (wysokość 36 px, czysto wizualnie), rozrost w tempie `spreadMs` (frameRate liczony z liczby klatek), błysk w pętli, `Player.applyTerrainSlow` w plamie.

**Testy:**
- `SpiderQueen.test.ts`: wylęg na przemian z siecią w stałym rytmie; lądowanie za graczem i czasy; wściekłość (2 sieci, wachlarz, krótszy zamach); kierunek przy graczu w miejscu bossa; rozrost i wygasanie plamy; balans (uciekający gracz wbiega w plamę, stojącego nie trafia od razu);
- zgodność sprite'a z hitboxem: promień narysowanej sieci w każdej klatce rozrostu = promień plamy (±3 px).

**Weryfikacja:**
- `npm run build`: 739 testów zielonych;
- w grze (`?seed=7&floor=2`, ręczne `game.step()`, gracz 110 px pod bossem):
  - po wylęgu rzut siecią; miejsce 77 px za graczem (dosunięte o 8 px od ściany areny);
  - kłąb w locie nad ziemią; plama rośnie, potem błysk w pętli;
  - gracz w plamie spowolniony; plama znika po 6 s; po pokonaniu bossa sieci znikają;
  - zrzut ekranu: sieć przy wejściu do areny, w drodze ucieczki;
- brak błędów w konsoli.

**Do oceny w testach właściciela:** czy walka jest teraz wystarczająco trudna; odległość za graczem (85 px), rozmiar (60 px) i czas plamy (6 s).

---

## Krok 26 — Królewska Matka Pająków: wylęg z sufitu, królewski skok, plansza

**Feedback właściciela na starcie kroku:** `#ocena` `#matka-pajakow`
- królowa ma być „bardziej królewska”, a walka bardziej wymagająca;
- sieci za plecami są fajne (odległość 85 px zostaje);
- pajączki powinny spadać z sufitu — gracz ma się poczuć osaczony.

**Wylęg z sufitu (zastępuje wylęg za bossem, liczby moje w `SPIDER_QUEEN.brood`):**
- królowa wydaje zew (animacja złożenia, 667 ms), potem pajączki spadają **po kolei** co 160 ms, pierścieniem 64 px wokół gracza;
- kąty równo podzielone od losowego początku, odchylenie ±20° — z każdej strony jest pajączek;
- miejsce każdego cienia liczone wokół **aktualnej** pozycji gracza w chwili jego pojawienia się, więc pierścień „goni” uciekającego;
- cień rośnie 600 ms (bez czerwonego obrysu — lądowanie nie rani, zagrożeniem jest wybuch), pajączek widoczny na nici w ostatnich 220 ms;
- 4 pajączki (wściekłość: 5), limit żywych 8 (wcześniej 2/3 i 6);
- miejsce poza podłogą areny gra dosuwa w stronę gracza (jak sieć);
- kokony leża bez zmian (osobna ścieżka w `SpiderlingSwarm`).

**Królewski skok (`BossAttackKind.Leap`, `SPIDER_QUEEN.leap`):**
- od razu czerwona strefa lądowania (52 px) na miejscu gracza z chwili planu;
- przysiad 650 ms (królowa spłaszczona), lot łukiem 450 ms (44 px w górę, skala 1,18 w szczycie, cień na ziemi), lądowanie: 16 obrażeń (skalowane z piętrem), odrzut 300, wstrząs kamery;
- po lądowaniu królowa stoi 500 ms — okno na kontrę wręcz;
- wściekłość: krótszy przysiad (mnożnik telegrafu);
- w locie ciało fizyczne wyłączone (przelatuje nad graczem); lądowanie przy murze gra dosuwa do środka areny razem ze strefą;
- królowa lądująca na graczu wypycha go poza swoje ciało (kierunek od niej, przy wspólnym środku — kierunek lotu; nigdy w mur, kolejne kierunki co 45°).

**Rytm:** wzór zew → sieć → skok, przerwa między atakami 2200 → 1600 ms.

**Królewskość:**
- `BossDefinition.title` / `enragedLabel`: plansza w HUD przy przebudzeniu („Matka Pająków — Królowa Pajęczego Leża”), przy wściekłości „Królewski gniew!” (plansza i pasek HP zamiast „wściekły!”); Strażnik bez planszy;
- wstrząs kamery przy przebudzeniu i przy wściekłości (`BOSS_PRESENCE_VISUAL`).

**Kod:**
- czysto: `bossTypes` (`LeapAttackDefinition`, `BossLeap`, `BossAttackPlan.leap`, `SummonSpawn` z przesunięciem względem gracza i chwilą cienia), `bossAttacks` (`planBrood` od nowa, `planLeap`, `leapProgress`, `attackLeadTimeMs` liczy od pierwszego cienia/wybicia), `scaleBossForFloor` skaluje skok;
- Phaser: `combat/CeilingFallView.ts` — widok spadania z sufitu wspólny dla zrzutów leża (krok 23c, `CeilingDropManager` przepięty bez zmian w wyglądzie) i wylęgu; `BossFight` (wylęg, skok, wypchnięcie, wstrząsy, wspólne `clampToward`); `HudScene` (plansza); wygląd w `spriteConfig` (`BOSS_LEAP_VISUAL`, `SPIDERLING_DROP_VISUAL`, `BOSS_PRESENCE_VISUAL`).

**Testy (`SpiderQueen.test.ts`):**
- wylęg: czasy cieni i lądowań po kolei, pierścień o promieniu `ringRadius`, brak dużej luki w pierścieniu (20 seedów), wściekłość, limit żywych, balans (lądowanie poza zasięgiem zapłonu, cień daje czas na ucieczkę);
- rytm zew → sieć → skok w `BossBrain`;
- skok: czasy, strefa na miejscu gracza, `leapProgress`, wściekłość, balans (uważny gracz zdąży wyjść ze strefy), skalowanie obrażeń.

**Weryfikacja:**
- `npm run build`: 742 testy zielone;
- w grze (`?seed=7&floor=2`, ręczne `game.step()`):
  - plansza z tytułem przy wejściu, wstrząs;
  - 4 cienie po kolei wokół gracza (co ~150 ms), pajączki zjeżdżają na niciach i otaczają gracza; stojący gracz −13 HP;
  - skok na stojącego gracza: −18 HP, gracz wypchnięty 50 px od środka królowej, ciało bossa znów włączone;
  - skok na gracza w dwóch narożnikach i przy ścianie areny: lądowanie odsunięte od muru, gracz zostaje na podłodze areny;
  - wściekłość: „Królewski gniew!” na planszy i pasku;
  - zrzuty ekranu: pierścień pajączków z siecią za plecami, królowa w locie nad strefą;
- brak błędów w konsoli.
- **Uwaga z testu:** w jednym przebiegu, gdy pętla gry ruszyła na żywo bez sterowania (przed poprawką wypchnięcia), gracz znalazł się w murze poza areną. Po poprawce (wypchnięcie tylko na podłogę areny) nie powtórzyło się w testach przy ścianach — do obserwacji w testach właściciela.

**Do oceny w testach właściciela:** czy walka jest teraz wymagająca; gęstość pierścienia (4/5 pajączków, 64 px, co 160 ms); siła i telegraf skoku (650 ms + 450 ms, 16 obrażeń); czy plansza nie zasłania walki (3 s, nad środkiem ekranu).

---

## Krok 27 — Matka Pająków poluje: sprint, smagnięcie nogami, trucizna

**Feedback właściciela po kroku 26:** `#ocena` `#matka-pajakow` walka dalej za łatwa. Prośba:
- królowa dostaje przyspieszenie, żeby mogła doskoczyć do gracza;
- dostaje atak wręcz nogami z prostą animacją;
- trafienie nakłada truciznę zadającą tyle, co podpalenie z Ognistej pięści.

**Pościg (liczby moje):**
- zamiast trzymać dystans 150 px królowa poluje:
  - dalej niż 110 px od gracza: sprint 150 px/s;
  - bliżej: chód 70 px/s (wcześniej 45);
  - staje 44 px od gracza, czyli tuż przy nim (ciała stykają się przy 40 px);
- sprint jest wolniejszy niż gracz (200), więc biegnący gracz ucieknie. Gracz spowolniony siecią (100) już nie;
- nowe pola `BossDefinition.sprint` i `BossDecision.speed`.

**Smagnięcie nogami (`BossAttackKind.Lash`, `SPIDER_QUEEN.lash`):**
- atak poza wzorem: królowa smaga, gdy gracz jest bliżej niż 56 px i od poprzedniego smagnięcia minęło 900 ms;
- atak ze wzoru (zew, sieć, skok) ma pierwszeństwo, jeśli nadszedł jego czas, a po smagnięciu czeka do jego końca;
- strefa przed królową:
  - środek 34 px w stronę gracza, promień 30, czyli zasięg do 64 px;
  - zamach 420 ms (po wściekłości 315), potem 10 obrażeń (skalowane z piętrem) i odrzut 220;
  - po ciosie 350 ms przerwy;
- zamach wydłużony z 380 ms: test balansu pokazał, że po wściekłości gracz nie zdążyłby wyjść ze strefy z krawędzi zasięgu.

**Trucizna:**
- `StatusApplication.poison` (ten sam kształt co podpalenie), w `StatusEffects` wspólne `DamageOverTime` dla podpalenia i trucizny;
- liczby wzięte wprost z `ITEM_EFFECTS.fireFist`: 3 obrażenia co 500 ms przez 2 s, łącznie 12. Bez skalowania z piętrem;
- `AreaStrike.status`: strefa przekazuje status w trafieniu. `Player.takeHit` nakłada status z trafienia;
- trucizna tyka w `Player.tick` także w nietykalności, bo to status, a nie nowe trafienie, i może zabić (`Player.die`);
- wygląd:
  - gracz migocze na zielono (`STATUS_TINTS.poison`, wspólne `statusTint`; spowolnienie dalej na niebiesko);
  - zielone liczby obrażeń nad graczem.

**Animacja (`tools/spider_sprites.py`):**
- arkusz `spider-queen_move-birth.png` zastąpiony przez `spider-queen_move-birth-lash.png`: 12 kolumn (1152×768), kolumny 0–7 bez zmian;
- kolumny 8–11 to smagnięcie przednimi nogami:
  - zamach szeroko na boki;
  - uniesienie (skrót perspektywy);
  - cios: pazury schodzą przed kły;
  - uderzenie: pazury skrzyżowane przed paszczą;
- w ostatnich dwóch klatkach pazury są wydłużone i mają kolor jadu (zieleń palety leża);
- animacja rozciągnięta na czas zamachu, więc ostatnia klatka wypada w chwili uderzenia;
- pozostałe arkusze generatora wychodzą bajt w bajt takie same;
- `BossVisual.attacks` (mapa rodzaj ataku → animacja) zastępuje `attack` + `attackKinds`. Strażnik: Nova i Barrage → plucie. Królowa: zew → złożenie, smagnięcie → `lash`.

**Testy:**
- `SpiderQueen.test.ts` (krok 27):
  - sprint z daleka i chód z bliska;
  - sprint wolniejszy niż gracz, ale szybszy niż gracz w sieci;
  - plan smagnięcia: strefa przed królową, trucizna równa Ognistej pięści, strefa sięga gracza;
  - odstęp między smagnięciami, a poza zasięgiem brak smagnięcia;
  - pierwszeństwo ataku ze wzoru;
  - balans: uważny gracz zdąży wyjść ze strefy;
  - skalowanie obrażeń smagnięcia bez skalowania trucizny;
- `itemEffects.test.ts`: trucizna tyka jak podpalenie, niezależnie od niego;
- `sprites.test.ts`: animacje wszystkich ataków bossów istnieją.

**Weryfikacja:**
- `npm run build`: 749 testów zielonych;
- w grze (`?seed=7&floor=2`, ręczne `game.step()`, gracz stoi w miejscu, wzór odsunięty):
  - sprint 150 px/s z 133 px, od 108 px chód 70;
  - smagnięcie na 54 px z animacją `lash`: −11 HP i trucizna, tyknięcia po −3;
  - kolejne smagnięcia co ~1,7 s: stojący gracz spadł ze 100 do 40 HP w 6 s;
  - zrzut ekranu: strefa smagnięcia pod nogami królowej, zielone „-3” nad graczem;
- brak błędów w konsoli.

**Do oceny w testach właściciela:**
- czy walka jest teraz wymagająca;
- prędkość sprintu (150) i próg (110 px);
- zasięg, zamach i odstęp smagnięć;
- czytelność animacji smagnięcia (jest prosta; przy 96 px ruch nóg jest subtelny, czytelność daje głównie czerwona strefa).

**Ocena właściciela po teście kroków 26–27:** `#ocena` `#matka-pajakow`
- sprint w porządku; królowa trafia, kiedy gracz się zagapi;
- smagnięcie: da się uciec, ciosy nie padają za często, czerwona strefa w porządku;
- trucizna i obrażenia w porządku;
- animacja smagnięcia „tak średnio” — słabo widać, właściciel dostrzegł ją dopiero przy drugim trafieniu; zostaje na razie;
- wypychanie gracza przy ścianie po skoku niesprawdzone w teście właściciela (nie walczył przy ścianie);
- ogólnie walka „się zagęściła”; **decyzja:** Matkę Pająków odkładamy, wrócimy przy strojeniu.

---

## Krok 28a — Grzybnia: paleta, arkusz kafli i mgła

**Decyzje właściciela (cały biom, kroki 28a–…):** `#decyzja` `#grzybnia`
- na razie proste biomy: **każdy biom to jedno piętro zakończone swoim bossem**; biomy-„fillery” (nawiązujące do poprzednich albo lekko zmodyfikowane) później;
- Grzybnia: biom grzybowy, ciąg dalszy Pajęczego leża; boss to **Król Pająków zainfekowany grzybem**, zanim pożarła go królowa;
- całe piętro porośnięte grzybami, estetyka fioletowa, ale ciemniejsza, z domieszką niebieskiego, unosząca się mgiełka;
- ograniczone pole widzenia jak w „Mroku”, ale ogranicza je mgła;
- boss: większy niż Matka Pająków, odwłok pokryty kościstym grzybem, chodzi na dwóch grubych łapach, pozostałe odnóża zwisają z boku i kłują jak wiele sztyletów;
- wszystko (kafle, pułapki, efekty, wrogowie, boss) generujemy generatorami (decyzja po kroku 27: generator jako domyślna droga, ręczny rysunek tylko dla animacji, które z generatora wyjdą za słabe).

**Moje propozycje, przyjęte bez sprzeciwu (do zmiany na sygnał właściciela):** `#grzybnia`
- piętro 3 (2 — leże z Matką Pająków, 3 — Grzybnia z Królem);
- mgła gęsta, ze świecącymi grzybami-latarniami zamiast pochodni;
- pułapka: purchawki z trującą chmurą (status trucizny z kroku 27);
- wrogowie: zarażony pająk (Rusher) i grzybiec plujący zarodnikami (Kiter).

**Plan biomu:**
- 28a — paleta, arkusz kafli, mgła (ten krok);
- 28b — wrogowie: zarażony pająk i grzybiec;
- 28c — purchawki;
- 29 — Król Pająków (sprite'y, ataki, w tym kłucie sztyletami-odnóżami).

**Generator (`tools/tower_ruins_tiles.py --biome fungal_grove`):**
- paleta `grzybnia`:
  - kamień w ciemnym fiolecie wpadającym w indygo (barwa 278–300°), mury ciemniejsze niż w leżu;
  - plamy i posoka w ciemnym turkusie pleśni, zarodniki i strzępki w bladym liliowobłękitnym;
  - kości i kapelusze w bladej kości z fioletem;
  - „ogień” to bioluminescencja: cyjan zamiast płomienia (poświata latarni w grze też bierze tę barwę);
- pierwsza wersja podłogi była za ciemna: kontrast obrysu postaci 1,92, a bruk 1,97 przy progu 2,0 (STYLEGUIDE §6a). Podłoga i fuga lekko rozjaśnione, teraz 2,14 i test bruku zielony. Mrok daje mgła, nie kafle;
- dodatki: `extras = ('spider', 'fungus')` — biom dziedziczy z leża jaja, nici i pancerzyki, a do tego:
  - `face_shelf` (kościste grzyby półkowe) i `face_hyphae` (strzępki ze świecącymi końcówkami) w grupie `wallFace.fungus`;
  - `decal_mushrooms_a/b`: kępki grzybów z jedną świecącą plamką — punkt orientacyjny w mgle. Pierwsza wersja wyglądała jak iskierki, przerysowałem kapelusze;
  - `decal_mycel_a/b`: grzybnia, cienkie rozgałęzione strzępki;
  - pochodnie w tym biomie to **grzyby-latarnie**: uchwyt to kościsty trzon z lica (`lantern_stalk`), a 4 klatki płomienia to pulsujący, świecący kapelusz (`lantern_cap`);
- arkusze ruin i leża po zmianach są identyczne co do bajtu (PNG i JSON);
- wynik: `public/assets/tilesets/fungal_grove_tileset.{png,json}` (130 kafli).

**Mgła (`config/lightingConfig.ts`, `FUNGAL_FOG`):**
- ta sama warstwa co mrok (`LightingOverlay`), ale w kolorze mgły — głębokie indygo `#272449`, nie czerń;
- wyraźnie ok. 2 kafle wokół bohatera, potem 4 twarde pasma do 88% na ok. 5 kaflach. Grzyby-latarnie rozwiewają mgłę wokół siebie;
- pierwsza wersja (`#3c3a66`, 85%) była mleczna, przyciemniłem;
- `effects/FogWisps.ts`: dryfujące obłoczki (twarde elipsy, stała alfa 0,14, warstwa pod mgłą);
- zarodniki zamiast pyłków: więcej cząstek, wolniejszych;
- `BiomeDefinition.fog` (pozostałe biomy: `null`);
- **piętro z mgłą nie losuje „Mroku”**: `floorModifierFor` dostał filtr per piętro (`allowed`, `limitsVision`); pozostałe piętra losują dokładnie tak samo jak bez filtra (test). Na seedzie 7 piętro 3 miało wcześniej „Mrok”, teraz „Złotą żyłę”.

**Config:** `FUNGAL_GROVE_TILESET_ASSET`, `FUNGAL_GROVE_DRESSING`:
- kępki grzybów, grzybnia, mniej pancerzyków;
- detale lica 22%;
- pajęczyny w rogach 50%;

`BIOME_BY_FLOOR[3] = FungalGrove`. Do kroku 28b wrogowie z leża (pająk, nietoperz), do kroku 29 na piętrze 3 walczy Strażnik.

**Testy:**
- `biomes.test.ts`:
  - wybór piętra (2 leże, 3 Grzybnia);
  - dekoracje Grzybni;
  - mgła: jasny ton, a nie czerń, wyraźny widok przy bohaterze, gęstsza niż zwykły mrok i rzadsza niż „Mrok”;
  - inne biomy bez mgły;
  - czytelność bohatera, pająka, nietoperza i pajączka na podłodze i bruku Grzybni;
- `floorModifiers.test.ts`: filtr per piętro.

**Weryfikacja:**
- `npm run build`: 759 testów zielonych;
- w grze (`?seed=7&floor=3`): biom `fungal-grove`, 13 grzybów-latarni, modyfikator „Złota żyła”;
- zrzuty ekranu:
  - mgła w pasmach wokół bohatera, z poświatą latarni;
  - grzyb-latarnia na licu, kępka grzybów, pajęczyna w rogu;
  - pająk wyłaniający się z mgły;
- brak błędów w konsoli.

**Do oceny w testach właściciela:** `#grzybnia`
- gęstość i kolor mgły (czy nie za mleczna/za ciemna, czy widok 2 kafli to nie za mało);
- czy grzyby-latarnie i kępki grzybów czytają się jako grzyby;
- czy obłoczki mgły są widoczne.
- **Znane ograniczenie:** Kitery mogą strzelać z mgły, zza granicy widoku — to część wyzwania biomu, do oceny w teście.

---

## Krok 28a (cd.) — Płynne światło zamiast kręgów

**Ocena właściciela po teście Grzybni:** `#ocena` `#grzybnia` biom „uznajmy, że jest OK”. Do poprawy światło: „nie możemy mieć takich kręgów dookoła”. Po czasie irytuje, bo niezależnie od biomu efekt jest ten sam — „jakbyśmy byli jakąś tęczą światła”. Ma być płynne przejście.

**Decyzja właściciela:** `#decyzja` światło przechodzi płynnie. Odwołuje decyzję z kroku 19a („twarde pasma, bez ditheringu”). Bez ditheringu zostaje.

**Zmiana:**
- `systems/lighting.ts`: `banded` zastąpione przez `smoothFalloff` (smoothstep — łagodny start przy bohaterze i łagodne wejście w pełny mrok);
- wspólna krzywa dla mroku otoczenia (winieta 30%), mgły Grzybni, modyfikatora „Mrok” i świateł pochodni/latarni;
- `bands` usunięte z `AmbientProfile`, `TorchLightConfig`, profilu „Mroku” i mgły; klucze tekstur stempli bez liczby pasm;
- STYLEGUIDE §6b zaktualizowany (płynne światło, mgła biomu).

**Testy (`lighting.test.ts`):**
- zamiast „dokładnie N pasm” sprawdzam płynność:
  - sąsiednie piksele różnią się najwyżej o największą stromość smoothstep;
  - setki poziomów mroku;
  - stempel pochodni ma ponad 100 poziomów alfy;
- limity czytelności bez zmian: w strefie walki obrys ≥ 2:1, pełne 30% tylko w narożnikach kadru (teraz 29,9%, porównanie przybliżone).

**Weryfikacja:**
- `npm run build`: 759 testów zielonych;
- zrzuty ekranu bez widocznych pierścieni:
  - Grzybnia: mgła i latarnie (`?seed=7&floor=3`);
  - leże: winieta (`?seed=7&floor=2`);
  - „Mrok”: miękka krawędź (`?seed=3&floor=2`);
- brak błędów w konsoli.

**Do oceny w testach właściciela:** `#grzybnia` czy przejście jest wystarczająco miękkie. Ewentualnie: szerszy pas przejścia albo inna krzywa.

---

## Krok 28b — Zarażony pająk i grzybiec (Grzybnia)

**Zgodnie z zasadą małej liczby archetypów:** `#grzybnia` zarażony pająk to wariant Rushera, a grzybiec wariant Kitera. Logika AI bez zmian. Wyróżnik biomu: obaj zatruwają (status z kroku 27).

**Generator `tools/grove_enemies.py`** (nowy; narzędzia z `lair_enemies.py`, `spider_sprites.py`, paleta `grzybnia`):
- `infected-spider_walk.png` (48×48, 4 klatki chodu): pająk leża, na odwłoku trzy kościste kapelusze zamiast białych pręg, strzępki, cyjanowe oczy;
- `fungoid_walk-spit.png` (48×48):
  - kolumny 0–3 pełzanie, 4–7 plucie;
  - rdzawy kapelusz z bladymi łatkami i jasnym rondem blaszek, za nim wloką się korzenie, cyjanowe oczy pod przednim rondem;
  - przy pluciu kapelusz nabrzmiewa, a przed pyskiem rośnie zielony obłok;
  - pierwsza wersja (nóżki po bokach) wyglądała jak żółw albo biedronka, więc ją przerobiłem;
- `spore-ball.png` (16×16, 4 klatki): zielony rdzeń jadu w bladym obłoku. Ta sama zieleń co zatruty gracz;
- pierwsza wersja kuli była szara i bez jadu, a obłok i korzenie wchodziły w margines — poprawione, walidator czysty.

**Liczby (moje, `combatConfig.ENEMY_VARIANTS`, do strojenia w teście):**
- zarażony pająk: walka Rushera (10 obrażeń) plus trucizna 2 co 0,5 s przez 1,5 s (6), słabsza niż Ognista pięść;
- grzybiec: rytm i zachowanie Kitera; kula za 5 (mag 8), wolniejsza (170 zamiast 240), zamach 450 ms, odnowienie 1,6 s. Trucizna jak Ognista pięść: 3 co 0,5 s przez 2 s (12). Wolniejsza i z dłuższym zamachem, żeby w mgle dało się ją zobaczyć i ominąć.

**Kod:**
- `BaseAttackDefinition.status`: status z trafienia wroga;
- `EnemyManager`: przenosi status w ugryzieniu i w pocisku;
- `ProjectileSpec.status` → `Projectile.status`: trafienie pociskiem nakłada status;
- `EnemyVariant.InfectedSpider` / `Fungoid`, arkusze, `ENEMY_VISUALS` (grzybiec ma płaski, szeroki cień), `ENEMY_PROJECTILE_VISUALS`;
- `biomeConfig`: Grzybnia → zarażony pająk + grzybiec;
- makieta generatora kafli mierzy czytelność nowych wrogów:
  - bohater 2,18 / 3,17;
  - pająk 2,18 / 1,75;
  - grzybiec 2,18 / 1,16 — ciało czytelne dzięki barwie (rdza na fiolecie, Δ 132°).

**Testy:**
- `enemyVariants.test.ts`:
  - mapowanie Grzybni;
  - pająk = Rusher z trucizną słabszą niż Ognista pięść;
  - grzybiec = Kiter ze słabszą i wolniejszą kulą, trucizna równa Ognistej pięści, wygląd pocisku;
- `biomes.test.ts`: czytelność bohatera, zarażonego pająka i grzybca na podłodze i bruku Grzybni.

**Weryfikacja:**
- `npm run build`: 767 testów zielonych;
- w grze (`?seed=7&floor=3`): 9 zarażonych pająków, 1 grzybiec;
  - grzybiec gra animację plucia, kula `spore-ball` leci 170 px/s, trafienie −7 (5 po skalowaniu piętra i Złotej żyle) i trucizna po −3;
  - ugryzienie pająka −14 z trucizną;
  - zrzut ekranu: zatruty bohater migocze na zielono, zielone „-3”, grzybiec w mgle;
- brak błędów w konsoli.

**Do oceny w testach właściciela:** `#grzybnia`
- czy grzybiec czyta się jako grzyb;
- siła trucizny obu wrogów (biom jest teraz wyraźnie trudniejszy od leża);
- czy kulę zarodników widać w mgle.

---

## Krok 28b (cd.) — Mrok na krańcach kadru i klimat Grzybni

**Ocena właściciela po teście (nagranie z gry):** `#ocena` `#grzybnia`
- „kolejny raz problem z oświetleniem”: w pewnym momencie krańce ekranu się rozjaśniają; „może chodzi o jakieś granice”;
- biomy powinny być tym mroczniejsze i pełniejsze, im głębiej wchodzimy;
- podstawowe płytki upstrzone grzybem, naleciałością — „brakuje podstawowego klimatu”, nie chodzi o detale;
- mury bardziej uszkodzone.

**Decyzja:** `#decyzja` każdy kolejny biom jest mroczniejszy od poprzedniego (Grzybnia ciemniejsza niż leże).

**Przyczyna rozjaśniania (błąd od kroku 19a, we wszystkich biomach):**
- z nagrania (klatki 41–45 s i 49–53 s): warstwa mgły kończyła się ostrą krawędzią w 2/3 ekranu, dalej podłoga była odsłonięta;
- warstwa mroku była wyśrodkowana na bohaterze, z zapasem tylko na martwą strefę kamery;
- przy brzegu mapy kamera staje, a przy szybkim ruchu i dashu (lerp 0,12) zostaje w tyle — bohater schodził ze środka kadru i warstwa nie sięgała przeciwnego brzegu;
- w zwykłym mroku (30%) błąd był ledwo widoczny, w gęstej mgle bije w oczy.

**Poprawka:**
- `systems/lighting.ts`: `overlayOrigin`. Warstwa jest wyśrodkowana na kadrze kamery (z poprzedniej klatki) i przycięta do granic świata jak kamera;
- zapas 24 px na ruch kamery w jednej klatce (`LightingOverlay.MARGIN`); stempel światła bohatera nadal w jego pozycji;
- test (`lighting.test.ts`): kadr po ruchu kamery o mniej niż zapas leży w całości pod warstwą — w środku mapy, przy brzegach i w narożnikach;
- w grze: bohater pędzący 900 px/s od środka mapy przez wszystkie 4 narożniki — warstwa pokrywa kadr w 542 z 542 klatek.

**Klimat Grzybni (generator kafli, tylko biom `fungal_grove`; arkusze ruin i leża identyczne co do bajtu):**
- **podłoga zarośnięta:**
  - kafle bazowe: pleśń w fugach (20%), zarodniki, rzadkie świecące drobiny (`overgrow`);
  - duże, nieregularne plamy pleśni z prześwitami (`decal.mold`, 3 warianty, waga 5) i dwa razy więcej nakładek (`decalChance` 0,2);
  - zamiast kurzu przy murach — pleśń wpełzająca z muru, gęsta przy ścianie, dalej strzępiaste języki (`decal.dust*`, szansa 80/70/70%);
  - pierwsza wersja kładła plamy na każdym kaflu bazowym i wyszedł z tego powtarzalny wzór kropek (do tego za jasny turkus) — przeniosłem plamy do nakładek i wyciszyłem kolor pleśni;
- **mury bardziej zniszczone:**
  - pęknięte i wyszczerbione warianty losują się 4× częściej;
  - pleśń w spoinach, plamy na blokach, zacieki na licu;
  - mury ciemniejsze o ok. 0,04 jasności;
- czytelność postaci bez zmian (obrys 2,16 ≥ 2,0).

**Weryfikacja:**
- `npm run build`: 769 testów zielonych;
- w grze piętro 3 z pleśnią przy murach i na płytach. Panel przeglądarki był zbyt wąski na dokładną ocenę szczegółów — ocena w teście właściciela.

**Do oceny w testach właściciela:** `#grzybnia`
- czy krańce już się nie rozjaśniają;
- czy podłoga i mury mają wystarczająco klimatu (ilość pleśni, zniszczenia);
- czy biom jest wystarczająco mroczny.

---

## Krok 29 — Król Pająków: wygląd, ciosy i paraliż

**Ocena i decyzje właściciela:** `#ocena` `#decyzja` `#grzybnia` `#krol-pajakow`
- klimat Grzybni po kroku 28b (cd.) „bardzo na plus — właśnie o coś takiego chodziło”;
- właściciel przygotował własny szkic Króla (ilustracja z ukosa, z przodu) i poprosił o niezależną propozycję Claude'a;
- po porównaniu wybrał połączenie: generator i rzut z góry od Claude'a, wygląd ze szkicu. Ocena: „połączony król jest zajebisty”;
- ciosy zostawił Claude'owi: „to pająk”, pamiętać o ciosach Królowej, użyć grzybów i konkretnych ograniczeń terenu — „żebyśmy czuli strach przed spotkaniem z nim”;
- nowy status: **paraliż**, np. po rzuceniu kokonem albo po mocnym uderzeniu.

**Wygląd (`tools/king_sprites.py` → `spider-king_walk-stab.png`, 128×128, 8 kierunków):**
- z generatora: rzut z góry, chód na dwóch grubych łapach, po dwa zwisające odnóża-sztylety na stronę (opis właściciela z kroku 28), animacje;
- ze szkicu właściciela:
  - zielona, świecąca masa grzybni na odwłoku z bulwami zarodników;
  - pomarańczowe grzyby półkowe na obrzeżu;
  - jasnolawendowy pancerz z kępami mchu;
  - dwa uniesione przednie odnóża-kosy z zakrzywionym, zakażonym ostrzem;
  - osiem zielonych oczu;
- kolumny 0–3 chód, 4–7 atak: zamach, lewe sztylety, prawe, uderzenie (kosy zbiegają się, wszystkie sztylety naprzód);
- wcześniejsze wersje:
  - moja pierwsza propozycja (kościste grzyby jak łuski szyszki, szara);
  - druga (rdzawe brzegi, korona z kolców);
  - pierwsza wersja połączona miała za krótkie ostrza kos;
- pancerz rozjaśniony, bo test czytelności pokazał, że ciemny fiolet zlewa się z podłogą Grzybni (kontrast 1,06).

**Paraliż (nowy status, `StatusApplication.paralysis`):**
- gracz nie chodzi, nie atakuje, nie strzela i nie robi dasha; odrzut z trafienia nadal działa;
- po paraliżu 2 s odporności (`PLAYER_STATUS_RESISTANCE.paralysisImmunityMs`), żeby Król nie zamknął gracza serią; nowy paraliż nie przedłuża trwającego;
- wygląd: bladozielona barwa bohatera (`STATUS_TINTS.paralysis`) i napis „Paraliż!”.

**Ciosy Króla (moje, `bossConfig.SPIDER_KING`, do strojenia w teście):**
- **ścięcie kosami** (mechanika smagnięcia Królowej, `LashAttackDefinition.status` zamiast samej trucizny):
  - z bliska (< 70 px), strefa do 80 px przed Królem;
  - zamach 650 ms, 18 obrażeń, odrzut 320, paraliż 0,7 s;
  - odstęp 1,4 s;
- **grad sztyletów** (`BossAttackKind.Flurry`): 6 ukłuć (po wściekłości 8) w linii w stronę gracza, co 22 px i co 110 ms, każde 8;
- **rzut kokonem** (`CocoonThrow`):
  - kokon leci łukiem 650 ms na miejsce gracza; strefa lądowania widoczna od razu;
  - 6 obrażeń i paraliż 1,2 s;
  - po wściekłości drugi kokon 80 px za graczem, w drodze ucieczki (jak sieć Królowej);
- **wysyp grzybni** (`Bloom`, teren):
  - 3 płaty (po wściekłości 4): pierwszy pod graczem, reszta 55–100 px wokół;
  - telegraf 800 ms, płat rośnie 14 → 40 px i leży 14 s;
  - w płacie trucizna (2 co 0,5 s) i spowolnienie 35%; chroni tylko dash;
  - arena z czasem zarasta (w teście do 6 płatów naraz);
- wzór: grzybnia → sztylety → kokon; ścięcie poza wzorem, gdy gracz jest blisko;
- Król cięższy od Królowej: promień 34, 420 HP (piętro 3: 546), chód 55, staje 52 px od gracza;
- plansza: „Król Pająków — Zainfekowany Władca Grzybni”, przy wściekłości „Gniew Grzybni!”;
- `BOSS_BY_FLOOR[3] = SPIDER_KING`.

**Kod:**
- czysto: `bossTypes` (`FlurryAttackDefinition`, `CocoonThrowDefinition`, `BloomAttackDefinition`, `ThrownObject`, `WebShot.look/status`, `BossAttackPlan.throws`), `bossAttacks` (`planFlurry`, `planCocoonThrow`, `planBloom`), `StatusEffects` (paraliż);
- grafika: `tools/grove_enemies.py` → `mycelium-patch.png` (96×96, rozrost = hitbox płatu, pulsowanie bulw);
- Phaser:
  - `BossFight`: płaty sieci albo grzybni (`BOSS_PATCH_VISUALS`), trucizna terenu (`Player.applyTerrainStatus`);
  - kokon w locie z klatek kokonu leża, pęka przy lądowaniu;
  - napis paraliżu;
- `Player`: paraliż blokuje ruch, dash, cios i strzał.

**Testy:**
- `SpiderKing.test.ts`:
  - piętro 3 → Król;
  - większy od Królowej;
  - skalowanie;
  - plany ścięcia, sztyletów, kokonu i grzybni;
  - balans (z płatu pod sobą da się wyjść);
  - wzór ataków;
  - paraliż z odpornością, bez przedłużania;
  - sprite płatu zgodny z hitboxem;
- `biomes.test.ts`: czytelność Króla na podłodze Grzybni.

**Weryfikacja:**
- `npm run build`: 786 testów zielonych;
- w grze (`?seed=7&floor=3`, gracz stoi 150 px od Króla):
  - kolejno grzybnia, ścięcie (paraliż), sztylety, kokon;
  - do 6 płatów grzybni naraz;
  - paraliż po ścięciu;
  - zrzut ekranu: strefa lądowania kokonu na bohaterze, kokon w locie, „Paraliż!”;
- brak nowych błędów w konsoli (dwa stare wpisy z przeładowań HMR w trakcie zmian).

**Uwagi z testu:** `#krol-pajakow`
- gracz stojący blisko dostaje ścięcie z paraliżem co ok. 3 s, w przerwach między atakami ze wzoru — ostro, do oceny w teście właściciela;
- kokon w 2 s odporności po ścięciu nie paraliżuje (zgodnie z zasadą);
- Król nie ma jeszcze animacji śmierci (ginie od razu, plama) — kandydat na później.

**Do oceny w testach właściciela:** `#krol-pajakow`
- czy czuć strach (gęstość ciosów, zarastanie areny);
- długość paraliżu (0,7 s / 1,2 s) i 2 s odporności;
- siła ścięcia;
- czy grad sztyletów i rzut kokonem są czytelne.

---

## Krok 28c — Purchawki (Grzybnia)

**Decyzja właściciela:** `#decyzja` `#grzybnia` „skończ purchawki”. Potem kolejno: powrót do „Mroku” i następny biom. Pomysł z kroku 28a (purchawki z trującą chmurą) przyjęty bez zmian.

**Reguły (moje, `biomeConfig` → Grzybnia `puffballs`, do strojenia w teście):**
- miejsce:
  - 1–3 purchawki w zwykłym pokoju (biom „pełniejszy” od leża);
  - te same reguły co kokony: 1 kafel od ścian, wolny środek 3×3 (kapliczka), odstęp ≥ 3 kafle;
  - bez kolizji, więc linia wzroku Kiterów bez zmian;
- zapalnik jak u kokonu:
  - gracz ≤ 22 px od środka budzi purchawkę;
  - telegraf 500 ms: purchawka nabrzmiewa i drży, por świeci jadem, czerwona strefa ma pełny zasięg chmury;
- pęknięcie zostawia **trującą chmurę**:
  - rośnie z 20 do 44 px w 400 ms i wisi 4 s;
  - to teren: liczy się środek gracza, trucizna 2 co 0,5 s, odnawiana w chmurze, po wyjściu trwa jeszcze 1,5 s;
  - chroni tylko dash, nietykalność po trafieniu nie chroni;
  - przez ostatnie 600 ms chmura się rozwiewa (tylko wizualnie, truje do końca);
- cios, strzał i Burzowy pęd rozrywają purchawkę od razu:
  - z dystansu da się ją rozbroić, ale chmura i tak zostaje i na chwilę zamyka przejście;
  - nie liczy się do Wampirzego kła;
- chmura nie truje wrogów, bo to ich biom;
- sflaczała skórka zostaje na podłodze jako ślad (jak strzępy kokonu).

**Warstwa czysta:**
- `systems/Puffballs.ts`:
  - `PuffballConfig`, `PoisonCloudConfig`;
  - `poisonCloudRadius` (rozrost i wygasanie), `isInPoisonCloud`;
- zapalnik: `CocoonState` przyjmuje teraz tylko `triggerRadius` i `fuseMs`, więc służy obu pułapkom;
- rozmieszczenie: `planCocoons` (te same reguły miejsca), własna sól RNG `PUFFBALL_SEED_SALT`.

**Grafika (`tools/grove_enemies.py`):**
- `puffball.png` (32×32, 8 klatek):
  - 0–1 spoczynek: blady beż z brodawkami, z poru ulatuje obłoczek;
  - 2–3 nabrzmiewanie i drżenie;
  - 4–7 pęknięcie i sflaczała skórka;
  - barwa celowo inna niż biały kokon leża;
- `poison-cloud.png` (96×96, 8 klatek):
  - 0–5 rozrost, promień 20→44 px, czyli hitbox chmury;
  - 6–7 kłębienie;
  - w grze rysowana z alfą 0,6 nad podłogą i pod postaciami;
- dwie wcześniejsze wersje chmury odrzuciłem:
  - ukośne „odłamki” zamiast kłębów;
  - „kiść winogron” z obwódką każdego kłębu;
  - obecna to jedna sylwetka z ciemnym brzegiem i jasnymi czubkami kłębów;
- pozostałe arkusze generatora wychodzą bajt w bajt takie same.

**Phaser:**
- `entities/Puffball.ts` (cel `MeleeTarget`, bez ciała fizycznego);
- `combat/PuffballManager.ts`: telegraf, pęknięcie, chmury, trucizna przez `Player.applyTerrainStatus`;
- `GameScene`: menedżer tylko, gdy biom ma purchawki; cios, strzał i dash rozstrzygane jak przy kokonach;
- `spriteConfig`: `puffball`, `poisonCloud`, `PUFFBALL_VISUAL`.

**Testy (`tests/systems/puffballs.test.ts`):**
- purchawki tylko w Grzybni; rozmieszczenie na podłodze zwykłych pokojów, limit, >90% pokojów ma purchawkę;
- zapalnik: budzenie, jedno pęknięcie po `fuseMs`, trafienie od razu;
- chmura: rozrost, czas, zniknięcie, środek gracza; trucizna odnawiana co klatkę tyka równo i trwa po wyjściu;
- balans:
  - uważny gracz (reakcja 200 ms) wyjdzie chodem, zanim chmura urośnie;
  - dash przelatuje przez całą chmurę;
  - strzał sięga spoza chmury;
  - trucizna nie mocniejsza niż u zarażonego pająka;
- sprite chmury zgodny z hitboxem (±3 px).

**Weryfikacja:**
- `npm run build`: 802 testy zielone;
- w grze (`?seed=7&floor=3`), 13 purchawek na piętrze:
  - gracz stojący przy purchawce: pęknięcie po ok. 0,5 s, a w chmurze trucizna po −2 co 0,5 s;
  - chmura znika po 4 s;
  - cios z 20 px rozrywa purchawkę i zostawia chmurę, bez leczenia z kła;
  - zrzut ekranu: chmura obok bohatera, skórka w środku;
- brak błędów w konsoli.

**Do oceny w testach właściciela:** `#grzybnia`
- czy chmura czyta się jak gaz (kolor, alfa 0,6);
- zasięg budzenia (22 px) i telegraf 500 ms;
- czas chmury (4 s) i siła trucizny;
- czy purchawek nie jest za dużo (1–3 na pokój).

---

## Krok 30 — „Mrok”: wrogowie widoczni dopiero w świetle

**Punkt wyjścia (backlog p. 2):** `#mrok`
- feedback testera: światło na piętrze „Mrok” jest zbyt jasne, a wrogowie mają się pokazywać dopiero w świetle bohatera;
- próba „pełna czerń poza kręgiem + promień 96 px” została wcześniej odrzucona.
- Stan przed krokiem (`?seed=3&floor=2`): krąg światła 112 px, mrok 94%. Wróg wchodzący w miękką krawędź kręgu był od razu widoczny.

**Decyzje właściciela (na starcie kroku):** `#decyzja` `#mrok` `#grzybnia`
- krąg światła zostaje; **wrogowie poza światłem są całkiem niewidoczni**, bez świecących oczu (odrzucona opcja z oczami jako ostrzeżeniem i opcja „mniejszy krąg”);
- pociski i czerwone strefy ataków zostają widoczne;
- efekt działa w modyfikatorze „Mrok” **i w mgle Grzybni**.

**Reguły (moje, do oceny w teście):**
- widoczność wroga = najsilniejsze światło w jego miejscu:
  - zawsze światło bohatera;
  - w mgle także latarnie;
  - w „Mroku” pochodnie nie rozświetlają mroku (mechanika z kroku 19a), więc nie odsłaniają wrogów;
- od połowy siły światła (`LIGHTING.enemyReveal.revealStrength` = 0,5) wróg jest w pełni widoczny, poniżej płynnie znika. Ta sama płynna krzywa co światło (krok 28a), bez skoku;
- w „Mroku” wróg jest w pełni widoczny do ok. 87 px, znika przy 112 px; w mgle do ok. 90 px, znika przy 160 px;
- ukrywani: zwykli wrogowie i wszystkie pajączki (z kokonów i z wylęgu bossa), razem z cieniem. **Boss zostaje widoczny** — moja decyzja, do potwierdzenia;
- pułapki (kokony, pajęczyny, purchawki) się nie chowają.

**Kod:**
- czysto: `systems/lighting.ts` → `actorVisibility` (światło bohatera i punktowe, próg `revealStrength`); config w `lightingConfig.enemyReveal`;
- Phaser:
  - `effects/EnemyVisibility.ts`: co klatkę (po fizyce, razem z warstwą mroku) ustawia alfę wrogów i klucz `lightVisibility`;
  - `GroundShadow`: cień bierze alfę z klucza `lightVisibility` (mruganie gracza nie rusza jego cienia);
  - `EnemyManager.living`, `CocoonManager.spiderlings`, `BossFight.minions`;
  - `GameScene.hideableEnemies`.

**Testy (`lighting.test.ts`, 4 nowe):**
- „Mrok”: pełna widoczność w pełnym świetle, zero od krawędzi widzenia;
- płynne znikanie bez skoków („Mrok” i mgła);
- latarnia w mgle odsłania wroga z dala od bohatera, poza nią wróg niewidoczny;
- balans: wróg atakujący wręcz (największy `hitRange` wśród wariantów) jest zawsze w pełni widoczny.

**Weryfikacja:**
- `npm run build`: 806 testów zielonych;
- w grze:
  - „Mrok” (`?seed=3&floor=2`):
    - pająk podchodzący do bohatera ma alfę 0 do 114 px;
    - przy 99 px alfa 0,35, od 83 px alfa 1;
    - dalecy wrogowie niewidoczni;
  - Grzybnia (`?seed=7&floor=3`):
    - wszyscy wrogowie poza światłem ukryci;
    - wróg przy latarni widoczny (1761 px od bohatera), a 90 px od latarni znów ukryty;
    - zrzut ekranu: pająk 150 px od bohatera niewidoczny w mgle, purchawka obok widoczna;
- w konsoli jeden wpis 500 z chwili, gdy HMR przeładował plik przed zapisaniem nowego modułu; po przeładowaniu strony brak błędów.

**Do oceny w testach właściciela:** `#mrok` `#grzybnia`
- czy wróg wyłania się z ciemności w dobrym momencie (próg 0,5);
- czy ukryci Kitery strzelający z ciemności to dobre wyzwanie, czy za dużo;
- czy boss też ma się chować.

---

## Krok 31 — Lekko losowa kolejność ataków bossów

**Ocena i prośba właściciela:** `#ocena` `#mrok` `#krol-pajakow`
- test „Mroku” (krok 30) „jest super”;
- boss „wydaje się fajny”, ale nie powinien zawsze używać umiejętności po kolei — kolejność ma być „drobinę losowa”.

**Reguła („worek”, moja, dla wszystkich trzech bossów):** `#decyzja`
- w każdej rundzie boss używa każdego ataku ze wzoru dokładnie raz, w losowej kolejności. Żaden atak nie znika na długo, a gracz nie zna kolejności;
- ten sam atak nigdy nie pada dwa razy z rzędu, także na styku rund;
- pierwszy atak walki zostaje stały — „podpis” bossa:
  - Strażnik: uderzenie;
  - Królowa: wylęg;
  - Król: grzybnia;
- losowanie z RNG bossa (deterministyczne dla seeda);
- smagnięcie Królowej i ścięcie Króla działają jak dotąd, poza wzorem;
- rytm (przerwy, wściekłość) bez zmian.

**Kod:**
- `core/bossTypes`: `PatternOrder` (`Fixed`, `Shuffled`), `BossDefinition.patternOrder` (brak = po kolei);
- `ai/attackPattern.ts`: `AttackPattern`, czyli kolejka ataków (po kolei albo „worek”);
- `BossBrain` bierze z niej kolejny atak zamiast liczyć indeks wzoru;
- `bossConfig`: `patternOrder: Shuffled` u Strażnika, Matki Pająków i Króla.

**Testy:**
- `attackPattern.test.ts` (7):
  - po kolei;
  - każda runda ma każdy atak;
  - pierwszy atak stały, bez powtórzeń z rzędu (50 seedów);
  - pojawia się wszystkie 6 możliwych kolejności rundy;
  - determinizm;
  - wzór pusty i jednoelementowy;
  - wszyscy bossowie mają losową kolejność;
- testy rytmu Strażnika, Królowej i Króla sprawdzają teraz pierwszy atak i komplet ataków w rundzie zamiast stałej kolejności.

**Weryfikacja:**
- `npm run build`: 814 testów zielonych;
- w grze (`?seed=7&floor=3`, Król, gracz 150 px od niego, 45 s), ataki ze wzoru po rundach:
  1. grzybnia, kokon, sztylety;
  2. kokon, grzybnia, sztylety;
  3. grzybnia, sztylety, kokon;
  4. sztylety, kokon, grzybnia;
  5. sztylety, grzybnia, kokon;
- między nimi ścięcia kosami (Król podchodzi do gracza);
- w konsoli dwa wpisy z chwili przeładowania HMR w trakcie zmian (moduł bez dopisanego jeszcze importu); po przeładowaniu walka działa.

**Do oceny w testach właściciela:** `#krol-pajakow` `#matka-pajakow`
- czy to wystarczająco losowe;
- alternatywa: w pełni losowy wybór bez powtórzeń z rzędu, ale wtedy atak może nie wystąpić przez kilka rund.

---

## Krok 32a — Cmentarzysko (piętro 4): paleta, kafle i mgiełka

**Decyzje właściciela:** `#decyzja` `#cmentarzysko`
- nowy biom to **cmentarzysko**: zatruci zaczęli tu umierać — jedni upadli i się rozkładają, inni zmieniają się w grzybowe zombie;
- „ludzki biom”, ale przemieniony w grzybowe zombie;
- grzybnia **dużo mniej intensywna** niż piętro niżej — grzyb ledwo tu dociera, grasują raczej zarażeni ludzie;
- boss jeszcze nieustalony („pomyślimy”); ten krok to ogólny klimat;
- z trzech kandydatek palety wybrana **C „trupia zieleń”**. Odrzucone:
  - A „zimny popiół” (moja rekomendacja);
  - B „ziemia grobowa”.

**Klimat (moje propozycje, przyjęte razem z paletą):**
- płyty nagrobne w posadzce: wyryty krzyż, zatarty napis, zgnilizna u stóp;
- zwłoki zatrutych w łachmanach (wyciągnięte albo zwinięte): szarozielona skóra, żebra, plama rozkładu, kilka strzępek i grzybków;
- rozrzucone kości z czaszkami i świeczki wotywne;
- na licach nisze grobowe z czaszkami, kostnica (rząd czaszek) i epitafia; świece w uchwytach zamiast pochodni;
- grzybnia tylko jako nikłe strzępki (w fugach 4% i jako rzadka nakładka) — bez pleśni i kępek Grzybni;
- **mgiełka:**
  - prawie czarny opar w trupiej zieleni (`#121812`), a nie fioletowa mgła;
  - pełny widok 72 px (Grzybnia 64), mrok do 92% (Grzybnia 88%), czyli szerszy widok przy bohaterze, ale ciemniej dalej;
  - rzadkie, płaskie smugi przy ziemi i opadający kurz grobowy;
- zgodnie z krokiem 30 wrogowie chowają się w mgiełce i wychodzą dopiero w świetle; piętro z mgiełką nie losuje „Mroku”;
- wrogowie do czasu własnych (zarażeni ludzie, krok 32b): zarażony pająk i grzybiec z Grzybni; boss: Strażnik.

**Generator (`tools/tower_ruins_tiles.py --biome graveyard`):**
- palety `cmentarz_popiol`, `cmentarz_ziemia`, `cmentarz_trupi` (biom bierze `cmentarz_trupi`). Jasność podłogi jak w Grzybni, mury ciemniejsze;
- nowe pola palety `flesh` (zgniła skóra) i `mycel` (resztki grzybni), puste w innych biomach;
- dodatki `grave`:
  - `grave_decal`: płyta 1×2, zwłoki 2×1 w dwóch pozach, kości, świeczki, nikła grzybnia;
  - `grave_face`: nisza, epitafium, czaszki;
  - `overgrow_grave`: strzępki w fugach, zacieki zgnilizny na licach;
- pierwsza wersja miała zwłoki pionowe (1×2) — z rzutu z góry wyglądały jak stojąca postać, którą łatwo pomylić z wrogiem. Wszystkie zwłoki leżą teraz w poprzek;
- makieta: obsada zastępcza (`MOCKUP_ACTORS_GRAVE`), nakładki i lica biomu (`MOCKUP_BIOME_DECALS`, `MOCKUP_BIOME_FACES`);
- wynik: `public/assets/tilesets/graveyard_tileset.{png,json}` (132 kafle); arkusze ruin, leża i Grzybni identyczne co do bajtu.

**Czytelność (makieta, palety A/B/C):**
- bohater i zarażony pająk czytelni na wszystkich;
- grzybiec słaby na B i C (ciało 1,13, Δbarwy 49° na C);
- grzybiec zostaje tylko do czasu wrogów biomu — ich czytelność na palecie C sprawdzimy w kroku 32b.

**Gra:**
- `BiomeId.Graveyard`, `BIOME_BY_FLOOR[4]`;
- `GRAVEYARD_TILESET_ASSET`, `GRAVEYARD_DRESSING` (nakładki 14%, kości, świeczki, nikła grzybnia, lica 30%, pajęczyny 30%), `GRAVEYARD_MIST`;
- `FloorDressing`: nowe `largeDecals` — duże nakładki biomu (płyty 1,2%, zwłoki 1% na kafel), kładzione tylko w całości na wolnej podłodze. Biomy bez nich nie zużywają losowań, więc ich dekorowanie się nie zmienia.

**Testy:**
- `biomes.test.ts`:
  - piętro 4 to Cmentarzysko;
  - dekoracje biomu, zwłoki zawsze 2×1;
  - grzyb ledwo dociera (bez pleśni i kępek, grzybnia < 15% wag);
  - mgiełka ciemniejsza niż mgła Grzybni, z szerszym widokiem, słabsza niż „Mrok”;
  - czytelność bohatera i zarażonego pająka;
- `FloorDressing.test.ts`: duże nakładki w całości na podłodze; pusta lista nie zmienia dekorowania.

**Weryfikacja:**
- `npm run build`: 824 testy zielone;
- w grze (`?seed=7&floor=4`):
  - biom `graveyard`, 11 świec, 13 wrogów, modyfikator „Kapliczka łaski”;
  - zrzuty: płyty nagrobne i świeczki w trupiej zieleni, mrok mgiełki za pokojem;
  - świece w uchwytach, kostnica i nisza na licu, kości;
- brak nowych błędów w konsoli.

**Do oceny w testach właściciela:** `#cmentarzysko`
- klimat: czy to już cmentarzysko i czy grzyba jest wystarczająco mało;
- gęstość zwłok, płyt i świeczek;
- mgiełka (kolor, zasięg widoku);
- czy zwłoki czytają się jako zwłoki.

---

## Krok 32b — Zarażeni i siewcy (Cmentarzysko)

**Decyzje właściciela:** `#decyzja` `#cmentarzysko` „działać według twojego planu” — najpierw zwykłe zombie, potem Wampirzy Lord (z tasakiem); po każdym kroku commit i push.

**Wrogowie (zasada małej liczby archetypów — logika AI bez zmian):**
- **zarażony** (`EnemyVariant.Zombie`, Rusher):
  - człowiek w rdzawych łachmanach, blada, zimna skóra, ręce wyciągnięte przed siebie;
  - na barku i ciemieniu grzybki, a ze strzępek świeci grzybnia;
  - zamach pazurami: ręce cofnięte, uniesione szeroko, cios do środka, skrzyżowane dłonie w chwili trafienia;
- **siewca** (`EnemyVariant.Sower`, Kiter):
  - zombie, któremu zamiast głowy wyrósł wielki fioletowy kapelusz z blaszkami, ręce zwisają;
  - przy pluciu kapelusz nabrzmiewa, a przed blaszkami rośnie obłok jadu;
  - pluje kulą zarodników grzybca.

**Liczby (moje, `combatConfig.ENEMY_VARIANTS`, do strojenia w teście):**
- zarażony:
  - 11 obrażeń (pająk Grzybni 10), zamach 420 ms (350), odnowienie 1,1 s;
  - trucizna jak u zarażonego pająka (2 co 0,5 s przez 1,5 s);
  - cięższy, ale czytelniejszy cios;
- siewca: atak identyczny jak grzybca (5 obrażeń, kula 170 px/s, trucizna jak Ognista pięść).

**Czytelność na palecie C:** barwy celowo daleko od oliwkowej podłogi: rdza i blada skóra, fiolet kapelusza.
Makieta generatora:
- zarażony: obrys 2,24, ciało 1,97, Δbarwy 131°;
- siewca: obrys 2,24, ciało 1,11, ale Δbarwy 151° — czytelny barwą;
- grzybiec z kroku 32a znika z biomu.

**Kod:**
- `tools/grave_enemies.py` (nowy):
  - `zombie_walk-claw.png`, `sower_walk-spit.png` (48×48, 8 kierunków, kolumny 0–3 chód, 4–7 atak);
  - walidator czysty;
- `spriteConfig`: arkusze `zombie`, `sower`, `ENEMY_VISUALS` (zarażony ma zamach `claw`), pocisk siewcy = `sporeBall`;
- `biomeConfig`: Cmentarzysko → zarażony + siewca;
- generator kafli: makieta i miary czytelności Cmentarzyska z nowymi wrogami.

**Testy:**
- `enemyVariants.test.ts`:
  - mapowanie biomu;
  - zarażony mocniejszy od pająka, z dłuższym zamachem i tą samą trucizną;
  - siewca = atak grzybca, własny wygląd;
  - 4 klatki zamachu;
- `biomes.test.ts`: czytelność bohatera, zarażonego i siewcy na podłodze i bruku Cmentarzyska.

**Weryfikacja:**
- `npm run build`: 833 testy zielone;
- w grze (`?seed=7&floor=4`), na piętrze 9 zarażonych i 4 siewców:
  - zarażony gra zamach `claw` i trafia z odrzutem;
  - siewca gra `spit`, a kula zatruwa;
  - zrzut ekranu: zarażony gryzie bohatera (−12, trucizna −2), zwłoki na posadzce;
- brak nowych błędów w konsoli.

**Do oceny w testach właściciela:** `#cmentarzysko`
- czy zarażony i siewca wyglądają jak ludzie zmieniający się w grzybowe zombie;
- siła i tempo zamachu zarażonego;
- czy siewca nie jest za bardzo podobny do grzybca.

---

## Krok 33 — Wampirzy Lord: spiżarnia, uczta i ciosy

**Decyzje właściciela:** `#decyzja` `#wampirzy-lord`
- broń: tasak; mechanika z mojej propozycji przyjęta;
- po pierwszym podglądzie wyglądu: „będziemy musieli zmodyfikować tego sprite'a, ale póki co pójść dalej” — dołożyć kokony i brakujące elementy, właściciel przetestuje.

**Wygląd (`tools/lord_sprites.py` → `vampire-lord_walk-cleave-bite.png`, 112×112, 8 kierunków) — do przeróbki:**
- wychudzony arystokrata w winnym płaszczu z wysokim kołnierzem, czarny surdut ze złotym obszyciem;
- zamiast głowy szczęka-paszcza z kłami, a na karku grzybnia ze świecącymi końcówkami;
- tasak w prawej ręce, szponiasta lewa dłoń;
- kolumny: 0–3 chód, 4–7 tasak (za bark, zamach, cięcie, wybrzmienie), 8–11 kąsanie (też uczta i zew);
- pierwsza wersja (sztywny prostokątny płaszcz w paski i mały tasak) poprawiona przed pokazaniem.

**Spiżarnia i uczta (moje liczby, `bossConfig.VAMPIRE_LORD.feast`, do strojenia w teście):**
- 4–6 kokonów z zarażonymi przy ścianach areny (`dungeon/LarderPlanner.ts`, własna sól RNG):
  - 1 kafel od muru, poza środkiem 7×7, z odstępem ≥ 3 kafle;
  - bez kolizji;
- pierwsza uczta po 7 s walki, potem co 11 s (po wściekłości „Głód!” co 6,5 s):
  - Lord idzie do najbliższego kokonu, zostawiając gracza w spokoju;
  - stoi przy nim 1 s i pożera go — to okno na kontrę;
- uczta daje +40 HP i stos wzmocnienia: +15% obrażeń stref i +10% chodu, najwyżej 4 stosy;
- stos przyznaje się tylko, jeśli kokon jeszcze był — gracz może go zniszczyć w trakcie;
- kokon trafiony przez gracza (cios, strzał, dash) pęka i wypuszcza **zarażonego** (zwykły Rusher biomu); nie liczy się do Wampirzego kła;
- po śmierci Lorda kokony pękają bez zarażonych.

**Ciosy (wzór losowy jak w kroku 31: tasak → szarża → zew; pierwszy zawsze tasak):**
- **kąsanie szczęką** (poza wzorem, mechanika smagnięcia):
  - z bliska (< 62 px), zamach 450 ms, 12 obrażeń, odstęp 1,3 s;
  - trafienie **leczy Lorda o 12** (nowe `AreaStrike.healOnHit`);
- **szarża z kłapnięciem** (mechanika królewskiego skoku): przysiad 600 ms, lot 400 ms, strefa 46 px, 15 obrażeń;
- **tasak** (`BossAttackKind.Cleave`): strefa 46 px przed Lordem, zamach 800 ms, 22 obrażenia, odrzut 340;
- **zew spiżarni** (`BossAttackKind.Call`): wybrane kokony drżą 700 ms, potem pęka 1 (po wściekłości 2) i wychodzą zarażeni;
- Lord: 460 HP (piętro 4: 667), promień 28, chód 60, sprint 135 z daleka (> 150 px);
- plansza: „Wampirzy Lord — Ucztujący w Kryptach”, wściekłość „Głód!”.

**Kod:**
- czysto:
  - `bossTypes`: `Cleave`, `Call`, `Feast`, `BossId.VampireLord`, `CleaveAttackDefinition`, `CallAttackDefinition`, `FeastDefinition`, `FeastBite`, `LarderRelease`, `LashAttackDefinition.healOnHit` (status smagnięcia opcjonalny);
  - `bossAttacks`: `planCleave`, `planCall`, `planFeast`; czas wiodący animacji obejmuje ucztę i zew;
  - `BossBrain`: pora uczty, marsz do najbliższego kokonu, stosy (`feasted`, `feastStacks`), mnożniki obrażeń i chodu;
  - `LarderPlanner` (dopisany do `PURE_FILES`);
- grafika: `tools/grave_enemies.py` → `larder-cocoon.png` (48×48): szary oplot grzybni z twarzą w szczelinie i wystającą dłonią; oddech, drżenie, rozdarcie, pusty oplot na podłodze;
- Phaser:
  - `entities/LarderCocoon.ts`;
  - `BossFight`: kokony jako cele gracza, uczta, zew, leczenie z kąsania, sprzątanie po śmierci;
  - `Boss`: `heal`, `feasted`, kokony w `tick`;
  - `GameScene.spawnRusher`.

**Testy (`VampireLord.test.ts`, 17):**
- piętro 4 → Lord; wzór; skalowanie tasaka;
- planer kokonów: pierścień przy ścianach, podłoga, odstęp, środek wolny, determinizm;
- uczta:
  - marsz do najbliższego kokonu; bez kokonów idzie do gracza;
  - plan uczty i czasy; odstęp, częściej po wściekłości;
  - limit stosów, wzmocnienie obrażeń i chodu;
- ciosy:
  - geometria tasaka; balans (uważny gracz ucieknie spod tasaka także po wściekłości);
  - leczenie z kąsania; zew 1/2 kokony;
  - szarża; uczta nie jest atakiem ze wzoru;
- testy Królowej i Króla: piętro 4 nie ma już Strażnika.

**Weryfikacja:**
- `npm run build`: 855 testów zielonych;
- w grze (`?seed=7&floor=4`, wrogowie usunięci, nieśmiertelny bohater stoi przy Lordzie, 25 s):
  - 5 kokonów, plansza z tytułem;
  - kolejno: tasak, kąsanie, szarża, kąsanie, zew (kokon pęka, wychodzi zarażony), uczta po 8,5 s (kokon znika, +40 HP, 1 stos) i dalej;
  - kąsania leczą Lorda;
  - zrzut: Lord z uniesionym tasakiem, obok wypuszczony zarażony;
- brak nowych błędów w konsoli.

**Uwagi z testu (do oceny w teście właściciela):** `#wampirzy-lord`
- zew co rundę szybko opróżnia spiżarnię (5 kokonów w ok. 20 s, a uczta zdążyła raz). Może zew powinien wypuszczać zarażonego bez niszczenia kokonu, albo być rzadszy;
- leczenie z kąsania (12) przy graczu, który stoi przy Lordzie — czy nie za dużo;
- tempo uczty (pierwsza po 7 s, co 11 s) i siła stosów;
- wygląd do przeróbki (decyzja właściciela).

---

## Publikacja dla testerów — GitHub Pages

**Decyzje właściciela:** `#decyzja`
- repozytorium publiczne, gra w przeglądarce na GitHub Pages dla testerów;
- e-mail właściciela nie może być publiczny.

**Zrobione:**
- historia przepisana:
  - wszystkie commity mają autora `wvytz` z adresem noreply GitHuba (`10197578+wvytz@…`);
  - kopia zapasowa starej historii: `tools/out/topdown-przed-zmiana-emaila.bundle` (lokalnie, poza gitem);
  - globalny `git config` na Kuźni też na noreply;
- `npm run deploy:pages` (`tools/deploy-pages.mjs`): build (typy + testy + Vite) i nadpisanie gałęzi `gh-pages` zawartością `dist/` (z `.nojekyll`). Bez GitHub Actions, bo token `gh` nie ma uprawnienia `workflow`;
- repozytorium publiczne, Pages włączone z `gh-pages`;
- gra: **https://wvytz.github.io/topdown/**.

**Weryfikacja:** strona zbudowana (`built`), wszystkie zasoby 200, gra startuje na piętrze 1 bez błędów w konsoli.

**Ograniczenie:** `?seed=N&floor=M` działa tylko w `npm run dev` — testerzy zaczynają od piętra 1.

## Wspólna lista wyników — Cloudflare Worker `#highscore`

**Decyzja właściciela:** `#decyzja` `#highscore`
- GitHub Pages tylko serwuje pliki, więc wspólna lista wyników stoi na osobnej usłudze: **Cloudflare Worker + baza D1** (wybór właściciela po porównaniu Supabase / Firebase / Cloudflare).
- **Imię gracza (decyzja właściciela): wpisywane po śmierci.** Przy pierwszej śmierci panel prosi o imię (max 12 znaków: litery, cyfry, spacja, `_`, `-`; Enter zapisuje, Esc pomija). Gra je zapamiętuje i kolejne wyniki idą już z nim.

**Zrobione:**
- `persistence/SharedHighscores.ts`: obudowuje dotychczasowy `HighscoreStorage` (interfejs bez zmian):
  - zapis lokalny od razu, panel śmierci pokazuje go natychmiast;
  - wspólna lista dochodzi asynchronicznie i podmienia podium i miejsce;
  - bez sieci wynik czeka w kolejce (`localStorage`, max 20) i leci przy następnej śmierci.
- `persistence/remoteScores.ts`: adapter workera (`GET/POST /scores`); adres z `VITE_SCORES_URL`. Bez adresu gra działa jak dawniej (lista lokalna).
- `worker/`: kod workera, schemat D1 i instrukcja wdrożenia (`worker/README.md`). Walidacja wpisu, zapis tylko ze strony gry i `localhost:5173`, limit 10 wpisów / 10 min z jednego IP (IP jako skrót).
- Panel śmierci: nagłówek „łączenie…” / „WSZYSCY GRACZE”; wiersze z imieniem („—” dla wpisów bez imienia).
- Imię: `sanitizePlayerName` / `isNameChar` w `systems/Highscores.ts` (czyste), zapamiętane w `persistence/PlayerName.ts`; worker sprawdza je tymi samymi zasadami.
- Liczby (limit czasu 5 s, kolejka 20) w `HIGHSCORE_CONFIG`.

**Testy:** `tests/persistence/sharedHighscores.test.ts` (miejsce na wspólnej liście, kolejka offline, limit kolejki, uszkodzone dane), `tests/persistence/remoteScores.test.ts` (adapter HTTP, imię null), `tests/persistence/playerName.test.ts`, czyszczenie imienia w `tests/systems/highscores.test.ts`. Worker sprawdzony skryptem z atrapą D1 (walidacja wpisu i imienia, 403 z obcej strony, 429 po limicie).

**Weryfikacja w przeglądarce:** `npm run dev` z `VITE_SCORES_URL` na lokalnym serwerze z kodem workera i atrapą D1. Śmierć → panel imienia (wpisane „Wi<c>io” daje „Wicio”) → Enter → wpis trafia do bazy, panel pokazuje „WSZYSCY GRACZE” i miejsce 2 za wpisem z bazy. Bez błędów w konsoli gry.

**Wdrożenie (zrobione):**
- Konto Cloudflare właściciela, subdomena workers.dev `wvytz`.
- Baza D1 `tower-crawler-scores` (id w `worker/wrangler.toml`), schemat nałożony `--remote`.
- Worker: https://tower-crawler-scores.wvytz.workers.dev (`GET/POST /scores`).
- `.env.production` z `VITE_SCORES_URL` jest w repozytorium (adres nie jest tajny); gra na GitHub Pages wdrożona z nim przez `npm run deploy:pages`.

**Ograniczenie:** wynik liczy przeglądarka, więc da się go sfałszować; worker odsiewa tylko oczywiste bzdury.

---

## Krok 34 — Ekran startowy w stylu automatów

**Prośba właściciela:** `#decyzja` `#ekran-startowy`
- krótki ekran startowy przed pierwszą planszą: tylko duży napis na środku, widoczny przez chwilę;
- klimat automatów (arcade), w tle ruiny wieży i potwory, ale tak, żeby nie odciągały uwagi; „mocne otwarcie”;
- projekt pokazany na kanwie Claude Design (paleta z systemu „Matka Pająków”), właściciel zaakceptował kierunek: „tak zrób, dopasuj do gry”.

**Co widać (960×540, ok. 2,8 s):**
- z czerni wychodzi tło: zrujnowana wieża z wyszczerbionym szczytem, łamane kolumny, pajęczyny w rogach, pająk na nitce, nietoperz, pajączki z pulsującymi workami-bombami na gruzie;
- tło tylko w tonach chityny 0–2 i obrysu; akcenty to pojedyncze piksele: czerwone oczy (Matka w bramie wieży, coś w oknach) i okno z pochodnią;
- 0,4 s: **CRAWLER** uderza ze skali 2,6, odbija się (0,94 → 1,04 → 1) — błysk, wstrząs kamery, ciepła poświata za logo;
- litery z własnego fontu 5×7 (piksel = 16 px ekranu), lico w pasach rampy ognia (egg-3 → egg-1), ognista warga egg-0, obrys i 4-stopniowe wytłoczenie w dół (chityna) — jak logotypy z automatów;
- 0,8 s: **TOWER** opada w 4 skokach (pikselowo) między ozdobnikami z rombem ognia;
- 1,2 s: zapalają się oczy (druga grupa 0,7 s później), potem mrugają;
- 1,5 s: wpisuje się „— PIĘTRO 1 · RUINY WIEŻY —” (nazwa biomu z `biomeConfig`);
- 2,4 s: wygaszenie do czerni i start piętra 1; do tego iskry, winieta i delikatne linie CRT.

**Decyzje:**
- ekran rysujemy wyłącznie prostokątami (`Graphics`) i dwiema teksturami z gradientem (poświata, winieta) — bez plików graficznych i bez fontu z sieci; logo to piksele, nie tekst;
- zasoby gry ładują się **pod** ekranem: `SplashScene` startuje pierwsza i uruchamia `BootScene`; jeśli ładowanie trwa dłużej, tytuł po prostu trzyma się na ekranie (wygaszenie nigdy przed gotowością gry);
- dowolny klawisz albo klik pomija resztę ekranu (od razu wygaszenie);
- czas liczony od czasu pętli, nie z sumy delt — Phaser wygładza i przycina deltę, więc na wolnym sprzęcie ekran trwałby dłużej;
- restart po śmierci nie pokazuje ekranu ponownie (restart idzie prosto do `GameScene`).

**Kod:**
- czysto:
  - `core/pixelArt.ts`: font 5×7 (`pixelText`, litery logo) i linia Bresenhama (`pixelLine`, pajęczyny);
  - `config/splashConfig.ts`: oś czasu, układ, paleta, rysunek tła (prostokąty w siatce 240×135, detale w 480×270);
  - `systems/splashTimeline.ts`: `splashFrame` (stan ekranu w chwili t) i `splashFadeStart` (kiedy przejść do gry);
- Phaser:
  - `scenes/SplashScene.ts` — tylko rysuje klatkę;
  - `BootScene`: gdy ekran startowy trwa, zostawia dane startu w rejestrze (`BOOT_START_DATA_KEY`) i się zatrzymuje;
  - `SceneKey.Splash`, `main.ts` (SplashScene pierwsza);
- dev: `?nosplash` w adresie pomija ekran.

**Testy:**
- `tests/core/pixelArt.test.ts` (7): kształt znaków, szerokość napisu, odstępy, nieznany znak, ciągłość linii;
- `tests/systems/splashTimeline.test.ts` (12): wejście z czerni, uderzenie i odbicie, błysk, skokowe opadanie TOWER, oczy i mruganie, wpisywanie podtytułu, kolejność przed wygaszeniem, koniec ekranu; czekanie na załadowanie, pominięcie.

**Weryfikacja:**
- `npm run build`: typy, 877 testów, build;
- przeglądarka (Chromium, zrzuty klatek): logo, tło i podtytuł na miejscu, po ok. 2,8 s aktywne `GameScene` i `HudScene`, brak błędów w konsoli.

---

## Krok 35 — Ekran śmierci: rozkładający się napis i krew

**Prośba właściciela:** `#decyzja` `#highscore` `#ekran-smierci`
- ekran po śmierci dopasowany do ekranu startowego (krok 34);
- gra pod spodem przyciemniona, ale dalej widać animacje przeciwników;
- napis POLEGŁEŚ zostaje, ale z efektem rozkładu i drobinkami krwi;
- na środku dalej wynik i tablica rekordów;
- po zrzucie: „wszystko OK, deployuj i lecimy dalej”.

**Co widać:**
- gra nie staje — przyciemnienie narasta do 62% w 0,6 s, krawędzie w winiecie zakrzepłej krwi; wrogowie dalej się ruszają pod spodem;
- 0,25 s: **POLEGŁEŚ** uderza (skala 2,2 → 1 z odbiciem), czerwony błysk, wstrząs, chmura kropel krwi;
- napis z fontu pikselowego jak CRAWLER (nowe litery P, G, S, Ł i Ś z akcentem), lico w pasach rampy oczu (od eye-2 do ciemnej krwi), obrys i wytłoczenie;
- **rozkład** od 1,2 s przez 7 s:
  - piksele liter rozbite na bloki 2×2; blok najpierw ciemnieje („gnije”, 0,6 s), potem odpada i spada;
  - najpierw kruszą się krawędzie, wnętrze później i rzadziej;
  - odpada najwyżej 30% bloków, więc napis zostaje czytelny; w dziurach prześwituje ciemne wnętrze litery;
- **krew:** 7 źródeł na dolnych krawędziach liter — kropla nabrzmiewa i spada co 1,4–2,8 s;
- wynik, ozdobnik, „NAJLEPSZE WSPINACZKI” i wiersze tablicy wchodzą po kolei jak na automacie; „R — NOWA WSPINACZKA” miga;
- przyciemnienie przykrywa też resztę HUD, więc nic nie nachodzi na tablicę.

**Kod:**
- czysto:
  - `core/pixelArt.ts`: nowe litery, akcenty nad literą (`PIXEL_ACCENTED`, pole `top` napisu);
  - `config/deathScreenConfig.ts`: oś czasu, rozkład, fizyka kropel, układ, paleta krwi;
  - `systems/deathScreen.ts`: `deathFrame`, `splitIntoBlocks`, `planCrumble` (własna sól RNG), `planDrips`, `dripsReleased`, `stepParticle`;
- Phaser: `effects/DeathScreen.ts` zastępuje panel śmierci w `HudScene`; restart (R) chowa ekran i czyści krople.

**Testy (`tests/systems/deathScreen.test.ts`, 11):** litery i akcent Ś; przyciemnienie nigdy nie zasłania gry; uderzenie i błysk; kolejność wyniku, wierszy i komunikatu; rozkład deterministyczny, limit 30%, okno czasu, wnętrze później; krople z dolnych krawędzi (nie z akcentu), rytm kropel; grawitacja.

**Weryfikacja:**
- `npm run build`: typy, 890 testów, build;
- przeglądarka (`?nosplash&seed=7&floor=2`, śmierć wymuszona przez `window.__game`): zrzuty po 0,35–8 s — gra widoczna pod spodem, napis kruszy się i krwawi, tablica czytelna; R startuje nowy run; brak błędów w konsoli;
- wdrożone na GitHub Pages razem z krokiem 34.

---

## Kroki 34–35 + wspólna lista wyników — scalenie `#highscore` `#ekran-smierci`

**Problem (zgłoszenie właściciela):** na GitHub Pages nie było ekranu startowego, a ekran śmierci był stary. Kroki 34–35 leżały na osobnej gałęzi (`claude/beautiful-knuth-7datv1`) i nie trafiły do `main`; wdrożenie wspólnej listy wyników z `main` nadpisało `gh-pages` wersją bez nich.

**Co zrobiono:**
- `main` scalony z gałęzią kroków 34–35; jedyny konflikt w `HudScene` — zostaje nowy `DeathScreen`, stary panel śmierci usunięty;
- `effects/DeathScreen.ts` obsługuje wspólną listę:
  - przy pierwszej śmierci bez zapamiętanego imienia: „TWOJE IMIĘ NA TABLICY WYNIKÓW”, pole z kursorem, „ENTER — ZAPISZ · ESC — BEZ IMIENIA”; bez miejsca w wyniku i bez „R — NOWA WSPINACZKA”;
  - wiersze tablicy z imieniem; nagłówek zależny od źródła (lokalna / łączenie… / wszyscy gracze);
  - nowy obiekt tej samej śmierci (litera imienia, przyjście wspólnej tablicy) odświeża tylko tekst — animacja rozkładu nie startuje od nowa.

**Uwaga:** na gałęzi `claude/vibrant-thompson-o7nlmz` był inny „Krok 34” (Grzybowy Pożeracz) — po scaleniu to krok 39.

**Weryfikacja:** `npm run build` (903 testy); przeglądarka: ekran startowy, śmierć wymuszona przez `window.__game`, wpisanie imienia i tablica z imieniem.

---

## Krok 36 — Czarodziejka: sprite'y drugiej bohaterki `#czarodziejka`

**Decyzja właściciela:** `#decyzja` `#czarodziejka`
- Plan palety i klatek przedstawiony na płótnie (Design) i zaakceptowany przed implementacją.
- Suknia **szafirowa** (szkarłat odpadł: na piaskowcu ma ok. 1,36 : 1 i za małą różnicę barwy, więc nie spełnia §6a).
- **Kule energii wypuszcza atak** (kolumna 7 rzutu zaklęcia), a nie tylko krążą wokół postaci.

**Zrobione:**
- Generator `tools/sorceress_sprites.py` (Pillow, `rotate45` i `outline` z istniejących narzędzi). Postać z brył na N, 8 kierunków z obrotu, obrys `#1b1a22` po obrocie, cieniowanie płaskie bez ditheringu.
- `sorceress_walk-cast.png` (384×384, komórka 48×48, pivot 24,24):
  - 0–3 chód: suknia prawie nieruchoma (przód rąbka ±1 px), włosy falują mocno (koniec ±3 px, w klatce 2 wydłużone i rozdzielone na 2 pasma);
  - 4–7 rzut zaklęcia: zamach (kostur −1 px, kryształ ciemnieje), pchnięcie (+2 px), rozbłysk (najjaśniejszy ton i 5 iskier bez obrysu), powrót; kula wylatuje w kolumnie 7, 17 px przed pivotem.
- `sorceress_orb.png` (64×16, komórka 16×16, `rotate: false`): kula 10 px w rampie kryształu, blask okrąża obwód co 90°.
- Paleta: włosy `#282a3c` `#353b55` `#48516f` `#63708f`; suknia `#1c1f5a` `#23378f` `#2d56b9` `#3d7bd3` `#7fb4ec`; skóra `#b9805e` `#e8b892`; kostur `#4a3020` `#5a3a22` `#5b3e27`; kryształ i kule `#1d7f9c` `#39c0d8` `#8ae6ef` `#e4fbfb`.
- Wyjątek od marginesu jak u barbarzyńcy (§11): ciało mieści się w promieniu 21,5 px, iskry w 22,5 px. Pilnuje tego walidator generatora.
- Wpisy `sorceress` (walk, idle, cast) i `sorceressOrb` (fly) w `SPRITE_SHEETS`. **Bez logiki bohaterki i bez wyboru postaci.**

**Testy:** `tests/assets/sorceress.test.ts` (tylko kolory palety, piksele pełne, brak `#000`, `#fff`, `#9cff57`, `#d4a83a`; czytelność postaci w 8 kierunkach i kuli na płytach według §6a). Wymiary arkuszy sprawdza `tests/systems/sprites.test.ts`.

**Weryfikacja:** `npm run build` (875 testów), podgląd 4× z `--preview tools/out`. Bez sprawdzenia w grze, bo bohaterka nie ma jeszcze logiki.

**Do oceny właściciela:** podgląd arkusza (czytelność głowy i włosów przy 1×, siła fali włosów, wielkość kryształu).

**Poprawka po ocenie właściciela:** `#ocena` `#czarodziejka`
- Kostur zasłaniał głowę: przesunięty w prawo (oś 4,5 px od pivota, `STAFF_X`), razem z dłońmi, kryształem i iskrami.
- Głowa powiększona (promień 6 px zamiast 5,1, `HEAD_R`), grzywa u nasady szersza; nadal mieści się w promieniu 21,5 px.

---

## Krok 37 — Czarodziejka: mechanika (kule i promień) `#czarodziejka`

**Decyzja właściciela:** `#decyzja` `#czarodziejka`
- **LPM — kule energii:** 3 kule krążą wokół Czarodziejki; atak wypuszcza jedną w stronę celownika (przytrzymanie = seria), pusta orbita odnawia się po ok. 1,5 s.
- **PPM — ciągły promień:** świeci, póki przycisk jest wciśnięty, i spowalnia Czarodziejkę; puszczenie blokuje go na ok. 1,5 s.
- **Profil:** mniej HP i wolniejszy chód niż barbarzyńca.

**Zrobione (warstwa czysta):**
- `core/heroTypes.ts`: `HeroId` (barbarzyńca, Czarodziejka), konfiguracja kul i promienia, definicja bohatera.
- `config/heroConfig.ts`: `HERO_DEFINITIONS` (Czarodziejka: 75 HP, chód 175; kule: 14 obrażeń, 3 kule, odnowienie 1500 ms, rzut 320 ms z wylotem po 240 ms; promień: 150 px, 5 obrażeń co 200 ms, ruch ×0,5, najdłużej 2,5 s, blokada 1500 ms) i `heroFromParam`.
- `systems/Sorcery.ts`: przedmioty u Czarodziejki, orbita kul, `BeamChannel` (świecenie, ticki obrażeń, limit, blokada, przerwanie), zasięg promienia do ściany, trafienia na odcinku, punkt kryształu.
- Bohater jest w `RunSnapshot`: przechodzi między piętrami, a „R” po śmierci zaczyna nowy run tym samym bohaterem.
- `computeHeroLoadout`; modyfikator piętra wydłuża też odnawianie kul i blokadę promienia.

**Zrobione (Phaser):**
- `Player`: wygląd bohatera z `HERO_VISUALS`. U Czarodziejki LPM rzuca kulę (animacja rzutu, kula wylatuje z kryształu w klatce 7), PPM świeci promieniem (animacja `channel`, klatki 5–6). Dash i paraliż przerywają promień, w trakcie promienia nie rzuca kul. Gotowe kule krążą wokół postaci.
- `GameScene`: kule lecą przez `PlayerShotManager` (sprite `sorceress_orb`), promień rysuje grafika w kolorach kryształu i rani przez `resolvePlayerBeam` we wszystkich menedżerach celów (wrogowie, boss, kokony, purchawki); promień kończy się na ścianie i kracie.
- HUD: segmenty pod paskiem dasha to kule; pod nimi pasek promienia (świeci: pozostały czas, blokada: odnowienie). Podpowiedź sterowania zależy od bohatera.
- **Przedmioty u Czarodziejki** (bez nowych przedmiotów): kule są jej bronią główną, więc biorą Ostrze (+obrażenia), Rękawice (szybszy rzut), Kołczan (+1 kula, ten sam limit 6), Szuriken (przebicie), Elektryczną strzałę, Lodowy odłamek, Ognistą pięść (statusy) i Wampirzy kieł (leczenie za trafienie kulą). Promień to umiejętność bazowa, bez efektów przedmiotów.
- **Wybór bohatera na razie z adresu:** `?hero=sorceress` (działa też na GitHub Pages). Ekran wyboru to kolejny krok.

**Testy:** `tests/systems/sorcery.test.ts` (profil bohaterów, bohater w `RunSnapshot`, przedmioty, limit kul, modyfikator piętra, orbita, promień: ticki, puszczenie, limit, przerwanie, ściana, trafienia, punkt kryształu, parametr adresu). `npm run build`: 896 testów.

**Weryfikacja w przeglądarce** (Playwright na `npm run dev`, `?hero=sorceress&seed=7`): 75/75 HP, chód 175, 3 kule na orbicie; seria LPM zużywa kule, które wracają po jednej; kula zabiera wrogowi 14 HP; promień w 0,45 s zadaje 3 × 5 obrażeń, zatrzymuje się na ścianie, a po puszczeniu ponowne wciśnięcie w trakcie blokady nic nie robi. Barbarzyńca bez zmian (cios, 3 strzały). Bez błędów w konsoli.

**Do oceny właściciela:** tempo i siła kul i promienia (wszystkie liczby w `config/heroConfig.ts`), limit promienia 2,5 s (mój dodatek — bez niego promień świeciłby bez końca), czy promień ma brać jakieś efekty przedmiotów.

---

## Krok 38 — Ekran wyboru bohatera `#czarodziejka`

**Prośba właściciela:** `#decyzja` `#czarodziejka` — ekran wyboru postaci, obie postacie grywalne i wdrożone do gry dla testerów.

**Scalenie z `main`:** równolegle powstały kroki 34 (ekran startowy) i 35 (ekran śmierci). Gałąź Czarodziejki scalona z `main`; jej kroki przenumerowane na 36–37. Konflikty: `BootScene` (start przez ekran startowy + bohater), `HudScene` (nowy ekran śmierci + pasek promienia i podpowiedź sterowania), DEVLOG.

**Zrobione:**
- `scenes/HeroSelectScene.ts`: dwie karty (postać w skali 3× idzie przodem do gracza, imię, hasło, życie i chód, opis LPM i PPM). Wybór: strzałki, A/D, najechanie myszą; start: Enter, Spacja, kliknięcie albo klawisz 1/2. Paleta ekranu startowego (`config/heroSelectConfig.ts`).
- Kolejność: ekran startowy → wybór bohatera → piętro 1. Parametr `?hero=sorceress` (albo `barbarian`) pomija wybór.
- Ostatni wybór zapamiętany w przeglądarce (`persistence/LastHero.ts`) i zaznaczony przy kolejnym wejściu.
- Ekran śmierci: „R — nowa wspinaczka” (ten sam bohater) i nowe „C — zmiana bohatera” (wybór z zaznaczonym bohaterem zakończonego runu; HUD znika i wraca z grą).
- Opisy kart w `HERO_DEFINITIONS` (`tagline`, `attacks`), kolejność kart w `HERO_ORDER`.

**Testy:** `tests/systems/heroSelect.test.ts` (wszyscy bohaterowie na kartach, opisy, zawijanie strzałek, zaznaczenie na starcie, linia statystyk, rozpoznawanie identyfikatora), `tests/persistence/lastHero.test.ts`. `npm run build`: 941 testów.

**Weryfikacja w przeglądarce** (Playwright, `?nosplash&seed=7`): start na ekranie wyboru; → i Enter zaczynają run Czarodziejką; śmierć, Esc w polu imienia, C — ekran wyboru; 1 zaczyna run barbarzyńcą. Bez błędów w konsoli.

---

## Krok 39 — Grzybowy Pożeracz: wygląd bossa Cmentarzyska z paczki właściciela

**Decyzja właściciela:** `#decyzja` `#grzybowy-pozeracz` `#cmentarzysko` właściciel przysłał paczkę `grzybowy-pozeracz.zip` (generator, arkusze, podglądy): „tak ma wyglądać, dopasuj go do naszego uniwersum”. Zastępuje wygląd Wampirzego Lorda (krok 33: „sprite do przeróbki”).

**Z paczki (bez zmian w kształtach):**
- ciało dawnego władcy wieży przerośnięte grzybnią: zgarbiony grzbiet pokryty kapeluszami, wyciągnięte ręce we krwi;
- głowa pęka na dwie połowy w paszczę z zębami;
- kokony z ludźmi pod ścianami, tron z grzybni, naklejki krwi i grzybni, efekty krwi i soku.

**Dopasowanie do uniwersum (moje):**
- **kapelusze** z rampy kapelusza siewcy (krok 32b) — ten sam grzyb, który siewcy wyrósł zamiast głowy;
- **sok** (co świeci, tym boss się leczy) w turkusie bioluminescencji Grzybni — tym samym, którym świeci grzybnia zarażonych. Paczka miała magentę (blisko zarezerwowanego fioletu Sludge Kinga, sama to zgłaszała);
- **kość** i mrok z palety Cmentarzyska, rdza kraty z rampy kałuży Sludge Kinga; krew i gnijące ciało jak w paczce;
- **w kokonach śpią zarażeni** z kroku 32b (blada, zimna skóra), bo z rozdartego kokonu wychodzi zarażony;
- nowe klatki pod mechanikę z kroku 33, której paczka nie miała:
  - **zamach łapami** zamiast tasaka (cios `Cleave`): łapy za barki, w górze i szeroko, opadanie, pięści złączone przed sobą w chwili uderzenia;
  - **kokon:** drżenie (zew) i rozdarcie od środka — zarażony wstaje z oplotu, pusty oplot zostaje;
- nazwa z paczki: **„Grzybowy Pożeracz — Ucztujący w Kryptach”**, wściekłość „Głód!”. Mechanika i liczby z kroku 33 bez zmian.

**Generator `tools/devourer_sprites.py`** (port generatora z paczki; Pillow + numpy, `numpy` dopisane do `tools/requirements.txt`):
- `fungal-devourer.png` (96×96, 8 kierunków): 0–3 szuranie, 4–7 pożarcie, 8–11 karmienie kokonem, 12–15 zamach łapami;
- `devourer-cocoon.png` (48×48, wiersze = 3 warianty: twarz, dłoń, skulone ciało): 0–3 oddech, 4–7 zjedzenie, 8–9 drżenie, 10–13 rozdarcie;
- `fungal-throne.png`, `fungal-fx.png` (krew, sok), `throne-decals.png` (kałuża krwi, rozbryzg, ślad wleczenia, grzybnia, kałuża soku, krata);
- walidator z paczki: paleta, brak półprzezroczystości, margines komórki;
- czytelność na podłodze Cmentarzyska: obrys 2,28 : 1, ciało 1,59 : 1, kapelusze czytelne barwą (fiolet vs oliwka);
- usunięte: `tools/lord_sprites.py`, arkusz Lorda i stary kokon spiżarni (`grave_enemies.py` generuje już tylko zarażonego i siewcę — arkusze identyczne co do bajtu).

**Gra:**
- `BossId.FungalDevourer`, `FUNGAL_DEVOURER` (dawniej `VampireLord`); testy `tests/ai/FungalDevourer.test.ts`;
- `spriteConfig`: arkusze Pożeracza; animacje: kąsanie `bite` (kłapnięcie w chwili trafienia), uczta `feed` (przełknięcie w chwili leczenia), zew `roar` (rozdarta głowa), tasak → `smash`. Arkusze mogą mieć 2–3 wiersze wariantów (`directions: 1 | 2 | 3 | 8`);
- **sala tronowa** (`dungeon/ThronePlanner.ts`, czysty, dopisany do `PURE_FILES`, własna sól RNG):
  - tron 3×3 kafle oparciem do północnej ściany areny, najbliżej osi, z dala od wejść z północy (inaczej przesuwa się w bok; brak miejsca = sala bez tronu); dekoracja bez kolizji;
  - 7–10 naklejek podłogi z wag (`THRONE_ROOM` w `dressingConfig`), z odstępem, poza środkiem (schody) i tronem;
  - kokony spiżarni nie stoją w promieniu 2 kafli od tronu;
- kokony: wariant z kolejności (twarz, dłoń, skulone ciało); po uczcie zostaje ogryziona łupina z żebrami i krwią, po zewie i trafieniu — pusty oplot;
- efekty: krew na bohaterze po trafieniu Pożeracza, turkusowy sok nad bossem przy leczeniu (uczta i kąsanie).

**Testy:**
- `ThronePlanner.test.ts` (7): tron na podłodze przy północnej ścianie, z dala od wejść, przesunięcie przez wejście na osi, brak miejsca; kokony z dala od tronu; naklejki (podłoga, odstęp, środek, tron, wagi, determinizm, zgodność z arkuszem);
- `sprites.test.ts`: wymiary nowych arkuszy i animacje bossa.

**Weryfikacja:**
- `npm run build`: 869 testów zielonych;
- w grze (`?seed=7&floor=4`, bohater w arenie, 15 s):
  - plansza „Grzybowy Pożeracz — Ucztujący w Kryptach”, 5 kokonów, tron, kraty i kałuże;
  - kąsanie z krwią na bohaterze i leczeniem (+12), zamach łapami, uczta (zostaje ogryziona łupina);
- brak nowych błędów w konsoli.

**Do oceny w testach właściciela:** `#grzybowy-pozeracz`
- czy dopasowanie kolorów (fiolet siewcy, turkusowy sok zamiast magenty) zostaje, czy wracamy do barw z paczki;
- zamach łapami zamiast tasaka;
- nazwa: „Grzybowy Pożeracz” (z paczki) zamiast „Wampirzy Lord”;
- gęstość naklejek i tron (przy wejściu z północy przesuwa się w bok);
- uwagi z kroku 33 (zew szybko opróżnia spiżarnię, leczenie z kąsania) nadal aktualne.

**Scalenie z `main`** (po kroku 38): krok powstał na osobnej gałęzi jako „Krok 34” i kolidował numerem z ekranem startowym; przenumerowany na 39. Jedyny konflikt: legenda znaczników w DEVLOG.

---

## Krok 40 — Animacje śmierci Króla Pająków i Strażnika `#krol-pajakow` `#grzybnia`

**Prośba właściciela:** `#decyzja` animacje śmierci Króla Pająków i Strażnika (backlog p. 3) — do tej pory ginęli od razu (błysk i plama).

**Animacje (moje decyzje, jak u Matki Pająków w kroku 24):** osobne arkusze, 8 kierunków (zostaje kierunek z chwili śmierci), 8 klatek w 8 kl./s = 1 s, bez pętli; nagroda (łupy, karty, schody, kraty) po końcu animacji — mechanizm z kroku 24 bez zmian.
- **Król Pająków** (`spider-king_death.png`, 128×128): 0 wzdrygnięcie (kosy i sztylety w górę, bulwy rozbłyskują); 1–3 grube łapy i sztylety się podkulają, kosy opadają na ciało, bulwy gasną do tonów mchu, oczy gasną, wycieka sok; 4 pęknięte bulwy — chmura zarodników (pełne piksele bez obrysu, §6c); 5–7 rozpad blokami 3×3 w kałużę soku. Sok grzybni ma własną rampę `SAP` (ciemna, mszysta zieleń). Potem plama `splat`.
- **Strażnik** (`sludge-king_death.png`, 96×96): 0 ryk agonii (otwarta paszcza i uniesione ręce z klatki plucia); 1–3 ciało osiada i rozlewa się, oczy gasną; 4–6 resztka tonie w kałuży szlamu z bąblami; 7 sama kałuża. Kałuża ma nieregularny brzeg, a fiolet przechodzi w brąz ditheringiem Bayera 4×4 (szlam to materiał amorficzny, §5). Potem plama `slime`.

**Generatory:**
- `tools/king_sprites.py`: rysowanie Króla wydzielone do `king_pose(...)` (podkulenie, opadanie kos, zgasłe bulwy i oczy, kałuża soku); arkusz chodu i ataku wychodzi piksel w piksel taki sam jak z poprzedniej wersji generatora. Zapisany w repo arkusz chodu różni się od wyniku generatora o 15 pikseli (stara różnica między systemami) — nie nadpisywałem go.
- `tools/sludge_death.py` (nowy): Strażnik nie ma generatora (sprite z paczki), więc klatki powstają z wiersza N arkusza z paczki — ciało i kałuża błota rozdzielone po rampie kałuży (§4.5), ciało skalowane w dół i osiadające, kałuża szlamu rośnie; 8 kierunków z obrotu, obrys po obrocie.

**Gra:** `BOSS_VISUALS` — Król i Strażnik dostali `death` (arkusze `spiderKingDeath`, `sludgeKingDeath`).

**Testy:** `sprites.test.ts` — animację śmierci mają Matka Pająków, Król Pająków i Strażnik; każda kierunkowa, jednorazowa, 0,6–1,5 s; wymiary nowych arkuszy. `npm run build`: 959 testów.

**Weryfikacja w przeglądarce** (`?seed=7&floor=1` i `floor=3`, `debugDefeat`): animacja gra w kierunku z chwili śmierci, w trakcie bez kart; po niej plama, karty nagrody (`RewardScene`). Bez błędów w konsoli.

**Do oceny w testach właściciela:** czy zarodniki Króla są wystarczająco widoczne na podłodze Grzybni i czy kałuża Strażnika nie jest za duża.

---

## Krok 41a — Piekło (piętro 5): paleta, kafle i żar `#pieklo`

**Decyzje właściciela:** `#decyzja` `#pieklo`
- kolejny biom: krwisty, demoniczny, „z czerwonym przejściem” i pomarańczowymi wstawkami; paleniska na środku, które ranią z bliska (krok 41b);
- z trzech kandydatek palety wybrana **A „krwawy bazalt”** (moja rekomendacja). Odrzucone: B „zaschnięta krew”, C „rozżarzony popiół”;
- paleniska buchają w niezbyt szybkim tempie, a na kolejnym, „gorętszym” poziomie częściej;
- boss ma być zupełnie inny od dotychczasowych i utrudniać grę postaci dystansowej (Czarodziejce) — propozycja „Kat Otchłani” czeka na akceptację.

**Generator (`tools/tower_ruins_tiles.py --biome infernal`):**
- palety `pieklo_bazalt`, `pieklo_krew`, `pieklo_popiol`; biom bierze `pieklo_bazalt`. Posadzka jasności Cmentarzyska (pierwsza wersja była za ciemna — obrys 1,88 : 1 < 2,0), mury i głębia ciemniejsze;
- nowe pole palety `ember` (żar: czerwień, pomarańcz, rozgrzany środek), puste w innych biomach; „popiół” palety to iskry (pomarańcz i czerwień), więc pyłki w powietrzu i drobiny na posadzce żarzą się; czerwieńszy ogień pochodni;
- dodatki `infernal`: szczeliny z żarem (bez ciemnego obrysu — świecą, §6b), plamy krwi, pieczęć 2×2 (krąg i pentagram z krwi, żar w wierzchołkach), kości z Cmentarzyska; na licach okowy na łańcuchach, czaszka na kolcu i szczelina z żarem; żar w fugach (2,5%) i sadza na licach;
- makieta z obojgiem bohaterów (`MOCKUP_ACTORS_INFERNAL`), czytelność na palecie A: obrys 2,19, wszyscy OK;
- wynik `public/assets/tilesets/infernal_tileset.{png,json}` (130 kafli); arkusz Cmentarzyska identyczny co do piksela.

**Gra:**
- `BiomeId.Infernal`, `BIOME_BY_FLOOR[5]`; `INFERNAL_TILESET_ASSET`, `INFERNAL_DRESSING` (nakładki 15%: żar, krew, kości; pieczęć 0,6% na kafel; lica 30%; bez pajęczyn — za gorąco);
- `INFERNAL_HAZE`: czerwonawa, prawie czarna duchota (`#1c0a0a`), mrok do 93% (Cmentarzysko 92%), widok przy bohaterze jak na Cmentarzysku; iskry szybciej i w górę;
- wrogowie zastępczy do czasu własnych: zarażony (Rusher) i mag demonów (Kiter); boss zastępczy: Strażnik.

**Testy:** `biomes.test.ts` — piętro 5 to Piekło; dekoracje biomu, pieczęć 2×2; bez pajęczyn; mrok ciemniejszy niż Cmentarzysko i słabszy niż „Mrok”, iskry w górę; czytelność barbarzyńcy, Czarodziejki, zarażonego i maga na podłodze i bruku. `npm run build`: 968 testów.

**Weryfikacja w przeglądarce** (`?hero=sorceress&seed=7&floor=5`): biom `infernal`, 13 wrogów, czerwonawy mrok, żar i krew na posadzce; bez błędów w konsoli.

**Do oceny w testach właściciela:** gęstość żaru i krwi, kolor mroku, widoczność iskier.

---

## Krok 41b — Paleniska Piekła `#pieklo`

**Decyzje właściciela:** `#decyzja` `#pieklo` paleniska na środku pokojów ranią z bliska i buchają „w niezbyt szybkim tempie”; na kolejnym, gorętszym poziomie buchają częściej.

**Zasady (czysto: `systems/Braziers.ts`, planer `dungeon/BrazierPlanner.ts`, liczby w `biomeConfig` → `braziers`):**
- **rozmieszczenie:** na środku zwykłych pokojów (nie startowego, nie areny) z szansą 80%; w pokoju o dłuższym boku ≥ 9 kafli dwa — na 1/3 i 2/3 długości; pomija pokój kapliczki (jej miejsce liczone tym samym ziarnem co `ShrineSite`) i pokoje węższe niż 5 kafli (trzeba móc obejść strefę);
- **cykl:** tlenie 4,2 s → ostrzeżenie 1 s (czerwona strefa wypełnia się jak telegrafy ataków) → buchnięcie 0,7 s; każde palenisko ma własne przesunięcie cyklu (RNG piętra), więc nie buchają razem;
- **obrażenia:** buchnięcie 12 w promieniu 46 px (najwyżej raz na buchnięcie — trwa dłużej niż nietykalność po trafieniu); sama rozżarzona misa parzy stale (4 w promieniu 14 px). Przez `takeHit`, więc dash i nietykalność chronią jak przed atakiem. Wrogów nie parzy — to ich biom;
- **„gorętsze” piętra:** przerwa ×0,7 na każde piętro powyżej 5 (najmniej 1,8 s); ostrzeżenie zostaje 1 s, żeby dało się uciec. Dziś Piekło to tylko piętro 5 — liczby czekają na decyzję, czy biom ma dwa piętra.

**Wygląd:**
- generator `tools/brazier_sprites.py` → `brazier.png` (48×48, 12 klatek): żelazna misa z obrysem i węglami; tlenie, rosnący płomień w ostrzeżeniu, słup ognia w buchnięciu; płomień bez obrysu (§6b), rampa ognia palety „krwawy bazalt”;
- w buchnięciu silnik rysuje strefę: dwa koła ognia (mieszanie ADD, stała alfa 0,3, migotanie skokowe);
- paleniska świecą jak pochodnie (rozjaśniają mrok i odsłaniają wrogów): 40 px przy tleniu, 64 w ostrzeżeniu, 96 przy buchnięciu. Stałe promienie — płynny rozrost tworzyłby nową teksturę światła co klatkę.

**Testy:** `tests/systems/braziers.test.ts` — tylko w Piekle; rozmieszczenie (podłoga zwykłych pokojów, 1–2 na pokój, środek), pokój kapliczki i wąskie pokoje bez palenisk, determinizm; kolejność faz, przesunięcie, jedno trafienie na buchnięcie, tempo na piętrze 5 i szybsze wyżej przy stałym ostrzeżeniu; strefy obrażeń. `BrazierPlanner` w `PURE_FILES`. `npm run build`: 980 testów.

**Weryfikacja w przeglądarce** (`?seed=7&floor=5`): 7 palenisk; Czarodziejka 30 px od paleniska traci 12 HP raz na buchnięcie, 62 px dalej — nic; zrzuty ostrzeżenia (czerwona strefa) i buchnięcia (koła ognia, światło); bez błędów w konsoli.

**Do oceny w testach właściciela:** tempo (4,2 s przerwy), promień i siła buchnięcia, wygląd ognia w strefie.

---

## Krok 41c — Piekło na dwóch piętrach `#pieklo`

**Decyzje właściciela (po kroku 41b):** `#decyzja` `#pieklo` `#kat-otchlani`
- propozycja bossa **Kat Otchłani** zaakceptowana (tarcza odbijająca pociski od frontu, hak przyciągający z dystansu, wirowanie łańcuchem, zawężający się pierścień ognia, oddech palenisk);
- Piekło ma **dwa piętra** (5 i 6); na 6, „gorętszym”, paleniska buchają częściej (przerwa 4,2 s → 2,9 s, ostrzeżenie zostaje 1 s — liczby z kroku 41b);
- wrogowie biomu: do mojej propozycji.

**Zrobione:** `BIOME_BY_FLOOR[6] = Infernal`; od piętra 7 dalej ruiny. Bossowie bez zmian do czasu Kata (na obu piętrach Strażnik). Test `biomes.test.ts` zaktualizowany.

---

## Krok 41d — Wrogowie Piekła: piekielny ogar i kultysta popiołu `#pieklo`

**Decyzje właściciela:** `#decyzja` `#pieklo` `#kat-otchlani`
- moja propozycja wrogów przyjęta: **piekielny ogar** (Rusher) i **kultysta popiołu** (Kiter);
- piętro 5 kończy mniejszy boss — **Strażnik Bram** (opcja A: wariant Kata z samą tarczą i wirującym łańcuchem, uczy obchodzenia tarczy); Kat Otchłani na końcu piętra 6.

**Zasady (`systems/HellAttacks.ts`, liczby w `combatConfig` → `ENEMY_VARIANTS`):**
- nowe rodzaje ataku wrogów: `Pounce` (skok) i `Lob` (rzut łukiem); wariant może mieć własną prędkość (`moveSpeed`);
- **ogar:** chód 150 (zwykły Rusher 115). Z odległości ≤ 110 px zamach 450 ms — przysiad, czerwona linia do miejsca gracza z początku zamachu; potem skok po prostej (460 px/s, najdalej 140 px). Trafia raz (12 obrażeń); dash i nietykalność = chybienie, a chybiony ogar stoi 0,7 s (okno na kontrę). Skoku nie przerywa trafienie. Za skokiem co 14 px zostaje **smuga żaru** (1,5 s, parzy po 4);
- **kultysta:** z odległości ≤ 230 px zamach 550 ms, potem bomba smolna leci łukiem 750 ms w miejsce gracza z chwili rzutu; **strefa upadku** wypełnia się przez cały lot; wybuch 10 obrażeń w promieniu 30 px, potem **płonąca kałuża** (2,5 s, parzy po 4) — odcina drogę i zagania na paleniska;
- płonące ślady to teren: parzą gracza, którego środek jest w środku (przez trafienie z nietykalnością — najwyżej raz na jej czas); wrogów nie.

**Wygląd (`tools/infernal_enemies.py`):**
- `hellhound_run-pounce.png` — popielata sierść (jaśniejsza od podłogi), żarząca się szczelina wzdłuż grzbietu, czerwone oczy; 0–3 bieg, 4 przysiad (oczy rozbłyskują), 5–6 lot, 7 lądowanie;
- `cultist_walk-throw.png` — szaty z wypłowiałego popiołu, czerwona szarfa, ciemny kaptur z żarzącymi się oczami, żelazne naczynie ze smołą; 4–7 rzut;
- `tar-bomb.png` — garnek ze smołą, iskra lontu; w locie unosi się łukiem nad swoim cieniem;
- ogień na podłodze rysuje silnik (koła żaru, ADD, stała alfa — jak paleniska);
- czytelność na palecie A: ogar obrys 2,19 / ciało 1,68, kultysta 2,19 / 1,85 (testy i makieta).

**Testy:** `tests/systems/hellAttacks.test.ts` (warianty w Piekle, szybszy ogar, rodzaje ataku, czas na reakcję; lądowanie i czas skoku, punkty smugi; łuk rzutu; płonące ślady), `biomes.test.ts` — czytelność ogara i kultysty. `npm run build`: 995 testów.

**Weryfikacja w przeglądarce** (`?seed=7&floor=5`): ogar celuje (linia, zamach), skacze i zostawia żar; bomby kultysty lecą łukiem, strefa upadku się wypełnia, po wybuchu płonie kałuża; bez błędów w konsoli.

**Ograniczenie:** obrażenia smugi i kałuży nie rosną z piętrem (rośnie tylko cios/wybuch, jak u innych wrogów).

**Do oceny w testach właściciela:** zasięg i tempo skoku, czas postoju po chybieniu, częstotliwość bomb, czas palenia się kałuż.

---

## Krok 41e — Strażnik Bram (boss piętra 5) i tarcza `#pieklo` `#kat-otchlani`

**Decyzja właściciela:** `#decyzja` piętro 5 kończy mniejszy boss (opcja A) — **Strażnik Bram**, wariant Kata Otchłani z samą tarczą i wirującym łańcuchem; uczy obchodzenia tarczy przed walką z Katem.

**Tarcza (czysto: `systems/Shield.ts`, definicja `BossDefinition.shield`; wspólna z Katem):**
- chroni stożek 120° przed bossem;
- **pociski z przodu odbija** — wracają w stronę strzelca jako pociski wroga (prędkość ×0,8, te same obrażenia): kule Czarodziejki i strzały barbarzyńcy;
- **promień z przodu nie rani** bossa (zatrzymuje się na żelazie);
- **cios wręcz (i Burzowy pęd) w tarczę** zadaje połowę obrażeń;
- tarcza obraca się do gracza 110°/s — wolniej, niż gracz okrąża bossa z bliska (~360°/s przy 80 px); na początku ataku boss zwraca się do gracza, a w trakcie ataku i przerwy po nim stoi — wtedy można go zajść;
- przed bossem rysowany jest cienki pomarańczowy łuk chronionego stożka.

**Strażnik Bram (`GATE_WARDEN`, liczby moje):** 420 HP bazowo (skalowane z piętrem: 672 na 5.), chód 62, wzór w „worku”: **wirujący łańcuch** (strefa 92 px dookoła — karze stanie za plecami, telegraf 0,9 s) i **uderzenie tarczą** przed sobą (telegraf 0,65 s, potem 0,8 s postoju). Plansza: „Strażnik Bram — Odźwierny Otchłani”, wściekłość „Żar w żyłach!”. Piętro 6 do czasu Kata ma Strażnika Piętra.

**Wygląd (`tools/gatekeeper_sprites.py` → `gate-warden_walk-spin-bash.png`, 96×96):** demon w okopconym pancerzu, rogaty hełm ze szparą żaru, tarcza-wrota z żarzącą się runą zawsze z przodu (dominująca cecha), łańcuch z hakiem w prawej ręce; 0–3 chód, 4–7 wirowanie (hak okrąża bossa), 8–11 uderzenie tarczą (pchnięcie, rozbłysk runy, iskry). Bez animacji śmierci (błysk i plama).

**Testy:** `tests/systems/shield.test.ts` (stożek, różnica kątów, obrót krótszą drogą, odbicie), `tests/ai/GateWarden.test.ts` (piętro 5, tarcza do obejścia, wzór, animacje); testy wyboru bossa pięter zaktualizowane. `npm run build`: 1006 testów.

**Weryfikacja w przeglądarce** (`?hero=sorceress&seed=7&floor=5`): plansza bossa, łuk tarczy w stronę gracza; kula od frontu — boss bez obrażeń, odbita kula trafia Czarodziejkę (−14); kula od tyłu — −14 bossowi; promień od frontu — bez obrażeń; telegraf wirowania; bez błędów w konsoli.

**Do oceny w testach właściciela:** szerokość stożka, prędkość obrotu tarczy, czy odbite pociski nie są za mocne, tempo ataków.

---

## Krok 41f — Kat Otchłani (boss piętra 6) `#pieklo` `#kat-otchlani`

**Decyzja właściciela:** `#decyzja` `#kat-otchlani` propozycja przyjęta — boss zupełnie inny od dotychczasowych, utrudniający grę postaci dystansowej; koniec dwupiętrowego Piekła.

**Mechanika (czysto: `ai/bossAttacks.ts`, `ai/BossBrain.ts`, `systems/Shield.ts`, `dungeon/BrazierPlanner.ts`; liczby w `ABYSS_EXECUTIONER`):**
- **tarcza** jak u Strażnika Bram (stożek 120°, odbija pociski, połowa ciosu), obrót 120°/s; **promień w tarczę ją rozgrzewa** — po 6 tickach (ok. 1,2 s) Kat odpowiada wybuchem żaru wokół siebie (telegraf 0,6 s, promień 96 px);
- **hak** (poza wzorem): gdy gracz stoi 130–260 px od Kata i minęło 4,5 s — linia stref od Kata w stronę gracza (telegraf 0,65 s); trafienie przyciąga gracza tuż przed tarczę („Hak!”), a 0,45 s później uderzenie tarczą przed sobą. Dash w bok = unik. Pierwszy hak najwcześniej w połowie otwarcia walki;
- wzór w „worku”: **uderzenie tarczą**, **wirujący łańcuch** (dookoła) i **oddech palenisk** — cztery paleniska w ćwiartkach areny rosną przez 1 s i buchają naraz (promień 56 px);
- **wściekłość („Otchłań płonie!”):** brzeg areny płonie, wolne koło w środku kurczy się od połowy krótszego boku areny do 110 px przez 25 s; poza kołem ogień parzy (8, przez trafienie z nietykalnością) i odpycha do środka;
- 520 HP bazowo (910 na piętrze 6); skalowanie obejmuje też hak, uderzenie po haku, oddech, pierścień i wybuch żaru.

**Wygląd:** wariant generatora Strażnika (`tools/gatekeeper_sprites.py` → `abyss-executioner_walk-spin-bash-hook-kindle.png`, 96×96, 20 kolumn): czerniejsze żelazo, korona z sześciu rogów, żarzące się serce w napierśniku; 12–15 rzut hakiem, 16–19 oddech (serce i wizjer rozbłyskują). Arkusz Strażnika Bram bez zmian. Pierścień ognia: pas czworokątów (ADD, stała alfa) i jasna krawędź koła — gruba linia okręgu rysowała się w klinowe paski. Bez animacji śmierci.

**Testy:** `tests/ai/GateWarden.test.ts` — Kat na piętrze 6, tarcza z rozgrzaniem; hak (linia do gracza, przyciągnięcie pod tarczę, uderzenie po haku), hak tylko z dystansu i po otwarciu walki; oddech na wszystkich paleniskach naraz; paleniska areny w ćwiartkach; kurczenie pierścienia. `npm run build`: 1014 testów.

**Weryfikacja w przeglądarce** (`?hero=sorceress&seed=7&floor=6`): plansza „Kat Otchłani — Pan Łańcuchów”; Czarodziejka 171 px od Kata — hak przyciąga ją na 45 px, potem uderzenie tarczą; oddech palenisk; po zbiciu HP poniżej połowy pierścień ognia; bez błędów w konsoli.

**Do oceny w testach właściciela:** zasięg i odstęp haka, siła odbić i wybuchu żaru, tempo kurczenia pierścienia, trudność całego Piekła.

---

## Krok 41g — Run testowy z adresu na Pages `#pieklo`

Właściciel chce testować od razu ostatnie piętro na Pages. `?floor=N` i `?seed=N` działają teraz także w buildzie produkcyjnym, ale taki run jest **testowy**: wynik nie trafia ani na lokalną, ani na wspólną tablicę.

- `systems/startOverrides.ts` (czysty): `parseStartOverrides(search)` → `{ runSeed?, floor?, practice }`; `practice` = podany seed albo piętro > 1 (`?floor=1` to zwykły run). Zastępuje `BootScene.devStartOverrides`.
- `RunSnapshot.practice` (opcjonalne) przechodzi przez `newRun(hero, practice)`, ekran wyboru bohatera (`HeroSelectData.practice`) i kolejne piętra (`RunState.snapshot`).
- `GameScene.handlePlayerDeath`: run testowy pomija zapis i pytanie o imię; ekran śmierci ma źródło `practice` — nagłówek „RUN TESTOWY — WYNIK NIE TRAFIA NA TABLICĘ”, bez miejsca. R/C po śmierci zaczynają zwykły run.
- HUD: „Złoto: N (run testowy — bez wyniku)”; komunikat na start piętra, gdy nie ma modyfikatora.

**Testy:** `tests/systems/startOverrides.test.ts` (parsowanie, błędne wartości, znacznik przez piętra). Build: 1019 testów.

**Weryfikacja:** build produkcyjny `?floor=6&hero=sorceress` — od razu piętro 6; dev `?floor=5` → wybór bohatera → piętro 5, po śmierci panel „RUN TESTOWY”, `death.source = 'practice'`, bez błędów w konsoli.

Adresy dla testerów: `https://wvytz.github.io/topdown/?floor=5` (Strażnik Bram), `?floor=6` (Kat Otchłani); `&hero=sorceress` pomija wybór bohatera.

## Krok 42 — Elity z cechami `#elity`

**Decyzja właściciela** `#decyzja` `#elity`: z propozycji wzbogacenia rozgrywki (elity, pokoje ryzyka, kupiec, synergie, koniec wieży) najpierw elity; koniec wieży — wariant B (pętla: po piętrze 6 kolejny krąg biomów 1–6, mocniejszy). Finałowego bossa jeszcze nie ma.

Co kilka pokojów jeden zwykły wróg jest **elitą**: 2,5× HP, 1,3× obrażenia, cecha zmieniająca walkę i lepszy łup. Bez nowych wrogów i sprite'ów — elitę wyróżnia pulsujący pierścień w kolorze cechy pod stopami i nazwa nad głową (gasną w mroku razem z wrogiem).

| Cecha | Od piętra | Działanie |
|---|---|---|
| Szybki | 1 | chód ×1,35, zamach ×0,8, przerwa ×0,7 |
| Tarczownik | 1 | tarcza od frontu (140°): z przodu 30% obrażeń, szary błysk; obraca się 100°/s — obejście albo dash za plecy |
| Wampiryczny | 2 | trafienie gracza (cios, pocisk, skok) leczy go o 2× zadane obrażenia (zielone „+N”) |
| Wybuchowy | 2 | po śmierci strefa (52 px) wypełnia się 0,9 s i wybucha |
| Ognisty | 3 | smuga żaru za nim (co 16 px, 2,2 s), po śmierci płonąca kałuża |

- Szansa na elitę w pokoju: piętro 1 — 20%, 2 — 30%, dalej 40%; najwyżej jedna na pokój. Liczba cech: 1 (w kolejnych kręgach wieży więcej — krok 43).
- Łup elity: złoto ×3 i pewne, mikstura +20 pkt proc., przedmiot 25%.
- Obrażenia żaru i wybuchu rosną z piętrem jak ciosy wrogów (`ENEMY_SCALING`).

**Pliki:** `systems/Elites.ts` (czyste: `rollElites`, `applyElite`, `eliteLoot`, `lifestealHeal`, `eliteTitle`), `config/eliteConfig.ts`, `core/combatTypes` (`EliteAffix`, `EnemyDefinition.affixes`), `EncounterPlanner` (spawn zna pokój), `Enemy` (tarcza), `EnemyManager` (smuga, wybuchy, wampiryzm), `ProjectileManager` (`onHit`), `effects/EliteMarker.ts`, `ELITE_VISUAL`. Elity mają własny strumień RNG (sól `0xe117`) — rozmieszczenie wrogów się nie zmienia.

**Testy:** `tests/systems/elites.test.ts` (najwyżej jedna elita na pokój, liczba cech bez powtórzeń, odblokowanie z piętrem, statystyki, łup, wampiryzm, napis). Build: 1029 testów.

**Weryfikacja w przeglądarce:** `?floor=3&seed=11` — Ognisty grzybiec z pierścieniem i napisem; na piętrze 5 elity postawione obok gracza: Tarczownik przyjmuje 6 z 20 obrażeń od frontu i 20 od tyłu; Wybuchowy po śmierci — strefa i wybuch, Ognisty zostawia kałużę; wampir leczy się z ciosu (65 → 93) i z pocisku Kitera (35 → 75); bez błędów w konsoli.

**Do oceny w testach właściciela** `#elity`: częstość elit, siła cech (zwłaszcza Tarczownik na Czarodziejkę i Wampiryczny), czytelność napisów.

## Krok 43 — Pętla wieży (koniec wieży, wariant B) `#wieza`

**Decyzja właściciela** `#decyzja` `#wieza`: po Kacie Otchłani wspinaczka trwa dalej (wariant B); finałowego bossa jeszcze nie ma.

- Krąg wieży = 6 pięter. Od piętra 7 biomy i bossowie wracają od początku (7 ruiny, 8 leże z Matką Pająków … 12 Piekło z Katem). Wcześniej po piętrze 6 były już tylko ruiny ze Strażnikiem.
- Trudność dalej rośnie z numerem piętra (HP i obrażenia wrogów i bossów — `ENEMY_SCALING`), paleniska w drugim kręgu buchają najczęściej (minimum przerwy).
- Elity: w każdym kolejnym kręgu o cechę więcej (1 → 2 → 3, limit 3).
- HUD: „Piętro 8 · Krąg II”.

**Pliki:** `config/towerConfig.ts`, `systems/TowerLoop.ts` (czyste: `towerLoop`, `floorInLoop`, `eliteAffixCount`, `floorLabel`, `toRoman`); `biomeForFloor` i `bossForFloor` liczą piętro w kręgu.

**Testy:** `tests/systems/towerLoop.test.ts`; test biomów zaktualizowany (piętro 9 to Grzybnia, 13 — ruiny). Build: 1035 testów.

**Weryfikacja w przeglądarce:** `?floor=8&seed=4&hero=sorceress` — Pajęcze leże, boss Matka Pająków, HUD „Piętro 8 · Krąg II”, elity „Wampiryczny · Szybki” i „Ognisty · Wybuchowy”; bez błędów w konsoli.

**Do decyzji później:** finałowy boss (koniec kręgu albo osobne piętro), ewentualne dodatkowe utrudnienia kręgu poza skalowaniem i cechami elit.

## Krok 44 — Galerie za kratami u Strażnika Bram; wyraźniejsze elity `#elity` `#pieklo`

**Ocena właściciela po krokach 42–43** `#ocena` `#elity` `#pieklo`: „nie zauważyłem żadnego potwora elity”; „Tarczownik jest mega wolny i może niech tak zostanie” — chodzi o Strażnika Bram (boss z tarczą, piętro 5; tylko arena bossa ma kraty). Pomysł właściciela `#decyzja`: z 3 stron jego pokoju magowie rzucający bombami zza krat, które otwierają się dopiero po jego pokonaniu. Prędkość Strażnika bez zmian.

**Galerie areny** (`dungeon/ArenaGalleries.ts`, czyste, bez RNG):
- `carveArenaGalleries(floor, 3, 2)` wykuwa w litej skale za ścianą areny wnęki głębokie na 2 kafle, w ścianach bez wejść (najpierw), jak najbliżej środka ściany. Ściana bez miejsca (np. przy krawędzi mapy) jest pomijana — w próbce średnio ponad 2,5 galerii na arenę.
- Kafel ściany przed wnęką staje się przejściem w pierścieniu wokół areny, więc dostaje zwykłą kratę (`findRoomEntrances`): opada z resztą, gdy zaczyna się walka, i podnosi się po śmierci bossa. Krata blokuje kule, strzały i promień; z wnęki (2 kafle) nie sięga cios wręcz.
- Gdy kraty opadną, w każdej wnęce staje Kiter piętra (w Piekle kultysta) i rzuca bomby łukiem ponad kratą. Po śmierci Strażnika wychodzi z galerii. Wrogowie galerii nie znikają w półmroku (za kratą byliby niewidzialnym działem).
- `BossDefinition.galleries` (`ArenaGalleryDefinition`): Strażnik Bram `{ sides: 3, depth: 2, enemy: Kiter }`.

**Elity — wyraźniej:**
- Co najmniej jedna elita na piętrze (`ELITE_CONFIG.minPerFloor = 1`) — wcześniej na piętrze 1 ok. 35% pięter nie miało żadnej.
- Gdy elita pierwszy raz widzi gracza z bliska (220 px), komunikat z podpowiedzią, np. „Elita! Tarczownik — z przodu tarcza, obejdź go”.

**Testy:** `tests/dungeon/ArenaGalleries.test.ts` (wnęki tylko w skale, nowe wejścia areny, różne ściany, determinizm), `elites.test.ts` (minimum elit, komunikat); `ArenaGalleries.ts` w `PURE_FILES`. Build: 1040 testów.

**Weryfikacja w przeglądarce:** `?floor=5&seed=7&hero=sorceress` — dwie galerie (północ przy krawędzi mapy), kraty galerii zamknięte w walce (kafle kolizji), kultyści widoczni za kratami i rzucają bomby; `?floor=1&seed=5` — komunikat o Tarczowniku; bez błędów w konsoli.

## Krok 45 — Arena bossa na końcu piętra `#wieza`

**Decyzja właściciela** `#decyzja` `#wieza`: nowa reguła dla wszystkich aren bossów — arena może prowadzić do najwyżej jednego dodatkowego pomieszczenia i ma to być końcowe pomieszczenie przed końcem poziomu. Wyjątek: piętro 1 (szybsze przejście do drugiego biomu).

Wcześniej korytarze łączyły pokoje drzewem rozpinającym z pętlami, a korytarz w kształcie „L” mógł przeciąć arenę — przez arenę dało się przechodzić między częściami piętra.

**Generator** (`DungeonGenerator`, `bossRoomAtEnd` w konfiguracji piętra; piętro 1 — wyłączone):
- Reszta piętra (bez areny i pokoju końcowego) łączy się drzewem i pętlami jak dotąd, ale korytarze omijają arenę i pokój końcowy z kaflem zapasu: najpierw jedno z dwóch „L”, a gdy oba zahaczają — najkrótsza droga BFS dookoła.
- Arena ma jedno wejście: korytarz z najbliższego pokoju reszty piętra.
- Pokój końcowy (szansa 50%, `endRoomChance`): najbliższy arenie, połączony tylko z nią korytarzem, który nie styka się z niczym innym. `DungeonFloor.endRoomId`. Zwykły pokój (wrogowie, może być kapliczka); schody zostają na środku areny.
- Start nie może być pokojem końcowym.
- Każde piętro sprawdza czysty walidator `dungeon/bossRoomRule.ts` (`checkBossRoomAtEnd`): składowe podłogi z wyciętą areną; arena ma dokładnie jedno wejście z reszty piętra i najwyżej jedno do ślepego pokoju, żadnych pętli ani kikutów. Nieudana próba → kolejna z RNG pochodnym od seeda (do 12); awaryjnie stary układ (w testach nie wystąpił).

**Galerie Strażnika (krok 44)** dalej działają — wnęki powstają po wygenerowaniu i nie łączą się z niczym.

**Testy:** `tests/dungeon/bossRoomRule.test.ts` — 280 pięter (2–7, 12): reguła spełniona, pokój końcowy w 25–75% pięter, piętro 1 wyłączone; walidator wykrywa pętlę przez arenę i rozpoznaje ślepy pokój. `bossRoomRule.ts` w `PURE_FILES`. Build: 1044 testy.

**Weryfikacja w przeglądarce:** `?floor=3&seed=7` — mapa z gry: arena z jednym korytarzem wejściowym i ślepym pokojem końcowym obok, reszta piętra omija arenę; bez błędów w konsoli.

**Pokój końcowy:** ukryta komnata z kokonami skarbu (krok 46).

## Krok 46 — Ukryta komnata za areną `#wieza`

**Pomysł właściciela** `#decyzja` `#wieza`: w pokoju końcowym za areną (krok 45) ukryta komnata — pokazuje się dopiero, gdy do niej podejdziesz (widać ją z 2 kratek w każdym kierunku). W środku kokony do rozbicia, które nie zachowują się jak inne kokony; tylko z jednego wypada losowy przedmiot.

- Pokój końcowy ma nowy rodzaj `RoomKind.Secret` — planery (wrogowie, kapliczka, kokony leża, purchawki, paleniska, pajęczyny) go pomijają.
- **Przebranie** (`dungeon/SecretRoom.ts`, czyste): `secretArea` — komnata i korytarz do areny; `disguiseFloor` — te kafle jako mur. Piętro rysujemy z przebrania (także pochodnie planowane na przebraniu), kolizja i reszta logiki używa prawdziwych kafli. Krata wejścia do komnaty działa jak każda krata areny, ale jej obraz jest ukryty do odsłonięcia (`DungeonView.hiddenGates`, stan pamiętany).
- **Odsłonięcie:** gdy gracz stanie na kaflu najwyżej 2 kafle (Czebyszew) od komnaty (`revealMask`), `DungeonView.revealSecret` podmienia obraz w prostokącie komnaty z zapasem 3 kafli tylko tam, gdzie prawdziwy obraz różni się od przebrania; błysk, lekki wstrząs, komunikat „Ukryta komnata! Rozbij kokony — w jednym jest skarb.”
- **Kokony skarbu** (`entities/TreasureCocoon.ts`, `combat/SecretRoomManager.ts`): 4–6 na losowych kaflach komnaty (z odstępem od ścian), wygląd kokonu leża, nie budzą się i nic z nich nie wyskakuje; każde trafienie (cios, kula, strzał, promień, dash) rozbija kokon. Z jednego wypada losowy przedmiot z całej puli (wagi jak łupy), pozostałe — „pusto”. Własny strumień RNG (sól `0x5ec7`).
- Liczby: `SECRET_ROOM_CONFIG` (`config/lootConfig.ts`), wygląd: `SECRET_ROOM_VISUAL`.

**Testy:** `tests/dungeon/SecretRoom.test.ts` — obszar (cała komnata i korytarz, bez areny, styka się z areną), przebranie, maska 2 kafli, brak wrogów i kapliczki w komnacie, plan kokonów (zakres, różne kafle, odstęp od ścian, jeden z przedmiotem); `SecretRoom.ts` w `PURE_FILES`. Build: 1049 testów.

**Weryfikacja w przeglądarce:** `?floor=3&seed=7` — z areny w miejscu komnaty lity mur; 2 kafle od niej mur znika, widać korytarz z kratą i komnatę, komunikat; 4 kokony, po rozbiciu z jednego wypadł przedmiot (Elektryczna strzała), reszta „pusto”; bez błędów w konsoli.

## Krok 47 — Schody na klawisz E `#wieza`

**Ocena właściciela** `#ocena` `#wieza`: „zbyt często przypadkowo spadam na dół, nie zbieram nagród” — w teście kroku 46 wszedł na schody przypadkiem, zanim znalazł ukrytą komnatę z gwarantowaną nagrodą.

- Samo wejście na otwarte schody nie przenosi już wyżej. Gracz musi stać na schodach i nacisnąć **E** (ten sam klawisz co kapliczka).
- Gdy stoi na schodach: napis nad nimi „[E] Wejdź wyżej” i w HUD „Naciśnij E, aby wspiąć się wyżej”; poza nimi HUD: „Schody otwarte — stań na nich i naciśnij E, aby wspiąć się wyżej”. Linia pomocy: „E — kapliczka, schody”.
- `HudData.onStairs`; `GameScene.checkStairs(interact)`.

**Weryfikacja w przeglądarce:** `?floor=2&seed=7` — po pokonaniu Matki Pająków i wyborze nagrody: obok schodów nic się nie dzieje, na schodach napis i podpowiedź, bez E piętro się nie zmienia, po E przejście na piętro 3; bez błędów w konsoli. Build: 1049 testów (zmiana tylko w warstwie Phasera).

## Krok 48 — Pułapki i urny w ruinach `#ruiny`

**Ocena i decyzja właściciela** `#ocena` `#decyzja` `#ruiny`: „pierwszy poziom wydaje się całkowicie pusty i nie ma w nim żadnego wyzwania”. Z propozycji (pułapki, rzeczy do rozbicia, zasadzka, życie w tle) — pułapki i rzeczy do rozbicia („najwyżej potem usuniemy”), **bez beczek z prochem** („nie chcę odtrącać na początku graczy”). Na razie tylko biom ruin (piętro 1, w pętli 7, 13…).

**Płyty z kolcami** (`systems/Traps.ts`, `dungeon/TrapPlanner.ts → planSpikeStrips`):
- w 35% zwykłych pokojów (krótszy bok ≥ 5) pas płyt w poprzek pokoju przez jego środek — żeby przejść, trzeba go przekroczyć;
- dwie grupy naprzemiennie (pół cyklu przesunięcia): nigdy obie naraz w górze, więc zawsze jest przejście w rytmie;
- cykl 1,6 s schowane → 0,6 s ostrzeżenie (płyta drży, groty w otworach, czerwona ramka) → 0,9 s wysunięte; 10 obrażeń (rośnie z piętrem), raz na wysunięcie; **ranią też wrogów** — można ich wciągać.

**Strzałki** (`planDartTraps`, `DartTrapState`):
- w 30% zwykłych pokojów otwór w litym murze (nie w wejściu) i linia strzału przez cały pokój (≥ 6 kafli); płyta naciskowa 2–3 kafle od muru;
- nadepnięcie → otwór się żarzy i widać linię strzału (0,45 s) → salwa 3 strzałek co 0,16 s (9 obrażeń, rosną z piętrem) → 2,5 s odpoczynku i zejście z płyty; ranią tylko gracza, dash przelatuje jak przez każdy pocisk.

**Urny i skrzynie** (`planBreakables`, `combat/BreakableManager.ts`): w 90% pokojów (zwykłych i startowym) 1–3 przy ścianach, nie przed wejściami i nie na pułapkach; bez kolizji; każde trafienie rozbija; szczątki zostają; łup `BREAKABLE_LOOT`: 60% na 1–2 złota (skaluje się z piętrem), 6% na małą miksturę (10 HP), bez przedmiotów.

**Grafika:** generator `tools/ruins_props.py` → `ruins-traps.png` (płyta z kolcami: schowane, 2 klatki ostrzeżenia, w połowie, wysunięte; płyta naciskowa i wciśnięta; otwór i otwór uzbrojony), `dart.png`, `ruins-breakables.png` (2 urny, skrzynia, szczątki). Kamień płyt chłodniejszy i ciemniejszy od piaskowca — pułapka czytelna.

**Kod:** `combat/TrapManager.ts`, `BiomeDefinition.traps`/`breakables` (ruiny; reszta `null`), `ProjectileSpec.rotation` (strzałka grotem do przodu), własne sole RNG (kolce `0x5b1e`, strzałki `0xda27`, urny `0xb7ea`); kolejne planery omijają kapliczkę i wcześniejsze kafle.

**Testy:** `tests/systems/traps.test.ts` (tylko ruiny, cykl kolców, grupy nigdy razem w górze, jedno trafienie na cykl, stany pułapki ze strzałkami), `tests/dungeon/TrapPlanner.test.ts` (pas w zwykłych pokojach, naprzemienne grupy, otwór w murze, linia po podłodze z płytą, z dala od kolców; urny przy ścianach, nie przed wejściami, deterministycznie); `TrapPlanner.ts` w `PURE_FILES`. Build: 1066 testów.

**Weryfikacja w przeglądarce:** `?floor=1&seed=3` — dwa pasy kolców wysuwające się na zmianę z ostrzeżeniem; pułapka ze strzałkami: nadepnięcie, żar w otworze, salwa strzałek przez pokój (gracz 90 → 71 HP); urny przy ścianach; bez błędów w konsoli.

**Decyzja właściciela po kroku 48** `#decyzja` `#ruiny`: pułapki i urny na razie tylko w ruinach; właściciel przetestuje i da znać.

**Do oceny w testach właściciela** `#ruiny`: częstość i siła pułapek, ilość urn i łupu.

## Krok 49 — Pokoje zasadzki i upiór `#zasadzka`

**Decyzja właściciela** `#decyzja` `#zasadzka`: pokój z kratami pojawiający się losowo co 1–2 biomy — zasadzka: przedmiot na środku pustego pokoju; po wejściu światło przygasa i nadciąga fala duchów; nowy rodzaj potwora do takich zdarzeń. Pułapki i urny zostają tylko w ruinach.

**Harmonogram** (`systems/Ambush.ts → hasAmbush`): z seeda runu — pierwsza zasadzka na piętrze 1 albo 2, każda kolejna 1–2 piętra później (biom = piętro; Piekło ma dwa). W pętli wieży harmonogram trwa dalej.

**Pokój** (`dungeon/AmbushPlanner.ts`): losowy zwykły pokój o krótszym boku ≥ 6 dostaje rodzaj `RoomKind.Ambush` — planery wrogów, kapliczki, pułapek, urn, kokonów i palenisk go pomijają. Wejścia dostają kraty (`dressGates`: arena + pokój zasadzki). Na środku leży **przynęta: losowy przedmiot z puli** — nie da się go podnieść, dopóki zasadzka trwa.

**Przebieg** (`AmbushState`, `combat/AmbushManager.ts`): gracz ≥ 2 kafle w głąb pokoju → kraty opadają, wstrząs, „Zasadzka! Światło gaśnie…”, mrok narasta przez 0,9 s → po 1,1 s fala 3 upiorów → po jej wybiciu przerwa i fala 4 upiorów → światło wraca, kraty się podnoszą, „Upiory rozwiały się — nagroda jest twoja.”, przedmiot do podniesienia. Upiory nie zostawiają łupu.

**Mrok zasadzki** (`LightingOverlay.setDread`): druga warstwa ciemności (0,86) z małym kręgiem światła wokół gracza (pełne światło 40 px, brzeg 120 px), płynnie narasta i opada; pochodnie jej nie rozjaśniają. Upiory są rysowane nad mrokiem — świecą w ciemności.

**Upiór** (`EnemyVariant.Ghost`, wariant Rushera — nowy potwór do zdarzeń): 24 HP, 100 px/s; **przenika**: 2,4 s cielesny, 0,9 s bezcielesny (przezroczysty, nietykalny, nie atakuje, ale dalej płynie do gracza); fazy upiorów w fali rozłożone na cały cykl; przy pojawieniu **wynurza się** 0,9 s (nietykalny, bierny, rośnie przezroczystość); dotyk 8 obrażeń + spowolnienie 30% na 1,2 s. Grafika: generator `tools/ghost_sprites.py` → `ghost_float-grasp.png` (8 kierunków, 0–3 unoszenie z falującym trenem, 4–7 chwyt), blady błękit całunu, puste oczodoły z lodowym blaskiem.

**Liczby:** `config/ambushConfig.ts` (`AMBUSH_CONFIG`), upiór w `ENEMY_VARIANTS`, wygląd `GHOST_VISUAL`. Sole RNG: pokój `0xa3b0`, przebieg `0xa3b1`, harmonogram `0xa3b5`.

**Testy:** `tests/systems/ambush.test.ts` — harmonogram (pierwsza na 1–2, odstępy 1–2, determinizm), pokój (rozmiar, bez wrogów i kapliczki), miejsca upiorów (w pokoju, z dala od gracza), przebieg (kraty → fale po kolei → koniec), upiór (przenikanie, spowolnienie, wygląd); `AmbushPlanner.ts` w `PURE_FILES`. Build: 1076 testów.

**Weryfikacja w przeglądarce:** `?floor=1&seed=3&hero=sorceress` — pokój zasadzki z Ostrzem na środku; wejście: kraty, mrok z kręgiem światła, upiory wynurzają się i świecą, przenikające są półprzezroczyste; po dwóch falach światło wraca, kraty w górę, Ostrze podniesione; bez błędów w konsoli.

**Do oceny w testach właściciela** `#zasadzka`: częstość, liczba upiorów w falach, siła mroku, wygląd upiora.

## Krok 49a — Słabsze upiory: zasadzka jako nagroda o niskim ryzyku `#zasadzka`

**Decyzja właściciela** `#decyzja` `#zasadzka`: „uczyń jego ataki słabszymi, by nie był to pokój kojarzony z łatwą śmiercią, a bardziej z nagrodą o niskim ryzyku, jednak intensywniejszej walce”. To świadome złagodzenie tylko upiorów (zasada „nie łagodź trudności” dotyczy reszty gry).

- Upiór: dotyk **8 → 4** obrażeń, zamach 420 → 500 ms (łatwiej uskoczyć), odrzut 120 → 90, spowolnienie 30%/1,2 s → **15%/0,8 s**, HP 24 → **20** (padają szybciej).
- Intensywniej: fale **3 + 4 → 4 + 5** upiorów.
- Przenikanie, mrok i przebieg bez zmian.

**Weryfikacja:** build (1076 testów); `?floor=1&seed=3` — fala 4 upiorów, po dwóch falach przynęta do wzięcia; bez błędów w konsoli.

## Krok 49b — Magia trafia upiory; większe pokoje zasadzki `#zasadzka` `#czarodziejka`

**Test botem (5 zasadzek, przed zmianą)** `#zasadzka`: Barbarzyńca czyścił zasadzkę w 8–14 s, tracąc 0–14% HP; Czarodziejka na piętrze 1 w 31 s (−27% HP), na piętrze 6 w ciasnym pokoju 9×6 w 45 s, schodząc do 9/75 HP. Kule Czarodziejki ginęły na bezcielesnych upiorach bez obrażeń.

**Decyzje właściciela** `#decyzja` `#zasadzka` `#czarodziejka`:
1. „Czarodziejka używa magii — trafia zawsze”: kule i promień ranią upiory także bezcielesne i wynurzające się (`Hit.magic`, `PlayerShot.magic`, `ShotLook.magic`; promień zawsze magiczny). Ciosy i strzały barbarzyńcy dalej przez nie przenikają.
2. „Pokój w większości przypadków 7 kratek, czasem 6”: `planAmbushRoom` z szansą 80% wybiera spośród pokojów o krótszym boku ≥ 7 (gdy są), inaczej ≥ 6 (`preferredSide`, `preferredChance` w `AMBUSH_CONFIG`).

**Test botem po zmianach (te same seedy, bohaterowie i piętra; bot bez uników i dasha):**

| Bohater | Piętro | Czas | HP | Trafienia |
|---|---|---|---|---|
| Barbarzyńca | 1 | — | 100 → 96 | 1 |
| Czarodziejka | 1 | 24 s | 75 → 59 | 4 |
| Barbarzyńca | 4 | — | 100 → 95 | 1 |
| Czarodziejka | 6 | 38 s | 75 → 45 | 5 |
| Barbarzyńca | 9 | 13,5 s | 100 → 72 | 4 |

(— = czas walki nie zarejestrował się w skrypcie; zasadzka zakończona.) Czarodziejka na piętrze 6: z 9 HP na 45 HP i 7 s krócej; nikt nie zginął.

**Testy:** promień i kula z magią przekazują znacznik do trafienia (`sorcery.test.ts`), pokój ≥ 7 w > 75% pięter, które go mają (`ambush.test.ts`). Build: 1079 testów.

## Krok 50 — Rozprysk kuli Czarodziejki `#czarodziejka`

**Decyzja właściciela** `#decyzja` `#czarodziejka`: z trzech propozycji delikatnego AoE (rozprysk kuli, ładunek trzeciej kuli, parząca orbita) — **rozprysk**. Opcja defensywna (parząca orbita) do rozważenia innym razem.

- Kula po trafieniu rozpryskuje się w promieniu **24 px**: wrogowie dotykający koła rozprysku (poza głównym celem) dostają **35% obrażeń kuli** (14 → 5), jako magię (trafia też bezcielesne upiory), **bez efektów przedmiotów** (statusy tylko na głównym celu) i bez odrzutu.
- Działa na zwykłych wrogów, pajączki i kokony z walk z bossem oraz na bossa (tarcza jak przy ciosie).
- Wygląd: pierścień energii w kolorze kul (`ORB_SPLASH_VISUAL`).
- Kod: `OrbConfig.splash` (`config/heroConfig.ts`), czyste `resolveSplash`, `splashDamage` (`systems/Sorcery.ts`), `EnemyManager/BossFight.resolveSplash`, `CombatEffects.splash`.

**Testy:** rozprysk rani sąsiada, pomija główny cel i dalekich, magia bez statusów, obrażenia ≥ 1 (`sorcery.test.ts`). Build: 1080 testów.

**Test botem (10 zasadzek, ten sam seed i pokój dla obu postaci; bot bez uników i dasha; czas od krat do końca):**

| Piętro | Pokój | Barbarzyńca | Czarodziejka |
|---|---|---|---|
| 1 | 7×9 | 11,9 s, 100 → 100 | 18,1 s, 75 → 55 |
| 2 | 9×9 | 8,0 s, 100 → 96 | 21,3 s, 75 → 71 |
| 4 | 8×8 | 12,5 s, 100 → 80 | 30,2 s, 75 → 45 |
| 6 | 7×9 | 9,4 s, 100 → 100 | 29,0 s, 75 → 39 |
| 9 (krąg II) | 9×7 | 12,1 s, 100 → 79 | **śmierć** (11 trafień) |

Średnio na piętrach 1–6: Barbarzyńca ok. 10,5 s, Czarodziejka ok. 24,7 s. Względem kroku 49b Czarodziejka szybsza (piętro 1: 24,3 → 18,1 s; piętro 6: 37,9 → 29,0 s). W drugim kręgu upiory mają ok. 44 HP i 7 obrażeń — Czarodziejka (bot bez uników) nie wytrzymuje; do oceny po teście właściciela.

## Krok 50a — Upiory rosną wolno: zasadzka to jackpot, nie kłopot `#zasadzka`

**Decyzja właściciela** `#decyzja` `#zasadzka`: „upiory nie rosną tak szybko jak inni przeciwnicy. Zostawiamy zamysł tego zdarzenia jako jackpot, a nie kłopot.”

- Upiory mają własne skalowanie z piętrem `AMBUSH_CONFIG.ghostScaling`: HP +5%/piętro, obrażenia +3%/piętro (zwykli wrogowie +15% / +10%) i **nie dotyczą ich modyfikatory piętra** (np. „Twarda skóra”). Piętro 9: ok. 28 HP i 5 obrażeń zamiast 44 i 7.
- `EnemyManager.spawnAt(..., { scaling })` — własne skalowanie bez modyfikatora piętra.

**Test botem (Czarodziejka, bez uników):** piętro 9 — przedtem śmierć, teraz 25,2 s, 75 → 55 HP (4 trafienia); piętro 6 — 29,0 s / 39 HP → 22,9 s / 60 HP. Build: 1081 testów.

## Krok 51 — Ukryta komnata tylko po Królu Pająków `#wieza` `#grzybnia`

**Decyzja właściciela** `#decyzja` `#wieza`: ukryta komnata z kokonami (krok 46) ma być tylko nagrodą za pokonanie Króla Pająków. Dodatkowe sekretne komnaty po innych bossach — do rozważenia w innym terminie.

- `endRoomChance` w `getDungeonConfigForFloor` zależy od biomu: **1** w Grzybni (`SECRET_ROOM_BIOME`, `config/gameConfig.ts`; piętro 3 i powtórzenia w kolejnych kręgach: 9, 15…), **0** gdzie indziej (dawniej 50% od piętra 2). Reguła „arena na końcu piętra” (krok 45) bez zmian — arena nadal ma jedno wejście, tylko bez pokoju końcowego poza Grzybnią.
- Piętro Grzybni ma zawsze pokój końcowy (o ile generator zmieści układ; przy nieudanej próbie jak dotąd kolejna z RNG).

**Testy:** `bossRoomRule.test.ts` — szansa 0/1 według biomu, pokój końcowy zawsze na piętrze 3 i nigdy na 4; udział pokoi końcowych w badanych piętrach 10–20%. Build: 1082 testy.

## Krok 52 — Gniazdo pająków: coraz więcej pajęczyn ku arenie `#decyzja` `#pajecze-leze` `#grzybnia`

**Prośba właściciela** `#decyzja`: więcej pajęczyn w bliskim otoczeniu komnaty bossów pająków, żeby gracz wyczuł, że zbliża się do gniazda. Przy okazji sprawdzenie w przeglądarce ukrytej komnaty z kroku 51.

- `FloorDressingConfig.nest` (`config/dressingConfig.ts`, `SPIDER_NEST`): tylko Pajęcze leże (Matka Pająków) i Grzybnia (Król Pająków). Siła gniazda spada liniowo od 1 w arenie do 0 na **22 kafle** od jej krawędzi (`DressingContext.nestStrength`).
- Pajęczyna w górnym narożniku pokoju: szansa rośnie ku arenie do 100% (zwykle 70% w leżu, 50% w Grzybni). Przy arenie dochodzą też nici i jaja na licu muru (`wallFace.lair`, do 55%). Same dekoracje — bez kolizji i bez zmian w rozgrywce (lepkie pajęczyny-pułapki bez zmian).

**Testy:** `FloorDressing.test.ts` — narożniki przy arenie mają pajęczyny przy zerowej szansie bazowej, daleki pokój nie; lico muru tylko w zasięgu; gniazdo tylko w leżu i Grzybni; łącznie więcej pajęczyn niż bez gniazda.

**Weryfikacja w przeglądarce (`?hero=sorceress&seed=7`):** piętro 3 — wejście do ukrytej komnaty: odsłonięcie z 2 kafli i komunikat, kokony, pajęczyny w narożnikach; piętro 2 — pokój przy arenie ma pajęczyny w obu górnych narożnikach, pokój daleko od niej bez. Bez błędów w konsoli (poza 404 pliku pomocniczego). Build: 1086 testów.

## Krok 53 — Pajęczyny w korytarzach i „zapowiedź bossa” na pozostałych piętrach `#decyzja` `#pajecze-leze` `#grzybnia`

**Prośba właściciela** `#decyzja`: pajęczyny także w korytarzach przed areną; przemyśleć i przygotować dodatkowe elementy wizualne, które na pozostałych piętrach wskażą bliskość pokoju bossa.

- **Korytarze:** `NestDressing.corridorCobwebChance` (`SPIDER_NEST`: 0,6 ku arenie, malejąco z odległością). Pajęczyna w narożniku kafla korytarza przy murze (górnym albo bocznym), bez dwóch sąsiadujących (`dressCorridorCobwebs`). Korytarze do aren są krótkie, więc efekt jest subtelny — zapowiedź robią głównie pokoje.
- **Pozostałe piętra (gotowe z istniejącej grafiki, bez nowych kafli):** to samo „gniazdo” (`FloorDressingConfig.nest`) ma teraz Cmentarzysko (gęstnieją nisze z czaszkami, kostnica, epitafia — `wallFace.grave`) i Piekło (okowy, czaszki na kolcach, żar — `wallFace.infernal`). Bez pajęczyn. Ruiny bez zmian (piętro 1).
- **Pomysły na dalej (wymagają nowej grafiki lub decyzji — do wyboru przez właściciela):**
  - ślady wleczenia i krew prowadzące do wejścia areny (naklejki na podłodze, jak ślady tronu z kroku 39);
  - Ruiny: smugi szlamu i kałuże ku arenie Strażnika (Sludge King);
  - Cmentarzysko: stosy kości i ślady pazurów na podłodze;
  - Piekło: żarzące się szczeliny na posadzce, iskry unoszące się z podłogi;
  - światło: lekki odcień światła pochodni (cieplejszy / czerwieńszy) w pobliżu areny;
  - dźwięk i kamera: ledwo wyczuwalne drżenie ekranu w promieniu kilku kafli od areny.

**Testy:** korytarz — pajęczyny pod murem blisko areny, daleko brak, dolny rząd bez; konfiguracja gniazd (pająki z pajęczynami, Cmentarzysko i Piekło tylko lico). Build: 1087 testów.

## Krok 54 — Zapowiedź bossa: ślady wleczenia, odcień światła, drżenie, iskry `#decyzja` `#zapowiedz-bossa`

**Prośba właściciela** `#decyzja`: ślady krwi i wleczenia prowadzące do areny, a do tego wszystkie pomysły z kroku 53 („idealne”) — wdrożone, ile się dało; efekt do oceny po powrocie.

- **Ślady wleczenia i krwi (wszystkie biomy):** nowe kafle `decal_trail_{h,v}_{a,b}` (smuga przez cały kafel, łączy się z sąsiednimi) i `decal_trail_drops_{a,b}` (ciąg kropli) — generator `tools/tower_ruins_tiles.py` (`trail_decal`, dopisane na końcu manifestu, więc nic się nie przesuwa; wszystkie 5 arkuszy zregenerowane). Kolor = płyn biomu (`stain`): zaschnięta krew w ruinach i na Cmentarzysku, zielony ichor w leżu, błękit w Grzybni, krew w Piekle. `FloorDressing.dressTrail`: najkrótsza droga po podłodze od startu do wejścia areny (BFS), ostatnie 18 kafli, szansa 85% tuż przy wejściu → 20% na końcu; kierunek smugi wg kierunku marszu; bez areny, krat i okolic spawnu. `TrailDressing` w `NestDressing` (`config/dressingConfig.ts`).
- **Nakładki ku arenie** (`NestDressing.decals`): Ruiny — plamy (`decal.stain`), Cmentarzysko — stosy kości, Piekło — żarzące się szczeliny; gęstsze ku arenie, nie w samej arenie.
- **Ruiny dostały gniazdo** (tylko ślady i plamy; bez pajęczyn i lica), Cmentarzysko i Piekło — ślady i nakładki w dodatku do lica z kroku 53.
- **Odcień światła** (`effects/BossHerald.ts`, `config/bossHeraldConfig.ts`): ledwo widoczna poświata (ADD, alfa ≤ 0,07) rosnąca ku arenie — ciepła w ruinach, zielona w leżu, fioletowa w Grzybni, blada na Cmentarzysku, czerwona w Piekle.
- **Drżenie ekranu:** powyżej siły 0,35 co 4,2 s (daleko) → 1,7 s (blisko), 420 ms, intensywność ≤ 0,0011 (`HERALD_RUMBLE`; uszczelnienie krat to 0,004).
- **Iskry z posadzki** (tylko Piekło): cząstki w kolorach żaru, gęstsze ku arenie.
- Zapowiedź milknie w samej arenie, w trakcie walki i po niej. Siła zapowiedzi = czysta `systems/BossHerald.roomProximity` (linia prosta od krawędzi areny, liniowy spadek do zasięgu 16–20 kafli wg biomu).
- Same efekty wizualne, bez wpływu na rozgrywkę. Liczby do strojenia: `TRAIL`, `NestDressing`, `BOSS_HERALD`, `HERALD_RUMBLE`.

**Nie zrobione (za mało pewne bez oceny właściciela):** stosy kości i ślady pazurów jako osobna grafika (są tylko stosy kości), smugi szlamu w Ruinach jako osobny rodzaj (ślad ma kolor krwi/płynu biomu).

**Testy:** `systems/bossHerald.test.ts` (siła, odstępy drżeń, konfiguracja); `FloorDressing.test.ts` (ślady tylko na podłodze, nie w arenie ani przy spawnie, kończą się blisko areny; kości gęstnieją ku arenie; konfiguracja gniazd).

**Weryfikacja w przeglądarce (`?hero=sorceress&seed=7`):** piętro 4 — smuga krwi w korytarzu prowadzącym do areny Pożeracza; piętro 1 — plamy i ślady ku arenie; piętro 5 — czerwona poświata i iskra; bez błędów w konsoli (poza 404 pliku pomocniczego). Build: 1107 testów.

## Krok 55 — Dziennik błędów i niespotykanych zdarzeń `#decyzja` `#diagnostyka`

**Powód** `#ocena`: właściciel i tester („Mycha”) zgłaszają, że gra czasem „wyrzuca” w trakcie rozgrywki (druga rozgrywka). Nie udało się tego odtworzyć (testy botem: wspinaczki do piętra 9, wszystkie przedmioty, śmierć i restarty, 60 restartów sceny, build produkcyjny — bez błędów), a gra nie miała żadnej obsługi błędów: wyjątek w pętli gry zatrzymuje Phasera na stałe (`RequestAnimationFrame` planuje następną klatkę dopiero po udanej obsłudze bieżącej), więc obraz zamiera bez śladu.

**Co powstało** (`systems/Diagnostics.ts` czyste, `config/diagnosticsConfig.ts`, `persistence/DiagnosticStorage.ts`, `diagnostics/*`):
- **Błędy:** `window.onerror`, odrzucone obietnice i wyjątki w pętli gry (`game.step` owinięte w try/catch — gra gra dalej, błąd trafia do dziennika zamiast zamrażać grę); deduplikacja (ten sam błąd liczy się jako ×N, po 4 wpisach nie spamuje).
- **Niespotykane zdarzenia:** zacięcia klatek (≥ 600 ms) i długie mulenie (średni FPS < 20 przez 5 s), utrata/przywrócenie kontekstu WebGL, ukrycie karty, wysoka sterta (≥ 700 MB), „niemożliwy” stan gracza (NaN, poza mapą, HP poza zakresem — kontrola co sekundę).
- **Okruchy z gry:** nowe piętro (seed, bohater, biom), kraty areny, start/koniec walki z bossem, nagroda, ofiara w kapliczce, schody, śmierć.
- **Puls co 5 s** ze stanem gry (piętro, seed, bohater, HP, złoto, kafel, walka z bossem…), FPS i stertą. Sesja bez zgłoszonego zamknięcia (`pagehide`) jest oznaczana jako **urwana** — przy następnym uruchomieniu dziennik zapisuje „poprzednia sesja urwała się” razem z ostatnim stanem. To jedyny ślad po twardym wyrzuceniu karty (zabicie przez przeglądarkę, awaria).
- **Raport:** ostatnie 3 sesje w `localStorage` (limit ~120 kB, najstarsze zdarzenia wypadają). Klawisz **F9** otwiera pole z raportem do skopiowania; po pierwszym błędzie pokazuje się dyskretna nakładka „Wystąpił błąd w grze — raport zapisano” z przyciskami Kopiuj / Pokaż / Zamknij. Tester wkleja raport autorowi.
- Dziennik nigdy nie rzuca wyjątków (zepsuty magazyn, zepsuty dostawca stanu są połykane).

**Testy:** `tests/systems/diagnostics.test.ts` (opis błędów, ring i deduplikacja, sesja urwana, limit rozmiaru, uszkodzony zapis, monitor klatek, kontrola stanu, raport, hub z fałszywym magazynem). **Weryfikacja w przeglądarce:** celowo rzucony wyjątek w każdej klatce — pętla żyje dalej (153 klatki w 2,5 s), nakładka błędu się pokazuje, dziennik ma `error:loop ×332` i puls ze stanem, F9 otwiera raport. Build: 1121 testów.

## Krok 56 — Diagnostyka, część 2: nagrywanie wejść, wykrywacze zawieszeń, smoke test, błędy ładowania `#decyzja` `#diagnostyka`

**Decyzja właściciela** `#decyzja`: z propozycji po kroku 55 wybrane punkty 2, 3, 8 i 5; reszta (wysyłka raportów do workera, czasy systemów, telemetria balansu, zrzut obrazu) na później.

- **Nagrywanie wejść (2):** `systems/InputRecorder.ts` zapisuje od początku piętra tylko zmiany wejścia (ruch, atak, strzał, jednorazowe dash/E, celowanie co 24 px) w zwartym tekście; do 2500 wpisów na piętro (potem najstarsze wypadają, nagranie jest „przycięte” i nie do odtworzenia). Meta: seed, piętro, bohater, złoto, przedmioty i HP na starcie piętra. Zapis ostatnich 3 pięter w `localStorage` (`persistence/InputRecordingStorage.ts`, klucz `tower-crawler.inputs.v1`) przy pulsie, błędzie i zamknięciu. F9: przycisk „Kopiuj nagranie”, w raporcie lista nagrań. **Odtwarzanie (tylko tryb dev):** `__replay(nagranie)` w konsoli restartuje piętro z tym samym seedem i stanem runu i podaje zapisane wejścia zamiast klawiatury (`InputReplay`, `devTools.ts`). Odtworzenie jest **przybliżone** — seed i układ piętra te same, ale czas klatek i zachowanie wrogów mogą się różnić (w teście ruch wyszedł inny, bo nagranie zostało zablokowane przez wroga).
- **Wykrywacze (3):** `systems/AnomalyDetectors.ts` — gracz trzyma klawisze ruchu 4 s i stoi w miejscu (`player-stuck`, poza paraliżem, dashem i śmiercią), HP bossa stoi 90 s (`boss-stalled`), przekroczone limity (obiekty sceny > 3000, żywi wrogowie > 60), schody odblokowane, ale nieosiągalne (`stairs-unreachable`) i **spójność piętra na starcie** (pokój albo schody nieosiągalne ze spawnu → `floor-disconnected`, BFS). Próbkowanie co 500 ms, odstępy między zgłoszeniami; wszystko do dziennika z kroku 55.
- **Test dymny (8):** `npm run smoke` (`tools/smoke.mjs`) — sam startuje serwer dev (port 5199) i bot w prawdziwej przeglądarce przechodzi obiema postaciami piętra: faza 1 wchodzi na każde piętro × seed, faza 2 to pełna wspinaczka (wszystkie pokoje, arena, boss, nagroda, schody klawiszem E). Szuka wyjątków strony, błędów konsoli i zdarzeń `error` z dziennika gry; kod wyjścia 1 przy błędach. Opcje: `--floors 8 --seeds 2 --heroes both|barbarian|sorceress --room-seconds 1.5 --sweep-only`; przeglądarka: zainstalowany Chrome albo `SMOKE_CHROMIUM=<ścieżka>`. Nowa zależność dev: `playwright-core` (bez pobierania przeglądarek). Uruchamiać przed wdrożeniem na Pages.
- **Błędy ładowania zasobów (5):** `BootScene` zapisuje `asset-load-error` (klucz, typ, URL) do dziennika.

**Testy:** `inputRecorder.test.ts` (zapis zmian, limit/przycięcie, odtwarzanie w czasie, jednorazowe dash/E, uszkodzone nagranie, zapis nagrań, hub), `anomalyDetectors.test.ts` (utknięcie, boss, limity, osiągalność, spójność — także na wygenerowanych piętrach 1–12). **Weryfikacja:** w przeglądarce nagranie i `__replay` działają, przytrzymanie ruchu w ścianę daje `player-stuck`; `npm run smoke` (Czarodziejka, piętra 1–4) — OK. Build: 1138 testów.

## Krok 57 — Endpoint zgłoszeń diagnostycznych w workerze `#decyzja` `#diagnostyka`

**Decyzja właściciela** `#decyzja`: osobny endpoint z limitami, przygotowany na późniejsze, bardziej złożone raportowanie błędów; logika i proces opisane w DEVLOG. Pytanie o koszty: przy skali testerów wysyłka mieści się z dużym zapasem w darmowym planie Cloudflare (orientacyjnie: raport to jedno żądanie i jeden zapis w D1; limity niżej chronią przed zalewem). **Limity planu darmowego do potwierdzenia w dokumentacji Cloudflare — podane z pamięci.**

### Logika i proces

**1. Koperta zgłoszenia (kontrakt gry ↔ worker, wersja 1)** — `systems/ReportEnvelope.ts` (gra), `worker/src/reports.js` (worker):
`{ v, kind, app{build}, client{id, sessionId}, summary{errors, warnings, floor, hero, seed, abnormalPrev}, text, attachments[] }`.
- `kind`: `diagnostic` (ręczne z F9), `crash` i `feedback` (zarezerwowane na kolejne kroki).
- `summary` trafia do osobnych kolumn D1 — po nich filtruje się listę (piętro, bohater, seed, liczba błędów, „poprzednia sesja urwana”) bez parsowania tekstu.
- `text` to raport z F9; `attachments` — dziś nagranie wejść (`input-recording`), docelowo np. zrzut obrazu, czasy systemów.
- `client.id`: anonimowy losowy identyfikator przeglądarki (`persistence/ClientId.ts`, localStorage) — składa zgłoszenia jednego testera w całość i służy deduplikacji; to nie dane osobowe. IP worker zapisuje wyłącznie jako skrót SHA-256 (do limitów).
- **Rozszerzalność:** nieznane pola są ignorowane (zgodność w przód); nowy rodzaj zgłoszenia = wpis w `REPORT_LIMITS.kinds` + deploy; nowa wersja koperty = podbicie `v` i obsługa obu wersji w `validateReport`; nowy typ załącznika = wpis w `attachmentTypes`.

**2. Droga zgłoszenia:**
1. Tester w F9 klika „Wyślij autorowi” (z opcją dołączenia nagrania wejść; panel opisuje, co jest wysyłane). `DiagnosticsHub.sendReport` → limity w grze (`SendThrottle`: minuta odstępu, 3 na sesję) → `buildEnvelope` (podsumowanie z bieżącej sesji, tekst przycięty do 80 000 znaków z zachowaniem początku i końca, nagranie dołączone w całości albo wcale) → `ReportSink` (`persistence/remoteReports.ts`, adapter workera, `POST <VITE_SCORES_URL>/reports`, limit czasu 15 s, bez wyjątków).
2. Worker (`index.js` → `processReport`): origin z `ALLOWED_ORIGINS` (403) → rozmiar po nagłówku i po wczytaniu (413) → JSON (400) → **walidacja koperty** (400 z `reason`) → **deduplikacja** (200 `duplicate`, bez zapisu i bez zużycia limitu) → **limity** (429 + `Retry-After`; 503 przy globalnym bezpieczniku) → zapis w D1 (`201 {id}`).
3. Autor odczytuje przez `GET /reports…` z `Authorization: Bearer <REPORTS_TOKEN>` (bez sekretu trasy zwracają 404); `DELETE /reports/:id` usuwa. Nagranie z załącznika wkleja do `__replay` w trybie dev (krok 56).
4. Retencja: cron codziennie 03:17 UTC kasuje zgłoszenia starsze niż 30 dni (plus sprzątanie co ok. 50. zapis).

**3. Limity** (`REPORT_LIMITS`): całość ≤ 262 144 znaków, tekst ≤ 80 000, ≤ 2 załączniki po ≤ 150 000; 5/godz. i 20/dobę z adresu; 1000/dobę globalnie; dedup 24 h; retencja 30 dni. Limity gry (rozmiary, wersja koperty) nie mogą przekraczać limitów workera — pilnuje tego test kontraktu.

**4. Co przygotowane na później (nie zrobione):** automatyczna wysyłka przy błędzie krytycznym (`kind: 'crash'` z limitem 1 na sesję i zgodą testera), formularz „opisz, co się stało” (`feedback`), załączniki z krokiem 56+ (zrzut obrazu, czasy systemów, telemetria balansu), panel administratora zamiast `curl`, powiadomienie o nowych zgłoszeniach.

**5. Wdrożenie (wykonane w kroku 58, patrz niżej; pierwotnie czekało na właściciela):** `cd worker`; `npx wrangler d1 execute tower-crawler-scores --remote --file=schema.sql`; `npx wrangler secret put REPORTS_TOKEN`; `npx wrangler deploy`; potem `npm run smoke` i `npm run deploy:pages`. Szczegóły i przykłady `curl` w `worker/README.md`.

**Testy:** `tests/worker/reports.test.ts` (walidacja koperty, limity i `processReport` na atrapie repozytorium, deduplikacja, globalny bezpiecznik, kontrakt gra ↔ worker), `tests/worker/index.test.ts` (routing, CORS, 403/400/413/429, odczyt tylko z tokenem, usuwanie, cron — na atrapie D1), `tests/persistence/remoteReports.test.ts` (adapter, błędy sieci, koperta, throttling, identyfikator klienta). **Weryfikacja w przeglądarce** (z lokalnym atrapą workera): w F9 pojawia się „Wyślij autorowi”, wysyłka z nagraniem kończy się „Wysłano”, druga w ciągu minuty — „Za często”. Build: 1180 testów.

## Krok 58 — Wdrożenie workera zgłoszeń, automatyczna wysyłka przy awarii, publikacja `#decyzja` `#diagnostyka`

**Decyzja właściciela** `#decyzja`: wykonać wszystko, co w kroku 57 było „po stronie właściciela”, przygotować wysyłkę przy błędzie krytycznym, wgrać całość do głównej wersji i uzupełnić DEVLOG.

### Wdrożenie workera (Cloudflare, konto właściciela, 2026-10-16)
- Migracja bazy: `wrangler d1 execute tower-crawler-scores --remote --file=schema.sql` — dopisała tabelę `reports` i 4 indeksy (tabela `scores` bez zmian, istniejące wyniki nietknięte).
- Sekret `REPORTS_TOKEN` ustawiony przez `wrangler secret put` (losowe 48 znaków hex). **Wartość nie jest w repozytorium ani w DEVLOG** — została przekazana właścicielowi w rozmowie; do odczytu zgłoszeń potrzebny jest nagłówek `X-Reports-Token: <token>` (albo `Authorization: Bearer <token>`).
- `wrangler deploy`: worker `tower-crawler-scores` (https://tower-crawler-scores.wvytz.workers.dev) + cron czyszczący `17 3 * * *`.
- **Odkrycie podczas weryfikacji:** pośrednik w środowisku, w którym pracował Claude, dopisuje własny nagłówek `Authorization` do żądań na `*.workers.dev`, przez co `Bearer` nie działał. Dodano nagłówek **`X-Reports-Token`** z pierwszeństwem przed `Authorization` (worker, README, test) — przydatny też przy innych pośrednikach.
- Weryfikacja na żywym workerze: `GET /scores` działa jak dawniej; `GET /reports` bez tokena i z błędnym — 404; `POST /reports` bez `Origin` — 403, z `Origin` gry — 201; ponowienie tej samej treści — 200 `duplicate` bez zapisu; lista i pełny wpis z tokenem; usunięcie testowego zgłoszenia (`DELETE`), baza po teście bez zgłoszeń.

### Automatyczne zgłoszenie przy awarii (`kind: 'crash'`)
- **Krytyczne zdarzenia** (`systems/AutoReport.isCriticalEvent`): błędy `error:*` (okno, obietnice, pętla gry), utrata kontekstu WebGL i **urwana poprzednia sesja** („wyrzuciło mnie z gry” — wykrywane przy następnym starcie).
- **Zgoda gracza** (`persistence/AutoReportConsent`, localStorage): bez zgody nic nie jest wysyłane. Przy pierwszej awarii (jeśli worker jest skonfigurowany) gra raz pyta: *Tak, wysyłaj* / *Tylko ten raz* / *Nie* — treść pytania mówi wprost, co jest wysyłane (przeglądarka, ekran, zdarzenia i stan gry, nagranie ruchów i kliknięć z ostatniego piętra; bez imienia i IP). Zgodę zmienia się w F9 (pole „wysyłaj raporty o awariach automatycznie”).
- **Polityka** (`AutoReportPolicy`): po pierwszym krytycznym zdarzeniu 4 s zbierania kolejnych (raport pełniejszy), potem wysyłka; **najwyżej 1 automatyczne zgłoszenie na sesję**; bez decyzji pytanie raz na sesję. Do tego limity workera (5/godz., 20/dobę z IP, deduplikacja treści, globalny bezpiecznik) — awaria w pętli nie zaleje workera ani darmowego planu.
- Wysyłka automatyczna nie jest blokowana minutowym odstępem ręcznych wysyłek (`sendReport(kind, withRecording, automatic)`); po sukcesie krótka nakładka „Raport o awarii wysłano autorowi”.
- **Znane ograniczenie:** dwie karty z grą naraz dzielą jeden dziennik w localStorage — druga może uznać pierwszą za „urwaną” i zgłosić fałszywą awarię (przy zgodzie: jedno zbędne zgłoszenie, które dedup/limity ograniczają). Do rozważenia przy kolejnym kroku diagnostyki (identyfikator karty w kluczu).

### Publikacja
- Zmiany z gałęzi roboczej wprowadzone do `main` (fast-forward) i wdrożone na GitHub Pages (`npm run deploy:pages`, commit z adresem noreply właściciela); przed wdrożeniem `npm run build` i `npm run smoke` (Czarodziejka i barbarzyńca, piętra 1–4) — bez błędów.

**Testy:** `tests/systems/autoReport.test.ts` (krytyczne zdarzenia, polityka: zgoda/brak/pytanie/limit/zaległe zgłoszenie, magazyn zgody, hub: automatyczne omija ręczny odstęp, wykrycie urwanej sesji), rozszerzone `tests/worker/index.test.ts` (nagłówek `X-Reports-Token`). **Weryfikacja w przeglądarce** (lokalna atrapa workera): awaria bez zgody → pytanie → „Tak” → `crash` z załączonym nagraniem trafia do workera, zgoda zapisana; po urwanej sesji z zgodą „tak” raport wysyłany automatycznie bez pytania. Build: 1189 testów; smoke OK.
## Krok 59 — Ekran startowy: nazwa TOP DOWN i epickie otwarcie

**Decyzja właściciela:** `#decyzja` `#ekran-startowy`
- na ekranie startowym ma być oryginalna nazwa gry: **TOP DOWN** (zamiast „Tower Crawler”);
- klimat zostaje, ale otwarcie ma być „jeszcze bardziej doniosłe, bardziej epickie”.

**Sekwencja (ok. 3,9 s, dalej do pominięcia klawiszem lub klikiem):**
- 0,15 s i 0,33 s: dwa błyski pioruna w ciemności — na moment odsłaniają sylwetkę wieży, potem znowu czerń;
- 0,5 s: ruiny wychodzą z mroku;
- 0,7 s: uderza **TOP** (skala 3 → 1 z odbiciem), lżejszy błysk i wstrząs;
- 1,05 s: uderza **DOWN** — mocniejszy błysk i dwa razy silniejszy wstrząs; od tej chwili pełna poświata;
- po ostatnim uderzeniu zza ruin wychodzą wolno obracające się promienie ciepłego światła (sylwetki ruin je zasłaniają, więc światło bije zza wieży);
- 1,5 s: po literach przechodzi ukośny połysk (kość i blask ognia), jak po rozgrzanym metalu;
- litery głębiej wytłoczone (6 stopni), pod napisem ozdobnik z rombami ognia, więcej iskier (20);
- 1,7 s: oczy w ruinach, 2,0 s: „— PIĘTRO 1 · RUINY WIEŻY —”, 3,4 s: wygaszenie i start piętra 1.

**Kod:**
- `core/pixelArt.ts`: litery D i N;
- `config/splashConfig.ts`: `SPLASH_TITLE_WORDS`, nowa oś czasu (pioruny, uderzenia słów z własnym błyskiem i wstrząsem, promienie, połysk), układ;
- `systems/splashTimeline.ts`: `splashFrame` zwraca stan pioruna, każdego słowa, promieni i połysku; `splashImpacts` zamiast jednego uderzenia;
- `scenes/SplashScene.ts`: słowa w osobnych kontenerach, warstwa połysku, tekstura promieni (mieszanie ADD), piorun.

**Testy:** `splashTimeline.test.ts` przepisany (14): nazwa składa się z fontu, piorun odsłania tło, kolejność i odbicie słów, mocniejsze ostatnie uderzenie, poświata i promienie, połysk, oczy, podtytuł, zapas przed wygaszeniem, przejście do gry.

**Weryfikacja:** `npm run build` (892 testy); przeglądarka — zrzuty uderzenia DOWN, promieni z połyskiem i stanu końcowego, potem aktywne `GameScene`, brak błędów w konsoli.

---

## Krok 60 — Ekran startowy: TOP / DOWN i samotna wieża końca

**Ocena i decyzja właściciela:** `#ocena` `#decyzja` `#ekran-startowy`
- wersja z kroku 59 (jedna linia, promienie, połysk) „zupełnie się nie podoba”;
- napis w **dwóch liniach**: TOP i DOWN;
- motyw **jednej wieży**, obok **mrok i destrukcja**;
- „nasza gra jest metaforą końca — być może świata, być może życia”.

**Kompozycja (960×540):**
- **TOP** nad szczytem wieży, **DOWN** u jej podstawy — wieża stoi między nimi, od góry do dołu;
- samotna wieża na środku: wyszczerbiony szczyt, wyrwa w prawym boku, pęknięcie przez mur, jedno ostatnie okno ze światłem, brama z oczami w środku;
- za szczytem **zaćmione słońce**: czarna tarcza z dogasającą koroną (egg-2, egg-0, eye-0) i ciemnoczerwoną poświatą;
- po bokach mrok i zniszczenie: kikuty kolumn, przechylone resztki murów, złamane łuki, odłamy muru na ziemi, odległe pożary migoczące na horyzoncie;
- z nieba **opada popiół** (zamiast unoszących się iskier) — ruch w dół jak w nazwie;
- litery z popiołu i kości (bone-2 → bone-0) z żarzącą się krawędzią egg-0 i głębokim wytłoczeniem w czerń.

**Sekwencja (ok. 4,3 s, dalej do pominięcia klawiszem lub klikiem):**
- 0,2 s: korona zaćmienia powoli się rozżarza; 0,3–1,2 s: wieża wyłania się z ciemności;
- 0,9 s: uderza **TOP** — lekki błysk, wstrząs, od wyrwy odpadają kamienie;
- 1,5 s: uderza **DOWN** — cięższy błysk i wstrząs, pył z ziemi, więcej kamieni, pęknięcia w ziemi zaczynają się żarzyć; potem wieża dalej się sypie (pojedyncze kamienie);
- 2,0 s: oczy w mroku (brama wieży, ciemność po bokach);
- 3,7 s: wygaszenie i start piętra 1.

**Usunięte z kroków 34/59:** pioruny, promienie, połysk, podtytuł, pająk na nitce, nietoperz, pajęczyny.

**Kod:**
- `core/pixelArt.ts`: `pixelDisc`, `pixelRing` (tarcza i korona zaćmienia);
- `config/splashConfig.ts`: przepisany — `SPLASH_TITLE_LINES`, wieża, zniszczenie, pęknięcia, pożary, popiół, odłamki, nowa oś czasu;
- `systems/splashTimeline.ts`: `splashFrame` (wyłanianie, korona, linie napisu, błysk, żar pęknięć, oczy);
- `scenes/SplashScene.ts`: przepisana; odłamki i pył korzystają ze `stepParticle` z kroku 35.

**Testy:** `splashTimeline.test.ts` (14): dwie linie i ich miejsce na ekranie, wyłanianie, korona przed napisem, kolejność i odbicie, cięższe DOWN, żar pęknięć, oczy, zapas przed wygaszeniem, przejście do gry; `pixelArt.test.ts`: koło i pierścień.

**Weryfikacja:** `npm run build`; przeglądarka — zrzuty uderzenia DOWN (odpadające kamienie) i stanu końcowego, potem aktywne `GameScene`, brak błędów w konsoli.

**Ocena właściciela po wdrożeniu:** `#ocena` `#ekran-startowy` „tak jest znacznie lepiej!!!” — motyw TOP / DOWN z samotną wieżą zaakceptowany; to kierunek dla kolejnych ekranów (mrok, koniec, popiół zamiast „arcade’owego” blasku).

---

## Krok 61 — Ekran śmierci w tonie TOP / DOWN: popiół zamiast krwi

**Decyzja właściciela:** `#decyzja` `#highscore` `#ekran-smierci`
- po akceptacji ekranu startowego (krok 60): „przerób w podobnym tonie ekran końcowy” i od razu wdróż.

**Co się zmieniło względem kroku 35:**
- POLEGŁEŚ ma lico z popiołu i kości jak TOP / DOWN (te same pasy kolorów) i żarzącą się krawędź egg-0;
- **rozkład to wypalanie, nie gnicie:** kawałek litery rozżarza się na 0,6 s (egg-0), potem odpada jako popiół; w ubytkach prześwituje czerń z żarem;
- zamiast kropli krwi z dolnych krawędzi liter **sypią się strużki popiołu** (wolniej spadają);
- uderzenie napisu wzbija **chmurę pyłu** zamiast krwi; błysk w kolorze kości (słabszy, 0,3);
- nad całą sceną **opada popiół** — jak na ekranie startowym;
- winieta czarna zamiast krwistej;
- w ozdobniku między wynikiem a tablicą **małe zaćmione słońce** (znak z ekranu startowego) zamiast czerwonych rombów;
- tablica: wiersz bieżącego runu w kolorze żaru (egg-2), reszta w kości.

**Bez zmian:** przyciemniona gra pod spodem (wrogowie dalej się ruszają), kolejność wejścia wyniku i wierszy, plan rozkładu (`planCrumble`, limit 30%), R — nowa wspinaczka.

**Kod:** `config/deathScreenConfig.ts` (paleta z ekranu startowego, `DEATH_EMBER_COLOR`, `DEATH_ASH_COLORS`, popiół, ozdobnik), `effects/DeathScreen.ts` (kolory, grawitacja cząstek per rodzaj, popiół nad sceną, zaćmienie w ozdobniku). Czysta logika i testy z kroku 35 bez zmian.

**Weryfikacja:** `npm run build`; przeglądarka (śmierć wymuszona przez `window.__game`) — zrzuty po 0,5 / 2,2 / 7 s: napis się wypala i osypuje, popiół opada, tablica czytelna; R startuje nowy run; brak błędów w konsoli. Wdrożone na GitHub Pages.

---

## Krok 62 — Ekran śmierci: napis ociekający krwią na plamie

**Ocena i decyzja właściciela:** `#ocena` `#decyzja` `#highscore` `#ekran-smierci`
- rozpadające się słowo (kroki 35 i 38) „nie podoba się zupełnie”; wersja na czerwonym tle „jakoś wyglądała”;
- napis ma raczej **ociekać krwią**, dookoła **plama**, całość **bardziej przyciemniona**.

**Co widać:**
- gra pod spodem przyciemniona do 80% (było 62%), krawędzie w winiecie zakrzepłej krwi; wrogowie dalej się ruszają, ale ledwo prześwitują;
- 0,25 s: **POLEGŁEŚ** uderza (skala 2,2 → 1), czerwony błysk, wstrząs, chmura kropel;
- w tej samej chwili za napisem **rozpryskuje się plama krwi**: zwarty eliptyczny rdzeń, nieregularny brzeg, oderwane krople i smugi rozbryzgu; brzeg ciemniejszy (blood-0), wnętrze blood-1 z połyskiem świeżej krwi;
- litery czerwone (od eye-2 do ciemnej krwi), z obrysem i wytłoczeniem w zakrzepłą krew — napis zostaje cały, **nie rozpada się**;
- **krew spływa z liter:** 13 strug z dolnych krawędzi, każda zaczyna w innej chwili (0,5–1,7 s), rośnie 1,5–4,5 s do 18–84 px i zwalnia; na czubku kropla; z pełnej strugi co 1,3–3,2 s odrywa się kropla i spada;
- wynik, czerwony ozdobnik, „NAJLEPSZE WSPINACZKI” i wiersze tablicy jak wcześniej, niżej (pod strugami); „R — NOWA WSPINACZKA” miga.

**Usunięte:** rozkład napisu (wypalanie, `planCrumble`, `splitIntoBlocks`), popiół, zaćmienie w ozdobniku.

**Kod:**
- `config/deathScreenConfig.ts`: paleta krwi (`blood0–2`), `DEATH_DRIPS`, `DEATH_SPLAT`, przyciemnienie 0,8, układ niżej;
- `systems/deathScreen.ts`: `deathFrame` (+ `splatScale`), `planDrips` (strugi: start, czas, długość, okres kropel), `dripLength`, `dropsReleased`, `planSplat` (plama w komórkach z tonem brzeg/wnętrze/połysk);
- `effects/DeathScreen.ts`: plama rysowana raz do tekstury, strugi w kontenerze napisu (skalują się z nim), krople.

**Testy (`deathScreen.test.ts`, 15):** litery; przyciemnienie 0,75–0,9; uderzenie i błysk; rozprysk plamy; kolejność tablicy; strugi deterministyczne, z dolnych krawędzi, w granicach configu, rosną i stają, krople dopiero z pełnej strugi; plama deterministyczna, szersza niż napis i w ekranie, brzeg = komórki z pustym sąsiadem, rozbryzg wokół; grawitacja.

**Weryfikacja:** `npm run build` (898 testów); przeglądarka (śmierć przez `window.__game`) — zrzuty po 0,6 / 2,5 / 7 s; R startuje nowy run; brak błędów w konsoli. Wdrożone na GitHub Pages.

---

## Krok 63 — Ekran śmierci w stylu Dark Souls / Castlevanii

**Ocena i decyzja właściciela:** `#ocena` `#decyzja` `#highscore` `#ekran-smierci`
- krew z kroku 62 „wygląda sztucznie”; ma być „mniej banalnie, a bardziej mrocznie — w stylu Castlevanii lub Dark Souls”.

**Kierunek:** cisza i ciężar zamiast efektów. Żadnej krwi, plamy, uderzenia, wstrząsu ani cząstek.

**Co widać (wszystko powoli, płynnie):**
- 0–1,5 s: gra **tonie w ciemności** do 85% (wrogowie dalej ruszają się pod spodem, ledwo widoczni), czarna winieta;
- 0,3–1,5 s: przez środek ekranu **czarny pas** na całą szerokość, rozmyty u góry i u dołu (jak „YOU DIED”);
- 0,6–2,2 s: **POLEGŁEŚ wyłania się** — przygaszona czerwień (eye-0 → ciemna krew), cienki czarny obrys, płytki cień, szeroko rozstawione litery; za nim ledwo widoczna ciemnoczerwona poświata;
- przez 5 s napis **bardzo wolno rośnie** (skala 1 → 1,1) i staje;
- 2,6 s: wynik w kolorze kości; gotycki ozdobnik — cienkie linie i mały krzyż; 3,0 s: wiersze tablicy wyłaniają się po kolei;
- 3,8 s: „R — NOWA WSPINACZKA” wolno pulsuje.

**Usunięte:** plama, strugi i krople krwi, uderzenie napisu, błysk, wstrząs (`planDrips`, `planSplat`, `dripLength`, `dropsReleased`).

**Kod:**
- `config/deathScreenConfig.ts`: nowa oś czasu (bez uderzeń), układ, pasy czerwieni;
- `systems/deathScreen.ts`: `deathFrame(t, rows)` — przyciemnienie, pas, napis (pojawianie i wzrost), wynik, wiersze po kolei, puls komunikatu; `stepParticle` zostaje (używa go ekran startowy);
- `effects/DeathScreen.ts`: przepisany — pas i poświata jako tekstury z gradientem, napis bez wytłoczenia, ozdobnik z krzyżem.

**Testy (`deathScreen.test.ts`, 8):** napis mieści się po urośnięciu; płynne przyciemnienie bez skoków, gra nie znika; napis wyłania się powoli (≥ 1 s); wzrost monotoniczny i staje; pas przed napisem; tablica po napisie, wiersze po kolei; puls komunikatu.

**Weryfikacja:** `npm run build`; przeglądarka (śmierć przez `window.__game`) — zrzuty po 1,5 / 3 / 7 s, brak błędów w konsoli. Wdrożone na GitHub Pages.

---

## Krok 64 — Ekran śmierci: czerwień spływająca przez litery

**Prośba właściciela:** `#decyzja` `#highscore` `#ekran-smierci`
- do ekranu z kroku 63: „animowany efekt w stylu spływającego w dół gradientu czerwieni wypełnienia liter”.

**Co widać:**
- lico liter POLEGŁEŚ to pasy czerwieni (od jasnej eye-1 przez eye-0 i blood-2 do zakrzepłej blood-1 i z powrotem), które **powoli i bez końca spływają w dół** (18 px/s) — jak krew przepływająca przez litery;
- rampa jest cykliczna, więc pętla nie ma szwu (cykl 64 px ≈ wysokość litery, ok. 3,6 s);
- kolor zmienia się skokowo, paskami po 2 px — pixel art bez rozmycia;
- obrys i cień liter zostają nieruchome; reszta ekranu bez zmian (pojawianie się, wolny wzrost, pas, tablica).

**Kod:**
- `config/deathScreenConfig.ts`: `DEATH_TITLE_FLOW` (rampa, wysokość tonu, pasek, prędkość) zamiast stałych pasów;
- `systems/deathScreen.ts`: `titleFlowIndex(y, t)` — ton rampy dla paska na wysokości `y` w chwili `t`;
- `effects/DeathScreen.ts`: lico przerysowywane co klatkę paskami po 2 px; obrys i cień w osobnej, statycznej grafice.

**Testy (+4):** indeks zawsze w rampie (także dla ujemnych przesunięć); wzór przesuwa się w dół; pętla bez szwu w przestrzeni i w czasie; w literze widać kilka tonów naraz.

**Weryfikacja:** `npm run build`; przeglądarka — dwa zrzuty w odstępie 1 s pokazują jasny pas przesunięty w dół; brak błędów w konsoli. Wdrożone na GitHub Pages.

---

## Krok 65 — Ekran śmierci: spływanie osobno dla grup liter

**Ocena i prośba właściciela:** `#ocena` `#ekran-smierci`
- spływająca czerwień z kroku 64: „o coś takiego mi chodziło”;
- prośba o podgląd: spływanie rozdzielone dla grup 2–3 liter, „by bardziej zaimitować tempo spływania w różnych miejscach”.

**Wariant:**
- POLEGŁEŚ w trzech grupach: **PO** (13 px/s), **LEG** (24 px/s), **ŁEŚ** (17 px/s), każda z innym przesunięciem startowym (0 / 27 / 46 px) — fale krwi nie idą równo przez napis;
- grupy, tempa i przesunięcia w `DEATH_TITLE_FLOW.groups` (`config/deathScreenConfig.ts`).

**Kod:** `DeathFlowGroup`, `flowGroupOf(letter)` i parametry tempa/przesunięcia w `titleFlowIndex` (`systems/deathScreen.ts`); `DeathScreen.drawTitleFill` wybiera grupę po indeksie litery.

**Testy (+3):** grupy pokrywają napis po 2–3 litery; litery trafiają do właściwych grup; grupy mają różne tempo i po chwili inny wzór.

**Weryfikacja:** `npm run build`; animacja nagrana z gry (czas ekranu ustawiany klatka po klatce co 70 ms) — GIF na kanwie projektu.

**Status:** właściciel zaakceptował wariant („wdrażaj na pages”) `#decyzja` — wdrożony na GitHub Pages.

---

## Krok 66 — Ekran śmierci: szerszy czarny pas

**Prośba właściciela:** `#decyzja` `#highscore` `#ekran-smierci`
- przyciemniony pas za napisem rozszerzyć w górę **tuż do dolnego końca HUD-u** i **o połowę w stronę tablicy rekordów**.

**Zmiana:**
- pełna czerń zaczyna się na y = 128 (koniec listy przedmiotów w HUD), nad nią tylko 12 px rozmycia;
- dół pasa 271 → 346 px (o połowę dawnej wysokości 150 px), z 46 px rozmycia — pas obejmuje teraz także wynik i ozdobnik;
- napis i tablica bez zmian.

**Kod:** `DEATH_LAYOUT.band` = `top`, `bottom`, `fadeTopPx`, `fadeBottomPx` zamiast środka i wysokości; tekstura pasa z osobnym rozmyciem góry i dołu.

**Testy (+2):** pełna czerń od dołu HUD-u i obejmuje napis po urośnięciu; dół pasa 346 px, poniżej wyniku.

**Weryfikacja:** `npm run build`; zrzut z przeglądarki po 7 s. Wdrożone na GitHub Pages.

**Uwaga:** gdy lista przedmiotów w HUD zawinie się do drugiej linii (wiele przedmiotów), jej dół zejdzie pod 128 px i wejdzie w rozmycie pasa — rozwiązane w kroku 67 (ikony w jednym rzędzie, pas od y = 147 po scaleniu).

---

## Krok 67 — HUD: przedmioty jako ikony

**Decyzja właściciela:** `#decyzja` `#hud`
- z dwóch makiet na kanwie (A: ikony pod złotem, B: pasek na dole) wybrany **wariant A**;
- przy zdobyciu przedmiotu pokazywać jego **nazwę i efekt mniejszą złotą czcionką**; od razu wdrożyć.

**Co widać:**
- zamiast tekstowej listy przedmiotów — rząd slotów 28 px pod złotem (y = 114–142): ikona z atlasu łupów (16 px, 1:1), ramka **kości** dla przedmiotów bazowych i **złota** dla rzadszych z efektem broni, licznik kopii ×2, ×3 w rogu;
- slot na każdy rodzaj przedmiotu (najwyżej 12, kolejność zdobywania);
- po zdobyciu przedmiotu (podniesienie, kapliczka, nagroda za bossa) pod ikonami przez 3 s: „Nazwa — efekt” (12 px, złoto #f5c542), wygasa w ostatnich 0,8 s;
- duży komunikat na środku ekranu zostaje dla innych zdarzeń (modyfikator piętra, kraty areny) — przedmioty już go nie używają;
- pas na ekranie śmierci zaczyna się teraz tuż pod rzędem ikon (pełna czerń od y = 142).

**Kod:**
- `core/types.ts`: `HudItem.frame`, `HudItem.rare`, `HudItemNotice`, `HudData.itemNotice`;
- `GameScene`: klatka ikony (`itemFrames`), `rare` = `ItemKind.Effect`, `showItemNotice` zamiast toastu przy przedmiotach;
- `HudScene`: sloty (ramka, ikona, licznik) budowane raz, przerysowywane tylko przy zmianie listy; podpis pod ikonami;
- `config/deathScreenConfig.ts`: góra pasa 116 → 130.

**Testy:** pas ekranu śmierci zaczyna się na dole rzędu ikon (142). Ikony korzystają z klatek sprawdzanych w `tests/assets/loot.test.ts`.

**Weryfikacja:** `npm run build` (900 testów); przeglądarka — 12 przedmiotów przez `window.__game` (8 rodzajów, liczniki ×2/×3), podpis „Kołczan — +1 ładunek strzału”, ekran śmierci z pasem pod ikonami; brak błędów w konsoli. Wdrożone na GitHub Pages.

---

## Scalenie z main po krokach 59–67 (dwa razy) `#ekran-startowy` `#ekran-smierci` `#hud`

**Problem:** kroki ekranu startowego, ekranu śmierci i HUD-u z tej sesji powstawały na gałęzi `claude/beautiful-knuth-7datv1` równolegle z `main` (kroki 36–50a: Czarodziejka, Piekło, elity, pętla wieży, zasadzki). Wdrożenie z `main` nadpisało `gh-pages` wersją bez nich.

**Co zrobiono:**
- `main` scalony z gałęzią; kroki tej gałęzi 36–44 **przenumerowane na 51–59** (numery 36–50a są zajęte przez `main`);
- `SplashScene`: przejście do gry przez `startFirstFloor` z `main` (ekran wyboru bohatera);
- `DeathScreen` (wersja Dark Souls ze spływającą czerwienią) przejął z `main` wspólną listę wyników: pole na imię po pierwszej śmierci, imiona w wierszach, nagłówek zależny od źródła (lokalna / łączenie / wszyscy gracze / run testowy), „C — ZMIANA BOHATERA”; podczas wpisywania imienia komunikat o nowej wspinaczce ukryty;
- `HudScene`: ikony przedmiotów (krok 67) razem z paskiem promienia Czarodziejki, podpowiedzią zależną od bohatera i złotem w runie testowym;
- pasek promienia przesunął HUD o 5 px w dół — rząd ikon kończy się na y = 147, więc pas ekranu śmierci zaczyna się od 147.

**Weryfikacja:** `npm run build`; przeglądarka (ekran startowy → wybór bohatera, ikony w HUD, śmierć z polem na imię). Wdrożone na GitHub Pages.

---
## Drugie scalenie z main (17.10) `#ekran-startowy` `#ekran-smierci` `#hud`

**Problem (zgłoszenie właściciela):** na Pages znowu był stary ekran startowy i tekst zamiast ikon. Inna sesja wdrożyła 16.10 grę z `main` (kroki 51–58 tam: gniazdo pająków, zapowiedź bossa, diagnostyka) — `main` nadal nie miał zmian z tej gałęzi, więc wdrożenie je nadpisało.

**Co zrobiono:** `main` scalony ponownie; kroki tej gałęzi przenumerowane drugi raz — teraz **59–67** (51–58 zajął `main`); w `GameScene` zostaje notatka diagnostyczna kapliczki z `main` (`diag.note`) i podpis przedmiotu pod ikonami. Wdrożone na GitHub Pages.

**Na przyszłość:** dopóki ta gałąź nie trafi do `main`, każde wdrożenie z `main` cofnie ekran startowy, ekran śmierci i ikony w HUD.

---


## Krok 59 — Przegląd bezpieczeństwa repozytorium i workera `#decyzja` `#bezpieczenstwo`

**Przegląd (repozytorium jest publiczne):** w repo nie ma haseł, kluczy ani prywatnego e-maila; `REPORTS_TOKEN` jest tylko u właściciela. Publiczne i niegroźne: adres workera, `database_id` D1, nazwa konta.

**Zmiany**
- `.env.production` wyszedł z gita (wpis w `.gitignore`); wzór w `.env.production.example`. Po świeżym klonie trzeba skopiować wzór do `.env.production`, inaczej build nie zna adresu workera i gra używa tylko listy lokalnej.
- Pliki `__pycache__`/`*.pyc` usunięte z gita, dopisane do `.gitignore` (razem z `.env.local`, `.dev.vars`, `.wrangler/`).
- Worker: skrót IP z sekretną solą `IP_SALT` (`npx wrangler secret put IP_SALT`). Wcześniej sól była w publicznym kodzie, więc skróty z bazy dało się odwrócić dla każdego IPv4. Bez sekretu worker działa jak dawniej. Po ustawieniu soli liczniki limitów zaczynają od zera (bez szkody).

- Globalny dobowy bezpiecznik dla `/scores`: najwyżej 500 wpisów na dobę łącznie (503 + `Retry-After`), obok limitu 10 wpisów/10 min z jednego IP; chroni darmowy limit zapisów D1 wspólny z `/reports`. Dwa testy w `tests/worker/index.test.ts`. Gra przy 503 zachowuje się jak przy każdym błędzie sieci: wynik czeka w kolejce wysyłki (`SharedHighscores.flushOutbox`) i idzie przy następnej próbie.

**Uwaga:** sprawdzenie `Origin` chroni tylko przed przeglądarkami, skrypt może je podać sam.

**Testy:** 1191 przechodzi. **Wdrożenie workera wykonane** (sekret `IP_SALT` ustawiony, `wrangler deploy`; sprawdzone na żywo: `GET /scores` 200, `GET /reports` bez tokena 404, `POST /scores` bez `Origin` 403).

## Krok 68 — Minimapa `#hud` `#decyzja`

**Prośba właściciela:** dodać minimapę.

**Co widać:**
- w prawym górnym rogu HUD: mapa piętra z **mgłą wojny** — odkrywa się to, do czego gracz dojdzie po podłodze w promieniu 6 kafli (plus sąsiadujące ściany), więc mapa nie zdradza pokoi za murem;
- znaczniki: zielony migający punkt — gracz, złoty — schody, czerwony — arena bossa (oba dopiero po odkryciu kafla; czerwony znika po pokonaniu bossa);
- ukryta komnata (krok 46) nie pojawia się na mapie: minimapa używa piętra w przebraniu muru;
- 3 px na kafel; tło półprzezroczyste.

**Kod:** `systems/Minimap.ts` (czysty `MinimapExplorer`: odkrywanie BFS-em po podłodze, licznik `version`), `config/minimapConfig.ts` (promień, rozmiar, kolory), `HudData.minimap` (`MinimapHudData`), `GameScene.minimapData()`, `HudScene.drawMinimap()` (tło i kafle przerysowywane tylko przy zmianie `version`, znaczniki co klatkę).

**Testy (+5, `tests/systems/minimap.test.ts`):** pusta mgła na starcie, promień odkrywania, osiągalność odkrytej podłogi i ściany tylko przy podłodze, wersja rośnie tylko przy zmianie, pozycje poza mapą ignorowane.

**Weryfikacja:** `npm run build`.

**Do oceny w testach właściciela:** rozmiar (3 px/kafel), promień odkrywania (6), czy chcemy klawisz do powiększenia/ukrycia mapy.

---

## Krok 69 — Wampiryczni i strzelcy-elity, wdrożenie minimapy `#elity` `#hud` `#ocena`

**Zgłoszenie właściciela:** minimapy nie widać (na Pages była jeszcze wersja bez niej); wampiryczne potwory wydają się za mocne; strzelcy (Kitery) nie mogą mieć cechy Tarczownika.

**Wampiryczny `#elity` `#ocena`:**
- przyczyna: `vampiric.lifesteal` było **2**, czyli elita leczyła się o 200% zadanych obrażeń (komentarz w kodzie mówił o „ułamku”), przy 2,5× HP i 1,3× obrażeń każde trafienie wyleczało ją o więcej, niż jej zadało;
- teraz **0,5** (połowa zadanych obrażeń, co najmniej 1). Obrażenia ciosów elity (1,3×) bez zmian — do oceny, czy to wystarczy.

**Strzelcy bez Tarczownika `#decyzja` `#elity`:**
- pierwsza wersja (nietoperz jako „latający”) była błędnie zrozumiana — właściciel miał na myśli **jednostki strzelające, czyli Kitery**;
- Tarczownik ma teraz `types: [Rusher]` w `config/eliteConfig.ts` (istniejący mechanizm `EliteAffixDefinition.types`); Kitery losują z 4 pozostałych cech (Szybki, Wampiryczny, Wybuchowy, Ognisty); dodatkowa obsługa „latających” usunięta.

**Testy (+2):** pełna czerń od dołu HUD-u i obejmuje napis po urośnięciu; dół pasa 346 px, poniżej wyniku.

**Weryfikacja:** `npm run build`; zrzut z przeglądarki po 7 s. Wdrożone na GitHub Pages.

**Uwaga:** gdy lista przedmiotów w HUD zawinie się do drugiej linii (wiele przedmiotów), jej dół zejdzie pod 128 px i wejdzie w rozmycie pasa — rozwiązane w kroku 67 (ikony w jednym rzędzie, pas od y = 147 po scaleniu).

---

## Krok 67 — HUD: przedmioty jako ikony

**Decyzja właściciela:** `#decyzja` `#hud`
- z dwóch makiet na kanwie (A: ikony pod złotem, B: pasek na dole) wybrany **wariant A**;
- przy zdobyciu przedmiotu pokazywać jego **nazwę i efekt mniejszą złotą czcionką**; od razu wdrożyć.

**Co widać:**
- zamiast tekstowej listy przedmiotów — rząd slotów 28 px pod złotem (y = 114–142): ikona z atlasu łupów (16 px, 1:1), ramka **kości** dla przedmiotów bazowych i **złota** dla rzadszych z efektem broni, licznik kopii ×2, ×3 w rogu;
- slot na każdy rodzaj przedmiotu (najwyżej 12, kolejność zdobywania);
- po zdobyciu przedmiotu (podniesienie, kapliczka, nagroda za bossa) pod ikonami przez 3 s: „Nazwa — efekt” (12 px, złoto #f5c542), wygasa w ostatnich 0,8 s;
- duży komunikat na środku ekranu zostaje dla innych zdarzeń (modyfikator piętra, kraty areny) — przedmioty już go nie używają;
- pas na ekranie śmierci zaczyna się teraz tuż pod rzędem ikon (pełna czerń od y = 142).

**Kod:**
- `core/types.ts`: `HudItem.frame`, `HudItem.rare`, `HudItemNotice`, `HudData.itemNotice`;
- `GameScene`: klatka ikony (`itemFrames`), `rare` = `ItemKind.Effect`, `showItemNotice` zamiast toastu przy przedmiotach;
- `HudScene`: sloty (ramka, ikona, licznik) budowane raz, przerysowywane tylko przy zmianie listy; podpis pod ikonami;
- `config/deathScreenConfig.ts`: góra pasa 116 → 130.

**Testy:** pas ekranu śmierci zaczyna się na dole rzędu ikon (142). Ikony korzystają z klatek sprawdzanych w `tests/assets/loot.test.ts`.

**Weryfikacja:** `npm run build` (900 testów); przeglądarka — 12 przedmiotów przez `window.__game` (8 rodzajów, liczniki ×2/×3), podpis „Kołczan — +1 ładunek strzału”, ekran śmierci z pasem pod ikonami; brak błędów w konsoli. Wdrożone na GitHub Pages.

---

## Scalenie z main po krokach 59–67 (dwa razy) `#ekran-startowy` `#ekran-smierci` `#hud`

**Problem:** kroki ekranu startowego, ekranu śmierci i HUD-u z tej sesji powstawały na gałęzi `claude/beautiful-knuth-7datv1` równolegle z `main` (kroki 36–50a: Czarodziejka, Piekło, elity, pętla wieży, zasadzki). Wdrożenie z `main` nadpisało `gh-pages` wersją bez nich.

**Co zrobiono:**
- `main` scalony z gałęzią; kroki tej gałęzi 36–44 **przenumerowane na 51–59** (numery 36–50a są zajęte przez `main`);
- `SplashScene`: przejście do gry przez `startFirstFloor` z `main` (ekran wyboru bohatera);
- `DeathScreen` (wersja Dark Souls ze spływającą czerwienią) przejął z `main` wspólną listę wyników: pole na imię po pierwszej śmierci, imiona w wierszach, nagłówek zależny od źródła (lokalna / łączenie / wszyscy gracze / run testowy), „C — ZMIANA BOHATERA”; podczas wpisywania imienia komunikat o nowej wspinaczce ukryty;
- `HudScene`: ikony przedmiotów (krok 67) razem z paskiem promienia Czarodziejki, podpowiedzią zależną od bohatera i złotem w runie testowym;
- pasek promienia przesunął HUD o 5 px w dół — rząd ikon kończy się na y = 147, więc pas ekranu śmierci zaczyna się od 147.

**Weryfikacja:** `npm run build`; przeglądarka (ekran startowy → wybór bohatera, ikony w HUD, śmierć z polem na imię). Wdrożone na GitHub Pages.

---
## Drugie scalenie z main (17.10) `#ekran-startowy` `#ekran-smierci` `#hud`

**Problem (zgłoszenie właściciela):** na Pages znowu był stary ekran startowy i tekst zamiast ikon. Inna sesja wdrożyła 16.10 grę z `main` (kroki 51–58 tam: gniazdo pająków, zapowiedź bossa, diagnostyka) — `main` nadal nie miał zmian z tej gałęzi, więc wdrożenie je nadpisało.

**Co zrobiono:** `main` scalony ponownie; kroki tej gałęzi przenumerowane drugi raz — teraz **59–67** (51–58 zajął `main`); w `GameScene` zostaje notatka diagnostyczna kapliczki z `main` (`diag.note`) i podpis przedmiotu pod ikonami. Wdrożone na GitHub Pages.

**Na przyszłość:** dopóki ta gałąź nie trafi do `main`, każde wdrożenie z `main` cofnie ekran startowy, ekran śmierci i ikony w HUD.

---


## Krok 59 — Przegląd bezpieczeństwa repozytorium i workera `#decyzja` `#bezpieczenstwo`

**Przegląd (repozytorium jest publiczne):** w repo nie ma haseł, kluczy ani prywatnego e-maila; `REPORTS_TOKEN` jest tylko u właściciela. Publiczne i niegroźne: adres workera, `database_id` D1, nazwa konta.

**Zmiany**
- `.env.production` wyszedł z gita (wpis w `.gitignore`); wzór w `.env.production.example`. Po świeżym klonie trzeba skopiować wzór do `.env.production`, inaczej build nie zna adresu workera i gra używa tylko listy lokalnej.
- Pliki `__pycache__`/`*.pyc` usunięte z gita, dopisane do `.gitignore` (razem z `.env.local`, `.dev.vars`, `.wrangler/`).
- Worker: skrót IP z sekretną solą `IP_SALT` (`npx wrangler secret put IP_SALT`). Wcześniej sól była w publicznym kodzie, więc skróty z bazy dało się odwrócić dla każdego IPv4. Bez sekretu worker działa jak dawniej. Po ustawieniu soli liczniki limitów zaczynają od zera (bez szkody).

- Globalny dobowy bezpiecznik dla `/scores`: najwyżej 500 wpisów na dobę łącznie (503 + `Retry-After`), obok limitu 10 wpisów/10 min z jednego IP; chroni darmowy limit zapisów D1 wspólny z `/reports`. Dwa testy w `tests/worker/index.test.ts`. Gra przy 503 zachowuje się jak przy każdym błędzie sieci: wynik czeka w kolejce wysyłki (`SharedHighscores.flushOutbox`) i idzie przy następnej próbie.

**Uwaga:** sprawdzenie `Origin` chroni tylko przed przeglądarkami, skrypt może je podać sam.

**Testy:** 1191 przechodzi. **Wdrożenie workera wykonane** (sekret `IP_SALT` ustawiony, `wrangler deploy`; sprawdzone na żywo: `GET /scores` 200, `GET /reports` bez tokena 404, `POST /scores` bez `Origin` 403).

## Krok 68 — Minimapa `#hud` `#decyzja`

**Prośba właściciela:** dodać minimapę.

**Co widać:**
- w prawym górnym rogu HUD: mapa piętra z **mgłą wojny** — odkrywa się to, do czego gracz dojdzie po podłodze w promieniu 6 kafli (plus sąsiadujące ściany), więc mapa nie zdradza pokoi za murem;
- znaczniki: zielony migający punkt — gracz, złoty — schody, czerwony — arena bossa (oba dopiero po odkryciu kafla; czerwony znika po pokonaniu bossa);
- ukryta komnata (krok 46) nie pojawia się na mapie: minimapa używa piętra w przebraniu muru;
- 3 px na kafel; tło półprzezroczyste.

**Kod:** `systems/Minimap.ts` (czysty `MinimapExplorer`: odkrywanie BFS-em po podłodze, licznik `version`), `config/minimapConfig.ts` (promień, rozmiar, kolory), `HudData.minimap` (`MinimapHudData`), `GameScene.minimapData()`, `HudScene.drawMinimap()` (tło i kafle przerysowywane tylko przy zmianie `version`, znaczniki co klatkę).

**Testy (+5, `tests/systems/minimap.test.ts`):** pusta mgła na starcie, promień odkrywania, osiągalność odkrytej podłogi i ściany tylko przy podłodze, wersja rośnie tylko przy zmianie, pozycje poza mapą ignorowane.

**Weryfikacja:** `npm run build`.

**Do oceny w testach właściciela:** rozmiar (3 px/kafel), promień odkrywania (6), czy chcemy klawisz do powiększenia/ukrycia mapy.

---

## Krok 69 — Wampiryczni i strzelcy-elity, wdrożenie minimapy `#elity` `#hud` `#ocena`

**Zgłoszenie właściciela:** minimapy nie widać (na Pages była jeszcze wersja bez niej); wampiryczne potwory wydają się za mocne; strzelcy (Kitery) nie mogą mieć cechy Tarczownika.

**Wampiryczny `#elity` `#ocena`:**
- przyczyna: `vampiric.lifesteal` było **2**, czyli elita leczyła się o 200% zadanych obrażeń (komentarz w kodzie mówił o „ułamku”), przy 2,5× HP i 1,3× obrażeń każde trafienie wyleczało ją o więcej, niż jej zadało;
- teraz **0,5** (połowa zadanych obrażeń, co najmniej 1). Obrażenia ciosów elity (1,3×) bez zmian — do oceny, czy to wystarczy.

**Latające moby bez Tarczownika `#decyzja` `#elity`:**
- `EnemyVariantDefinition.flying` (na razie nietoperz), `EliteAffixDefinition.groundedOnly` (Tarczownik), `RoomSpawn.flying`; `availableAffixes`/`rollElites` pomijają takie cechy dla latających;
- `GameScene` oznacza spawny z wariantu biomu.

**Testy (+2):** Kiter nigdy nie dostaje Tarczownika (50 seedów), lifesteal ≤ 1.

**Wdrożenie:** minimapa (krok 68) i ten krok idą na GitHub Pages z tej gałęzi (zawiera `main` po scaleniu z kroków 51–58).

---

## Krok 70 — Ekran pauzy `#decyzja` `#hud`

**Decyzja właściciela:** `#decyzja` pauza ma być (wcześniej jej nie było, a nie była to świadoma decyzja), **dostępna zawsze** i **uruchamiana automatycznie po utracie fokusu**.

**Co widać:**
- **Esc albo P** wstrzymuje grę (także w walce z bossem); ten sam klawisz, kliknięcie myszą lub drugi z klawiszy wznawia. Ekran: przyciemnienie, „PAUZA”, powód (ręczna / utrata fokusu), lista sterowania;
- **auto-pauza:** gdy okno traci fokus (`blur`) albo karta zostaje ukryta (`hidden`), gra staje na pauzie; po powrocie trzeba ją świadomie wznowić;
- pauza nie włącza się na ekranie śmierci (tam wpisuje się imię — litera P!), podczas przejścia między piętrami ani przy wyborze nagrody za bossa;
- wznowienie kliknięciem następuje po **puszczeniu** przycisku, więc kliknięcie wracające do okna nie staje się atakiem; po wznowieniu klawisze są resetowane (puszczone w pauzie nie „zostają wciśnięte”).

**Pułapka: czas gry.** `scene.pause()` zatrzymuje scenę, ale zegar Phasera płynie dalej — po wznowieniu wszystkie czasy odnowienia, zamachy bossów i komunikaty uznałyby, że minęły (pauza = darmowe odnowienie). Rozwiązanie: `systems/PauseClock.ts` — `main.ts` owija `game.step`, a zegar przekazuje scenom czas „zamrożony” na pauzie i ciągnięty dalej od miejsca zatrzymania po wznowieniu. Dziennik diagnostyczny widzi surowy czas (owija zewnętrznie). Nagroda za bossa (krok 9) zostaje bez zmian — ma tweeny, którym zamrożony czas by zaszkodził, a trwa krótko.

**Auto-pauza a narzędzia:** w trybie dev (panel narzędzi zabiera fokus, a `game.step()` ręczny przy wstrzymanej scenie nic by nie dał) i dla bota (`navigator.webdriver`, `npm run smoke`) jest **domyślnie wyłączona**; `?autopause=1` włącza ją zawsze, `?autopause=0` wyłącza zawsze.

**Kod:** `config/pauseConfig.ts` (klawisze, teksty, parametr adresu), `systems/PauseClock.ts` (czysty `PauseClock`, `autoPauseEnabled`), `scenes/PauseScene.ts` (nakładka, bez tweenów), `GameScene.setupPause/pauseGame/resumeGame`, `main.ts` (zegar w `game.registry`), `SceneKey.Pause`. Zdarzenie `pause` w diagnostyce.

**Testy (+6, `tests/systems/pauseClock.test.ts`):** czas stoi w pauzie i płynie od miejsca zatrzymania, sumowanie kolejnych pauz, podwójne begin/end, polityka auto-pauzy.

**Do oceny w testach właściciela:** czy auto-pauza po utracie fokusu nie przeszkadza (np. przy klikaniu poza oknem), czy pokazać na pauzie powiększoną minimapę.

---

## Krok 71 — Wzmocnienie bossów: Król Pająków `#decyzja` `#grzybnia` `#boss`

Prośba właściciela: wzmocnić bossów, zaczynając od drugiego pająka (Król Pająków, piętro 3) — dodatkowy cios albo większa prędkość. Zrobione **oba** (tylko Król; reszta czeka na ocenę):
- **Tupnięcie** (`slam`, mechanika Slam): fala dookoła Króla, promień 90, telegraf 850 ms, obrażenia 16 — czwarty cios w wzorze (worek losowej kolejności: każdy atak raz na rundę). Animacja „stab” jak przy pozostałych ciosach.
- **Chód** 55 → 66, do tego **sprint** z daleka (120 px/s od 130 px; gracz ma 200, więc nadal da się uciec).
- Testy: `tests/ai/SpiderKing.test.ts` (wzór 4 ciosów, tupnięcie, skalowanie, prędkości). `npm run build` zielony.
- **Skrót `?boss=1`** (narzędzie dev, działa też na Pages jako run testowy): gracz startuje w arenie bossa piętra, 2 kafle od lewej ściany. Np. `?seed=7&floor=3&boss=1` = od razu walka z Królem. Parametr działa tylko na pierwsze piętro runu (`FloorSceneData.atBoss`). Test w `tests/systems/startOverrides.test.ts`; sprawdzone w przeglądarce.
- Kolejni kandydaci do wzmocnienia (po ocenie Króla): Grzybowy Pożeracz, Strażnik Bram, Kat Otchłani, a także Matka Pająków i Strażnik Piętra.

## Krok 72 — Wzmocnienie bossów: Grzybowy Pożeracz `#decyzja` `#cmentarzysko` `#boss`

Ciąg dalszy prośby z kroku 71, kolejny boss (piętro 4). Tak samo jak u Króla Pająków, **oba** wzmocnienia:
- **Zgniecenie** (`slam`, mechanika Slam): fala dookoła Pożeracza, promień 88, telegraf 850 ms, obrażenia 18; czwarty cios w wzorze, animacja „smash”.
- **Chód** 60 → 70, **sprint** 135 → 150 (gracz 200).
- Testy: `tests/ai/FungalDevourer.test.ts`; `npm run build` zielony. Test w przeglądarce: `?seed=7&floor=4&boss=1`.
- Dalej: Strażnik Bram, Kat Otchłani, Matka Pająków, Strażnik Piętra.

## Krok 73 — Wzmocnienie bossów: Strażnik Bram `#decyzja` `#piekło` `#boss`

Kolejny boss z prośby z kroku 71 (piętro 5). Oba wzmocnienia:
- **Skok** (`leap`, mechanika skoku Pożeracza): doskok na miejsce gracza z czerwoną strefą lądowania (promień 50, telegraf 700 ms, lot 420 ms, obrażenia 18), po lądowaniu 700 ms okna na kontrę; trzeci cios w wzorze (obok łańcucha i uderzenia tarczą). Karze kitowanie z dystansu, bez animacji (przysiad jak u Pożeracza).
- **Chód** 62 → 72 i **sprint** 140 z odległości 150 px (gracz 200).
- Testy: `tests/ai/GateWarden.test.ts`; test w przeglądarce: `?seed=7&floor=5&boss=1`.
- Dalej: Kat Otchłani, Matka Pająków, Strażnik Piętra.

## Krok 74 — Strażnik Bram: tarcza z wytrzymałością `#ocena` `#decyzja` `#piekło` `#boss`

`#ocena` właściciela: walka ze Strażnikiem Bram sprowadza się do krążenia dookoła i szukania luki w tarczy.
- **Rozwiązanie (moje, do oceny):** tarcza dostała **wytrzymałość** (`shield.guard`: `hp: 90`, `breakMs: 3500`). Ciosy wręcz w tarczę z przodu zbijają ją pełnymi obrażeniami (boss nadal dostaje `frontMeleeMultiplier` ×0,5); po wyzerowaniu tarcza **pęka na 3,5 s** — łuk znika, boss przyjmuje pełne obrażenia z każdej strony, pociski i promień go trafiają. Potem tarcza wraca z pełną wytrzymałością.
- Łuk tarczy blednie i cienieje w miarę zużycia (czytelność bez dodatkowego paska); pęknięcie = błysk i wstrząs.
- Obejście bossa zostaje opcją (cios w plecy = pełne obrażenia), ale nie jest konieczne.
- **Kat Otchłani** nie ma `guard` (tarcza niezniszczalna jak dotąd) — czeka na decyzję właściciela, czy też zmienić.
- Czysta logika: `ShieldGuard` w `systems/Shield.ts`; testy w `tests/ai/GateWarden.test.ts`. Do strojenia: `guard.hp`, `breakMs`.
- Test: `?seed=7&floor=5&boss=1`.

## Krok 75 — Schody przy krawędzi areny `#decyzja` `#schody`

Prośba właściciela: zmiana rozmieszczenia schodów; wybrana opcja — **przy krawędzi areny** (zamiast pośrodku, pod bossem).
- Schody 2×2 stoją teraz w **narożniku areny najdalszym od wejść** (`planStairs` w `dungeon/stairs.ts`; wejścia = także przejście do ukrytej komnaty), odsunięte od ścian o 1 kafel (`STAIRS_WALL_INSET`). Narożnik przy samych drzwiach odpada; remis rozstrzyga kolejność NW, NE, SE, SW. Deterministyczne (bez RNG).
- **Boss** staje i budzi się w środku areny (`arenaCenter`), nie na schodach; punkt odniesienia skoku (clamp lądowania) też jest środkiem areny. `stairsCenter` usunięte.
- Planery (kokony spiżarni, tron, naklejki, rekwizyty) pomijają schody, bo wybierają tylko kafle podłogi, a schody to `StairsLocked`.
- Testy: `tests/dungeon/stairs.test.ts` (planStairs, arenaCenter), `tests/dungeon/DungeonGenerator.test.ts` (narożnik, odstęp od wejść) — dotychczasowy test „schody wyśrodkowane” zastąpiony. `npm run build` zielony; sprawdzone w przeglądarce (piętra 3, 4, 6 bez błędów).
- Do oceny: czy narożnik (a nie np. środek ściany) wygląda dobrze i czy po walce nie jest za daleko od gracza.

## Krok 76 — Wzmocnienie bossów: Kat Otchłani `#decyzja` `#piekło` `#boss`

Kolejny boss z prośby z kroku 71 (piętro 6):
- **Skok** (`leap`): doskok na miejsce gracza, strefa promień 54, telegraf 700 ms, lot 420 ms, obrażenia 20, 700 ms okna na kontrę; czwarty cios w wzorze (obok oddechu palenisk, łańcucha i uderzenia tarczą; hak nadal poza wzorem).
- **Chód** 66 → 76, **sprint** 145 od 150 px (gracz 200).
- Tarcza Kata zostaje niezniszczalna (bez `guard` z kroku 74) — czeka na decyzję właściciela.
- Testy: `tests/ai/GateWarden.test.ts`; test w przeglądarce: `?seed=7&floor=6&boss=1`.
- Dalej: Matka Pająków, Strażnik Piętra.

## Krok 77 — Wzmocnienie bossów: Matka Pająków `#decyzja` `#pajecze-leze` `#boss`

Kolejny boss z prośby z kroku 71 (piętro 2):
- **Tupnięcie** (`slam`): fala dookoła Matki, promień 84, telegraf 800 ms, obrażenia 14; czwarty cios w wzorze (obok wylęgu, sieci i skoku), bez osobnej animacji.
- **Chód** 70 → 80, **sprint** 150 → 165 (nadal wolniejszy od gracza, 200, i szybszy od gracza spowolnionego siecią, 100 — test balansu).
- Testy: `tests/ai/SpiderQueen.test.ts` (wzór 4 ciosów, skalowanie tupnięcia, prędkości); test w przeglądarce: `?seed=3&floor=2&boss=1`.
- Dalej: Strażnik Piętra (piętro 1 i 7+).

## Krok 78 — Wzmocnienie bossów: Strażnik Piętra `#decyzja` `#boss`

Ostatni boss z prośby z kroku 71 (piętro 1 oraz piętra bez własnego bossa, np. 7):
- **Skok** (`leap`): doskok na miejsce gracza, strefa promień 56, telegraf 750 ms, lot 450 ms, obrażenia 16, 700 ms okna na kontrę; czwarty cios w wzorze (obok uderzenia, pierścienia pocisków i ostrzału stref).
- **Chód** 55 → 65, **sprint** 130 od 160 px (gracz 200). Strażnik pierwszego piętra jest wciąż najłagodniejszy z bossów (nauka gry).
- Testy: `tests/ai/attackPattern.test.ts`, `tests/ai/BossBrain.test.ts` (długość rundy ze wzoru zamiast stałej 3); test w przeglądarce: `?seed=7&floor=1&boss=1`.
- **Prośba „wzmocnij bossów” zrobiona dla wszystkich sześciu** (kroki 71–78; tarcza Strażnika Bram z wytrzymałością w kroku 74, tarcza Kata bez zmian). Do oceny właściciela w testach; nie łagodzimy bez sygnału.

## Krok 79 — Kat Otchłani: pękająca tarcza `#ocena` `#decyzja` `#piekło` `#boss`

Decyzja właściciela: tarcza Kata ma działać jak u Strażnika Bram (krok 74).
- `ABYSS_EXECUTIONER.shield.guard`: `hp: 110`, `breakMs: 3500` (Kat ma więcej HP niż Strażnik, więc nieco wytrzymalsza tarcza). Ciosy wręcz w tarczę ją zbijają, po wyzerowaniu pęka na 3,5 s i Kat jest odsłonięty ze wszystkich stron, potem wraca pełna.
- Rozgrzewanie żelaza promieniem (wybuch żaru po 6 tickach) i odbijanie pocisków zostają, dopóki tarcza stoi; pęknięta nie rozgrzewa się i nie odbija.
- Test: `?seed=7&floor=6&boss=1`. Do strojenia: `guard.hp`, `breakMs`.

## Krok 80 — Świta bossów (pomocnicy w walce) `#decyzja` `#boss`

Druga runda wzmacniania bossów; wybór właściciela: **pomocnicy w walce** — bossowie przywołują zwykłych wrogów biomu, żeby gracz nie skupiał się tylko na bossie.
- **Mechanika** (`BossDefinition.retinue`, czysta logika `systems/BossRetinue.ts`): po `firstAfterMs` (9 s) od początku walki, potem co `everyMs` (16 s; po wściekłości 11 s) na arenie pojawia się pulsujący znacznik w kolorze kości (nie czerwony — to nie strefa obrażeń), po 1 s wychodzi z niego wróg biomu (0,5 s wynurzania: nietykalny i nie atakuje). 1 na wezwanie (po wściekłości 2), **najwyżej 2 żywe naraz**; wezwanie przy pełnym limicie przepada. Miejsca: podłoga areny, kafel od muru, ≥ 3 kafle od gracza, 2 od siebie (własny strumień RNG).
- **Kto kogo woła:** Strażnik Piętra — Rusher ruin (rzadziej: 18/13 s); Matka Pająków — nietoperz (Kiter); Król Pająków — Rusher Grzybni; Grzybowy Pożeracz — siewca (Kiter; zarażonych ma już ze spiżarni); Strażnik Bram — Rusher Piekła (strzelców ma w galeriach); Kat Otchłani — Rusher Piekła (częściej: 14/9 s).
- Po śmierci bossa znaczniki znikają, a świta na arenie walczy dalej.
- Liczby w `config/bossConfig.ts` (`RETINUE_BASE` + nadpisania), wygląd znacznika `RETINUE_MARKER_VISUAL` w `spriteConfig.ts`.
- Testy: `tests/systems/BossRetinue.test.ts` (rytm, wściekłość, limit, miejsca, determinizm, konfiguracja). Przeglądarka: piętra 2 i 3 z `?boss=1` — po ok. 10 s walki przybywa jeden wróg, bez błędów. Znacznik w mroku/mgle bywa słabo widoczny — do oceny.

## Krok 81 — Mocniejsza wściekłość bossów `#decyzja` `#boss`

Trzecia runda wzmacniania; wybór właściciela: **mocniejsza wściekłość** (wyraźna druga faza walki).
- **Ryk** (`BossAttackKind.Roar`, `enrage.roar`): przy wejściu we wściekłość (poniżej 50% HP) boss kończy bieżący atak i ryczy — czerwona strefa wokół niego (promień 110, telegraf 600 ms, stały — wściekłość go nie skraca), fala odrzuca gracza (knockback 420) i lekko rani (6, skaluje się z piętrem), napis „Ryk!”. Raz na walkę; nie ma go, gdy walka zaczyna się od wściekłości. Do tego dotychczasowy baner i drżenie ekranu.
- **Serie** (`enrage.comboLength: 2`, `comboGapMs: 300`): we wściekłości ataki ze wzoru idą parami — między atakami pary tylko 0,3 s luki, pełna (skrócona wściekłością) przerwa dopiero po parze. Telegrafy zostają (czytelność), ale presja rośnie wyraźnie.
- Wspólne dla wszystkich sześciu bossów (`ENRAGE_FURY` w `config/bossConfig.ts`).
- Testy: `tests/ai/enrageFury.test.ts` (ryk raz i we właściwej chwili, brak ryku przy starcie we wściekłości, pary i przerwy, skalowanie). Przeglądarka: Strażnik Bram z HP zbitym poniżej progu — ryk, potem uderzenie tarczą i łańcuch z krótką luką, bez błędów.

## Notka z sesji (17.10) `#ocena`

Właściciel zgłosił, że w trakcie tej sesji jest **naćpany**. Zapis na jego prośbę — na wypadek, gdyby dziwne decyzje projektowe z tego dnia wymagały przeglądu na trzeźwo.

## Krok 82 — Łucznik, trzeci bohater `#decyzja` `#lucznik`

Wybór właściciela po przeglądzie stanu gry: **nowy bohater — łucznik**. Połowa puli przedmiotów to efekty strzału (Szuriken, Elektryczna strzała, Lodowy odłamek, Kołczan); u łucznika są bronią główną.
- **Statystyki** (`config/heroConfig.ts`): 85 HP (między barbarzyńcą a Czarodziejką), chód 215 (najszybszy).
- **LPM — łuk z naciąganiem** (czysta logika `systems/Archery.ts`, `BowDraw`): przytrzymanie naciąga cięciwę przez 0,7 s, puszczenie wypuszcza strzałę. Siła rośnie liniowo: kliknięcie 5 obrażeń, pełne naciągnięcie 24, szybsza i z mocniejszym odrzutem; **pełne naciągnięcie przebija 1 wroga** (sumuje się z Szurikenem), a znacznik celowania świeci wtedy na złoto. W trakcie naciągania łucznik idzie wolniej (×0,6). Po strzale 0,25 s przerwy. Dash, paraliż i salwa zwalniają cięciwę bez strzału.
- **PPM — salwa:** wachlarz 3 strzał (30°) po 8 obrażeń, na ładunkach strzału (`combat.ranged`: 2 ładunki, odnowienie 2,2 s). Z bliska wszystkie trzy trafiają jeden cel.
- **Przedmioty:** Ostrze dodaje obrażenia łuku, Rękawice skracają naciąganie i przerwę, Kołczan dokłada ładunek salwy, a wyczerpanie (modyfikator piętra) wydłuża jej odnowienie. Strzały niosą wszystkie efekty broni (strzał + cios, jak kule Czarodziejki): Ognista pięść podpala, Wampirzy kieł leczy (z dotychczasowym cooldownem).
- **Upiory zasadzek:** strzały łucznika trafiają je zawsze, jak magia Czarodziejki — **domyślna decyzja, do potwierdzenia przez właściciela** (bez tego zasadzki byłyby dla łucznika karą).
- **Refaktor:** `HeroDefinition.sorcery` zastąpiło jedno pole `kit` (`melee` / `sorcery` / `archery`, `core/heroTypes.ts` z `sorceryOf`/`archeryOf`); tak samo `PlayerLoadout`. Kolejny bohater dopisuje tylko swój wariant.
- **Grafika:** generator `tools/archer_sprites.py` — arkusz `archer_walk-draw.png` (chód 0–3; łuk 4–7: nałożenie strzały, pół, pełne naciągnięcie, zwolnienie cięciwy; etap wybiera gra według siły) i `archer_arrow.png` (8 kierunków, druga kolumna jaśniejsza dla pełnego naciągnięcia). Zielona peleryna z kapturem, skórzany kaftan i kołczan. **Czeka na ocenę właściciela.**
- **Ekran wyboru:** trzy karty (272 px, odstęp 24), mniejsza czcionka opisów, żeby długie linie mieściły się w karcie. `?hero=archer` pomija wybór.
- **Smoke:** `npm run smoke` domyślnie przechodzi piętra wszystkimi trzema bohaterami (`--heroes archer` tylko łucznikiem).
- Testy: `tests/systems/archery.test.ts` (siła strzały, naciąganie, przerwa, przerwanie, wachlarz, przedmioty, wyczerpanie), `tests/assets/archer.test.ts` (paleta, wymiary, czytelność na płytach). Build: 1261 testów zielonych. Smoke (piętra 1–6, seed 1): łucznik, barbarzyńca i Czarodziejka bez błędów. Przeglądarka: pełne naciągnięcie — strzała 24 obrażeń z przebiciem, kliknięcie — 7; salwa — 3 strzały w wachlarzu, HUD pokazuje ładunki; ekran wyboru z trzema kartami, bez błędów.
- **Wdrożenie (19.10):** PR #4 scalony, gra wdrożona na Pages z `7838a20`. Poprzednie wdrożenie (z `c87b072`) zbudowano bez `.env.production`, więc gra na Pages nie miała wspólnej listy wyników (tylko lokalna); to wdrożenie znów ma `VITE_SCORES_URL`. **Przed `npm run deploy:pages` sprawdź, że `.env.production` istnieje** (wzór: `.env.production.example`).
- **Do oceny w testach właściciela:** liczby łuku (czas naciągania, obrażenia, spowolnienie), siła salwy, wygląd postaci i strzały, trafianie upiorów.

---

## Krok 83 — Baron Dymu i dog: boss piętra 7 `#decyzja` `#baron-dymu` `#zadymiona-palarnia` `#boss`

Prośba właściciela: **boss następnego poziomu** — gruby ziomek z wysokim czołem i wielkim brzuchem, puszką napoju energetycznego w lewej ręce i fajką w prawej (druga fajka w ustach, dym stale przy twarzy), z wielkim czarnym psem (dog) jako osobnym sprite'em i osobnym bossem-pomocnikiem. Prawy atak: smuga dymu; trafienie przywołuje doga, który wypada z rogu ekranu.
- **Założenia (do potwierdzenia):** „następny poziom” = piętro 7 po Kacie Otchłani, więc wieża ma teraz **7 pięter w kręgu** (`TOWER_CONFIG.floorsPerLoop` 6 → 7); kolejny krąg zaczyna się od piętra 8 (ruiny). Imię: **Baron Dymu** („Pan Puszki i Fajki”), do zmiany, jeśli wolisz inne.
- **Biom: Zadymiona palarnia** (`BiomeId.SmokeDen`): osobny arkusz kafli (paleta `dymna_palarnia` — nikotynowa szarość, `python tools/tower_ruins_tiles.py --biome smoke_den`), gęsty szary dym zamiast mroku (`SMOKE_HAZE`, widok 96–220 px, mrok do 80%), zapowiedź bossa w szarym odcieniu. Wrogowie: ogar (Rusher) i kultysta (Kiter) z Piekła. Dekoracje jak w ruinach (bez pułapek).
- **Baron Dymu** (`config/bossConfig.ts` `SMOKE_BARON`, 640 HP, chód 62, sprint 130 < gracz 200, promień 34). Wzór (losowa kolejność): **smuga dymu**, **uderzenie brzuchem** (Slam, promień 92), **salwa puszek** (Barrage 4 stref; każda strefa to puszka lecąca łukiem 0,45 s i lądująca w chwili uderzenia). Wściekłość jak u innych bossów (ryk + serie po dwa); ryk to animacja łyku z puszki.
- **Smuga dymu** (`BossAttackKind.Smoke`, `ai/bossAttacks.ts` `planSmoke`): ciąg stref od krawędzi bossa do 280 px w stronę gracza, promień rośnie 14 → 34 px, wszystkie uderzają naraz po 0,8 s (szary telegraf; dash w bok = unik). Strefa niesie `summonsDog` i `look: 'smoke'`; po uderzeniu kłęby dymu pęcznieją i gasną (`smoke-puff.png`).
- **Dog — osobny boss-pomocnik** (`BossDogDefinition`, czysty mózg `ai/BossDogBrain.ts`, encja `entities/BossDog.ts`, zarządza nim `combat/BossFight.ts`). Fazy: u boku Barona (`Heel`, trzyma miejsce z boku względem linii do gracza), gracz w promieniu 90 px → pościg i **kłapnięcie** (telegraf 0,38 s, strefa przed psem); **trafienie smugą** → dog znika z boku Barona i **wypada z najdalszego od gracza rogu widoku** (kamera, dosunięty do areny): przysiad 0,7 s, kierunek szarży blokuje się 0,25 s przed wybiciem (da się go ominąć, jedno trafienie na szarżę, dash = unik), szarża 460 px/s przez 0,85 s, potem 0,9 s stania (okno na kontrę) i pościg. Kolejne przywołanie najwcześniej 9 s po skoku. Ma własne HP (150, skaluje się z piętrem jak wrogowie) i pasek nad głową; jest celem ciosu, strzału, promienia, rozprysku i dasha. Zabity wraca do boku Barona po 15 s; ginie razem z Baronem.
- **Grafika** (generator `tools/smoker_sprites.py`, STYLEGUIDE: 8 kierunków z obrotu, obrys `#1b1a22`, 6 kl./s): `smoke-baron_walk-puff-slam-throw-drink.png` (2560×1024, komórka 128), `black-dog_run-lunge.png` (640×640, komórka 80), `smoke-puff.png`, `energy-can.png`. Dominująca cecha Barona: brzuch w brudnym podkoszulku + jasna, łysa kopuła czoła + dym przy twarzy; jedyny jaskrawy akcent to neonowa zieleń puszki i żar fajek. Dog to czarna sierść z chłodnym odblaskiem, obroża z ćwiekami. Podgląd: tablica Design „Boss: Baron Dymu i Dog” w Artifactach. **Czeka na ocenę właściciela.**
- **Strój (poprawka właściciela):** niebieskie spodnie jeansowe i ciemnoszary T-shirt z białymi paskami na ramionach, napisem „G2” na brzuchu i „BAX” nad numerem „4” na plecach (czcionka 3×5 w generatorze; ciało koszulki ciemniejsze od podłogi, żeby spełnić próg czytelności).
- Zmiany wymuszone przez 7 pięter w kręgu: testy pętli (`towerLoop`, `biomes`, `bossRoomRule`, `SpiderKing`, `SpiderQueen`) przeliczone (ukryta komnata Grzybni na piętrach 3, 10, 17…).
- Testy: `tests/ai/SmokeBaron.test.ts` (plan smugi, puszki, skalowanie, mózg psa: bok, pościg, kłapnięcie, skok z blokadą kierunku, odstęp przywołania), `tests/assets/smoker.test.ts` (wymiary, piksele pełne, czytelność Barona i doga na podłodze palarni). Build: 1288 testów zielonych. Smoke (piętra 1–8, barbarzyńca): bez błędów. Przeglądarka (`?seed=7&floor=7`): Baron walczy, dog trzyma bok, smuga → telegraf → przywołanie z rogu → szarża → pościg → kłapnięcia; zabity dog wraca, po `debugDefeat` znika razem z Baronem.
- **Do oceny w testach właściciela:** czy imię, wygląd (czoło, brzuch, dym), liczby smugi i psa, zasięg i szybkość szarży, odstęp przywołania, zasięg „pilnowania” psa (90 px — pies atakuje, gdy podejdzie się do boku Barona), czytelność w szarym dymie. Do rozważenia: osobne kafle z rekwizytami palarni (stoły, popielnice) i animacja śmierci Barona (na razie błysk i ślad).

---

## Krok 84 — Zadymiona palarnia: popielniczki, pies w ścianie, śmieci `#decyzja` `#zadymiona-palarnia` `#baron-dymu`

Prośba właściciela: piętro Barona ma mieć **dymne pułapki w stylu popielniczki**, **wielkiego czarnego psa przegryzającego się przez ścianę, gdy zbliżysz się do krawędzi pokoju**, oraz **porozrzucane puszki po energetykach i opakowania KFC**.
- **Popielniczki** (`BiomeDefinition.puffballs` z `look: 'ashtray'`): to mechanika purchawek Grzybni (podejście budzi, telegraf 0,6 s, chmura 20 → 44 px wisi 4,5 s i truje jak kaszel, cios/strzał/dash przewraca ją od razu), ale z własnym arkuszem `ashtray.png` (szklana miska z popiołem i petami, żar w telegrafie, przewrócona po wybuchu) i szarą chmurą dymu `smoke-cloud.png`. 1–2 w zwykłym pokoju. Wygląd wybiera `PUFFBALL_VISUALS[config.look]`.
- **Pies w ścianie** (czysto: `systems/WallDogs.ts` — zapalnik `WallDogState`, `dungeon/WallDogPlanner.ts`; Phaser: `combat/WallDogManager.ts`): w ok. 30% zwykłych pokoi (najwyżej 3 na piętro, pokój min. 5 kafli, nie przy wejściu) w murze jest ledwo widoczna rysa (`wall-hole.png`). Gracz bliżej niż 52 px od niej → mur pęka 0,9 s (rysa rośnie, drży, wstrząs kamery), potem dziura i pies wypada na podłogę przed nią. Dziura zostaje (kolizja bez zmian). Pies to zwykły Rusher biomu.
- **Wielki czarny dog jako wróg palarni** (`EnemyVariant.BlackDog`, Rusher biomu zamiast ogara): promień 14, 45 HP, chód 140, gryzie 12 (zamach 0,4 s, hitRange 48); sprite doga z kroku 83. Wariant może teraz zmieniać promień ciała (`EnemyVariantDefinition.radius`). Pies Barona zostaje osobnym bossem-pomocnikiem.
- **Śmieci** (generator kafli `--biome smoke_den`, dodatek `smoke`, paleta `litter`): nakładki bez kolizji `decal.cans` (puszki, zgniecione, w kupkach), `decal.kfc` (czerwono-białe wiaderko z kośćmi i tłuszczem, pudełka z frytkami — bez logo) i `decal.butts` (pety i popiół); `SMOKE_DEN_DRESSING` ze zwiększoną gęstością (18% kafli), a ku arenie Barona gęstnieją opakowania.
- **Poprawka puszek (feedback właściciela, krok 84a):** zielone puszki wyglądały jak wskaźniki albo „kryptonit”. Teraz to **brązowe, zgniecione puszki** (wgniecenie, jedno srebrne denko, urwana zawleczka), a **jedna jest wyprostowana** (wariant `decal_can_b`) — klimat pokoju kogoś, kto siedzi przy komputerze i pije energetyki. Puszka w ręce Barona i rzucane puszki zostają zielone (to postać i pocisk, nie dekoracja).
- **Poprawka puszek nr 2 (krok 84b):** brązowe wyszły „tragicznie”. Teraz granatowa puszka w stylu coli (srebrne denka, biały pas z czerwoną kreską pośrodku — celowo bez logo żadnej marki); jedna wyprostowana, reszta leży, część zgnieciona.
- Testy: `tests/dungeon/WallDogPlanner.test.ts` (planer w murze, zapalnik, popielniczka), `tests/assets/smoker.test.ts` (nowe arkusze, grupy śmieci). Przeglądarka (`?seed=7&floor=7`): 3 psy w ścianach i 16 popielniczek na piętrze; zbliżenie do rysy → pękanie → dziura → nowy dog atakuje gracza.
- **Do oceny:** zasięg budzenia psa, gęstość psów i śmieci, siła popielniczek (kaszel jak purchawki), czytelność dziury (czarna plama), gęstość psów-Rusherów (teraz wszyscy Rusherzy palarni to dogi).

---

## Krok 85 — Śmierć Barona Dymu `#decyzja` `#baron-dymu` `#boss`

Prośba właściciela: animacja śmierci Barona w brązowej plamie jak u Sludge Kinga, a znad plamy unosi się dym.
- **Grafika** (`tools/smoker_sprites.py` → `smoke-baron_death.png`, 1024×1024, komórka 128, 8 kierunków, 8 klatek bez pętli, 6 kl./s): 0 ryk agonii, 1–3 ciało osiada i rozlewa się, 4–6 tonie w brązowej plamie z bąblami, 7 sama plama. Brąz i dithering brzegu jak szlam Sludge Kinga (STYLEGUIDE §4.5).
- **Plama zostaje**: `BossVisual.death.keepCorpse` — ostatnia klatka nie znika, tylko ląduje na głębokości śladów walki (pod postaciami).
- **Dym znad plamy**: `death.risingSmoke` + `SMOKE_VISUAL.rise` — przez 20 s co 0,32 s kłąb (klatka `smoke-puff`) pojawia się nad plamą, unosi o 52 px, rośnie i gaśnie; zaczyna się już w trakcie topnienia (`BossFight.startRisingSmoke`).
- Test `SmokeBaron.test.ts` (wygląd śmierci), `smoker.test.ts` (arkusz). Przeglądarka: po pokonaniu Barona plama brązowa na podłodze i kłęby dymu unoszące się nad nią, nagroda i schody jak zwykle.
- Uwaga poboczna (poza zakresem): plansza nagrody mówi „Strażnik pokonany” po każdym bossie (stary tekst).
- **Do oceny:** tempo animacji, wielkość plamy (promień 30 px), ilość i długość dymu.

---

## Krok 86 — Boss nietykalny z zewnątrz areny (koniec ostrzału zza krat) `#decyzja` `#boss`

Prośba właściciela po przeglądzie nagrania: naprawić **ostrzał bossa z zewnątrz areny** (stary punkt backlogu z kroku 9/21, „exploit zostaje do odwołania” — odwołany).
- **Reguła:** gdy gracz stoi poza prostokątem areny bossa, jego cios, strzał, promień, rozprysk kuli i dash **nie ranią** bossa, doga, pajączków ani kokonów spiżarni i **nie budzą bossa** (`BossFight.playerOutsideArena`, `roomContainsTile` jak przy aktywacji). Przy próbie pojawia się napis „Wejdź na arenę!” (najwyżej raz na sekundę). Walka zaczyna się dopiero z wnętrza areny, gdzie opadają kraty — to jedyna zmiana; sam boss ani jego liczby nie są łagodzone.
- Dotyczy wszystkich bossów (kod wspólny). Podpalenie nałożone wcześniej dalej zadaje obrażenia.
- Przeglądarka (`?seed=7&floor=7`): ze kafla tuż poza areną cios 360° o zasięgu 900 px → 0 trafień, HP bossa bez zmian, walka nie startuje; z wnętrza areny → 2 trafienia (boss i dog), HP spada, walka startuje.
- **Rozrzut puszek (feedback):** puszki to teraz pojedyncze kafle (leżąca, wyprostowana, zgnieciona, para) o większej wadze (4), więc są rozrzucone po wielu kaflach zamiast w kupkach.

---

## Krok 87 — Osłabienie łucznika (LPM) `#ocena` `#decyzja` `#lucznik`

Feedback właściciela: łucznik jest za mocny — obniżyć obrażenia i tempo ataku na LPM.
- **Obrażenia łuku:** kliknięcie 5 → 4, pełne naciągnięcie 24 → 18 (−25%; salwa PPM bez zmian).
- **Tempo LPM:** czas pełnego naciągnięcia 0,7 → 0,9 s, przerwa po strzale 0,25 → 0,4 s (łącznie najszybszy strzał pełny co ok. 1,3 s zamiast 0,95 s). Liczby moje — do potwierdzenia w testach właściciela.
- Testy łuku liczą z konfiguracji, więc przechodzą bez zmian.

---

## Krok 88 — Wyrównanie startowych obrażeń bohaterów `#ocena` `#decyzja` `#lucznik`

Feedback właściciela: obniżyć obrażenia po pełnym naciągnięciu i wyrównać startowy poziom obrażeń wszystkich bohaterów.
- **Punkt odniesienia — pojedyncze trafienie broni głównej:** cios barbarzyńcy 12, kula Czarodziejki 14 (bez zmian). Przed krokiem pełna strzała łucznika miała 18 (na Pages jeszcze 24 — krok 87 nie był wdrożony).
- **Łucznik:** pełne naciągnięcie 18 → 14 (jak kula), kliknięcie 4 → 3, strzała salwy 8 → 7 (jak strzał barbarzyńcy). Tempo z kroku 87 zostaje (0,9 s naciągu + 0,4 s przerwy).
- **Barbarzyńca i Czarodziejka bez zmian:** ich liczby już leżą w paśmie 12–14.
- **Obrażenia na sekundę celowo nie są równe:** barbarzyńca bije częściej (co 0,32 s), ale z bliska; łucznik ma ok. 11/s z pełnych strzał, za to z dystansu i z przebiciem; kule Czarodziejki to seria 3×14, potem 1 kula na 1,5 s, plus promień 25/s. Gdyby łucznik wydawał się za słaby, pierwszym pokrętłem jest `drawMs`, nie obrażenia.
- Testy łuku liczą z konfiguracji, więc przechodzą bez zmian. Build zielony (1307 testów). Liczby do potwierdzenia w testach właściciela.
- **Wdrożenie (22.10.2026, na prośbę właściciela):** PR #5 scalony (po scaleniu z main do kroku 90), smoke OK, gra na Pages z a94309d.

---

## Krok 89 — Bohater przy wpisie na liście wyników, testowo top 5 `#decyzja` `#highscore` `#ekran-smierci`

Prośba właściciela: oznaczyć przy wyniku bohatera, którym go osiągnięto (pomysł z backlogu), i testowo pokazać 5 najlepszych zamiast 3. (Numer 88 zajmuje równoległy krok wyrównania obrażeń w PR #5.)
- **Dane:** `ScoreEntry.hero` (opcjonalne, `HeroId` jako tekst). Gra zapisuje bohatera runu lokalnie, w kolejce offline i wysyła go do workera. Zgodność wstecz: stare wpisy (lokalne, w kolejce i z workera) nie mają pola i są wyświetlane bez oznaczenia; `null` z workera to brak pola; nieznany bohater (z nowszej wersji gry) zostaje w danych bez oznaczenia. Porównanie „ten sam wpis” na wspólnej liście pomija bohatera, bo stary worker go nie zwraca (bez tego wynik liczyłby się dwa razy).
- **Oznaczenie:** pełna nazwa małymi literami między imieniem a wynikiem — „2. Wicio · łucznik · 120 złota · piętro 4” (`DEATH_HERO_LABELS` w `config/deathScreenConfig.ts`, formatowanie w czystym `systems/deathScreen.ts` → `formatScoreRow`). Wybrałem nazwę zamiast skrótu albo ikony: czytelna bez legendy, a wiersz i tak mieści się w szerokości ekranu.
- **Top 5 (testowo):** `HIGHSCORE_CONFIG.podiumSize` 3 → 5; tablica ma teraz 7 wierszy (podium + „· · ·” + bieżący run), więc wiersze są gęstsze (krok 22 → 18 px, czcionka 14 → 13 px), a komunikat R / C zjechał o 6 px niżej (496 → 502). Test pilnuje, żeby ostatni wiersz nie wchodził na komunikat.
- **Worker (zmiana wymaga wdrożenia — jeszcze niewdrożony):** `POST /scores` przyjmuje opcjonalne `hero` (wzorzec `^[a-z_]{1,16}$`, żeby nowy bohater nie wymagał nowego workera), zapisuje je w nowej kolumnie `hero`, `GET /scores` je zwraca. Kolejność wdrożenia: najpierw migracja `worker/migrations/0002_scores_hero.sql`, potem `npx wrangler deploy` (opis w `worker/README.md`). Do tego czasu nowa gra działa ze starym workerem — wspólna lista po prostu nie ma oznaczeń.
- **Testy:** worker (walidacja i zapis bohatera, wpis bez bohatera), adapter workera (wysyłka, `null` → brak pola), wspólna lista (brak podwójnego liczenia przy starym workerze), wiersz tablicy (z bohaterem, bez, nieznany) i układ 7 wierszy. Build zielony (1316 testów).
- **Weryfikacja w przeglądarce:** Playwright z przygotowaną listą (mieszane wpisy z bohaterem i bez) i śmiercią łucznikiem, okna 1280×720, 800×450 i 640×400 — układ się nie rozjeżdża; w małych oknach całość jest tylko mniejsza (skala pixel-perfect, jak dotąd).
- **Wdrożenie (20.10.2026, na prośbę właściciela):** migracja bazy (kolumna `hero`), worker (sekrety i cron zachowane; `GET /scores` zwraca `hero`, zły bohater → 400), smoke OK, gra na Pages z 3e31fb8 (zawiera też niewdrożone wcześniej kroki 85–87; bez kroku 88 z PR #5).
- **Do oceny właściciela:** czy zostajemy przy top 5, czy oznaczenie ma być nazwą, skrótem czy ikoną.

---

## Krok 89a — Miniaturka bohatera zamiast nazwy `#ocena` `#highscore` `#ekran-smierci`

Feedback właściciela po kroku 89: przy wyniku ma być miniaturka wskazująca bohatera, nie pełne słowo.
- **Miniaturka:** pierwsza klatka chodu z arkusza bohatera zwrócona w dół (jak na ekranie wyboru), kadr 32×32 z klatki 48×48 zmniejszony z wygładzaniem do 22×22 px (skalowanie najbliższym sąsiadem gubiło piksele). Tekstura powstaje raz na bohatera z płótna (`DeathScreen.heroIcon`), bez nowej grafiki i generatora; liczby w `DEATH_HERO_ICON` (`config/deathScreenConfig.ts`).
- **Układ:** miniaturki stoją w jednej kolumnie przed najszerszym wierszem (wiersze są wyśrodkowane, więc ikony przy każdym wierszu osobno skakałyby w poziomie). Wpis bez bohatera i separator „· · ·” są bez ikony. Wiersz tekstu wrócił do postaci sprzed kroku 89 („2. Wicio · 120 złota · piętro 4”); `DEATH_HERO_LABELS` usunięte, `knownHero` w `systems/deathScreen.ts` odsiewa wpisy bez bohatera i z nieznanym bohaterem.
- **Testy:** wiersz bez nazwy bohatera, `knownHero`, miniaturka mieści się w wierszu i kadr w klatce. Build zielony.
- **Weryfikacja:** zrzuty Playwright 1280×720, 800×450, 640×400 — kolumna miniaturek równa, układ bez zmian; postacie rozpoznawalne po kolorach (blond barbarzyńca, niebieska Czarodziejka, zielony łucznik).

---

## Krok 90 — Tryb testowy „Areny bossów” `#decyzja` `#areny-bossow` `#boss`

Prośba właściciela: dodatkowy, na razie testowy moduł, w którym walczymy tylko z bossami i ich pomocnikami — od razu na arenie bossa, po pokonaniu bossa i przeciwników wybór jednego przedmiotu i teleport na kolejną arenę.
- **Wybór trybu:** na ekranie wyboru bohatera, pod kartami, dwie zakładki: „WSPINACZKA” i „ARENY BOSSÓW · TEST” (↑ ↓ / W, S / Tab albo kliknięcie), pod nimi jednolinijkowy opis trybu. Wybrałem ten ekran zamiast animacji tytułowej, bo to pierwszy ekran z wyborem — tryb nie dokłada zwykłej grze ani jednego kliknięcia (domyślnie zaznaczona wspinaczka). `?mode=arenas` (z `?hero=…`) wchodzi od razu w areny, `&floor=N` zaczyna od areny N.
- **Arena N = arena bossa piętra N:** ten sam generator, biom, boss i skalowanie co we wspinaczce (także kolejne kręgi od areny 8). Gracz startuje w arenie (jak `?boss=1`), kraty opadają od razu. Na piętrze nie ma wrogów w pokojach, kapliczki, pułapek, urn, zasadzki, ukrytej komnaty, pająków z sufitu, kokonów, pajęczyn, purchawek, psów w ścianach, palenisk spoza areny, zapowiedzi bossa ani modyfikatora piętra. Wszystko, co należy do walki z bossem (pajączki, spiżarnia, świta, dog, galerie Strażnika Bram, paleniska Kata), działa bez zmian.
- **Przebieg areny** (czysta maszyna stanów `systems/BossRush.ts`): walka → (jeśli zostali pomocnicy, np. z galerii albo świty: komunikat „Pokonaj pozostałych przeciwników!”) → karty nagrody (te same co za bossa, 1 z 3) → 2 s odliczania (czas na zebranie łupu z bossa; to, co zostanie, gracz dostaje przy teleporcie) → fioletowe wygaszenie i kolejna arena. HP i przedmioty przechodzą dalej jak między piętrami. Liczby w `config/bossRushConfig.ts`.
- **Wyniki:** areny **nie zapisują wyniku** (ani lokalnie, ani na wspólnej liście) i nie pytają o imię. HUD: „Arena 3 · Król Pająków” i „Złoto: N (areny bossów — bez wyniku)”; ekran śmierci: „N ZŁOTA · ARENA 5”, „ARENY BOSSÓW — WYNIK NIE TRAFIA NA TABLICĘ”, R — areny od nowa, C — ekran wyboru z zaznaczonymi arenami. Wspinaczka i lista wyników bez zmian (`RunSnapshot.mode` pojawia się tylko w arenach).
- **Testy:** maszyna stanów areny (nagroda od razu albo po pomocnikach, odliczanie od pierwszej klatki po wyborze, brak nagrody po śmierci), tryb z adresu, przenoszenie trybu między arenami i zgodność wsteczna zwykłego runu, napis areny, układ zakładek na ekranie wyboru. Build zielony (1329 testów).
- **Weryfikacja w przeglądarce (Playwright):** ekran wyboru z zakładkami; areny 1→6 po kolei (pokonanie bossa, karty, teleport, przedmioty się sumują), arena 5 — galerie: faza dobijania, nagroda dopiero po ostatnim; arena 7 (Baron Dymu z dogiem) startuje; śmierć — panel bez tablicy, brak zapisu w `localStorage`, R wraca na arenę 1. `npm run smoke` (wspinaczka, 3 piętra, wszyscy bohaterowie) — OK.
- **Wdrożenie (22.10.2026, na prośbę właściciela):** PR #8 scalony, smoke (piętra 1–7, wszyscy bohaterowie) OK, gra na Pages z 30138f4.
- **Do oceny właściciela:** czy HP ma się odnawiać między arenami (teraz przechodzi jak między piętrami — tylko mikstury z łupu bossa leczą), czy dodać złoto/wynik i osobną tablicę dla aren, czy kolejność aren ma być losowa, czy wybór trybu ma trafić na samą animację tytułową.

---

## Krok 86a — Napis „Wejdź na arenę!” tylko przy ataku na bossa `#ocena` `#boss`

Zgłoszenie właściciela z nagraniem: napis „Wejdź na arenę!” pojawia się non stop podczas zwykłej walki na piętrze, daleko od areny.
- **Przyczyna (błąd kroku 86):** `BossFight` żyje przez całe piętro i dostaje każdy cios, promień i pocisk gracza. Poza areną `warnUntouchable` wyświetlał napis przy każdym ataku (co sekundę), niezależnie od tego, czy atak w ogóle sięgał bossa — u łucznika i Czarodziejki pocisk w locie wywoływał go w każdej klatce.
- **Poprawka:** napis pojawia się tylko wtedy, gdy atak spoza areny naprawdę dotknąłby bossa albo jego pomocnika (doga, pajączka, kokonu). Zasięg sprawdzają nowe czyste predykaty bez zadawania obrażeń: `swingReaches` (`systems/MeleeResolver.ts`), `beamReaches` (`systems/Sorcery.ts`), `shotTouches` (`systems/ShotResolver.ts`); rozstrzyganie trafień korzysta z tych samych funkcji, więc warunki się nie rozjadą. Reguła nietykalności z kroku 86 bez zmian.
- **Testy:** `tests/systems/attackReach.test.ts` (cios, promień, pocisk; predykat zgodny z `resolveMeleeSwing`, nie rani celu). Build zielony (1319 testów).
- **Przeglądarka (`?seed=7&floor=2`, 40 ataków LPM/PPM w pierwszych pokojach):** przed poprawką 16–21 napisów (Czarodziejka, barbarzyńca, łucznik), po poprawce 0.
- **Wdrożenie (22.10.2026, na prośbę właściciela):** PR #7 scalony (po scaleniu z krokiem 90), smoke OK, gra na Pages z efdd2e0.

## Krok 91 — Menu główne, zapis gry i wybór piętra `#ekran-startowy` `#zapis-gry` `#wybor-pietra`

Prośba właściciela: „ekran startowy z prawdziwego zdarzenia”, trzeci tryb i save/load. Trzeci tryb wg właściciela: **swobodny wybór poziomu** — nowy run od piętra, którego bossa gracz pokonał, żeby szybciej dojść do kolejnych kręgów.
- **Menu główne (`scenes/MenuScene.ts`, `systems/mainMenu.ts`, `config/menuConfig.ts`):** po intrze ekran startowy nie gaśnie — wieża, zaćmienie, popiół i żarzące się pęknięcia zostają jako tło (`SplashScene.holdForMenu`), a na nim lewy panel z pozycjami i prawy z opisem zaznaczonej. Pozycje: Kontynuuj, Nowa wspinaczka, Areny bossów · test, Wybór piętra, Wczytaj grę, Sterowanie. ↑ ↓ / W S / mysz, Enter / Spacja / klik, Esc wraca. Pominięcie intra przeskakuje od razu do menu. Powrót z gry (pauza → M, ekran śmierci → M) i z ekranu wyboru bohatera (Esc) otwiera menu bez intra i bez ponownego ładowania. `?hero=` w adresie dalej pomija menu i wybór (testy, smoke).
- **Zapis gry (`systems/SaveGame.ts`, `persistence/SaveStorage.ts`, `config/saveConfig.ts`):** zapis to **punkt kontrolny z wejścia na piętro** (seed runu, piętro, bohater, złoto, przedmioty, HP, tryb) — piętra są deterministyczne, więc wczytanie odtwarza piętro od początku. Stan w trakcie piętra nie jest zapisywany (wymagałoby to serializacji całego świata).
  - **Autozapis „Kontynuuj”:** przy wejściu na każde piętro (arenę); **znika po śmierci**; run z autozapisu zachowuje miejsce na tablicy (to ten sam run).
  - **Ręczne sloty 1–3:** w pauzie klawisze 1 / 2 / 3 albo klik wiersza; w menu „Wczytaj grę” (X / Delete dwa razy usuwa). Run wczytany ze slotu dostaje znacznik `fromSave` i **nie trafia na tablicę** (`SAVE_CONFIG.manualLoadRanked = false`, inaczej wystarczy wczytywać przed trudnym piętrem) — do decyzji właściciela.
  - Uszkodzony albo obcy wpis w magazynie = pusty slot; zablokowany magazyn — zapis w pamięci sesji. Odtwarzanie nagrania (`__replay`) nie rusza zapisów.
- **Wybór piętra (`RunMode.FloorSelect`, `systems/FloorSelect.ts`, `persistence/BossProgress.ts`, `config/floorSelectConfig.ts`):** pokonanie bossa we wspinaczce (albo w wyborze piętra; nie w runie testowym z adresu ani w arenach) zapisuje najwyższe pokonane piętro. W menu ← → wybiera piętro 1…najwyższe (z kręgiem, biomem i bossem w opisie), potem zwykły ekran wyboru bohatera i zwykła wspinaczka od tego piętra, z pustymi rękami i pełnym HP. R po śmierci zaczyna od tego samego piętra. **Wynik nie trafia na tablicę** (`FLOOR_SELECT_CONFIG.ranked = false`: wyższe piętra dają więcej złota) — do decyzji właściciela.
- **Pauza:** sekcja zapisu (sloty z opisem: bohater, piętro, złoto, przedmioty, data) i „M — menu główne”.
- **Testy:** `tests/systems/saveGame.test.ts` (zapis↔odczyt, odrzucanie uszkodzonych danych, ranking autozapisu i slotu, opis, odmiana „przedmiot”), `tests/persistence/saveStorage.test.ts`, `tests/systems/mainMenu.test.ts`, `tests/systems/floorSelect.test.ts`. Build zielony (1371 testów).
- **Przeglądarka (Playwright, Chromium):** intro → menu; nowa wspinaczka → wybór bohatera → Esc → menu; gra → pauza → zapis w slocie 2 → M → menu z aktywnym „Kontynuuj”; wybór piętra (postęp 9) → piętro 8 · Krąg II, tryb `floor-select`; śmierć → autozapis usunięty, nagłówek „WYBÓR PIĘTRA — WYNIK NIE TRAFIA NA TABLICĘ”, R → znów piętro 8; M → menu → wczytanie slotu 1 → piętro 8 z `fromSave`. `B` (pokonaj bossa) w zwykłym runie zapisuje postęp, w runie testowym `?floor=3` — nie. Smoke (`--floors 2 --seeds 1`, trzech bohaterów) OK.

## Krok 91a — Osobna tablica wyników aren bossów `#areny-bossow` `#decyzja` `#wybor-pietra`

Decyzje właściciela po kroku 91: `#decyzja`
- **Wybór piętra:** start od wyższego piętra **nie daje niczego** — pierwsze piętra mają służyć do wyfarmienia się przed end game; tryb na razie **bez tablicy wyników**.
- **Areny bossów:** osobna tablica wyników, „by pogromcy bossów mogli mierzyć swoje wyniki”.

Co powstało:
- **Ranking aren (`compareArenaScores` w `systems/Highscores.ts`):** najpierw osiągnięta arena (`floor` wpisu), przy remisie więcej złota. `insertScore` i `buildScoreboard` przyjmują porządek tablicy (domyślnie wspinaczka).
- **Lokalnie i wspólnie:** `HighscoreStorage` i `SharedHighscores` z własnym kluczem, kolejką i porządkiem; tablice opisuje `HIGHSCORE_BOARDS` (`config/lootConfig.ts`). Adapter workera dostał trasę (`/arena-scores`).
- **Worker:** `GET/POST /arena-scores`, tabela `arena_scores` (`schema.sql`, migracja `migrations/0003_arena_scores.sql`), te same zasady wpisu, limity liczone osobno dla każdej tablicy. **Wymaga migracji i wdrożenia workera** — do tego czasu gra trzyma wyniki aren lokalnie (kolejka wyśle je później).
- **Ekran śmierci w arenach:** imię jak we wspinaczce, nagłówek „NAJLEPSZE ARENY” (· WSZYSCY GRACZE), wynik „ARENA N · X ZŁOTA · MIEJSCE M”, wiersze „arena N · X złota”. Run aren ze slotu albo testowy z adresu dalej bez tablicy.
- Teksty trybu (menu, ekran wyboru, HUD, toast) mówią o tablicy aren zamiast „bez wyniku”.
- **Testy:** `tests/systems/arenaHighscores.test.ts` (porządek, miejsce, rozdzielne magazyny i kolejki, trasa adaptera), `tests/worker/index.test.ts` (tabela i kolejność aren, osobne limity). Build zielony (1379 testów).
- **Przeglądarka:** menu z `?mode=arenas` → Łucznik → śmierć na arenie 3 z 450 złota przy tablicy [Ala: arena 4 / 120, Zbyszek: arena 2 / 900] → miejsce 2 (przed Zbyszkiem mimo mniejszego złota); tablica wspinaczki nietknięta.

---

## Krok 92 — Kliknięcia poza planszą nie blokują ruchu `#ocena`

Zgłoszenie właściciela (test w MS Edge): PPM w ciemne pole obok planszy i bohater utknął w narożniku, ciągle idąc w prawo. `#ocena`

Przyczyna: Phaser wyłącza menu kontekstowe tylko na płótnie. PPM obok płótna otwierał menu przeglądarki, menu przejmowało klawiaturę i puszczenie klawisza ruchu nie docierało do gry — klawisz zostawał „wciśnięty”. Do tego Phaser przetwarza kliknięcia poza płótnem (nasłuch na `window`), więc taki klik był też strzałem w ciemne pole.

Co powstało:
- **`systems/PageInputGuard.ts`** (bez Phasera i bez DOM-u wprost, podpięty w `main.ts`):
  - menu kontekstowe zablokowane na całej stronie gry (tło, kontener, płótno); nakładki DOM (raport F9) zachowują zwykłe menu;
  - klik myszą poza płótnem (nie w nakładkę) jest anulowany w fazie przechwytywania — gra go nie widzi, nie ma też zmiany fokusu ani zaznaczenia;
  - gdy menu mimo to się otworzy (nad nakładką) albo karta zostanie ukryta, wszystkie sceny dostają `resetKeys()`; zdarzenie `input-released` trafia do diagnostyki. Utratę fokusu okna (`blur`) Phaser obsługuje sam.
- **Testy:** `tests/systems/PageInputGuard.test.ts` (menu nad grą/płótnem/nakładką, klik poza płótnem, ukrycie karty, zdjęcie strażnika). Build zielony (1385 testów).
- **Przeglądarka (Chromium, dev):** w grze `contextmenu` i `mousedown` na tle strony są anulowane, PPM obok płótna nie wciska przycisku wskaźnika; trzymany D po ukryciu karty jest puszczony. Natywnego menu Edge nie da się sprawdzić w automacie — czeka na test właściciela.

## Krok 93 — Balans Wampirzego kła i Ognistej pięści `#decyzja` `#ocena` `#balans`

Zgłoszenie właściciela: tester po raz kolejny wbił najwyższe piętro i najwyższy wynik na combo kieł + podpalenie — oba efekty rosły liniowo z każdą kopią i bez sufitu (5 kłów: ok. 14 HP/s, 5 pięści: 22 DPS na każdego podpalonego, bossowie bez odporności). `#ocena`

Decyzja właściciela: zestaw A + B + C + F z propozycji (dokument „Balans: Wampirzy kieł + Ognista pięść”), jednym krokiem, ale w osobnych commitach (93a–93d), bez cięcia bazowych obrażeń gracza. `#decyzja`

Co powstało:
- **93a — malejące przyrosty** (`systems/WeaponEffects.ts`, `stackDecay: 0.5` w `ITEM_EFFECTS`): każda kolejna kopia dodaje połowę przyrostu poprzedniej. Kieł: 2 / 4 / 5 / 6 / 6 HP (było do 10), pięść: tyknięcie 3 / 5 / 6 / 7 / 7 (było do 11). Pierwsze dwie kopie bez zmian.
- **93b — sufit leczenia kła** (`systems/HealBudget.ts`, `vampireFang.maxHpPctPerSec: 0.04`): wiadro żetonów, najwyżej 4% maks. HP na sekundę (zapas na 1 s). Barbarzyńca 100 HP: 4 HP/s, Czarodziejka 75 HP: 3 HP/s. Jedna kopia (2,9 HP/s) mieści się pod sufitem; Serce podnosi sufit.
- **93c — kieł tylko za wrogów** (`GameScene`): cios i pocisk leczą tylko po trafieniu wroga lub bossa (pajączki, dog, pomocnicy też), nie kokonu (również spiżarni), purchawki, urny czy skrzyni.
- **93d — odporność bossów na ogień** (`StatusResistance.burnMultiplier`, `BOSS_STATUS_RESISTANCE`: 0,5): tyknięcie na bossie ma połowę siły (co najmniej 1 HP), spójnie z odpornością na ogłuszenie i spowolnienie.
- **Odłożone (w odwodzie, jeśli tester dalej wygrywa tym samym):** D — podpalenie pełne tylko na głównym celu, E — bez stałego odświeżania ognia, G — „gnilizna” od 2. kręgu (leczenie −25% na krąg).
- **Testy:** `tests/systems/healBudget.test.ts` (sufit, zapas, jedna kopia pod sufitem), w `itemEffects.test.ts` malejące przyrosty i odporność bossa na ogień. Build zielony (1394 testy). `npm run smoke -- --floors 3 --seeds 1` (wszyscy bohaterowie) bez błędów.
- **Czeka na test właściciela / testera:** czy combo dalej łamie późną grę; czy 4% to nie za mało (alternatywa 6%).

---

## Krok 94 — Najlepsze wyniki na ekranie startowym `#ekran-startowy` `#areny-bossow`

Propozycja właściciela: na środku ekranu startowego mniejsza lista najlepszych wyników wspinaczki i aren, „tak by przy włączeniu można było zobaczyć, czy ktoś nie pobił twojego poprzedniego wyniku”.

Co powstało:
- **Środkowy panel menu (`effects/StartScoresPanel.ts`, `MENU_LAYOUT.scores`, `MENU_SCORES` w `config/menuConfig.ts`):** między panelem pozycji a panelem opisu, przezroczystszy od bocznych (wieża prześwituje). Dwie sekcje: **WSPINACZKA** i **ARENY BOSSÓW**, po 3 najlepsze wpisy (`topCount`); imiona wyrównane w kolumnie, wiersz aren: „arena N · X zł”. Za długi wiersz jest zwężany, nie wychodzi poza panel.
- **Własne wyniki:** „własny” = wpis z lokalnej listy tej przeglądarki (rozpoznany po złocie, piętrze, czasie i imieniu). Na wspólnej liście własne wiersze świecą na złoto; najlepszy własny rekord spoza top 3 dochodzi wierszem „Ty: 7. Wicio  340 zł · piętro 3”.
- **„Ktoś cię wyprzedził”:** menu pamięta miejsce najlepszego własnego rekordu z ostatniego wejścia (`persistence/SeenRankStorage.ts`, klucze `seenKey` w `HIGHSCORE_BOARDS`). Gdy ten sam rekord spadł — czerwony wiersz „▼ ktoś cię wyprzedził: 2. → 4.” (albo „wyprzedzili cię: było 2. miejsce”, gdy wypadł z listy 50). Nowy, lepszy rekord nie liczy się jako spadek. Zdarzenie `highscore-overtaken` trafia do diagnostyki.
- **Ładowanie:** od razu lista lokalna (nagłówek „· ŁĄCZENIE…”), po odpowiedzi workera wspólna („· WSZYSCY GRACZE”). Przy okazji leci zaległa kolejka wyników (`SharedHighscores.fetchShared`). Bez sieci zostaje lista lokalna bez oznaczeń i bez ostrzeżeń. Spóźniona odpowiedź po wyjściu z menu nie rysuje się.
- **Czysta logika:** `systems/startScoreboard.ts` (`buildStartBoard`, `startBoardLines`); `isSameEntry` przeniesione do `systems/Highscores.ts`. Tworzenie obu tablic w jednym miejscu: `persistence/highscoreBoards.ts` (`createBoardHighscores`, `BOARD_ORDER`) — używa go ekran śmierci i menu.
- **Testy:** `tests/systems/startScoreboard.test.ts` (top, własne, wiersz „Ty”, spadek, nowy rekord, wypadnięcie z listy, porządek aren, format wierszy), `tests/persistence/startScores.test.ts` (`fetchShared` z kolejką i bez sieci, `localEntries`, pamięć miejsca). Build zielony (1400 testów).
- **Przeglądarka (Playwright, Chromium, worker podstawiony):** intro → menu; najpierw „ŁĄCZENIE…” z wynikami lokalnymi, potem wspólna lista: Zbyszek / Ala / Ola, „Ty: 4. Wicio”, „▼ ktoś cię wyprzedził: 2. → 4.”; areny: Wicio na 1. miejscu na złoto. Po przeładowaniu ostrzeżenie znika (zapamiętane 4. miejsce). Smoke (`--floors 1 --seeds 1`, trzech bohaterów) OK.
- **Czeka na ocenę właściciela:** położenie panelu (zasłania wieżę), liczba wpisów (3), ostrzeżenie pokazywane raz.

### Krok 94a — Wyniki bez panelu `#ocena` `#ekran-startowy`

Ocena właściciela: „nie pasuje mi ten widok” — usunąć obramowanie, wyniki przezroczyste, bez dopisku „wszyscy gracze” w tytule. `#ocena`
- Środek menu bez tła i ramki: same wiersze tekstu z ciemnym cieniem (`MENU_PALETTE.textShadow`, `MENU_LAYOUT.scores.shadowBlur`), wieża widoczna w całości.
- Nagłówki listy wspólnej to po prostu „WSPINACZKA” i „ARENY BOSSÓW”; „· ŁĄCZENIE…” zostaje na czas pobierania. Ekran śmierci bez zmian.
- Build zielony (1409 testów); zrzut z Playwrighta: tekst czytelny na tle wieży.

### Krok 94b — Wyśrodkowane tytuły i miniaturki bohaterów `#ocena` `#ekran-startowy`

Prośba właściciela: tytuły list na środku i miniaturki postaci, którymi ustalono wyniki. `#ocena`
- Tytuły „WSPINACZKA” i „ARENY BOSSÓW” (i wiersze bez wyniku: brak wyników, ostrzeżenie) wyśrodkowane; wiersze wyników to wyśrodkowany blok z kolumną miniaturek po lewej (16 px, ten sam kadr co na ekranie śmierci, `MENU_LAYOUT.scores.icon`). Wpis bez bohatera (sprzed kroku 89) albo z nieznanym bohaterem — bez miniaturki, wiersz w tej samej kolumnie.
- Rysowanie miniaturki wydzielone do `effects/heroIcon.ts` (`heroIconTexture`) — korzystają z niego ekran śmierci i menu. `StartBoardLine.hero` niesie bohatera wiersza (`knownHero`).
- **Numeracja:** równoległy wątek balansu też użył numeru 93, więc ten krok (dawniej 93/93a) to **94/94a/94b**.

## Krok 95 — Gniazda wejścia i pad w wersji PC `#sterowanie` `#decyzja`

**Decyzja właściciela (24.10.2026):** wersja mobilna będzie osobną grą w tym samym repozytorium (`src/mobile/`, `mobile.html`), dzieląc logikę z wersją PC. Ocena wcześniejszych prób sterowania dotykowego (gałąź `claude/bold-tesla-xr76xu`, jej kroki „49–49d” to **nie** te same kroki co zasadzki w main) i zgoda na plan: najpierw „gniazda” wejścia w kodzie PC i pad, potem przeniesienie dotyku na aktualny main. `#decyzja`

Co powstało:
- **Pad w walce (`input/InputController.ts`):** lewa gałka albo krzyżak — ruch (analogowy, z martwą strefą), prawa gałka — celowanie, RT — atak LPM (cios, kule, naciąganie łuku), LT albo RB — atak PPM (strzał, promień, salwa), A albo LB — dash, X — interakcja (E). Pad i klawiatura się sumują; celowanie bierze ostatnio używane urządzenie (ruch lub klik myszy oddaje cel myszy, użycie pada — padowi). Bez prawej gałki cel idzie za ruchem, a gdy bohater stoi — zostaje ostatni kierunek. Encje nadal dostają tylko `PlayerActions`; nagrywanie wejść (F9) działa bez zmian.
- **Pad poza walką:** wspólne komendy menu (`MenuCommand`: góra/dół/lewo/prawo, potwierdź, wstecz, dodatkowa, pauza). Menu główne i wybór bohatera tłumaczą klawisze na te same komendy (`menuCommandFromKey`), więc klawiatura działa jak dotąd, a pad (krzyżak lub gałka z powtarzaniem, A, B, Y) dochodzi bez osobnej logiki. Ekran startowy: dowolny przycisk pomija. Pauza: Start — pauza i wznowienie, B — wznów, ↑ ↓ + A — zapis w slocie (znacznik ▶), Y — menu główne. Nagroda za bossa: ← → zaznacza kartę, A wybiera (tylko po uaktywnieniu kart). Ekran śmierci: A — nowa wspinaczka (R), Y — zmiana bohatera (C), B — menu (M); przy wpisywaniu imienia A zapisuje wpisane z klawiatury, B pomija.
- **Ochrona przed przypadkowym wyborem:** przycisk trzymany przy wejściu na ekran liczy się dopiero po puszczeniu (`ButtonEdges`), więc A z wyboru bohatera nie robi dasha, a spust z walki nie wybiera nagrody. Na ekranie śmierci pad czeka `deathInputDelayMs` (1,5 s), żeby dash wciskany w chwili śmierci nie restartował runu. R / C / M i pad nie mogą już wywołać dwóch akcji naraz.
- **Odczyt pada:** prosto z Gamepad API przeglądarki (`input/padSnapshot.ts`), bez wtyczki pada Phasera (jej stan żyje osobno w każdej scenie). Przeglądarka pokazuje pad dopiero po pierwszym wciśnięciu przycisku. Podłączenie i odłączenie pada trafia do dziennika diagnostyki (`gamepad-connected` z nazwą i układem).
- **Liczby w `config/gamepadConfig.ts`:** martwe strefy (ruch 0,2, celowanie 0,35), próg spustów, przyciski akcji, powtarzanie w menu, opóźnienie po śmierci. Standardowy układ W3C (Xbox; na PlayStation A = ✕, B = ○, X = □, Y = △).
- **Pauza:** dwie linie z układem pada, sloty i dolne napisy przesunięte niżej.
- **Czysta logika:** `systems/gamepadInput.ts` (`stickVector`, `ButtonEdges`, `PadGameplayReader`, `padAimDirection`, `combineMovement`, `menuCommandFromKey`, `PadMenuReader`).
- **Testy:** `tests/systems/gamepadInput.test.ts` (20 przypadków: martwa strefa, zbocza i trzymany przycisk, spusty, dash jednorazowy, kierunek celowania, komendy z klawiszy, powtarzanie i próg gałki w menu). Build zielony (1432 testy).
- **Przeglądarka (Playwright, Chromium, wirtualny pad podstawiony pod `navigator.getGamepads`):** menu ↓ ↑ A → wybór bohatera → → A → gra; lewa gałka przesuwa bohatera, prawa obraca cel o 180°, sama lewa gałka obraca cel za ruchem; Start → pauza, ↓ zaznacza slot, B → wznowienie; ruch myszy odbiera celowanie padowi. Nagroda: A przed uaktywnieniem nic nie robi, → → A bierze kartę. Śmierć: A po 0,5 s nic nie robi, Y po 2 s otwiera wybór bohatera. Bez błędów w dzienniku.
- **Następny krok (plan):** wersja mobilna jako osobna strona (`mobile.html`, `src/mobile/`) z dotykiem przeniesionym z gałęzi testowej na te same gniazda; łucznik na dotyku, przycisk pauzy; osobna tablica wyników dla telefonu (wspomaganie celowania).
- **Czeka na ocenę właściciela:** układ przycisków pada, martwe strefy, cel za ruchem bez prawej gałki, 1,5 s na ekranie śmierci. Podpowiedzi na ekranach (HUD, śmierć, wybór bohatera) są nadal klawiaturowe — do decyzji, czy zmieniać je zależnie od urządzenia.

## Krok 96 — Wersja mobilna jako osobna strona `#sterowanie` `#decyzja`

**Decyzja właściciela (24.10.2026):** „Test [pada] odkładam na później, wdrażać wersję mobilną”. Dotyk z gałęzi testowej `claude/bold-tesla-xr76xu` przeniesiony na aktualny kod jako osobna gra w tym samym repozytorium, bez scalania starej gałęzi. `#decyzja`

Co powstało:
- **Dwie strony, jeden kod:** `index.html` → `src/main.ts` (PC), `mobile.html` → `src/mobile/main.mobile.ts` (telefon). Obie startują przez `src/bootstrap.ts` (`startGame`: sceny, zegar pauzy, diagnostyka, strażnik wejścia, pad, skala). Build Vite robi obie strony; gra PC nie zawiera kodu mobilnego (osobny plik `mobile-*.js`). `npm run dev:phone` otwiera `/mobile.html` z dostępem z sieci lokalnej.
- **Gniazda we wspólnym kodzie (niewidoczne na PC):** `input/playerInput.ts` (źródło sterowania; domyślnie `InputController`, telefon podstawia `TouchInput`), `core/platform.ts` (`pc`/`mobile`), w `GameScene`: cele automatycznego celowania (widoczni wrogowie, boss, pies, pajączki), `requestPause()`, `deathChoice` / `deathCommand()` / `submitPlayerName()` dla przycisków śmierci, `heroKit`; `HudData.canInteract` (schody pod bohaterem albo kapliczka, na którą go stać; `ShrineSite.canOffer`), `BossFight.aimTargets`. Napis „M — menu główne” na pauzie da się kliknąć także na PC. `InputController` dostał opcję `mouse: false` (telefon udaje kliknięcia myszą po dotyku).
- **Dotyk (`src/mobile/`, z kroków „49–49d” gałęzi testowej):** pływające gałki — lewa część ekranu ruch, prawa atak (przeciągnięcie celuje, stuknięcie celuje samo w najbliższego widocznego wroga); przycisk STRZAŁ / PROMIEŃ / **SALWA** (łucznik) działa jak gałka: przytrzymaj i przeciągnij w stronę celu, przytrzymanie bez przeciągania celuje samo; ZRYW; E tylko tam, gdzie coś zrobi; **nowy przycisk pauzy** (II pod minimapą, działa po puszczeniu palca). Łucznik: przeciągnięta gałka ataku napina łuk, puszczenie strzela. Dotyk działa też w czarnych pasach obok płótna. Ekran śmierci: przyciski NOWA WSPINACZKA / ZMIEŃ BOHATERA / MENU, a przy pierwszej śmierci PODAJ IMIĘ (okno przeglądarki) / BEZ IMIENIA; napisy klawiszy na telefonie ukryte. Menu, wybór bohatera, nagroda i pauza działają stukaniem (Phaser). Pauza ma opis dotyku zamiast klawiszy.
- **Skala ułamkowa tylko w wersji mobilnej** (`pixelPerfectScale({ fractional })`, wyjątek dopisany do STYLEGUIDE §2), wysokość z `visualViewport`, centrowanie płótna przez CSS, przeliczenie po obrocie i pełnym ekranie; pierwszy dotyk prosi o pełny ekran w poziomie; w pionie plansza „Obróć telefon poziomo”.
- **Osobna tablica wyników telefonu:** tylko lokalna (klucze `….mobile` w `localStorage`, bez workera), bo stuknięcie celujące samo ułatwia grę. Wspólna tablica telefonów — do decyzji.
- **Czysta logika:** `systems/touchAim.ts` (`stickState`, `stickToMovement`, `assistAimDirection`, `touchAimDirection`, `autoAimDirection`), liczby w `config/touchConfig.ts` (`TOUCH_AUTO_AIM_RANGE: 0` wyłącza celowanie samo).
- **Testy:** `tests/systems/touchAim.test.ts` (gałki, wspomaganie w stożku, kolejność gałek, celowanie samo, zasięg 0), skala ułamkowa w `pixelScale.test.ts`, test architektury: żaden plik poza `src/mobile/` nie importuje `@/mobile/`. Build zielony (1664 testy).
- **Przeglądarka (Playwright, emulacja Pixel 7 w poziomie):** płótno 640×360 na pełną wysokość ekranu 863×360 (pasy po bokach); gałka ruchu w lewym pasie rusza bohatera; gałka ataku obraca cel o 180°; SALWA przeciągnięta w dół strzela w dół i zużywa ładunki; przycisk pauzy → pauza, stuknięcie → wznowienie; menu → NOWA WSPINACZKA → karta bohatera → gra stukaniem; śmierć → PODAJ IMIĘ (okno) → wynik w `tower-crawler.highscores.v1.mobile`; ZMIEŃ BOHATERA → wybór bohatera. Wersja PC: test z wirtualnym padem i smoke bez zmian.
- **Czeka na ocenę właściciela (na prawdziwym telefonie):** układ i wielkość przycisków, celowanie samo (zasięg 280 px), opóźnienie 150 ms strzału, pauza pod minimapą, tablica tylko lokalna. Nie wdrożone na Pages.

### Krok 96a — Nowy układ przycisków na telefonie `#ocena` `#sterowanie`

Ocena właściciela po teście na telefonie: sterowanie „lekko kalekie”, nie widać ataku. Prośba: wielkie kółko ataku podstawowego, wyżej i bardziej w prawo atak z PPM, po lewej od kółka dash. „Gra lekko przycina” — do sprawdzenia później. `#ocena`
- **Prawa ręka:** duże kółko ataku LPM (ATAK / KULA / ŁUK) w prawym dolnym rogu, nad nim i w prawo przycisk PPM (STRZAŁ / PROMIEŃ / SALWA), po lewej od kółka ZRYW, nad zrywem E (tylko gdy coś zrobi). Pauza bez zmian. Liczby w `TOUCH_BUTTONS` (`config/touchConfig.ts`).
- **Oba przyciski ataku działają tak samo:** przeciągnięcie w stronę celu celuje ręcznie i atakuje (łucznik: napina łuk, puszczenie strzela), przytrzymanie bez przeciągania po 150 ms atakuje z celowaniem samym, stuknięcie to jeden atak w najbliższego wroga. Niewidoczna strefa ataku na prawej połowie ekranu zniknęła; ruch nadal pływającą gałką po lewej.
- Przy nakładających się strefach dotyku wygrywa przycisk najbliżej kciuka. Opis sterowania na pauzie zaktualizowany.
- **Przeglądarka (emulacja Pixel 7):** kółko przeciągnięte w lewo obraca cel o 180° i tnie; PPM przeciągnięty w górę strzela w górę; ZRYW robi dash; stuknięcie kółka bez wroga w zasięgu atakuje w bieżącym kierunku. Build zielony.
- **Do sprawdzenia:** przycinanie na telefonie (emulacja bez karty graficznej nie da miarodajnego pomiaru).

## Krok 97 — Ciągły atak LPM dla każdego bohatera `#ocena` `#balans` `#czarodziejka` `#lucznik`

**Raport testera (przekazany przez właściciela 24.10.2026):** gra „powtarzalna”, ale „świetna i sprawia kupę frajdy”. Barbarzyńca OP, bo przytrzymanie LPM tnie bez przerwy; Czarodziejka „tragiczna” — kule na LPM mają za długi cooldown, promień słabszy, niż się oczekuje; łucznik „w ogóle tragedia” przez naciąganie. Właściciel się zgadza: łucznik ma strzelać w kółko, kule Czarodziejki do zmiany (pomysły: czwarta kula wybuchowa albo po trzech kulach fala uderzeniowa wokół niej). `#ocena` `#decyzja`

Co powstało:
- **Łucznik — ciągły ostrzał zamiast naciągania:** przytrzymanie LPM strzela od razu i potem co 0,34 s (`BowRepeater` w `systems/Archery.ts`). Co 3. strzała serii jest **mocna** (14 zamiast 8, mocniejszy odrzut, szybsza, przebija; wygląd dawnej strzały z pełnego naciągnięcia), celownik żółknie przed mocną. Puszczenie LPM, dash, paraliż i salwa zaczynają serię od nowa. W trakcie ostrzału 80% prędkości (wcześniej 60% przy naciąganiu). Ostrze dodaje obrażenia obu strzał, Rękawice skracają odstęp. Ok. 29 obrażeń/s w jeden cel (wcześniej ok. 11/s), barbarzyńca ok. 37/s wręcz. Salwa (PPM) bez zmian. Dotyk i pad bez zmian w kodzie: przytrzymany przycisk ataku = ostrzał. Klatki naciągania zostają w arkuszu, gra ich już nie używa.
- **Czarodziejka — seria kul z falą uderzeniową (wariant „po trzech kulach fala”):** przytrzymanie LPM rzuca kule jak dotąd; **rzut ostatniej kuli wyzwala falę uderzeniową wokół niej** (promień 56 px, 16 obrażeń, mocny odrzut, magia — trafia upiory, bez efektów przedmiotów) i wszystkie kule wracają **naraz po 0,6 s** (`OrbSeries` w `systems/Sorcery.ts`). Rytm przy trzymanym LPM: kula, kula, kula + fala, krótki powrót — ok. 1,6 s na serię (wcześniej po trzech kulach jedna kula co 1,5 s). Seria przerwana w połowie odnawia się po jednej kuli co 0,9 s. Ostrze dodaje też obrażenia fali, Rękawice skracają powrót, Kołczan wydłuża serię o kulę. Wygląd: rozchodzący się pierścień (`NOVA_VISUAL`, `CombatEffects.nova`).
- **Promień mocniejszy:** 5 → 8 obrażeń na tick (40/s), zasięg 150 → 170 px, szerokość 8 → 10 px, do 3 s (było 2,5), blokada 1,5 → 1 s, spowolnienie łagodniejsze (0,5 → 0,6).
- **Barbarzyńca bez zmian** — raport mówił, że jest OP, bo tylko on atakuje bez przerwy; teraz każdy bohater ma ciągły LPM. Osłabienie barbarzyńcy do decyzji po teście.
- Modyfikator piętra wydłużający odnawianie działa też na powrót serii kul. Opisy ataków na ekranie wyboru zaktualizowane.
- **Testy:** `tests/systems/archery.test.ts` (strzała zwykła i mocna, `BowRepeater`: od razu i co odstęp, co 3. mocna, reset serii, `strongEvery: 0`, przedmioty, DPS łucznika poniżej barbarzyńcy), `tests/systems/sorcery.test.ts` (`OrbSeries`: fala przy ostatniej kuli, powrót naraz, odnawianie po jednej, Kołczan i nowe czasy; fala rani i odpycha od środka; przedmioty i modyfikator piętra). Build zielony (1668 testów).
- **Przeglądarka (Playwright, Chromium):** łucznik z trzymanym LPM przez 3 s — 9 strzał co ok. 0,37 s, co trzecia 14 obrażeń z przebiciem; Czarodziejka — 6 kul i 2 fale. Bez błędów.
- **Czeka na ocenę właściciela i testera:** tempo ostrzału i siła mocnej strzały, promień i obrażenia fali, czas powrotu kul (0,6 s), czy barbarzyńca dalej odstaje. Pomysł z czwartą, wybuchową kulą — nie zrobiony, do rozważenia, jeśli fala się nie sprawdzi. Zarzut „gra powtarzalna” zapisany w backlogu — do osobnego kroku, właściciel przekaże więcej uwag testera.

## Krok 98 — Ultimate pod R `#decyzja` `#balans` `#czarodziejka` `#lucznik`

**Wrażenia właściciela po kroku 97 (25.10.2026):** test „spoko”, ale walka zrobiła się monotonna — potrzebna kolejna mechanika zabijania. Pomysł: klawisz R jako ultimate. Barbarzyńca — szał (seria ataków, żeby szybko wykończyć bossa, z jakąś niewrażliwością); Czarodziejka — tarcza albo „gigawybuch”; łucznik — totem, który pokazuje się zamiast niego i zawsze przejmuje aggro. `#decyzja`

Co powstało:
- **Pasek mocy** (`UltimateGauge` w `systems/Ultimate.ts`, liczby w `config/ultimateConfig.ts`): pełny na starcie piętra i areny, potem ładuje się sam w 50 s, a każdy zabity wróg dokłada 5%. W trakcie działania ultimate pasek stoi. HUD: kwadrat z literą R za liczbą HP — wypełnia się od dołu, pełny świeci złotem i pulsuje.
- **Barbarzyńca — Szał** (5 s): ciosy co 0,65 dawnego czasu i ×1,35 obrażeń (strzał też), chód ×1,2, nietykalność, czerwona poświata. Loadout przelicza scena (`applyRage`), więc przedmioty zdobyte w szale też działają.
- **Czarodziejka — Supernowa i tarcza:** wybuch wokół niej (130 px, 70 obrażeń, mocny odrzut, magia — trafia upiory), potem 3 s tarczy (nie przyjmuje trafień, błękitna poświata).
- **Łucznik — Totem** (7 s): stawia totem w miejscu, w którym stoi. Zwykli wrogowie, boss i dog Barona celują w totem zamiast w łucznika (`aggroTarget` w `EnemyManager` i `BossFight`). Totem strzela co 0,4 s w najbliższego widocznego wroga w zasięgu 240 px (10 obrażeń, magia, bez statusów i leczenia z przedmiotów). Wygląd: geometryczny placeholder (słup z jarzącym się okiem, pasek czasu).
- **Sterowanie:** klawiatura **R** (na ekranie śmierci R nadal restartuje — tam gracz nie żyje), pad **Y**, telefon: przycisk SZAŁ / NOVA / TOTEM nad dużym kółkiem (`TOUCH_BUTTONS.ultimate`), złoty, gdy pasek jest pełny. Nagrywanie wejść zapisuje R jako jednorazowe wciśnięcie. Opisy: linia R na kartach wyboru bohatera, pomoc w HUD, pauza (klawiatura, pad, dotyk).
- **Diagnostyka:** `diag.note('ultimate', { kind })`.
- **Testy:** `tests/systems/ultimate.test.ts` (pasek: czas, zabicia, użycie, stoi w trakcie działania, pełny na starcie; różne ultimate i opis R u każdego; nietykalność szału i tarczy, totem bez; szał mnoży loadout; cel totemu), nagrywanie R w `inputRecorder.test.ts` (test złapał błąd: rejestrator gubił samo wciśnięcie R), ekran wyboru: LPM, PPM i R. Build zielony (1682 testy).
- **Przeglądarka (Playwright, arena 1):** R przy pełnym pasku — barbarzyńca: odnowienie ciosu 320 → 208 ms i nietykalność; Czarodziejka: boss 300 → 230 HP, tarcza; łucznik: totem przejmuje cel bossa i oddaje 9 strzał w ok. 3 s. Telefon (emulacja Pixel 7): przycisk TOTEM świeci. Bez błędów. Opisy na kartach wyboru skrócone, żeby mieściły się w karcie.
- **Czeka na ocenę właściciela:** czas ładowania (50 s, 5% za wroga, pełny na starcie piętra), siła szału i nietykalność przez cały szał, obrażenia Supernowej, czas i siła totemu, wygląd totemu (placeholder — do generatora, jeśli się przyjmie), miejsce przycisku na telefonie. Pomocnicy bossa (pajączki, kokony spiżarni) nie ładują paska.

---

### Krok 98a — Gracz nie wypada poza zamkniętą arenę `#ocena` `#straznik-bram`

**Zgłoszenie właściciela (25.10.2026, Arena 5, Czarodziejka):** dash w trakcie, gdy Strażnik Bram na niego szarżował (chyba razem z pomocnikiem) — gracza przerzuciło za kratę, do korytarza. Stamtąd jego kule nie trafiały (boss jest nietykalny spoza areny, krok 86), a ciosy bossa tak — zginął. Zrzuty: gracz w korytarzu pod opuszczoną kratą. `#ocena`

Przyczyna: krata to jeden kafel kolizji, a Arcade rozdziela ciało z kaflem tylko z ograniczonym zapasem (`TILE_BIAS`). Gdy w jednej klatce zsumują się dash, odrzut i napór ciała bossa (kolizja gracz–boss rozpycha oba ciała), środek gracza przechodzi przez kafel i fizyka wypycha go już po drugiej stronie.

Co powstało:
- **Bezpiecznik położenia gracza** (`systems/PlayerContainment.ts`, czysty): co klatkę sprawdza kafel pod środkiem ciała gracza. Dozwolony zapamiętuje; z niedozwolonego cofa gracza na ostatnie dozwolone miejsce (`body.reset`). Niedozwolone są kafle kolizji (mur, opuszczona krata), a przy opuszczonych kratach areny — wszystko poza areną.
- `ArenaGates.sealed` mówi scenie, czy kraty są opuszczone; `GameScene.keepPlayerContained` woła bezpiecznik po kratach, przed pociskami.
- Bezpiecznik działa na całym piętrze, więc łapie też przepchnięcie przez zwykły mur.
- **Diagnostyka:** każde cofnięcie to `diag.note('player-unstuck', { floor, sealed }, 'warn')` — w raporcie F9 widać, jak często fizyka przepuszcza gracza.
- Pociski i ataki bossa nie zmieniły się: Strażnik bije strefami na arenie, a bomby kultystów celowo lecą zza krat galerii. Problem „jego ataki przechodzą, moje nie” znika, bo gracz nie może już znaleźć się za kratą.
- **Testy:** `tests/systems/PlayerContainment.test.ts` (dozwolony kafel, cofnięcie po przerzuceniu za kratę, brak punktu odniesienia, zmiana reguły przy opadnięciu krat). Build zielony (1688 testów).
- **Przeglądarka (Playwright, piętro 5, `?seed=7&floor=5&boss=1&hero=sorceress`):** kraty opadają, gracz przerzucony na kafel korytarza za kratą wraca na kafel areny tuż przy kracie; w dzienniku jedno `player-unstuck`. Bez błędów.
- **Czeka na test właściciela:** czy sytuacja z Areny 5 się nie powtarza.

---

### Krok 97a — Areny bossów bez minimapy `#decyzja` `#areny`

**Właściciel (25.10.2026):** „Na arenie nie potrzebujemy widoku minimapy. Minimapa na arenie ma być wyłączona.” `#decyzja`

Co powstało:
- W trybie **Areny bossów** gra nie tworzy minimapy (`GameScene`: `minimap = null`, gdy `bossRush`), więc HUD jej nie rysuje — ani mgły, ani znaczników. Na zwykłych piętrach (wspinaczka, wybór piętra, sloty) minimapa bez zmian.
- Na telefonie przycisk pauzy zostaje na swoim miejscu (pod pustym rogiem).
- **Testy:** zmiana tylko w scenie Phasera, bez nowej logiki czystej. Build zielony (1668 testów). Przeglądarka (Playwright): `?mode=arenas` — HUD minimapy pusty, zwykłe piętro — minimapa rysowana, bez błędów.
- **Czeka na test właściciela.**

---

## Krok 99 — Tarczownik szarżuje zamiast skakać `#ocena` `#balans` `#elity`

**Ocena właściciela (25.10.2026):** Tarczownik to najtrudniejszy i „antyludzki” wróg, psuje przyjemność z gry („byle nie on”) — nie challenge, tylko irytacja. Nie da się go zajść od boku: skacze i od razu obraca się w stronę gracza. Pomysł `#decyzja`: zamiast skakać niech szarżuje z cooldownem; po uniku wbija się w ścianę. Bomby rzucane przez innych wrogów mają go ranić. Na później: czytelniejsze animacje eksplozji (rozmyły się).

Co powstało:
- **Szarża** (`systems/ShieldCharge.ts`, czysta logika; liczby w `ELITE_CONFIG.shield.charge`): gdy gracz jest 70–220 px przed tarczą (w stożku ±30°), Tarczownik staje na 0,75 s i pokazuje tor (czerwony pas szerokości wroga, ucięty na ścianie, `SHIELD_CHARGE_VISUAL`), potem pędzi po prostej (400 px/s, do 300 px) w kierunku zapamiętanym na początku zamachu.
  - Trafienie: obrażenia ciosu ×1,2 i mocny odrzut (320), potem 0,5 s postoju. Dash i nietykalność chronią — wtedy biegnie dalej.
  - Unik i ściana: **ogłuszenie 1,8 s** (wstrząs, napis „Ogłuszony!”, chłodny odcień), tarcza zostaje skierowana w ścianę — plecy odsłonięte. Wybieg bez ściany: 0,9 s postoju. Kolejna szarża po 2,6 s od końca postoju.
  - W biegu trafienia go nie zatrzymują (jak skok ogara); bliżej niż 70 px zostaje zwykły cios.
- **Wolniejszy obrót:** 100 → 55°/s, a w trakcie szarży (zamach, bieg, ogłuszenie, postój) tarcza stoi w miejscu. Gracz za plecami nie dostaje szarży od razu — Tarczownik musi się najpierw powoli obrócić.
- **Koniec skakania:** ogar z Piekła z cechą Tarczownika traci skok — dostaje zwykły cios (`applyElite`, `ELITE_CONFIG.shield.bash`); jedyny „doskok” to szarża z telegrafem.
- **Bomby ranią Tarczownika:** bomba smolna kultysty i wybuch Wybuchowej elity zadają mu podwójne obrażenia (`bombDamageMultiplier: 2`), tarcza ich nie zatrzymuje (`Hit.unblockable` — wybuch z góry). Wciągnięcie go pod bombę się opłaca. Innym wrogom bomby nadal nie szkodzą.
- Podpowiedź przy pierwszym spotkaniu: „szarżuje — uskocz, wbije się w ścianę”.
- **Testy:** `tests/systems/shieldCharge.test.ts` (start tylko w zasięgu i przed tarczą, telegraf, ściana → ogłuszenie i odnowienie od jego końca, wybieg, blokada przez innego wroga, trafienie, balans obrotu; ogar z tarczą bez skoku; obrażenia bomby). Build zielony (1693 testy).
- **Przeglądarka (Playwright, `?seed=7&floor=5&hero=archer`, Tarczownik postawiony w pokoju):** gracz stoi — szarża trafia; gracz uskakuje w trakcie zamachu — Tarczownik wbija się w ścianę, ogłuszony 1,8 s, cios od tyłu wchodzi w całości (20 z 20); wybuch obok — 2× obrażeń. Bez błędów w konsoli.
- **Czeka na ocenę właściciela:** czas telegrafu (0,75 s), długość ogłuszenia (1,8 s), siła szarży, obrót 55°/s.
- **Na później (zanotowane):** czytelniejsze animacje eksplozji (bomby kultystów, wybuch elity, kokony) — `#ocena`.

---

## Krok 100 — Nowa nazwa gry: TOP DOWN `#decyzja` `#nazwa`

**Decyzja właściciela (2026-10-25):** gra nie nazywa się już „Tower Crawler”, tylko **TOP DOWN**. Nazwa podkreśla cykl gry — najpierw w górę wieży, potem w dół — a „down” ma też drugie znaczenie (największy upadek).

**Co się zmieniło:**
- tytuł karty przeglądarki w `index.html` i `mobile.html` („TOP DOWN”, „TOP DOWN — telefon”);
- nagłówek raportu F9 (`systems/Diagnostics.ts`) i przykładowy raport w `tests/worker/reports.test.ts`;
- nagłówki `README.md`, `docs/GDD.md` (już bez „tytuł roboczy”), `docs/DEVLOG.md`, `CLAUDE.md`; nazwa pakietu `top-down` w `package.json`;
- ekran startowy już wcześniej pokazywał napis TOP / DOWN (`config/splashConfig.ts`).

**Celowo bez zmian:** klucze `localStorage` `tower-crawler.*` (zapisy, wyniki, imię, postęp bossów, diagnostyka), adres workera `tower-crawler-scores.wvytz.workers.dev` i baza D1 `tower-crawler-scores`. Zmiana tych nazw skasowałaby graczom zapisy i odcięła wspólną tablicę wyników.

**Weryfikacja:** `npm run build` (typy + testy + build).

## Krok 101 — Co-op, etap C0: drużyna zamiast gracza `#decyzja` `#coop`

**Decyzje właściciela (2026-10-26)** po planie co-opu (dokument „TOP DOWN — plan co-opu dla 2 graczy”):
1. tylko **lokalny** co-op; online teraz nie interesuje;
2. **wspólny ekran ze smyczą** (kamera na środku między bohaterami);
3. **powalenie i wskrzeszanie** przez partnera — run kończy się, gdy leżą obaj;
4. trudność w co-opie: **więcej HP** wrogów i bossów **oraz 1 wróg więcej na pokój** (tylko w co-opie; solo dalej 1–2 na pokój);
5. **każdy zbiera przedmioty dla siebie**;
6. **bohaterowie muszą być różni**;
7. **osobna tablica wyników** co-op;
8. co-op **tylko w domyślnej wspinaczce** (bez aren bossów i wyboru piętra);
9. **wersja mobilna pominięta**.
Otwarte drobiazgi (rozstrzygniemy w trakcie): mikstura leczy jednego czy obu, HP po wskrzeszeniu, karty za bossa naraz czy po kolei.

**Praca na osobnej gałęzi** (decyzja właściciela: co-op nie może zepsuć gry). Etapy C0–C8 z planu; C0 to przebudowa bez zmiany zachowania gry solo.

**Co powstało:**
- `systems/Party.ts` (czysty): żywi członkowie, koniec runu (`isPartyDown`), najbliższy żywy bohater i cel wroga (`targetMember`: najbliższy żywy, a gdy nikt nie żyje — pierwszy gracz, jak dotąd w solo); testy `tests/systems/party.test.ts`;
- `entities/Party.ts`: drużyna bohaterów w scenie (`leader`, `living`, `isDown`, `nearestLiving`, `targetFor`); solo = `new Party([player])` w `GameScene`;
- menedżerowie walki dostają `party` zamiast `player`: wrogowie (`EnemyManager`), boss (`BossFight`), pajączki, pociski, pułapki, paleniska, kokony, purchawki, pajęczyny, psy w ścianach, pająki z sufitu, zasadzka, ukryta komnata, kraty areny, łupy;
- zasada: **zagrożenia ranią każdego żywego bohatera w zasięgu**, **wrogowie i boss celują w najbliższego żywego**, wyzwalacze (kokony, purchawki, psy, płyty strzałek, ukryta komnata, zasadzka, start walki z bossem) reagują na **dowolnego** żywego bohatera; `onPlayerHit` dostaje trafionego bohatera;
- łup zbiera najbliższy żywy bohater, który może go wziąć (`canCollect(drop, collector)`; mikstura — tylko ranny); na razie wszystko trafia do wspólnego runu jak dotąd (podział — etap C4).

**Celowo na później (oznaczone w kodzie „etap C…”):** ataki bohatera i nietykalność bossa spoza areny sprawdzają pierwszego gracza (C2: atakujący bohater), kraty areny i pająki z sufitu pilnują pierwszego żywego (C3), kapliczka, ultimate, światło/mrok, minimapa, kamera i HUD zostają przy pierwszym graczu (C2–C5).

**Testy:** 7 nowych (`party.test.ts`), razem 1703.

**Weryfikacja:** `npm run build` (typy + testy + build); `npm run smoke -- --floors 8 --seeds 1` — wszyscy trzej bohaterowie przechodzą piętra 1–8 bez błędów.

## Krok 102 — Co-op, etap C1: sterowanie dla dwóch graczy `#coop` `#sterowanie`

**Co powstało:**
- `config/coopConfig.ts`: `maxPlayers` (2), przyciski dołączania (A, Start) i wyjścia (B) na padzie;
- `systems/coopDevices.ts` (czysty): urządzenie gracza (`InputDevice`: klawiatura z myszą albo pad o indeksie), sterowanie bohatera (`PlayerDevices`; solo `SOLO_DEVICES` — klawiatura, mysz i pierwszy pad naraz, jak od kroku 95), drużyna przed startem (`CoopRoster`: pierwsze urządzenie = P1, drugie = P2, wyjście P1 przesuwa P2 na jego miejsce) i odczyt dołączania (`CoopJoinReader`: zbocza przycisków na każdym padzie osobno, trzymany przycisk liczy się po puszczeniu);
- `input/padSnapshot.ts`: odczyt pada o danym indeksie i wszystkich padów naraz;
- `InputController` dostaje `devices`: gracz z padem nie czyta klawiatury ani myszy, gracz z klawiaturą — żadnego pada; bez `devices` działa jak dotąd (solo);
- `createPlayerInput(scene, devices?)` — gniazdo sterowania przyjmuje urządzenia bohatera (wersja mobilna je pomija);
- `input/CoopJoinInput.ts`: nasłuch dołączania w scenie (pady + Enter/Spacja, Esc) — użyje go ekran wyboru co-op w etapie C5.

**Gra solo bez zmian:** scena gry dalej tworzy sterowanie bez `devices`.

**Testy:** 10 nowych (`coopDevices.test.ts`), razem 1718.

**Weryfikacja:** `npm run build`; w przeglądarce z podstawionymi dwoma padami: sterowanie z `padDevice(1)` czyta tylko drugi pad (ruch z jego gałki), z klawiatury — żadnego pada, solo — pierwszy pad; `npm run smoke -- --floors 3 --seeds 1`.

## Krok 103 — Co-op, etap C2: drugi bohater, kamera ze smyczą, światło dla obu `#coop`

**Co powstało:**
- **tryb testowy co-op:** `?hero=barbarian&coop=archer` (z `?seed=`/`?floor=` też) — P1 gra klawiaturą z myszą, P2 pierwszym padem; tylko wspinaczka (decyzja właściciela); run jest testowy (bez tablicy) do czasu tablicy co-op w etapie C7; ekran dołączania i wyboru dla dwóch — etap C5;
- **różni bohaterowie** (decyzja właściciela): `systems/Coop.ts` `partnerHero` — gdy P2 chce tego samego bohatera co P1, dostaje następnego z ekranu wyboru; `freshCoop` — partner bez przedmiotów i z pełnym HP;
- `FloorSceneData.coop` (`CoopSceneData`: partner — bohater, przedmioty, HP — i urządzenia graczy) przechodzi na kolejne piętro i do nowego runu po śmierci;
- `combat/HeroCombat.ts`: walka jednego bohatera wydzielona z `GameScene` (cios, strzał, kule, strzały i salwa, promień, fala, Burzowy pęd, Wampirzy kieł, ultimate, loadout) — solo jeden, co-op po jednym na gracza; cele ataków podaje scena (`HeroStrikeTargets`) w tej samej kolejności co wcześniej;
- **nietykalność bossa spoza areny** (krok 86) liczy się dla atakującego bohatera: metody `BossFight` dostają `attacker`, pociski gracza pamiętają strzelca (`PlayerShotManager`, także strzały totemu); kieł i rozprysk kuli działają dla strzelca;
- **wspólna kamera ze smyczą** (decyzja właściciela): `systems/CoopCamera.ts` — kamera idzie za środkiem między żywymi bohaterami (`partyFocus`), smycz (`leashPair`) nie pozwala im się rozejść poza kadr: cofa tego, kto się oddala (partner nie jest ciągnięty), przy ruchu obu dzieli nadmiar; zapas na sylwetki `COOP_CONFIG.leashMarginPx` (48×40 px, przy zoomie 2 odstęp do 384×190 px); zoom zostaje 2,0;
- **światło dla obu:** `LightingOverlay.render` wyciera krąg światła każdego żywego bohatera (też mrok zasadzki), `EnemyVisibility` liczy najjaśniejsze światło (`partyVisibility` w `systems/lighting.ts`);
- minimapę odkrywają obaj; run kończy się, gdy padną obaj (`party.isDown`) — wskrzeszanie w etapie C4.

**Celowo na później:** HUD pokazuje tylko P1 (etap C5); schody i kapliczka reagują na P1, łupy idą do runu P1 (etap C4); powalony partner wchodzi na kolejne piętro z 1 HP (zasady wskrzeszania — C4); balans co-opu (C6).

**Gra solo bez zmian:** jedna `HeroCombat`, kamera za graczem jak dotąd; testy i smoke.

**Testy:** 18 nowych (`coopCamera.test.ts`, `coop.test.ts`, `partyVisibility` w `lighting.test.ts`), razem 1736.

**Weryfikacja:** `npm run build`; w przeglądarce `?seed=7&hero=barbarian&coop=archer` z podstawionym padem — dwóch bohaterów, P2 chodzi i strzela padem, P1 klawiaturą, kamera między nimi, smycz cofa odsuniętego o 600 px partnera do 384 px; `npm run smoke -- --floors 8 --seeds 1` (solo, wszyscy bohaterowie).

## Krok 104 — Co-op, etap C3: kraty, zasadzki i pająki z sufitu dla dwóch `#coop`

**Co powstało:**
- **kraty areny i zasadzki:** opadają, gdy w głąb pokoju wejdzie którykolwiek żywy bohater; partnera spoza pokoju (także powalonego) gra przenosi wtedy obok bohatera w środku, z błyskiem w obu miejscach (`gatherParty` w `GameScene`, czyste `straysOutside` i `spotBeside` w `systems/Party.ts`, zapas `COOP_CONFIG.gatherMarginTiles`); nikt nie zostaje odcięty od walki ani zamknięty na zewnątrz;
- **pająki z sufitu:** pokój wyznacza pierwszy żywy bohater w zwykłym pokoju, a kolejne zrzuty celują na zmianę w każdego bohatera z tego pokoju (`CeilingDropManager`); obrażenia przy lądowaniu dostaje każdy w cieniu;
- **aggro** było gotowe od etapu C0: wróg i boss celują w najbliższego żywego bohatera, totem łucznika wabi wszystkich.

**Gra solo bez zmian:** jedyny bohater zawsze jest kotwicą, nikogo nie trzeba ściągać, zrzuty celują w niego.

**Testy:** 2 nowe w `party.test.ts`.

## Krok 105 — Co-op, etap C4: powalenie i wskrzeszanie, łupy dla każdego `#coop`

**Co powstało:**
- **powalenie i wskrzeszanie** (decyzja właściciela): bohater z zerowym HP leży (wrogowie go ignorują), nad nim pulsuje krąg zasięgu; partner stojący w kręgu (30 px) przez 3 s podnosi go z 40% HP i 1,5 s nietykalności, bez statusów; odejście cofa postęp trzy razy wolniej (`systems/Revive.ts`, `COOP_CONFIG.revive`, `Player.revive`, `Health.revive`); run kończy się, gdy padną obaj; kamera i smycz trzymają żywego przy powalonym, powalony ma swój krąg światła;
- **łupy dla każdego** (decyzja właściciela): mikstura leczy i przedmiot trafia do tego, kto go podniósł; złoto idzie do wspólnej sakiewki runu (wynik drużyny); przedmioty partnera jadą z nim na kolejne piętro (`partnerItems`, `CoopPartnerSnapshot.items`);
- **kapliczka:** ofiarę składa najbliższy żywy bohater przy kapliczce swoim E, ze wspólnego złota, i to on dostaje przedmiot (`ShrineSite` na drużynie);
- **nagroda za bossa:** każdy bohater wybiera swoją kartę — najpierw P1, potem P2 (napis „P2 — Łucznik wybiera”, `RewardSceneData.picker`), każdy z osobnego losowania;
- **schody:** wchodzi żywy bohater, który na nich stoi, swoim E; gdy partner leży, napis „Najpierw podnieś partnera” i schody czekają;
- komunikat przedmiotu w co-opie z numerem gracza („P2: Buty”).

**Decyzje w trakcie (do oceny właściciela):** mikstura leczy tego, kto ją podniósł; 40% HP po wskrzeszeniu; karty bossa po kolei.

**Gra solo bez zmian:** jedyny bohater zbiera wszystko do runu, kapliczka i schody reagują na niego, jedna karta nagrody.

**Testy:** 4 nowe (`revive.test.ts`), razem 1744.

**Weryfikacja:** w przeglądarce (`?seed=7&hero=barbarian&coop=archer`): powalony P2 nie kończy runu, P1 obok podnosi go po 3 s z 34/85 HP; buty podniesione przez P2 trafiają do jego przedmiotów; dwie karty bossa po kolei — Serce dla P1, Ostrze dla P2, gra rusza dalej.

## Krok 106 — Co-op, etap C5: menu co-op, ekran dołączania i HUD dla dwóch `#coop`

**Co powstało:**
- **menu główne:** nowa pozycja „CO-OP · 2 GRACZY” pod nową wspinaczką (`MenuEntry.Coop`; na telefonie wygaszona — decyzja właściciela: bez wersji mobilnej); odstęp wierszy menu 31 px, żeby siedem pozycji zmieściło się w panelu;
- **ekran co-opu** (`scenes/CoopSelectScene.ts`, czyste `systems/coopLobby.ts`): gracz dołącza swoim urządzeniem — Enter na klawiaturze albo A na padzie (każdy pad osobno), wybiera bohatera ← → i potwierdza gotowość; bohaterowie są zawsze różni (wybór przeskakuje bohatera partnera — decyzja właściciela); Esc / B cofa gotowość, potem zwalnia miejsce, bez graczy — powrót do menu; gdy obaj są gotowi, zaczyna się wspinaczka od piętra 1 (tylko domyślny tryb); karty w kolorach graczy (P1 zielony, P2 niebieski), pod kartami urządzenie i stan każdego gracza;
- **HUD dla dwóch:** przy pasku P1 napis „P1 · Barbarzyńca”, w prawym dolnym rogu panel P2 — imię, HP, dash, ultimate, przedmioty; powalony P2 — czerwony napis „POWALONY” i zielony pasek wskrzeszania; na minimapie niebieska kropka P2;
- na ekranie śmierci C (zmiana bohatera) w co-opie wraca na ekran co-opu.

**Gra solo bez zmian:** HUD bez napisu P1 i bez panelu P2; ekran wyboru bohatera jak dotąd.

**Testy:** 4 nowe (`coopLobby.test.ts`) i poprawiony `mainMenu.test.ts`.

**Weryfikacja:** w przeglądarce z podstawionym padem: menu z pozycją co-op; na ekranie co-opu Enter (P1, klawiatura) i A (P2, pad 1), P2 przechodzi na łucznika, obaj gotowi — gra startuje z barbarzyńcą (klawiatura z myszą) i łucznikiem (pad 0); panel P2 z przedmiotami i stanem powalenia.

## Krok 107 — Co-op, etap C6: więcej HP i jeden wróg więcej na pokój `#coop` `#balans`

**Co powstało (decyzja właściciela z kroku 101, p. 4):**
- `COOP_CONFIG.balance`: wrogowie ×1,4 HP (także elity i upiory zasadzki), bossowie ×1,7 HP, w każdym pokoju 1 wróg więcej (1–2 → 2–3);
- czyste `systems/CoopBalance.ts` (`withHpMultiplier`, `withExtraEnemies`, `SOLO_BALANCE`); `EnemyManager` i `BossFight` dostają mnożnik w zależnościach, `GameScene` dokłada wroga w planie spotkań tylko w co-opie;
- obrażenia wrogów bez zmian — dwóch bohaterów to też dwa cele.

**Uzasadnienie liczb:** dwóch bohaterów zadaje mniej więcej dwa razy więcej obrażeń, a wrogów jest o połowę więcej, więc HP rośnie mniej niż dwukrotnie — walka ma trwać podobnie jak solo; boss jest jeden, więc rośnie mocniej. Do strojenia po teście właściciela (zasada „nie łagodź trudności” zostaje).

**Gra solo bez zmian:** mnożniki 1 i bez dodatkowych wrogów (test `coopBalance.test.ts`).

**Testy:** 3 nowe (`coopBalance.test.ts`).

## Krok 108 — Co-op, etap C7: osobna tablica co-op i zapis z partnerem `#coop` `#decyzja`

**Co powstało:**
- **osobna tablica co-op** (decyzja właściciela): `HIGHSCORE_BOARDS.coop` (lokalnie `tower-crawler.coop-highscores.v1`, wspólnie `/coop-scores`); wynik drużyny = wspólne złoto w chwili, gdy padną obaj; wpis ma bohatera P1 (`hero`) i P2 (`partner`, nowe pole `ScoreEntry`); ekran śmierci — nagłówek „NAJLEPSZE DRUŻYNY”; na środku menu trzecia lista „CO-OP”;
- run co-op z menu trafia na tablicę co-op (nigdy na tablicę wspinaczki); tryb testowy z adresu `?coop=` zostaje bez tablicy;
- **worker:** trasa `/coop-scores` (tabela `coop_scores` z kolumną `partner`, migracja `worker/migrations/0004_coop_scores.sql`, `schema.sql`); `validate` przyjmuje `partner` tym samym wzorcem co bohater; **worker czeka na wdrożenie** — do tego czasu tablica co-op działa lokalnie, a wpisy czekają w kolejce wysyłki;
- **zapis gry:** punkt kontrolny i sloty pamiętają partnera (`SaveData.coop`: bohater, przedmioty, HP); uszkodzony partner unieważnia zapis; opis zapisu „Barbarzyńca + Łucznik · Piętro 3”; wczytany co-op startuje z P1 na klawiaturze z myszą i P2 na padzie.

**Gra solo bez zmian:** wpisy bez `partner`, zapisy bez `coop`, tablice wspinaczki i aren jak dotąd.

**Testy:** 2 nowe w `saveGame.test.ts`, 2 asercje w `tests/worker/index.test.ts`.

## Krok 109 — Co-op, etap C8: smoke z dwoma botami i wersja testowa w podkatalogu `#coop` `#diagnostyka`

**Co powstało:**
- `npm run smoke -- --coop`: każdy bohater gra z następnym z listy jako P2 (barbarzyńca + Czarodziejka, Czarodziejka + łucznik, łucznik + barbarzyńca); P2 steruje podstawionym padem (losowy ruch, celowanie, RT/LT/A), obaj bohaterowie lecą do każdego pokoju i na arenę, obie karty bossa są wybierane po kolei, schody — gdy obaj stoją obok; na starcie każdego piętra bot powala P2 i sprawdza, że P1 obok go podnosi; sweep pięter przenosi co-op;
- `npm run deploy:pages -- --subdir coop`: wersja testowa z gałęzi w podkatalogu `gh-pages` (`/topdown/coop/`) — klon obecnej gałęzi, wymiana tylko podkatalogu, zwykły push; główna gra zostaje bez zmian (uwaga: zwykłe `npm run deploy:pages` nadpisuje całą gałąź i usuwa podkatalog);
- `worker/README.md`: kolejność wdrożenia tablicy co-op (migracja `0004`, potem `wrangler deploy`).

**Weryfikacja:** `npm run smoke -- --floors 8 --seeds 1 --coop` (trzy pary, 8 pięter, wskrzeszanie na każdym piętrze) i solo `npm run smoke -- --floors 8 --seeds 1`.

## Krok 110 — Hitboxy ataków bossów zgodne z grafiką, nowe telegrafy i wybuchy `#ocena` `#balans`

**Ocena właściciela i testerów (26.10.2026):** dwie osoby dostały obrażenia od bossa, stojąc poza czerwonym kołem; właściciel też miał takie wrażenie. Prośba: skorygować hitboxy i poprawić wygląd ataków bossów. Połączone z zanotowaną w kroku 99 oceną „eksplozje nieczytelne, rozmyte”.

**Przyczyny (zbadane w kodzie):**
- **Strefa łapała 12 px za czerwonym obrysem.** Trafienie liczyło przecięcie koła strefy z kołem o promieniu połowy ciała fizycznego gracza (`PLAYER_SIZE / 2` = 12 px), mierzonym od środka sprite'a. Gracz, którego postać i cień stały wyraźnie za kreską, nadal był trafiony. Przy małych strefach (hak Kata ma promień 14, grad sztyletów — 18) faktyczny zasięg był prawie dwa razy szerszy niż rysunek.
- **Mierzone od środka postaci, nie od stóp.** Strefy leżą na ziemi, a gracz ocenia swoje położenie po cieniu. Głowa postaci stojącej pod kołem „wchodzi” w czerwień w rzucie z góry, choć stopy są poza nią — i odwrotnie.
- **Pociski trafiały róg prostokąta 24×24.** Ciało fizyczne gracza to kwadrat, a postać ma ok. 16 px szerokości; kula przelatująca obok ramienia (po skosie) trafiała.
- Czas trafienia i środki stref były zgodne z telegrafem (sprawdzone: skok, hak, smuga, kokony) — problem był wyłącznie w kształcie strefy trafienia gracza.

**Co powstało:**
- **Strefa trafienia bohatera** (`HERO_HURTBOX` w `config/combatConfig.ts`, czysta logika `systems/Hurtbox.ts`): strefy na ziemi (ataki bossów, wybuchy pajączków, bomby kultystów, wybuch Wybuchowej elity, pająki z sufitu) łapią **ślad stóp** — środek cienia (4 px pod środkiem) z promieniem 5 px; czerwień musi przykryć cień. Pociski i skok doga trafiają **tułów** (koło 8 px); prostokąt fizyki zostaje tylko do ruchu i ścian. Teren i pułapki (paleniska, plamy ognia, chmury purchawek, kolce) oraz spowolnienie z kokonów leża bez zmian.
- **Telegraf** (`effects/AreaTelegraph.ts`, wspólny dla bossów, pajączków, kokonów, palenisk, purchawek, bomb i wybuchów elit; wygląd w `AREA_TELEGRAPH_VISUAL`): czerwony brzeg w całości wewnątrz strefy, tuż za nim ciemna obwódka w kolorze obrysu postaci — styk to dokładny zasięg, czytelny także na czerwonym bazalcie Piekła; przez ostatnie 180 ms brzeg miga jasno (zaraz uderzy).
- **Obrys sumy kół** (`systems/AreaOutline.ts`): hak Kata i smuga Barona to łańcuchy nachodzących kół — telegraf i wybuch rysują jeden zewnętrzny obrys zamiast plątaniny okręgów.
- **Wybuch zamiast rozmytego błysku** (`CombatEffects.blast`, `BLAST_VISUAL`): 4 klatki skokowo co 60 ms — jasny błysk do samego brzegu, ogień, pierścień fali, iskry; nic nie wychodzi poza promień obrażeń. Używają go ataki bossów, wybuchy pajączków, bomby kultystów i wybuch Wybuchowej elity (kokony, kraty, łupy zostają przy starym błysku).
- `isHitByAreaStrike` (stara reguła) usunięty.
- **Testy:** `tests/systems/hurtbox.test.ts` (ślad stóp pod cieniem każdego bohatera, brzeg strefy, stopy vs głowa, róg prostokąta), `tests/systems/areaOutline.test.ts` (łańcuch kół, łuk przez kąt 0, koło w kole); balans tasaka Pożeracza liczony ze śladem stóp. Build zielony (1772 testy).
- **Przeglądarka (Playwright, `?seed=3&floor=1|6|7`, gracz nieśmiertelny na arenie):** zrzuty telegrafów i wybuchów Strażnika, Kata Otchłani (hak, oddech palenisk, żar) i Barona Dymu (puszki, smuga) — obrys łańcucha haka jest jeden, wybuch kończy się na kresce. Smoke wszystkimi bohaterami bez błędów.

**Uwaga o trudności:** ataki nie są słabsze (obrażenia, czasy i promienie stref bez zmian), ale uniki są teraz uczciwe: przy stałym promieniu strefy skuteczny zasięg spadł o ok. 7 px. Gdyby po testach bossowie wydali się łatwiejsi, można powiększyć same strefy — wtedy rysunek urośnie razem z nimi.

**Czeka na ocenę właściciela:** wielkość śladu stóp (5 px) i tułowia (8 px), siła błysku wybuchu (60% alfy w pierwszej klatce), czas migania brzegu (180 ms).

## Krok 111 — Grzybowy Pożeracz: szybszy, celny, wyrzut zarodników i ślad grzybów `#ocena` `#grzybowy-pozeracz` `#cmentarzysko` `#balans`

**Ocena właściciela (26.10.2026):** „Grzybowy Pożeracz jest tragicznym bossem. Zero wyzwania. Jest za wolny. Nie trafia. Dołóż mu nowe umiejętności. Niech zostawia za sobą ślad grzybów.” Chwilę później: „Musimy tutaj też dodać jakieś dodatkowe animacje, ponieważ wygląda tragicznie. Ta scena.”

**Przyczyny „nie trafia” (zbadane w kodzie):** skok i zamach celowały w miejsce gracza z chwili planu; gracz w ruchu był już daleko, zanim telegraf się skończył. Do tego wolny chód (70, sprint 150) i długie przerwy (1,5 s) — boss rzadko w ogóle stał przy graczu.

**Co powstało (liczby w `config/bossConfig.ts` `FUNGAL_DEVOURER`):**
- **Tempo:** chód 70 → 88, sprint 150 → 178 od 110 px (gracz ma 200), przerwa 1500 → 1050 ms, otwarcie 1200 → 900 ms; krótsze telegrafy: zamach 800 → 680, zgniecenie 850 → 720, skok 600 → 520, kąsanie 450 → 400 ms (odstęp 1300 → 1000).
- **Wyprzedzenie celu** (`AimLead`, `aimPoint` w `ai/bossAttacks.ts`): mózg bossa śledzi prędkość celu (wygładzona, skok celu — zmiana bohatera w co-opie, totem — zeruje ją). Skok ląduje tam, gdzie gracz będzie za 420 ms (najwyżej 90 px dalej), zamach celuje 250 ms naprzód. Innych bossów to nie dotyczy (pole opcjonalne).
- **Podwójny zamach:** drugi cios łapami 300 ms po pierwszym, krok dalej (środek 92 px, promień 40); jego telegraf pojawia się w połowie pierwszego. Kto cofa się prosto, ucieka (test balansu), kto cofnął się o krok — dostaje.
- **Wyrzut zarodników** (`BossAttackKind.SporeVolley`, nowy cios ze wzoru): 3 strąki (we wściekłości 4) lecą łukiem — pierwszy tam, dokąd biegnie gracz (600 ms naprzód), reszta w wachlarzu dalej za nim, co 160 ms. Lądowanie rani (strefa 34 px) i zostawia płat grzybów. Kara za trzymanie dystansu. Strąk poza podłogą areny dosuwany w stronę gracza.
- **Ślad grzybów** (`systems/FungalTrail.ts`, `trail`): co 30 px drogi pod stopami Pożeracza wyrasta płat grzybów (promień 6 → 18 px w 0,5 s, leży 6,5 s; we wściekłości 9 s). Najwyżej 14 płatów (we wściekłości 20), najstarszy znika. W płacie trucizna (3 co 0,5 s) i spowolnienie 35% — teren, więc chroni tylko dash. Skok też zostawia płat w miejscu lądowania.
- **Hitbox zgodny z rysunkiem (krok 110):** płat grzybów łapie ślad stóp bohatera (`isCaughtByGroundArea`), a rysunek maty kończy się dokładnie na promieniu płatu (brzeg świeci sokiem). Sieć Matki Pająków i grzybnia Króla bez zmian (środek postaci).

**Animacje i wygląd sceny** (`tools/devourer_sprites.py`, bez ręcznych poprawek):
- arkusz Pożeracza: nowe klatki 16–19 **wyrzut** (odchylenie, nabrzmienie soku, strąk w paszczy, chmura zarodników) i 20–23 **skok** (przysiad, głęboki przysiad, wybicie, lot z rozłożonymi łapami — trzyma się do lądowania); dotąd skok był bez animacji;
- `mushroom-trail.png`: płat grzybów — rozrost, puls soku, **więdnięcie** przez ostatnie 0,6 s (gracz widzi, że płat zaraz zniknie);
- `spore-pod.png`: strąk w locie (puls);
- wybuch strąka w barwach soku (`SPORE_BLAST_VISUAL`, ten sam układ klatek co wybuch z kroku 110) i rozprysk soku;
- zarodniki unoszą się z grzbietu Pożeracza (we wściekłości dwa razy gęściej; czysto wizualnie).

**Testy:** `tests/ai/FungalDevourer.test.ts` (wzór, wyprzedzenie skoku z limitem, mózg śledzący bieg gracza, zerowanie przy skoku celu, podwójny zamach i jego balans, wyrzut zarodników, skalowanie), `tests/systems/fungalTrail.test.ts` (odstęp, stojący boss, wściekłość, skok bez śladu, brzeg płatu vs ślad stóp). Build zielony.

**Przeglądarka (Playwright, `?hero=archer&seed=3&floor=4&boss=1`, gracz nieśmiertelny, chodzi w kółko):** wszystkie ciosy w użyciu, ślad za bossem widoczny (turkusowy brzeg na posadzce), trucizna z płatu działa, strąki lądują w arenie, wściekłość z 4 strąkami; bez błędów w konsoli. Smoke wszystkimi bohaterami.

**Czeka na ocenę właściciela:** czy teraz jest wyzwanie (tempo, wyprzedzenie, gęstość śladu), wygląd grzybów i nowych animacji. Gdyby było za ciężko: najpierw krótszy czas płatów albo mniejsze wyprzedzenie skoku.

## Krok 112 — Pajęczy duet na arenie: Król i Matka Pająków naraz `#decyzja` `#areny-bossow` `#matka-pajakow` `#krol-pajakow`

**Pomysł właściciela (26.10.2026):** połączyć obu bossów pająków w jedną walkę — na razie w arenach bossów, jako utrudnienie („to nie jest najtrudniejszy boss”).

**Decyzja (wariant domyślny, do potwierdzenia przez właściciela):** duet stoi na **arenie 3** (Grzybnia): Król Pająków + Matka Pająków, obaj z pełnym HP i wszystkimi atakami. Arena 2 zostaje z samą Matką — gracz poznaje ją sam na sam, potem dostaje ją w parze z Królem. Numeracja aren i tablica wyników bez zmian. Duet wraca w każdym kręgu (arena 10, 17…), partner skalowany do bieżącego piętra. We wspinaczce bez zmian.

**Co powstało:**
- `systems/BossDuet.ts` (czyste): `duetForFloor` (duet na piętrze kręgu), `duetStatus` (wspólny pasek: suma HP obu, pokonany liczy się jako 0, wściekłość od pierwszego wściekłego), `pushApart` (rozpychanie ciał).
- `BOSS_RUSH_DUETS` w `config/bossRushConfig.ts`: arena, partner, rozstawienie (±2,5 kafla od środka: Król po lewej, Matka po prawej), odstęp ciał (4 px), mnożnik HP (1), świta partnera (wyłączona — przywołuje tylko Król; dwie świty to za duży tłok), napisy („Matka i Król Pająków”, plansza „Pajęczy duet”).
- `combat/BossEncounter.ts`: scena widzi jedną walkę — jeden boss albo dwie niezależne `BossFight` na tej samej arenie. Walka trwa, gdy walczy którykolwiek; łup, karty i teleport dopiero po drugim (w miejscu jego śmierci). Pocisk gracza trafia najpierw bliższego bossa (z jego pajączkami). Oba ciała są nieruchome dla fizyki, więc duet rozpycha się sam (skok Matki przelatuje nad Królem, rozsuwają się po lądowaniu).
- `BossFight`: opcjonalne `bossFloor` (boss innego piętra, skalowany do bieżącego), `spawnOffset`, `seed` (partner losuje inaczej niż gospodarz); gettery `hp`, `maxHp`, `position`, `grounded`, `nudge`.
- Napis areny w HUD: „Arena 3 · Matka i Król Pająków”.
- **Hitboxy z kroku 110 obowiązują obu** — każda walka używa wspólnych stref (`systems/Hurtbox.ts`) i telegrafu.

**Testy:** `tests/systems/bossDuet.test.ts` (duet na arenie 3 w każdym kręgu, brak na innych, pełne HP, pasek, rozpychanie). Build zielony (1783 testy).

**Weryfikacja:** Playwright, `?mode=arenas&seed=3&floor=3` barbarzyńcą, łucznikiem i Czarodziejką: oba bossy walczą i atakują, pasek 936/936 (420 + 300 przeskalowane do piętra 3, razem), rozpychanie działa, po pokonaniu obu — łup i karty nagrody (`RewardScene`), bez błędów w konsoli. `npm run smoke -- --floors 4 --seeds 1` bez błędów (wspinaczka bez zmian).

**Czeka na ocenę właściciela:** trudność duetu (HP obu, czy dwie świty), rozstawienie, czy duet przenieść do wspinaczki.

## Krok 113 — Osłabienie Tarczownika i bossów z tarczą `#ocena` `#balans` `#elity` `#boss` `#pieklo`

**Ocena właściciela (26.10.2026):** Tarczownik „dalej jest broken”: odbite podstawowe ataki zawsze wracają w gracza, za często się obraca, nie ma momentu, w którym staje i można wyładować pełne combo, ma za dużo życia (był wzmacniany). Pociski odbijają tylko bossowie z tarczą, więc na pytanie „elita czy Strażnik Bram?” właściciel wybrał `#decyzja`: **osłabić oba**.

**Elita Tarczownik** (`ELITE_CONFIG.shield`):
- **Obrót** 55 → 35°/s.
- **Opuszczona tarcza po ciosie** (`guardDownMs: 1600`): po każdym ciosie tarczą stoi 1,6 s, nie obraca się, nie szarżuje i przyjmuje pełne obrażenia z każdej strony (ok. 5 ciosów barbarzyńcy). Łuk tarczy znika na ten czas (czytelny sygnał „teraz”).
- **Ogłuszony po wbiciu w ścianę** (krok 99) też jest bez tarczy — wcześniej odsłaniał tylko plecy.
- **HP** ×2,5 → ×1,8 podstawowego wroga (`shield.hpMultiplier`, zastępuje ogólny mnożnik elit; tarcza i tak mnoży jego wytrzymałość).

**Strażnik Bram i Kat Otchłani** (`config/bossConfig.ts`):
- **Odbicia w losowych kierunkach** (`shield.reflectSpread`, `reflectDirection` w `systems/Shield.ts`): odbity pocisk odchyla się w lewo albo w prawo o 30–80° od kierunku „z powrotem” — nigdy prosto w strzelca. Losowanie z własnego strumienia RNG walki (`REFLECT_SEED_SALT`).
- **Obrót** Strażnik 110 → 70°/s, Kat 120 → 80°/s.
- **Okno na combo** (`shield.loweredAfterAttackMs`, `isGuardLowered`): po końcu każdego ataku boss stoi z opuszczoną tarczą (Strażnik 1,2 s, Kat 1 s) — pełne obrażenia z każdej strony, pociski i promień przechodzą, łuk tarczy znika. Okno jest krótsze niż odpoczynek między atakami; we wściekłości kolejny atak może je skrócić.
- **HP** Strażnik 420 → 340, Kat 520 → 430.

**Testy:** `tests/systems/shield.test.ts` (rozrzut odbicia: długość wektora, kąt 30–80°, obie strony; okno opuszczonej tarczy), `tests/systems/elites.test.ts` (HP Tarczownika niższe niż innych elit, obrót i okno), `tests/ai/GateWarden.test.ts` (okno krótsze niż odpoczynek, rozrzut). Build zielony (1777 testów; po scaleniu z krokami 111–112 — 1806).

**Czeka na ocenę właściciela:** długość okien (1,6 s elita, 1,2/1 s bossowie), rozrzut odbicia, nowe HP. Gdyby było za łatwo — najpierw skrócić okna, potem HP.

## Krok 114 — Pad: jeden układ przycisków i celniejsze celowanie `#ocena` `#decyzja` `#sterowanie`

**Ocena właściciela (26.10.2026, pad Xbox):** sterowanie padem „mało precyzyjne”, ataki na spustach zamiast na X/Y/B, a drugi atak raz na górnym, raz na dolnym przycisku zależnie od bohatera (RB i LT robiły to samo, co wyglądało na różny układ). Zacinanie gry bada osobny wątek.

**Układ przycisków (`GAMEPAD_CONFIG.actions`), jeden dla wszystkich bohaterów:**
- **X** — atak podstawowy (LPM), **B** — drugi atak (PPM: strzał, promień, salwa), **A** — dash, **Y** — E (kapliczka, schody), **RB** — ultimate.
- Spusty powtarzają ataki (**RT** = X, **LT** = B) dla grających prawą gałką; **LB** powtarza dash. RB nie strzela już drugim atakiem.
- Menu bez zmian (A — potwierdź, B — wstecz, Y — akcja dodatkowa, Start — pauza). Na ekranie śmierci przyciski działają dopiero po 1,5 s, a wciśnięty w walce B nie liczy się bez puszczenia (zbocza).

**Celowanie (`PadAimTracker` w `systems/gamepadInput.ts`, liczby w `GAMEPAD_CONFIG.aim`):**
- **Prawa gałka** celuje ręcznie z lekkim dociąganiem do wroga w stożku ±10° (jak gałka na telefonie); martwa strefa 0,35 → 0,25.
- **Po puszczeniu gałki** jej kierunek trzyma się 0,3 s — szybkie pstryknięcie nie ucieka już w stronę ruchu.
- **Atak bez prawej gałki** (kciuk na X/B) celuje sam: wróg w stożku ±50° przed bohaterem (do 300 px), a gdy tam pusto — najbliższy wróg do 260 px. Bez wrogów — kierunek ruchu. Cele jak na telefonie: tylko wrogowie widoczni w świetle i boss.
- Wcześniej bez prawej gałki cios zawsze leciał w stronę ruchu, więc odchodząc od wroga nie dało się go trafić.

**Testy:** `tests/systems/gamepadInput.test.ts` — nowy układ (X/B/Y/RB, RB nie strzela, LB = dash), `PadAimTracker` (gałka wygrywa, dociąganie tylko w wąskim stożku, trzymanie kierunku po puszczeniu, samo celowanie: najpierw stożek przed bohaterem, potem najbliższy w zasięgu). Build zielony (1810 testów), smoke OK (1 piętro, wszyscy bohaterowie).

**Weryfikacja w przeglądarce (wirtualny pad, Playwright):** każdy bohater — X przy ruchu w lewo od wroga po prawej celuje we wroga (0°); B z prawą gałką w górę celuje w górę (−90°).

**Do decyzji właściciela:** samo celowanie ułatwia grę padem względem myszy (na telefonie dlatego jest osobna tablica). Na razie pad zostaje na wspólnej tablicy. **Czeka na test właściciela:** układ przycisków, siła samego celowania (stożek, zasięg), czas trzymania kierunku gałki.

## Krok 114a — Animacja płonących śladów na podłodze `#ocena` `#pieklo`

**Prośba właściciela (26.10.2026):** poprawić animację ognistych śladów zostawianych przez przeciwników na piętrach z Tarczownikiem (Piekło, 5–6: smuga skoku ogara, kałuża smoły po bombie kultysty, żar Ognistej elity i plama po jej śmierci). Hitbox ma się zgadzać z rysunkiem (jak strefy w kroku 110).

**Było:** dwa półprzezroczyste koła ADD (czerwone i pomarańczowe) z migotaniem o 1 px. Nachodzące plamy smugi rozjaśniały się na stykach, brzeg był rozmyty, a plama parzyła, gdy w kole był **środek postaci** — przy stopach poza ogniem głowa „wchodziła” w plamę i parzyło.

**Co powstało:**
- **Parzenie przy stopach** (`isStandingInGroundArea` w `systems/Hurtbox.ts`, `FirePatchField.update`): plama parzy, gdy środek śladu stóp (cień, 4 px pod środkiem) leży w kole. Bez promienia stóp, więc zasięg plamy jest taki sam jak wcześniej, tylko liczony tam, gdzie gracz widzi swoją postać na ziemi. Obrażenia, promienie i czasy plam bez zmian.
- **Nowy wygląd** (`effects/FirePatchRenderer.ts`, liczby w `FIRE_PATCH_VISUAL`):
  - wypalona podłoga i czerwona poświata jako dwie warstwy kadru (koła kryjące przeniesione na `RenderTexture` ze stałą alfą) — cała smuga to jedna równa plama, bez soczewek na stykach;
  - **brzeg = zasięg:** 2 px najciemniejszego tonu rampy ognia w całości wewnątrz koła (§6b — płomienie bez czarnego obrysu); smuga ma jeden obrys sumy kół (`exposedArcs` z kroku 110, liczony tylko po zmianie listy plam — `FirePatchField.version`);
  - w środku żar: mała plama ma jedną kulę, duża (kałuża smoły, plama po elicie) kilka nieregularnych, drgających o piksel; między plamami smugi pulsująca żyła żaru;
  - języki ognia (słupki pikseli, wysokość skacze co klatkę, czubek nigdy nie wychodzi za brzeg) i iskry wznoszące się z żaru;
  - etapy (`firePatchStage`): **rozbłysk** przy zapłonie (120 ms, całe koło jasne — od razu widać pełny zasięg), **płonięcie**, **dogasanie** (ostatnie 500 ms: bez języków, żar przygasa, brzeg miga skokowo — plama nadal parzy aż do końca);
  - wszystko skokowo w rytmie 6 kl./s, w pełnych pikselach świata; wygląd plamy stały (hash z pozycji, bez losowania co klatkę).
- **Testy:** `tests/systems/hellAttacks.test.ts` — parzenie przy stopach (postać nad plamą, stopy za brzegiem, brzeg ±1 px), etapy plamy, wersja listy. Build zielony (1810 testów po scaleniu z krokami 111–113).
- **Przeglądarka (Playwright, `?seed=3&floor=5`):** smuga ogara, smuga elity, kałuża smoły i plama po elicie obok siebie; klatki zapłonu, płonięcia, dogasania i zgaśnięcia (ręczne `game.step()`). Zrzut: `screens/krok114-slady-ognia.png` w plikach projektu. `npm run smoke` wszystkimi bohaterami, piętra 1–7 — bez błędów.

**Czeka na ocenę właściciela:** siła rozbłysku przy zapłonie, liczba języków ognia, czas migania przed zgaśnięciem (500 ms).

## Krok 115 — Płynność: fizyka krokiem klatki obrazu (zacinanie na monitorach 120/144 Hz) `#ocena` `#wydajnosc`

**Ocena właściciela (26.10.2026, co-op na padzie po krokach 110–113):** „Gra strasznie zacina.”

**Pomiary (Playwright, Chromium, `?seed=3`, piętra 1, 4 i 6, solo i co-op, gracz nieśmiertelny, atak i ruch w kółko):**
- **Procesor nie jest wąskim gardłem:** logika ok. 2 ms na klatkę (p95 ok. 5 ms), rysowanie ok. 1 ms; co-op dokłada ok. 0,3 ms. Liczba obiektów sceny stała (ok. 150 w walce z Pożeraczem), bez przecieku grafik telegrafów i wybuchów z kroków 110–111.
- **Karta graficzna — lekko:** 13–26 wywołań rysowania na klatkę (najwięcej w Piekle), 2–4 małe aktualizacje tekstur (napisy HUD), oświetlenie w rozdzielczości świata.
- **Dziennik diagnostyczny:** zapis co 5 s z pełnym nagraniem wejść (pad zmienia ruch co klatkę) ok. 2–4 ms — bez znaczenia.
- **Przyczyna zacinania:** Arcade liczył fizykę stałym krokiem 60 razy na sekundę (domyślne `fixedStep` Phasera), a obraz rysuje się z częstotliwością monitora. Symulacja (ręczne `game.step` z deltą monitora, bohater idzie w prawo): przy 120 Hz co druga klatka bez ruchu (3,33 / 0 px), przy 144 i 165 Hz ponad połowa klatek bez ruchu, przy 75 Hz co piąta. Kamera idzie za bohaterem, więc szarpał cały obraz — w co-opie jeszcze bardziej (kamera między dwoma bohaterami).

**Co powstało:**
- `systems/PhysicsStep.ts` (czyste): `physicsSteps(delta, maxStepMs, maxSteps)` dzieli czas klatki na równe kroki nie dłuższe niż 1/60 s.
- `world/SmoothPhysics.ts`: przed aktualizacją świata (PRE_UPDATE sceny, ta sama delta) ustawia długość kroku i akumulator Arcade tak, by klatka zrobiła dokładnie tyle kroków. Przy 60 Hz — jak dotąd jeden krok 1/60 s; przy 144 Hz — jeden krok 1/144 s w każdej klatce. Krok nigdy nie jest dłuższy niż dotąd (szybkie ciała nie przenikają ścian). Po długim zacięciu najwyżej 8 kroków na klatkę (gra na chwilę zwalnia zamiast nadrabiać).
- `PHYSICS_STEP_CONFIG` w `config/gameConfig.ts`. Włączone w `GameScene` (też w wersji mobilnej i aren).
- **Testy:** `tests/systems/physicsStep.test.ts` (60 Hz bez zmian, 75–240 Hz — ruch w każdej klatce, wolne klatki, limit, klatka zerowa). Build zielony (1819 testów).
- **Weryfikacja:** ta sama symulacja po zmianie — 75, 120, 144 i 165 Hz: 0 klatek bez ruchu, równe przesunięcie co klatkę (np. 1,39 px przy 144 Hz). `npm run smoke -- --floors 4 --seeds 1` wszystkimi bohaterami bez błędów. Smoke co-op przechodzi piętra, ale sprawdzenie wskrzeszania („P2 nie wstał”) w tym środowisku (Chromium bez karty graficznej, ok. 20 FPS) zawodzi dla części par **także bez tej zmiany** (sprawdzone z wyłączonym krokiem 115) — do osobnego zbadania.

**Czeka na ocenę właściciela:** czy gra jest płynna na jego monitorze (warto podać częstotliwość monitora i przeglądarkę). Jeśli dalej zacina — raport z F9 (puls zapisuje FPS) i opis, kiedy: cały czas czy tylko w walce/przy efektach.

## Krok 116 — Dźwięk: efekty i muzyka z syntezy, głośność i wyciszenie `#decyzja` `#dzwiek` `#coop`

**Decyzja właściciela (26.10.2026):** „skąd weźmiemy dźwięki?” → propozycja: darmowe paczki CC0 (Kenney, OpenGameArt, Freesound), efekty generowane (jsfxr / Web Audio) i po jednym klimatycznym utworze na wieżę i zaświaty; właściciel: „dawaj”.

**Wybór źródła:** z kontenera, w którym powstał ten krok, strony z paczkami (kenney.nl, opengameart.org) są zablokowane, więc wszystko powstaje **w kodzie** — efekty z syntezy w stylu jsfxr, muzyka składana z akordów. Zalety: zero plików i zero licencji z zewnątrz (dźwięki należą do projektu), mały build, liczby do strojenia w configu jak reszta balansu. Paczki CC0/CC-BY można dołożyć później — zasady i tabela przypisów w `docs/AUDIO.md`.

**Co powstało:**
- **Warstwa czysta (testy):** `core/audioTypes.ts` (`SoundCue` — 35 dźwięków, pętla promienia, przepisy, ustawienia, nuty); `systems/SfxSynth.ts` (przepis → próbki, deterministycznie, bez przesterowania); `systems/SoundGate.ts` (ten sam dźwięk w odstępie < `minGapMs` gra raz + limit 14 efektów / 100 ms — co-op i fale upiorów bez ściany hałasu); `systems/SoundSpace.ts` (stereo i ściszanie dalekich zdarzeń względem środka kamery); `systems/AudioSettings.ts` (głośność muzyki i efektów 0–100% co 10%, wyciszenie, kwadratowa krzywa głośności); `systems/MusicComposer.ts` (takt utworu: pad, bas, dzwonki z seeda, bęben-serce).
- **Config:** `config/audioConfig.ts` — przepisy wszystkich efektów, limity powtórzeń, przestrzeń, dwa utwory (wieża: d-moll dorycki 72 BPM; zaświaty: e frygijski 60 BPM z pulsem serca), klimat biomu (`MUSIC_BY_BIOME`: piętra 1–3 wieża, 4–7 zaświaty), miks muzyki, teksty.
- **Odtwarzanie:** `audio/SoundBoard.ts` — jeden obiekt `sound` na grę (jak `diag`): kontekst Web Audio po pierwszym geście (klawisz, klik, dotyk, przycisk pada w menu), bufory liczone raz, pętle z licznikiem właścicieli (dwie Czarodziejki = jeden promień), samo-wygasanie pętli bez odświeżenia (pauza); `audio/MusicPlayer.ts` — planowanie nut z wyprzedzeniem na zegarze Web Audio, przenikanie utworów, tryb walki z bossem. Błędy dźwięku trafiają do dziennika F9 (`audio-unavailable`, `audio-error`), nigdy nie psują gry. `persistence/AudioSettingsStorage.ts` — ustawienia w `localStorage`.
- **Podpięte:** cios, strzały, salwa, kule, rozprysk, fala, promień (pętla), dash, ultimate; bohater trafiony / pada / wstaje; trafienie i śmierć wroga, pocisk wroga, tarcza; wybuchy (w `CombatEffects.blast` — wszystkie naraz), tąpnięcia; boss: trafienie, ryk na start walki i „Ryk!”, śmierć; złoto, mikstura, przedmiot, karta, kapliczka, schody; kraty, zasadzka, ukryta komnata, urny/kokony, kolce (tylko z bliska), strzałki. Menu, wybór bohatera, co-op, pauza, karty — dźwięki interfejsu. Pełna lista: `docs/AUDIO.md`.
- **Muzyka w grze:** menu — wieża; piętro — klimat biomu; walka z bossem — bęben i gęstsza melodia; pauza — ciszej (40%); śmierć drużyny — muzyka milknie.
- **Ustawienia (wszystkie wejścia):** pauza ma wiersze „Muzyka − 60% +” i „Efekty − 70% +” — klik/stuknięcie w − i +, strzałki albo pad (↑ ↓ wybór — także sloty zapisu, ← → głośność, A — wycisz); **N** wycisza w grze, w menu i na pauzie (nie przy wpisywaniu imienia); stuknięcie napisu pod suwakami wycisza na telefonie. Układ pauzy przesunięty (sloty wyżej, suwaki pod nimi).

**Testy:** `tests/systems/sfxSynth.test.ts` (każdy przepis słyszalny, ≤ 2 s, w zakresie; pętla bez dziury), `soundGate`, `soundSpace`, `audioSettings`, `musicComposer`, `tests/persistence/audioSettingsStorage.test.ts`. Build zielony (1892 testy).

**Weryfikacja (Playwright, Chromium, `?seed=3&floor=5&hero=sorceress`):** po kliknięciu kontekst `running`, utwór zaświatów gra (RMS ok. 0,02), ataki i wybuch słychać na wyjściu (RMS do 0,11–0,13), pauza: strzałki zmieniają głośność muzyki, N wycisza (zrzut ekranu pauzy sprawdzony), bez błędów w konsoli; to samo w co-opie (`?hero=barbarian&coop=sorceress`). `npm run smoke -- --floors 3 --seeds 1` — wszyscy bohaterowie bez błędów.

**Czeka na ocenę właściciela (na słuchawkach / głośnikach):** brzmienie efektów (zwłaszcza cios, trafienie, wybuch, złoto), czy muzyka pasuje i nie męczy (pętla ok. 27 s wieży, ok. 48 s zaświatów), proporcje muzyka/efekty (domyślnie 60% / 70%), czy czegoś brakuje albo coś jest za głośne. Strojenie — liczby w `config/audioConfig.ts`. Do rozważenia później: utwory z plików (CC0/CC-BY) zamiast syntezy, osobny utwór bossa, kroki bohatera, dźwięki otoczenia biomów.

## Krok 116a — Dźwięk niżej i łagodniej, muzyka mniej męcząca `#ocena` `#dzwiek`

**Ocena właściciela (26.10.2026, po wdrożeniu kroku 116):** „dźwięki są zbyt wysokie i ogółem zbyt ostre. muzyka lekko psychodeliczna jak najbardziej na plus, ale po 20 minutach grania czułem lekki dyskomfort”.

**Co się zmieniło:**
- **Efekty:** wspólna barwa `SFX_TONE` (`config/audioConfig.ts`, czyste `systems/SfxTone.ts`): wszystkie przepisy grają o ok. 30% niżej (`pitchScale` 0,7), filtr każdej warstwy najwyżej 3 kHz, a cała szyna efektów ma łagodny filtr 4,2 kHz. Przepisy bez zmian — barwę stroi się jednym miejscem.
- **Muzyka (klimat zostaje):** dzwonki oktawę niżej (`bellTranspose` 12 zamiast 24), z harmonicznym alikwotem 2× zamiast metalicznego 2,76× i za filtrem 2,5 kHz; rzadsze (wieża 0,22 → 0,16, zaświaty 0,14 → 0,10); **oddech** — w każdych 8 taktach ostatnie 2 (zaświaty: 3) bez dzwonków; pad ciemniejszy (filtr 900 → 700 Hz) i słabiej rozstrojony (8 → 5 centów — mniej „pływania”, które męczy przy długim słuchaniu). Domyślna głośność muzyki 60% → 50% (zapisane ustawienia gracza zostają).

**Testy:** `tests/systems/sfxTone.test.ts` (niżej, filtr, długość bez zmian, każdy efekt dalej słyszalny), oddech melodii w `musicComposer.test.ts`. Build zielony (1935 testów). Przeglądarka: dźwięk i muzyka grają, bez błędów.

**Czeka na ocenę właściciela:** czy efekty są już dość niskie i miękkie (jeśli nie — `pitchScale` 0,6, filtr 2,5 kHz), czy muzyka da się słuchać dłużej.

## Krok 117 — Balans: Szał barbarzyńcy, tempo ataku, Wampirzy kieł, krótszy dash `#ocena` `#balans` `#coop`

**Ocena właściciela (26.10.2026, nagranie z runu barbarzyńcą do piętra 16):** „barbarzyńca dalej jest kompletnie broken z kilkoma przedmiotami, a jego ultimate tym bardziej; dash wydaje się zbyt długi na rozmiar pomieszczeń; lifesteal i attack speed mocno się skalują i wydają jedyny słuszny wybór”.

**Co pokazało nagranie (piętro 16):** Ostrze ×11, Buty ×9, Serce ×8, Klepsydra ×5, Kieł ×5, Elektryczna strzała ×5, Rękawice ×3, Ognista pięść ×2. Szał mnożył czas ciosu już po limicie z przedmiotów (3 Rękawice: 205 ms → 133 ms, z Ostrzami kilkaset obrażeń/s w łuku przy nietykalności); sufit leczenia kła rósł z Sercami (260 HP → 10,4 HP/s); 3 kopie Butów i 2 Klepsydry nic nie dawały (statystyki na limicie).

**Zmiany (liczby w configu):**
- **Szał** (`heroConfig.ts`): 5 → 4 s, ciosy ×0,65 → ×0,8, obrażenia ×1,35 → ×1,2; nietykalność zostaje. Pasek barbarzyńcy za zabicie 5% → 3% (nowe pole `HeroDefinition.ultimateGauge`, `gaugeConfigFor`); Czarodziejka i łucznik bez zmian.
- **Tempo ataku** (`lootConfig.ts`, `systems/StatScaling.ts`): Rękawice „+12% tempa ataku” (`attackSpeedPct`) zamiast −12% czasu. Czas = bazowy / (1 + tempo), limit +60% (`STAT_LIMITS.maxAttackSpeedBonus`, 5 kopii). Każda kopia daje tyle samo ciosów na sekundę (dawniej 5 kopii = ×2). Z pełnymi Rękawicami szał dochodzi dokładnie do 50% bazowego czasu (160 ms) — niżej nie zejdzie. Dotyczy też kul Czarodziejki i ostrzału łucznika.
- **Wampirzy kieł:** leczenie 2 / 3 / 4 / 4 HP raz na 1 s (było 2 / 4 / 5 / 6 co 0,7 s); sufit 4% **bazowego** HP bohatera na sekundę (`WeaponEffects.meleeHealMaxPerSec`): barbarzyńca 4 HP/s, łucznik 3,4, Czarodziejka 3 — Serca go nie podnoszą.
- **Dash (wszyscy bohaterowie):** 620 px/s × 150 ms ≈ 93 px → 500 px/s × 140 ms = 70 px (ok. 2 kafle przy pokojach 5–10 kafli). Nietykalność dasha = czas trwania, więc spada tylko o 10 ms.
- **Przedmioty na limicie** (`systems/ItemUsefulness.ts`): karty za bossa i kapliczka losują tylko z przedmiotów, które bohaterowi coś zmienią (porównanie loadoutu z kopią i bez). Znikają Buty, Klepsydra, Rękawice na limicie, Kieł po 3 kopiach, Lodowy odłamek po 4, Ognista pięść po 5. Łupy z ziemi bez zmian. W co-opie pula liczona osobno dla każdego gracza.

**Testy:** `tests/systems/itemUsefulness.test.ts` (nowy), `progression` (równy przyrost tempa, limit), `ultimate` (szał nie schodzi poniżej limitu, pasek barbarzyńcy), `healBudget` (sufit z bazowego HP), `itemEffects`, `archery`. Build zielony (1908 testów). `npm run smoke` — wszyscy bohaterowie bez błędów. `npm run smoke -- --coop`: wspinaczka co-op przechodzi, ale smoke zgłasza „P2 nie wstał po wskrzeszaniu” na piętrze 1 — **ten sam błąd jest na `main` przed tym krokiem** (sprawdzone), więc to osobna sprawa do zbadania.

**Czeka na ocenę właściciela:** czy barbarzyńca z przedmiotami i Szał są teraz w porządku, długość dasha (70 px), czy kieł nie stał się bezużyteczny, czy limit tempa +60% nie jest za niski. Do rozważenia, jeśli dalej za mocno: malejący przyrost Ostrza (dziś liniowo +3, ×11 = 45 obrażeń przy HP wrogów ×3,25 na piętrze 16).

## Krok 118 — Większy obraz: pełny ekran i „Wypełnij okno” `#decyzja` `#obraz`

**Pytanie właściciela (26–27.10.2026):** „czy możemy zwiększyć okno gry nie psując tego, co zbudowaliśmy?”. Przyczyna czarnych pasów: na PC płótno 960×540 skaluje się tylko o całkowite krotności piksela świata (`systems/pixelScale.ts`, STYLEGUIDE §2), więc na 1080p w oknie przeglądarki obraz ma ok. 1440×810, a przy Windows 125% (okno ok. 1536×730) tylko 1152×648. Opcje: pełny ekran, skala ułamkowa „Wypełnij okno”, większe pole widzenia. **Decyzja:** pełny ekran + „Wypełnij okno”; **pole widzenia bez zmian** (większe zmieniłoby balans: więcej widać z pokoju i areny, Kiterzy strzelają z dalej — `ENEMY_VIEW_RULE` liczy się z kadru — mrok, zapowiedź bossa, smycz co-opu, czytelność postaci, porównywalność wyników). Właściciel: „wdróż proponowane przez Ciebie zmiany”.

**Co powstało:**
- **Warstwa czysta (testy):** `core/displayTypes.ts`, `systems/DisplaySettings.ts` (odczyt ustawień z magazynu, przełącznik, reguła klawisza pełnego ekranu: bez Ctrl/Alt/Meta, bez autopowtórzenia, nie w polu tekstowym raportu F9), `config/displayConfig.ts` (domyślnie ostre piksele, klawisze F i O, teksty), `persistence/DisplaySettingsStorage.ts` (`localStorage`, klucz `tower-crawler.display.v1`).
- **`input/DisplayControls.ts`** — obiekt `display`: „Wypełnij okno” (zapamiętane między sesjami) i pełny ekran całej strony; po zmianie skala płótna liczy się od nowa (`rescaleOn` w `main.ts`). **F** działa wszędzie w wersji PC (menu, gra, pauza); wersja mobilna bez zmian (już ma skalę ułamkową i pełny ekran po pierwszym dotyku).
- **Pauza (tylko PC):** wiersz „O — Wypełnij okno: TAK/NIE” i „F — Pełny ekran / Wyjdź z pełnego ekranu” — klik, klawisz albo pad (↑ ↓ wybór, A). Przeglądarka nie uznaje przycisku pada za gest użytkownika, więc pełny ekran z pada może się nie włączyć — wtedy pauza podpowiada F albo kliknięcie. Układ pauzy: komunikat zapisu pod suwakami, wiersz obrazu nad „M — menu główne”.
- „Wypełnij okno” daje skalę ułamkową jak na telefonie: obraz zawsze na całe okno, ale na monitorze 100% niektóre piksele są o włos szersze (widać przy ruchu kamery). Zoom kamery 2,0 i 960×540 bez zmian — rozgrywka, zasięgi, HUD i tablice wyników nietknięte.

**Testy:** `tests/systems/displaySettings.test.ts`, `tests/persistence/displaySettingsStorage.test.ts`. Build zielony (1911 testów).

**Weryfikacja (Playwright, Chromium):** okno 1536×730 przy skali 1,25: ostre piksele 1152×648 → „Wypełnij okno” 1298×730 (pełna wysokość), ustawienie zostaje po przeładowaniu; F włącza pełny ekran; pauza: kursor strzałkami na wierszu obrazu, zrzut ekranu sprawdzony; bez błędów w konsoli. `npm run smoke -- --floors 2 --seeds 1` — wszyscy bohaterowie bez błędów.

**Czeka na ocenę właściciela:** czy pełny ekran (F) wystarcza, czy „Wypełnij okno” jest potrzebne na co dzień i czy nierówne piksele przeszkadzają.

## Krok 119 — Co-op: wskrzeszanie bez przepychania ciała `#ocena` `#coop`

**Zgłoszenie właściciela (27.10.2026):** „udało mi się raz wskrzesić drugiego gracza, ale też przesuwać jego ciało podczas ultimate barbarzyńcy”. Do tego kilka wątków widziało w `npm run smoke -- --coop` błąd „P2 nie wstał po wskrzeszaniu”.

**Przyczyna:** ciało powalonego bohatera dalej brało udział w kolizjach Arcade (partner, boss). Żywy partner, idąc do ciała, wypychał je przed sobą (w Szale szybciej, ale działo się to zawsze), a ciała 24×24 px nie pozwalały stanąć bliżej niż na ok. 24 px — podejście po skosie zatrzymywało partnera na krawędzi zasięgu 30 px, więc pasek rósł i opadał. Do tego smycz przy ściągnięciu bohaterów (np. po zebraniu drużyny w pokoju) mogła przesunąć ciało o połowę nadmiaru.

**Co się zmieniło:**
- `entities/Player.ts`: powalony bohater ma wyłączone kolizje ciała (`checkCollision.none`), po wstaniu wracają. Partner może stanąć na ciele, nikt go nie przepchnie, pociski wrogów przelatują.
- `systems/CoopCamera.ts`: `leashAxis`/`leashPair` dostały `anchored` — smycz nigdy nie rusza powalonego, cały nadmiar cofa żywy (`GameScene.applyLeash`).
- `tools/smoke.mjs`: sprawdzenie wskrzeszania czeka do 6 s **czasu gry** (nie zegara ściany — wolna przeglądarka bez GPU daje mniej klatek) i przy błędzie podaje postęp i odstęp bohaterów. Wskrzeszający staje na ciele (poza kolizją), bo obok ciała przy murze bezpiecznik areny z kroku 98a cofał go na poprzednie miejsce.

**Testy:** `tests/systems/coopCamera.test.ts` — smycz nie rusza powalonego. Build zielony.

**Weryfikacja:** Playwright (Chromium): powalony P2, barbarzyńca w Szale idzie prosto na ciało — przed poprawką ciało jechało razem z nim (1576 → 1590 px), po poprawce stoi, a barbarzyńca przechodzi przez nie. `npm run smoke -- --coop` (wszystkie pary, piętra 1–8, 2 seedy) bez błędów.

**Czeka na ocenę właściciela:** czy wskrzeszanie w grze z drugim graczem działa za każdym razem.

## Krok 120 — Prostszy ekran pauzy, gra domyślnie wyciszona `#decyzja` `#pauza` `#dzwiek`

**Prośba właściciela (27.10.2026):** „musimy przerobić ten ekran pauzy. jest za dużo tekstu. sam się gubię” oraz „gra ma być domyślnie wyciszona. na pierwszym ekranie w jednym z narożników dołóż ikonę głośniczka dla tych, którzy chcą audio. przeglądarka musi pamiętać ustawienie”.

**Pauza (`scenes/PauseScene.ts`, zasady w `systems/pauseMenu.ts`):**
- Strona główna to krótka lista w ramce: **Wznów · Zapisz grę · Dźwięk i obraz · Sterowanie · Menu główne** i jedna linijka podpowiedzi. Pod listą szara notka tylko przy „Zapisz grę” (stan z wejścia na piętro) i „Menu główne” (autozapis zostaje).
- Podstrony: **Zapis gry** (3 sloty, Wróć), **Dźwięk i obraz** (Muzyka − / +, Efekty − / +, Dźwięk: WŁĄCZONY / WYCISZONY, Wypełnij okno, Pełny ekran — tylko PC, Wróć), **Sterowanie** (klawiatura z myszą, pad, skróty w pauzie; na telefonie opis dotyku).
- Mysz: najechanie wybiera, kliknięcie potwierdza; kliknięcie obok listy na stronie głównej wznawia (jak dotąd, np. powrót do okna). Klawiatura: strzałki / WASD i Enter, **Esc — wstecz** (na głównej wznów), P — wznów. Skróty 1 / 2 / 3, M, N, O i F działają na każdej stronie. Pad: ↑ ↓ + A, ← → głośność, B — wstecz, Start — wznów, Y — menu.
- Zapis niedostępny (odtwarzanie nagrania): „Zapisz grę” znika z listy.

**Dźwięk:** `AUDIO_SETTINGS_RULES.defaults.muted = true` — nowa przeglądarka startuje bez dźwięku. Głośnik w prawym górnym rogu ekranu startowego i menu (`effects/SpeakerButton.ts`, rysowany w kodzie, liczby w `SPEAKER_BUTTON`): przekreślony na czerwono, gdy wyciszone; kliknięcie/stuknięcie przełącza, po najechaniu podpis. To samo ustawienie co N i pauza, zapis w `localStorage` (`tower-crawler.audio.v1`). Kliknięcie głośnika nie przewija intra. Gracz, który już zmieniał głośność (zapisane ustawienia), zostaje przy swoim.

**Testy:** `tests/systems/pauseMenu.test.ts` (pozycje stron, kursor, „wstecz”, sloty), `audioSettings.test.ts` (domyślne wyciszenie). Build zielony.

**Weryfikacja:** Playwright (Chromium, dev): pusty `localStorage` → głośnik przekreślony; kliknięcie → `{"muted":false}` w magazynie i po przeładowaniu; pauza: strona główna, zapis do slotu 1, „Dźwięk i obraz”, „Sterowanie”, Esc wraca, drugie Esc wznawia grę. Bez błędów w konsoli.

**Czeka na ocenę właściciela:** układ pauzy i miejsce głośnika.

## Krok 121 — Bez zapisu w walce z bossem `#ocena` `#zapis-gry` `#areny-bossow`

**Zgłoszenie właściciela (27.10.2026):** „zapisanie stanu gry nie powinno go resetować do początkowego stanu na arenie bo daje to darmową drugą szansę”.

**Przyczyna:** zapis to punkt kontrolny z wejścia na piętro (krok 91). W arenach bossów piętro to sama arena, a we wspinaczce arena jest na końcu piętra — zapis w slocie albo wyjście do menu w przegranej walce i „Kontynuuj” cofało na początek, z pełnym HP sprzed walki. Przy autozapisie run nadal liczył się do tablicy.

**Zmiana (`BossSaveLock` w `systems/SaveGame.ts`, użycie w `scenes/GameScene.ts`):**
- od przebudzenia bossa do jego śmierci nie ma zapisu: „Zapisz grę” znika z pauzy (skróty 1 / 2 / 3 też), a autozapis „Kontynuuj” jest usuwany — wyjście do menu, zamknięcie karty czy awaria w trakcie walki kończy run (bez wpisu na tablicę);
- w arenach bossów blokada trwa od wejścia na arenę (stary autozapis poprzedniej areny też znika);
- po zwycięstwie zapis wraca (nadal stan z wejścia na piętro / arenę — wczytanie powtarza wygraną walkę, nic nie daje);
- boss, który na chwilę wypadnie z fazy walki, nie zdejmuje blokady; śmierć drużyny nie przywraca autozapisu;
- notka pauzy przy „Menu główne” w walce: „Walka z bossem — bez zapisu, wyjście kończy run” (`PAUSE_CONFIG.notes.quitBossFight`); okruch diagnostyki `save-lock`.
- Ręczny slot zapisany przed walką (we wspinaczce, przed areną) dalej działa jak dotąd — run z niego i tak nie trafia na tablicę.

**Testy:** `tests/systems/saveGame.test.ts` — blokada we wspinaczce, w arenach, przy chwilowym wyjściu bossa z walki i po zwycięstwie. Build zielony.

**Weryfikacja:** Playwright (Chromium, dev): `?mode=arenas` i `?boss=1` — w walce brak autozapisu w `localStorage`, pauza bez zapisu (`saveLocked`); po pokonaniu bossa autozapis wraca.

**Czeka na ocenę właściciela:** czy wyjście z gry w walce ma kończyć run bez wpisu na tablicę (teraz tak), czy liczyć się jak śmierć.

## Krok 122 — Gniazdownik, trzeci archetyp wroga `#decyzja` `#gniazdownik`

**Prośba właściciela (27.10.2026):** „chciałbym teraz dodać trzeci rodzaj kanonicznego potwora. nasze lokacje są zbyt puste”. Z trzech propozycji (Gniazdownik-przywoływacz, Osiłek-tank, Czyhacz udający dekorację) właściciel wybrał **Gniazdownika**.

**Zasada:** `#decyzja` wyjątek od „1–2 wrogów na pokój” — Gniazdownik zastępuje jednego z nich (liczba wrogów w pokoju bez zmian), a jego kruche czerwie są poza limitem. Pokój żyje, a nie dokładamy silnych wrogów.

**Mechanika:**
- **Gniazdownik** (`EnemyType.Nester`, wariant `BroodSac`): pękaty worek z jajami na krótkich nóżkach. Wolny (45 px/s), trzyma dystans jak Kiter (170 / 120 px), 35 HP. Sam nie rani. Gdy widzi gracza (z reguły widoku Kiterów), co 4,5 s zamach 0,8 s (worek pęcznieje, pomarańczowy odcień) i wypluwa 2 czerwie wachlarzem w stronę gracza.
- **Limity:** najwyżej 4 żywe czerwie jednego gniazda i 10 na całe jego życie. Bez miejsca gniazdo nie zaczyna zamachu. Gniazda nie da się farmić, a pokój w końcu cichnie.
- **Czerw** (`EnemyVariant.Grub`, wariant Rushera): 8 HP (cios barbarzyńcy zabija), szybki (145 px/s), gryzie za 4 z krótkim zamachem. Wykluwa się 0,4 s (nietykalny i bierny).
- **Kontra:** czerwie giną razem z gniazdem, więc szybkie dobicie gniazda ucisza pokój. W co-opie jeden gracz zajmuje się czerwiami, drugi biegnie do gniazda.
- **Łup:** gniazdo 3–5 złota (90%), czerwie nic i nie ładują ultimate.
- **Rozmieszczenie** (`assignNesters` w `dungeon/EncounterPlanner.ts`, własna sól RNG `0x6e57`): w zwykłych pokojach o boku ≥ 6 kafli, szansa 20% na piętrze 1 i 30% dalej, najwyżej 3 na piętro. Rozmieszczenie pozostałych wrogów bez zmian. Może zostać elitą (bez Tarczownika — ten jest tylko dla Rusherów). W arenach bossów brak.
- **Wygląd:** pierwsza wersja dla wszystkich biomów — generator `tools/brood_sprites.py` (worek: pełzanie i wylęg; czerw: pełzanie i ugryzienie, 8 kierunków). Dźwięk wylęgu `SoundCue.Brood` (mokre „blurp”).

**Kod:** czysto — `systems/Brood.ts` (`broodCapacity`, `broodSpawnPoints`, `BroodLedger` — kto kogo wykluł), `BroodAttackDefinition` / `EnemyAttackKind.Brood` w `core/combatTypes.ts`, liczby w `config/combatConfig.ts` i `lootConfig.ts`; Phaser — `Enemy` pyta menedżera o miejsce przed zamachem i woła `brood` po nim; `EnemyManager` wykluwa czerwie (miejsce za ścianą → w samym gnieździe), zabija je ze śmiercią gniazda i pilnuje podwójnej śmierci w jednej klatce.

**Testy:** `tests/systems/brood.test.ts` (konfiguracja, limity, wachlarz, rejestr gniazd), `tests/dungeon/EncounterPlanner.test.ts` (zamiana bez zmiany liczby i miejsc, limity, determinizm, częstość). Balans: gniazdo na piętrze 10 pada od 7 ciosów (stąd 35 HP, nie 40). Build zielony (2006 testów).

**Weryfikacja:** Playwright (Chromium, dev, `?seed=1&floor=2`): gniazdo wypluwa 2 czerwie, po 4,5 s kolejne 2 i staje przy limicie 4; śmierć gniazda zabija wszystkie czerwie. `npm run smoke -- --floors 7 --seeds 1` (3 bohaterów) i `--coop --floors 3` bez błędów.

**Czeka na ocenę właściciela:** częstość gniazd (20/30% pokojów), rytm wylęgu (4,5 s, 2 czerwie, limit 4/10), siła czerwi, wygląd. **Następnie:** wersje gniazda dla biomów — zrobione w kroku 122a.

## Krok 122a — Gniazdownicy biomów `#ocena` `#gniazdownik`

**Ocena właściciela po kroku 122 (27.10.2026):** „zrób odpowiedniki do reszty biomów jest ok”. Wersja z ruin (worek z czerwiami) zaakceptowana.

**Wersje biomów** (gniazdo / stworek; rytm wylęgu, limity i statystyki jak w kroku 122):
- **Ruiny:** worek z jajami / czerw (bez zmian).
- **Pajęcze leże:** pajęczyca z jedwabnym kokonem jaj (zielone jaja prześwitują) / pajęczak — ugryzienie spowalnia 15% na 0,8 s (jak pajęczyny leża).
- **Grzybnia:** omszała, zielona purchawa na korzeniach grzybni z cyjanowymi porami / grzybek-zarodnik na nóżkach — lekka trucizna (2 + 2). Zieleń zamiast beżu, żeby nie mylić z purchawami-pułapkami biomu.
- **Cmentarzysko:** nekromanta w rdzawych łachmanach z kosturem (kula grzybni świeci przy wylęgu) / pełzająca dłoń — lekka trucizna.
- **Piekło (piętra 5–6):** rozdęta czarcica z żarem w pęknięciach brzucha / chochlik ze skrzydełkami i ogonem; bez statusu.
- **Zadymiona palarnia:** żywa fajka wodna na mosiężnych nóżkach (żar w główce, kłąb dymu przy wylęgu) / dymek z żarem oczu; bez statusu.

**Kod:** `EnemyVariant` — 10 nowych wariantów; `config/combatConfig.ts` — `broodAttack(minion)` (wylęg archetypu z innym stworkiem) i `broodling(kolor, status)` (wspólne statystyki stworków); `biomeConfig` — gniazdo każdego biomu; `spriteConfig` — `broodSheet`, `nestVisual`, `broodlingVisual`. Grafika: `tools/brood_sprites.py` (12 arkuszy, 48×48, 8 kierunków).

**Testy:** `tests/systems/brood.test.ts` — każdy biom ma własne gniazdo i własnego stworka, ten sam rytm wylęgu i statystyki, arkusze 8-kierunkowe; `enemyVariants.test.ts` — mapowanie biomów. Build zielony (2027 testów).

**Weryfikacja:** Playwright (Chromium, dev): na piętrach 2, 3, 4, 5 i 7 gniazdo biomu wypluwa swoje stworki (pajęczaki, zarodniki, dłonie, chochliki, dymki), bez błędów. `npm run smoke -- --floors 7 --seeds 1` (3 bohaterów) bez błędów.

**Czeka na ocenę właściciela:** wygląd wersji biomów, statusy stworków (spowolnienie w leżu, trucizna w Grzybni i na Cmentarzysku).

## Krok 123 — Czyhacz, czwarty archetyp wroga `#decyzja` `#czyhacz`

**Prośba właściciela (27.10.2026):** „bierz się za czyhacza, który respi się jeszcze rzadziej i wyskakuje z trumny albo ze ściany. proponuj”. Propozycja (osobny dokument w plikach projektu `projekty/czyhacz-propozycja.md`) zaakceptowana; z trzech wariantów widoczności kryjówki właściciel wybrał **subtelny znak** `#decyzja`.

**Mechanika:**
- **Czyhacz** (`EnemyType.Lurker`) zastępuje jednego wroga w pokoju (liczba wrogów bez zmian) i czeka w **kryjówce pod północnym murem** pokoju (kafel podłogi z murem nad sobą, co najmniej kafel od wejść). W kryjówce jest niewidoczny i nieruchomy.
- **Subtelny znak:** co 2,6 s kryjówka na 0,38 s drgnie i błysną w niej dwa ślepia (rytm przesunięty między kryjówkami). Uważny gracz ją wypatrzy; w „Mroku” trudniej.
- **Przebudzenie:** bohater bliżej niż 3 kafle (96 px) i w linii wzroku → 0,6 s ostrzeżenia (kryjówka trzęsie się coraz mocniej i błyska na czerwono, skrobanie `SoundCue.LurkWake`) i czerwona strefa lądowania (promień 26 px) w miejscu bohatera z chwili przebudzenia (najwyżej 120 px od kryjówki). Potem **doskok** (420 px/s, trzask `SoundCue.LurkBurst`, gruz) — strefa rani w chwili lądowania za ×1,3 ciosu Czyhacza. Kto z niej zejdzie, nie dostaje.
- **Kontra:** trafienie kryjówki czymkolwiek (cios, strzała, kula, promień, ultimate) wywabia go od razu — **bez doskoku i ogłuszonego na 1 s**, a obrażenia trafienia wchodzą. Automatyczne celowanie (dotyk, pad) go nie zdradza.
- **Walka:** szybszy od Rushera (132 px/s, +15%), 35 HP (ok. ×1,2 — przy 45 HP łamał regułę „≤ 7 ciosów na piętrze 10”), cios 10. Tnie **seriami po 2 ciosy** (drugi 0,22 s po pierwszym), po serii **0,8 s zadyszki** (stoi, przygaszony odcień) — okno na kontrę. Nie wraca do kryjówki. Nie bywa elitą.
- **Łup:** zawsze złoto (4–7), 15% mikstury, 6% przedmiotu — nagroda za ryzyko.
- **Co-op:** budzi go bliższy z bohaterów, doskok celuje w niego; strefa rani każdego, kto w niej stoi; HP ×1,4 jak inni wrogowie.
- **Rozmieszczenie** (`assignLurkers` w `dungeon/EncounterPlanner.ts`, po gniazdach, własna sól RNG `0x1c4e`): zwykłe pokoje o boku ≥ 5, szansa 12% na pokój (gniazdo: 20–30%), najwyżej **1 na piętro w pierwszym kręgu wieży, 2 w kolejnych**; pokój z Gniazdownikiem go nie dostaje. Pułapki i urny ruin omijają kryjówki. W arenach bossów brak.
- **Kryjówki biomów:** ruiny — wysunięty, pęknięty blok muru; leże — kokon przyklejony nićmi; Grzybnia — kopiec z grzybami; Cmentarzysko — **stojąca trumna** (uchylone wieko przy znaku); Piekło — bazaltowa płyta z żarzącą się szczeliną; palarnia — beczka ze smużką dymu. Po wyjściu zostaje rozbita (otwarta trumna, gruz, rozdarty kokon, klepki).

**Kod:** czysto — `systems/Lurk.ts` (maszyna stanów kryjówki: ukryty → budzi się → poza; wywabienie; znak), `config/lurkerConfig.ts`, seria ciosów w `AttackCycle` (`AttackSeries` w `MeleeAttackDefinition`), `lurkerDens`/`assignLurkers`; Phaser — `Enemy` (ukrycie, doskok `leapFromDen`, ogłuszenie po wywabieniu w `takeHit`, zadyszka), `EnemyManager` (budzenie przez najbliższego bohatera, strefy lądowania, `diag.note('lurker-out')`), `effects/LurkHideout.ts` (klatki i drganie kryjówki). Grafika: `tools/lurker_sprites.py` — 6 arkuszy Czyhaczy (48×48, 8 kierunków, chód i cięcie) i pas kryjówek `lurker-hideouts.png` (18 klatek 32×48: spokój, znak, rozbita).

**Testy:** `tests/systems/lurk.test.ts` (budzenie, strefa z chwili przebudzenia, limit doskoku, wywabienie, rytm znaku, archetyp i biomy, seria w `AttackCycle`), `tests/dungeon/EncounterPlanner.test.ts` (kryjówka pod murem, bez pokoi z gniazdem, limit, determinizm, rzadziej niż gniazda), `tests/assets/lurker.test.ts` (arkusze). Build zielony (2070 testów).

**Weryfikacja:** Playwright (Chromium, dev, piętro 4): trumna stoi pod murem, drga ze ślepiami, przy podejściu czerwona strefa i doskok, po wyjściu otwarta trumna; trafienie kryjówki strzałem wywabia go ogłuszonego (bez doskoku). `npm run smoke -- --floors 7 --seeds 1` (3 bohaterów) bez błędów. `npm run smoke -- --coop --floors 3`: przejście pięter bez błędów, ale sprawdzenie wskrzeszania na piętrze 1 zgłasza „P2 nie wstał” (P1 odsuwa się ok. 68 px od ciała w trakcie) — **to samo dzieje się na `main` sprzed tego kroku**, więc to osobny problem smoke'a albo wskrzeszania, do zbadania.

**Czeka na ocenę właściciela:** częstość (12%, 1/2 na piętro), widoczność znaku, czas ostrzeżenia i siła doskoku, rytm serii i zadyszki, wygląd Czyhaczy i kryjówek (placeholdery z generatora).

## Krok 124 — Lustrzana komnata, biom pięter 8–9 `#decyzja` `#lustrzana-komnata` `#sprzataczki`

**Pomysł właściciela (27.10.2026):** pajęczy duet zwalnia jedno piętro, a w jego miejsce wchodzą dwa piętra nowego biomu z dwiema sprzątaczkami-bossami. Pierwszy koncept (wiedźma z mopem) odrzucony; drugi — młode sprzątaczki, blondynka na piętrze A i brunetka na piętrze B — zaakceptowany („niech tak będzie”) `#decyzja`, razem z propozycjami z `docs/SPRZATACZKI.md` (miejsce w wieży, podział ataków, teksty okrzyków). Dodatkowa zmiana właściciela: gdy blondynka spadnie do 1/3 HP, w północnej ścianie otwiera się winda i sprzątaczka ucieka na górne piętro (krok 125).

**Plan wdrożenia:** 124 — biom; 125 — blondynka z ucieczką windą; 126 — brunetka (blondynka wraca windą w trakcie walki); 127 — pajęczy duet jako jedno piętro wspinaczki, Lustrzana komnata przechodzi na piętra 7–8. Do kroku 127 krąg ma 9 pięter, a do kroków 125–126 piętra 8–9 kończy Strażnik Piętra.

**Co powstało:**
- **Biom `BiomeId.MirrorHall`** na piętrach 8–9 (`TOWER_CONFIG.floorsPerLoop` 7 → 9): arkusz `mirror_hall_tileset` (generator `--biome mirror_hall`, paleta `lustro_opal`), dekoracje `MIRROR_HALL_DRESSING` — mało nakładek (odłamki lustra, kałuże brudnej wody, piana), rzadki kurz, lica muru „zawalone/zaciek/wybite cegły” w 35% (ku arenie 60%) i piana mydlin gęstniejąca ku arenie. Zapowiedź bossa: zimny, opalizujący odcień; muzyka zaświatów.
- **Bez mgły** — posadzka jest jasna mimo braku światła (zwykły mrok 30% na krawędziach kadru).
- **Odbicia postaci** (`effects/MirrorFloor.ts`): każda postać z ciałem fizycznym (bohaterowie, wrogowie, bossowie) ma pod sobą kopię z tą samą klatką, odwróconą w pionie, z błękitnym odcieniem; krycie 45% przy postaci, 8% na końcu. Oś odbicia to dolny nieprzezroczysty wiersz klatki (liczony raz na klatkę z jednego odczytu płótna) — od ciała fizycznego odbicie odstawało albo chowało się pod postacią. Odbicia leżą pod murami (głębokość 2,3), więc rysują się tylko na podłodze; wróg ukryty w mroku chowa też odbicie.
- **Błyski polerowania:** co 90–260 ms na losowym kaflu podłogi w kadrze miga błysk (`polish-sparkle.png`, mieszanie ADD nad warstwą mroku — świeci), najwyżej 14 naraz.
- **Wrogowie biomu:** na razie z ruin (Rusher, Kiter, gniazdo, Czyhacz) — pytanie o własnych wrogów zostaje otwarte. Testy „każdy biom ma własne gniazdo/Czyhacza” pomijają ten biom do decyzji.
- Liczby w `config/lightingConfig.ts` (`MIRROR_FLOOR`) i `config/dressingConfig.ts` — moje, do oceny.

**Testy:** `tests/assets/biomes.test.ts` (piętra 8–9 i 17 to Lustrzana komnata, arkusz ma grupy dekoracji, odbicie tylko w tym biomie i gaśnie ku dołowi). Testy pętli wieży, aren, wyboru piętra, zapisów, ukrytej komnaty i Czyhacza liczą teraz piętra z `TOWER_CONFIG.floorsPerLoop` zamiast stałej 7. Build zielony (2077 testów).

**Weryfikacja:** Playwright (Chromium, dev, `?floor=8`, `?floor=9`, `?boss=1`): posadzka jasna, odbicia barbarzyńcy, łucznika, Czarodziejki i Strażnika pod stopami, błyski na podłodze, bez błędów w konsoli.

**Czeka na ocenę właściciela:** siła odbić (45% → 8%), gęstość błysków, jasność posadzki, gęstość dekoracji muru.

## Krok 125 — Blond sprzątaczka „Mokra Podłoga” i ucieczka windą `#sprzataczki` `#lustrzana-komnata`

**Co powstało:** boss piętra 8 (`CLEANER_BLONDE`, `BossId.CleanerBlonde`) według zaakceptowanego konceptu (`docs/SPRZATACZKI.md`) i pomysłu właściciela z ucieczką windą.

**Walka:**
- **Chlust z wiadra** (nowy atak `BossAttackKind.Spill`, we wzorze): po zamachu (0,75 s) woda uderza w miejsce gracza (strefa 34 px, 6 obrażeń, odrzut) i rozlewa się w **kałuże mydlin** — pierwsza pod graczem, druga za nim (we wściekłości trzy). Kałuża rośnie do 44 px i leży 8 s.
- **Poślizg** (`SlipEffect`, `systems/Slip.ts`, `Player.applyTerrainSlip`): na mokrym prędkość bohatera dąży do zamierzonej powoli (siła 2,2/s) — sunie po puszczeniu klawiszy, skręca z bezwładnością, pęd z odrzutu i dasha wygasa długo. Trzyma jeszcze 0,45 s po zejściu z kałuży. Dash nie chroni (po dashu na mokrym sunie się dalej). Kałuża łapie ślad stóp (jak grzyby Pożeracza). Przy wejściu na mokre napis „Ślisko!” (najwyżej co 2,5 s).
- **Wiadro na sznurze** (hak z `look: 'bucket'`, poza wzorem, gdy gracz stoi 110–240 px od niej): linia stref, wiadro leci na sznurze, trafiony ląduje pod jej stopami, a 0,45 s później zamach miotłą przed sobą.
- **Cios miotłą** (cleave, we wzorze): krótki zamach przed sobą, 16 obrażeń.
- **Polerowanie:** stojąc (także przed walką) gra animację polerowania i sypie błyskami spod miotły (nad mrokiem — świecą).
- **Okrzyki** (`BossShoutDefinition`, `systems/BossShouts.ts`): napis nad głową (biały z obrysem, 1,3 s) i piskliwy dźwięk `SoundCue.Shout`. Na początku ataku: chlust — „Nie chodź po mokrym!”/„Uwaga, ślisko!”, wiadro — „Do wiadra z tobą!”, miotła — „Zaraz cię wymiotę!”, ryk wściekłości — „Kto tu nabłocił?!”; co 5–9 s linia z listy konceptu. Nowy napis zastępuje poprzedni. Teksty w `config/bossConfig.ts`.
- **Wściekłość** przy 60% HP (serie po dwa ataki, krótsze telegrafy), żeby przed ucieczką było jej trochę.
- Świta: Rusher biomu (na razie śmieciarz z ruin).

**Ucieczka windą** (pomysł właściciela `#decyzja`, `BossEscapeDefinition`, `systems/BossEscape.ts`):
- Winda stoi w północnym murze areny od początku (zamknięta) — `dungeon/ElevatorPlanner.ts` wybiera dwa kafle muru nad podłogą areny najbliżej osi, z odstępem od wejść. Sprite `service-elevator.png` (generator `tools/cleaner_sprites.py`): stalowa rama, rozsuwane drzwi, lampka ze strzałką w górę.
- Przy **1/3 HP** drzwi się otwierają (dzwonek `SoundCue.Elevator`), sprzątaczka krzyczy „Sprzątaj sobie sam!”, przerywa walkę i biegnie do windy (×2,2 chodu) — w tym czasie jest nietykalna; zaplanowane strefy i kałuże działają do końca, nowa świta już nie wychodzi. Przy drzwiach wsiada (0,7 s), drzwi się zamykają (0,6 s) i odjeżdża.
- Odjazd = pokonanie piętra: łupy przed windą, karty (napis „SPRZĄTACZKA UCIEKŁA!” zamiast „STRAŻNIK POKONANY”), schody, kraty. Do progu trafienia nie zbijają jej poniżej 1 HP, więc ucieczka zawsze nastąpi (nie da się jej zabić jednym potężnym ciosem).
- Działa też w arenach bossów (arena 8).

**Grafika:** arkusze z kroku konceptu podpięte w `spriteConfig` (`cleanerBlonde`, `soapPuddle`, `waterSplash`, `plasticBucket`, `serviceElevator`), wygląd w `BOSS_VISUALS` (chlust, wiadro, miotła, krzyk; `idle: 'polish'`) i `CLEANER_FX_VISUAL`. Dźwięki z syntezy: okrzyk, plusk, winda.

**Testy:** `tests/ai/Cleaners.test.ts` (piętro 8, chlust i kałuże, ślad stóp, wiadro i miotła, hak z dystansu w `BossBrain`, skalowanie, okrzyki z odstępem i bez powtórzeń, deterministyczne, próg ucieczki, limit obrażeń, etapy odjazdu, poślizg niezależny od klatek), `tests/dungeon/ElevatorPlanner.test.ts`, `tests/assets/cleaners.test.ts`. Testy „reszta pięter ma Strażnika” liczą piętro z `floorsPerLoop`. Build zielony (2132 testy).

**Weryfikacja:** Playwright (Chromium, dev, `?floor=8&boss=1`): kałuże pod i za bohaterem, „Ślisko!”, okrzyki nad głową, odbicie sprzątaczki w posadzce; po zbiciu HP do 1/3 drzwi windy się otwierają, sprzątaczka biegnie, wsiada, drzwi się zamykają, pojawiają się karty nagrody. Bez błędów w konsoli.

**Czeka na ocenę właściciela:** siła poślizgu (2,2/s, 0,45 s), wielkość i czas kałuż, częstość okrzyków, próg wściekłości (60%), HP (600 przed skalowaniem; walka trwa do 1/3), wygląd windy i kałuży.

## Krok 126 — Czarnowłosa sprzątaczka „Twarda Miotła” i powrót blondynki windą `#sprzataczki` `#lustrzana-komnata`

**Co powstało:** boss piętra 9 (`CLEANER_DARK`, `BossId.CleanerDark`) na wspólnym modelu sprzątaczek oraz pierwszy duet we wspinaczce: w połowie walki z brunetką z windy wraca blondynka, która uciekła piętro niżej.

**Walka brunetki:**
- **Cios miotłą** (cleave): szerszy i mocniejszy niż u blondynki (42 px, 19 obrażeń, mocny odrzut).
- **Plątanie** (nowy atak `BossAttackKind.Tangle`, `TangleAttackDefinition`): wbija miotłę w posadzkę, po 0,8 s pod graczem wyrasta czarne włosie (strefa 26 px, 4 obrażenia). Trafiony jest **unieruchomiony** na 1,1 s (`RootEffect`, `systems/Root.ts`, `Player.applyRoot`): nie chodzi i nie robi dasha, ale atakuje dalej. Potem przez 2,2 s jest odporny — nigdy dwa unieruchomienia pod rząd. Włosie (`broom-tangle.png`: wyrasta, trzyma, pęka) idzie za bohaterem przy odrzucie, napis „Zaplątany!”. Dash i nietykalność po trafieniu chronią jak przed każdym atakiem. We wściekłości dwie strefy, druga tam, dokąd bohater biegnie.
- **Chlust** jak u blondynki, ale z jedną kałużą (mniej poślizgu, więcej plątania).
- Okrzyki: wspólna lista plus „Stój, nie depcz!”/„Ani kroku dalej!” przy plątaniu. Wściekłość przy 50% HP. Zwłoki zostają (bez roztapiania). Świta: Rusher biomu.

**Powrót blondynki** (decyzja z karty w wątku: opcja polecana „wraca w walce z brunetką”, właściciel zostawił wybór mnie `#decyzja`):
- `CLIMB_DUETS` w `config/bossConfig.ts` — duet z wejściem (`DuetArrival` w `systems/BossDuet.ts`: `shouldPartnerArrive`, `arrivalWounds`). Wspinaczka i areny bossów używają go tak samo; pajęczy duet zostaje tylko w arenach.
- Do progu blondynki nie ma na arenie: niewidoczna, bez ciała, nie jest celem, pasek pokazuje samą brunetkę. Gdy brunetka spadnie do **50% HP** (albo padnie wcześniej), drzwi windy w północnym murze się otwierają, blondynka wychodzi z nich (0,7 s, nietykalna) z **1/3 HP** — tyle, z ilu uciekła — krzyczy „Znowu ty?!” i walczy do końca (bez ponownej ucieczki). Pasek zmienia się na wspólny „Sprzątaczki — Wielkie sprzątanie”.
- Nagroda, łupy i schody dopiero po obu.

**Testy:** `tests/systems/root.test.ts` (czas, brak przedłużania, odporność), `tests/systems/bossDuetArrival.test.ts` (próg wejścia, rany, duet na piętrze 9 w każdym kręgu, HP powrotu = HP ucieczki), brunetka w `tests/ai/Cleaners.test.ts` (piętro 9, plątanie i wściekłość z wyprzedzeniem, jedna kałuża, skalowanie, wygląd), jej arkusze w `tests/assets/cleaners.test.ts`. Build zielony.

**Weryfikacja:** Playwright (`?floor=9&boss=1`): brunetka walczy sama, pasek „Sprzątaczka”; po zbiciu jej HP do połowy winda się otwiera, blondynka wychodzi z 1/3 HP z okrzykiem „Znowu ty?!”, pasek „Sprzątaczki”; po pokonaniu obu — nagroda. Plątanie: bohater stoi mimo wciśniętego klawisza, włosie na stopach, po 1,1 s rusza. Znaleziony i naprawiony błąd: unieruchomienie sprawdzało nietykalność, którą przed chwilą włączyło samo trafienie. Test dymny kroku 125 (piętra 1–9, trzej bohaterowie) zielony.

**Czeka na ocenę właściciela:** długość unieruchomienia (1,1 s) i odporności (2,2 s), próg powrotu blondynki (50% HP brunetki), HP brunetki (700 przed skalowaniem), wygląd włosia.

## Krok 127 — Pajęczy duet we wspinaczce, Lustrzana komnata na piętrach 7–8 `#decyzja` `#lustrzana-komnata` `#sprzataczki`

**Co powstało:** układ wieży z zaakceptowanego konceptu sprzątaczek (`docs/SPRZATACZKI.md`, punkt 1): pajęczy duet zwalnia piętro, a Lustrzana komnata zajmuje koniec kręgu.

**Nowy krąg (8 pięter, `TOWER_CONFIG.floorsPerLoop` 9 → 8):** 1 ruiny · 2 Grzybnia — Król i Matka Pająków w duecie (od początku, oboje z pełnym HP, świtę przywołuje tylko Król) · 3 Cmentarzysko — Grzybowy Pożeracz · 4–5 Piekło — Strażnik Bram, Kat Otchłani · 6 Palarnia — Baron Dymu · 7 Lustrzana komnata — blondynka (ucieka windą) · 8 Lustrzana komnata — brunetka (blondynka wraca windą). Od piętra 9 kolejny krąg.

**Decyzje:**
- Piętro duetu to **Grzybnia** (arena Króla, ukryta komnata po nim zostaje — reguła jest przypięta do biomu). **Pajęcze leże** wypada na razie ze wspinaczki (biom i kafle zostają w kodzie, do użycia jako filler albo w przyszłym kręgu) — `#decyzja` do potwierdzenia przez właściciela.
- Duety mają jedną listę `BOSS_DUETS` (`config/bossConfig.ts`) dla wspinaczki i aren bossów; `BOSS_RUSH_DUETS` usunięte. Partner duetu wskazany przez `BossId` (`bossById`), bo Matka Pająków nie ma już własnego piętra.
- Wybór piętra pokazuje nazwę duetu („Matka i Król Pająków”).
- Areny bossów idą za wspinaczką: arena 2 to pajęczy duet, 7–8 sprzątaczki.
- Uwaga: zapisy i postęp „Wybór piętra” pamiętają numer piętra — po zmianie układu stary zapis z piętra 3+ wczyta nowy biom tego numeru.

**Testy:** testy bossów i biomów przepięte na nowy układ (piętra, krąg 8, ukryta komnata na piętrze 2, duet na piętrze 2 w każdym kręgu, Matka bez własnego piętra). Build zielony (2158 testów).

**Weryfikacja:** Playwright, `?floor=2&boss=1`: pasek „Matka i Król Pająków”, oboje walczą od wejścia, po pokonaniu obojga — nagroda. Bez błędów w konsoli.

## Krok 128 — Generator: bez równoległych korytarzy i pięter-okrążeń `#ocena` `#decyzja`

**Skąd:** ocena właściciela po testach (27.10.2026): „często spotykałem równolegle biegnące do siebie korytarze albo mapy będące jednym wielkim okrążeniem dookoła”. Właściciel poprosił o przegląd generatora przy okazji nowego biomu i bossów, wdrożenie bez pytania.

**Pomiar (480 pięter: piętra 1–8 kręgu × 60 seedów).** Narzędzie analizy w scratchpadzie, te same miary w `tests/dungeon/corridorLayout.test.ts`.
- **Równoległy bieg:** dwa pasy korytarza rozdzielone 1–3 kaflami muru na długości ≥ 6 kafli.
- **Czysty pierścień:** cykl pokojów bez skrótów obejmujący co najmniej połowę piętra.

| | przed | po |
|---|---|---|
| pięter z równoległymi korytarzami | 31% (piętro 8: 48%) | 5% |
| czysty pierścień ≥ połowy piętra | 7% | 1% |
| cykli na piętro (średnio) | 1,76 | 1,06 |

**Przyczyny:**
- Każdy korytarz był niezależnym „L” od środka do środka, więc korytarze z sąsiednich pokojów biegły obok siebie, czasem zlewając się w szeroki pas.
- Dodatkowe połączenia (pętle) łączyły losowe pary pokojów. Gdy para była już połączona, drugie „L” w drugą stronę tworzyło prostokąt z dwóch równoległych korytarzy. Gdy pokoje były daleko, powstawało okrążenie całego piętra.

**Zmiana (`dungeon/DungeonGenerator.ts`, liczby w `BASE_DUNGEON_CONFIG.routing`):**
- **Korytarz to najtańsza droga** (Dijkstra ze stanem kierunku):
  - krok kosztuje 1, zakręt +4, więc korytarze zostają proste jak dawne „L”;
  - krok po istniejącej podłodze kosztuje 0,5, więc korytarze łączą się w skrzyżowania;
  - krok, którego pędzel dotyka muru do 2 kafli od cudzej podłogi, kosztuje +6, więc korytarz nie biegnie wzdłuż innego ani nie ociera się o ściany pokojów.
  - Ograniczenia z kroku 45 (arena na końcu, ukryta komnata) działają jak dotąd.
- **Pętle to lokalne skróty.** Kandydaci to pary pokojów od najbliższych w przestrzeni (z lekkim losowym rozrzutem). Pętla:
  - musi obejmować co najmniej 3 pokoje, więc nie dubluje połączenia dwóch sąsiadów;
  - może objąć najwyżej połowę pokojów piętra, więc nie ma okrążenia;
  - musi być w co najmniej połowie nowym korytarzem, a nie przejściem po starych.
  - Liczba pętli bez zmian (`extraConnectionRatio`), ale część kandydatów odpada, stąd mniej cykli. Tracimy głównie te zbędne: równoległe duble i okrążenia.
- Rozmiary map, liczba i wielkość pokojów, arena i reguła końca piętra bez zmian. Te same seedy dają teraz inne mapy.

**Testy:** `tests/dungeon/corridorLayout.test.ts` (200 pięter):
- równoległe korytarze na mniej niż 10% pięter;
- pierścień na mniej niż 3%;
- na dużych piętrach średnio co najmniej 1 pętla;
- każde piętro spójne.

Dotychczasowe testy generatora i planerów (arena na końcu, ukryta komnata, zasadzki, kapliczki, pułapki…) przechodzą bez zmian.

**Czeka na ocenę właściciela:** czy mapy są ciekawsze i czy pętli nie jest za mało (do podkręcenia przez `extraConnectionRatio` albo `routing.loops.maxRoomsRatio`).

## Krok 129 — Spacja nie zatwierdza wyborów w menu `#ocena`

**Skąd:** karteczka testera (29.10.2026), uwaga 1: „spacja nie może służyć do zatwierdzania wyboru w menu — gracz stracił przez to zapis gry”. Spacja to dash, więc gracz wciska ją odruchowo w biegu; gdy w tej chwili otwierała się pauza albo menu, spacja wybierała podświetloną opcję.

**Zmiana:**
- `menuCommandFromKey` (`systems/gamepadInput.ts`) nie zamienia już spacji na `MenuCommand.Confirm`. Funkcja obsługuje klawiaturę w menu głównym, pauzie (z podstronami zapisu), wyborze bohatera i wyborze co-op, więc wszędzie tam zatwierdza tylko **Enter** (i kliknięcie, i A na padzie).
- Dołączanie do co-opu z klawiatury (`input/CoopJoinInput.ts`): tylko Enter, bez spacji — ta sama zasada.
- Bez zmian: spacja jako dash w grze, spacja w imieniu na ekranie śmierci, karty nagród (cyfry), dowolny klawisz na ekranie startowym (tylko pomija animację).

**Testy:** `tests/systems/gamepadInput.test.ts` — spacja daje `null`, Enter zatwierdza. `npm run build`: 131 plików, 2162 testy.

**Weryfikacja w przeglądarce:** w menu głównym trzy wciśnięcia spacji nic nie zmieniają, Enter przechodzi do wyboru bohatera.

## Krok 130 — Odliczanie 3-2-1 po wznowieniu z pauzy `#ocena` `#sterowanie`

**Skąd:** karteczka testera (29.10.2026), uwaga 3: „po wstrzymaniu gry w jakimkolwiek trybie musimy dać chwilę na przypomnienie graczowi, w jakiej sytuacji zatrzymał rozgrywkę — krótkie odliczanie 3-2-1”.

**Co powstało:**
- `systems/ResumeCountdown.ts` (czysty): odliczanie na surowym czasie klatek (`delta`), bo czas gry stoi w pauzie (`PauseClock`). Pojedyncza klatka liczy się najwyżej 100 ms, więc po zacięciu karty odliczanie nie przeskakuje.
- `scenes/PauseScene.ts`: „Wznów” (Enter, P, Esc na stronie głównej, Start, kliknięcie obok listy, stuknięcie na telefonie) nie zamyka już pauzy od razu:
  - panel menu znika, nakładka jaśnieje (alfa 0,22 zamiast 0,72), więc widać planszę, wrogów i HUD;
  - nad bohaterem (nie na nim) duża cyfra 3 → 2 → 1 z pulsem i podpis „Przygotuj się…”, piknięcie na każdą cyfrę, na start gry dźwięk potwierdzenia;
  - czas gry przez cały czas zamrożony, gra rusza dokładnie po 3 s;
  - Esc / P / Start / B w trakcie odliczania wraca do menu pauzy; utrata fokusu (inne okno, ukryta karta) też;
  - inne klawisze (zapis 1/2/3, M, kursor) w trakcie odliczania nic nie robią.
- Liczby i wygląd w `PAUSE_CONFIG.countdown` (`config/pauseConfig.ts`).
- Działa wszędzie, gdzie jest pauza: wspinaczka, areny, wybór piętra, co-op i telefon (ta sama `PauseScene`). Wyjście do menu z pauzy — bez odliczania.

**Testy:** `tests/systems/resumeCountdown.test.ts` — kolejność 3/2/1 i koniec po 3 s, jedna zmiana na krok, długa klatka nie przeskakuje, domyślne 3 s.

**Weryfikacja:** `npm run build`; w przeglądarce (Playwright): Esc → pauza, Enter → odliczanie z widoczną planszą, czas gry stoi (`time.now` bez zmian), Esc w trakcie → z powrotem menu, P → po 3 s gra rusza; `npm run smoke` solo i `--coop`.

**Czeka na ocenę właściciela:** długość (3 s), jasność nakładki, czy podpis „Przygotuj się…” jest potrzebny.

## Krok 131 — Bossowie nie pojawiają się bohaterowi na twarzy `#ocena` `#boss` `#areny-bossow` `#coop`

**Skąd:** karteczka testera (29.10.2026, przekazana przez właściciela), uwaga 2: „nasze pająki i inne bosy respią się bohaterowi na twarzy — nie może tak być”.

**Przyczyna:**
- Boss stawał zawsze na środku areny, a w duecie — 2,5 kafla po bokach środka (Król z lewej, Matka z prawej).
- W arenach bossów i przy `&boss=1` bohater startuje 2 kafle od lewego muru areny, czyli ok. 3 kafle od środka. Król Pająków stawał wtedy pół kafla od niego (seed 7, piętro 2: 1,5 kafla między środkami ciał).
- We wspinaczce Król w duecie mógł stać ok. 3,5 kafla od wejścia areny, gdy wejście było z lewej.
- Świta liczyła odstęp tylko od jednego bohatera — w co-opie mogła wyjść tuż przy drugim.

**Zmiana:**
- Nowy czysty planer `dungeon/BossSpawnPlanner.ts` (`planBossSpawn`, `spawnKeepOuts`): wymarzone miejsce (środek, w duecie bok środka) zostaje, jeśli trzyma odstęp od wszystkich bohaterów, od wejść areny i od drugiego bossa duetu. W przeciwnym razie boss staje na najbliższym kaflu areny, który odstęp trzyma (ciało mieści się na arenie); gdy takiego nie ma — tam, gdzie brakuje go najmniej.
- Liczby w `BOSS_SPAWN_SAFETY` (`config/bossConfig.ts`): 5 kafli od bohatera i od wejścia, 4 kafle między bossami duetu.
- `BossFight` planuje start przy tworzeniu walki (`spawnPoint`); `BossEncounter` rozstawia duet: gospodarz omija miejsce partnera, partner — miejsce gospodarza. Partner wchodzący windą (sprzątaczki) startuje poza areną, więc gospodarz go nie omija.
- Wyjście sprzątaczki z windy: bohater stojący przed drzwiami zostaje odsunięty poza jej ciało (+24 px), zanim się pojawi.
- Świta: odstęp od **każdego** żywego bohatera (co-op) i 4 zamiast 3 kafli (`RETINUE_BASE.minPlayerDistanceTiles`).
- Wspinaczka: boss pojedynczy nadal stoi na środku (wejścia są ok. 6 kafli od środka); trudność walki bez zmian.

**Testy:** `tests/dungeon/BossSpawnPlanner.test.ts` (środek zostaje, gdy bohater daleko; areny — odsunięcie na 5 kafli; duet z dwoma bohaterami i wejściem; ciało na arenie; brak pełnego odstępu; determinizm), świta w co-opie w `tests/systems/BossRetinue.test.ts`; planer dopisany do `PURE_FILES`.

**Weryfikacja w przeglądarce** (pozycje startu w kaflach):
- duet, piętro 2, `&boss=1`: bohater (48,5; 13,5), Król (51,5; 9,5) — 5 kafli, wcześniej 1,5; Matka (55; 13,5);
- to samo w co-opie: obaj bohaterowie co najmniej 5 kafli od obu bossów;
- areny bossów, arena 2: Król 5 kafli od bohatera;
- Grzybowy Pożeracz, piętro 3, `&boss=1`: 5,1 kafla (wcześniej ok. 4);
- wspinaczka bez `&boss=1`: miejsca bez zmian.
- `npm run build`, `npm run smoke` i `npm run smoke -- --coop`.

**Czeka na ocenę właściciela:** czy 5 kafli wystarcza i czy boss odsunięty od środka areny w arenach nie przeszkadza.

## Krok 132 — Wrogowie czekają za kratami `#ocena` `#zasadzka`

**Skąd:** ocena właściciela (29.10.2026): w zasadzce z upiorami, po opuszczeniu krat, wróg z korytarza próbował atakować i przebić się przez kratę. Właściciel: wrogowie spoza zamkniętego pokoju mają stanąć tuż przy kracie i czekać, a po podniesieniu krat ruszyć na ułamek sekundy szybciej („nabuzowani i wygłodniali”).

**Reguła (`systems/GateWait.ts`, liczby w `config/gateWaitConfig.ts`)** — wspólna dla zasadzki i areny bossa, bo obie opuszczają te same kraty:
- Kraty opadają → pokój trafia do rejestru razem z miejscami czekania: środek kraty przesunięty o 0,85 kafla na zewnątrz (`gatePosts`; krata z murem za plecami nie ma miejsca).
- Wróg spoza pokoju, którego cel stoi w środku, a który już ściga (albo widzi cel w zasięgu aggro), idzie do najbliższego miejsca czekania widocznego z jego pozycji i stoi przodem do celu. Nie atakuje (dotyczy też strzelców i szarży Tarczownika); zaczęty zamach przepada. Wróg bezczynny daleko od pokoju zostaje bezczynny.
- Czekając, przebiera nogami w miejscu (animacja chodu) — widać, że się rwie.
- Kraty się podnoszą → każdy czekający dostaje zryw: 450 ms z prędkością ×1,8, potem zwykły pościg.
- Wyjątki: strzelcy w galeriach areny Strażnika Bram (krok 44 — ostrzał zza krat jest ich zadaniem) i Czyhacz w kryjówce. Upiory zasadzki i świta bossa są w środku, więc reguła ich nie dotyczy.

**Phaser:** `EnemyPerception.holdAt` / `speedMultiplier` (wróg wykonuje rozkaz w `Enemy.waitAtGate`), `EnemyManager` pyta `GateWait` o rozkaz w każdej klatce, `AmbushManager` i `ArenaGates` zgłaszają opuszczenie i podniesienie krat.

**Testy:** `tests/systems/gateWait.test.ts` — miejsca czekania po stronie korytarza, krata z murem za plecami, wróg w pokoju i wróg bezczynny nie czekają, wybór najbliższej kraty, powrót do pościgu, gdy cel wyjdzie, zryw tylko dla czekających i tylko przez `durationMs`, miejsca czekania aren na prawdziwych piętrach.

**Weryfikacja:** `npm run build`; scenariusz w przeglądarce (seed 1, piętro 2): Rusher wpuszczony do korytarza nad zasadzką podszedł pod kratę, stanął 11 px od niej i stał przez całą falę; po podniesieniu krat ruszył z prędkością 248 px/s (bazowo 138) i po ok. 0,45 s wrócił do 138. `npm run smoke` solo i `--coop` bez błędów.

**Czeka na ocenę właściciela:** długość i siła zrywu, odległość od kraty, czy wrogowie z dalszych korytarzy mają dołączać (dziś tylko ci, którzy już ścigają albo widzą bohatera).

## Krok 133 — Czat „Napisz do autora” i ukryta tablica współtwórców `#decyzja` `#feedback`

**Skąd:** pomysł właściciela (29.10.2026): F9 jest ukryte (na laptopie to Fn+F9, w Firefoksie skrót czytnika, na telefonie go nie ma) i działa w jedną stronę. Właściciel chce czegoś „jak okienko w Messengerze”: Enter w grze i piszesz, co cię gryzie. Publiczne GitHub Issues i Discord odpadają (prywatność, za dużo). Do tego `#decyzja`: **ukryta tablica zasłużonych testerów** — kiedyś osiągnięcie albo lista w menu; punkty to gwiazdki przyznawane ręcznie przez autora, a ogólna liczba zgłoszeń jest zapisywana obok, tylko informacyjnie (nie jest wiążąca). Tester rozpoznawany anonimowym identyfikatorem przeglądarki (jak w F9) i imieniem z tablicy wyników.

**Gra:**
- **Enter w grze** (PC, solo i co-op) pauzuje i otwiera okienko „Napisz do autora”; po wysłaniu (Enter) okienko dziękuje i gra wraca z odliczaniem 3-2-1. Shift+Enter — nowa linia, Esc — zamknij.
- **Pauza:** pozycja „💬 Napisz do autora” (przed „Menu główne”) — tak samo na padzie (A — wyślij, B — zamknij; pisze się z klawiatury) i na telefonie (stuknięcie otwiera pole z klawiaturą ekranową). Pozycja jest tylko wtedy, gdy gra zna adres workera (`VITE_SCORES_URL`).
- Okienko to warstwa DOM (`diagnostics/FeedbackBox.ts`), bo tylko prawdziwe pole tekstowe pozwala wygodnie pisać, także na telefonie. Klawisze w okienku nie docierają do Phasera (inaczej P wznawiałoby grę, M wychodziło do menu).
- Wiadomość: słowa testera, a pod kreską kontekst (piętro, bohater, HP, złoto, walka z bossem, PC/telefon, wersja) i podpis imieniem z tablicy wyników (`systems/Feedback.ts`). Bez dziennika i nagrania — to nie raport błędu.
- Limity gry: 2–600 znaków, co najmniej 10 s odstępu, 12 wiadomości na sesję (`config/feedbackConfig.ts`). Zgłoszenia F9 też dostają imię gracza.

**Worker (`worker/src/reports.js`, `index.js`, `inbox.js`):**
- Wiadomości to zgłoszenia rodzaju `feedback` (koperta wersji 1 przewidziała go od kroku 57; nowe pole `client.name`). **Nie są kasowane po 30 dniach** (retencja dotyczy tylko raportów F9) i mają osobne limity z adresu: 12 na godzinę, 40 na dobę (raporty F9 bez zmian: 5 i 20).
- Tabela `contributors`: na identyfikator przeglądarki — imię, liczba wiadomości, liczba raportów F9, suma gwiazdek, pierwsza i ostatnia data. Przy każdym zgłoszeniu licznik rośnie.
- `PATCH /reports/:id {stars: 0–3}` (token autora) — gwiazdki za wiadomość; suma przeliczana w `contributors` (także po usunięciu wiadomości). `GET /contributors` (token) — ukryta tablica: najpierw gwiazdki, potem liczba wiadomości.
- **Skrzynka autora: `GET /inbox`** — strona w workerze: token wpisuje się raz (zostaje w tej przeglądarce), zakładki Wiadomości (treść, kontekst, ★ 1–3, usuń), Współtwórcy, Raporty F9. Sama strona nic nie zdradza bez tokena; treść testerów wstawiana tylko jako tekst.
- Lista `/reports` zwraca też początek treści (`preview`, 700 znaków), imię i gwiazdki.
- Migracja `worker/migrations/0005_feedback.sql` (kolumny `player_name`, `stars`, tabela `contributors`) — **przed wdrożeniem workera**.

**Testy:** `tests/systems/feedback.test.ts` (porządkowanie wiadomości, kontekst, imię w kopercie zgodne z walidacją workera), `tests/systems/pauseMenu.test.ts` (pozycja w pauzie), `tests/worker/reports.test.ts` i `index.test.ts` (osobne limity, imię, licznik współtwórcy, gwiazdki tylko z tokenem i 0–3, suma po usunięciu, cron nie rusza wiadomości, `/inbox` bez danych).

**Weryfikacja:** `npm run build`; w przeglądarce (worker podstawiony przez Playwright): PC — Enter w grze otwiera okienko w pauzie, wpisane „P”, „M”, „N” zostają w polu (gra dalej w pauzie), Enter wysyła kopertę `feedback` z imieniem i kontekstem, okienko znika, gra wraca z odliczaniem; telefon (`mobile.html`) — stuknięcie pozycji w pauzie otwiera pole z fokusem, „Wyślij” wysyła. `npm run smoke` (piętra 1–2, trzej bohaterowie) bez błędów.

**Wdrożenie (29.10.2026, zgoda właściciela):** migracja `0005_feedback.sql` na produkcyjnej D1, tabela `contributors` uzupełniona z dotychczasowych zgłoszeń (3 przeglądarki, 8 raportów F9), worker wdrożony; próbna wiadomość przyjęta (201, imię i licznik zapisane) i usunięta. Skrzynka: `https://tower-crawler-scores.wvytz.workers.dev/inbox`.

**Na później:** osiągnięcie „Współtwórca TOP DOWN” albo lista zasłużonych w menu (gra zapyta worker o swoje gwiazdki), odpowiedzi autora i statusy widoczne dla testera („zrobione w wersji X”), kod testera do przeniesienia historii na inne urządzenie.

## Krok 134 — Jeden tarczownik i jedno piętro Piekła `#decyzja` `#boss` `#balans`

**Skąd:** decyzja właściciela (30.10.2026): „scalamy tarczowników, jeden wystarczy, tak samo jeden poziom z ich biomu”. Dwaj bossowie z tarczą (Strażnik Bram, Kat Otchłani) na dwóch piętrach Piekła to za dużo tego samego.

**Zmiana:**
- **Piekło ma jedno piętro (4)** i jednego bossa z tarczą — **Kata Otchłani**. Kat ma już wszystkie ciosy Strażnika (tarcza ze zbijaną osłoną, wirujący łańcuch, uderzenie tarczą, skok), a do tego hak, oddech palenisk, rozgrzewanie tarczy promieniem i pierścień ognia — jest „scalonym” tarczownikiem. Galerie z kultystami (Strażnik) nie przechodzą na Kata — wybór właściciela na karcie decyzji (Kat bez galerii).
- **Strażnik Bram** wypada ze wspinaczki i aren bossów; definicja, sprite'y i galerie zostają w kodzie (jak Pajęcze leże), gdyby miał wrócić.
- **Krąg wieży: 8 → 7 pięter** (`TOWER_CONFIG.floorsPerLoop`): 1 ruiny, 2 Grzybnia (pajęczy duet), 3 Cmentarzysko, 4 Piekło (Kat), 5 Zadymiona palarnia (Baron Dymu), 6–7 Lustrzana komnata (sprzątaczki). Duet sprzątaczek (`BOSS_DUETS`) przeniesiony na `floorInLoop: 7`. Areny bossów idą za `BOSS_BY_FLOOR` — arena 4 to Kat, arena 5 Baron itd.
- Paleniska: `heatBaseFloor` zostaje 5 — na piętrze 4 tempo bazowe, w kolejnych kręgach przyspieszają jak dotąd.
- Elita Tarczownik (szarża, kroki 99 i 113) bez zmian — to cecha elity, nie boss.

**Skutki uboczne (świadome):** zapis gry i postęp wyboru piętra trzymają numer piętra, więc stary zapis z piętra 5–8 wczyta się w nowym układzie (np. dawne piętro 5 z Katem to teraz palarnia, dawne 8 — ruiny drugiego kręgu). Klucze `tower-crawler.*` bez zmian; wyniki na tablicach bez zmian.

**Testy:** zaktualizowane `GateWarden`, `SmokeBaron`, `Cleaners`, `biomes`, `bossDuet`, `bossDuetArrival`, `towerLoop`; nowy test: Strażnik Bram nie kończy żadnego piętra kręgu.

**Weryfikacja:** `npm run build` (2205 testów); w przeglądarce `?seed=7&floor=N&boss=1`: piętro 4 — Piekło, Kat Otchłani z paleniskami; 5 — palarnia; 7 — Lustrzana komnata; 8 — ruiny (drugi krąg). Bez błędów w konsoli.

## Krok 135 — Ikonka gry: wieża, czarne słońce i zaświaty `#decyzja` `#ikonka`

**Skąd:** prośba właściciela (30.10.2026) o ikonkę w motywie zniszczonej wieży z czarnym słońcem (ekran startowy, krok 60). Trzy propozycje w pikselach (A „Zaćmienie”, B „Czarne Słońce”, C „Góra i dół”) i na życzenie właściciela C2 — wersja C bez żółtej linii między światami. **Wybór właściciela: C2.**

**Co powstało:**
- Generator `tools/game_icon.py` (Pillow): rysunek 32×32 z palety `SPLASH_PALETTE` — wyszczerbiona wieża przed czarnym słońcem, pod spękaną ziemią jej czerwone odbicie w zaświatach z czerwonym słońcem (TOP i DOWN bez słów). Granicą światów jest ciemny pas gruzu z żarzącymi się pęknięciami.
- Eksport do `public/icons/`: `favicon.svg` (ostre piksele, `crispEdges`), `favicon-32.png`, `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png`. PNG powiększane całkowicie (najbliższy sąsiad); przy 180 px margines powtarza skrajne piksele.
- `index.html` i `mobile.html`: favicon SVG z zapasowym PNG i ikona dla iOS. Wersja na telefon dostała też `manifest.webmanifest` (ikony 192/512, pełny ekran, poziomo) — „Dodaj do ekranu głównego” pokazuje ikonkę gry.

**Testy i weryfikacja:** `npm run build` (typy, 2205 testów, build); w `dist/` linki ikon mają ścieżki względne (`./icons/…`, działa pod `/topdown/` na Pages), pliki ikon i manifest są w buildzie. Podglądy 16/32/64/192 px ocenił właściciel.

**Na później:** ikonka może trafić na ekran wyboru, do plakatów i na kartę udostępniania (Open Graph).

## Krok 136 — Paski HP duetu i strzałka do bossa poza kadrem `#ocena` `#boss` `#areny-bossow`

**Skąd:** prośba właściciela (30.10.2026): „każdy z bossów pająków musi mieć swój własny pasek HP widoczny na ekranie. Poprawmy też minimalnie widoczność na arenach bossów — frustrujące, gdy boss zostanie daleko w narożniku i zatrzyma się na dłuższej animacji”.

**Co powstało:**
- **Osobne paski duetu.** `duetStatus` (`systems/BossDuet.ts`) oddaje oprócz sumy HP listę `members` (imię, HP, wściekłość, pokonany). HUD rysuje w duecie dwa paski obok siebie w szerokości dawnego jednego (2 × 200 px), z imieniem nad każdym: wściekły — pomarańczowe imię, pokonany — pusty pasek i wyszarzone imię. Plansza walki („Pajęczy duet”) bez zmian. Działa też dla sprzątaczek (krok 126): do wejścia blondynki jeden pasek, potem dwa.
- **Strzałka do bossa poza kadrem.** Zamiast oddalać kamerę (pole widzenia zmienia balans, krok 118) HUD pokazuje przy krawędzi ekranu pulsujący czerwony grot w stronę każdego walczącego bossa, którego środek jest poza kadrem albo przy samym brzegu. Geometria w czystym `systems/OffscreenPointer.ts` (`edgePointer`), liczby w `BOSS_POINTER_CONFIG` (`config/gameConfig.ts`), pozycje walczących bossów — `BossEncounter.fightingPositions`. Działa we wszystkich walkach z bossem, solo i w co-opie, na PC i telefonie.

**Decyzje:** najlżejsza poprawka widoczności — bez zmiany zoomu i kamery; boss „uśpiony” w windzie nie dostaje strzałki.

**Testy i weryfikacja:** `tests/systems/offscreenPointer.test.ts` (w kadrze — brak, krawędź, skos), nowy test pasków w `tests/systems/bossDuet.test.ts`; `npm run build` (typy, 2211 testów, build). W przeglądarce (`?floor=2&boss=1`): dwa paski „Król Pająków” / „Matka Pająków”, po odsunięciu bossów poza kadr — dwie strzałki przy dolnej krawędzi w ich stronę.

**Do oceny:** wielkość i miejsce strzałki (przy dolnej krawędzi zahacza o linię podpowiedzi sterowania), czy wystarcza, czy jednak lekko oddalić kamerę na arenie.

## Krok 137 — Brudna Wiedźma i Bociani Ogród `#decyzja` `#boss` `#brudna-wiedzma` `#bociani-ogrod`

**Skąd:** szkic właściciela (30.10.2026, „WITCH?”): wyszczerzona wiedźma z długimi czarnymi włosami w pomarańczowo-czarnej sukni z zielonym obrąbkiem, z czerwonym kwiatem, wokół bociany, ptaszek i żuk. Pytanie: bohaterka czy boss? Moja rekomendacja — boss (bohaterka może się odblokować po jego pokonaniu, później), projekt w Claude Doc „Wiedźma — bohaterka czy boss?”. `#decyzja` Właściciel: boss, nazwa **Brudna Wiedźma**, nowe piętro na końcu kręgu, przejście z Lustrzanej komnaty uzasadnione fabułą — „oczyszczenie, złudna czystość, potem totalny mrok, a następnie portal i wędrówka przez jeszcze gorsze odmęty”.

**Co powstało:**
- **Piętro 8 — Bociani Ogród** (`BiomeId.StorkGarden`): zarośnięty taras na szczycie kręgu nocą. Krąg ma znów 8 pięter (`floorsPerLoop` 8). Kafle `tools/tower_ruins_tiles.py --biome stork_garden` (paleta `bociani_noc`: płyty w barwie mokrej ziemi — z dala od fioletu Czarodziejki i zieleni łucznika, sprawdzone metryką czytelności; mury z chłodnego kamienia, trawa w fugach i mech), lica: bluszcz, gniazda, mech; nakładki: kępy trawy, błoto z tropami ptaków, czerwone kwiatki, pióra. Noc `GARDEN_NIGHT` — najgęstszy mrok kręgu (0,94). Ku arenie więcej piór i gniazd, zielonkawa poświata. Wrogowie na razie z ruin (jak w Lustrzanej komnacie).
- **Zapowiedź na piętrze 7:** pióra na lustrzanej posadzce (`decal.feathers` także w arkuszu Lustrzanej komnaty) i nowe okrzyki sprzątaczek „Znowu te ptaszyska!”, „Kto tu napierzył?!”.
- **Brudna Wiedźma** (`DIRTY_WITCH`, „Pani Bocianich Gniazd”), ataki w czystym `ai/witchAttacks.ts` (wspólne pomocniki planów przeniesione do `ai/planHelpers.ts`):
  - **klucz bocianów** — 3 równoległe pasy cieni (we wściekłości 4) w kierunku wiedźma → bohater, jeden przez bohatera, między pasami 44 px przejścia; potem bocian przelatuje pas i strefy uderzają po kolei pod nim;
  - **pikowanie** — miejsca wokół bohatera (pierwsze na nim), w każde po kolei spada ptak z góry;
  - **kwiat-oko** — nasiona lecą łukiem, wyrastają czerwone kwiaty z okiem i 3 razy pulsują pierścieniem 8 kul pyłku (kolejne pulsy obrócone o pół kroku), potem więdną;
  - **wir sukni** — fala wokół niej i pierścień liści;
  - **druga faza** (od połowy HP, nowe pole `enragedPattern` w `BossDefinition`, obsługa w `BossBrain`): dochodzi rój żuków-kamikaze (zachowanie pajączków, własny wygląd — `SpiderlingDefinition.look`, `spiderlingVisual`) i lot na bocianach (skok na miejsce bohatera); serie ataków jak u innych bossów we wściekłości. Nie mówi — chichocze i krzyczy krótko („Hi hi hi!”, „Lećcie, ptaszki!”, „Dziobać!”, „Kwitnij!”, „Bzzz!”).
- **Grafika:** `tools/witch_sprites.py` — wiedźma (128×128, 8 kierunków: chód, czar, wir, lot na bocianach, chichot; śmierć — suknia opada, ptaki odlatują, zostaje kwiat), bocian w locie (obracany w kierunku lotu), pikujący ptak, kwiat-oko, pyłek, liść, nasiono, żuk i jego wybuch. **Dźwięk:** nowy `SoundCue.WingFlap` (trzepot skrzydeł) przy kluczu i pikowaniu.

**Decyzje (moje, do oceny):** liczby ataków; kwiaty na razie nie do zniszczenia (więdną same po 3 pulsach); pas bocianów przy uderzeniu tylko lekko błyska (stref jest kilkadziesiąt — bez huku wybuchu); trzecia faza z koncepcji (żywa tarcza z ptaków) i odblokowanie wiedźmy jako bohaterki — osobne kroki; przejazd windą sprzątaczek na dach (z koncepcji) — na razie tylko w fabule, schody jak zwykle.

**Testy i weryfikacja:** `tests/ai/DirtyWitch.test.ts` (piętro 8 i krąg 16, pasy bocianów i przejścia między nimi, kolejność uderzeń, pikowanie, kwiaty i pulsy, wir, druga faza w `BossBrain`, skalowanie, animacje), testy biomów (Bociani Ogród, pióra w Lustrzanej komnacie); `npm run build` (typy, 2254 testy, build). W przeglądarce (`?floor=8&boss=1&hero=archer`): wszystkie ataki, przejście w drugą fazę z rykiem i żukami, bez błędów w konsoli. `npm run smoke` i `npm run smoke -- --coop` — patrz niżej.

**Do oceny właściciela:** wygląd wiedźmy i bocianów, czytelność pasów bocianów (dużo czerwonych kółek), trudność, czy noc w ogrodzie nie jest za ciemna.
## Krok 139 — Muzyka: dwa style — Lucent i Horror (minimalny house) `#ocena` `#decyzja` `#dzwiek`

**Skąd:** prośba właściciela (30.10.2026): „zmień ten ambient na prosty house'owy bit z kategorii horror minimal tech”, a potem `#decyzja`: „dodaj to jako drugi preset. Nazwij pierwszy Lucent, a ten — horror”.

**Co powstało:**
- **Nowy kompozytor** (`systems/MusicComposer.ts`, czysty TS): pętla 4/4 w 16 krokach na takt. Stopa na każdą ćwierćnutę, otwarty hi-hat na offbeat, klask na 2 i 4, toczący się bas na akordzie z progresji, krótki ciemny stab co drugi takt, pod spodem dron (prima + interwał grozy) i rzadki „ping” w echu (deterministyczny seed). Fraza 16 taktów kończy się 2-taktowym przełamaniem (bez stopy, basu i klasku); pierwsze 4 takty utworu bez klasku i staba — muzyka się rozkręca.
- **Dwa klimaty tej samej pętli** (`MUSIC_THEMES`): wieża i menu — a-moll, 122 BPM, dron z małą sekundą; zaświaty — e frygijski, 118 BPM, dron z trytonem, gęstsze pingi, inny rytm basu.
- **Walka z bossem** (`setMusicIntense`): szesnastkowe zamknięte hi-haty, stab w każdym takcie, częstsze pingi, bez przełamań.
- **Nowe głosy odtwarzacza** (`audio/MusicPlayer.ts`): stopa (sinus z opadającą wysokością), hi-haty i klask (szum za filtrem), bas-piła z zamykającym się filtrem, stab z dwóch rozstrojonych pił, dron z dwóch sinusów, ping; stab i ping idą do echa (kropkowana ósemka ze sprzężeniem). Barwy i głośności w `MUSIC_MIX`.
- **Dwa zestawy muzyki** (`MusicPreset`, `MUSIC_PRESETS`): **Lucent** — dawny ambient z kroku 116 (pad, bas, dzwonki, bęben-serce; bez zmian w brzmieniu) i **Horror** — nowy house. Pauza → „Dźwięk i obraz” → pierwsza pozycja „Styl muzyki: LUCENT / HORROR” (← →, Enter, klik albo stuknięcie; pad tak samo). Wybór zapisuje się w ustawieniach dźwięku (`AudioSettings.preset`, ten sam klucz w `localStorage`; stare zapisy bez pola dostają Lucent), a bieżący utwór przechodzi płynnie w nowy styl. Domyślnie Lucent.
- Kanał muzyki, głośność z pauzy, N, wyciszenie na starcie i przyciszanie na pauzie — bez zmian (te same `SoundBoard` i szyna muzyki).

**Decyzje:** dalej synteza w kodzie, bez plików audio. Hi-haty celowo ciche i krótkie (pamiątka po kroku 116a: zmęczenie ucha po 20 minutach).

**Testy i weryfikacja:** `tests/systems/musicComposer.test.ts` (Horror: stopa i przełamanie, wstęp, tryb bossa, dron z interwałem grozy, pingi; Lucent: dawne testy bębna i oddechu dzwonków; każdy zestaw gra swoimi głosami; determinizm dla obu zestawów i klimatów), `tests/systems/audioSettings.test.ts` (zapis zestawu, zawijanie), `pauseMenu.test.ts`; `npm run build` (typy, 2221 testów, build). W przeglądarce: pauza pokazuje „Styl muzyki: LUCENT”, → zmienia na HORROR i zapisuje `preset: "horror"`, bez błędów w konsoli. W Chromium wyrenderowane próbki (OfflineAudioContext, prawdziwy `MusicPlayer`): wieża 40 s, zaświaty 40 s, boss 20 s — szczyt ok. 0,31 przed głośnością kanału, bez przesterowania, brak błędów w konsoli.

**Do oceny:** czy klimat trafiony; tempo (122/118), głośność stopy względem efektów, czy pingi i dron nie męczą po dłuższej grze.

## Krok 140 — Czytelny przycisk pauzy na telefonie `#ocena` `#mobile`

**Skąd:** `#ocena` właściciela (30.10.2026): przy rozmowie z nowym testerem sam nie wiedział, gdzie jest pauza — dwie kreski „II” w małym kółku nic nie mówią. Pauza na telefonie jest ważna, bo prowadzi też do opcji i czatu „Napisz do autora”.

**Co powstało:**
- Przycisk pauzy w wersji mobilnej (`mobile/TouchScene.ts`, `drawPauseButton`) to teraz podłużna pigułka 92×32 px pod minimapą: ciemne tło, złota obwódka, rysowana ikonka ⏸ i podpis **PAUZA** (16 px, złoty) — widać ją od razu i odróżnia się od szarych kółek walki.
- Strefa dotyku prostokątna (`onPauseButton`): wymiary × `hitSlop`, w pionie jeszcze +8 px.
- Wymiary i położenie w `TOUCH_BUTTONS.pause` (`config/touchConfig.ts`), napis w `TOUCH_LABELS.pause`.

**Decyzje:** podpis „PAUZA”, nie „STOP” ani „MENU” — „stop” brzmi jak koniec gry, a „menu” myli się z menu głównym. Wersja PC bez zmian (pauza pod Esc/P i padem Start).

**Testy i weryfikacja:** `npm run build` (typy, 2221 testów, build). W Chromium z emulacją telefonu (Pixel 7 poziomo, `mobile.html`): przycisk widoczny pod minimapą, stuknięcie przy jego krawędzi otwiera pauzę.

**Do oceny:** czy przycisk jest dość widoczny i nie zasłania minimapy na dużych piętrach.

## Krok 141 — Wygodniejsze sterowanie na telefonie `#ocena` `#mobile` `#sterowanie`

**Skąd:** `#ocena` testera przekazana przez właściciela (30.10.2026): sterowanie na telefonie „bardzo ciężkie i niewygodne”; ma być naturalne dla gry zręcznościowej.

**Co było nie tak (emulacja Pixel 7 poziomo):**
- Płótno 16:9 na szerokim telefonie zostawia po bokach czarne pasy (ok. 90 px CSS), a przyciski były rysowane na płótnie — kciuk musiał sięgać daleko od krawędzi ekranu, a przyciski zasłaniały walkę. Rozmiar przycisków zależał od skali płótna (na mniejszym telefonie mniejsze).
- Gałka ruchu stała tam, gdzie kciuk dotknął: po odjechaniu kciukiem daleko zawrócenie wymagało cofnięcia przez cały dawny środek.
- Duże kółko ataku czekało 150 ms (przytrzymanie) albo na puszczenie (stuknięcie) — cios zawsze spóźniony.

**Co powstało:**
- **Przyciski i gałka przy krawędzi ekranu** (`systems/touchLayout.ts`, czysta geometria): pozycje i promienie w pikselach CSS ekranu, liczone od prawego dolnego rogu bezpiecznego obszaru (wcięcie, pasek „home”). Na szerokim telefonie przyciski leżą w czarnym pasie obok gry. Rysuje je nowa warstwa `mobile/TouchOverlay.ts` (przezroczyste płótno 2D na całym ekranie, bez łapania dotyku). Układ właściciela z kroku 96a zostaje: duże kółko w rogu, PPM wyżej po prawej, zryw po lewej, E nad zrywem, ultimate nad kółkiem.
- **Gałka idzie za kciukiem** (`followStickOrigin`): mniejszy promień (44 px CSS), mniejsza martwa strefa (0,18); blada podpowiedź gałki w lewym dolnym rogu, gdy kciuk jej nie trzyma.
- **Atak od razu:** dotknięcie dużego kółka to natychmiastowy cios z celowaniem samym w najbliższego wroga; przeciągnięcie przejmuje cel. PPM bez zmian (ładunki są cenne: przeciągnij albo stuknij).
- Większe strefy dotyku (`hitSlop` 1,25), większy zryw.
- Pauza (krok 140) i przyciski ekranu śmierci zostają na płótnie gry, pod minimapą.

**Decyzje:** bez automatycznego ataku (gra zręcznościowa — o ciosach decyduje gracz) i bez dasha gestem (ryzyko przypadkowego zrywu przy szybkim ruchu kciuka); oba do rozważenia po teście.

**Testy i weryfikacja:** `tests/systems/touchLayout.test.ts` (położenie od krawędzi ekranu, przyciski mieszczą się na 640×360 i nie nachodzą na siebie, strefa dotyku i najbliższy środek, gałka za kciukiem). `npm run build` (2232 testy). Chromium z emulacją Pixel 7: przyciski w czarnym pasie, gałka po cofnięciu kciuka o 60 px od razu zawraca, przeciągnięcie kółka i PPM celuje, zryw, pauza otwiera się, na pauzie przyciski znikają.

**Do oceny właściciela i testera:** położenie i wielkość przycisków na prawdziwym telefonie, czułość gałki, czy cios od razu nie marnuje ataków.

## Krok 142 — Ekran „Na Safari tej gry nie odpalisz” `#decyzja` `#przegladarki`

**Skąd:** `#decyzja` właściciela (30.10.2026): gra nie wspiera Safari. Kto wejdzie z Safari, zamiast gry dostaje ekran: „Na Safari tej gry nie odpalisz. Zainstaluj Firefoxa, DuckDuckGo albo Brave'a… albo oddaj wszystkie swoje informacje Chrome'owi.”

**Co powstało:**
- `core/browserGate.ts` (czysty): `isPlainSafari` rozpoznaje samo Safari po user-agencie (`Version/… Safari/` bez znaczników innych przeglądarek: CriOS, FxiOS, EdgiOS, OPiOS, `Ddg/`, GSA, przeglądarki w aplikacjach, Chrome/Android). Na iPhonie każda przeglądarka działa na WebKicie i udaje Safari — bez tych wykluczeń odcięlibyśmy wszystkie iPhone'y. Brave na iPhonie ma user-agent Safari, ale wystawia `navigator.brave`, więc też przechodzi.
- `browser/SafariGate.ts`: ekran w DOM nad stroną (ikonka gry, czerwony napis, przyciski Firefox / DuckDuckGo / Brave, mniejszy link do Chrome'a). Wywołany w `main.ts` i `mobile/main.mobile.ts` przed `startGame` — na Safari Phaser w ogóle nie startuje. Ekran przewija się, gdy telefon jest poziomo, i leży nad napisem „Obróć telefon”.
- Furtka w adresie: `?safari=1` — ekran w każdej przeglądarce (podgląd), `?safari=0` — wpuszcza mimo Safari (test, obejście dla właściciela).

**Decyzje:** wykrywanie po user-agencie, nie po silniku — inaczej padłyby iPhone'y z innymi przeglądarkami. Ryzyko: przeglądarka na iPhonie, która nie dopisuje znacznika do user-agenta (np. Firefox Focus, Arc), zostanie wzięta za Safari; wtedy dopisujemy jej znacznik do `NOT_SAFARI`.

**Testy i weryfikacja:** `tests/core/browserGate.test.ts` (prawdziwe user-agenty Safari na Macu, iPhonie i iPadzie oraz Chrome/Firefox/Edge/DuckDuckGo/aplikacji Google na iPhonie, przeglądarek PC i Androida; furtka). `npm run build` (typy, 2230 testów, build). W Chromium: `?safari=1` na PC, user-agent iPhone'a z Safari na `mobile.html` pionowo i poziomo — ekran; user-agent Chrome na iPhonie i `?safari=0` — gra startuje. Zrzuty: `screens/krok142-safari-*.png`.

**Do oceny:** treść i wygląd ekranu.
## Krok 143 — Złoto samo leci do bohatera, mniejsze i słabsze chmury trucizny `#ocena` `#decyzja` `#balans` `#feel`

**Ocena właściciela (30.10.2026):** gra jest fajna, ale brakuje „feelu”. Trzy zarzuty: cofanie się po monety od wroga, który padł wcześniej; błąkanie po nieokreślonych lokacjach; plamy z wybuchających pułapek (trujące chmury) „za szybkie, za duże i biorą za dużo”. `#decyzja` kierunek: głównym zagrożeniem ma być **natłok mobów**, a nie bossowie i pułapki. Ten krok to szybkie wygrane; reszta planu (fale mobów, mniejsze piętra, strzałka do celu, lżejsi bossowie) jest w dokumencie-wizji i czeka na decyzje właściciela.

**Co powstało:**
- **Złoto leci samo** (`LootManager.homeGold`, czysto: `goldHomingSpeed`, `goldArrives` w `systems/Loot.ts`, liczby w `PICKUP_CONFIG.goldHoming`): po 0,3 s rozsypania każda moneta leci do najbliższego żywego bohatera z dowolnej odległości, przez ściany (w locie bez kolizji), od 160 px/s z przyspieszeniem 1600 px/s² do 900 px/s. Moneta z 340 px wpada w ok. 1 s. Przy niskim FPS moneta nie krąży wokół celu (zebranie, gdy przeleciałaby bohatera w jednej klatce). Mikstury i przedmioty bez zmian (magnes 80 px) — to decyzja gracza. Co-op: złoto do wspólnej sakiewki, leci do bliższego.
- **Chmury purchawek (Grzybnia) i popielniczek (Palarnia)** (`biomeConfig`): 0–2 na pokój (było 1–3 i 1–2), promień 14 → 30 px (było 20 → 44; pole −54%), rozrost 0,9 s (było 0,4 s), zapalnik 0,7 / 0,8 s (było 0,5 / 0,6), chmura wisi 3 / 3,5 s (było 4 / 4,5), trucizna 1 co 0,5 s (było 2) i 0,5 s po wyjściu (było 1,5 s). Pole chmur na pokój spada średnio o ok. 75%.
- **Arkusze chmur** `poison-cloud.png` i `smoke-cloud.png` wygenerowane na nowo (`CLOUD_RADII` w `tools/grove_enemies.py` i `tools/smoker_sprites.py`) — rysunek dalej równa się zasięgowi trucizny; pozostałe arkusze tych generatorów bajt w bajt bez zmian.

**Pomiary przed zmianą** (szczegóły w dokumencie-wizji):
- Generator, 60 pięter × piętra 1–7: piętro rośnie z 7 do 13 pokojów i z 558 do 1100 kafli podłogi, a wrogów z 7,5 do 16,2. Pełne przejście to 23 → 52 s samego marszu najkrótszą trasą, ok. 3 s marszu na jednego wroga na każdym piętrze; z boku drogi do areny leży 2–6 pokojów.
- Bot-gracz (Playwright, nieśmiertelny, walczy w każdym pokoju i 45 s z bossem; obrażenia przypisane po stosie wywołań): 3 bohaterów, 31 przejść pięter 1–7, 61 min walki. W pokojach 3,5 HP/s, w arenie 6,4 HP/s (Grzybnia 7,9, Cmentarzysko 10,1). W pokojach 91% obrażeń to wrogowie, chmury 2% ogółem, ale 11% w Grzybni; paleniska 3%. Bot wygrał 13 z 31 walk z bossem w 45 s. Bot nie unika telegrafów — liczby to kierunek. Skrypt nie trafił do repozytorium (jednorazowy pomiar).

**Testy:** `tests/systems/loot.test.ts` (przyspieszenie i sufit, moneta z 800 px w < 1,5 s, brak przelotu przy 30 FPS), `tests/systems/puffballs.test.ts` (0–2 na pokój: 50–80% pokojów ma purchawkę; telegraf, dash i strzał dalej wystarczają), `tests/dungeon/WallDogPlanner.test.ts` (chmura popielniczki = chmura purchawki), test zgodności arkusza z promieniem chmury. `npm run build` zielony.

**Weryfikacja:** Playwright (Chromium, dev, `?hero=archer&seed=3&floor=2`): 9 złota wyrzucone 340 px od bohatera, za ścianą — po ok. 1 s w sakiewce, mikstura została na ziemi; bez błędów w konsoli. `npm run smoke -- --floors 7 --seeds 1` (3 bohaterów) bez błędów.

**Czeka na ocenę właściciela:** tempo lotu złota (czy nie za szybkie — da się zwolnić w `goldHoming`), wielkość i siła chmur, czy „plamy z kokonów” to na pewno chmury purchawek i popielniczek. **Następnie:** etap 1 planu — fale słabszych mobów zamiast „1–2 wrogów na pokój” (po decyzji właściciela).

## Krok 144 — Niszczący ogień: bociany zrzucają żar, wspólny system ognia `#ocena` `#ogien` `#brudna-wiedzma`

**Skąd:** pytanie właściciela (30.10.2026) przy zrzucie ataku „Lećcie, ptaszki!”: czy ogranicza nas Phaser, czy własne startowe założenia — i prośba o „zajebiście dobry efekt palenia”, „niech zapłonie cała mapa”, „niech płomień będzie niszczący”. Odpowiedź: to nie silnik, tylko nasze placeholdery z początku projektu (półprzezroczyste koła z `Graphics`, 0,24 s, pod warstwą mroku — diagnoza z kroków 110 i 138).

**Co powstało:**
- **Generator ognia** `tools/fire_sprites.py` → `fire-burst-32.png`, `fire-burst-64.png` (kula ognia w 8 klatkach: błysk, kula z językami, kłęby, dym z żarem) i `fire-flame.png` (płomień na podłodze: zapłon, płonięcie w pętli, gaśnięcie). Ogień bez ciemnego obrysu (świeci), dym z ciemnym brzegiem; pełne piksele, rampy OKLCH.
- **`effects/FireEffects.ts`** (obiekt `effects.fire`): kula ognia (arkusz i całkowita skala po promieniu strefy), płomienie zostające na podłodze 0,9–1,7 s, iskry (ADD) i dym (cząsteczki Phasera), poświata ADD nad mrokiem, **światło ognia wycierające mrok** (`LightingOverlay.render(…, flares)` — działa też przy „Mroku”, bo trwa chwilę), wstrząs kamery rosnący z promieniem. Pula obiektów i limity w `config/fireConfig.ts`: PC 140 płomieni / 320 cząsteczek, telefon 48 / 120 i połowa iskier. Huk najwyżej co 110 ms, płomienie tylko na podłodze (nie na murach).
- **Czysta część** `systems/FireBurst.ts`: dobór arkusza, liczba i miejsca płomieni, światło, wstrząs, budżet puli, bramka huku, promień zaciskającego się pierścienia.
- **Atak bocianów Brudnej Wiedźmy:** bociany zrzucają żar — pas wybucha ogniem pod przelatującym ptakiem, zostają płomienie i wypalone ślady (`look: 'embers'` zamiast `'feathers'`). Obrażenia, zasięgi i czasy bez zmian.
- **Telegraf stref (wszystkie poza dymem Barona):** jasny pierścień zaciska się z 1,6× promienia do brzegu strefy i dotyka go dokładnie w chwili uderzenia.
- **Wspólne wybuchy:** domyślny ognisty wybuch (`CombatEffects.blast` z `BLAST_VISUAL` — uderzenia bossów, m.in. Kata Otchłani, bomby kultystów, Wybuchowa elita, wybuchy pajączków) dostaje kulę ognia, płomienie, iskry i światło nad dotychczasowym pierścieniem zasięgu. Wybuchy w innych barwach (zarodniki, pióra pikowania, wir liści) bez zmian.
- **Płonące plamy (krok 114):** płomienie z generatora stoją w plamie, migocząca poświata i światło nad mrokiem.
- Warstwy: `fireGround` (płomienie, pod postaciami), `fireBurst` (kula i dym, nad wrogami, **pod bohaterem** — bohater zawsze widoczny), `fireGlow` i `fireEmbers` nad mrokiem.

**Decyzje:** płomienie po wybuchu są **tylko wyglądem** — nie parzą, więc trudność walki się nie zmienia (`#decyzja` właściciela 31.10.2026: na razie nie parzą). Zamiast postFX (bloom/glow) poświata ADD ze stempla światła — tańsza na telefonie i działa też bez WebGL; postFX z przełącznikiem jakości zostaje na fazę „Akt I — oprawa”. Kokony leża zostają bez ognia (pękają jedwabiem, to nie wybuch).

**Testy i weryfikacja:** `tests/systems/fireBurst.test.ts`, `tests/assets/fire.test.ts` (wymiary, pełne piksele, bez barw zarezerwowanych), kolejność warstw w `tests/config/renderLayers.test.ts`; `npm run build` (typy, 2289 testów, build). W Chromium (`?floor=8&boss=1&hero=archer&seed=7`, kroki `game.step()`): cały atak bocianów — 51 wybuchów, do 102 płomieni naraz na PC, 48 na `mobile.html`, pula wraca do zera, bez błędów w konsoli; Kat Otchłani (`?floor=4&boss=1`) i plamy ognia w Piekle. Koszt klatki w czasie ataku ok. +12% względem `main` (renderowanie programowe w kontenerze). `npm run smoke` nie przeszedł w kontenerze w 10 min (programowy WebGL) — **uruchomić przed wdrożeniem**. Zrzuty i GIF: `screens/krok144-ogien/`.

**Do oceny:** siła poświaty i wstrząsu, czy pierścień telegrafu nie robi bałaganu w pasach bocianów, płynność na telefonie.

## Krok 145 — Przeliczenie balansu: mocniejsze ciosy bohaterów, wolniej rosnące HP bossów `#ocena` `#decyzja` `#balans` `#brudna-wiedzma`

**Skąd:** `#ocena` Wicio po nagraniach walki z Brudną Wiedźmą (30.10.2026): „za mały damage, przeskaluj HP… wiem, że duża zmiana”. Rachunek: HP bossa rosło o 15% na piętro, obrażenia bohatera tylko z przedmiotami — wiedźma na piętrze 8 miała ok. 1560 HP (2× bazowe), samo bicie barbarzyńcą bez przedmiotów ok. 42 s, z unikami ok. 2 min; w drugim kręgu 2470 HP. `#decyzja` Na karcie wybrał „Cała gra: bossowie i bohaterowie”.

**Co się zmieniło (tylko `src/config/`):**
- Obrażenia bohaterów ×1,25: cios barbarzyńcy 12 → 15, jego strzał 7 → 9; kula Czarodziejki 14 → 18, fala 16 → 20, promień 8 → 10 na tik, Supernowa 70 → 88; strzała łucznika 8 → 10, mocna 14 → 18, salwa 7 → 9, totem 10 → 12. Szał bez zmian (mnożnik).
- Nowe `BOSS_SCALING` (`combatConfig.ts`): HP bossów +6% na piętro zamiast +15%, obrażenia jak u wrogów (+10%). Używa go `BossFight`; czarny dog Barona też.
- Bazowe HP bossów w górę, żeby pierwsze piętra zostały równie trudne: Strażnik Piętra 300 → 380, Król 420 → 465, Matka 300 → 335, Pożeracz 460 → 670, Kat 430 → 640, Strażnik Bram 340 → 500, Baron 640 → 760, blondynka 600 → 720, czarnowłosa 700 → 660, wiedźma 760 → 860.
- Zwykli wrogowie: `ENEMY_SCALING` bez zmian; Rusher 30 → 33 HP, by dalej padał od 3 ciosów na piętrze 1. Reszta mobów ginie szybciej — ich liczbę i fale stroi wątek „Przebudować feel i trudność gry” (uzgodnione).
- Siła ataków bossów bez zmian (nie łagodzimy).

**Samo bicie barbarzyńcą bez przedmiotów (przed → po):** piętro 1: 8 → 8 s; 2–4: 16–22 → 15–18 s; Baron, blondynka: 28 → 20 s; piętro 7 i wiedźma: 42–46 → 26 s; wiedźma w drugim kręgu: 67 → 35 s.

**Testy:** `tests/balance/balance.test.ts` — boss rośnie wolniej niż wrogowie, samo bicie bossa 5–35 s w pierwszym kręgu i ≤ 45 s w drugim; `npm run build`.

## Krok 146 — Naprowadzany strzał barbarzyńcy `#decyzja` `#balans`

**Skąd:** decyzja właściciela (30.10.2026): „Strzały Barby powinny być auto naprowadzane, jako że ataki dystansowe są moim zdaniem najbardziej broken” — barbarzyńca jako jedyny walczy wręcz, więc jego strzał ma nadrabiać celnością.

**Co powstało:**
- **Czyste naprowadzanie** `systems/Homing.ts`: `pickHomingTarget` wybiera cel w stożku przed pociskiem (do którego trzeba skręcić najmniej; duży boss łapie się z szerszego kąta dzięki promieniowi), `steerVelocity` obraca prędkość o najwyżej `skręt × dt`, bez zmiany szybkości.
- **Liczby** w `BARBARIAN_SHOT_HOMING` (`config/combatConfig.ts`): zasięg wypatrywania 200 px, stożek ±70°, skręt 480°/s (łuk o promieniu ok. 55 px przy 460 px/s). Strzał nie zawraca do wrogów za plecami.
- **Phaser:** `PlayerShotManager.fire` przyjmuje opcjonalny `ShotFlight` (`homing`), `update` skręca naprowadzane pociski co klatkę; cele to te same, co przy celowaniu na dotyku (`aimTargets`: żywi, widoczni w świetle wrogowie bez czyhacza w kryjówce oraz boss z pomocnikami). Naprowadzany jest tylko strzał barbarzyńcy (PPM) — kule Czarodziejki i strzały łucznika lecą prosto. Działa solo, w co-opie i na telefonie.
- Karta wyboru bohatera: „PPM — strzał naprowadzany (3 ładunki)”.

**Decyzje:** obrażenia, ładunki i zasięg strzału bez zmian — zmienia się tylko celność. Nie dotykałem łucznika i Czarodziejki; jeśli dalej są za mocni, osobny krok.

**Testy i weryfikacja:** `tests/systems/homing.test.ts` (wybór celu, cele za plecami i poza zasięgiem, duży cel na brzegu stożka, limit skrętu, symulacja trafienia celu 40 px obok osi); `npm run build` (typy, testy, build). W przeglądarce (`?hero=barbarian&seed=1&floor=1`): strzał wystrzelony prosto 35 px nad wrogiem skręca (prędkość z 460/0 do 371/272) i trafia za 7 obrażeń; strzał bez naprowadzania z tego samego miejsca przelatuje obok.

**Do oceny:** siła skrętu (480°/s) i stożek (±70°) — czy strzał nie jest teraz za „magiczny”.

## Krok 138 — Piętro 5: zagracone mieszkanie nałogowego gracza `#ocena` `#zadymiona-palarnia` `#mieszkanie-gracza`

**Ocena właściciela (30.10.2026, zrzut piętra 5):** „Musimy zmienić ten biom. Jest totalnie basicowy i bez klimatu. Zrób dużo sprite'ów, wzorując się na zagraconym, zaśmieconym mieszkaniu bezrobotnego nałogowego gracza, ale niech to się zlewa. Jakbyśmy chodzili po śmieciach.”

**Co powstało (bez zmian w zasadach gry — tylko arkusz kafli i dekorowanie):**
- **Generator** `tools/gamer_den_tiles.py` (dodatek `gamer` biomu `smoke_den` w `tools/tower_ruins_tiles.py`, paleta `mieszkanie_gracza` z nową rampą `junk`). Podmienia rysowanie kafli wspólnych i dopisuje nowe; `python tools/tower_ruins_tiles.py --biome smoke_den`.
- **Podłoga:** w pokojach stara wykładzina (szum pętelek bez fug, zbite placki, przetarcia, łączenia pasów) zasłana spłaszczonymi strzępami w tonach wykładziny; w korytarzach panele; rzadko dywan „PRL” 2×2 (romby z medalionem albo pasy, frędzle, plamy, przypalenie).
- **Mury:** tynk „wielkiej płyty” na wierzchu, na licu wyblakła tapeta w pasy z drewnianą listwą i zaciekami nikotyny; nadproże to drewniana futryna; pochodnie to kinkiety z brudnym abażurem, żarówka mruga (co 4. klatka przygasa), światło ciepłe, brudnożółte.
- **Lica (`wallFace.gamer`, 30% prostych odcinków):** plakat gry (miecz i czerwony księżyc), plakat z potworem, gniazdko z wtyczkami, półka z pudełkami gier i figurką, dziura po pięści, okno z żaluzją, kalendarz ze skreślonymi dniami.
- **Śmieci (połowa kafli podłogi):** pudełka po pizzy (zamknięte i otwarte ze skórkami), kawałek pizzy, chipsy z okruchami, przewrócona zupka chińska, skarpety, koszulki, pad (cały i rozbity), słuchawki, papiery i paragony, butelki (plastik, szkło), puszki energetyków i kubełki z kurczaka z kroku 84, pety. Grupy ruin narysowane po nowemu: okruchy i włosy, kapsle i sreberka, plamy coli i ślady kubka, przypalenia od petów, dziura w wykładzinie, popcorn, kłęby kurzu pod ścianami; **długie pęknięcia to kable z wtyczką**.
- **Duże nakładki:** sterty śmieci 2×2 (dwie), pranie 2×2, splątane kable z listwą 2×2, stos pudełek po pizzy 2×1, klawiatura z wybitymi klawiszami 2×1.
- **„Ma się zlewać”:** śmieci mają przygaszone barwy, obrys w najciemniejszym tonie wykładziny i cień w tonie fugi (nie czarny obrys postaci) — postacie z ciemnym obrysem nadal odcinają się od tła. Jasność podłogi jak w palarni.
- **Dekorowanie** (`SMOKE_DEN_DRESSING`): nakładka na 50% kafli, kable 3%, sterty i stosy 0,6–2%, dywan 3% bloków 2×2, kurz pod ścianami 55–70%, pajęczyny 45%; ku arenie Barona gęstnieją pety. Moje liczby, do oceny.
- Wrogowie, Baron, popielniczki, psy w ścianach, dym i mgła bez zmian. Nazwa biomu w grze bez zmian („Zadymiona palarnia”) — do decyzji właściciela.

**Weryfikacja:** `npm run build` zielony. Przeglądarka (Playwright, `?seed=7|12&floor=5`, Czarodziejka i barbarzyńca): pokoje, korytarze, lica i lampy z nowego arkusza, czarny dog i kultysta czytelni na zaśmieconej podłodze, bez błędów w konsoli. Zrzuty: `screens/krok138-mieszkanie-gracza.png` w plikach projektu.

**Czeka na ocenę właściciela:** gęstość śmieci (czy nie za dużo dla czytelności walki), wygląd sterty i dywanów, nazwa biomu, czy wymienić też wrogów (dog, kultysta) i kryjówkę czyhacza (beczka) na coś „mieszkaniowego”.

### Krok 138a — Brud w każdym calu `#ocena` `#mieszkanie-gracza`

**Uwaga właściciela (30.10.2026):** „Dodać zagęszczenia, żeby podłoga wyglądała na brudną — skarpetki, tłuszcz, śluz, grzyb. Ściany też muszą być brudne w każdym calu; z każdej cegły ma się lać tłuszcz jak z okapu nad kuchenką gazową.”

- **Podłoga:** każdy kafel bazowy (wykładzina, panele, dywan) dostaje warstwę brudu (`grime`): zbite ciemne skupiska, tłuste plamki z połyskiem, kropki grzyba, lepkie smugi. Nowe nakładki: kałuże tłuszczu (2), śluz, grzyb (2); nakładka na 60% kafli (było 50%).
- **Mury:** wierzch zakopcony (plamy sadzy i tłuszczu, smugi ściekające ku licu); krawędź muru to tłusty, błyszczący nawis, a z niego na tapetę cieknie tłuszcz — zacieki różnej długości z kroplą i połyskiem, przesiąknięty pas pod krawędzią, brud na listwie. Dalsza masa muru zakopcona. Pod licem (90% kafli przy murze) tłuszcz kapie na podłogę i zbiera się w kałużki. Futryny też zatłuszczone.
- Paleta `mieszkanie_gracza`: rampy tłuszczu, śluzu i grzybu w `junk`.
- Skarpety zostały nakładką — wbudowane w kafel bazowy powtarzały się jak wzór.

**Weryfikacja:** `npm run build` zielony; Playwright `?seed=7|12&floor=5` — postacie dalej czytelne. Zrzuty `screens/krok138a-*.png`.

### Krok 138b — Atmosfera zamiast detali `#ocena` `#decyzja` `#mieszkanie-gracza`

**Uwaga właściciela (30.10.2026):** „Nie podobają mi się czerwone akcenty — sugerują, że coś tu się dzieje. Kawałek pizzy, rozdarta koszulka — nie. Zróbmy ogólny śmietnik. W tej rozdzielczości i tak nie zrobimy detali. Atmosfera, nie detale.”

- **Bez czerwieni i jaskrawych barw:** w palecie `mieszkanie_gracza` przygaszone sos, przyciski, puszki (granat i czerwona kreska), chipsy, szkło, plakaty, dywany (bordo → brudny brąz). Tłuszcz ciemniejszy i mniej żółty (wcześniej kałużki przypominały monety). Biel papierów i petów przyciemniona.
- **Bezkształtna maź zamiast przedmiotów:** nowe kupki śmieci `decal.mush` (3) i hałdy 2×2 `decal.mound` (3) z grudek przygaszonych barw, oświetlone od północy, ciemne przy ziemi. Dekorowanie: maź, tłuszcz, grzyb i śluz przeważają; bez kawałków pizzy, koszulek, padów, zupek, chipsów i kubełków KFC; z dużych nakładek tylko hałdy (3,5%) i rzadki stos pudełek. Kafle detali zostają w arkuszu (nieużywane).
- Test `tests/assets/smoker.test.ts` dostosowany do decyzji: zamiast KFC sprawdza maź, tłuszcz i hałdy, osobny test pilnuje braku kubełków KFC.

**Weryfikacja:** `npm run build` zielony (2212 testów); Playwright `?seed=7|12&floor=5`. Zrzuty `screens/krok138b-*.png`.

## Krok 147 — Półprzezroczysta minimapa z podpowiedzią drogi `#ocena` `#minimapa`

**Skąd:** `#ocena` właściciela (30.10.2026): minimapa to „jedna z największych bolączek” — we wspinaczce i pozostałych trybach (na arenach bossów zostaje schowana, krok 97a) ma być przezroczysta i delikatnie sugerować, w którą stronę iść.

**Co powstało:**
- `systems/MinimapRoute.ts` (czysty TS): pole odległości od celu (BFS po podłodze, 4 kierunki, liczone raz na cel) i trasa gracza po malejącej odległości, z pamięcią podręczną na kafel gracza; `visibleRoute` przycina trasę — przez odkryte kafle cała, we mgle tylko 5 pierwszych, wygasających kafli (kierunek, nie plan piętra).
- Cel: środek areny bossa, a po jego pokonaniu — schody. `#decyzja` właściciela: na arenie mapa chowa się **zawsze** — także we wspinaczce, przed i po bossie (wcześniej znikała tylko w trybie aren). Trasa liczona po piętrze w przebraniu — nie zdradza ukrytej komnaty. Kraty i zamknięte schody nie blokują trasy.
- HUD (`scenes/HudScene.ts`): blada smużka po kaflach trasy i jaśniejsze „iskry” co 4. kafel płynące od gracza w stronę celu (110 ms na kafel).
- Półprzezroczystość: tło 0,55 → 0,18, podłoga 0,42, ściany 0,55 (było 1) — gra prześwituje spod mapy. Znaczniki gracza, schodów i bossa zostają pełne.
- Liczby w `MINIMAP_CONFIG` (`floorAlpha`, `wallAlpha`, `route`). Wersja mobilna korzysta z tej samej sceny HUD.

**Decyzje:** podpowiedź tylko na minimapie (bez strzałek w świecie gry) — „delikatnie”; błąkanie po piętrach jako rozgrywka to osobny wątek. Na arenie mapa chowa się zawsze (właściciel: „Na arenie mapa się chowa zawsze”).

**Testy i weryfikacja:** `tests/systems/minimapRoute.test.ts` (6 testów: trasa krok po kroku do schodów, omijanie ścian i najkrótsza droga, limit, cel nieosiągalny, determinizm, wygasanie we mgle). `npm run build` (typy, 2272 testy, build). Chromium: PC 960×540 (piętro 3) i `mobile.html` 844×390 (piętro 2) — mapa prześwituje, smużka prowadzi do areny.

**Do oceny:** przezroczystość (czy mapa jest jeszcze czytelna w jasnych biomach), jasność smużki i liczba kafli we mgle (5).

## Krok 148 — Szybki start testowy na arenę bossa z typowym zestawem przedmiotów `#decyzja` `#narzedzia` `#areny-bossow`

**Skąd:** Wicio (31.10.2026): „łatwo wskakiwać do wersji testowej… zrespić się na arenie Wiedźmy z taką ilością przedmiotów, jaką bym zdobył plus minus w trakcie normalnej rozgrywki”. Dotąd `?floor=8&boss=1` stawiało bohatera przy arenie z pustymi rękami.

**Co powstało:**
- `systems/PracticeLoadout.ts` (czysty TS): `simulatePracticeLoadout` symuluje przejście pięter 1…N−1 na prawdziwych tabelach i funkcjach gry — wrogowie z `ENEMY_LOOT` przez `rollLoot` (pokoje i wrogowie na pokój z configu piętra, Kiter/Rusher wg `kiterChance`), zasadzki z harmonogramu seeda runu (`hasAmbush`), kapliczka (`makeOffering`, pula przydatnych przedmiotów), złoto bossa i 1 z 3 kart za bossa (`rollItemChoices`, wybór losowy), ukryta komnata w Grzybni. Ten sam seed = ten sam zestaw. `applyPracticeLoadout` dokłada zestaw do danych startu tylko w runie testowym wspinaczki od piętra > 1; w co-opie partner dostaje własny zestaw.
- `config/practiceLoadoutConfig.ts`: założenia o „przeciętnym” graczu — zabija 85% wrogów, w kapliczce składa ofiarę w 60% przypadków (gdy ma złoto), parametr `?items=0` wyłącza zestaw.
- `scenes/practiceStart.ts`: wspólne dla startu z adresu (`BootScene`) i ekranu wyboru bohatera. `?boss=1` przechodzi teraz też przez menu i wybór bohatera (`HeroSelectData.atBoss`).
- **R po śmierci w runie testowym z `?floor=`** wraca na to samo piętro (i arenę) z nowym seedem i nowym zestawem — szybkie powtórki walki. Dotąd R zaczynało od piętra 1.
- `public/testy.html` (na Pages: `/topdown/testy.html`): lista linków do aren 8 bossów, wybór bohatera, kręgu wieży i „bez przedmiotów”.

**Ile wychodzi (średnio z 300 seedów, barbarzyńca):** piętro 3 — 5,6 przedmiotu i ok. 60 złota, piętro 5 — 11 i 140, piętro 8 (Wiedźma) — 19,5 i 340, piętro 16 (Wiedźma w II kręgu) — 43 i 1190. Przykład łucznika na Wiedźmie: 19 przedmiotów, 145 HP, 308 złota.

**Decyzje (do oceny Wicia):** wybór karty za bossa losowy (prawdziwy gracz wybiera lepiej); HP pełne; modyfikatory pięter pominięte; zestaw domyślnie przy każdym `?floor=N` w runie testowym (stary start — `&items=0`).

**Testy:** `tests/systems/PracticeLoadout.test.ts` — piętro 1 bez przedmiotów, determinizm, 1 karta na bossa i komnata tylko w Grzybni, średnio 14–24 przedmiotów na Wiedźmie, kapliczka, `applyPracticeLoadout` (run na tablicę, piętro 1 i areny bez zmian; partner w co-opie). `npm run build` (2280+ testów). Przeglądarka: `?hero=archer&floor=8&boss=1&seed=11` — 19 przedmiotów w HUD przy Wiedźmie; `&items=0` — pusto; śmierć i R — piętro 6 przy arenie, nowy seed i zestaw; `testy.html` buduje poprawne linki.

## Krok 149 — Ukryty bot-partner: drugi bohater sterowany przez AI `#decyzja` `#coop` `#bot-partner`

**Skąd:** `#decyzja` Wicio (31.10.2026) zapytał, czy Claude zagra z nim. Na żywo się nie da, więc propozycja: drugi gracz sterowany przez bota, który idzie za graczem, bije moby i wskrzesza. Wicio: „zajebisty pomysł”, ale **na razie jako ukryty tryb**.

**Jak włączyć:** `?bot=1` w adresie (np. `https://wvytz.github.io/topdown/?bot=1` albo `?hero=archer&bot=1&floor=4&boss=1`). Bot dostaje następnego bohatera po bohaterze gracza; `?bot=sorceress` (barbarian, archer) wybiera mu bohatera, a gdy to ten sam co gracza — następnego (bohaterowie muszą być różni). Działa po menu i ekranie wyboru, z `?hero=` od razu, łączy się z `?floor=N&boss=1`. W menu go nie ma.

**Co powstało:**
- `ai/PartnerBotBrain.ts` (czysty): co klatkę obraz świata → te same akcje co z pada (`PlayerActions`), więc bohater bota gra według tych samych zasad co człowiek. Priorytety: 1) powalony gracz — idź i stój przy nim (wskrzeszanie z co-opu), bijąc po drodze, co ma w zasięgu; 2) gracz dalej niż 150 px — wracaj (dash doganiania od 190 px); 3) wróg widoczny, do 200 px od bota i 220 px od gracza — walcz; 4) spokój — trzymaj się do 44 px od gracza. Taktyka według broni: barbarzyńca podchodzi i tnie, strzela PPM z dystansu; Czarodziejka trzyma ~105 px, cofa się poniżej 60 px, promienia nie używa; łucznik trzyma ~125 px, salwa z ładunków. Ultimate przy 3+ wrogach w 120 px albo przy bossie w zasięgu.
- `ai/botPath.ts` (czysty): droga po kaflach (BFS w 8 kierunkach bez ścinania rogów) i „naciągnięcie sznurka” z zapasem na szerokość ciała.
- Teleport: bot dalej niż 230 px przez 1,6 s albo utknięty (chce iść, a stoi 2,2 s) staje obok gracza — wtedy smycz nie trzyma gracza w miejscu.
- `systems/PartnerBot.ts` (czysty): `?bot=` → P2 z urządzeniami `BOT_DEVICES`, gracz na wszystkich urządzeniach jak solo. Tylko wspinaczka (jak co-op). Run z botem jest testowy — **nie trafia na żadną tablicę**. Balans co-opu działa (więcej HP wrogów, +1 wróg na pokój).
- `input/BotPartnerInput.ts`: to samo gniazdo sterowania co klawiatura, pad i dotyk; zbiera dane z Phasera i oddaje decyzję mózgu.
- Scena: HUD podpisuje partnera „BOT · …”, bot sam bierze pierwszą kartę za bossa (karty są losowe), „zmień bohatera” po śmierci prowadzi do zwykłego ekranu wyboru, teleport w dzienniku jako `bot-warp`. Liczby w `config/partnerBotConfig.ts`.

**Testy:** `tests/ai/PartnerBotBrain.test.ts` (priorytety, taktyki, ultimate, dash, teleport), `tests/ai/botPath.test.ts`, `tests/systems/PartnerBot.test.ts`; `npm run build`. **Smoke:** nowa flaga `npm run smoke -- --bot` — na każdym piętrze smoke powala P1, a bot musi sam do niego dojść i go podnieść (u mnie 3,2–3,8 s gry na wskrzeszenie trwające 3 s). Ręcznie w przeglądarce: bot każdym bohaterem czyści pokoje przy stojącym graczu.

**Znane ograniczenia (do oceny):** bot nie unika telegrafów i pocisków (pada częściej niż człowiek — wtedy gracz go podnosi), nie korzysta z kapliczki, schodów ani łupów celowo (łupy zbiera, gdy przejdzie obok), nie odpala promienia Czarodziejki. Przy okazji: w `gatherParty` (co-op, kraty) sprawdzenie podłogi traktuje pusty kafel kolizji jako mur, więc partner ląduje dokładnie na graczu zamiast obok (rozsuwa ich kolizja) — drobiazg, nie ruszałem. Napis „BOT · Barbarzyńca” w HUD nachodzi na HP (tak samo jak „P2 · Barbarzyńca”).

## Krok 150 — Przemiany przedmiotów: 3. kopia zmienia mechanikę `#decyzja` `#przemiany`

**Skąd:** `#decyzja` Wicio (31.10.2026): „Elektryczna strzała nie daje nic”; przedmioty mają po 3 zdobyciach zmieniać mechanikę. Po dokumencie z propozycjami („TOP DOWN — rozwój przedmiotów”) wybrał: **trzy kopie to przemiana dla wszystkich przedmiotów**; Elektryczna strzała → Iskrownik („trzecie ramię”), Ostrze → **fala ostrza** (nie krytyk), Buty → lewitacja (**omijamy wszystko, co leży na podłodze, także płyty pułapek; trujące opary w powietrzu dalej ranią**), Serce → **Napompowane serce** (podwójne HP z przemieniającej kopii). Karta rozwoju „ok, ale niejasna” (też uwaga testera) — rozbudowana.

**Pomiar przed zmianą (symulacja szybkiego startu, krok 148, 500 runów, losowe karty):** do piętra 9 konkretny przedmiot z efektem ×3 miało ok. 11% runów (Ostrze 74%, Buty 55%). Po zmianie (karta rozwoju + gracz, który buduje przemianę) przemianę do piętra 9 ma ponad 90% runów (test).

**Zasada (`config/itemEvolutionConfig.ts`, `systems/ItemEvolution.ts`):** kopie 1–2 wzmacniają liczbę jak dotąd, 3. kopia przemienia przedmiot. Przemiany działają same albo na tych samych przyciskach — pad, telefon i co-op bez nowego sterowania (dawne odrzucenie „ewolucji zmieniających sterowanie” nadal obowiązuje). Część przedmiotów ma **limit 3 kopii** — dalsze kopie nic nie dają, więc karty i kapliczka ich nie proponują (mechanizm z kroku 117).

| Przedmiot | Przemiana (3. kopia) | Po przemianie |
| --- | --- | --- |
| Elektryczna strzała | **Iskrownik:** kula nad ramieniem sama razi piorunem najbliższego wroga (160 px) co 0,8 s, 8 obrażeń, łańcuch na 2 kolejnych; bije bossa pełną siłą. Od 1. kopii trafiony strzał przeskakuje piorunem na sąsiada (40% obrażeń, 60 px; 2. kopia — 2 sąsiadów), ogłuszenie zostaje | −0,1 s odstępu za kopię (do 0,5 s) |
| Ostrze | **Fala ostrza:** co 3. atak (cios, kula, strzała z łuku) półksiężyc 75% obrażeń ataku, ok. 135 px, przez wszystkich wrogów | +3 obrażeń, bez limitu |
| Serce | **Napompowane serce:** przemieniająca kopia daje +40 maks. HP zamiast +20 | +20 HP, bez limitu |
| Buty | **Buty lewitacji:** kałuże i płaty bossów (sieci, grzybnia, mokra posadzka, kwiaty), płonące plamy, kolce, pajęczyny i płyty strzałek nie działają; chmury purchawek i popielniczek (opary) — dalej tak. Pod stopami świetlista elipsa | limit 3 (+30% prędkości; było do +60%) |
| Rękawice | **Rozpęd:** ciągły atak co 0,6 s +8% tempa (3 stopnie), przerwa 0,7 s zeruje; razem z Rękawicami do limitu +60% | limit 3 (+36%) |
| Klepsydra | **Pętla czasu:** dash ma 2 ładunki | limit 3 |
| Szuriken | **Rykoszet:** pocisk odbija się od murów 2 razy (+0,25 s lotu za odbicie) | +1 przebicie i +1 odbicie (do 4) |
| Ognista pięść | **Pożoga:** płonący wróg wybucha przy śmierci (32 px, 12 obrażeń, kula ognia z kroku 144) i podpala sąsiadów — łańcuchy w tłumie; tylko wrogowie | +3 obrażeń wybuchu, mocniejsze podpalenie |
| Kołczan | **Kołczan bez dna:** ładunki wracają 2× szybciej; barbarzyńca — strzał PPM podwójny, łucznik — salwa 5 strzał, Czarodziejka — +1 kula ponad limit i szybszy powrót kul | limit 3 |
| Wampirzy kieł | **Krwawa tarcza:** leczenie przy pełnym HP buduje tarczę do 15% bazowego HP (czerwony pierścień), trafienie zbija ją przed zdrowiem | limit 3 |
| Burzowy pęd | **Ślad burzy:** dash zostawia na 1,5 s ślad błyskawic, co 0,25 s 35% obrażeń dasha | +6 obrażeń dasha i śladu |
| Lodowy odłamek | **Zamrożenie:** trafienie już spowolnionego wroga zamraża go na 1 s (odporność jak przy ogłuszeniu, boss 0,4 s); zamrożony pęka przy śmierci i spowalnia sąsiadów | limit 3 |

**Karta nagrody i karta rozwoju (`scenes/RewardScene.ts`, `rollRewardChoices`):** gdy bohater ma przedmiot w trakcie budowy (1–2 kopie), jedna z 3 kart zawsze jest takim przedmiotem (bliższy przemiany — podwójna waga), na losowym miejscu, z zieloną wstążką **KARTA ROZWOJU**. Każda karta pokazuje kropki postępu ●●○, co da ta kopia i „jeszcze N do przemiany: <nazwa>”. Karta 3. kopii jest złota, ze wstążką **PRZEMIANA**, nazwą i opisem nowej mechaniki. Pod kartami zasada wprost: „3 kopie przedmiotu = PRZEMIANA”. HUD: przemieniony przedmiot ma jasnoniebieską ramkę i gwiazdkę; napis po zdobyciu „Buty 2/3”, „PRZEMIANA: Buty lewitacji — …”, błysk i dźwięk.

**Przy okazji (poprawka):** nowy loadout (przedmiot, szał, Rozpęd) już nie zeruje trwającego ciosu ani odnowienia dasha (`AttackCycle.withTiming`, `DashController.reconfigured`) — wcześniej włączenie szału dawało świeży dash.

**Szybki start testowy:** symulacja (krok 148) wybiera karty jak gracz budujący przemianę (karta przemiany zawsze, karta rozwoju w 70%). Nowe `?items=` z listą: np. `?hero=archer&floor=4&boss=1&items=electric-arrow*3,blade*3,boots*3` — dokładnie ten zestaw na arenie bossa (`?items=0` jak dotąd: puste ręce).

**Pliki:** czyste — `config/itemEvolutionConfig.ts`, `systems/ItemEvolution.ts`, `systems/ChainLightning.ts`, `systems/AttackRamp.ts`, `systems/StormTrail.ts`, zmiany w `WeaponEffects`, `PlayerLoadout`, `StatusEffects` (Pożoga, Zamrożenie, `deathEcho`), `DashController` (ładunki), `ChargePool`, `AttackCycle`, `Timer`, `PracticeLoadout`; Phaser — `effects/EvolutionEffects.ts` (pioruny, kula Iskrownika, lewitacja, tarcza, ślad, tekstura półksiężyca — figury geometryczne do czasu arkuszy z generatora), `HeroCombat`, `PlayerShotManager` (rykoszet, fala), `EnemyManager` (wybuchy przy śmierci), `Player` (lewitacja, tarcza, `applyAirborneStatus` dla oparów), `TrapManager`, `RewardScene`, `HudScene`, `GameScene`.

**Testy:** `tests/systems/itemEvolution.test.ts` (20: progi przemian, limity, Napompowane serce, karta i karta rozwoju, `?items=`, symulacja, Zamrożenie i Pożoga w statusach, dash z ładunkami, Rozpęd, łańcuch, ślad); poprawione testy limitów Rękawic, Butów i Kołczana. `npm run build` OK. **Smoke:** solo 3 bohaterami (4 piętra), co-op (3 piętra), bot — OK. W przeglądarce: arena Kata Otchłani z 12 przemianami każdym bohaterem — bez błędów; Iskrownik razi bossa, elipsa lewitacji, gwiazdki w HUD.

**Do oceny właściciela:** liczby (Iskrownik 8 obrażeń/0,8 s, fala 75%, Pożoga 12), wygląd (figury geometryczne — po akceptacji arkusze z generatora), czy limit 3 kopii dla Butów/Rękawic/Klepsydry/Kołczana/Kła/Odłamka nie jest za ciasny, czy karta rozwoju jest teraz jasna.

## Krok 151 — Przegląd buildu: Iskrownik bez strzałów przez ściany, Buty bez lewitacji `#decyzja` `#przemiany`

**Skąd:** Wicio (31.10.2026) poprosił o przegląd konfliktów postaci i mechanik po kroku 150. Przegląd kodu i pomiar botem znalazły m.in.: Iskrownik razi przez ściany, a lewitacja wyłącza mechaniki bossów. `#decyzja` Wicio: „Na pewno popraw punkt pierwszy. Buty lewitacji w takim układzie są po prostu niedopuszczalne… Musimy cofnąć tę zmianę. Musimy wymyślić im coś nowego.”

**Iskrownik i Elektryczna strzała (`systems/ChainLightning.ts`):** piorun nie sprawdzał linii wzroku — w zasięgu 160 px razi wrogów w sąsiednim pokoju i za kratą zasadzki (oni wtedy czekają bez ataków, krok 132), czyli darmowe zabicia. Teraz `sparkLinkRule`: każdy przeskok wymaga linii wzroku, a gdy bohater stoi w pokoju — cel musi być w tym samym pokoju (w korytarzu wystarcza linia wzroku). `chainTargets` dostał predykat `canLink`; ta sama reguła działa dla łańcucha Elektrycznej strzały. `hasLineOfSight` przyjmuje teraz sam kształt planszy (`width`, `height`, `tiles`).

**Buty (cofnięcie lewitacji z kroku 150):** lewitacja wyłączała pułapki ruin i plamy pięciu bossów (sieci Matki, grzybnia Króla, kałuże sprzątaczek, ślad Pożeracza, kwiaty Wiedźmy), a opis „ogień cię nie dotyczy” był nieprawdziwy (pierścień Kata i paleniska parzyły). Usunięte: `isLevitating`, `applyAirborneStatus` (chmury znów przez `applyTerrainStatus`), wyjątki w `TrapManager` i płonących plamach, elipsa pod stopami. Buty działają jak przed krokiem 150: +10% prędkości za kopię do limitu +60%, **bez limitu 3 kopii i bez przemiany**. `ItemEvolutionConfig.items` jest teraz częściowy (`Partial`): przedmiot bez wpisu nie ma przemiany — karta bez kropek z dopiskiem „przemiana w przygotowaniu”, nie jest kartą rozwoju, HUD bez gwiazdki (`hasEvolution`, `isItemEvolved`).

**Testy:** nowe `tests/systems/chainLightning.test.ts` (pokój pod punktem, ściana, przejście i krata, korytarz, łańcuch przez mur); `itemEvolution.test.ts` (Buty bez przemiany: karta, karta rozwoju, statystyki, brak limitu), poprawione `itemUsefulness` i `progression` (Buty znów do 6 kopii). `npm run build` OK.

**Weryfikacja w przeglądarce:** piętro 1, łucznik z `electric-arrow*3`, bohater postawiony 132 px od Rushera, ale za murem: na `main` Iskrownik zabił go w 6 s (33 → 0 HP), po zmianie — 0 obrażeń. W tym samym pokoju Iskrownik dalej bije (83 → 19 HP w 6 s). Smoke solo (3 bohaterów, piętra 1–3) i z botem (piętra 1–3) — OK, bez błędów.

**Pomiar botem (przy przeglądzie):** bot-partner z zestawami na Brudnej Wiedźmie (P1 stoi, wszyscy nieśmiertelni, 150 s). Łucznik i Czarodziejka-bot prawie nie biją latającej Wiedźmy (walczy tylko z wrogami do 220 px od gracza), więc porównanie siły bohaterów botem jest na razie niewiarygodne; sam Iskrownik zbił jej ok. 50% HP.

## Krok 152 — Wrogowie omijają rogi, bohaterowie odbijają się jak bańki żelu `#ocena` `#coop`

**Skąd:** Wicio (31.10.2026): „sprawdź jeszcze, czy moby nie blokują się na narożnikach… i przemyśl przechodzenie przez siebie graczy — lekkie odbicie, jakbyśmy wchodzili w bańkę wody albo żelu”.

**Wrogowie na rogach (diagnoza):** wróg szedł do celu (albo do ostatniego miejsca, gdzie widział bohatera) zawsze po prostej. Linia wzroku liczy się od środka, a ciało ma promień ok. 11 px, więc bokiem zahaczało o róg muru; gdy cel leżał prawie prostopadle za murem, wróg stał. Symulacja na prawdziwych piętrach (ruch po osiach jak w Arcade, 377 pościgów na 3–7 kafli): po prostej utyka 5,6%, z nową drogą 0,8% (pozostałe to cele poza zasięgiem w 4 s).

**Poprawka (`ai/enemyRoute.ts`, czysta):** `EnemyRoute` — gdy prosta dla ciała o promieniu wroga (`clearPath` z `ai/botPath.ts`) jest wolna, wróg idzie prosto jak dotąd; gdy zahacza o mur, idzie do najdalszego widocznego punktu drogi po kaflach (BFS bota-partnera, bez ścinania rogów), przeliczanej najwyżej co 250 ms (`ENEMY_ROUTE` w `combatConfig`). Działa w pościgu, przy podchodzeniu Kitera i przy dojściu pod kratę (krok 132). Bez zmiany zasad: wróg dalej goni tylko do ostatniego miejsca, gdzie widział bohatera, i nie szuka go po całym piętrze. Upiory w fazie przenikania idą prosto.

**Bańki żelu (`systems/HeroBubble.ts`, czysta):** w co-opie (i z botem) bohaterowie nie zderzają się już twardo. Każdy ma bańkę o 2 px większą od ciała; gdy bańki na siebie nachodzą, sprężyna rozpycha ich (9 px/s za każdy px nachodzenia, najwyżej 90 px/s — mniej niż chód każdego bohatera, więc w wąskim korytarzu da się przecisnąć obok partnera, czując opór). Odpychanie dolicza się do chodu w następnej klatce (`Player.setBubblePush`) — nie w dashu, odrzucie ani paraliżu, więc mury dalej trzymają. Nowe zetknięcie puszcza jasne kółko jak na wodzie (`effects/HeroBubbleEffects.ts`) i ciche „plup” (`SoundCue.HeroBubble`, synteza), najwyżej co 450 ms. Liczby w `COOP_CONFIG.bubble`. Gry solo to nie zmienia.

**Testy:** `tests/ai/enemyRoute.test.ts` (wróg utyka po prostej i dochodzi z drogą; prosta wolna — cel bez zmian; prawdziwe piętra: wyjście z pokoju i pościgi), `tests/systems/heroBubble.test.ts` (odpychanie, limit poniżej chodu, „plup” tylko przy nowym zetknięciu). `npm run build` OK.

**Weryfikacja w przeglądarce:** co-op barbarzyńca + łucznik, partner postawiony 6 px od gracza — rozsuwają się w ok. 0,3 s, jedno kółko na wodzie. Smoke co-op, z botem i solo (3 bohaterów, piętra 1–3) — OK, bez błędów; bot wskrzesza jak dotąd (3,3–3,9 s).

## Krok 153 — Król Szlamu: szlam zamiast ognia, kałuże i szlam od ścian `#decyzja` `#krol-szlamu`

**Prośba właściciela (31.10):** „całkowicie przebuduj pierwszego bossa (Sludge Kinga). Nie ma pluć ognistymi czy czerwonymi kręgami, tylko szlamem — ma zaszlamiać”. Z testów właściciela: najlepiej bić go, biegając w kółko. Plamy, flegmy i śluz mają zostawiać ślady, które lekko spowalniają; ściany areny pokrywają się śluzem, wszystko robi się bardziej fioletowe, a arena delikatnie się zwęża — wstęp do zwężającej się areny Kata Otchłani (pierścień ognia). Poziom detalu jak ogień z kroku 144.

**Co się zmieniło (Strażnik Piętra, tytuł „Król Szlamu”):**
- **Wygląd stref:** wszystkie strefy bossa mają `look: 'sludge'` (`BossDefinition.strikeLook`): fioletowy telegraf z liliowym, zaciskającym się pierścieniem zamiast czerwieni, a uderzenie to **rozbryzg szlamu** (arkusz z generatora, krople z grawitacją, mlaśnięcie `SoundCue.SludgeSplat`, słabszy wstrząs) zamiast kuli ognia. Pierścień przed falą kul — liliowy.
- **Flegma (dawny ostrzał):** każda strefa to kluska flegmy lecąca łukiem z paszczy (400 ms), pierwsza tam, dokąd gracz biegnie (`barrage.lead`, 600 ms / do 110 px) — bieg w kółko już nie wystarcza.
- **Kałuże szlamu** (`sludge.puddle`): po rozbryzgu wokół bossa (r 56), skoku (r 44), każdej flegmie (r 30) i każdej kuli z pierścienia, która rozbije się o mur (r 14). Rosną od połowy promienia, leżą 9 s, bąblują, przed zniknięciem zasychają w brąz. Ślad stóp w kałuży: **−20% prędkości** (teren — dash przechodzi). Najwyżej 18 naraz.
- **Szlam od ścian** (`sludge.creep`, `systems/Sludge.ts`): od początku walki szlam pełznie od czterech ścian areny falistym brzegiem (do **48 px = 1,5 kafla** z każdej strony; arena 11–13 kafli traci ok. 3). Postęp — większy z: czas walki (pełny po 100 s) i utracone HP bossa (pełny przy 15% HP); pełznie najwyżej 6 px/s i się nie cofa. W szlamie **−30%** prędkości i napis „Szlam!”. Mury areny pokrywają się zaciekami spływającymi ku podłodze (mur południowy nad postaciami, jak warstwa `overhead`), a cała arena nabiera fioletu (do 20%). Po walce szlam zostaje jako ślad, fiolet schodzi.
- Podpowiedź w HUD: „unikaj stref ataku” zamiast „czerwonych stref” (strefy nie są już tylko czerwone).

**Zasada „rysunek = zasięg”:** próg głębokości liczony raz na piksel (`creepThreshold`) — piksel szlamu jest narysowany dokładnie wtedy, gdy `creepCoverage > 0`, czyli tam, gdzie spowalnia (test). Kałuże nie wychodzą poza promień (walidacja w generatorze), rozbryzg nie wychodzi poza strefę (`splashSpriteFor`).

**Grafika — `tools/sludge_sprites.py` (nowy):** paleta STYLEGUIDE §4.5, cieniowanie pasmowe ze światłem z lewej-góry, fiolet → brąz Bayerem 4×4, połysk pojedynczymi pikselami. `sludge-phlegm.png` (flegma z nitkami śluzu, 4 kl.), `sludge-splash-{32,64,96,112}.png` (rozbryzg 8 kl.: kluska → korona i krople → błona pęka), `sludge-puddle-{14,30,44,56}.png` (11 kl.: rozrost, bąble w pętli, zasychanie), `sludge-bubble.png`. Szlam przy ścianach i na murach rysuje gra na płótnie (`effects/SludgeCreepView.ts`).

**Pliki:** czyste — `systems/Sludge.ts`, `config/sludgeConfig.ts`, `core/bossTypes.ts` (`SludgeDefinition`, `strikeLook`, `barrage.lead`, `thrown.look`), `ai/bossAttacks.ts` (kałuże dokłada `planBossAttack`), `config/bossConfig.ts`; Phaser — `effects/SludgeEffects.ts` (`effects.sludge`), `effects/SludgeCreepView.ts`, `effects/AreaTelegraph.ts`, `combat/BossFight.ts`, `combat/ProjectileManager.ts` (`onLand`).

**Testy:** `tests/systems/sludge.test.ts` (15: flegma i wyprzedzenie, kałuże po atakach, ryk bez kałuży, kałuża łapie ślad stóp, siła spowolnień, arkusze dla promieni, limit, rozbryzg w strefie, wzrost i fala szlamu, rysunek = zasięg, środek areny wolny); `BossBrain.test` — plucie przed flegmą kończy się w chwili rzutu. `npm run build` OK (2454 testy).

**Weryfikacja w przeglądarce:** `?hero=barbarian&floor=1&boss=1&items=0&seed=5` — wszystkie cztery ataki, kałuże, bąble, „Szlam!” przy murze, pełny szlam (podgląd całej areny z ręcznie ustawioną głębokością). Bez błędów w konsoli. Zrzuty: `screens/krok153-krol-szlamu/` w plikach projektu.

**Do oceny właściciela:** siła spowolnień (20% kałuża, 30% szlam przy ścianie), tempo i głębokość zwężania (1,5 kafla, 100 s), ile kałuż (18) i jak długo leżą (9 s), czy fiolet areny nie jest za mocny, czy kule z pierścienia mają zostawiać kałuże przy murach.

## Krok 154 — Sprzątaczki na jednym piętrze, krąg ma 7 pięter `#decyzja` `#balans` `#sprzataczki` `#lustrzana-komnata`

**Skąd:** przegląd balansu z 31.10 (raport „TOP DOWN — stan projektu i balans”, Claude Docs). Piętro 6 (sama blondynka) wyszło najwyraźniejszym dołkiem trudności: blondynka uciekała przy 1/3 HP, więc trzeba było zbić tylko ok. 624 HP (Baron Dymu piętro niżej — ok. 940), a pokoje Lustrzanej komnaty mają moby z ruin bez zagrożeń biomu, zaraz po najcięższej Palarni. Do tego biom powtarzał się na dwóch piętrach. Właściciel wybrał na karcie: „Tak, jedno piętro”, potem „wdrażać”.

**Co się zmieniło:**
- **Krąg wieży: 7 pięter** (`TOWER_CONFIG.floorsPerLoop`): 1 Ruiny, 2 Grzybnia, 3 Cmentarzysko, 4 Piekło, 5 Palarnia, **6 Lustrzana komnata**, **7 Bociani Ogród**. Od piętra 8 kolejny krąg. To ten sam ruch co pająki (krok 127) i Piekło (krok 134).
- **Jedna walka w trzech fazach** (`BOSS_DUETS` z nowym polem `opener`, `systems/BossDuet.ts`, `combat/BossEncounter.ts`): walkę zaczyna sama blondynka (ze świtą); przy **2/3 HP** ucieka windą („Sprzątaj sobie sam!”). Z tej samej windy wychodzi brunetka z pełnym HP („Teraz ja posprzątam!”, plansza z imieniem), a w połowie jej HP blondynka wraca z 1/3 HP („Znowu ty?!”) — jak dawniej na piętrze 7. Nagroda i kraty dopiero po obu.
- Próg ucieczki **2/3 zamiast 1/3**: przy 1/3 trzy fazy dałyby ok. 1800 HP na piętrze 6 wobec ok. 1170 Wiedźmy na 7. Teraz ok. 312 + 858 + 312 ≈ 1480 (test pilnuje, by nie przekroczyć 4/3 Wiedźmy). Wiedźma na piętrze 7 ma o 6% HP mniej niż na 8 (skalowanie z piętrem).
- Trzy walki dzielą **jedną windę** (`BossFightDeps.sharedElevator`) — jeden sprite drzwi zamiast trzech nałożonych. Pasek HP: blondynka, potem brunetka, potem dwa paski duetu. Arena między ucieczką blondynki a wyjściem brunetki liczy się jako walka (zapis zablokowany, kraty w dół).
- `testy.html`: jedna pozycja „Sprzątaczki”, przykład `floor=7` = Wiedźma. Areny bossów mają 7 aren w kręgu.

**Uwaga:** zapisy i „wybór piętra” pamiętają numer piętra — stary punkt kontrolny z piętra 7 lub 8 otworzy teraz Wiedźmę albo piętro 1 drugiego kręgu.

**Testy:** `bossDuetArrival.test` (blondynka otwiera i ucieka przy 2/3, brunetka wchodzi z pełnym HP po odjeździe, blondynka bez własnego piętra, trzy fazy ≤ 4/3 Wiedźmy), poprawione `bossDuet`, `DirtyWitch`, `Cleaners`, `biomes` pod krąg 7 pięter. `npm run build` OK (2476 testów).

**Weryfikacja w przeglądarce:** `?hero=archer&floor=6&boss=1&seed=3&items=0` — blondynka 936 HP, po zbiciu do 2/3 ucieka, brunetka wychodzi z windy (858 HP, plansza „Twarda Miotła”), w połowie jej HP wraca blondynka z 312 HP, po obu walka wygrana. Bez błędów w konsoli. Smoke wszystkimi bohaterami.

**Do oceny właściciela:** długość całej walki (trzy fazy), czy blondynka ma uciekać przy 2/3, czy pasek duetu ma liczyć powracającą blondynkę od 1/3, a nie od pełnego HP.

## Krok 155 — Ruiny po apokalipsie: śmieci i zniszczenie na piętrze 1 `#decyzja` `#ruiny` `#lore`

**Skąd:** prośba właściciela (31.10): „Dodaj większego zaśmiecenia, zniszczenia pierwszego poziomu… jesteśmy w apokaliptycznym świecie, a ta wieża to ostatnie miejsce, gdzie utrzymała się jakakolwiek cywilizacja”. Doprecyzowanie lore `#decyzja`: **zaczynamy w zniszczonej cywilizacji, a im wyżej, tym więcej jej resztek** — piętro 1 jest najbardziej zrujnowane.

**Co powstało:**
- **Generator** `tools/ruins_wreck_tiles.py` — dodatek `wreck` biomu `tower_ruins` (jak `gamer` w mieszkaniu gracza) i rampa `Palette.wreck` w palecie piaskowca: rdza, ciepła sadza, stare drewno, wyblakła tkanina, szkło, papier. Bez fioletu (szlam Króla Szlamu) i zieleni (magia).
  - Nakładki 1×1: pręty zbrojeniowe i śruby, pogięta blacha z nitami, zerwany łańcuch, wypalone plamy ze zwęgloną deską, rozbite szkło, łachman, porzucony but z bandażem, wygasłe ognisko uciekinierów, ulotki, kości poległych, okruchy tynku i rdzy.
  - Duże nakładki: zawalony strop 2×2, zwęglona belka 2×1, szczątki uciekiniera pod łachmanem z nożem 2×1, pęknięta rura z rdzawą kałużą 2×1.
  - Lica murów (`wallFace.wreck`): odsłonięte zbrojenie, sadza aż na wierzch muru, wyłom zabity deskami, kreski odliczania dni ze strzałką w górę, rdzewiejąca rura z zaciekiem. Pęknięte i wyszczerbione mury ruin losują się 3× częściej.
  - Rzeczy mają obrys najciemniejszym tonem posadzki (nie czarnym obrysem postaci) i cień w tonie fugi — leżą w warstwie podłogi, postacie dalej się odcinają.
- **Rozkład** `RUINS_DRESSING` (`config/dressingConfig.ts`), tylko dla ruin: nakładka na 50% kafli (było 10%), duże nakładki, więcej kurzu pod ścianami, detal lica na 30% muru. `FLOOR_DRESSING` zostaje bez zmian jako baza innych biomów. Wyłomy i gruz z kroku 19b zostają rzadkie — przy większej wadze wyglądały jak ciemne, włochate kule.

**Decyzje:** wszystko to nakładki warstw kafli (tilemapa) — bez kolizji, bez zmiany linii wzroku Kiterów i bez kosztu wydajności (te same warstwy, ten sam rysunek). Sadza celowo płaska i ciepła: pierwsza wersja z postrzępionym brzegiem wyglądała jak pająk. Pierwsza blacha była zbyt podobna do glinianej urny — przygaszona i mniejsza.

**Testy:** istniejące testy arkuszy (`assets/biomes`, `assets/tileset`: kompletność grup, kolory, czytelność postaci na podłodze) obejmują nowe grupy przez `RUINS_DRESSING`. `npm run build` OK (2520 testów).

**Weryfikacja w przeglądarce:** `?seed=1&floor=1`, `?seed=4&floor=1`, `?seed=7&floor=1` — porównanie przed/po (zrzuty w `/mnt/project-files/screens/krok155-ruiny/`), bez błędów w konsoli.

**Do oceny właściciela:** `#ruiny` `#ocena` gęstość śmieci (50% kafli), czy kości i szczątki nie mylą się z łupami, czy zniszczenie ma rosnąć jeszcze bardziej. Następnie: malejące zniszczenie na kolejnych piętrach zgodnie z lore (piętra 2–7 mają własne motywy — do omówienia).

## Krok 156 — Żywe otoczenie Grzybni i Cmentarzyska `#zywe-otoczenie` `#grzybnia` `#cmentarzysko`

**Prośba właściciela (31.10):** „dodajmy sobie lepsze animacje też do drugiego biomu i do trzeciego biomu”, z pytaniem, czy trzymać się stałych warunków, czy dodać „interaktywne, bardziej zmienne warunki”. Lore (decyzja właściciela): na dole zniszczona cywilizacja, wyżej coraz więcej jej resztek — piętra 2–3 mniej zrujnowane niż piętro 1. Poziom detalu jak ogień (krok 144) i szlam (krok 153). Areny sprzątaczek i Wiedźmy robi osobny wątek.

**Co powstało — rekwizyty bez kolizji, które żyją i reagują na bohatera:**
- **Grzybnia (piętro 2):**
  - **Świecące kępy grzybów** (2–4 na pokój, pod murami, nie w przejściach): puls światła wędruje po kapeluszach i biegnie żyłkami grzybni po posadzce. Bohater wchodzi w promień 22 px → grzyby kulą się w pąki, sypią świecącymi zarodnikami („pff”, `SoundCue.SporePuff`) i przygasają; czekają, aż bohater odejdzie, potem po 2,4 s budzą się schodkami.
  - **Stara latarnia zarośnięta grzybem** (co trzeci pokój): pęknięta szybka, grzyb wylewa się na posadzkę — resztka cywilizacji. Zachowuje się jak kępa, świeci mocniej.
  - **Świecące ćmy** (u ok. połowy kęp i lamp, 1–3): krążą spłaszczoną orbitą, po spłoszeniu rozpierzchają się szeroko i wracają przez 2,2 s.
  - **Zarodniki** wzlatują co chwilę z widocznych, spokojnych kęp.
- **Cmentarzysko (piętro 3):**
  - **Znicze** (1–3 grupy na pokój pod murami, w czerwonym i bursztynowym szkle): płomień migocze za szkłem, przejście obok szarpie płomieniem, a **dash obok gasi znicz na dobre** (syk `SoundCue.CandleSnuff` i smużka dymu) — pokój robi się ciemniejszy. 20% zniczy już się wypaliło (ktoś jeszcze pamięta o zmarłych, ale coraz mniej).
  - **Kruki** (co trzeci pokój, stadko 1–3): siedzą, mrugają i dziobią; bohater bliżej niż 46 px (w dashu 80 px) — zrywają się (`SoundCue.WingFlap`), odlatują od niego, wznoszą się nad cieniem i znikają w mroku; spłoszony kruk zrywa sąsiadów falą (90–260 ms).
  - **Błędne ogniki** (co drugi pokój): zimny zielony płomyk snuje się ósemką; bohater bliżej niż 52 px — ucieka, ale zostaje w pokoju (osaczony sunie wzdłuż muru).
- **Światła:** kępy (26 px), lampy (34 px), znicze (22 px) i ogniki (24 px) rozwiewają mgłę i mrok jak pochodnie, z poświatą ADD i skokowym pulsem. **Odsłaniają też wrogów** (`AMBIENT_CONFIG.revealsEnemies`) — spłoszona kępa przygasa, a zdmuchnięty znicz gaśnie, więc warunki walki zmieniają się od zachowania gracza (odpowiedź na „interaktywne, bardziej zmienne warunki”). Przy modyfikatorze „Mrok” światła i poświaty nie działają (jak pochodnie).

**Decyzje:** tylko pokój startowy i zwykłe (arena, zasadzka i ukryta komnata mają własną oprawę); w arenach bossów (tryb testowy) — bez żywego otoczenia. Rekwizyty omijają schody, start, kapliczkę i kryjówki Czyhaczy. Własny strumień RNG (`AMBIENT_SEED_SALT`) — rozmieszczenie wrogów i reszty piętra bez zmian. Animacje liczymy tylko blisko kadru (64 px zapasu).

**Grafika — `tools/ambient_sprites.py` (nowy):** `grove-glowcap.png` (3 warianty kępy × 10 klatek: puls, skulenie, przygaszenie), `grove-lamp.png`, `grove-moth.png`, `grave-candle.png` (1, 2 albo 3 znicze × 10 klatek: migotanie, szarpnięcie, zgaszony, dym), `grave-wisp.png`, `grave-raven.png` (spoczynek, dziobanie, lot). Rampy światła z arkuszy biomów, pasmowe cieniowanie, świecące elementy bez obrysu (STYLEGUIDE §6b). Cień kruka rysuje gra (alfa 0,4).

**Pliki:** czyste — `config/ambientConfig.ts` (wszystkie liczby), `dungeon/AmbientPlanner.ts` (dopisany do `PURE_FILES`), `systems/AmbientLife.ts` (fazy grzybów i zniczy, kruki, ogniki, ćmy), `config/biomeConfig.ts` (`ambient`); Phaser — `effects/AmbientLifeView.ts`, `scenes/GameScene.ts` (`setupAmbientLife`, światła w `pointLights`), `config/spriteConfig.ts`, `config/renderLayers.ts` (`ambientProp`, `ambientCritter`, `ambientFlyer`, `ambientGlow`), `config/audioConfig.ts`.

**Testy:** `tests/dungeon/AmbientPlanner.test.ts` (6: tylko Grzybnia i Cmentarzysko, podłoga pokoju poza środkiem/schodami/startem, pod murem vs w głębi, omijanie kafli, determinizm i gęstość, wypalone znicze), `tests/systems/ambientLife.test.ts` (11: cykl płoszenia, stanie obok nie płoszy w kółko, dash gasi tylko znicze, puls i schodki światła, ćmy, odlot kruka, dash z dalszej odległości, alarm stada, ósemka i ucieczka ognika). `npm run build` OK (2516 testów). `npm run smoke -- --floors 3 --seeds 1` — wszyscy trzej bohaterowie przechodzą piętra 1–3 bez błędów.

**Weryfikacja w przeglądarce:** `?seed=7&floor=2` i `?seed=7&floor=3` — przejście przez kępy (skulenie, zarodniki, ćmy), lampa, zryw kruka, ucieczka ognika, dash gaszący znicz; bez błędów w konsoli. Zrzuty i dwa nagrania: `screens/krok156-zywe-otoczenie/` w plikach projektu.

**Do oceny właściciela:** gęstość (kępy 2–4 na pokój, znicze 1–3, kruki co trzeci pokój), czy światła mają odsłaniać wrogów we mgle (`revealsEnemies`), czy dash ma gasić znicze, wygląd kruków i ogników, siła poświaty.

## Krok 157 — Żywe otoczenie Piekła i mieszkania gracza `#zywe-otoczenie` `#pieklo` `#mieszkanie-gracza` `#lore`

**Prośba właściciela (01.11):** „nadaj klimatu naszym biomom”, pełna zgoda na wdrażanie kolejnych pomysłów i nacisk na spójność („wszystko ma być spójne i połączone ze sobą”). Piętro 1 zrobił krok 155, piętra 2–3 krok 156, areny 6–7 osobny wątek — ten krok bierze piętra 4 i 5 i rozszerza system żywego otoczenia z kroku 156 (bez drugiego, równoległego systemu).

**Lore:** im wyżej, tym więcej resztek cywilizacji. W Piekle żyje tylko żar; w mieszkaniu gracza (piętro 5) jest jeszcze prąd — ekrany świecą, a na zmianę z grą leci **komunikat ratunkowy z wieżą i strzałką w górę** — ten sam znak „do wieży”, co kreski i strzałka na murach parteru (krok 155).

**Co powstało — rekwizyty bez kolizji, bez obrażeń:**
- **Piekło (piętro 4):**
  - **Oddychające szczeliny z żarem** (1–3 na pokój, w głębi posadzki): fala żaru biegnie od jeziorka w środku ku końcom szczeliny. Bohater wchodzi w promień 24 px → szczelina robi wydech: rozwiera się, tryska snopem iskier (`SoundCue.VentBreath`), potem stygnie do ciemnej skorupy i po 2,2 s wraca. Z widocznych szczelin co chwilę wzlatuje pojedyncza iskra.
  - **Żużlowe chrząszcze** (prawie co drugi pokój, 1–3): żar świeci przez pęknięcia pancerza (małe światło 10 px); bohater bliżej niż 40 px (dash: 70 px) — uciekają wachlarzem, odbijają się od murów i przystają dalej.
- **Mieszkanie gracza (piętro 5):**
  - **Ekrany** (1–2 na pokój pod murami; telewizor CRT z antenką, monitor z klawiaturą, laptop z kablem): zimne, błękitne światło (jedyne zimne na ciepłym, nikotynowym piętrze — prąd, nie ogień), na ekranie mała gra, co kilka sekund komunikat z wieżą. Przejście obok → śnieg zakłóceń (`SoundCue.TvStatic`), ekran gaśnie do czuwania z mrugającą diodą i budzi się po 1,5 s. 20% ekranów jest martwych.
  - **Karaluchy** (co drugi pokój, gromadka 2–5): pierzchają spod nóg (`SoundCue.RoachScatter`) i chowają się w szparach pod murem — na dobre.
  - **Puszki** (0–2 na pokój): wejście bohatera kopie puszkę (dash — mocniej), toczy się, hamuje i odbija od murów z brzękiem (`SoundCue.CanKick`).
- **Światła** szczelin, chrząszczy i ekranów działają jak pochodnie (rozwiewają mgłę Piekła i dym palarni, odsłaniają wrogów — `revealsEnemies`); przy „Mroku” bez poświat.

**Decyzje:** te same reguły co w kroku 156 (tylko pokój startowy i zwykłe, bez aren bossów, omijanie schodów/startu/kapliczki/kryjówek, własny strumień RNG, liczenie tylko blisko kadru). Szczeliny nie parzą — pułapkami Piekła zostają paleniska; trudność bez zmian.

**Grafika — `tools/ambient_upper_sprites.py` (nowy, korzysta z pomocników `ambient_sprites.py`):** `hell-vent.png` (3 kształty × 10 klatek: puls, wydech z iskrami, skorupa), `hell-beetle.png`, `den-screen.png` (3 urządzenia × 10 klatek: gra, komunikat, śnieg, czuwanie), `den-roach.png`, `den-can.png`. Barwy z palet `pieklo_bazalt` i `mieszkanie_gracza`.

**Pliki:** czyste — `config/ambientConfig.ts` (`INFERNAL_AMBIENT`, `DEN_AMBIENT`, `ScuttlerConfig`), `dungeon/AmbientPlanner.ts` (`planInfernalRoom`, `planDenRoom`), `systems/AmbientCritters.ts` (nowy: ucieczka stworków, toczenie puszki), `config/biomeConfig.ts`; Phaser — `effects/AmbientLifeView.ts` (rekwizyty świecące z tabel, iskry), `effects/AmbientCritterView.ts` (nowy), `config/spriteConfig.ts`, `config/audioConfig.ts` + `core/audioTypes.ts` (4 dźwięki).

**Testy:** `tests/dungeon/AmbientPlannerUpper.test.ts` (4: podłoga pokoju, ekrany pod murem / reszta w głębi, gęstość i martwe ekrany, determinizm), `tests/systems/ambientCritters.test.ts` (6: ucieczka i przystanek, dash z dalszej odległości, karaluch chowa się / chrząszcz zostaje, kopnięcie tylko przy wejściu, dash mocniej i hamowanie, odbicie z brzękiem); zaktualizowany test biomów z żywym otoczeniem. `npm run build` OK (2591 testów). Smoke piętra 1–5: solo (3 bohaterów), co-op i bot — bez błędów.

**Weryfikacja w przeglądarce:** `?seed=3&floor=4`, `?seed=5&floor=4`, `?seed=3&floor=5`, `?seed=8&floor=5` — szczeliny z poświatą, ekran gaśnie do czuwania po przejściu, bez błędów w konsoli. Zrzuty: `screens/krok157-pieklo-mieszkanie/` w plikach projektu.

**Do oceny właściciela:** gęstość szczelin i ekranów, czy komunikat z wieżą jest czytelny, czy kopane puszki i karaluchy nie rozpraszają w walce, siła światła ekranów w dymie.

## Krok 158 — Odgłosy biomów `#dzwiek` `#zywe-otoczenie` `#lore`

**Po co:** dodatek wspólny dla wszystkich biomów (zgoda właściciela na pomysły „klimatu biomów”, nacisk na spójność). Każde piętro ma teraz własne, ciche tło dźwiękowe — co 6–16 s gdzieś **poza kadrem** coś się odzywa, a stereo z `SOUND_SPACE` mówi, z której strony. Odgłosy prowadzą tę samą linię lore co grafika: na dole wiatr i osypujący się gruz, wyżej coraz więcej śladów cywilizacji.

**Biomy:**
- **Ruiny (1):** wiatr w wyłomach, osypujący się gruz, daleki stuk blachy.
- **Pajęcze leże / Grzybnia (2):** kapanie z echem, chrobot pajęczych nóg, w Grzybni też powiew.
- **Cmentarzysko (3):** krakanie kruka (te same kruki, co w kroku 156), daleki dzwon, wiatr.
- **Piekło (4):** dudnienie spod posadzki, brzęk łańcuchów (łańcuchy wiszą na licach murów).
- **Mieszkanie gracza (5):** buczenie lodówki, **telefon, którego nikt nie odbiera**, kapiący kran — jest prąd, ale nie ma ludzi.
- **Lustrzana komnata (6):** gong windy (tej samej, którą ucieka sprzątaczka), kapanie.
- **Bociani Ogród (7):** sowa, świerszcze, wiatr.

**Decyzje:** tło nie zagłusza walki — każdy odgłos ma `gain` ≤ 0,2, bramkę 1,5 s, dochodzi z 200–380 px (dalej = ciszej), a **w walce z bossem biom milknie** (`silentInBossFight`) — telegrafy bossów zostają czytelne. Pierwszy odgłos najwcześniej 4 s po wejściu na piętro. Pauza wstrzymuje odliczanie (czas sceny). Synteza w kodzie, jak reszta dźwięków (bez plików z zewnątrz).

**Pliki:** czyste — `config/soundscapeConfig.ts` (nowy: odgłosy, wagi i przerwy dla każdego biomu), `systems/Soundscape.ts` (nowy: wybór odgłosu, kierunku i przerwy z podanych liczb 0..1), `config/audioConfig.ts` (14 przepisów), `core/audioTypes.ts`; Phaser — `audio/BiomeSoundscape.ts` (nowy), `scenes/GameScene.ts` (jedna linia).

**Testy:** `tests/systems/soundscape.test.ts` (4: każdy biom ma odgłosy z przepisem, bramką i cichym `gain`; losowanie według wag i przerwa z zakresu; źródło poza kadrem; pusty zestaw). Poziomy sprawdzone renderem `SfxSynth` (szczyty ok. 0,03–0,19 — ciszej niż efekty walki); długie odgłosy (wiatr, dzwon, dudnienie, lodówka) skrócone do 2 s — limit testu `sfxSynth`. `npm run build` OK.

**Do oceny właściciela:** czy tło jest słyszalne, ale nie męczy (częstość, głośność), czy telefon w mieszkaniu i dzwon na Cmentarzysku budują nastrój, czy coś brzmi źle — przepisy łatwo stroić.
## Krok 159 — Obraz do odgłosów biomów `#dzwiek` `#zywe-otoczenie` `#pieklo` `#ruiny` `#cmentarzysko`

**Po co:** spójność dźwięku i obrazu (prośba właściciela: „wszystko spójne i połączone ze sobą”) — część odgłosów tła z kroku 158 widać:
- **Piekło — dudnienie:** lekkie drżenie kadru (380 ms, siła 0,0018 — słabsze niż zapowiedź bossa) i 6 strużek pyłu z drobinami żaru sypiących się z sufitu w kadrze.
- **Ruiny — osypujący się gruz:** 2 strużki kurzu w barwie piaskowca po stronie, z której doszedł dźwięk (przyciągnięte do kadru).
- **Cmentarzysko — krakanie:** kruk (ten sam arkusz, co w kroku 156) przelatuje przez górę kadru od strony krakania.

**Decyzje:** obraz pojawia się razem z odgłosem, więc też milknie w walce z bossem; czysto wizualne (Math.random), bez wpływu na rozgrywkę. Przy wyciszonej grze obraz zostaje (gra startuje wyciszona — drżenie i pył i tak budują nastrój).

**Pliki:** `config/soundscapeConfig.ts` (`SoundscapeEcho`, `SOUNDSCAPE_ECHO`, pole `echo` w odgłosach), `systems/Soundscape.ts` (wybór zwraca `echo`), `effects/SoundscapeEchoes.ts` (nowy), `audio/BiomeSoundscape.ts` (wywołanie `onPlay`), `scenes/GameScene.ts`.

**Testy:** `tests/systems/soundscape.test.ts` (+1: które odgłosy mają obraz, wybór zwraca `echo` albo null). `npm run build` OK; smoke solo, co-op i bot.

**Weryfikacja w przeglądarce:** `?seed=3&floor=3|4|1` z ręcznie wywołanym odgłosem — przelot kruka, pył po dudnieniu, strużka kurzu w ruinach; bez błędów w konsoli.

**Do oceny właściciela:** czy drżenie przy dudnieniu nie przeszkadza (zwłaszcza na telefonie), czy pył jest dość widoczny.

## Krok 160 — Zmienne warunki aren sprzątaczek i Wiedźmy `#decyzja` `#lustrzana-komnata` `#sprzataczki` `#brudna-wiedzma` `#areny-zmienne`

**Prośba właściciela (31.10):** wypolerowana arena sprzątaczek i ogród Wiedźmy są zbyt stałe — „czy powinniśmy trzymać się stałej grubości ścian? Może dodajmy jakieś interaktywne, bardziej zmienne warunki”. Po 6 propozycjach z makietami (`projekty/areny-zmienne/` w plikach projektu) decyzja: „Wdrażaj wszystko… żeby nie było za dużo kolizji, żeby nie było konfliktów. Musimy utrzymać spójność gry” `#decyzja`.

**Lustrzana komnata (piętro 6) — trzy warunki:**
- **A1 „Uwaga, ślisko!”:** sprzątaczki co 6,5 s (we wściekłości 4,5 s) myją pas posadzki w rzędzie bohatera (2 kafle, mop jedzie 0,7 s, mokre 5 s, schnie 1,2 s, najwyżej 2 pasy). Na mokrym wszyscy się ślizgają (poślizg jak lód). Żółte znaki „ślisko” stają na brzegach pasa. Sprzątaczka pędząca po mokrym (≥120 px/s, czyli szarża, nie chód) wpada w poślizg ×1,2 przez 0,65 s; jeśli uderzy w mur — „Bęc!”, ogłuszona na 3,5 s. 2 wiadra: trafione przewracają się i rozlewają kałużę (r 46 px, 9 s) — gracz sam robi pułapkę na szarżę.
- **A3 „Komnata się sypie”:** arena zaczyna z grubymi murami gruzu po bokach (2 kafle). Gdy blondynka ucieka windą (faza 1), wali się wschodni mur, a gdy przychodzi czarnowłosa (faza 2) — zachodni (fala od środka, 70 ms na kafel). Arena rośnie w trakcie walki. W gruzie wschodnim stoją 2 butle chloru i wózek: trafiona butla wypuszcza zieloną chmurę (r 56 px, 5 s), która truje bohatera i rani sprzątaczki (12 co 0,5 s). U innych bossów z tym biomem jedna faza (wściekłość) zrzuca oba mury.
- **A2 „Lustra”:** 2 lustra na stojakach (para symetryczna, z dala od środka i murów). Odbijają pociski bohatera i wrogów; po 4 trafieniach pękają w odłamki (r 40 px, 12 s, spowolnienie). Sprzątaczka, która dotknie lustra, wychodzi z drugiego („Przez lustro!”, co 7 s).

**Bociani Ogród (piętro 7) — trzy warunki:**
- **B3 „Taras nad przepaścią”:** jeden bok areny bez wejścia (najpierw południe) to taras z balustradą nad przepaścią. Płyty pękają pod pikującymi ptakami i lądowaniem Wiedźmy, po 1 s odpadają (najwyżej 12% podłogi, nigdy przy wejściu i schodach). Wejście w dziurę = upadek: 15% maks. HP i powrót na najbliższą całą płytę; dash przelatuje nad dziurą. Co 9 s (we wściekłości 6,5 s) podmuch wiatru (0,8 s ostrzeżenia, 1,3 s pchania ku przepaści). Po walce dziury zarastają gałęziami.
- **B2 „Żywopłot”:** co 10 s (7 s) Wiedźma wyrasta 3-kaflowy żywopłot (1 s zapowiedzi): w poprzek drogi do bohatera, za nim albo obok. Blokuje ruch i pociski; ścina się 2 ciosami na kafel, sam więdnie po 8 s; najwyżej 2 naraz. Nigdy nie zamyka jedynej drogi (BFS) ani nie rośnie na ciałach.
- **B1 „Gniazda”:** 2 słupy z bocianimi gniazdami (para symetryczna) — osłona przed nalotami (pikujący bocian zatrzymuje się na słupie). Gniazdo zniszczone 5 trafieniami — w każdym nalocie jeden bocian mniej („Moje gniazdo!”), ale najmniej 1.

**Spójność („mało kolizji, bez konfliktów”):** kolidujące rekwizyty (lustra, słupy, wiadra, żywopłot, gruz) idą przez warstwę kolizji kafli i jednocześnie zmieniają kafle piętra, więc linia wzroku Kiterów i droga wrogów po kaflach widzą to samo co fizyka. Nic nie stoi przy wejściu (2 kafle), na schodach ani na środku (start bossa); lustra i słupy stoją parami symetrycznie. Wszystkie pociski mają odbicie — o tym, czy pocisk się odbija, czy ginie, decyduje kafel (lustro odbija, gniazdo i żywopłot pochłaniają). Uciekająca sprzątaczka bez postępu przez 0,7 s staje przy drzwiach windy (straż przed zaklinowaniem w gruzie). Własne strumienie RNG (`ARENA_LAYOUT_SEED_SALT`, `ARENA_RUNTIME_SEED_SALT`) — reszta piętra bez zmian. Liczby w `config/arenaConditionsConfig.ts`.

**Pliki:** czyste — `core/arenaConditionTypes.ts`, `config/arenaConditionsConfig.ts`, `dungeon/ArenaConditionPlanner.ts` (dopisany do `PURE_FILES`), `systems/WetFloor.ts`, `systems/Terrace.ts`, `systems/ArenaCover.ts`, `config/biomeConfig.ts` (`arenaConditions`); Phaser — `combat/ArenaConditionManager.ts`, `effects/ArenaConditionArt.ts` (tekstury rysowane w kodzie, klucze do podmiany przez generator), `combat/BossFight.ts` (`arenaHooks`: `adjustPlan`, `onStrikeImpact`; `arenaFighter`, `teleport`, straż ucieczki), `combat/BossEncounter.ts` (`arenaPhase`), `entities/Boss.ts` (poślizg, `daze`), `entities/Player.ts` (`setWindPush`), `combat/PlayerShotManager.ts` i `combat/ProjectileManager.ts` (hak kafla, odbicie), `dungeon/DungeonView.ts` (`setBlocked`, `applyDressing`), `scenes/GameScene.ts`.

**Testy:** `tests/dungeon/ArenaConditionPlanner.test.ts` (4: nic przy wejściu i schodach, bez nakładania; gruz po bokach i fazy, butle w murze fazy 1; słupy symetrycznie, taras nad bokiem bez wejścia; determinizm), `tests/systems/ArenaConditions.test.ts` (mokra posadzka i poślizg bossa, kolejność zawalenia, wyjście z lustra, płyty tarasu i upadek, wiatr, żywopłot — także przy bliskiej Wiedźmie — i ścieżka BFS, nalot przy słupach i zniszczonych gniazdach). `npm run build` OK (159 plików, 2661 testów). Smoke: zob. weryfikację.

**Weryfikacja w przeglądarce:** `?seed=3&floor=6` — mury gruzu walą się w fazach 1 i 2, odsłaniają wózek i butle, lustra pękają, wiadra się przewracają, pasy mokrej posadzki ślizgają bohatera; poślizg z ogłuszeniem i przejście przez lustro sprawdzone przy obniżonych progach (tylko test). `?floor=7` — płyty pękają i odpadają, upadek, podmuchy, żywopłoty rosną i więdną, słupy z gniazdami. Bez błędów w konsoli. Zrzuty: `screens/krok157-areny/` w plikach projektu.

**Poprawka po smoke co-op:** raz na kilka przebiegów bohater nie wchodził na schody po walce ze sprzątaczkami — mokra posadzka dalej ślizgała po zwycięstwie. Teraz po wygranej posadzka od razu schnie, a chmury chloru się rozwiewają.

**Do oceny właściciela:** tempo mycia i siła poślizgu, jak często sprzątaczka sama wpada w poślizg (próg 120 px/s — przy domyślnych liczbach rzadko, głównie przez kałużę z wiadra), wygląd rekwizytów (rysowane w kodzie, do generatora), siła upadku (15% HP) i wiatru, częstotliwość żywopłotów, czy gniazda mają być łatwiejsze do zniszczenia.

## Krok 161 — Uwagi doświadczonego testera, etap A: skip odliczania, mniejszy odrzut, więcej elit, spacja w menu `#ocena` `#decyzja` `#uwagi-testera`

**Kontekst (6.11):** Wicio przekazał 18 uwag testera-fana roguelike'ów. Plan w 3 etapach (dokument „TOP DOWN — plan wdrożenia uwag testera”), a 7.11 decyzje właściciela: krótszy run z finałem po piętrze 7, 2. krąg → Akt II, układ ścieżka główna + odnogi, relikwie bossów (nowy rodzaj przedmiotu — zgoda), próba `?zoom=1.6`, próba wolniejszych ciosów barbarzyńcy, **Czarodziejka ukryta z wyboru** (kod zostaje), spacja tylko w bezpiecznych miejscach. Ten krok to etap A.

**Co powstało:**
- **Skip odliczania po pauzie:** kliknięcie / stuknięcie, Enter, spacja albo A na padzie pomija 3-2-1; krok odliczania 1,0 → 0,6 s (`PAUSE_CONFIG.countdown.stepMs`). Pierwsze 120 ms (`minSkipMs`) bez skipu — kliknięcie „Wznów” nie przeskakuje odliczania tym samym zdarzeniem. Esc / P / Start dalej wracają do pauzy.
- **Mniejszy odrzut wrogów** (zwykłe trafienia ok. ×0,6): cios barbarzyńcy 260 → 160, jego strzał 90 → 55, kule Czarodziejki 120 → 75, strzały łucznika 110 → 70 (mocna 200 → 130). Fala uderzeniowa, ultimate, przemiany i odrzut od bossów bez zmian.
- **Więcej elit:** szansa na pokój 20/30/40% → 35/50/60% (piętra 1/2/3+), minimum elit na piętrze z tabeli `minPerFloorByFloor` [1, 2] — od piętra 2 co najmniej 2.
- **Spacja w menu** (odwraca część kroku 129/130): spacja wybiera w menu głównym, na ekranie wyboru bohatera i w pauzie, ale nie tam, gdzie można stracić zapis — zapis do slotu, wyjście do menu, czat, a w menu głównym nowy run (wspinaczka, co-op, areny, wybór piętra), gdy jest autozapis „Kontynuuj”. Przez 400 ms po otwarciu ekranu i przy autopowtórzeniu spacja nic nie wybiera (dash z biegu). Logika: `systems/spaceConfirm.ts`, liczba: `SPACE_CONFIRM_CONFIG`. Pad A bez zmian.

**Testy:** `tests/systems/spaceConfirm.test.ts` (nowy), `resumeCountdown.test.ts` (skip po `minSkipMs`, 1,8 s), `elites.test.ts` (min. 2 od piętra 2, szansa 60%).

**Weryfikacja:** `npm run build`, smoke wszystkimi bohaterami.

**Do oceny właściciela:** czy 0,6 s na krok odliczania wystarcza, czy odrzut nie jest teraz za mały dla Kiterów, ile elit to „wincyj”.

## Krok 162 — „Moje przedmioty” w pauzie `#uwagi-testera`

**Uwaga testera:** „brakuje możliwości sprawdzenia, co robiły twoje itemki”.

**Co powstało:** w pauzie nowa pozycja **Moje przedmioty** (druga, pod „Wznów”). Strona pokazuje każdy zebrany przedmiot w kolejności zdobycia: nazwę w kolorze przedmiotu z liczbą kopii, a pod nią co robi (statystyka „za kopię”, efekt broni „mocniej z każdą kopią”) i „jeszcze N do przemiany: …”. Przemieniony przedmiot jest złoty, z gwiazdką i nazwą przemiany, opisem nowej mechaniki i tym, co da kolejna kopia (albo „limit kopii”). Od 7 przedmiotów lista idzie w dwóch kolumnach; co-op — kolumna na bohatera (P1/P2); za długa lista zmniejsza się, żeby nie weszła na „Wróć”. Działa myszą, klawiaturą, padem i dotykiem (ta sama strona pauzy).

**Pliki:** czysty `systems/BuildSummary.ts` (`summarizeBuild`), `systems/pauseMenu.ts` (`PausePage.Items`, `PauseItem.Items`), `config/pauseConfig.ts` (`build`), `scenes/PauseScene.ts` (`drawBuild`), `scenes/GameScene.ts` (`buildSections`).

**Testy:** `tests/systems/buildSummary.test.ts` (nowy), `pauseMenu.test.ts`.

**Weryfikacja:** build; w przeglądarce `?hero=archer&floor=4&items=blade*3,heart*2,fire-fist,gloves*3,electric-arrow,boots*2,quiver` → Esc → „Moje przedmioty”: dwie kolumny, Fala ostrza i Rozpęd złote.

**Nie zrobione:** podsumowanie przedmiotów na ekranie śmierci — osobno, jeśli strona w pauzie się sprawdzi.

## Krok 163 — Ikonki pokojów na minimapie `#uwagi-testera` `#minimapa`

**Uwaga testera:** „pokoje mogłyby mieć ikonki”.

**Co powstało:** na minimapie ikonki 5×5 (piksel 2 px, czarny obrys): **kapliczka** (złoty krzyż, znika po ofierze), **zasadzka** (fioletowa czaszka na środku pokoju, znika po ostatniej fali), **elita** (czerwona korona, jedna na pokój z żywą elitą; elita w korytarzu albo w pokoju zasadzki — bez ikonki). Ikonka pokazuje się dopiero, gdy jej kafel jest odkryty — mapa dalej nie zdradza nieznanych pokojów. Schody, arena, gracz i smużka drogi bez zmian.

**Pliki:** czysty `systems/RoomMarkers.ts`; `config/minimapConfig.ts` (`markers`: wzory i kolory), `core/types.ts` (`MinimapHudData.markers`), `scenes/GameScene.ts`, `scenes/HudScene.ts`, `world/ShrineSite.ts` (`markerTile`), `combat/AmbushManager.ts` (`cleared`).

**Testy:** `tests/systems/roomMarkers.test.ts` (4).

**Weryfikacja:** `?floor=3&seed=7` z odkrytą całą mapą (`minimap.revealed.fill(1)`) — korony elit w pokojach, krzyż kapliczki obok korony.

**Dalej (decyzja 7.11, etap C):** układ ścieżka główna + odnogi z nagrodą — ikonka powie, co jest w odnodze.

## Krok 164 — Zasadzka z ustalonymi falami `#uwagi-testera` `#zasadzki`

**Uwaga testera:** „pokój z upiorami szybko się nudzi (może lepiej jakieś predefined fale mobków)”.

**Co powstało:** zasadzka losuje z seeda piętra jeden z 6 ręcznie ułożonych scenariuszy (Krąg, Ściana, Kleszcze, Z kątów, Nawała, Straż). Każdy ma **3 krótkie fale w różnych szykach**: *pierścień* wokół gracza, *szereg* pod ścianą najdalszą od niego, *kleszcze* z dwóch stron wzdłuż dłuższego boku pokoju, *z czterech kątów*, *wszędzie* (dawne losowe miejsca). W części fal pierwszy upiór jest elitą (Szybki), a w dwóch scenariuszach dochodzi 1–2 szarżowników biomu (z normalnym łupem; strzelców celowo nie ma — w mroku zasadzki byłoby to nieuczciwe). Każda fala ma napis „Fala 2/3 — otaczają cię!”. Upiorów razem ok. 14 zamiast 9, ale dalej słabe (krok 50a: „jackpot, nie kłopot”). Szyk, który się nie mieści, dopełnia się losowo.

**Pliki:** czysty `systems/AmbushWaves.ts` (`formationTiles`, `pickScenario`, `waveSize`), `config/ambushConfig.ts` (`AMBUSH_SCENARIOS`, `AMBUSH_FORMATION_TEXT`; `waves` z `AmbushConfig` usunięte), `systems/Ambush.ts` (stan bierze liczby fal ze scenariusza), `combat/AmbushManager.ts` (`summon(index)`).

**Testy:** `tests/systems/ambushWaves.test.ts` (nowy: scenariusze, determinizm, każdy szyk — liczba, różne kafle, w pokoju; pierścień, szereg, kleszcze), `ambush.test.ts`.

**Do oceny właściciela:** czy fale są ciekawsze, czy elita-upiór i szarżownicy biomu nie psują „jackpotu”, nazwy i liczby w `AMBUSH_SCENARIOS`.

## Krok 165 — Groźniejsze pułapki ruin `#uwagi-testera` `#ruiny`

**Uwaga testera:** „trapy super, dać je bardziej niebezpieczne”.

**Co powstało (tylko liczby i jedna reguła, `config/biomeConfig.ts`):**
- **Kolce:** w 45% pokojów zamiast 35%; rytm 1,6 s w dole → 1,2 s, wysunięte 0,9 → 1,0 s; obrażenia 10 → 15. Ostrzeżenie zostaje 0,5 s (test czytelności pilnuje minimum). Wrogowie na kolcach dostają **2×** (`enemyDamageMultiplier`) — warto ich w nie wciągać.
- **Strzałki:** w 40% pokojów zamiast 30%; salwa 4 strzałek zamiast 3, co 140 ms, telegraf 400 ms, odnowienie 1,8 s zamiast 2,5 s, obrażenia 9 → 13. **Płytę naciska też wróg** (`enemiesPress`) — salwa leci w bohatera, który stoi na linii.
- Strzałki dalej nie ranią wrogów (pociski pułapki trafiają tylko bohaterów — zmiana w `ProjectileManager` do rozważenia osobno).

**Testy:** istniejące testy pułapek (rytm, telegraf ≥ 0,5 s) bez zmian.

**Do oceny właściciela:** czy pułapki nie są za mocne na piętrze 1 (nowi gracze), czy naciskanie płyty przez wrogów jest czytelne.

## Krok 166 — Żywe otoczenie w ruinach, Lustrzanej komnacie i Bocianim Ogrodzie `#uwagi-testera` `#zywe-otoczenie` `#lore`

**Uwaga testera:** „fajne idle rzeczy na mapce, jak robaczki, światełka”. Do tej pory miały je piętra 2–5 (kroki 156–159); teraz każde piętro wspinaczki.

**Co powstało (z istniejących stworków, spójnie z lore):**
- **Ruiny (piętro 1):** karaluchy w gruzie (45% pokojów, 2–4) i puszki do kopnięcia (1–2 na pokój). Ekranów nie ma — na najniższym piętrze prądu już nie ma.
- **Lustrzana komnata (piętro 6):** „złudna czystość” — gdzieniegdzie karaluch, którego sprzątaczki przegapiły (25% pokojów, 1–2), bez puszek.
- **Bociani Ogród (piętro 7, noc):** błędne ogniki jak świetliki (75% pokojów; rozwiewają mrok jak w Cmentarzysku) i kruki na ścieżkach (30%), bez zniczy.

**Pliki:** `config/ambientConfig.ts` (`RUINS_AMBIENT`, `MIRROR_AMBIENT`, `GARDEN_AMBIENT` — warianty istniejących konfiguracji), `config/biomeConfig.ts` (`ambient` trzech biomów). Planer i widoki bez zmian.

**Testy:** `tests/dungeon/AmbientPlanner.test.ts` — wszystkie biomy wspinaczki mają żywe otoczenie, ruiny bez ekranów, komnata bez puszek, ogród bez zniczy.

**Weryfikacja:** `?floor=1&seed=4` — puszka w pokoju startowym; `?floor=7&seed=4` — kruki i ognik w pierwszym pokoju.

**Do oceny właściciela:** czy ogniki pasują do ogrodu (może własne świetliki z generatora), liczby.

## Krok 167 — Czarodziejka ukryta, próbny zoom i próba cięższych ciosów `#uwagi-testera` `#decyzja`

**Decyzje właściciela (7.11) po uwagach testera:** „wywalić czarodziejkę” → **7b: ukryć z wyboru, kod zostaje**; „za blisko kamera” → **5a: przełącznik testowy**; „wolniejsze ataki” → **6a: próba tylko na barbarzyńcy**.

**Co powstało:**
- **Czarodziejka ukryta:** `HIDDEN_HEROES` i `SELECTABLE_HEROES` w `config/heroConfig.ts`; ekran wyboru (solo, PC i telefon) i co-op pokazują barbarzyńcę i łucznika. `?hero=sorceress`, stare zapisy i smoke dalej działają; bot-partner i `?coop` dobierają partnera spośród widocznych.
- **`?zoom=1.6`** (zakres 1,25–2): oddala kamerę na próbę. Skala płótna liczy się dalej od bazowego 2,0 (`BASE_CAMERA_ZOOM`), więc zmienia się tylko kamera; mrok, mgła i ogień biorą zoom z `CAMERA_CONFIG`. Zasady widoku wrogów (strzelają tylko z kadru przy 2,0) bez zmian — przy oddalonej kamerze strzelają z bliższa niż widać. Ułamkowy zoom może lekko migotać pikselami.
- **`?heavy=1`** (tylko barbarzyńca): cios co 0,42 s zamiast 0,32 s, 20 obrażeń zamiast 15 (obrażenia na sekundę prawie te same, 47 → 48/s), krótkie drżenie kamery przy trafieniu (`PlayerCombatConfig.hitShake`).

**Pliki:** czysty `systems/cameraZoom.ts` (`zoomFromSearch`, `flagFromSearch`), `config/gameConfig.ts`, `config/heroConfig.ts`, `core/combatTypes.ts`, `combat/HeroCombat.ts`, `bootstrap.ts`, `scenes/HeroSelectScene.ts`, `scenes/CoopSelectScene.ts`, `scenes/BootScene.ts`, `scenes/GameScene.ts`.

**Testy:** `tests/systems/cameraZoom.test.ts` (nowy), `heroSelect.test.ts` (ukryci bohaterowie).

**Do oceny właściciela:** zagraj `https://wvytz.github.io/topdown/?zoom=1.6` i `?heavy=1` (można razem: `?zoom=1.6&heavy=1`) — jeśli się spodobają, staną się domyślne.

## Krok 168 — Stałe piętra i układ liniowy `#uwagi-testera` `#decyzja`

**Decyzje właściciela (7.11):** „runy za długie” → **1a: stała liczba pokojów na piętro**; „layout bardziej linearny, ikonki pokojów” → **3a: ścieżka główna + 1–2 odnogi z nagrodą** (ikonki — krok 163).

**Co powstało:**
- **Stałe piętra:** `FLOOR_GROWTH` w `config/gameConfig.ts` (`maxSteps` 0) — mapa i liczba pokojów nie rosną już z piętrem (wcześniej do 12–14 pokojów od piętra 7). Każde piętro: arena + 5–7 pokojów. Trudność rośnie dalej statystykami.
- **Układ liniowy:** `DungeonGeneratorConfig.linear` (`branches` 1–2). `connectLinear` w `dungeon/DungeonGenerator.ts` łączy pokoje łańcuchem najbliższych sąsiadów od startu do areny, a 1–2 pokoje wewnętrzne stają się ślepymi odnogami przyczepionymi do łańcucha (nigdy do areny). Pętle praktycznie znikają (średnio 0,01 na piętro).
- **Nagroda w odnodze:** `isDeadEndRoom` w `dungeon/arenaGates.ts`; `ShrinePlanner` woli kapliczkę w ślepym pokoju, więc zboczenie z drogi się opłaca. Zasadzki i elity jak dotąd — ikonki na minimapie mówią, co gdzie jest.

**Testy:** `DungeonGenerator.test.ts` (stała wielkość piętra zamiast wzrostu), `corridorLayout.test.ts` (mniej niż 1 pętla średnio, odnogi na ponad 60% pięter, kapliczka w odnodze).

**Weryfikacja:** podgląd odkrytej minimapy na kilku seedach — prosta droga do areny i 1–2 odnogi.

**Do oceny właściciela:** długość piętra i czy odnogi kuszą.

## Krok 169 — Zwycięstwo po piętrze 7 `#uwagi-testera` `#decyzja`

**Decyzja właściciela (7.11):** **1a + 2a** — run kończy się po 1. kręgu (Brudna Wiedźma na piętrze 7), 2. krąg będzie Aktem II.

**Co powstało:**
- `runEndsAfterFloor` w `systems/TowerLoop.ts`: schody z piętra 7 (i z każdego dalszego w trybie testowym `?floor=`) kończą run zwycięstwem; areny bossów bez zmian. Podpowiedź przy schodach: „[E] Zdobądź wieżę”.
- **Ekran zwycięstwa:** ten sam ekran co po śmierci (top 3, miejsce, R/C/M), ale złoty tytuł „ZWYCIĘSTWO” i wynik „WIEŻA ZDOBYTA · X ZŁOTA” (`VICTORY_SCREEN` w `config/deathScreenConfig.ts`, `DeathScreen.setVictory`). Wynik = złoto, trafia na tablicę jak zwykle; `DeathSummary.victory` w diagnostyce.
- Czcionka pikselowa: litery I, Y, Z i ogonek Ę (`core/pixelArt.ts`).

**Testy:** `towerLoop.test.ts` (koniec runu), `pixelArt.test.ts`.

**Weryfikacja:** `?hero=archer&floor=7&seed=4` + przejście schodami — złoty ekran „ZWYCIĘSTWO”.

**Dalej:** finałowy boss wieży i Akt II (piekło z azteckimi torturami) — do zaprojektowania.

## Krok 170 — Relikwie bossów `#uwagi-testera` `#decyzja`

**Decyzja właściciela (7.11, 4a):** nowy rodzaj przedmiotu — 7 relikwii, po jednej na bossa kręgu; po walce jedna z 3 kart to zawsze relikwia tego bossa.

**Co powstało:**
- Nowy rodzaj `ItemKind.Relic` i 7 przedmiotów (`config/lootConfig.ts`, liczby w `config/relicConfig.ts`):
  - **Korona Szlamu** (Król Szlamu): co 8 s jedno trafienie w bohatera zadaje połowę obrażeń (napis „galareta”).
  - **Pajęczy jedwab** (pajęczy duet): każde trafienie spowalnia wroga o 30% na 2 s; z Lodowym odłamkiem bierze silniejsze z obu, zamrożenie zostaje.
  - **Ząb Pożeracza** (Grzybowy Pożeracz): zabity wróg leczy 3 HP (nie czerwie gniazd ani upiory zasadzki).
  - **Topór Kata** (Kat Otchłani): zwykły wróg, któremu zostałoby mniej niż 20% HP, ginie od trafienia; bossowie nie.
  - **Fajka Barona** (Baron Dymu): pasek mocy (R) ładuje się z czasem 2× szybciej.
  - **Mokry mop** (sprzątaczki): +1 ładunek dasha (z Pętlą czasu — 3).
  - **Bocianie pióro** (Brudna Wiedźma): +15% prędkości i +10% tempa ataku (w zwykłym runie po Wiedźmie jest zwycięstwo, więc pióro działa w arenach i dalszych kręgach testowych).
- Relikwia jest jedna (bez kopii i przemian), nie wypada z wrogów, zasadzek, ukrytej komnaty ani kapliczki (`ITEM_POOL` bez relikwii, `ALL_ITEMS` z nimi).
- **Karty za bossa:** relikwia zastępuje ostatnią kartę, która nie jest kartą rozwoju (`withRelicCard`); bohater, który ją ma, dostaje zwykłe karty. W co-opie każdy bohater dostaje swoją. Areny bossów — relikwia bossa danej areny.
- **Wygląd:** karmazynowa karta ze wstążką „RELIKWIA”, podpis pod kartami; ikony z generatora `tools/loot_sprites.py` (karmazynowa obwódka i iskra); karmazynowa ramka w HUD; w pauzie „◆ … (relikwia)”.
- Bez nowych przycisków — wybór karty jak dotąd (mysz, 1–3, pad, dotyk).

**Pliki:** czysty `systems/Relics.ts` (`relicForFloor`, `withRelicCard`, `withRelicStatus`, `computeRelicEffects`, `executeDamage`, `JellyGuard`), `config/relicConfig.ts`, `core/lootTypes.ts`, `core/combatTypes.ts` (`RelicEffects`, `StatusApplication.execute`), `systems/WeaponEffects.ts`, `systems/PlayerLoadout.ts`, `systems/Ultimate.ts` (`setPassiveMultiplier`), `systems/ItemEvolution.ts`, `systems/BuildSummary.ts`, `entities/Player.ts`, `entities/Enemy.ts`, `scenes/GameScene.ts`, `scenes/RewardScene.ts`, `scenes/HudScene.ts`, `config/spriteConfig.ts`, `effects/spriteAnimations.ts`.

**Testy:** `tests/systems/relics.test.ts` (nowy), `itemEvolution.test.ts` (relikwie bez przemian).

**Weryfikacja:** `?floor=4` + nagroda za bossa — karta Topora Kata, po wyborze karmazynowa ramka w HUD; `?hero=archer&floor=2` — karta Pajęczego jedwabiu.

**Do oceny właściciela:** siła i nazwy relikwii, wygląd ikon (zwłaszcza Ząb Pożeracza).

## Krok 171 — Cięższe ciosy barbarzyńcy domyślnie `#ocena` `#decyzja`

**Ocena właściciela (7.11) po próbie `?heavy=1`:** „zostaw, super jest”.

**Co się zmieniło:** barbarzyńca ma domyślnie cios co 0,42 s (było 0,32 s), 20 obrażeń (było 15) i krótkie drżenie kamery przy trafieniu (`BARBARIAN_COMBAT` w `config/heroConfig.ts`). Obrażenia na sekundę prawie bez zmian (47 → 48/s). Przełącznik `?heavy` usunięty; `?zoom=1.6` dalej czeka na ocenę.

**Testy:** `cameraZoom.test.ts` (barbarzyńca używa `BARBARIAN_COMBAT`).

## Krok 172 — Własny kursor w grze `#decyzja`

**Zlecenie właściciela (7.11):** własny kursor zamiast systemowego, o ile nie zwiększy zużycia zasobów i nie doda błędów.

**Co powstało:** nad płótnem gry (wersja PC) mysz pokazuje celownik z kości z krwawą kropką — ten sam styl co znacznik celowania przy bohaterze. Obrazki 32×32 i 64×64 (HiDPI) robi generator `tools/cursor_sprites.py` → `public/assets/cursor/`.

**Decyzje:**
- **Sam CSS** (`src/input/gameCursor.ts`, wywołanie w `main.ts`): przeglądarka rysuje kursor jak systemowy, więc gra nic nie liczy ani nie rysuje co klatkę — zero kosztu w pętli i brak opóźnienia kursora (rysowany w Phaserze zostawałby klatkę za myszą).
- `!important` wygrywa z „rączką” Phasera nad przyciskami, więc w menu też jest nasz celownik. Gdy obrazek się nie wczyta, przeglądarka pokaże zwykły celownik (`crosshair`). Przeglądarka bez `image-set()` bierze wersję 32×32.
- Styl wstrzykuje TS z `import.meta.env.BASE_URL` zamiast `<style>` w `index.html` — Vite nie umie przepisać `image-set()` w HTML (ostrzeżenie przy buildzie).
- Telefon (`mobile.html`) bez zmian; okienka DOM (czat z autorem, ekran Safari) zostają przy kursorach systemu (pole tekstu potrzebuje kursora tekstowego).

**Testy:** `tests/input/gameCursor.test.ts` (reguła tylko dla płótna, zapasowy celownik, obrazki istnieją).

**Weryfikacja:** `npm run build`; w Chromium (`vite preview`) obliczony styl płótna to nasz `image-set` z gorącym punktem 16 16, obrazki ładują się (200), `mobile.html` ma kursor `auto`.

## Krok 173 — Purchawki i trująca chmura na poziomie detalu ognia `#ocena` `#decyzja` `#ogien` `#grzybnia`

**Zlecenie właściciela (31.10):** ulepszyć „kokony, które po nadepnięciu zamieniają się w truciznę” na wzór ognia z kroku 144, **bez zmniejszania obszaru**; najpierw pokazać proces dokładania detalu i porównać z ogniem. Przyjęto, że chodzi o purchawki Grzybni (kokony leża pękają jedwabiem). Makiety 5 poziomów (0 obecny, 1 cieniowanie, 2 faktura, 3 „jak ogień”, 4 maksimum) w `screens/kokony-trucizna/`. `#decyzja` 7.11 na karcie: **poziom 3**.

**Co powstało:**
- Nowy moduł rysunku `tools/poison_sprites.py`; arkusze zapisuje dalej `tools/grove_enemies.py` (pozostałe arkusze Grzybni bajt w bajt bez zmian).
- **Purchawka** (`puffball.png`, te same 8 klatek i czasy): gruszkowata skórka z łuskami i brodawkami w 7 tonach, grzybnia rozchodząca się po podłodze, obłoczek z poru; w telegrafie szwy i por jarzą się jadem; pęknięcie to słup zarodników z kłębem i krople; skórka zostaje rozdarta, z resztkami jadu.
- **Chmura** (`poison-cloud.png`): kłęby ze światłem z lewej-góry, jaśniejszy toksyczny wyrzut w pierwszych klatkach, smugi, zarodniki i pękające bąble, miękki brzeg gazu (Bayer 4×4 — dozwolony dla substancji amorficznych, STYLEGUIDE §5). Krycie 0,6 → 0,75. **Zasięg bez zmian:** rysunek = hitbox 14 → 30 px (test).
- **Wyrzut zarodników** (`spore-burst.png`, 5 klatek): błysk i pierścień kropel lecący od razu do brzegu zasięgu (r 30) — jak kula ognia pokazuje, dokąd sięgnie trucizna.
- **Skażona posadzka** (`poison-stain.png`): plama dokładnie w zasięgu trucizny pod chmurą (warstwa śladów walki); narasta 0,3 s, trzyma się, póki wisi chmura, potem schnie 1,2 s (czysta funkcja `poisonStainAlpha` w `systems/Puffballs.ts`, liczby w `PUFFBALL_VISUALS` w `spriteConfig`). Posadzka tylko wygląda — truje wyłącznie chmura.
- Popielniczki palarni bez zmian (własny arkusz dymu, bez wyrzutu i posadzki).

**Testy:** `tests/systems/puffballs.test.ts` — ostatnia klatka wyrzutu i posadzka sięgają maxRadius ±3 px, krycie posadzki w czasie; dotychczasowy test zgodności chmury z hitboxem przechodzi. `npm run build` (2726 testów) zielony.

**Weryfikacja:** Chromium (dev, `?hero=archer&seed=3&floor=2`): bohater przy purchawce → telegraf, wyrzut, chmura, schnięcie; bez błędów w konsoli. Zrzuty: `screens/kokony-trucizna/krok173/`.

**Do oceny:** krycie chmury 0,75 (czy nie zasłania wrogów w środku), widoczność posadzki w Mroku.

## Krok 174 — Więcej HP Brudnej Wiedźmy: finał runu nie lżejszy od sprzątaczek `#decyzja` `#balans` `#brudna-wiedzma`

**Skąd:** ponowny przegląd balansu (7.11) po krokach 155–173. Od kroku 169 run kończy się na Wiedźmie (piętro 7), a od kroku 154 sprzątaczki na piętrze 6 mają trzy fazy: ok. 312 + 858 + 312 ≈ 1480 HP do zbicia. Wiedźma miała 860 bazowo, czyli ok. 1170 na piętrze 7 — finał był lżejszy od przedostatniego piętra. Właściciel: „tak” na propozycję podbicia.

**Zmiana:** `DIRTY_WITCH.maxHp` 860 → **1050** (ok. 1430 na piętrze 7, ok. 97% sprzątaczek; Wiedźma lata i ma dwie fazy, więc na jedno HP jest trudniejsza). Sprzątaczek nie osłabiałem (zasada „nie łagodź trudności”). W co-opie mnożnik ×1,7 jak dla wszystkich bossów.

**Przegląd bohaterów (bez zmian w kodzie):** po ukryciu Czarodziejki (krok 167) zostali barbarzyńca (100 HP, ok. 48/s łukiem w kilku wrogów, korzysta na mniejszym odrzucie z kroku 161) i łucznik (85 HP, ok. 37/s + salwa ok. 12/s, dystans i totem-wabik). Barbarzyńca ok. 25% silniejszy, łucznik bezpieczniejszy — podział do potwierdzenia w testach.

**Testy:** `bossDuetArrival.test` — Wiedźma na piętrze 7 ma co najmniej 95% HP trzech faz sprzątaczek (i dalej najwyżej 4/3 w drugą stronę). `npm run build` OK.

**Do oceny właściciela:** długość walki z Wiedźmą (Czarodziejka i łucznik — zwłaszcza w locie).

## Krok 175 — Nawała: fale stworków w pokojach, lżejsi bossowie ze świtą w tłumie `#decyzja` `#balans` `#feel` `#nawala`

**Decyzja właściciela (7.11):** po wdrożeniu uwag testera — „przejdźmy do kolejnych etapów” planu z kroku 143 (dokument „TOP DOWN — czym ma być gra”). Etapy dopasowane do stanu po krokach 161–174: piętra są już stałe i liniowe (krok 168), run kończy się po piętrze 7 (169), ciosy barbarzyńcy są cięższe (171).

**Etap 1 — nawała (natłok mobów):**
- Pierwsze wejście bohatera w głąb zwykłego pokoju (kafel od muru — próg drzwi nie budzi) budzi fale stworków biomu — tych samych, które wypluwa gniazdo biomu (czerw, pajęczak, zarodnik, pełzająca dłoń, diablik, smużka dymu). Każdy wychodzi ze znacznika na podłodze (0,6 s) z dala od bohaterów i wykluwa się 0,4 s.
- Pokoje z nawałą: piętro 1 — ok. połowa (nauka), piętro 2 — 80%, dalej każdy zwykły pokój. Fale: 1 na piętrze 1, 2 na piętrach 2–4, 3 od piętra 5. Fala: 4 stworki + 0,5 na piętro (maks. 8); co-op +2. Następna fala, gdy z poprzednich żyją najwyżej 2, albo po 7 s.
- Stworki bez łupu i bez ładowania ultimate (jak czerwie gniazd). Sufit 22 żywych wrogów na piętrze — nadmiar fali przepada (wydajność telefonu).
- **HP wrogów +8% na piętro (było 15%)** — trudność daje liczba. Stworek pada od 1 ciosu barbarzyńcy na piętrze 1 i od 2 na piętrze 7 (test).
- Liczby: `config/hordeConfig.ts`; czysto: `systems/Horde.ts` (`planHordeRooms`, `HordeRoomState`, `hordeMinionVariant`, `hordeRoomForSpawn`); Phaser: `combat/HordeManager.ts`, `EnemyManager.spawnSwarmling` (stworki liczą się jak czerwie w `isBroodling`). Własny strumień RNG (`HORDE_SEED_SALT`).

**Etap 2 — zero błąkania:** układ liniowy i ikonki pokojów zrobione w krokach 163 i 168; dochodzi napis **„Droga wolna”**, gdy ostatnia fala pokoju padnie i w pokoju nie ma już wrogów.

**Etap 3 — boss to finał, nie ściana:**
- Ciosy bossów ×0,8 (`BOSS_SCALING.damageMultiplier`, liczone w `scaleBossForFloor`). HP bossów bez zmian (kroki 145, 174).
- Każdy pomocnik świty wychodzi z 3 stworkami nawały (`RetinueDefinition.swarm`, `BossFight` → `spawnSwarm`).
- Trwałe plamy krócej: grzybnia Króla Pająków 14 → 6 s, ślad Pożeracza 6,5 → 5 s (we wściekłości 9 → 6,5 s).

**Testy:** `tests/systems/horde.test.ts` (plan pokojów i szanse, wielkość fal i co-op, próg drzwi, rytm fal, sufit, stworek w każdym biomie, ciosy do zabicia stworka). `npm run build` zielony.

**Weryfikacja:** Chromium (dev, `?hero=barbarian&seed=4&floor=3`): wejście do pokoju → 5 pełzających dłoni ze znaczników, wybicie fali → od razu druga, wybicie drugiej → nawała skończona; bez błędów w konsoli. `npm run smoke -- --floors 7 --seeds 1` (3 bohaterów) i `--coop --floors 3` bez błędów.

**Do oceny właściciela:** liczebność i tempo fal, czy stworki nie są za słabe po zmianie HP, czy „Droga wolna” pomaga, siła bossów po ×0,8.

## Krok 176 — Szczegółowy obrys płonących plam `#ocena` `#ogien`

**Uwaga właściciela (7.11.2026):** „potrzebujemy bardziej szczegółowego i wyraźnego obramowania, dopasowanego do poziomu szczegółowości, jaki ostatnio wprowadzamy”. Przyjęto, że chodzi o brzeg płonących plam na podłodze (wątek kroku 114): płomienie z generatora (krok 144) i trucizna (krok 173) są w pikselach, a brzeg plamy był gładką kreską 2 px rysowaną `arc`, rozmytą zwłaszcza na jasnej posadzce.

**Co powstało:**
- **Czysta logika** `systems/FirePatchRim.ts` (`rimPixels`): piksele obrysu sumy kół — smuga ma jeden obrys, każdy piksel należy do jednej plamy (bez podwójnego ADD). Piksel liczony po środku: pas żaru w kole, skorupa tuż za nim.
- **Wygląd** (`FirePatchRenderer.drawRim`, liczby w `FIRE_PATCH_VISUAL.rim`):
  - ciemna **skorupa** wypalonej posadzki 1 px tuż za brzegiem (jak ciemny obrys telegrafów — styk to dokładny zasięg parzenia), czytelna także na jasnej posadzce;
  - **pas węgli** 2 px w samym brzegu: zewnętrzny piksel w ciemniejszej rampie, wewnętrzny w jaśniejszej, każdy węgiel mieni się skokowo we własnej fazie (co 2 klatki ognia);
  - **poświata żaru** 4 px w głąb, rozproszona Bayerem (gęsta przy brzegu, pojedyncze piksele dalej);
  - zapłon: węgle białożółte; dogasanie: pas miga skokowo jak wcześniej, poświata gaśnie.
- Stara kreska `arc` (`edge`, `outlineSegments`, `exposedArcs` w plamach) usunięta. Zasięg, obrażenia i czasy plam bez zmian.
- **Testy:** `tests/systems/firePatchRim.test.ts` — żar w kole i skorupa za brzegiem (±1 px), ciągłość brzegu we wszystkich kierunkach, jeden obrys smugi bez podwójnych pikseli, poświata rzednie w głąb, Bayer dla ujemnych współrzędnych. `npm run build` (2749 testów) zielony.
- **Przeglądarka (Chromium, dev, `?seed=3&floor=4|6`):** plamy r 9/22/30 i smugi na bazalcie Piekła i na jasnej posadzce Lustrzanej komnaty, bez błędów w konsoli. Zrzuty przed/po: `screens/krok176-obrys-ognia/`.

**Do oceny:** grubość pasa węgli (2 px) i skorupy (1 px), gęstość poświaty, tempo mienienia się węgli.

## Krok 177 — Stos płomieni i łoże żaru zamiast kreski u podstawy `#ocena` `#ogien`

**Ocena właściciela po kroku 176 (7.11.2026):** „idziemy w dobrym kierunku”, ale przy obszerniejszych płomieniach zamiast kilku małych ma być jeden większy „stos”, a proste, generyczne kreski u podstawy płomieni trzeba zastąpić głębią.

**Co powstało:**
- **Generator** `tools/fire_sprites.py`:
  - mały płomień (`fire-flame.png`, bez zmiany wymiarów) stoi na **łożu żaru** — poszarpany owal węgli w rzucie z góry (ciemny pierścień, z przodu okopcony, w środku żarzące się punkty) zamiast poziomej kreski; dwa najniższe wiersze płomienia są węższe, z ciemnym brzegiem i gorącym korzeniem, więc płomień wyrasta z żaru;
  - nowy **duży płomień** `fire-flame-big.png` (komórka 32×40, te same klatki: zapłon, pętla, gaśnięcie): wysoki środkowy język i dwa boczne w innych fazach migotania na wspólnym, większym łożu żaru — jedna sylwetka.
- **Stos** (`flamePlan` w `systems/FireBurst.ts`, `FIRE_FX.stack`): od promienia 14 px każde 3 małe płomienie (zaokrąglając, co najmniej 1) stają się jednym dużym. Płonąca plama (kałuża smoły r 22, plama po elicie r 30) ma jeden duży stos na środku; smugi (r 9) zostają przy małych. Tak samo płomienie zostające po szerokich wybuchach (np. 6 małych → 2 duże).
- `FirePatchRenderer`: drobne języki z pikseli tylko w małych plamach (w szerokiej jest stos), bez płaskiej belki u ich podstawy.
- Pula płomieni wspólna dla obu arkuszy (stopa ustawiana z arkusza), limity bez zmian. Zasięgi i obrażenia bez zmian.
- **Testy:** `flamePlan` w `tests/systems/fireBurst.test.ts`, nowy arkusz w `tests/assets/fire.test.ts`. `npm run build` (2753 testy) zielony.
- **Przeglądarka (Chromium, dev, `?seed=3&floor=4`):** smugi, kałuża i plama po elicie na bazalcie Piekła, bez błędów. Zrzuty: `screens/krok177-stos-plomieni/`.

**Do oceny:** wysokość dużego stosu, czy boczne języki są dość widoczne, od jakiego promienia łączyć płomienie (14 px).

## Krok 178 — Kursor-broń dla każdego bohatera `#decyzja`

**Pomysł właściciela (7.11):** „zróbmy dla każdego bohatera inny kursor” — łucznik mały łuk, barbarzyńca mieczyk.

**Co powstało:** w trakcie gry kursor to broń bohatera: barbarzyńca — mieczyk, łucznik — mały łuk z nałożoną strzałą (oba celują czubkiem w lewym górnym rogu, jak strzałka systemu). Czarodziejka (ukryta) i ekrany poza grą (menu, wybór bohatera, wyniki) zostają przy celowniku z kroku 172. W co-opie kursor należy do bohatera P1, który gra myszą.

**Jak:** generator `tools/cursor_sprites.py` rysuje teraz trzy kursory (siatki ASCII, gorące punkty w `HOTSPOTS`); `config/cursorConfig.ts` (`GameCursor`, `HERO_CURSOR`, gorące punkty w px); `input/gameCursor.ts` dokłada reguły CSS `#game[data-cursor=…] canvas`, a `GameScene` ustawia atrybut na starcie piętra i zdejmuje go przy wyjściu ze sceny. Dalej sam CSS — zero kosztu co klatkę.

**Testy:** `tests/input/gameCursor.test.ts` (reguły bohaterów, przypisanie broni, wszystkie obrazki istnieją).

**Weryfikacja:** `npm run build`; w Chromium menu ma celownik, `?hero=archer` — łuk, `?hero=barbarian` — mieczyk (obliczony styl płótna), bez błędów strony.

## Krok 179 — Podpowiedź „Enter — zapisz” na slocie pauzy `#ocena` `#zapis`

**Uwaga właściciela (7.11.2026):** „nie można zapisać na tym samym slocie, a chciałem nadpisać stan gry”.

**Diagnoza:** nadpisanie działa (Enter, pad A, klawisze 1–3 na pauzie), ale od kroku 161 spacja na slocie celowo nic nie robi (żeby nie nadpisać zapisu przez przypadek), a gra o tym milczała. Druga rzecz, która może mylić: zapis to zawsze stan z wejścia na piętro, więc ponowny zapis na tym samym piętrze daje te same złoto i przedmioty — zmienia się tylko godzina.

**Co powstało:** spacja na slocie w pauzie pokazuje w pasku stanu „Enter — zapisz (nadpisuje slot)” (`SAVE_TEXT.slotNeedsEnter`). Zachowanie zapisu bez zmian.

**Testy:** `npm run build` (2757 testów) zielony; bez zrzutów (drobna zmiana tekstu).

## Krok 180 — Czarodziejka wraca jako najbardziej złożona klasa `#decyzja` `#czarodziejka` `#balans`

**Decyzja właściciela (7.11):** „całkowita cofka” decyzji z kroku 167 — Czarodziejka wraca jako trzecia klasa z puli trzech archetypów: barbarzyńca = siła, łucznik = dystans i bezpieczeństwo, Czarodziejka = najbardziej złożona i wymagająca. Rdzeń zostaje: ciągły promień i chodzenie na spowolnieniu. Złożoność ma iść z modyfikowania promienia przez przedmioty.

**Co powstało:**
- `HIDDEN_HEROES` puste — Czarodziejka znów na ekranie wyboru (środkowa karta, hasło „Najtrudniejsza: promień i kule”) i w co-opie; `?hero=sorceress` działał cały czas.
- Kursor: kostur z kryształem w barwach promienia (`tools/cursor_sprites.py` → `wand`, `GameCursor.Wand`).
- **Promień chłonie przedmioty** (dotąd brał tylko kule, więc z przedmiotami słabł względem reszty): Ostrze dokłada połowę premii do tyknięcia (+3 → +2/tyknięcie, ok. +10/s, przebija), Rękawice i Rozpęd skracają odstęp tyknięć (`applySorceryModifiers`). Co 3. tyknięcie (0,6 s) to **impuls**: niesie statusy przedmiotów (ogień, lód i Zamrożenie), leczy Wampirzym kłem i liczy się jako atak główny — Rozpęd i Fala ostrza działają już przy promieniu (punkt z przeglądu buildu po kroku 151). Bez ogłuszenia i paraliżu (0,9 s co 0,6 s = trwały paraliż) — ogłusza dalej kula.
- HP 75 → 80 (promień ją spowalnia, więc obrywa częściej niż łucznik).

**Balans (z liczb, bez bota):** bez przedmiotów ok. 46/s (3 s promienia po 50/s + kule w blokadzie) wobec ok. 48/s barbarzyńcy i ok. 37+12/s łucznika; promień przebija, więc na nawałę (krok 175) działa jak AoE. Przewaga rośnie z przedmiotami, bo dotąd żaden nie wzmacniał promienia. Liczby w `heroConfig.ts` (`bladeDamageFraction`, `pulseEveryTicks`).

**Testy:** `tests/systems/sorcery.test.ts` (Ostrze, Rękawice, impuls, statusy bez ogłuszenia), `heroSelect` (trzy klasy po kolei, 80 HP), `gameCursor` (kostur). `npm run build` — 2761 testów zielone; `npm run smoke -- --floors 2 --seeds 1` OK dla trzech bohaterów. Zrzut ekranu wyboru: `/mnt/project-files/screens/krok180-wybor-czarodziejka.png`.

**Czeka na ocenę właściciela:** siła promienia z przedmiotami, czy impuls co 0,6 s jest czytelny, wygląd kostura. Większe przeróbki umiejętności — najpierw propozycja.

## Krok 181 — Wyrwa, teleport Czarodziejki i barwy klas `#decyzja` `#czarodziejka` `#balans`

**Prośba właściciela (7.11):** PPM Czarodziejki jako potężna fala energii rosnąca wykładniczo (inspiracja: fale energii z anime), dash jako natychmiastowy teleport, dopasowane kolory; barwy podstawowych klas wg teorii kolorów i udziału w wyborach. Nazwa i wygląd własne, w lore postapo TOP DOWN.

**Co powstało:**
- **Wyrwa (PPM):** promień dalej spowalnia ją w marszu, ale przez 3 s obrażenia tyknięcia rosną ×1 → ×4, a szerokość ×1 → ×3, wykładniczo (`beamGrowth` = max^postęp, `BeamConfig.growth`). Start 6 na tick (30/s), koniec 24 (120/s); średnio ×2,16. Kula energii u kryształu i na końcu. Ostrze 0,5 → 0,34 premii (+1 na tyknięcie, bo też rośnie ×4). Dash i puszczenie przerywają narastanie.
- **Teleport (dash):** 77 px w 70 ms (`dash.blink`): postać znika, fioletowy pierścień zapada się w miejscu startu i przybycia. To szybki ruch fizyczny, a nie przeskok, żeby nie przenikać murów; nietykalność jak w dashu, przedmioty dasha działają.
- **Barwy klas** (`config/heroColorConfig.ts`, `systems/HeroColors.ts`): triada odcieni co 120° — bursztyn barbarzyńcy (38°), zieleń łucznika (158°), fiolet Czarodziejki (278°). Rola z reguły 60-30-10 wg udziału w tablicach wyników (7.11: barbarzyńca 15/29 = 52% → dominanta, przygaszona; Czarodziejka 34% → uzupełniająca; łucznik 14% → akcent, najbardziej nasycony). Na kartach wyboru ramka i imię w barwie klasy (co-op — imię). Liczniki do odświeżenia w `HERO_PICK_COUNTS`.
- **Czarodziejka w fiolecie:** sukienka i kryształ (`tools/sorceress_sprites.py`), kula, rozprysk, fala, Supernowa, pasek promienia w HUD i kursor-kostur (`SORCERY_COLORS`).

**Testy:** `tests/systems/heroColors.test.ts` (HSL, role 60-30-10, triada), `sorcery.test.ts` (wzrost wykładniczy, postęp w `BeamChannel`, teleport tylko u niej), paleta sprite'a w `tests/assets/sorceress.test.ts`. `npm run build` — 2771 testów; `npm run smoke -- --floors 2 --seeds 1` OK. Zrzuty: `/mnt/project-files/screens/krok181-wyrwa/`.

**Czeka na ocenę właściciela:** siła Wyrwy na końcu (×4), czy teleport 77 px nie jest za krótki, barwy barbarzyńcy i łucznika na sprite'ach (na razie tylko karty — sprite barbarzyńcy jest od właściciela).

## Krok 182 — Palacz: nowy boss Piekła i kotłownia zamiast Kata Otchłani `#decyzja` `#pieklo` `#palacz` `#lore`

**Skąd:** prośba właściciela (10.11): „przebuduj całkowicie bossa tarczownika i jego arenę. Zostawiam Tobie pełną dowolność, ma być zachowany klimat piętra i spójność z fabułą”.

**Fabuła:** Piekło to kotłownia wieży. W jej piecach płoną zmarli z Cmentarzyska (piętro 3), żeby ostatni żywi wyżej (mieszkanie gracza, piętro 5) mieli ciepło. Palacz pilnuje ognia, a kultyści popiołu mu służą. Ruina maleje z wysokością: tu maszyneria wieży jeszcze działa.

**Boss — Palacz, „Ten, który grzeje ostatnich”** (`STOKER` w `config/bossConfig.ts`, `BossId.Stoker`): olbrzym w okopconym fartuchu i goglach spawalniczych, z piecem na plecach, drzwiczkami pieca w lewej ręce (tarcza) i szuflą w prawej.
- **Drzwiczki pieca zamiast odbijającej tarczy:** pociski i promień z przodu wtapiają się w żeliwo (bez odbić, na które skarżył się właściciel), ciosy wręcz zadają połowę. Każde trafienie w drzwiczki je rozgrzewa (`guard` 130); łuk tarczy przechodzi z żelaza w żar. Rozgrzane do czerwoności odskakują: „Przegrzanie!” — piec bucha trzema smugami żaru przed Palaczem (0,65 s telegrafu), a on stoi 2,2 s z otwartymi drzwiczkami (3,8 s bez tarczy). Kto uskoczy z ognia, ma pełne okno na combo. Bić w tarczę to teraz plan, a nie błąd; obchodzenie dalej działa.
- **Wzór (losowa kolejność):** zamach szuflą (dwa cięcia, drugie dalej), szufla żaru (3 bryły łukiem, pierwsza tam, dokąd biegniesz), ruszt, buchnięcie pieca na plecach (dookoła — kara za stanie za plecami). Bez haka, skoku i pierścienia ognia Kata.
- **Wściekłość (50% HP, „Przeciąg w piecu!”):** ruszt pali oba zestawy rzędów po kolei, krótsze telegrafy i przerwy. Świta: kultyści popiołu (co 16 s, we wściekłości co 11 s).
- **Okrzyki:** „Ktoś musi grzać tych na górze!”, „Z Cmentarzyska też się pali…”, „Ruszt!”, „Łap żar!”, „Do pieca!”.

**Arena — kotłownia** (`dungeon/GratePlanner.ts`, `combat/BossFight.ts`):
- poziome pasy rusztów w posadzce co 3 rzędy, z kaflem wolnej posadzki przy bocznych murach, bez środkowego rzędu (start bossa, schody) i bez kafli przy wejściu. Rzędy na przemian w dwóch zestawach;
- atak **Ruszt** (`BossAttackKind.Grate`, `ai/stokerAttacks.ts`): kafle zestawu jaśnieją przez 1,1 s, potem buchają płomieniami (16 obrażeń). Zestawy zmieniają się co atak. Kamienne pasy między rusztami są bezpieczne;
- w północnym murze paszcza wielkiego pieca (migocze), paleniska Kata zniknęły z areny.

**Grafika:** generator `tools/stoker_sprites.py` — boss 96×96 w 8 kierunkach (chód, zamach, rzut, ruszt, buchnięcie), ruszt 32×32 (tlenie, ostrzeżenie, płomienie), bryła żaru, paszcza pieca 96×64.

**Relikwia piętra 4:** „Topór Kata” to teraz **Pogrzebacz Palacza** (to samo id i działanie, nowa nazwa i ikona w `tools/loot_sprites.py`). Nowego przedmiotu nie dodano.

**Kat Otchłani** zostaje w kodzie poza wspinaczką, jak Strażnik Bram.

**Testy:** `tests/ai/Stoker.test.ts` (miejsce we wspinaczce, ruszt, zmiana zestawów, wściekłość, przegrzanie, układ rusztów na 20 arenach piętra 4); poprawione `GateWarden` i `towerLoop`. `npm run build`: 2791 testów, build OK.

**Weryfikacja w przeglądarce** (`?floor=4&boss=1&seed=7`, barbarzyńca, łucznik, Czarodziejka z promieniem): plansza „Palacz — Ten, który grzeje ostatnich”, ruszty buchają pasami, strzały i promień rozgrzewają drzwiczki aż do przegrzania, paszcza pieca w murze, bez błędów w konsoli. Zrzuty: `screens/krok182-palacz/`.

**Do oceny:** wytrzymałość drzwiczek (130), długość okna po przegrzaniu, tempo rusztów, czy pasy nie są za gęste na wąskiej arenie.

## Krok 182a — Kotłownia Palacza: stoły do krojenia, węgiel i łańcuchy `#ocena` `#palacz` `#pieklo`

**Skąd:** ocena właściciela (10.11): „testowałem na czarce, jest ok. Dołóż jeszcze jakieś detale w stylu stołów do krojenia oraz sterty węgli, jakieś łańcuchy z kajdanami przy ścianach”.

**Zrobione:**
- **Generator:** `tools/stoker_sprites.py` → `stoker-props.png` (komórka 64×48): dwa stoły do krojenia (krew i tasak; hak i kości), sterta węgla z tlącymi się bryłami i wbitą szuflą, łańcuch z kajdanami.
- **Rozstawienie:** `planStokerProps` w `dungeon/GratePlanner.ts`, liczby w `STOKER.arenaGrates.props`.
  - Sterty węgla (do 3): przy paszczy pieca, potem w dolnych narożnikach.
  - Stoły (do 4): na kamiennych pasach między rusztami, przy bocznych murach, od dołu areny. Dwa stoły nie stoją w sąsiednich rzędach.
  - Łańcuchy: co 2 kafle na licu północnego muru, z dala od paszczy.
  - Nic nie stoi na rusztach ani bliżej niż 2 kafle od wejścia.
- Rekwizyty są tylko wyglądem, bez kolizji, więc linia wzroku i ruch się nie zmieniają.

**Testy:** w `tests/ai/Stoker.test.ts` nowy test rozstawienia na 20 arenach (wolna posadzka, z dala od rusztów i wejścia, łańcuchy na murze). `npm run build`: 2794 testy. Smoke 1–5 bez błędów. Zrzuty: `screens/krok182-palacz/8–10`.

## Krok 183 — Trzy wersje zasadzki: Butla dżina, Uciekinier i Zaduch `#decyzja` `#zasadzka` `#zaduch`

**Skąd:** projekt właściciela (10.11), uwaga wszystkich testerów: „każdy encounter rozgrywa się tak samo — przedmiot na środku, duchy w tych samych miejscach, zawsze 3 fale”.

**Zrobione:**
- **Losowanie:** zasadzka losuje z seeda piętra jedną z trzech wersji, po równo (`AMBUSH_VARIANTS.weights`). Przynęta leży w losowym miejscu pokoju: co najmniej 1 kafel od ściany i ponad 2 kafle od wejść (`pickBaitTile`). Szyki fal losowane jak w kroku 164.
- **1. Butla dżina (`Storm`):** te same scenariusze, ale każda fala o 1 upiora liczniejsza. Fale idą kaskadowo: następna rusza po 1,4 s albo od razu po wybiciu poprzedniej (`AmbushState` z `cascadeMs`). Upiory wylatują z przynęty jeden po drugim (co 90 ms), smugą na swoje miejsce.
- **2. Uciekinier (`Flight`):** zamiast łupu leży ikona przedmiotu. Gdy gracz wejdzie w głąb pokoju, przedmiot lśni 1,5 s, potem odlatuje drogą po korytarzach do bossa (170 px/s, świeci nad mrokiem). Boss dostaje statystykę przedmiotu (`BossFight.empower`, `systems/BossEmpower.ts`):
  - Serce, Wampirzy kieł → +30% życia;
  - Buty, Klepsydra, Burzowy pęd, Kołczan → +20% szybkości i krótsze przerwy między atakami;
  - broń (Ostrze, Rękawice, przedmioty z efektem) → +25% obrażeń wszystkich ataków.
  - Nagroda: po bossie wypada ten przedmiot dodatkowo i 30 złota (obok zwykłej karty za bossa). Duet bossów — wzmacnia obu. Gdy boss już padł, przedmiot spada na arenę. Bez drogi do areny ta wersja nie wypada.
- **3. Zaduch (`Haunt`):** kraty, mocny mrok (krąg światła 26/92 px, 95% ciemności), błysk i splątanie — bohater spowolniony o 40%, dopóki nie wynurzy się wielki duch.
  - 4 salwy (2, 3, 3, 4 strzały co 1,9 s): upiory majaczą na brzegu kręgu światła 1,2 s, potem startują po kolei jako eteryczne strzały (210 px/s) przez miejsce bohatera. W locie pękają od jednego trafienia; trafienie bohatera: 6 obrażeń (rośnie jak u upiorów) i krótkie spowolnienie.
  - Po salwach eteryczna wstęga prowadzi do najdalszego rogu, gdzie wynurza się **Zaduch** — wielki duch (`EnemyVariant.GreatGhost`, 240 HP, wolny, przenika rzadziej, chwyt 9 obrażeń); co 3,2 s wypuszcza 2 strzały. Po jego śmierci kraty się podnoszą.
  - Wygląd — własny projekt w klimacie wieży po katastrofie: napęczniały kłąb smogu z szybu wentylacyjnego w pękniętej masce gazowej (dwa zielone szkła, jedno pęknięte, puszka filtra), zamiast rąk urwane kable z miedzianymi końcówkami, tren dymu. Generator `tools/great_ghost_sprites.py` (komórka 96×96, unoszenie i chwyt kablami).
- **Silnik:** `Enemy.dart()` (lot strzały, cielesna w locie), `EnemyManager.dismiss()` (zniknięcie bez łupu), `BossEncounter.empower()`.
- **Test ręczny:** `?ambush=storm|flight|haunt` wymusza zasadzkę i wersję na każdym piętrze (run testowy, bez tablicy).

**Testy:** `tests/systems/ambushVariants.test.ts` — losowanie i wykluczenie Uciekiniera, miejsce przynęty, kaskada fal, wzmocnienia bossa, droga lotu, przebieg Zaduchu, geometria strzał, arkusz wielkiego ducha. `npm run build`: 2808 testów. Przeglądarka: wszystkie trzy wersje przechodzą do końca (kaskada do 21 wrogów naraz, boss 493 → 641 HP po Sercu i drop przedmiotu, Zaduch czyści się po śmierci wielkiego ducha). Smoke 1–3.

## Krok 183a — Duszki z ektoplazmy i przegląd błędów zasadzek `#ocena` `#zasadzka` `#zaduch`

**Skąd:** ocena właściciela (10.11): „sprawdź, czy nie produkuje to bugów, i popraw warstwę wizualną. Duchy nie potrzebują rąk — niech będą jak kreskówkowe duszki i te z chrupek; niech bije od nich ektoplazma, niech będą żywe jak lampki w grzybowym biomie”.

**Zrobione:**
- **Upiór bez rąk** (`tools/ghost_sprites.py`): okrągła głowa z dużymi oczami i buzią „o”, ciało-łza zwężające się w falujący, zawijany ogon; miętowo-turkusowa ektoplazma z kapiącymi kroplami. Chwyt to teraz zryw z szeroko otwartą buzią.
- **Zaduch bez rąk** (`tools/great_ghost_sprites.py`): zamiast kabli guzy smogu przy masce i kapiąca zielona ektoplazma; przy chwycie cały kłąb z maską rzuca się naprzód.
- **Ektoplazma** (`effects/Ectoplasm.ts`, `ECTOPLASM_VISUAL`): każdy duch (wróg z przenikaniem) ma miękką poświatę ADD, która oddycha co 1,4 s jak lampki Grzybni, i kropelki kapiące z ciała. Gaśnie przy przenikaniu, znika razem z duchem. Kolor śmierci upiora i smug zasadzki dopasowany do ektoplazmy.
- **Przegląd błędów:** wszystkie trzy wersje przeszły do końca w przeglądarce solo i w co-opie (barbarzyńca, łucznik, Czarodziejka; Zaduch z partnerem, Uciekinier z partnerem), bez błędów w konsoli. Logika bez zmian — nie znalazłem błędu do poprawy.

**Testy:** `npm run build`, smoke 1–3.

## Krok 184 — Pożeracz jako kula z ciał: szarpany chód i chwyt kończynami `#decyzja` `#grzybowy-pozeracz` `#cmentarzysko`

**Prośba właściciela (10.11):** „poprawiony model pożeracza — kula złożona z ludzi, których zjadł, z ich kończyn; rusza się nienaturalnie, ale bardzo szybko, gryzie, chwyta kończynami i wciąga w paszczę; kokony z ludźmi zostają — konsumuje je, by odnawiać HP i zwiększać szybkość ruchu”.

**Co powstało**
- **Model** (`tools/devourer_sprites.py`, ten sam układ arkusza + kolumny 24–27): kula zlepiona z bladych ciał (tułowie, głowy-kółka z zamkniętymi oczami, ciała wystające poza obrys — sylwetka nierówna), spleciona grzybnią z kapeluszami i krostami soku (klimat Cmentarzyska/Grzybni), z wielką paszczą z zębami z przodu i ośmioma kończynami wygiętymi „w złą stronę”. Stylizacja geometryczna, bez dosłownej makabry (prawie bez krwi). Animacje: szuranie (kula się toczy i pulsuje, kończyny na przemian sięgają), kąsanie, uczta, zamach kończynami, wyrzut zarodników, skok (spłaszczenie i wydłużenie kuli) i nowy **chwyt** (`grab`). Nowy arkusz `devourer-hand.png` 24×24 — dłoń w locie (otwarta / zaciśnięta). Kokony, ślad grzybów, strąki i dekoracje bez zmian.
- **Szarpany chód** (`LurchDefinition`, czysty `systems/BossLurch.ts`, `BossBrain.walk`): cykl 0,52 s — zryw ×1,5 przez 60%, zamarcie ×0,25 przez 40%, kierunek chwieje się ±28° na przemian. Chód 88 → 104, sprint 178 → 190 px/s: w zrywie sprint to ok. 285 px/s (szybciej od gracza), średnio ok. 190 — z dashem da się uciec, ale nie odpocząć.
- **Chwyt kończynami** (`hook` z wyglądem `limbs`, poza wzorem, gdy gracz stoi 110–230 px): po telegrafie linia stref; z kuli wystrzela ręka (blade ramię z łokciem rysowane w `BossFight`), trafiony gracz ląduje przed paszczą („Chwyt!”), zaciśnięta dłoń wraca, a po 0,42 s ugryzienie (16 obr.) **leczy Pożeracza o 14** (`followUp.healOnHit`, nowe pole). Unik: dash w bok z linii.
- **Kokony** — bez zmian w mechanice: uczta leczy (40) i daje stos szybszego chodu (+10%) i mocniejszych ciosów, do 4 stosów.

**Testy:** `tests/ai/FungalDevourer.test.ts` — szarpany chód (zryw szybszy od gracza, średnio wolniej), chwianie kierunku, pulsowanie prędkości w mózgu, plan chwytu (wciąganie, leczenie ugryzieniem, ręka i powrót), chwyt tylko z dystansu, skalowanie piętra; dwa stare testy dostały gracza poza zasięgiem chwytu.

**Weryfikacja:** `npm run build` (2818 testów); w przeglądarce `?floor=3&boss=1` — chwyt z napisem „Chwyt!”, uczta „+40”, kula w ruchu (`/mnt/project-files/screens/krok184-pozeracz/`).

**Czeka na ocenę właściciela:** wygląd kuli (placeholder z generatora), tempo zrywów, siła i częstotliwość chwytu (co 5,2 s), czy leczenie z ugryzienia nie przedłuża walki za bardzo.

## Krok 184a — Wampirze kły Pożeracza `#ocena` `#grzybowy-pozeracz`

**Ocena właściciela (10.11):** „zrób większe, bardziej wampirze zęby, by nadać głębi”.

**Zrobione** (`tools/devourer_sprites.py`, `draw_mouth` i `fang`): paszcza większa (szerokość 7 + 1,4k, wysokość 1,6 + 1,9k). Z przedniej wargi wyrastają dwa długie kły, a z tylnej dwa krótsze; szpice sięgają w głąb gardzieli. Między kłami są krótsze kliny, a kąciki zostają wolne, żeby kły się odcinały. Głębię dają drugi, ciemniejszy pierścień zębów w środku i gardziel ciemniejąca stopniowo do czerni. Zamknięta paszcza też pokazuje kły na krzyż przez szczelinę.

**Weryfikacja:** `npm run build` (2819 testów), podgląd arkusza i walka w przeglądarce (`/mnt/project-files/screens/krok184-pozeracz/5-kly-w-grze.png`, `6-kly-arkusz.png`).

## Krok U1a — Plan upgradu Aktu I i STYLEGUIDE 2.0 `#decyzja` `#upgrade`

**Decyzja właściciela (10.11.2026):** „Wdrażaj jako osobny branch. Zostawiamy dwie wersje.” Gra dla testerów zostaje na `main`, upgrade Aktu I powstaje na gałęzi `upgrade-fable` z własnym podglądem pod `/topdown/upgrade/`.

**Co powstało (sam tekst, bez zmian w kodzie):**
- `docs/UPGRADE.md` — dokument projektowy: dwie wersje gry, kierunek (pixel art + światło i efekty za przełącznikiem jakości), przyjęte ustalenia, etapy U0–U10, zabezpieczenia.
- `docs/STYLEGUIDE.md` §13 „Oprawa 2.0” — co zostaje, poziomy jakości, tryb „mniej błysków”, efekty walki nad mrokiem, poświata tylko dla rzeczy świecących, światło 2.0, kafle, postacie, interfejs, checklista efektu.
- `CLAUDE.md` — zasady pracy na gałęzi `upgrade-fable` i numeracja „Krok U…”.

**Decyzje:** właściciel nie odpowiadał na pytania z audytu pojedynczo; zgodnie z jego zasadą „wybieraj rekomendowane ścieżki” obowiązują rekomendacje (tabela w `docs/UPGRADE.md` §3). Rozgrywkowe nowości (wydarzenia w pokojach, przeklęta skrzynia, przemiana Butów „Rozdeptanie”) wchodzą dopiero w U8 jako propozycje do oceny na podglądzie.

**Numeracja:** kroki na gałęzi to „Krok U<etap><litera>”; numery 185+ zostają dla `main`.

**Weryfikacja:** `npm run build`.

## Krok U0 — Pomiar i podgląd upgradu `#upgrade` `#wydajnosc`

**Zakres (etap U0 z `docs/UPGRADE.md`):** zanim cokolwiek zmienimy w oprawie — punkt odniesienia „przed”, pomiar wydajności i bezpieczny podgląd gałęzi. Gra wygląda i działa jak w kroku 184a.

**Co powstało**
- **Kadry bazowe** — `npm run shots -- --label <nazwa>` (`tools/shots.mjs`): 12 stałych kadrów (7 biomów w pokoju z nawałą, bossowie 1/4/7, HUD z przedmiotami, telefon — emulacja Pixel 7) i arkusz 4×3. `--before <katalog>` składa arkusz porównawczy „przed | po”. Seedy i miejsca stałe; ruch wrogów i efekty `Math.random` różnią się między przebiegami. Arkusz „przed”: `/mnt/project-files/screens/krokU0-kadry-bazowe/arkusz.png`. Wynik w `.shots/` (poza repo).
- **Licznik wydajności `?perf=1`** (`systems/FrameStats.ts` — czyste statystyki z testami, `diagnostics/PerfMeter.ts`, progi w `config/perfConfig.ts`): napis w lewym dolnym rogu — FPS, p95 i najdłuższa klatka, praca gry w klatce (logika + rysowanie w JS), żywi wrogowie, obiekty sceny. Działa też w wersji produkcyjnej, więc mierzy prawdziwy telefon.
- **Profil przy pełnej nawale** — `npm run perf` (`tools/perf.mjs`): budzi nawałę we wszystkich pokojach piętra 7 (sufit 22 wrogów), bohater walczy bez obrażeń, 10 s pomiaru; scenariusze PC solo, co-op i telefon (Pixel 7, procesor ×4 wolniejszy), do porównania „spokój” w pokoju startowym. Wspólne funkcje skryptów: `tools/lib/gameHarness.mjs`.
- **Wdrożenie** (`tools/deploy-pages.mjs`): zwykłe wdrożenie z `main` **zachowuje podkatalogi** wersji testowych z `gh-pages` (`upgrade/`, `coop/` — katalog z własnym `index.html`, którego nie ma w `dist/`); wdrożenie `--subdir` buduje **bez workera** (`VITE_SCORES_URL` pusty — ma pierwszeństwo przed `.env.production`; świadomie: `--with-scores`) i z **własnym przedrostkiem localStorage** (`VITE_STORAGE_PREFIX=<subdir>:`).
- **Osobny magazyn podglądu** (`persistence/scopedStorage.ts`): podgląd pod `/topdown/upgrade/` leży w tym samym pochodzeniu co gra testerów, czyli ma ten sam `localStorage`. Klucze podglądu dostają przedrostek `upgrade:`, więc zapisy, lokalne tablice, ustawienia i dziennik głównej gry zostają nietknięte. W głównej grze przedrostek jest pusty — klucze `tower-crawler.*` bez zmian.
- **Strona „Do oceny”** (`public/do-oceny.html`, na podglądzie `/topdown/upgrade/do-oceny.html`): wszystkie pozycje czekające na ocenę właściciela (33, w grupach), każda z linkiem prosto do miejsca w grze (run testowy), wybór bohatera i ptaszek „ocenione” (pamięta przeglądarka). To teraz jedyna lista „do oceny” — backlog niżej odsyła do niej.
- **Porządek w backlogu**: nowy, krótki backlog (do oceny → strona, otwarte decyzje, do zrobienia wg etapów upgradu, odłożone, odrzucone, uwagi techniczne); dawny backlog w całości w „Archiwum backlogu”.
- `testy.html`: aktualne nazwy bossów (Król Szlamu, Palacz) i kręgi po 7 pięter, link do „Do oceny”.

**Pomiar (10.11.2026, kontener bez GPU — Chromium rysuje programowo i ogranicza się do ok. 30 klatek)**

| Scenariusz (piętro 7) | FPS | klatka p50 / p95 ms | praca gry p50 / p95 ms | wrogów |
|---|---|---|---|---|
| PC, spokój | 33 | 29 / 36 | 1,1 / 1,9 | 6 |
| PC, pełna nawała | 33 | 29 / 39 | 1,6 / 2,4 | 22 |
| Co-op, pełna nawała | 31 | 32 / 38 | 1,6 / 2,4 | 20 |
| Telefon (CPU ×4), spokój | 25 | 39 / 48 | 6,1 / 10,1 | 6 |
| Telefon (CPU ×4), pełna nawała | 26 | 39 / 46 | 5,8 / 8,7 | 22 |

Wnioski: logika i rysowanie w JS kosztują przy pełnej nawale ok. 1,6 ms na klatkę na PC (+0,5 ms względem spokoju), a na emulowanym słabym telefonie 6–9 ms — mieści się w budżecie 16,7 ms klatki 60 FPS z zapasem na efekty U1–U3. Odstęp klatek w kontenerze mierzy programowe rysowanie, nie grę, więc **czas klatki na prawdziwym telefonie trzeba zmierzyć licznikiem `?perf=1`** (pierwsza pozycja na stronie „Do oceny”). Pełne dane: `/mnt/project-files/screens/krokU0-kadry-bazowe/perf-*.json`.

**Testy:** `tests/systems/FrameStats.test.ts` (percentyle, okno klatek, szarpnięcia, błędne pomiary, `?perf=1`), `tests/persistence/scopedStorage.test.ts` (podgląd nie widzi i nie nadpisuje kluczy głównej gry, pusty przedrostek = ten sam magazyn).

**Weryfikacja:** `npm run build`; `npm run shots` i `npm run perf` bez błędów strony; wdrożenie sprawdzone na atrapie repozytorium (podkatalogi `coop/` i `upgrade/` przetrwały zwykłe wdrożenie, w `upgrade/` brak adresu workera); wszystkie linki ze strony „Do oceny” uruchamiają grę; podgląd wdrożony pod `/topdown/upgrade/`.

## Krok U1 — Fundament renderu: jakość obrazu i „mniej błysków” `#upgrade` `#wydajnosc`

**Zakres (etap U1 z `docs/UPGRADE.md`):** jedno miejsce na efekty ekranowe, przełącznik jakości i „mniej błysków”, automat na telefonie, wydzielenie efektów z `GameScene.ts`. Warunek etapu: **„Niska” wygląda jak gra przed upgradem**.

**Co powstało**
- **Jakość obrazu** — czysta warstwa `systems/RenderQuality.ts` (typy w `core/displayTypes.ts`, liczby w `config/renderQualityConfig.ts`): wybór gracza (Automat / Niska / Średnia / Wysoka) + platforma + WebGL → poziom, a poziom + „mniej błysków” → profil efektów (`RenderProfile`: siła drżenia, błyski pełnoekranowe, migotanie świateł, grupy poświaty, mnożnik ozdobnych cząstek). Bez WebGL zawsze Niska. `?gfx=low|medium|high` wymusza poziom na sesję (do kadrów i pomiarów; w menu napis „wymuszona adresem”).
- **Automat:** PC — Wysoka, telefon — **Niska**. Poświata to osobne przejście GPU na każdy świecący obiekt, a kontener bez GPU nie mówi, ile to kosztuje na telefonie (niżej). Telefon podniesiemy po pomiarze `?perf=1&gfx=medium` na prawdziwym urządzeniu — wystarczy zmienić `RENDER_QUALITY_CONFIG.auto.mobile`.
- **Moduł efektów ekranowych** `effects/ScreenFx.ts` (obiekt `screenFx`): wszystkie drżenia kamery (22 miejsca: bossowie, walka, zasadzki, areny, ogień, szlam, ekran startowy…) i błysk pełnoekranowy zasadzki idą przez `screenFx.shake/flash`; „kolejne wstrząsy się nie sumują” to opcja `ifIdle`. Migotanie pochodni, ognia, palenisk i śladu Burzowego pędu czyta `screenFx.flicker`. Poświata `screenFx.glow(obiekt, grupa)` — preFX glow tylko na tym, co świeci (STYLEGUIDE §13.6), włącza się i gaśnie od razu po zmianie w pauzie. Tu dopisują się kolejne etapy (U2: hitstop, błysk trafienia; U3: światło).
- **Co robią poziomy (U1):** Niska — jak przed upgradem (test pilnuje: bez poświaty, cząstki ×1, drżenie i błyski bez zmian). Średnia — poświata płomieni pochodni. Wysoka — także płomienie ognia walki i ×1,5 pyłków w powietrzu (liczba pyłków z chwili wejścia na piętro). Większe efekty przyjdą z U2–U3.
- **„Mniej błysków”** (STYLEGUIDE §13.4), niezależne od jakości: zero drżenia kamery, bez błysku zasadzki i błysku uderzenia na ekranie startowym, pochodnie i ogień świecą stałą jasnością. Zwolnień czasu jeszcze w grze nie ma — hitstop z U2 musi czytać to samo ustawienie.
- **Pauza → „Dźwięk i obraz”**: dwie nowe pozycje — „Jakość: AUTO (WYSOKA)” (← → i Enter przełączają w kółko) i „Mniej błysków: TAK/NIE”. Działają myszą, klawiaturą, padem i dotykiem; na telefonie są (w przeciwieństwie do „Wypełnij okno” i pełnego ekranu). Lista ma gęstszy odstęp (`settingsItemStep`), żeby 9 pozycji zmieściło się na PC. Ustawienia w tym samym kluczu `tower-crawler.display.v1` (nowe pola; stary zapis dostaje Automat i „nie”).
- **Światło piętra wydzielone z `GameScene.ts`** do `effects/FloorLighting.ts` (mrok, pochodnie, pyłki, mgła, ukrywanie wrogów poza światłem) — scena tylko podaje odczyty (bohaterowie, paleniska, żywe otoczenie, ogień, wrogowie do ukrycia). `GameScene.ts` −30 linii.
- **Usunięty próbny `?zoom=`** z kroku 167 (ustalenie 5: zoom zostaje 2,0); `flagFromSearch` (`?heavy=1`) zostaje.
- Narzędzia: `npm run shots -- --query gfx=low` i `npm run perf -- --query gfx=high` — dopisek do adresu każdego kadru / scenariusza.

**Pomiar (kontener bez GPU, piętro 4 — pochodnie i ogień; FPS ograniczone programowym rysowaniem)**

| Scenariusz | Niska: FPS / praca gry p50 ms | Średnia | Wysoka |
|---|---|---|---|
| PC, pełna nawała | 20,9 / 2,3 | 22,2 / 2,7 | 17,1 / 2,7 |
| Co-op, pełna nawała | 18,9 / 4,9 | 14,8 / 4,4 | 16,0 / 3,0 |
| Telefon (CPU ×4), spokój | 21,4 / 8,3 | 14,6 / 10,1 | 14,9 / 10,3 |
| Telefon (CPU ×4), pełna nawała | 15,5 / 12,2 | 12,6 / 10,9 | 14,5 / 10,1 |

Wnioski: praca gry w JS się nie zmienia (efekty nie dotykają logiki). Odstęp klatek w kontenerze to programowe rysowanie — tam poświata wyraźnie kosztuje (telefon w spokoju 21 → 15 FPS), stąd telefon na Niskiej do pomiaru na urządzeniu. Na PC z GPU kilkanaście przejść glow to drobiazg, ale trzeba to potwierdzić licznikiem `?perf=1` na podglądzie (pozycja na stronie „Do oceny”).

**Testy:** `tests/systems/renderQuality.test.ts` (Niska = przed upgradem, wyższy poziom nigdy uboższy, „mniej błysków” na każdym poziomie, automat i WebGL, `?gfx=`, zapis starego formatu), zaktualizowane `displaySettings`, `displaySettingsStorage`, `pauseMenu`, `cameraZoom`.

**Weryfikacja:** `npm run build` (2845 testów); kadry `npm run shots`: U0 → U1 na Niskiej — te same 12 kadrów bez różnic poza ruchem wrogów; U1 Niska → Wysoka — poświata pochodni i ognia; zbliżenie pochodni na 3 poziomach i strona „Dźwięk i obraz” na PC i telefonie (`/mnt/project-files/screens/krokU1-fundament/`); `npm run perf` na trzech poziomach; `npm run smoke` — wszyscy bohaterowie dochodzą do piętra 7. Domyślne `--floors` w smoke zmienione z 8 na 6: od kroku 169 run kończy się po piętrze 7, więc próba wejścia na 8 zawsze kończyła się „błędem”. Jedno zacięcie Czarodziejki na piętrze 5 w pełnym przebiegu nie powtórzyło się w osobnym przebiegu (ani na U0, ani na U1).

## Krok U2 — Feel walki: iskry, smuga, rozpad, hitstop `#upgrade` `#feel-walki`

**Zakres (etap U2 z `docs/UPGRADE.md`, STYLEGUIDE §13.5):** trafienia i wybuchy nad mrokiem, smuga cięcia, błysk i hitstop, rozpad wrogów, czytelne pociski w tłumie, wyraźniejsze elity. Same efekty obrazu: liczby walki, hitboxy, czas logiki i strumienie RNG bez zmian. **Niska = gra sprzed upgradu** (test pilnuje, że na Niskiej żaden efekt feelu nie działa).

**Co powstało**
- **Czysta warstwa** `systems/CombatFeel.ts` (typy `core/combatFeelTypes.ts`, liczby `config/combatFeelConfig.ts`): poziom feelu z profilu obrazu (Niska — nic; Średnia i Wysoka — wszystko, Wysoka gęstszy rozpad i więcej iskier), próg ciężkiego ciosu, zegar hitstopu z przerwą między zatrzymaniami (w nawale obraz się nie rwie, zabicie bossa przerwę pomija), tory kawałków rozpadu w pełnych pikselach, odcinki smugi.
- **Hitstop tylko obrazu** (`effects/FrameHold.ts`, `screenFx.hitstop`): klatka w czasie zatrzymania robi wszystko oprócz rysowania — wejście, sceny, fizyka i czas gry idą dalej, na ekranie zostaje ostatni obraz z błyskiem trafienia. Dzięki temu nagranie wejść odtwarza się tak samo na każdym poziomie (logika nie wie o zatrzymaniu). Ciężki cios (≥ 40 obrażeń jednym trafieniem: Szał, Supernowa, przemiany) 45 ms, zabicie elity 70 ms, ostatni cios w bossa 160 ms; do tego krótkie drżenie przez `screenFx` (nie sumuje się). „Mniej błysków” wyłącza hitstop i drżenie. Animacje efektów liczą **czas obrazu** (bez zatrzymań), więc iskry i smuga nie gasną w czasie hitstopu, tylko ruszają po nim.
- **Iskry trafienia** nad mrokiem (`RENDER_DEPTH.combatFx`): jedna klatka bieli w miejscu trafienia, potem 3–5 pikseli wylatuje od źródła ciosu skokowo; magia w fiolecie Czarodziejki, cios w tarczę — stal. Wołane z `Enemy.takeHit` i `Boss.takeHit` — jedno miejsce dla wszystkich źródeł obrażeń (cios, strzał, kula, promień, dash, wybuch).
- **Smuga cięcia barbarzyńcy:** zamiast białego wachlarza (placeholder) łuk z pikseli przy końcu zasięgu — pierwsza klatka jasna, potem bursztyn klasy, cieńsza i gasnąca skokowo. Nie zasłania wrogów w zasięgu ciosu.
- **Rozpad wrogów:** kawałki w barwie wroga z obrysem `#1b1a22` rozlatują się, podskakują i opadają (7 klatek). Elita sypie się dwa razy gęściej, w barwach swoich cech, i zatrzymuje obraz — to jej „wyraźne” zakończenie. Boss — największy rozpad i najdłuższy hitstop.
- **Wybuchy nad mrokiem:** pierścień i iskry wybuchu rysują się też nad warstwą mroku (bez wypełnienia — nie zasłania postaci); kula ognia była nad mrokiem od kroku 144.
- **Pociski wrogów w tłumie:** mały, dwustopniowy krąg czerwonego światła (ADD) nad mrokiem — pocisk widać w mroku i w nawale.
- **Trafiony bohater** błyska przez 70 ms barwą ostrzegawczą (czerwień) zamiast niczego.
- Trzy wspólne `Graphics` rysowane raz na klatkę zamiast obiektu na każde trafienie — w nawale stały koszt.

**Testy:** `tests/systems/combatFeel.test.ts` — Niska bez feelu, wyższy poziom nigdy uboższy, „mniej błysków” wyłącza hitstop, próg ciężkiego ciosu, zegar (klatka zdarzenia rysuje się, zatrzymanie od następnej, przerwa w nawale, boss bez przerwy, reset), czas obrazu stoi w zatrzymaniu, tory rozpadu w pełnych pikselach, smuga pokrywa łuk.

**Weryfikacja:** `npm run build`; w przeglądarce: przy zabiciu bossa 17 kroków logiki → 7 klatek rysowania (zatrzymanie ok. 10 klatek), na Niskiej 17/17; pasek klatek krokowanych ręcznie (`game.step`) Niska vs Wysoka i walka w nawale trzema bohaterami — bez błędów w konsoli (`/mnt/project-files/screens/krokU2-feel-walki/`); `npm run perf` (nawała, piętro 7): praca gry p50 3,2 ms (Niska) vs 3,7 ms (Wysoka, z poświatą z U1) — efekty feelu nie dokładają zauważalnej pracy JS; FPS w kontenerze bez GPU nic nie mówi o telefonie; `npm run smoke` do piętra 7.

**Zostaje na później:** jaskrawsza krew na posadzce i nowe ślady walki (U4 — razem z kaflami), smagnięcie Matki Pająków (U6), światło od pocisków i wybuchów w warstwie mroku (U3). Do oceny na podglądzie: czy hitstop i rozpad „siedzą”, próg ciężkiego ciosu, długości zatrzymań.

## Krok 185 — Upgrade U0–U2 w grze testerów i zoom 1,6 `#decyzja` `#upgrade` `#obraz`

**Decyzja właściciela (11.11.2026):** „scal i wdróż na główny page wszystko nad czym pracowaliśmy wczoraj. ustaw ten 1.6 jako domyślny”.

**Co zrobione**
- Scalone do `upgrade-fable`: U0 (#91), U1 (#92), U2 (#93); potem `upgrade-fable` do `main` (stan sprzed scalenia: `110691e`, krok 184a — tagu nie dało się wypchnąć z chmury) i wdrożenie gry testerów z workerem.
- **Zoom kamery 1,6 domyślnie** (`DEFAULT_CAMERA_ZOOM` w nowym `config/cameraZoomConfig.ts`; `CAMERA_CONFIG.zoom`). Skala płótna dalej liczona od 2,0 (`BASE_CAMERA_ZOOM`) — tak samo jak w próbie `?zoom=1.6` z kroku 167, którą ocenił właściciel. Pole widzenia ok. 25% szersze w każdą stronę; widok gwarantowany Kiterów (`GUARANTEED_VIEW_HALF`) liczy się z zoomu: 270 × 146 px.
- **Mrok otoczenia przestrojony** do nowego kadru: promienie `LIGHTING.ambient` ×1,25 (pełne światło 120 px, pełny mrok od 400 px), więc winieta zajmuje tę samą część ekranu co przy 2,0, a test czytelności w strefie walki (krok 19a) dalej przechodzi. Mechaniki światła („Mrok”, Zaduch, pochodnie) bez zmian — w świecie mają te same zasięgi.
- Pozostałe efekty zależne od kadru (mgła, pyłki, iskry zapowiedzi bossa, płonące plamy) już liczyły się z `CAMERA_CONFIG.zoom`.

**Do oceny:** czy na telefonie postacie przy 1,6 nie są za małe (ten sam zoom na PC i telefonie); czy Kitery z dalszego dystansu nie są za groźne.

**Testy:** `tests/systems/cameraZoom.test.ts` (zoom 1,6, skala płótna od 2,0, widok gwarantowany), test czytelności w mroku z przestrojonym mrokiem. `npm run build`, `npm run smoke`, kadry `npm run shots`.

## Krok 186 — Schody, które prowadzą w górę `#ocena` `#schody` `#lore` `#obraz`

**Prośba właściciela (11.11.2026):** „mega słabe są te schody … stwórz model, który odpowiada naszym obecnym standardom. Idziemy w górę — schody mają jednoznacznie to komunikować”. Stare schody z kroku 17 wyglądały jak kratka wentylacyjna w posadzce.

**Co zrobione**
- **Nowy model w generatorze** `tools/stairs_tiles.py` (wołany z `tools/tower_ruins_tiles.py`, kafle `stairs_sealed_2x2` / `stairs_open_2x2` bez zmiany nazw i miejsc w arkuszu — przegenerowane wszystkie 8 arkuszy biomów, poza schodami piksel w piksel bez zmian). Wolnostojąca budowla na przezroczystym tle, więc pod spodem widać prawdziwą podłogę biomu (wykładzina mieszkania, posadzka-lustro).
- Czytelność „w górę” z kilku stron naraz: bieg zwęża się ku północy (perspektywa), stopnie ku górze krótsze i jaśniejsze, balustrady z klinem lica rosną ku górze (niski słupek na dole), u szczytu łuk z nadprożem — bieg znika pod nim i ciągnie się dalej w świetle wyższego piętra; na nadprożu podwójny szewron.
- **Zamknięte** (przed bossem): krata w łuku, łańcuch z kłódką w poprzek biegu, przygaszone szewrony. **Otwarte:** świetlisty prześwit, złote nosy górnych stopni i świecący szewron.
- **Gradient zniszczeń (lore):** `WEAR` per biom — ruiny 3 (wyłamana balustrada, zapadnięty stopień, pęknięte i odłupane nadproże, gruz), leże/Grzybnia/Cmentarzysko 2, Piekło i mieszkanie 1, Lustrzana komnata i Bociani Ogród 0 (złota listwa, kule na słupkach). Dodatki: pajęczyna w łuku (Grzybnia, leże), żar w pęknięciach (Piekło), bordowy chodnik z mosiężnymi prętami (mieszkanie gracza), trawa przy balustradach (Bociani Ogród).
- **Blask otwartych schodów** (`effects/StairsGlow.ts`, liczby w `config/stairsGlowConfig.ts`): po pokonaniu bossa światło z wyższego piętra rozjaśnia mrok nad łukiem, a złote pyłki wznoszą się po stopniach (liczba pyłków wg jakości obrazu z U1).

**Do oceny:** czy schody czytają się jako „w górę” na wszystkich biomach (najciemniej: Lustrzana komnata i Bociani Ogród — kolory murów biomu); siła zniszczeń w ruinach; blask i pyłki.

**Weryfikacja:** `npm run build` (typy, testy, build); kadry przed/po na piętrach 1–7 (zamknięte i otwarte) w przeglądarce — `/mnt/project-files/screens/krok186-schody/`.

## Krok 187 — Kręcona klatka schodowa w narożniku runu `#ocena` `#schody` `#lore` `#obraz`

**Prośba właściciela (11.11.2026, po kroku 186):** „przesuńmy schody w losowy narożnik pomieszczenia i przerysujmy model jeszcze raz, tak by stwarzał złudzenie 3D i faktycznie ukazywał głębię ciemności i ryzyko, jakie podejmujemy. Trzymajmy się jednej części areny bossa, utrzymując logikę budowy klatki schodowej w jednym pionie”.

**Odczytanie:** „jeden pion” = klatka schodowa w tym samym miejscu na każdym piętrze. Narożnik losujemy raz na run (seed runu) i trzymamy go na wszystkich piętrach; wieża ma klatkę w jednym pionie, więc model to spirala w okrągłym szybie.

**Co zrobione**
- **Narożnik runu** (`runStairsCorner`, `StairsCorner` w `dungeon/stairs.ts`, własna sól RNG): `planStairs` bierze go, o ile środek bloku leży co najmniej `STAIRS_PLACEMENT.minEntranceDistance` (5) kafli od każdego wejścia do areny; inaczej — jak w kroku 75 — narożnik najdalszy od wejść. Na seedzie 7 ten sam narożnik ma 6 z 7 pięter (Lustrzana komnata ma wejście w tym rogu).
- **Klatka 3×3** (`STAIRS_SIZE` 3, kafle `stairs_sealed_3x3` / `stairs_open_3x3`, `tools/stairs_tiles.py`): wejście od południa, stopnie-kliny wznoszą się zgodnie z ruchem wskazówek zegara i z każdym stopniem ciemnieją, a od wschodu spirala znika w czerni. Wąska szczelina, lico i cień pod nawisem każdego stopnia dają złudzenie wysokości. W środku szyb w głąb: wewnętrzne lico opada w czerń, a w dole majaczą coraz mniejsze zwoje tej samej spirali (piętra już przebyte). Mur szybu ma lico północnej ściany i przednie lico od południa. Zamknięte: krata w wejściu z kłódką.
- Gradient zniszczeń z kroku 186 zostaje (ruiny: wyłamana poręcz nad szybem, wyszczerbiony mur, gruz; Lustrzana komnata i Ogród: złota poręcz) i dodatki biomów (pajęczyna w poprzek szybu, żar na dnie szybu w Piekle, chodnik w mieszkaniu, trawa przy murze).
- **Otwarte schody** (`effects/StairsGlow.ts`): zamiast złotego blasku słabe światło u wejścia i blade pyłki w barwie popiołu biomu, które ciąg powietrza wciąga w górę, w mrok spirali.

**Do oceny:** czy spirala czyta się jako „w górę, w ciemność”; bohater może przejść po szybie (schody nie mają kolizji, jak dotąd) — czy szyb ma blokować ruch; czy narożnik runu ma się też powtarzać w Lustrzanej komnacie kosztem bliskości wejścia.

**Testy:** `tests/dungeon/stairs.test.ts` (blok 3×3, narożnik runu z pierwszeństwem i odrzuceniem przy wejściu, stały narożnik dla seeda), `FloorDressing.test.ts` (schody poza testowaną salą). `npm run build`, `npm run smoke`, kadry pięter 1–7 — `/mnt/project-files/screens/krok187-klatka-schodowa/`.

## Krok U3 — Światło 2.0: pociski, magia, wybuchy i Czarne Słońce `#upgrade` `#swiatlo`

**Zakres (etap U3 z `docs/UPGRADE.md`, STYLEGUIDE §13.6–13.7):** światło od pocisków, magii i wybuchów w warstwie mroku, barwa światła, światło Czarnego Słońca, poświata pochodni tylko w kadrze (uwaga z U1). Same efekty obrazu: widoczność wrogów w „Mroku” i we mgle (`EnemyVisibility`), liczby walki, czas logiki i strumienie RNG bez zmian. **Niska = gra sprzed upgradu** (test pilnuje, że na Niskiej żadne światło dynamiczne nie działa). Przed etapem scalony `main` (kroki 186–187, `docs/AKT2.md`) — bez konfliktów.

**Co powstało**
- **Czysta warstwa** `systems/DynamicLights.ts` (typy `core/lightTypes.ts`, liczby `config/dynamicLightConfig.ts`): poziom świateł z profilu obrazu, promień gasnącego błysku (szybko, potem łagodnie, skokowo co 4 px — §13.7 „gaśnie skokowo”), światła wzdłuż promienia, wybór świateł do kadru z limitem (pociski wrogów pierwsze — to, co rani, widać zawsze), siła i gradient Czarnego Słońca.
- **Światła dynamiczne** (`effects/DynamicLights.ts`, obiekt `dynamicLights`): warstwa mroku wyciera ich stemple jak pochodnie (ten sam płynny stempel — bez pasm). Świecą: pociski bohaterów (ciepła biel; kule Czarodziejki — fiolet), pociski wrogów (czerwień), promień-Wyrwa (światła co 32 px wzdłuż), błyski Supernowej, fali, rozprysku i teleportu, wybuchy bez ognia (sok Pożeracza w turkusie swojego wybuchu; ogniste wybuchy miały własne światło od kroku 144). Działają też przy „Mroku” i — przez drugą warstwę — w **Zaduchu zasadzki**: strzały w ciemności są czytelne (kryterium etapu).
- **Barwa światła (Wysoka):** każde światło dynamiczne dostaje poświatę ADD w barwie źródła nad mrokiem (`RENDER_DEPTH.dynamicLight`), z puli obrazów — bez nowego obiektu na pocisk. Średnia — samo rozjaśnienie mroku, bez barwy.
- **Limit:** Średnia 12, Wysoka 20 świateł w kadrze naraz; błysków w pamięci najwyżej 16. „Mniej błysków” gasi błyski wybuchów i magii, pociski świecą dalej.
- **Czarne Słońce** (`effects/BlackSunLight.ts`): zimny, łagodny gradient ADD z prawego górnego narożnika kadru (ta sama strona na każdym piętrze), mocniejszy im wyżej — alfa 0,05 na piętrze 1 do 0,158 na piętrze 7, w kolejnym kręgu od nowa. Średnia i Wysoka; nigdy przy „Mroku” (tam ciemność to mechanika).
- **Poświata tylko w kadrze:** `screenFx.cullGlow` raz na klatkę wyłącza preFX glow pochodni i ognia poza kadrem (z zapasem 32 px) i włącza go, gdy wejdą do kadru — przejście GPU tylko dla tego, co widać.
- „Świecące elementy biomów” już są (żywe otoczenie z kroku 156: lampy, znicze, ogniki, ćmy; paleniska, schody) — w U3 bez zmian; nowe elementy przyjdą z kaflami w U4.

**Testy:** `tests/systems/dynamicLights.test.ts` — Niska bez światła (także z „mniej błysków”), wyższy poziom nigdy uboższy, barwa dopiero na Wysokiej, „mniej błysków” gasi błyski, a nie pociski, kwantyzacja promienia, szczyt i gaśnięcie błysku, światła promienia, wybór do kadru (poza kadrem, zgasłe, kolejność, limit), poświata w kadrze z zapasem, Czarne Słońce (rośnie z piętrem, rytm kręgu, gradient bez twardej krawędzi).

**Weryfikacja:** `npm run build` (2891 testów); w przeglądarce kadry pocisków, kul, Supernowej i wybuchu soku na Niskiej, Średniej i Wysokiej na Cmentarzysku i w Zaduchu (`/mnt/project-files/screens/krokU3-swiatlo/`); kadry bazowe `npm run shots` przed i po (Wysoka); `npm run perf` przed i po. 

Pomiar `npm run perf` (piętro 7, kontener bez GPU, automat jakości — PC Wysoka, telefon Niska), przed → po: PC nawała praca p50 2,1 → 2,0 ms, co-op 2,8 → 2,3 ms, telefon nawała 7,8 → 7,5 ms — praca gry w JS bez zmian (różnice w szumie pomiaru). Telefon na Wysokiej (`--query gfx=high`, nawała): praca p50 9,5 → 9,6 ms, ale klatka p50 57 → 64 ms (programowe rysowanie poświat ADD i stempli) — na Wysokiej światło kosztuje przy rysowaniu, dlatego automat telefonu zostaje na Niskiej. FPS w kontenerze to programowe rysowanie — kryterium „telefon trzyma 60 klatek” sprawdzi dopiero licznik `?perf=1&gfx=medium` na telefonie właściciela (strona „Do oceny”).

**Ocena właściciela (12.11.2026)** `#ocena`: „światło jest petarda”.

**Do oceny (strona „Do oceny”):** czy strzały w mroku czytają się dobrze, czy barwy nie są za mocne, siła Czarnego Słońca na piętrach 1 i 7, czas klatki na telefonie z `?gfx=medium`.

## Krok U4a — Kafle 2.0: pilot ruin `#upgrade` `#kafle` `#ruiny`

**Zakres (etap U4 z `docs/UPGRADE.md`, STYLEGUIDE §13.8):** pilot nowej oprawy kafli na piętrze 1 (ruiny) — warianty płyt, przejścia materiałów, głębia murów, „wieża za oknem”, obwódka areny. Inne biomy bez zmian (ich arkusze generują się bajt w bajt tak samo). Kolizja, linia wzroku, liczby gry i strumienie RNG systemów gry bez zmian — to tylko obraz z danych piętra. Przed etapem `main` był już w `upgrade-fable` (nic do scalenia).

**Co powstało**
- **Generator:** nowy moduł `tools/ruins_v2_tiles.py` (dodatek `v2` biomu `tower_ruins`), dopisany na końcu manifestu (first-fit), więc kafle sprzed upgradu zostają na swoich miejscach w arkuszu. Paleta `piaskowiec` dostała rampę `sky` (otchłań i nocne niebo za wieżą); reszta to stare rampy. Walidator generatora przechodzi (tylko barwy palety, krycie 0/255).
  - **Płyty:** 6 nowych wariantów w grupie `floor` (obtłuczone narożniki, rysa, osiadła płyta, łata z bruku, wytarcia, popiół w fugach; ok. 1/4 posadzki) i 2 nowe wzory 2×2 (duża płyta w ramie, jodełka); `macroChance` ruin 0,04 → 0,06.
  - **Próg** (przejście materiałów): kamienny próg w poprzek przejścia na każdym wejściu do pokoju — granica bruku korytarza i płyt pokoju; rowek pod kratę.
  - **Obwódka areny:** pas wpuszczony w posadzkę wzdłuż murów areny (rowek, oświetlona krawędź, spoiny), kamienie narożne z wyrytym rombem. Nakładka podłogi, więc zwykłe nakładki omijają te kafle; bez obwódki pod klatką schodową.
  - **Mur:** ciosy o nierównej długości (`ashlar_irregular`) jako warianty najczęstszych masek — w kadrze nie widać powtarzalnego wzoru cegieł; wiersze co 8 px, więc łączą się ze starymi kaflami.
  - **Głębia muru i „wieża za oknem”:** pasmo przejściowe (2 kafle od podłogi) w chłodnych tonach lica zamiast prawie czarnej cegły, a dalej mur wieży z dużych bloków 32×16 (jaśniejszy niż dawna „głębia”) z wyrwami 1×1–2×2, przez które widać nocne niebo z pasmami popiołu; pod północną krawędzią wyrwy widać grubość muru. Arkusz ruin wskazuje nowe grupy pasm (`wallBand.fade2`, `wallBand.tower`).
- **Dekorowanie** (`dungeon/FloorDressing.ts`, liczby w `config/dressingConfig.ts` → `RUINS_DRESSING`): opcjonalne `sills`, `arenaBorder`, `breaches` — biomy bez nich dekorują się jak dotąd. Wyrwy: szansa 3,5% na kaflu masy, każdy kafel wyrwy co najmniej 4 kafle od podłogi, odstęp 5 kafli, **własny strumień RNG** (sól `BREACH_SALT`), więc reszta obrazu piętra nie zależy od wyrw.
- Stary arkusz ruin: `tools/reference/tower_ruins_tileset_pre-u4.{png,json}` (plan wycofania: podmiana pliku i usunięcie `v2` z `BIOMES`).

**Testy:** `tests/dungeon/FloorDressing.test.ts` — konfiguracja ruin wskazuje istniejące grupy; próg na każdym wejściu w orientacji przejścia, bez konfiguracji brak progów; obwódka na skrajnych kaflach areny z właściwym bokiem i narożnikiem, środek i inne pokoje bez niej; wyrwy tylko na ścianach co najmniej 4 kafle od podłogi, bez kafli nad postaciami, dane piętra nietknięte, pozostałe warstwy identyczne jak bez wyrw; determinizm i rzadkość wyrw (<15% ścian). Pasma ścian czytają grupę z arkusza.

**Weryfikacja:** `npm run build` (2972 testy); generator pozostałych 7 biomów daje identyczne arkusze; kadry `npm run shots` przed i po (`.shots/u4-po/arkusz.png`, kopia w `/mnt/project-files/screens/krokU4a-kafle/`); `npm run perf -- --floor 1` przed i po; `npm run smoke`.

Pomiar `npm run perf -- --floor 1 --only pc-horde,phone-horde` (kontener bez GPU), przed → po: PC praca p50 2,2 → 1,9 ms, telefon (CPU ×4) 7,3 → 7,9 ms — w szumie pomiaru; kafle to te same warstwy mapy, nowych obiektów nie ma. Kadry pozostałych biomów bez zmian. Smoke (3 bohaterów, piętra 1–2) bez błędów.

**Ocena właściciela (12.11.2026)** `#ocena`: „wszystko wygląda smooooth”; mur wieży nie jest za jasny — pasuje do początku gry i łagodnego startu.

**Do oceny (strona „Do oceny”):** czytelność w walce, częstość i kształt wyrw, jasność muru wieży, obwódka areny. Po akceptacji pilota te same zasady dostaną Grzybnia i Cmentarzysko (U4b), potem reszta biomów.

## Krok U4b — Kafle 2.0: Grzybnia i Cmentarzysko; bez tronu Pożeracza, sine kokony `#upgrade` `#kafle` `#decyzja` `#grzybowy-pozeracz` `#cmentarzysko`

**Decyzje właściciela (12.11.2026)** `#decyzja`: po akceptacji pilota (krok U4a) „scalaj i ruszaj z U4b”; „usuń ten tron pożeracza, bo już nie pasuje do wizji” (Pożeracz to od kroku 184 kula z ciał); „zmień kolory kokonów na bardziej blado sine”.

**Co powstało**
- **Grzybnia i Cmentarzysko w oprawie 2.0** — ten sam moduł co ruiny (`tools/ruins_v2_tiles.py`, dodatek `v2` w `BIOMES`, rampy `sky` w paletach `grzybnia` i `cmentarz_trupi`): warianty płyt i wzory 2×2, progi wejść, obwódka areny, ciosy nierównej długości, pasmo przejściowe i mur wieży. Akcenty biomów: w Grzybni na krawędziach wyrw świecą drobiny grzybni (bioluminescencja), za wyrwą fioletowa noc; w Cmentarzysku za wyrwą chorobliwa, zielonkawa mgła, a w murze wieży rzadkie **nisze grobowe z czaszkami** (warianty masy). Gradient ruiny: wyrw mniej, im wyżej (ruiny 3,5%, Grzybnia 2,2%, Cmentarzysko 1,5%, odstęp 6 kafli). Naleciałości biomów (pleśń, zgnilizna) nakładają się na nowe kafle tak jak na stare.
- **Bez tronu Pożeracza:** arena nie stawia już tronu z grzybni (`fungal-throne.png` usunięty, `planThrone` i strefa kokonów wokół tronu usunięte); zostają naklejki krwi, grzybni i soku, efekty i kokony spiżarni.
- **Sine kokony:** oplot kokonów spiżarni w bladej, sinej rampie `SILK` (`tools/devourer_sprites.py`) zamiast brązu kapelusza; żyły soku i zarażeni bez zmian. Pozostałe arkusze Pożeracza generują się identycznie.

- **Kokony skarbu w ukrytej komnacie Grzybni** (prośba właściciela tego samego dnia: „ich wygląd ma delikatnie wskazywać, że nie są to zwykłe kokony i coś wartościowego może się w nich kryć”): własny arkusz `treasure-cocoon.png` (`tools/lair_enemies.py`, `TREASURE_COCOON_VISUAL`) — ta sama sylwetka co kokon leża, ale szew tli się złotem łupów, w oplot wplecione są złote nici, a po jedwabiu powoli wędruje jeden błysk; przy rozbiciu złota szczelina i złote nitki zamiast zielonej mazi. Wszystkie kokony komnaty wyglądają tak samo (który ma skarb, dalej nie widać).

**Testy:** grupy oprawy 2.0 w arkuszach Grzybni i Cmentarzyska, pasmo głębi = mur wieży, wyrw mniej niż w ruinach i mniej w Cmentarzysku niż w Grzybni; testy sali tronowej bez tronu (naklejki).

**Weryfikacja:** `npm run build` (2967 testów); kadry `npm run shots` (`--before` z U4a: zmieniły się tylko Grzybnia i Cmentarzysko), arena Pożeracza w przeglądarce (kokony, brak tronu); `npm run smoke -- --floors 3`. Zrzuty: `/mnt/project-files/screens/krokU4b-kafle/`.

**Ocena właściciela (12.11.2026)** `#ocena`: kokony areny Pożeracza i nowe biomy „wygląda ok”.

**Ocena właściciela (12.11.2026)** `#ocena`: kokony skarbu — „nie widać praktycznie różnicy”; właściciel sam zaprojektuje nowy wygląd (do tego czasu zostaje złoty szew). Następny krok U4c: Piekło, Zadymiona palarnia, Lustrzana komnata i Bociani Ogród (każdy z własnym akcentem; mieszkanie gracza ma kafle z `gamer_den_tiles.py`).

## Krok U4c — Kafle 2.0: Piekło, Lustrzana komnata, Bociani Ogród; jaskrawsza krew `#upgrade` `#kafle` `#palacz` `#lustrzana-komnata` `#brudna-wiedzma`

**Decyzja właściciela (12.11.2026)** `#decyzja`: „scalaj i ruszaj z U4c”.

**Co powstało**
- **Piekło, Lustrzana komnata i Bociani Ogród w oprawie 2.0** — ten sam moduł co ruiny (`tools/ruins_v2_tiles.py`, dodatek `v2`, rampy `sky` w paletach `pieklo_bazalt`, `lustro_opal`, `bociani_noc`): warianty płyt, progi, obwódka areny, nieregularny mur, mur wieży z wyrwami. Akcenty krawędzi wyrw (`RIM_ACCENT`): w Piekle żar, w Lustrzanej komnacie opalowy połysk, w Ogrodzie trawa wrastająca w wyrwę. Lustrzana posadzka bez płyt wyszczerbionych, łatanych i z popiołem w spoinach (`FLOOR_SKIP`) — lustro ma zostać czyste. Gradient ruiny dalej maleje z wysokością: Piekło 1,2%, Lustrzana komnata 0,8%, Ogród 1%.
- **Jaskrawsza krew** (uwaga właściciela po kroku 24, przeniesiona z U2): plamy walki we wszystkich biomach 2.0 poza Grzybnią (tam zostaje zielony sok) w nowej rampie `BLOOD` (od ciemnego bordo po żywą czerwień).
- **Zadymiona palarnia bez zmian** — mieszkanie gracza ma własne kafle z kroku 138 (`gamer_den_tiles.py`), kamienna oprawa 2.0 do niego nie pasuje. Ewentualnie później: okna na miasto zamiast wyrw. Arkusze `smoke_den` i `spider_lair` generują się identycznie.

**Testy:** test biomów 2.0 obejmuje Grzybnię, Cmentarzysko, Piekło, Lustrzaną komnatę i Ogród (grupy w arkuszach, progi, wyrwy); palarnia i leże bez progów i wyrw.

**Weryfikacja:** `npm run build` (2969 testów); `npm run shots` przed i po (zmieniły się tylko piętra 4, 6 i 7 oraz krew), `npm run perf` w granicach szumu; `npm run smoke` przez 7 pięter bez błędów. Zrzuty: `/mnt/project-files/screens/krokU4c-kafle/`.

**Ocena właściciela (12.11.2026)** `#ocena`: „podoba mi się” — scalone, U4 zamknięte.

## Krok U4e — Bez krwi; odrzut wrogów o połowę `#upgrade` `#decyzja` `#ocena`

**Etap pośredni (tego samego wieczoru, w commicie opisany jako „Krok U4d”; numer U4d ma skarbiec pająków):**

**Uwaga właściciela (12.11.2026)** `#ocena`: „od kiedy zostawiamy plamy krwi? nasza gra tego nie robi” (zrzut z Cmentarzyska na podglądzie).

**Przyczyna:** trwałe ślady walki są w grze od kroku 19b (pula 180 plam, `effects/CombatDecals.ts`), ale dotąd były ciemnobrązowe i zlewały się z posadzką. Krok U4c przemalował je na jaskrawą czerwień, więc nagle stały się widoczne jako kałuże krwi, które zostają.

**Co zmienione:** trwała plama wraca do dawnego, ciemnego wyglądu (arkusze jak przed U4c w tych kaflach). Jaskrawa krew z U4c to teraz osobna nakładka `combat.fresh` (`FRESH_BLOOD_V2` w `config/dressingConfig.ts`): pojawia się nad plamą, trzyma 0,9 s i wygasa przez 1,4 s (własna pula 24 obrazków, głębokość `freshBlood`). Grzybnia bez zmian (turkusowa posoka).

**Weryfikacja:** `npm run build`, w przeglądarce: świeża czerwień po ciosie, po 3 s sama ciemna plama. Zrzut: `/mnt/project-files/screens/krokU4c-kafle/krew-swieza-i-plama.png`.

**Decyzja właściciela (12.11.2026, po etapie pośrednim)** `#decyzja`: „zlikwiduj tę krew całkowicie. Gramy ARCADE, musimy wymyślić lepszy sposób na sygnalizację odniesienia obrażeń. BTW musimy zmniejszyć push back mobów o połowę, bo nie stanowią żadnego wyzwania.”

**Co zmienione**
- **Bez plam krwi:** `combatDecals.blood: false` (`config/dressingConfig.ts`) — śmierć wrogów, bossów, pająków i wybuchy nie kładą już plam; przypalenia i szlam zostają (pokazują ogień i strefy). Nakładka świeżej krwi z etapu pośredniego usunięta; kafle plam w arkuszach jak przed U4c (nieużywane).
- **Odrzut wrogów o połowę:** `ENEMY_KNOCKBACK_TAKEN = 0.5` (`config/combatConfig.ts`) mnoży odrzut, który wróg dostaje od trafienia (ciosy, strzały, magia, wybuchy); bossowie, ogłuszenie po trafieniu i odrzut bohatera bez zmian. To zmiana balansu na gałęzi upgradu — do `main` z kolejną paczką.
- **Sygnalizacja obrażeń** — właściciel wybrał własny pomysł: „system wag” ataków (zmęczenie, combo, podatność) — osobny wątek i `docs/WAGI.md`.

**Weryfikacja:** `npm run build` (2973 testy), `npm run smoke -- --floors 2`.

## Krok U5a — Postacie 2.0: pilot barbarzyńcy `#upgrade` `#postacie`

**Decyzja właściciela (12.11.2026)** `#decyzja`: po U4c „lecimy dalej U5 i U6”. Wg planu (`docs/UPGRADE.md`) najpierw arkusz jednej postaci do akceptacji, potem reszta.

**Co powstało**
- **Nowy arkusz barbarzyńcy** `blond-barbarian_v2.png` z generatora `tools/hero_v2_sprites.py` (na klatkach z `barbarian_sword.py`, 8 kierunków z obrotu, obrys po obrocie): chód i cios bez zmian w tych samych kolumnach, a do tego **bezruch** (oddech: barki i miecz o piksel, 1 s na cykl), **trafienie** (odskok, głowa odchylona, ramiona rozrzucone), **dash** (głowa w przód, ramiona w tył) i **śmierć** (6 klatek: trafienie, kolana, pad w przód, leżące ciało z mieczem obok; ostatnia klatka zostaje na posadzce zamiast szarego stojącego bohatera).
- **Akcent barwy klasy** (STYLEGUIDE §13.9, ok. 10% sylwetki): karwasze i rzemienie z barwionej skóry w bursztynie barbarzyńcy (`HERO_HUES` 38°).
- **W grze** (`entities/Player.ts`): pola `hurt`, `dash`, `death` w `HeroVisual`; dash i świeże trafienie (260 ms, `HERO_HURT_POSE_MS`) mają pierwszeństwo przed chodem i bezruchem, cios — przed nimi. Bohater bez tych pól zachowuje się jak dotąd. Wyłącznik `HERO_SPRITES_V2` w `config/spriteConfig.ts` wraca do starego arkusza (stary plik zostaje).
- Ciało fizyczne, pivot i komórka 48×48 bez zmian (test `tests/config/heroSpritesV2.test.ts`).

**Weryfikacja:** `npm run build` (2973 testy), pozy w przeglądarce (bezruch, trafienie, pad), `npm run smoke -- --floors 2`. Arkusz: `/mnt/project-files/screens/krokU5a-barbarzynca/arkusz.png`. **Czeka na ocenę właściciela** — po akceptacji ta sama metoda dla Czarodziejki i łucznika, potem Totem i co-op.

## Krok U6 — Bossowie: karta wejścia, widoczne fazy, śmierć Pożeracza i Palacza, smagnięcie Matki Pająków, rekwizyty aren 6–7 `#upgrade` `#bossowie` `#pozeracz` `#palacz` `#matka-pajakow` `#areny-zmienne`

**Decyzja właściciela (12.11.2026)** `#decyzja`: „podoba mi się, scalaj i lecimy dalej U5 i U6” (U5 równolegle w osobnym wątku).

**Co powstało**
- **Karta wejścia bossa** (`effects/BossIntroCard.ts`, przebieg w czasie — `systems/BossPresentation.ts`, liczby — `config/bossPresentationConfig.ts` `BOSS_INTRO_CARD`): przy przebudzeniu przez dół kadru przejeżdża ciemny pas z czerwonymi krawędziami (barwy ekranu startowego), portret bossa 2× (pierwsza klatka chodu, przodem do gracza; najpierw sylwetka, potem odsłonięcie z jedną klatką bieli — bez niej przy „mniej błysków”), podpis „BOSS”/„BOSSOWIE”, imię i tytuł. Duet ma dwa portrety. Karta zastępuje planszę z napisem przy przebudzeniu (okrzyk wściekłości dalej daje plansza). Gra w tym czasie trwa, karta znika po ok. 2,6 s. Wyłącznik: `BOSS_INTRO_CARD.enabled` albo `?bossCard=0`.
- **Widoczne fazy** (`effects/BossPhaseBar.ts`, `BOSS_PHASE_MARKS`): kreski progów na pasku HP — wściekłość, ucieczka windą, powrót partnera duetu (`BossFightDeps.extraPhaseMarks`); przed graczem jasna kreska wystająca ponad pasek, przekroczona — przygaszona. Przy przekroczeniu kreska i pasek rozbłyskują (0,9 s, skokowo). Przy imieniu „faza N/M”. Progi poniżej ucieczki windą odpadają (blondynka ucieka przy 2/3, zanim by się wściekła). Duet: kreski na obu paskach.
- **Śmierć Grzybowego Pożeracza** (`tools/devourer_sprites.py` → `fungal-devourer_death.png`): konwulsja i ryk, kula puchnie, pęka — ciała odpadają na boki, reszta osiada w kałuży krwi, ostatni wydech zarodników; sterta zostaje na posadzce.
- **Śmierć Palacza** (`tools/stoker_sprites.py` → `stoker_death.png`): szufla wypada, kolana i drzwiczki na posadzce, ostatnie buchnięcie pieca, upadek twarzą w posadzkę, żar stygnie; zwłoki zostają. Od tego kroku każdy boss wspinaczki (i partner duetu) ma animację śmierci (test).
- **Smagnięcie Matki Pająków** (ocena właściciela po kroku 27: „słabo widoczne”, przeniesione z U2): w chwili uderzenia przed królową przelatują trzy zielone łuki pazurów z kościanymi szpicami (`tools/spider_sprites.py` → `spider-queen_lash-fx.png`, 8 kierunków; `effects/BossLashFx.ts`, `BOSS_LASH_FX`). Smagnięcie nie daje już ognistego wybuchu i wypalonego śladu — to był domyślny wygląd stref bez własnego `look`. Strefa, obrażenia i trucizna bez zmian.
- **Rekwizyty aren 6–7 z generatora** (`tools/arena_props.py` → `public/assets/sprites/arena/`): wiadro (całe i przewrócone z wodą), butla chloru, wózek sprzątaczki, znak „ślisko”, lustro (całe i pęknięte), słup w bluszczu, gniazdo z bocianem (całe i rozbite), żywopłot — obrys 1 px, rampy palet `lustro_opal` i `bociani_noc`, cień α 0,4. Klucze i rozmiary tekstur jak w kroku 160, więc `ArenaConditionManager` kładzie je tak samo; `effects/ArenaConditionArt.ts` tylko je ładuje (BootScene).

**Decyzje:** karta nie zatrzymuje gry (liczby walk bez zmian — plan U6), leży w dolnej części kadru nad paskiem HP, bo bohater stoi w środku, a boss zwykle nad nim. Portret to klatka z istniejącego arkusza, bez nowych grafik. Generatory zachowują dotychczasowe arkusze bajt w bajt (sprawdzone `cmp`); arkusze Matki Pająków w repo różnią się od wyjścia generatora już przed tym krokiem, więc nie są nadpisywane — dochodzi tylko nowy plik.

**Testy:** `tests/systems/bossPresentation.test.ts` — przebieg karty (wjazd, postój, zjazd, czas ≤ 3 s), progi faz (kolejność, scalanie bliskich, odcięcie poniżej ucieczki), numer fazy zgodny z progiem wściekłości w `BossBrain`, portret każdego bossa w granicach arkusza, animacja śmierci każdego bossa wspinaczki.

**Weryfikacja:** `npm run build` (2995 testów); Playwright: karta na piętrach 1–7, rozbłysk progu, śmierć Pożeracza i Palacza w grze, błysk pazurów, rekwizyty aren 6–7; `npm run smoke -- --floors 7 --sweep-only` bez błędów. `npm run perf` pominięty (karta i kreski to kilka obiektów HUD-u). Zrzuty: `/mnt/project-files/screens/krokU6-bossowie/`. **Czeka na ocenę właściciela.**

## Krok U4f — Skarbiec pająków: ukryta komnata Grzybni opleciona jedwabiem, kokony na piedestałach `#upgrade` `#kafle` `#ukryta-komnata` `#ocena`

Numer U4f, bo U4d i U4e zajęły równoległe poprawki krwi z gałęzi U5a (PR #106).

**Ocena właściciela (12.11.2026)** `#ocena` `#ukryta-komnata`: w podglądzie upgradu ukryta komnata za areną Króla Pająków wyglądała jak zwykły pokój — „to sekretne pomieszczenie miało być pełne pajęczej spermy/nici, a kokony stać na piedestałach. Gdzie honor i zaszczyt z odnalezienia ukrytych skarbów potężnych niepokonanych pająków?”.

**Co powstało**
- **Układ skarbca** (czysty `dungeon/SpiderVault.ts`, liczby `config/spiderVaultConfig.ts`): wejście to strona, którą wchodzi korytarz od areny. Wielki piedestał stoi na osi komnaty w ostatnim rzędzie naprzeciw wejścia, pozostałe parami, symetrycznie wokół osi — najpierw obok wielkiego, potem co drugi rząd ku wejściu, jak w sali tronowej; rząd przy wejściu zostaje wolny. Wielki + 2–3 pary, ile się zmieści, czyli 5–7 kokonów (było 4–6 w losowych miejscach; po ocenie właściciela 3–5, niżej); tylko jeden kryje przedmiot i dalej nie widać który. Pozycje w jednostkach kafli, więc wielki piedestał stoi dokładnie na osi także w komnacie o parzystej szerokości.
- **Oplot** (`planVaultDecor`, własny strumień losowań — sól `SPIDER_VAULT_DECOR_SALT` — więc ozdoby nie przestawiają piedestałów ani nagrody): płaty jedwabiu gęstsze przy ścianach i wokół piedestałów (95% kafli przy ścianie, 50% w środku, 70% w korytarzu), większe od kafla i przesunięte, więc nie widać siatki; kałuże mlecznego śluzu; wielkie sieci w narożnikach (poza narożnikiem z wejściem); zasłony jedwabiu zwisające z lica północnego muru; 1–2 zawinięte w jedwab ciała śmiałków przy ścianach bocznych (trofea pająków); nici napięte od każdego piedestału do murów, cięciwy w narożnikach i łuk od wielkiego piedestału do sąsiadów.
- **Grafika z generatora** `tools/spider_vault_sprites.py` → `public/assets/sprites/vault/`: piedestał (kamień Grzybni, złota opaska z pajęczym znakiem, gniazdo z jedwabiu na kapitelu, nici w prześwitach, kropla śluzu spływa po trzonie — 4 klatki), wielki piedestał (dwa stopnie, złota korona-pająk, czaszki pokonanych na stopniach), 6 płatów jedwabiu 48×48, 4 kałuże śluzu, sieć narożna 64×64 (gra odbija ją na inne narożniki), 3 zasłony, 2 ciała. Jedwab w rampie kokonów leża (`SILK`), złoto łupów, iskry bioluminescencji Grzybni w szczelinach.
- **Rysowanie** (`effects/SpiderVaultView.ts`): wszystko powstaje przy odsłonięciu komnaty, bez kolizji. Nici rasteryzuje czysta `threadPixels` (krzywa z ugięciem, ciągła linia 1 px) do jednej tekstury nad komnatą, z cieniem α 0,4 przesuniętym o 3 px — nić wisi nad posadzką. Kokony stoją w gniazdach na kapitelach (`cocoonSpot`), strzępy po rozbiciu zostają na piedestale. Każdy piedestał świeci w mroku (46 px, wielki 72 px — `extraLights`). Nowe warstwy `RENDER_DEPTH.vaultFloor`, `vaultThreads`, `vaultProp`.
- Komunikat odsłonięcia: „Skarbiec Króla Pająków! Rozbij kokony — w jednym czeka skarb.”
- **`?vault=1`** (run testowy): na piętrze z ukrytą komnatą start w środku skarbca, np. `?floor=2&vault=1`.

**Decyzje:** piedestały bez kolizji (dekoracje bez kolizji, CLAUDE.md) — w komnacie nie ma wrogów, więc linii wzroku to nie zmienia. `SECRET_ROOM_CONFIG` ma już tylko promień odsłonięcia; `planTreasureCocoons` zastąpił `planVaultLayout`. HUD nietknięty (równolegle U7).

**Testy:** `tests/dungeon/SpiderVault.test.ts` — strona wejścia (4 strony, komnaty z generatora), wielki piedestał na osi w rzędzie naprzeciw wejścia, pary lustrzane, odstęp od ścian, różne kafle, nic tuż przed wejściem, determinizm i osobne strumienie, gęstość jedwabiu (> 50% kafli), śluz w komnacie, zasłony tylko na murze nad komnatą, ciała przy ścianach bocznych, końce nici w komnacie, ciągłość i ugięcie nici; `?vault=1` w `startOverrides.test.ts`; `SpiderVault.ts` w `PURE_FILES`.

**Weryfikacja:** `npm run build` (3006 testów); Playwright na seedach 3, 7 i 12 (komnaty 8×10 z wejściem od południa, 5×10 od północy, 6×7 od zachodu): oplot, piedestały, kokony w gniazdach, rozbicie wszystkich kokonów (strzępy na piedestałach), bez błędów w konsoli; `?floor=2&vault=1` startuje w skarbcu; `npm run smoke -- --floors 2` (raz wyścig przy przejściu piętra u łucznika w samym skrypcie — powtórka czysta). Zrzuty: `/mnt/project-files/screens/krokU4f-skarbiec/`. **Czeka na ocenę właściciela.**

**Ocena właściciela po podglądzie (12.11.2026, 22:46)** `#ocena` `#ukryta-komnata`: „powinniśmy dostawać tam movement speed slow. Kokonów powinno być mniej, od 3 do 5, i powinny mieć swój własny, dwukrotnie większy model graficzny”. Zrobione w tym samym kroku:
- **Spowolnienie w skarbcu** (`SPIDER_VAULT_SLOW`, 40%, trwa 0,4 s po wyjściu): po odsłonięciu każdy bohater na kaflu komnaty albo korytarza do niej brnie przez jedwab i śluz (`isInVault`, `SecretRoomManager.update`); dash przechodzi bez spowolnienia, jak w lepkich pajęczynach.
- **3–5 kokonów:** wielki piedestał + 1–2 pary (`pedestalPairs`).
- **Własny model kokonu skarbu 2×** (`tools/spider_vault_sprites.py` → `vault-cocoon.png`, 64×64): jajo z jedwabiu w złotych taśmach, tętniący złoty szew, przez rozdarcie oplotu widać złoto; przy rozbiciu złota szczelina z promieniami, skorupa pęka na dwie połówki z ciemnym środkiem i złotym pyłem, które zostają w gnieździe. Strefa trafienia 16 px (było 9). Stary kokon skarbu (`treasure-cocoon.png` z `tools/lair_enemies.py`) usunięty.
- Weryfikacja: Playwright na seedach 3 i 12 — 5 i 3 kokony na piedestałach, mnożnik prędkości bohatera w skarbcu 0,6, rozbicie wszystkich kokonów bez błędów.

## Krok U7 — Interfejs: pikselowy krój, nowy HUD, karty w ramkach, „Moje przedmioty” na ekranie końca `#upgrade` `#interfejs` `#hud`

**Decyzja właściciela (12.11.2026)** `#decyzja`: po U6 „zbliżamy się do idealnej wizji. scalaj i lecimy dalej” — etap U7 wg `docs/UPGRADE.md`.

**Co powstało**
- **Jeden pikselowy krój** (`core/pixelFont.ts`, bez silnika): wersaliki 5×7, małe litery z wydłużeniami, wszystkie polskie litery (akcent nad wersalikiem z pustym wierszem odstępu, ogonki pod linią), cyfry o jednej szerokości (liczby w HUD-zie nie skaczą), interpunkcja i symbole gry (★ ◆ ▶ → × … 💬). Znak spoza fontu traci akcent (é → e) albo staje się „?”. Warstwa Phasera (`ui/PixelFont.ts`) wypala z tych danych teksturę z obrysem 1 px `#1b1a22` — osobną dla każdej barwy (małe, ok. 900×14 px), więc tak samo działa w WebGL i na płótnie. `ui/UiText.ts` to BitmapText z `setColor` i polem kliknięcia z marginesem. Wielkość = całkowita skala pikseli fontu (1 drobny, 2 zwykły, 3–4 tytuły). Czcionka systemowa zniknęła ze wszystkich ekranów gry i z napisów w świecie (schody, kapliczka, elity, okrzyki bossów, unoszące się liczby); zostaje tylko w okienkach DOM (F9, czat) i na ekranie Safari. Przyciski telefonu rysują ten sam krój na płótnie nakładki.
- **Nowy HUD** (`scenes/HudScene.ts`, liczby w `config/uiConfig.ts` `HUD_LAYOUT`): portret bohatera 1:1 w ramce z nitami, nad paskami nagłówek „Piętro N · modyfikator”, pasek HP z liczbą w środku, dash, ładunki i promień jako paski z rampą (światło–barwa–cień, `ui/UiFrame.ts`), ultimate w ramce obok HP (gotowe — obwódka miga skokowo, bez tego przy „mniej błysków”), złoto z monetą w skali 2, cel piętra, sloty przedmiotów w ramkach (`ui/ItemSlotView.ts`). Minimapa dostała ramkę, wnętrze dalej ledwie przyciemnione (krok 147). Pasek bossa w ramce z czerwonymi nitami; karta wejścia bossa i kreski faz z U6 piszą nowym krojem. Panel partnera w co-opie ma portret i ten sam styl.
- **HUD nie zasłania walki** (STYLEGUIDE §13.10, `systems/hudText.ts`): pełna podpowiedź celu („znajdź komnatę bossa…”) przez 6 s po zmianie celu, potem skrót („Wrogowie: 5”, „Schody otwarte”); opis modyfikatora piętra przez 9 s, potem sama nazwa; linia sterowania tylko przez pierwsze 25 s runu.
- **Telefon:** drobne napisy HUD-u w skali 2 (płótno jest tam pomniejszone), paski schodzą niżej. Ten sam wygląd, inny rozmiar.
- **Karty nagrody** (`scenes/RewardScene.ts`): pikselowa ramka w barwie rodzaju, nity, cokół pod ikoną, kropki postępu jako romby z pełnych pikseli zamiast kółek, wstążka jako mała ramka, przy rodzaju znak (★ efekt broni, ◆ relikwia). Najechanie/pad — jasna ramka.
- **Pauza, menu, wybór bohatera i co-opu w jednym stylu:** panele i karty w tej samej ramce (`ui/FrameRect.ts` — prostokąt Phasera rysowany ramką, bez zmian w logice ekranów), „Moje przedmioty” z ikoną przy każdym przedmiocie.
- **Ekran końca runu** (śmierć i ZWYCIĘSTWO): pod wynikiem **podpis runu** (`systems/runSignature.ts`: bohater/drużyna, tryb, ziarno, liczba przedmiotów i przemian — ziarno pozwala powtórzyć układ pięter) i rząd **„Moje przedmioty”** w ramkach jak w HUD-zie. Komunikat R / C / M drobniejszy, żeby mieścił się w szerokości.

**Decyzje:** ekran startowy nietknięty (logo z kroku 34 dalej z `core/pixelArt.ts`). Barwy UI z palety ekranu startowego (`UI_PALETTE`). Bez flagi starego HUD-u: krój dotyka wszystkich ekranów, a dwie wersje każdego podwoiłyby kod — wycofaniem jest `main` (stary interfejs do scalenia paczki). Format zapisu bez zmian (podpis runu liczy się z bieżącego runu, bez nowych pól w zapisie).

**Testy:** `tests/core/pixelFont.test.ts` (komplet polskich liter i cyfr, piksele w komórce, akcenty nie dotykają liter, cyfry jednej szerokości, zastępowanie znaków, **każdy znak z napisów gry ma kształt w foncie**, mierzenie i łamanie linii), `tests/systems/hudText.test.ts` (cel pełny/krótki, nagłówek z modyfikatorem, wygaszanie), `tests/systems/runSignature.test.ts` (podpis, tryby, odmiana liczebników); pas ekranu śmierci przesunięty pod nowy HUD (`deathScreen.test.ts`).

**Weryfikacja:** `npm run build` (3024 testy); `npm run smoke -- --floors 3 --seeds 1` i `-- --coop --floors 2` bez błędów; Playwright: HUD (PC, telefon, co-op z botem), boss, karty po bossie, pauza i „Moje przedmioty”, wybór bohatera, ekran śmierci i zwycięstwa. Zrzuty: `/mnt/project-files/screens/krokU7-interfejs/` (arkusz HUD-u przed | po). `npm run perf` pominięty (HUD to kilkadziesiąt prostokątów i napisów bitmapowych). **Czeka na ocenę właściciela.**

## Krok U7a — Krój z głębią: cień, rampa lica, grube tytuły i podkładki pod napisami HUD-u `#upgrade` `#interfejs` `#ocena`

**Ocena właściciela po U7 (12.11.2026) `#ocena`:** „czcionka jest tragiczna. zero głębi i odróżnienia od całości ekranu. powinna być wyraźna acz dyskretna z wyraźną manifestacją”.

**Co powstało:**
- Lico litery z rampą: górne wiersze rozjaśnione w stronę kremu, dolne przyciemnione (`UI_FONT_RAMP`), pod obrysem cień przesunięty o piksel w prawo i w dół — litera „stoi” nad sceną.
- Gruby krój: kreski 2 px; piksel nie dostaje sąsiada, gdy zalałby jednopikselowe światło. M, W, m, w mają własne, szersze wzory (`FONT_BOLD_GLYPHS` w `core/pixelFont.ts`), bo przesunięcie robiło z nich H i N.
- Podkładki pod napisami HUD-u (`drawTextPlate` w `ui/UiFrame.ts`, `UI_TEXT_PLATE`): ciemny, półprzezroczysty prostokąt ze ściętymi rogami, gaśnie razem z napisem.
- Trzy warianty do porównania w grze (`UI_FONT_STYLES`, `?font=a|b|c`): A „Kuty” — wszystko grubo, bez podkładek; **B „Tytuły kute, tabliczki” (domyślny)** — drobne napisy zwykłą kreską, większe (skala ≥ 2) grubą, podkładki; C „Lekki na tabliczce” — zwykła kreska z głębią i podkładki. Tekstura fontu zależy od wariantu, barwy i grubości; `UiText.setFontSize` przełącza grubość.

**Decyzje:** domyślny B — tytuły i menu mają „manifestację”, drobne napisy HUD-u zostają dyskretne, a podkładka oddziela je od jasnej posadzki. Po wyborze właściciela zbędne warianty można usunąć.

**Testy:** wzory grubego kroju są szersze od zwykłych i mają kreski 2 px na brzegach. `npm run build`, smoke solo.

**Weryfikacja:** zrzuty HUD-u, pauzy i kart nagrody we wszystkich wariantach — `/mnt/project-files/screens/krokU7-interfejs/U7a-kroj-warianty.png`.

## Krok U7b — Wersaliki według napisu POLEGŁEŚ: cienki obrys krzyżem, barwny cień, rampa lica, większy HUD `#upgrade` `#interfejs` `#ocena` `#decyzja`

**Ocena właściciela po U7a (12.11.2026) `#ocena`:** „nie no wszystkie są złe. zbyt pixelowe, zbyt pionowe, bez obramowania jak np napis »poległeś« który fine tuningowaliśmy jakiś czas”. Warianty `?font=a|b|c`, pogrubienie i podkładki z U7a usunięte.

**Co powstało:**
- Makiety czterech kierunków na tle gry (`/mnt/project-files/screens/krokU7-interfejs/U7b-kierunki-kroju.png`): 1 — wersaliki według recepty POLEGŁEŚ w pikselowym kroju, 2–4 — gładkie kroje (Alegreya Sans SC, Cinzel, Pixelify Sans), które wymagałyby rysowania napisów nad płótnem 960×540 w pełnej rozdzielczości ekranu. **`#decyzja` właściciel wybrał 1 — „wersaliki jak POLEGŁEŚ” w całej grze.**
- Wszystkie napisy interfejsu wersalikami (`toCapsText` w `core/pixelFont.ts`, `UiText.setText`).
- Recepta POLEGŁEŚ dla każdej wielkości (`fontLook`, `rampIndex` w `core/pixelFont.ts`, liczby w `UI_FONT_LOOK`): tekstura fontu rysowana od razu w docelowej skali (para barwa × wielkość), obrys = ¼ piksela fontu (min. 1 px) krzyżem, bez rogów; cień = lico przesunięte w dół o 2 obrysy w ciemnym odcieniu barwy; lico paskami po 2 px od jasnego wierzchu do ciemnego spodu; odstęp liter +½ piksela fontu. Przy pikselu 8 daje dokładnie obrys 2 i cień 4 jak POLEGŁEŚ.
- HUD w skali 2 także na PC (`HUD_LAYOUT.textScale`): obrys jest wtedy cieńszy od kreski litery. Złoto w skali 3, dopisek wyrównany do spodu cyfr. Nagłówek piętra to sama nazwa modyfikatora; opis ma własną linię pod przedmiotami (`floorModifierNote`), gaśnie po 9 s, a wiadomość o nowym przedmiocie schodzi pod nią.
- `UiText.setLetterSpacing`/`setLineSpacing` przeliczają odstęp z pikseli fontu na płótno (font nie jest już skalowany, więc układ ekranów się nie zmienił).

**Do zrobienia po ocenie:** drobne napisy w skali 1 (opisy na kartach nagrody i wyboru bohatera, podpis runu, linia sterowania) mają nadal obrys grubości kreski — w skali 2 nie mieszczą się w obecnym układzie kart; do decyzji, czy przebudować karty pod większe napisy.

**Testy:** recepta (piksel 8 → obrys 2, cień 4; piksel 1 → obrys 1; odstęp przy pikselu 2), rampa (akcent — pierwszy ton, spód i ogonek — ostatni), wersaliki po polsku, nagłówek i opis modyfikatora. `npm run build`, smoke solo i co-op.

## Krok U7c — HUD mniejszy i oszczędniejszy, mocniejsza rampa i cień liter `#upgrade` `#interfejs` `#hud` `#ocena`

**Ocena właściciela po U7b (12.11.2026) `#ocena`:** „napisy w HUD są za duże, zero cieniowania! Zobacz jak ponad pół ekranu zajmuje zbędna informacja. gdzie masz cieniowanie?”

**Co się zmieniło:**
- Drobne napisy HUD-u na PC wracają do skali 1 (`HUD_LAYOUT.textScale.pc`; telefon dalej 2). W skali 2 zostaje tylko krótki nagłówek piętra i złoto.
- Mniej tekstu: cel zawsze w skrócie („WROGOWIE: 6”, „SCHODY OTWARTE”, `objectiveLongMs` 0), przy złocie w zwykłym runie brak dopisku „wynik”.
- Cieniowanie liter: rampa lica dwa razy mocniejsza (od kremowego wierzchu do ciemnego spodu, `UI_FONT_LOOK.ramp`), cień jaśniejszy od obrysu (ciemny odcień barwy napisu, `shadowDarken` 0,5) — widać go jako „wyciągnięcie” litery jak w POLEGŁEŚ.

**Testy:** dopisek złota w zwykłym runie pusty. `npm run build`, smoke solo.

## Krok U7d — Powrót do prostego HUD-u: czytelnie, bez fajerwerków `#upgrade` `#interfejs` `#hud` `#ocena`

**Ocena właściciela po U7c (12.11.2026) `#ocena`:** „jak my tak zboczyliśmy z podstawowego widoku? ma być czytelnie bez fajerwerków. to z pierwszego screena jest odrażające — to ma najważniejsza informacja? dłuższa niż pasek zdrowia?”

**Co się zmieniło:**
- Nad paskiem zdrowia tylko krótki numer piętra („PIĘTRO 3”), drobnymi literami — jak w HUD-zie sprzed U7. Pasek zdrowia jest najważniejszym i najdłuższym elementem.
- Modyfikator piętra we własnej linii pod przedmiotami: przez 9 s z opisem, potem sama nazwa przygaszona (`floorModifierNote`).
- Złoto w skali drobnych napisów, obok monety.
- Drobne napisy (piksel fontu 1–2: HUD, menu, opisy) mają płaskie lico z obrysem, bez cienia i rampy; cień i rampa zostają od piksela 3 (tytuły: PAUZA, nazwy na kartach, POLEGŁEŚ) — `UI_FONT_LOOK.effectsFromPx`.

**Testy:** recepta (drobne napisy bez cienia i rampy), linia modyfikatora. `npm run build`, smoke solo.

## Krok U7e — Żywe wskaźniki klasy pod paskiem zdrowia, bez portretu i napisu piętra `#upgrade` `#interfejs` `#hud` `#ocena`

**Ocena i prośba właściciela po U7d (12.11.2026) `#ocena`:** „zepsuliśmy cały feel… pozbądź się tej szkaradnej miniaturki i napisu piętro 1. przetwórz te charge dasha i strzały na coś żywego — w przypadku barby krwistego, czarki magicznego, a łucznika naciągniętej cięciwy etc. usuń tekst o pokonanych wrogach — co on w ogóle oznacza? umieść pod zmodyfikowanym paskiem hp zdobyte itemy i golda”.

**Co powstało:**
- Lewy panel od góry: pasek zdrowia (ultimate obok), żywe wskaźniki klasy, złoto, zdobyte przedmioty; pod nimi tylko cel, gdy coś znaczy (schody otwarte, „naciśnij E”), modyfikator piętra i wiadomość o przedmiocie. Portret i napis piętra usunięte.
- Wskaźniki w motywie klasy (`config/hudGaugeConfig.ts`, ruch w `systems/hudGauges.ts`, rysunek `ui/ClassGauges.ts`):
  - barbarzyńca — dash to żyła: krew płynie do czoła wypełnienia, gotowa żyła bije jak serce („lub-dub”); ładunki strzału to krople krwi wypełniające się od dołu, pełne z odblaskiem (ikony ładunków usunięte w U7f);
  - Czarodziejka — dash i promień to strumienie magii z płynącymi iskrami (promień w działaniu jaśniejszy i szybszy); kule to fioletowe kule z wędrującym błyskiem;
  - łucznik — dash to cięciwa między końcami ramion: luźna zwisa, gotowa jest napięta i chwilę drga; ładunki to łuki, których cięciwa naciąga się w trakcie ładowania, a gotowy łuk ma strzałę na cięciwie.
- Bicie serca wyłącza „Ogranicz błyski”.
- Cel w zwykłej walce bez tekstu (dawne „Wrogowie: N”) — `objectiveHint` daje pusty skrót poza schodami.

**Testy:** `tests/systems/hudGauges.test.ts` (motyw z broni, bicie serca, przepływ i iskry w wypełnionej części, ugięcie i drganie cięciwy, wiersze ładunku i naciąg łuku), cel bez liczby wrogów. `npm run build`, smoke solo i co-op.

## Krok U7f — Bez ikon ładunków strzału `#upgrade` `#interfejs` `#hud` `#ocena`

**Ocena właściciela po U7e (12.11.2026) `#ocena`:** „nie no co?! te bukłaki/krople krwi to nasz dash?” → „zrezygnujmy całkowicie z tego widoku. usuń te charge bukłaki… nie daje to żadnej informacji a wprowadza dezinformację”.

**Co się zmieniło:** ikony ładunków (krople krwi, kule Czarodziejki, łuki łucznika) usunięte z HUD-u u wszystkich klas razem z kodem i wzorami. Pod paskiem zdrowia zostaje pasek dasha w motywie klasy (u Czarodziejki też promień), a zaraz pod nim złoto i przedmioty.

**Testy:** `npm run build`, smoke solo.

## Krok U7g — Pierwszy boss to Slimer `#upgrade` `#interfejs` `#krol-szlamu` `#decyzja`

**Decyzja właściciela (12.11.2026) `#decyzja`:** „niech zostanie jak jest. [wyrzuć] informację o strażniku piętra czy kolejnego bossa. to jest Slimer”.

**Co się zmieniło:** pierwszy boss nazywa się **Slimer** (tytuł „Król Szlamu” zostaje) — karta wejścia, pasek bossa i podpisy pokazują „SLIMER” zamiast ogólnego „STRAŻNIK PIĘTRA”. Napis nad kartami nagrody to „BOSS POKONANY” zamiast „STRAŻNIK POKONANY” dla każdego bossa. Identyfikator bossa (`BossId.FloorGuardian`) i zapisy postępu bez zmian. HUD bez zmian.

**Testy:** `npm run build`.

## Krok U7h — Fazy bossa bez komunikatów `#upgrade` `#interfejs` `#hud` `#ocena`

**Ocena właściciela (12.11.2026) `#ocena`:** „nie no nie informujmy gracza o fazach, jest to zbyt transparentne i za mało się zmienia by to komunikować”.

**Co się zmieniło:** pasek bossa nie pokazuje już dopisku „· FAZA x/y” ani kresek progów i ich rozbłysku (pojedynczy boss i duet). Zostaje imię i okrzyk wściekłości („SLIMER — WŚCIEKŁY!”) oraz plansza przy wściekłości. Usunięty rysownik `effects/BossPhaseBar.ts`; `BOSS_PHASE_MARKS` ma już tylko `minGap` (progi faz dalej liczy `BossFight.phaseMarks`, ale HUD ich nie używa).

**Testy:** `npm run build`, kadry paska Slimera i pajęczego duetu.

## Krok U5b — Postacie 2.0: Czarodziejka, łucznik, Totem i znaczniki co-opu `#upgrade` `#postacie` `#decyzja`

**Decyzja właściciela (12.11.2026, wieczór)** `#decyzja`: „wdrażać, co nie wymaga mojej konsultacji, i zobaczymy jutro rano”. Pilot barbarzyńcy (U5a) scalony bez osobnej oceny; reszta U5 wg rekomendacji.

**Co powstało**
- **Czarodziejka i łucznik 2.0** (`tools/hero_v2_sprites.py`, arkusze `sorceress_v2.png`, `archer_v2.png`): kolumny 0–7 skopiowane bez zmian ze starych arkuszy, nowe stany w tym samym układzie co u barbarzyńcy — bezruch (Czarodziejka: włosy falują, kryształ ładuje się i rozjaśnia; łucznik: peleryna faluje, łuk opada), trafienie, dash (u Czarodziejki w arkuszu, ale niewidoczny — jej dash to teleport) i śmierć z leżącym ciałem (suknia i rozsypane włosy z kosturem obok; łucznik z łukiem i wysypanym kołczanem). Barwa klasy jest już na sylwetce (suknia z kroku 181, zielona peleryna), więc bez nowych akcentów.
- **Totem łucznika** (`tools/totem_sprites.py`, `totem.png`): rzeźbiony słup z głową jastrzębia, skrzydłami z desek, zieloną wstęgą i wbitymi strzałami; wyrasta z ziemi (3 klatki), potem oczy pulsują złotem wabika. Pierścień wabika, cień i pasek czasu zostają z figur. Strzały lecą z oczu (`ULTIMATE_VISUAL.totem.height` 25).
- **Rozróżnianie bohaterów w co-opie:** nad każdym żywym bohaterem trójkąt w barwie gracza z HUD — P1 zielony, P2 (i bot) niebieski (`COOP_CONFIG.seatMarker`). Co-op wymaga różnych klas, więc „ten sam bohater w innym akcencie” nie występuje.
- Wyłącznik `HERO_SPRITES_V2` obejmuje wszystkich trzech bohaterów i totem.

**Testy:** `tests/config/heroSpritesV2.test.ts` dla trzech par arkuszy (ta sama komórka, dotychczasowe animacje w tych samych kolumnach, nowe stany istnieją).

**Weryfikacja:** `npm run build` (3049 testów); `npm run smoke` solo, `--coop` i `--bot`; w przeglądarce łucznik z botem-Czarodziejką: totem, znaczniki P1/P2, leżąca Czarodziejka. Zrzuty: `/mnt/project-files/screens/krokU5b-postacie/`. **Czeka na ocenę właściciela.**

## Krok U5c — Bez podpowiedzi elit i zasadzki, słabszy totem `#upgrade` `#ocena` `#decyzja`

**Ocena właściciela (13.11.2026, po testach podglądu)** `#ocena` `#decyzja`:
1. „Pozbądźmy się tego powiadomienia z opisem elitarnego mobka — napis nad nim »wampiryczny« dosyć jasno daje do zrozumienia.”
2. „Nie potrzeba też opisu z pokoju duchów. Ten room miał pełnić funkcję zaskoczenia, nie musimy tłumaczyć graczom, co się dzieje.”
3. „Totem jest zbyt OP.”

**Co zmienione**
- **Elity bez komunikatu:** `ELITE_VISUAL.announceSpotted = false` — napis cech nad wrogiem zostaje, opis na środku ekranu znika.
- **Zasadzka bez napisów:** `AMBUSH_ANNOUNCE = false` (`config/ambushConfig.ts`) — żadnego tekstu przy zamknięciu krat, falach, eterycznych strzałach, wstędze, wielkim duchu, ucieczce przedmiotu do bossa ani nagrodzie. Mechanika bez zmian.
- **Totem słabszy** (`config/heroConfig.ts`): 5 s zamiast 7, strzał co 0,6 s zamiast 0,4, 10 obrażeń zamiast 12 — ok. 83 obrażeń zamiast 210 i o 2 s krócej przejmuje wrogów i bossów.

**Weryfikacja:** `npm run build`, `npm run smoke`.

## Krok U11a — System wag, wersja lekka: combo, pęknięcia i atak kary `#upgrade` `#wagi` `#decyzja`

**Decyzja właściciela (14.11.2026)** `#decyzja`: po pytaniu „Czy nie utrudnimy odbioru i zrozumienia?” — wersja lekka z `docs/WAGI.md` §11: trzy zasady widoczne na ekranie w sekundę. Oddech, automatyczna garda i Zadyszka odłożone.

**Co powstało**
- **Szala** (`systems/CombatScale.ts`, czysta logika; liczby w `config/combatWeightConfig.ts`):
  - *Passa* — każdy atak, który trafi choć jedno stworzenie, to +1 (zamach w pięciu wrogów i trafiona cała salwa to nadal +1). Progi 4/8/12 trafień = +10/20/30% obrażeń. Pudło (cios, strzała, kula albo impuls promienia bez trafienia) i 2,5 s bez trafienia zbijają Passę o jeden próg. Kokony, urny i purchawki się nie liczą.
  - *Odsłonięcie* — przyjęty cios zeruje Passę i dodaje pęknięcie (do III, +12% obrażeń w nas za każde). Dwa nasze trafienia zdejmują jedno pęknięcie (dopóki są pęknięcia, Passa nie rośnie), a 5 s bez ciosu też jedno — zapas, żeby III nie trwało wiecznie.
- **Atak kary** (`ai/PunishPlanner.ts` — kto i kiedy, własny strumień RNG `PUNISH_SEED_SALT`; `combat/PunishManager.ts` — wykonanie): przy pęknięciach III jeden wróg z linią wzroku dostaje okno, najwyżej raz na 6 s. Kiter: *przeszywający strzał* — cienka czerwona linia celownika idzie za bohaterem 0,45 s, ostatnie 0,25 s stoi (gruba linia), potem szybki pocisk przez innych wrogów do muru, ×2 obrażeń. Rusher i Czyhacz: *taran* — czerwony pas na posadzce 0,7 s, rozbieg po prostej, ×1,8 obrażeń i mocny odrzut; wbity w ścianę stoi ogłuszony (efekt jak u Tarczownika, `ShieldCharge` użyte ponownie). Nad karzącym miga czerwone „!!”, a on sam ma jasnoczerwony odcień. Bez bloku — ratuje dash (i zasłona). Stworki nawały, czerwie, upiory, Gniazdownik, Tarczownik i bossowie nie karzą (bossowie — U11b).
- **Sygnalizacja przy bohaterze** (`effects/WeightFx.ts`, bez HUD-u, bez krwi): licznik „×N” obok postaci od 2 trafień (szary → biel na I → złoto na II → większy, w barwie klasy na III), na progu podskok i coraz wyższy ton; utrata progu rozsypuje licznik. Pęknięcia to 1–3 czerwone rysy-zygzaki na obrysie bohatera, pulsujące tym szybciej, im ich więcej; przy III niski puls. Czerwień kary rysowana nad mrokiem. Nowe dźwięki: `StreakTier1–3`, `CrackPulse`, `PunishWarn`, `PunishStrike`.
- **Wpięcie:** `Player.weights` (mnożnik obrażeń w `takeHit`), `HeroCombat` liczy trafienia i pudła wszystkich ataków głównych i mnoży ich obrażenia (cios, strzał barbarzyńcy, kule, strzały, salwa, promień); pociski zgłaszają koniec lotu przez `ShotFlight.tally`. Fala ostrza, rozprysk, Supernowa, totem, Burzowy pęd i ultimate nie liczą się do Passy. W co-opie każdy bohater ma własną Szalę; strzał i taran kary ranią każdego żywego bohatera na swojej drodze. Śmierć, powalenie i nowe piętro zerują Szalę.
- **Wyłącznik:** `?wagi=0` (gra jak przed krokiem), `?wagi=1`, domyślnie `COMBAT_WEIGHT_CONFIG.enabled = true`.
- **Poprawka przy okazji:** `public/do-oceny.html` na `upgrade-fable` miał nierozwiązany konflikt scalenia (lista się nie wyświetlała) — scalony; dopisana pozycja U11a.

**Decyzje w trakcie**
- Passa III na razie daje tylko +30% i wyróżniony licznik; „ciężkie ciosy” (przebicie pancerza zamachu, ogłuszenie) wejdą w U11b razem z wagami ataków wrogów — dziś nie ma jeszcze pancerza, który mogłyby przebijać.
- Pęknięcie dodaje każde przyjęte trafienie (także pułapka czy pocisk bossa) — jedna zasada „dostajesz, to pękasz”.

**Testy:** `tests/systems/combatScale.test.ts` (progi, pudło, spadek po przerwie, pęknięcia i ich zdejmowanie, salwa liczona raz, wyłącznik, `?wagi`), `tests/ai/PunishPlanner.test.ts` (kto karze, pierwszeństwo strzelca, linia wzroku i zasięg, przerwa 6 s, determinizm, fazy celownika).

**Weryfikacja:** `npm run build` zielony; w przeglądarce (`window.__game`): licznik ×9 (złoto) i ×13 (III), przeszywający strzał z linią i zamrożeniem trafia (−22 HP przy III), taran po pasie trafia (−38 HP), `?wagi=0` — Szala wyłączona, bez menedżera kary; `npm run smoke -- --floors 3 --seeds 1` — trzej bohaterowie bez błędów.

## Krok U8a — Wydarzenia w pokojach: pochodnia, sakiewka, ciemny pokój `#upgrade` `#rozgrywka` `#wydarzenia`

Etap U8 („Rozgrywka”) z `docs/UPGRADE.md`, ustalenie 6: lek na „grę powtarzalną” to wydarzenia w pokojach i przeklęta skrzynia. Prośba właściciela 14.11: „wdrażaj wszystkie zaplanowane zmiany” — wybrana rekomendowana ścieżka z audytu.

**Co powstało**
- **Plan** (`systems/RoomEvents.ts`, liczby w `config/roomEventConfig.ts`, własny strumień RNG `ROOM_EVENT_SEED_SALT`): wydarzenia dostają tylko pokoje z nawałą; na piętrze najwyżej 1/2/2/2/3/3/3 (piętra 1–7), każde z szansą 80%, rodzaje bez powtórzeń, co najmniej jeden pokój nawały zostaje zwykły. Dwa runy tym samym bohaterem mają inny układ wydarzeń (test na 20 seedach).
- **Pochodnia** — „zabij, zanim zgaśnie”: z przebudzeniem nawały na środku pokoju staje żelazny słup z płomieniem pochodni biomu (bez kolizji). Płonie 10 s + 7,5 s na falę; płomień i jego światło maleją, w ostatniej ćwierci migocze. Pokój wybity przed zgaśnięciem — płomień bucha i sypie złotem (18 + 5 na piętro). Zgasła — mrok jak w zasadzce do końca walki, bez nagrody.
- **Sakiewka** — „złoto ucieka”: 0,3 s po wejściu z dala od bohatera wyskakuje sakiewka na nóżkach (`purse` w `tools/loot_sprites.py`). Ucieka od bohaterów w promieniu 150 px (135 px/s — wolniej od najwolniejszej Czarodziejki), ślizga się po murach, więc da się ją zagnać w róg; dalej błądzi. Złapana dotykiem pęka złotem (24 + 7 na piętro); po 13 s (ostatnie 3 s miga) zapada się w posadzkę.
- **Ciemny pokój**: po wejściu światło gaśnie (mrok zasadzki, płynnie), wraca po wybiciu pokoju; za przetrwanie złoto (14 + 4 na piętro).
- **Bez napisów** — reguła widać w pokoju (uwaga właściciela 13.11 przy zasadzce: „pokój ma zaskakiwać, nie tłumaczyć”). Złoto to zwykły łup, który leci do bohatera.
- **Wpięcie:** `combat/RoomEventManager.ts` budzi się z nawałą (`HordeManager.roomPhase`), „wybity” = nawała skończona i żaden wróg w pokoju. Mrok idzie osobnym źródłem warstwy zasadzki (`LightingOverlay.setDread(…, 'room-event')`, przy kilku źródłach działa najsilniejsze). Światło pochodni trafia do oświetlenia piętra. W co-opie sakiewkę łapie każdy bohater, mrok działa, gdy ktokolwiek jest w pokoju.
- **Wyłącznik:** `ROOM_EVENT_CONFIG.enabled` i lista `kinds`; `?event=torch|purse|dark` — każdy pokój nawały dostaje to wydarzenie (run testowy). Diagnostyka: `diag.note('room-event', …)`.
- Atlas łupów dostał też klatki przeklętej skrzyni (krok U8b) — rząd dużych klatek ma teraz szerokość 320 px.

**Testy:** `tests/systems/roomEvents.test.ts` — limit na piętro i zwykły pokój w zapasie, determinizm i różnorodność między seedami, wyłącznik i `?event`, złoto z piętrem, pochodnia (wygrana raz, zgaśnięcie, promień światła), sakiewka (ucieczka, błądzenie, mur, złapanie, punkt startu).

**Weryfikacja:** `npm run build` zielony; w przeglądarce (piętro 3, seed 7 i piętro 1, seed 11): pochodnia budzi się z nawałą i maleje, wybicie pokoju daje złoto (28 na piętrze 3), skrócona pochodnia gaśnie i zapada mrok 0,85; sakiewka ucieka i po złapaniu daje złoto; ciemny pokój zapada w mrok 0,9 i jaśnieje po wybiciu. Bez błędów w konsoli.

## Krok U8b — Przeklęta skrzynia `#upgrade` `#rozgrywka` `#przekleta-skrzynia`

Drugi lek na „grę powtarzalną” z ustalenia 6 (`docs/UPGRADE.md`) i „pokoje ryzyka” z backlogu po kroku 41g. W odróżnieniu od zasadzki to **wybór gracza**: skrzynię można ominąć.

**Co powstało**
- **Plan** (`systems/CursedChest.ts`, liczby w `config/cursedChestConfig.ts`, strumień RNG `CURSED_CHEST_SEED_SALT`): na piętrze najwyżej jedna skrzynia — szansa 35% na piętrze 1, 60% na 2–3, 70% dalej. Stoi w zwykłym pokoju bez kapliczki i bez kryjówki Czyhacza, najpierw w ślepej odnodze, kafel na północ od środka (środek bywa zajęty przez pochodnię z U8a).
- **Wygląd** (`tools/loot_sprites.py`, atlas łupów): drewniana skrzynia z okuciami, zamek z fioletowym okiem i przerywany fioletowy pierścień klątwy (puls 4 klatki) + skrzynia otwarta.
- **Otwarcie** (`world/CursedChestSite.ts`): przy skrzyni podpowiedź „[E] Otwórz” w fiolecie (jak kapliczka — to decyzja gracza, więc klawisz trzeba pokazać; E działa też z pada i przyciskiem na telefonie przez `canInteract`). Otwarcie budzi klątwę: 2 elity (od piętra 4 — 3) wychodzą z fioletowych znaczników w pierścieniu 2 kafli wokół skrzyni (0,7 s telegrafu, 0,5 s biernego wychodzenia). Archetypy Rusher/Kiter w wariancie biomu, cechy z puli elit piętra w liczbie z pętli wieży. Elity mają zwykły łup elit.
- **Nagroda**: po wybiciu klątwy skrzynia wyrzuca przedmiot z puli otwierającego (bez przedmiotów, które nic mu nie dadzą — krok 117) i złoto (20 + 6 na piętro). Bez napisu „klątwa zdjęta” — nagrodą mówi sam łup.
- **Wyłącznik:** `CURSED_CHEST_CONFIG.enabled`; `?chest=1` — skrzynia na każdym piętrze (run testowy).
- Nowy rodzaj przedmiotu nie powstał — skrzynia daje przedmioty z istniejącej puli.

**Testy:** `tests/systems/cursedChest.test.ts` (miejsce na posadzce zwykłego pokoju z dala od kapliczki, szansa wg piętra, wyłącznik i wymuszenie, skład klątwy, pierścień wyjścia, stan: otwarcie raz i zdjęcie po wybiciu); `startOverrides.test.ts` — `?event` i `?chest`.

**Weryfikacja:** w przeglądarce (piętro 4, seed 5, Czarodziejka, `?chest=1`): podpowiedź przy skrzyni, E otwiera, 3 elity (Ognisty, Wybuchowy, Wampiryczny) wychodzą ze znaczników, po ich wybiciu wypadły Buty i złoto (+78 z łupem elit). Bez błędów w konsoli.

## Krok U8c — Przemiana Butów: Rozdeptanie `#upgrade` `#przemiany`

Ustalenie 7 z `docs/UPGRADE.md` (rekomendacja audytu, „pasuje do nawały”): 3. kopia Butów to **Rozdeptanie** — dash przez wrogów rani ich i odrzuca na boki. Bez nowego przycisku i bez zmian w pułapkach i plamach bossów (powód odrzucenia lewitacji w kroku 151). Propozycja do oceny na podglądzie.

**Co powstało**
- `ITEM_EVOLUTION.items[Boots]` i `ITEM_EVOLUTION.stomp` (`config/itemEvolutionConfig.ts`): 14 obrażeń za dotknięcie (ok. 2/3 ciosu barbarzyńcy), +4 za każdą kopię ponad trzecią, odrzut 320 (po połowieniu odrzutu wrogów z U4e — ok. 160), dash szerszy o 6 px. Buty dalej bez limitu kopii, prędkość rośnie do dawnego limitu +60%.
- `WeaponEffects.evolved.stomp`; `DashStrike.sideKnockback` — odrzut prostopadle do toru dasha, w stronę, po której stoi cel (tłum rozstępuje się na boki). `DashSweep` dostał opcjonalne `heading` i `sideKnockback`, Burzowy pęd bez zmian (bez odrzutu); oba się sumują.
- `HeroCombat.resolveDashStrike` dodaje obrażenia Rozdeptania, `DashController.heading` / `Player.dashHeading()` podają kierunek dasha. Każdy cel raz na dash — jak w Burzowym pędzie.
- Karta nagrody pokazuje przemianę przy 3. kopii, a Buty z 1–2 kopiami znów mogą być kartą rozwoju.
- Buty po limicie prędkości zostają w puli kart i kapliczki (krok 117 je usuwał) — każda kolejna kopia wzmacnia Rozdeptanie.

**Uwaga:** dash Czarodziejki to teleport (`dash.blink`) — rani tylko wrogów w miejscu startu i lądowania; do oceny, czy jej Rozdeptanie nie powinno działać na całej linii skoku.

**Testy:** `tests/systems/itemUsefulness.test.ts` (Buty w puli po limicie prędkości), `tests/systems/itemEvolution.test.ts` (Buty mają przemianę, karta przemiany i rozwoju, efekt od 3. kopii, wzrost z kolejnymi), `tests/systems/dashStrike.test.ts` (kierunek odrzutu, Burzowy pęd bez odrzutu, każdy cel raz na dash).

**Weryfikacja:** w przeglądarce (`?items=boots*3`, łucznik, piętro 2): efekt włączony, dash przez wroga zabrał mu 14 HP. Bez błędów w konsoli.

## Krok U8d — Skok pajączka `#upgrade` `#matka-pajakow` `#grzybnia`

Z backlogu audytu upgradu („skok pajączka do bohatera — podnosi trudność, czyli zgodnie z kierunkiem”, etap U8).

**Co powstało**
- `SpiderlingDefinition.leap` (`core/bossTypes.ts`), liczby w `SPIDER_QUEEN.spiderling.leap` (`config/bossConfig.ts`): pajączek, który dobiegnie na 90 px, **przysiada** na 0,22 s (staje, spłaszcza się i patrzy na bohatera — telegraf), potem **skacze** z prędkością ×3 przez 0,26 s w miejsce, gdzie bohater stał w chwili wybicia, i po lądowaniu od razu zapala lont (zapłon i wybuch bez zmian). Uskok w bok w czasie przysiadu albo lotu ratuje — pajączek wyląduje obok.
- `ai/SpiderlingBrain.ts`: fazy `Crouching` i `Leaping`, decyzja z `speedMultiplier`; `entities/Spiderling.ts` — przysiad i lot czytelne skalą sprite'a (lot ×1,25 — „nad ziemią”).
- Dotyczy wylęgu Matki Pająków i pajączków z kokonów Grzybni (ta sama definicja). Żuki Brudnej Wiedźmy nie skaczą (`withoutLeap`).

**Testy:** `tests/ai/SpiderQueen.test.ts` — przysiad, wybicie w zapamiętane miejsce, lot z mnożnikiem, zapłon po lądowaniu; żuki bez skoku. Dawne testy pościgu i zapalnika bez zmian.

## Krok U8e — Pomiar bohaterów botem i fale nawały w małym pokoju `#upgrade` `#balans`

Plan U8: „pomiar siły 3 bohaterów botem z raportem”.

**Co powstało**
- `tools/balance.mjs`: bot-partner (`?bot=<bohater>`, krok 149) walczy sam, pierwszy gracz stoi bierny i nietykalny. Mierzy arenę bossa każdego piętra (obrażenia na sekundę, utracone HP, powalenia) i pierwszy pokój z nawałą na piętrach 1, 3 i 5 (czas wybicia). Opcje `--heroes`, `--floors`, `--seconds`, `--only boss|horde`, `--out docs/balance`.
- Raport: `docs/balance/U8e-2026-11-14.md`. Barbarzyńca bije najmocniej (54–72/s) i najszybciej traci HP, Czarodziejka najsłabiej na bossach (25–43/s, ok. 60% barbarzyńcy), łucznik pośrodku i najbezpieczniejszy. Palacz to najtrudniejsza walka dla bohaterów dystansowych, Brudna Wiedźma powaliła wszystkich trzech. Propozycje zmian liczb są w raporcie i czekają na zgodę właściciela (upgrade nie zmienia balansu).
- **Poprawka znaleziona pomiarem:** w małym pokoju (6×6) z bohaterami w rogu `pickRetinueTiles` nie znajdował kafli 3 kafle od bohaterów i fale nawały znikały — pokój kończył się od razu (a wydarzenie z U8a dawało darmową nagrodę). Nowe `pickHordeTiles` (`systems/Horde.ts`) zmniejsza odstęp aż do 1 kafla, zanim się podda.

**Testy:** `tests/systems/horde.test.ts` — fala w ciasnym pokoju dostaje kafle.

## Krok U8f — Złapanie uciekiniera w locie `#upgrade` `#zasadzka`

Z backlogu kroku 183 („pomysł na później: dać szansę złapania uciekiniera”) i audytu upgradu („mały, satysfakcjonujący dodatek”, etap U8).

**Co powstało**
- Uciekinier (zasadzka „flight”) w locie do bossa daje się **złapać dotykiem**: bohater w promieniu 18 px (`AMBUSH_VARIANTS.flight.catchRadius`) — zwykle dashem, bo lot (170 px/s) jest niewiele wolniejszy od chodu. Złapany spada pod nogi jako zwykły przedmiot, boss nie dostaje wzmocnienia, a nagroda po bossie za uciekiniera nie przepada, bo nie było kradzieży.
- `catcherOfRunaway` w `systems/AmbushVariants.ts`, `AmbushManager.catchRunaway`; `diag.note('ambush-runaway-caught')`. Bez napisu.

**Testy:** `tests/systems/ambushVariants.test.ts` — promień złapania, lot wolniejszy od najwolniejszego bohatera.

## Krok U8g — Własni wrogowie Lustrzanej komnaty i Bocianiego Ogrodu `#upgrade` `#lustrzana-komnata` `#brudna-wiedzma`

Ostatnia część etapu U8 (prośba właściciela 14.11: „wdrażaj wszystkie zaplanowane zmiany”). Piętra 6 i 7 miały dotąd wrogów z ruin (decyzja otwarta od kroków 124 i 137). Każdy z czterech archetypów dostał w obu biomach własną skórkę z generatora, a Rusher i Kiter — także własne zachowanie z istniejących rodzajów ataku. Liczby w `config/combatConfig.ts`, bez nowych mechanik AI.

**Co powstało**
- **Lustrzana komnata** (`#lustrzana-komnata`, sprzątanie i „złudna czystość”):
  - Rusher **polerka** — żywa maszyna do polerowania posadzki; atakuje ślizgiem na wprost jak skok ogara, ale **bez smugi ognia** (`PounceAttackDefinition.trail` jest teraz opcjonalne), z dłuższym przysiadem (0,5 s) i dłuższym hamowaniem po chybieniu (0,85 s — okno na kontrę);
  - Kiter **spryskiwacz** — butla ze środkiem do mycia na nóżkach; kropla chloru (6 obrażeń) spowalnia o 30% na 1,2 s;
  - gniazdo **wiadro z pianą** na mopowych nóżkach, stworek **bańka mydlana** (lekko spowalnia jak pajęczaki leża) — to też nawała pięter 6;
  - Czyhacz **Odbicie** wyskakuje z **lustra opartego o mur** (w znaku tafla ciemnieje, pojawiają się ślepia i rysa; po wyskoku pusta rama i odłamki).
- **Bociani Ogród** (`#brudna-wiedzma`, noc w zarośniętym ogrodzie):
  - Rusher **strach na wróble** z sierpem — wolniejszy (100) i twardszy (40 HP), ale sierp sięga dalej (50 px) i bije mocniej (13) po długim, czytelnym zamachu (0,48 s);
  - Kiter **sowa** — pióro szybkie (250 px/s), lecące krótko (1,6 s), krótki zamach (0,38 s);
  - gniazdo **ropucha z ikrą** na grzbiecie, stworek **żabka** (bez statusu) — nawała piętra 7;
  - Czyhacz **Cierniak** czeka w **kępie żywopłotu** pod murem.
- Grafika: nowy generator `tools/upper_enemies.py` (polerka, spryskiwacz, strach na wróble, sowa, kropla chloru, pióro), dopisane wersje w `tools/brood_sprites.py` (wiadro/bańka, ropucha/żabka) i `tools/lurker_sprites.py` (Odbicie, Cierniak; pas kryjówek 576 → 768 px). Stare arkusze generują się bajt w bajt tak samo. Na jasnej posadzce luster ciała są ciemne (stal, plastik), jasne zostają akcenty; w mroku ogrodu — ciepłe akcenty (słomiany kapelusz, żółte ślepia sowy). Bez krwi.

**Decyzje (do oceny)**
- Wybór stworów — moja propozycja w duchu biomów (właściciel nie podał projektu): sprzątanie dla luster, wiejski ogród nocą dla Wiedźmy. Bociany zostają przy Wiedźmie, żeby wróg piętra nie mylił się z jej atakiem.
- Statystyki w rzędzie wrogów Piekła i palarni (piętra 6–7 to koniec runu) — trudności nie łagodzę.

**Testy:** `tests/systems/enemyVariants.test.ts` — oba biomy mają własny komplet (żaden wariant pożyczony), arkusze 8-kierunkowe i pociski, polerka bez smugi i z dłuższym hamowaniem, spowolnienie spryskiwacza, pióro sowy szybsze i krótsze od kuli maga, strach wolniejszy z dłuższym zasięgiem. `brood.test.ts` i `lurk.test.ts` obejmują teraz wszystkie biomy (wyjątek dla pięter 6–7 usunięty).

**Weryfikacja:** `npm run build` (typy, testy, build); kadry `npm run shots -- --only biome-6,biome-7` — bańki i polerka przy bohaterze, lustro-kryjówka pod murem; żabki i strach na wróble w ogrodzie. Pozycja w `do-oceny.html`.

## Krok U11b — System wag: znak ciężkiego zamachu, ciężkie ciosy, kara bossów, telefon i bot `#upgrade` `#wagi`

Ciąg dalszy wersji lekkiej (`docs/WAGI.md` §11, decyzja właściciela 14.11.2026). Prośba właściciela: „Wdrażaj wszystkie zaplanowane zmiany póki starczy tokenów” — rekomendowane ścieżki bez pytania. Oddech i automatyczna garda nadal odłożone.

**Co powstało**
- **Waga ataku wroga** (`systems/AttackWeight.ts`, `enum AttackWeight` w `core/combatWeightTypes.ts`): upiory lekkie, elity (każda cecha), skok-szarża (ogar) i Czyhacz ciężcy, reszta średnia. Ciężki zamach (także zamach szarży Tarczownika) ma nad głową migające pomarańczowe „!” — ponad nazwą elity, bez nowego HUD-u (`Enemy.updateWeightMark`). Lekki i średni bez znaku (zostaje dawny pomarańczowy odcień zamachu), przebijający to „!!” ataku kary.
- **Ciężkie ciosy na Passie III** (`CombatScale.isHeavy`, `Enemy.stagger`, `AttackCycle.isWindingUp`): cios, strzał albo impuls promienia bohatera z Passą III trafiający wroga w zamachu przerywa zamach i ogłusza go na 0,5 s (przez odporność na ogłuszenie). Skoku, szarży i doskoku w locie nie przerywa; bossów też nie. Bez napisu — gaśnie „!” i wróg dostaje odcień ogłuszenia.
- **Atak kary bossów** (`BossFightDeps.punishGate`, `PunishManager.claimBossWindow`, `PunishPlanner.claim`): gdy bohater ma pęknięcia III, najbliższy atak obszarowy bossa jest przebijający — strefy ×1,5 obrażeń, pulsujący czerwony obrys nad mrokiem, nad bossem miga „!!” do uderzenia, dźwięk `PunishWarn`. Bez nowych animacji. Jedna przerwa 6 s dla wrogów i bossa (także duetu), więc nie ma serii kar. Bossowie bez ataków obszarowych w danej chwili czekają na następny.
- **Telefon** (`COMBAT_WEIGHT_CONFIG.mobile`): licznik Passy o krój większy (×N rozmiar 2, na III — 3) i odsunięty od postaci. Pad bez zmian — system nie dodaje przycisków.
- **Bot-partner zna czerwień** (`dodgeDirection` w `ai/PartnerBotBrain.ts`, `PunishManager.threats`): w linii przeszywającego strzału albo w pasie taranu odskakuje w bok z dashem — przed walką i wskrzeszaniem (`dodgeMarginPx`).
- **Pomiar botem** (`npm run bench:wagi`, `tools/weights-bench.mjs`): ten sam run z `?wagi=0` i `?wagi=1`; bot-partner walczy w każdym zwykłym pokoju, P1 stoi obok nietykalny. Liczy HP utracone przez bota, „śmierci” (dolewka do pełna), czas oczyszczenia pokoju, kary, uniki, przerwane zamachy i najwyższą Passę.

**Decyzje w trakcie**
- „Pancerz zamachu” z §2 pominięty: zwykłe ciosy i tak nie przerywały zamachu wrogów, więc ciężki cios Passy III jest jedynym, który to robi — nagroda bez nowej zasady do nauki.
- Kara bossa mnoży całe strefy ataku (w co-opie trafia też partnera bez pęknięć) — jeden znak dla wszystkich, zgodnie z zasadą „czerwony znaczy uciekaj”.

**Testy:** `tests/systems/attackWeight.test.ts` (wagi archetypów, znak, `isWindingUp`), `combatScale.test.ts` (ciężkie dopiero na III), `PunishPlanner.test.ts` (wspólna przerwa bossa i wrogów), `PartnerBotBrain.test.ts` (unik w pasie, kierunek, bez uniku poza pasem).

**Weryfikacja:** `npm run build` zielony; w przeglądarce: „!” nad zamachem ognistej elity, przerwany zamach przy ×12 (ogłuszenie), kara Slimera (strefa 14 → 21, czerwony obrys, „!!”), licznik ×9 na `mobile.html`. Pomiar botem — niżej.

**Pomiar botem** (`npm run bench:wagi -- --floors 1,2,3`, seed 1, 12 zwykłych pokojów na bohatera, limit 25 s gry na pokój; bot bez przedmiotów):

| Bot | Wagi | HP bota na pokój | „Śmierci” | Śr. czas pokoju | Kary | Uniki bota | Passa max |
|---|---|---|---|---|---|---|---|
| barbarzyńca | 0 | 39,3 z 80 | 5 | 21,1 s | — | — | — |
| barbarzyńca | 1 | 34,7 z 80 | 4 | 18,8 s | 7 | 7 | 0 |
| Czarodziejka | 0 | 22,3 z 80 | 2 | 21,4 s | — | — | — |
| Czarodziejka | 1 | 28,8 z 80 | 3 | 20,0 s | 8 | 9 | I |
| łucznik | 0 | 35,3 z 85 | 4 | 23,3 s | — | — | — |
| łucznik | 1 | 32,2 z 85 | 3 | 20,6 s | 5 | 5 | II |

Wniosek: system wag nie zmienia trudności dla bota w sposób widoczny ponad szum (±15% HP, ±1 „śmierć” w obie strony) — zgodnie z §7 („trudność nie spada”). Kara pojawia się co 1–2 pokoje, gdy bohater dużo przyjmuje; bot odskakuje przy każdej. Bot prawie nie buduje Passy (co chwilę dostaje, a pęknięcia blokują wzrost), więc przerwanych zamachów w pomiarze nie ma — ciężkie ciosy to nagroda dla gracza, który unika ciosów. Ograniczenia pomiaru: bot trzyma się gracza i nie goni dalekich wrogów, więc większość pokojów kończy się limitem 25 s (na piętrze 3 bot prawie nie walczył); to porównanie „przed i po”, nie bezwzględna miara trudności. Strojenie liczb — po ocenie właściciela.

**Ocena właściciela (14.11.2026)** `#ocena` `#wagi`: „Jest ok, zaufajmy botowi. Idziemy z dalszymi pracami” — wersja lekka (U11a–U11b) przyjęta z obecnymi liczbami; pozycje zdjęte z `do-oceny.html`.

## Krok U9a — Bot: goni bossa, wybiera przemianę, „Graj z botem” w menu `#upgrade` `#platformy` `#bot-partner`

Pierwsza część etapu U9 (platformy), wg `docs/UPGRADE.md` i backlogu („bot goni bossa poza 220 px i wybiera pierwszą kartę zamiast przemiany”; „Graj z botem — po naprawie bota w U9”).

- **Bot goni bossa** (`ai/PartnerBotBrain.ts`, `PARTNER_BOT_CONFIG.boss`): cel z flagą `boss` (scena oznacza cele na pozycjach walczących bossów — `BotPartnerInput`, `bossFight.fightingPositions`) bot bierze z zasięgu 420 px i bez limitu 220 px od gracza; w walce z bossem wraca do gracza dopiero dalej niż 340 px, a teleport do gracza dopiero od 460 px. Zwykli wrogowie — bez zmian (bot nie odciąga drużyny).
- **Karta za bossa** (`systems/PartnerBot.ts` `botRewardPick`): przemiana → relikwia → kolejna kopia przedmiotu w budowie → nowy przedmiot → kopia po przemianie; przy remisie pierwsza karta.
- **„GRAJ Z BOTEM” w menu** (`MenuEntry.BotCoop`, pod co-opem): ekran wyboru bohatera bez zakładek trybu (bot gra tylko we wspinaczce), bot dostaje bohatera po twoim, run treningowy (jak `?bot=1` — wynik nie trafia na tablicę). Tylko na komputerze (jak co-op). Po śmierci „C” wraca do wyboru z botem. Panel menu wyższy o 16 px (8 pozycji).
- **Zapis z botem:** partner w zapisie ma znacznik `bot`, więc wczytany run wraca z botem, a nie z padem jako P2 (`coopFromSave`); opis zapisu: „Łucznik + Czarodziejka (bot)”.

**Testy:** `PartnerBotBrain.test.ts` (boss daleko od gracza, brak teleportu w zasięgu areny), `PartnerBot.test.ts` (`botRewardPick`, `coopFromSave`), `saveGame.test.ts` (znacznik bota), `mainMenu.test.ts`. Build zielony (3145 testów). `npm run smoke -- --bot --floors 3 --seeds 1` — OK (3 bohaterów, bot wskrzesza). Menu sprawdzone w przeglądarce.

**Do oceny:** czy bot nie odchodzi za daleko na arenie (liczby w `PARTNER_BOT_CONFIG.boss`).

## Krok U9b — Zmiana imienia z gry i filtr wulgaryzmów `#upgrade` `#platformy` `#tablica-wynikow`

- **Imię w pauzie:** „Dźwięk i obraz” → „IMIĘ: …” otwiera okienko DOM (`browser/NameBox.ts`, jak „Napisz do autora” — prawdziwe pole daje klawiaturę ekranową na telefonie). Enter/„Zapisz” zapisuje, Esc/„Anuluj” zamyka, pad: A — zapisz, B — anuluj. Puste pole czyści imię (przy następnej śmierci gra zapyta znowu). Działa na PC, padzie i telefonie.
- **Filtr wulgaryzmów** (`systems/NameFilter.ts`, rdzenie w `config/nameFilterConfig.ts`): imię sprowadzone do „szkieletu” — małe litery bez ogonków, cyfry jak litery (0→o, 4→a…), bez spacji, „_”, „-” i powtórzeń liter — więc „KuRRw4” czy „f_u_c_k” też odpadają. Rdzenie polskie, angielskie i nazistowskie, dobrane tak, by nie łapać zwykłych imion (test: Łukasz, Hubert, Scipio, Nigel, Kuba…). Filtr działa w okienku (komunikat „Tego imienia nie da się użyć”), przy wpisywaniu imienia na ekranie śmierci (PC i telefon — zakazane imię = wynik bez imienia) i na imieniu zapamiętanym sprzed filtra.
- Worker wspólnej tablicy bez zmian (filtr tylko po stronie gry) — filtr po stronie workera do rozważenia, gdy ktoś obejdzie grę.

**Testy:** `NameFilter.test.ts`, `pauseMenu.test.ts`. Build zielony (3153 testy). Przeglądarka: pauza → „Dźwięk i obraz” → „IMIĘ: —” → „kurwa” odrzucone z komunikatem, „Wicio” zapisane w `tower-crawler.player-name.v1`.

## Krok U9c — Telefon: usuwanie zapisów i wybór piętra dotykiem; podpowiedzi zależne od urządzenia `#upgrade` `#platformy` `#telefon` `#pad`

- **Podpowiedzi według urządzenia** (`config/inputHintConfig.ts`, czyste `systems/inputHints.ts`, `input/lastDevice.ts`): gra pamięta ostatnio użyte urządzenie — klawisz albo mysz przełącza na klawiaturę, przycisk albo gałka pada (próg 0,5) na pad; telefon zawsze pokazuje dotyk. Zmiana działa od razu: menu główne, „Wczytaj grę”, wybór piętra, wybór bohatera, linia sterowania w HUD (pad: „Gałka — ruch · X / RT — atak · B / LT — strzał · RB — ultimate · A — dash · Y — kapliczka, schody”) i „Naciśnij E / Y / Stuknij E” przy schodach i kapliczce.
- **Usuwanie zapisu bez klawiatury:** w „Wczytaj grę” przy zajętym slocie na dole panelu opisu jest przycisk „✕ USUŃ ZAPIS” — pierwsze stuknięcie (albo klik) prosi o potwierdzenie, drugie usuwa (ten sam mechanizm co X / DELETE i Y na padzie). Poprawka: czerwony kolor potwierdzenia nie zostaje już na opisie następnej pozycji.
- **Wybór piętra dotykiem:** lewa i prawa trzecia część wiersza „◂ PIĘTRO N ▸” zmieniają piętro, środek zatwierdza.

**Testy:** `inputHints.test.ts`. Build zielony (3161 testów). Przeglądarka: zapis z botem w slocie 1 („Łucznik + Czarodziejka (bot)”), dwa kliknięcia „USUŃ ZAPIS” usuwają slot.

## Krok U9d — Dźwięki nowych efektów `#upgrade` `#platformy` `#dzwiek`

Ostatnia część etapu U9. Nowe zdarzenia z U8–U11, które dotąd grały w ciszy, dostały efekty z syntezy (przepisy w `config/audioConfig.ts`, bramka `SOUND_GATE_RULES` — w nawale rzadziej niż ciosy):
- **Ciężki zamach wroga** (`SoundCue.HeavyWindup`, U11b): niski, narastający „wuuum” raz na początku zamachu z pomarańczowym „!” (`Enemy.updateWeightMark`), co najwyżej co 220 ms.
- **Skok pajączka** (`SoundCue.SpiderLeap`, U8d): krótki syk i trzask odnóży na starcie skoku (`Spiderling.tick`), co najwyżej co 140 ms.
- **Rozdeptanie** (`SoundCue.Stomp`, U8c, Buty ×3): tupnięcie z basem, gdy dash trafi wroga (`HeroCombat.resolveDashStrike`).

Wydarzenia w pokojach, przeklęta skrzynia, Passa, pęknięcia i atak kary miały już dźwięki (U8a–b, U11a–b). Karta wejścia bossa zostaje bez osobnego dźwięku (gra ryk bossa).

**Testy:** ogólne testy przepisów (`sfxTone.test.ts` itd.) obejmują nowe efekty. Build zielony (3173 testy). `npm run smoke -- --floors 3 --seeds 1` solo, `--coop` i `--bot` — OK.

**Do oceny:** głośność i barwa trzech nowych dźwięków (`SOUND_RECIPES`).

## Krok U12b — Telefon: czytelne ładowanie, skala do ekranu, pasek bossa u góry `#upgrade` `#telefon` `#sterowanie` `#hud`

**Skąd:** zadanie „ulepszyć sterowanie na telefonie” (22.11.2026). Przegląd w Chromium z emulacją telefonu (667×375, Pixel 7 poziomo, tablet 1024×768) na `mobile.html`.

**Bolączki znalezione w przeglądzie:**
- pasek bossa na dole płótna leżał pod przyciskiem ZRYW (i pod gałką), więc zdrowia bossa nie było widać;
- napisy na przyciskach wychodziły poza kółko (STRZAŁ, TOTEM) — krój stały, kółko małe;
- ZRYW i ultimate nie mówiły, kiedy będą gotowe (tylko złoty kolor ultimate), zryw w ogóle bez reakcji na stuknięcie;
- przyciski i gałki w stałych pikselach CSS — na tablecie drobne;
- pozycje pauzy co 26 px CSS i pola dotyku z lukami między wierszami.

**Co powstało:**
- **Łuki ładowania** (`OverlayButton.progress`): wokół ZRYWU i ultimate rośnie złoty łuk od góry, przycisk jest przyciemniony, dopóki nie jest gotowy.
- **Błysk i wibracja** (`TOUCH_FEEDBACK`): zryw, E i ultimate świecą 160 ms po stuknięciu, ale tylko gdy akcja naprawdę coś zrobi (zryw gotowy, ultimate pełne); `navigator.vibrate` (Android, bez skutku tam, gdzie go nie ma) także przy napełnieniu paska mocy.
- **Skala do ekranu** (`TOUCH_UI_SCALE`, czyste `touchUiScale`, `placeButton(..., scale)`): przyciski, gałki, strefy przeciągnięcia i podpowiedź gałki rosną z wysokością ekranu (odniesienie 390 px, przedział 0,92–1,45); napisy rosną razem z nimi.
- **Napisy dopasowane do kółek** (`fitLabelUnit`): rozmiar kroju tak, by napis mieścił się w kółku; PPM (STRZAŁ) większe (promień 44), ultimate większe (34).
- **Pasek bossa u góry na telefonie** (`HUD_LAYOUT.bossBarMobile`, także duet): między panelem bohatera a minimapą, poza zasięgiem kciuków.
- **Pauza:** pola dotyku pozycji menu stykają się na telefonie (wyliczone z kroku listy); opis sterowania wspomina łuki ładowania.

**Decyzje:** bez trybu dla leworęcznych i bez dasha gestem w tym kroku (patrz backlog); ładunki PPM bez zmian.

**Testy:** `tests/systems/touchLayout.test.ts` (skala i obcięcie, przyciski nie nachodzą na siebie przy skali 1,45, napisy mieszczą się w kółkach dla wszystkich kitów). `npm run build` zielony. Przeglądarka: ZRYW z łukiem po zrywie (Palacz), pasek bossa i duet pająków u góry, tablet 1024×768 ze skalowanymi przyciskami; bez błędów strony.

**Do oceny właściciela na prawdziwym telefonie:** czy wibracja nie przeszkadza, rozmiar przycisków (skala), położenie paska bossa u góry.

**Backlog (telefon):** tryb dla leworęcznych (lustrzany układ + przełącznik w pauzie), dash gestem (odrzucony w kroku 141, wrócić po teście), przycisk pauzy przy krawędzi ekranu zamiast pod minimapą na płótnie.

## Krok U12c — Telefon: łucznik z ostrzałem automatycznym, widoczne strzały, pełny ekran po powrocie `#upgrade` `#telefon` `#sterowanie` `#ocena` `#lucznik`

**Skąd:** `#ocena` właściciela po teście na prawdziwym telefonie (Chrome, poziomo, `mobile.html`, po wdrożeniu U12b, 22.11.2026): sterowanie łucznikiem uciążliwe, strzały ledwo widać, po przełączeniu aplikacji na dole zostaje pasek adresu.

**Co powstało:**
- **Sterowanie łucznikiem:** ŁUK trzeba było trzymać cały czas, a SALWA, ZRYW i TOTEM wymagały zdjęcia kciuka z łuku, więc ostrzał się urywał. Teraz **krótkie stuknięcie ŁUK włącza ostrzał automatyczny** (przycisk świeci, podpis „ŁUK / AUTO”): łucznik strzela w najbliższego wroga w zasięgu, dopóki ma kogo trafić, a kciuk jest wolny na salwę, zryw i totem. Kolejne stuknięcie wyłącza; przytrzymanie i przeciąganie działają jak dawniej. Ostrzał wyłącza pauza, śmierć i zmiana piętra (`TouchState.release`). Tylko dotyk, tylko łucznik; przełącznik `TOUCH_ARCHER_FIRE_LOCK.enabled` w `config/touchConfig.ts`. **To zmiana decyzji z kroku 141 („bez auto-ataku”) — dla łucznika, do oceny właściciela.**
- **Układ przycisków:** TOTEM i SALWA stykały się (zrzut właściciela), więc ultimate i E odsunięte (`TOUCH_BUTTONS`); test układu wymaga teraz przerwy 12 px między kółkami.
- **Strzały łucznika widoczne:** drzewce były ciemnobrązowe na brązowej podłodze. Generator `tools/archer_sprites.py` rysuje jasne (kremowe) drzewce, szerszy grot i czerwone lotki, mocna strzała jaśniejsza; arkusz postaci bez zmian.
- **Pasek adresu po powrocie:** przeglądarka wychodzi z pełnego ekranu, gdy gra traci widoczność, a wejść w niego można tylko w odpowiedzi na dotyk. Nasłuch `touchend` zostaje na stałe (wcześniej zdejmowany po pierwszym dotyku), więc pierwszy dotyk po powrocie przywraca pełny ekran; do tego przeliczenie skali po `visibilitychange`. Manifest (`display: fullscreen`) i `100dvh` już były. Bez dotyku strona sama nie może wejść w pełny ekran — to ograniczenie przeglądarki.

**Testy:** `tests/mobile/TouchState.test.ts`, wzmocniony `tests/systems/touchLayout.test.ts`. Przeglądarka (emulacja telefonu 915×412): stuknięcie ŁUK → „ŁUK AUTO”, układ bez styku, strzała widoczna przy łuku.

**Do oceny właściciela na telefonie:** czy ostrzał automatyczny pasuje (a może wolisz tylko trzymanie), czy strzały są teraz czytelne, czy pełny ekran wraca po powrocie z innej aplikacji.

## Krok U12d — Łucznik: strzały lecą w trafionego bossa albo elitę `#upgrade` `#telefon` `#lucznik` `#ocena` `#decyzja`

**Skąd:** `#ocena` właściciela (22.11.2026, po teście na telefonie): strzał podstawowy łucznika dalej się nie podoba — dużo strzał leci w zupełnie losowych kierunkach, a po trafieniu bossa albo elity każda kolejna strzała powinna lecieć w niego, a nie tam, gdzie wskaże niedokładny celownik. Pasek adresu po powrocie do gry — w porządku (krok U12c).

**Co powstało:**
- **Blokada celu** (`systems/ArrowLock.ts` — czysta logika, `config/arrowLockConfig.ts` — liczby): strzała łucznika, która trafi **bossa** (ranga 2) albo **elitę** (ranga 1), zakłada blokadę. Kolejne strzały podstawowe lecą w ten cel (od środka bohatera do środka celu), dopóki cel nie zginie, nie oddali się poza 380 px (strzała i tak nie doleci, ok. 310 px) albo nie zostanie trafiony boss (boss przejmuje blokadę od elity; ta sama ranga nie przełącza). Strzały salwy i totemu zostają tam, gdzie wymierzone.
- **Dotyk:** gdy kciuk nie celuje (stuknięcie, ostrzał automatyczny, przytrzymanie — `aimSource: 'auto'`), strzała leci w zablokowany cel zawsze, także gdy bliżej stoi inny wróg. Przy przeciąganiu kciuka (celowanie ręczne) blokada działa tylko, gdy kierunek mieści się w stożku 45° wokół celu (plus kąt promienia celu); dalej decyduje gracz, a blokada czeka — to ręczne odwołanie bez przycisku.
- **PC i pad:** to samo, z celowaniem zawsze ręcznym (mysz, pad) — strzała dociąga do trafionego bossa/elity w stożku 45°, poza nim leci tam, gdzie celuje gracz, więc nikt nie traci kontroli. Czeka na ocenę, czy 45° nie jest za dużo na myszy (`ARROW_LOCK.manualConeDeg`).
- **Znacznik:** cienki jasny pierścień wokół zablokowanego celu, znika wraz z blokadą; w co-opie blokadę ma każdy łucznik osobno (`HeroCombat`).
- `PlayerActions.aimSource` (opcjonalne), `Enemy.isElite`.

**Testy:** `tests/systems/ArrowLock.test.ts` (blokada po trafieniu, stożek ręcznego celowania, śmierć celu, zasięg, rangi). `npm run build` zielony. Przeglądarka (emulacja telefonu, arena Slimera, łucznik z ostrzałem automatycznym): pierścień wokół bossa.

**Do oceny właściciela:** czy strzały trafiają bossa i elity bez „losowych” wylotów, czy pierścień jest czytelny, czy na PC stożek 45° nie przeszkadza.

## Krok 188 — Druga paczka upgradu w grze testerów: U3–U9 i system wag `#decyzja` `#upgrade`

**Decyzja właściciela (14.11.2026):** „możemy wszystko scalić i wrzucić do głównej gry?” — polecenie scalenia całego `upgrade-fable` do `main` i wdrożenia gry testerów.

**Co weszło do `main`** (stan `upgrade-fable` z `4b24990`; stan `main` sprzed scalenia — punkt powrotu: `c3b1d58`, tagu nie da się wypchnąć z chmury): U3 światło 2.0, U4a–U4f kafle 2.0 wszystkich biomów (bez krwi, odrzut wrogów ×0,5, skarbiec pająków), U5a–U5c postacie 2.0 (bez napisów elit i zasadzki, słabszy totem), U6 bossowie (karta wejścia, śmierci, rekwizyty aren 6–7), U7–U7h interfejs (krój POLEGŁEŚ, prosty HUD, Slimer, fazy bez komunikatów), U8a–U8f rozgrywka (wydarzenia w pokojach, przeklęta skrzynia, Rozdeptanie, skok pajączka, pomiar botem, złapanie Uciekiniera), U9a–U9d platformy („Graj z botem” w menu, zmiana imienia i filtr wulgaryzmów, zapisy i wybór piętra dotykiem, podpowiedzi według urządzenia, dźwięki nowych efektów), U11a–U11b system wag w wersji lekkiej. Akt II (`akt-2`, `/topdown/akt2/`) nietknięty.

**Przegląd przed wdrożeniem dla testerów**
- **Zapisy graczy:** format zapisu i klucze `tower-crawler.*` bez zmian; jedyna zmiana w `SaveGame.ts` to opcjonalne pole `bot` partnera — stare zapisy wczytują się jak dotąd. `src/persistence/` i worker bez zmian, wspólne tablice (`/scores`, `/arena-scores`, `/coop-scores`) odpowiadają.
- **Przełączniki z adresu:** `?vault=1`, `?event=`, `?chest=1`, `?ambush=` i bot (z adresu i z menu) dawały już run testowy. **Poprawka:** `?wagi=0|1` zmieniał zasady walki, a wynik szedł na wspólną tablicę — teraz taki run też jest testowy (`systems/startOverrides.ts`).
- `public/do-oceny.html` ma względne linki, więc w grze testerów otwiera grę testerów (każdy link to run testowy). Wdrożenie z `main` zachowuje podkatalogi `gh-pages` (`/upgrade/`, `/akt2/`).

**Testy:** `startOverrides.test.ts` (wagi z adresu = run testowy). `npm run build` zielony, `npm run smoke` (solo), `-- --coop` i `-- --bot` zielone.

## Krok 189 — Trzecia paczka upgradu w grze testerów: U8g i telefon U12b `#decyzja` `#upgrade`

**Decyzja właściciela (22.11.2026):** „ruszaj w tej kolejności” — najpierw sterowanie na telefonie (PR #124 do `upgrade-fable`), potem scalenie `upgrade-fable` do `main` i wdrożenie gry testerów.

**Co weszło do `main`** (wszystko z `upgrade-fable` od kroku 188): U8g — własni wrogowie Lustrzanej komnaty (polerka, spryskiwacz, wiadro z pianą, Odbicie z lustra) i Bocianiego Ogrodu (strach na wróble, sowa, ropucha, Cierniak; generator `tools/upper_enemies.py`), U12b — telefon: łuki ładowania zrywu i ultimate, skala przycisków do wysokości ekranu, pasek bossa u góry. Akt II (`akt-2`) nietknięty.

**Weryfikacja:** `npm run build` zielony, `npm run smoke` (patrz wdrożenie).

## Krok 190 — Telefon w grze testerów: łucznik z ostrzałem automatycznym, widoczne strzały, pełny ekran po powrocie (U12c) `#decyzja` `#telefon`

**Skąd:** `#ocena` właściciela z testu na telefonie po kroku 189; poprawki zrobione na `upgrade-fable` (Krok U12c, PR #126), tu scalone do `main` i wdrożone bez osobnego pytania (zgoda właściciela z 7.11 na wdrożenia na Pages).

**Co weszło:** ŁUK stuknięciem włącza/wyłącza ostrzał automatyczny łucznika (tylko dotyk), odsunięte TOTEM i SALWA, jasne strzały łucznika, powrót do pełnego ekranu pierwszym dotykiem po przełączeniu aplikacji. Szczegóły: Krok U12c wyżej.

**Weryfikacja:** `npm run build` zielony, `npm run smoke` (patrz wdrożenie).

## Krok 191 — Łucznik: blokada celu na trafionym bossie i elicie w grze testerów (U12d) `#decyzja` `#lucznik`

**Skąd:** `#ocena` właściciela po kroku 190; poprawka zrobiona na `upgrade-fable` (Krok U12d, PR #128), tu scalona do `main` i wdrożona bez osobnego pytania (zgoda właściciela z 7.11 na wdrożenia na Pages).

**Co weszło:** strzały łucznika po trafieniu bossa albo elity lecą w niego, aż zginie, oddali się albo gracz odwoła ręcznym celowaniem; pierścień-znacznik. Szczegóły: Krok U12d wyżej.

**Weryfikacja:** `npm run build` zielony, `npm run smoke` (patrz wdrożenie).

## Krok 192 — Spowolnienie z podłoża: biała smuga u stóp zamiast barwy postaci `#decyzja` `#pajeczyna`

**Skąd:** prośba właściciela 7.12.2026: po wejściu w pajęczynę tracimy prędkość ruchu (bez zmian), ale status ma być oznaczony lekką białą smugą u stóp bohatera, ciągnącą się za nim, gdy się porusza — a nie barwą całej postaci.

**Co weszło:**
- `config/dragTrailConfig.ts` (liczby: żywotność 450 ms, alfa maks. 0,65, grubość 6→1 px), `systems/DragTrail.ts` (czysta logika: punkty stóp, blaknięcie, brak łączenia po przerwie, `dragTrailActive`, `showSlowTint`) i `effects/DragTrailView.ts` (jedna `Graphics` tuż nad cieniem, pod bohaterem).
- `Player` odróżnia spowolnienie z podłoża (`applyTerrainSlow`: pajęczyny, skarbiec pająków, plamy i szlam bossów, kraty zasadzki, odłamki) od innych (wybuch kokonu, trafienie ze statusem, `applyTerrainStatus`). Tylko te drugie barwią postać (`statusTint(…, { slow })`); podłoże rysuje smugę, gdy bohater faktycznie idzie (nie stoi, nie w dashu).
- Dotyczy każdego bohatera, drugiego gracza w co-opie, bota-partnera i wersji mobilnej (wspólna klasa `Player`). Mechanika spowolnienia bez zmian.

**Testy:** `tests/systems/dragTrail.test.ts` (smuga rośnie w ruchu, stoi — nie, blaknie po zejściu, limit punktów i alfy, przerwa nie łączy odcinków, wybór barwy). `npm run build` zielony.

**Weryfikacja w grze:** `?floor=2&vault=1` (skarbiec pająków), bohater idzie w lewo po jedwabiu: smuga za nim, `isTinted: false`, po puszczeniu klawisza blaknie. `#ocena`: czy smuga jest dość widoczna na jasnym jedwabiu skarbca (alfa i grubość w `DRAG_TRAIL`).

## Krok 193 — Ołtarz zgniatacza: ściany zbliżają się, stare mury kruszą się w luki `#decyzja` `#oltarz-zgniatacza` `#pulapki`

**Skąd:** pomysł właściciela 7.12.2026 (przy ołtarzu z wyzwaniem „kilka mobów na hita”): po uruchomieniu ołtarza drzwi się zamykają, ściany drżą i zbliżają się do siebie; są stare, więc kruszą się i zostawiają luki, którymi można uniknąć zmiażdżenia; wygrywamy, gdy zostaje 4–6 płytek. Resztę dobrałem sam (zgoda właściciela na niepytanie).

**Projekt (krótko):**
- **Pokój:** zwykły pokój co najmniej 6×5 kafli (najpierw ślepe odnogi) dostaje `RoomKind.Crusher` — pusty jak pokój zasadzki, z ołtarzem pośrodku (`dungeon/CrusherPlanner.ts`, szansa wg piętra 25–45%, `?crusher=1` wymusza). Ikonka na minimapie do uruchomienia.
- **Przebieg:** [E] przy ołtarzu → kraty opadają (partner z co-opu jest ściągany), 2,2 s drżenia kamery i pył (telegraf), potem ściany jadą ok. 11–12 s, tempo narasta (droga ∝ czas^1,5). Każdy wiersz kafli ma własną parę tłoków; w 2–3 wierszach („luki”) tłoki stają wcześniej i kruszą się, a pozostałe jadą do styku. Po zwarciu: 1,4 s przerwy, ściany się odsuwają, kraty w górę, ołtarz oddaje przedmiot (z puli aktywującego) i złoto.
- **Wygrana = 4–6 płytek:** suma szerokości luk po zamknięciu (`niches.totalTiles`); luka ma 2–3 kafle szerokości.
- **Luki z wyprzedzeniem:** pęknięte tłoki mają widoczne rysy i sypią pyłem od początku; 1 s przed skruszeniem rysy pogrubiają się, tłok drży, a na podłodze zapala się zielony obrys luki; pierwsza luka kruszy się dopiero po ≥35% drogi do środka (pierwsze sekundy bez schronienia).
- **Kara:** zgniecenie (brak miejsca na ciało) = 30% maks. HP (min. 15) i przeniesienie do najbliższej luki — bez natychmiastowej śmierci; luki nigdy się nie zamykają poniżej szerokości kafla, więc stojący w luce jest bezpieczny.
- **Co-op / bot / telefon:** każdy żywy bohater w pokoju liczony osobno; bot-partner (`PartnerBotBrain`, tryb `shelter`) ucieka do najbliższej luki i tam stoi; telefon — przycisk E z `canInteract`, zwykły drążek.

**Kod:** logika bez Phasera: `systems/Crusher.ts` (układ luk, tempo, kruszenie, `CrusherState`, `resolveSqueeze`), `config/crusherConfig.ts` (wszystkie liczby), `dungeon/CrusherPlanner.ts` (dopisany do `PURE_FILES`); Phaser: `world/CrusherSite.ts` (ołtarz, kraty, zgniatanie, nagroda), `effects/CrusherView.ts` (ściany, ołtarz i znaczniki rysowane w kodzie — generator w `tools/` do rozważenia po ocenie wyglądu).

**Testy:** `tests/systems/crusher.test.ts` (układ: 2–3 luki, 4–6 kafli, nieprzylegające wiersze, deterministyczność; tempo; kruszenie; przebieg faz; zgniatanie: odpychanie, zgniecenie w środku, stojący w luce nigdy nie jest zgnieciony; obrażenia), `tests/dungeon/CrusherPlanner.test.ts`, bot w `tests/ai/PartnerBotBrain.test.ts`.

**Weryfikacja w grze:** `?floor=2&seed=7&crusher=1` — stojący pośrodku traci 30 HP i ląduje w luce, stojący w luce nie traci nic, bot-partner (`&bot=1`) kryje się w luce, po wszystkim nagroda i otwarte kraty.

**Do oceny** `#ocena`: tempo i czas na dojście do luki (`CRUSHER_CONFIG.timing`), czytelność luk, siła kary (`crush`), częstość pokoju (`chanceByFloor`), wygląd ścian i ołtarza.

## Krok 194 — Ołtarz zgniatacza: szybsze ściany, błąd z przyklejaniem, dotkliwa kara; pierwsza „zabójcza próba” `#ocena` `#oltarz-zgniatacza` `#smiertelne-proby`

**Skąd:** `#ocena` właściciela 8.12.2026 po teście kroku 193: ściany powinny zsuwać się szybciej; postać „zablokowała się na ścianie” przy próbie przepchnięcia jej w drugą stronę, a po zwarciu ścian trafiła na puste pole za niewielką karę; kara ma być dotkliwsza; pomysł: osobna kategoria zabójczych pułapek/eventów, wyraźnie odstających od zwykłych.

**Co weszło:**
- **Błąd:** `CrusherSite` odsuwał bohatera przez `body.reset`, który zeruje prędkość, a fizyka Arcade liczy ruch przed aktualizacją sceny — bohater tracił ruch co drugą klatkę i przyklejał się do ściany zamiast się wzdłuż niej ślizgać (też w bok, gdy ściana go dociskała). Teraz prędkość jest przywracana po `reset`. Pomiar w grze: przy dociskaniu `A` i naciśnięciu `W` bohater od razu jedzie w górę z pełną prędkością (wcześniej ~5 px na 3 s).
- **Szybciej:** czas ruchu ze 11,9 s do ok. 7 s (`closeBaseMs` 3600, `closePerTileMs` 380, `easePower` 1,7), drżenie przed ruchem 1,8 s zamiast 2,2 s.
- **Kara:** zgniecenie = 75% maks. HP (min. 30) i przeniesienie do luki — kto ma mniej, ginie (`crush` w `config/crusherConfig.ts`).
- **Nagroda:** 2 różne przedmioty (z puli aktywującego) i złoto 70 + 15 na piętro (wcześniej 1 przedmiot i 30 + 8); szansa na pokój spadła do 20–35% na piętro.
- **Oznaczenie:** czaszka i czerwona poświata nad ołtarzem, czerwony napis „[E] Uruchom ołtarz”, czerwona ikonka na minimapie.

**Kategoria „zabójczych prób” (propozycja, ołtarz zgniatacza jest pierwszym wpisem):**
1. *Oznaczenie:* wspólny język — czerwona czaszka w świecie, czerwona ikonka na minimapie, czerwony napis; zwykłe wydarzenia (pochodnia, sakiewka, ciemny pokój, skrzynia) zostają fioletowe i złote.
2. *Wybór, nie zasadzka:* próba zaczyna się wyłącznie od [E] gracza, jest w pustym pokoju (ślepa odnoga, gdy się da) i można ją ominąć; nigdy w pokoju z nawałą, na arenie ani na drodze do schodów.
3. *Rzadkość:* najwyżej jedna na piętro, 20–35% szansy (od piętra 2), nie w arenach bossów.
4. *Kara:* co najmniej 75% maks. HP albo śmierć — bez „łaski” i bez drugiej szansy w pokoju (poza przeniesieniem do luki). **Od kroku 196: porażka zawsze zostawia bohaterowi 25 HP.**
5. *Nagroda:* wyraźnie ponad zwykłe wydarzenia — 2 przedmioty i ok. 2–3× więcej złota.
6. *Kolejne pomysły do rozważenia:* zalewana komnata (woda/szlam podnosi się, bezpieczne wyspy), pokój kul ognia (kule z murów, schron za filarami), ruchome kolce w posadzce z lukami w rytmie. Gdy powstanie drugi przykład, wspólne liczby (barwa, szansa „max 1 na piętro”, mnożnik nagrody) przenosimy do `config/deadlyTrialConfig.ts`.

**Testy:** `tests/systems/crusher.test.ts` (kara 75%, nie zabija z pełnego zdrowia). `npm run build` zielony.

**Weryfikacja w grze:** `?floor=2&seed=7&crusher=1` — stojący pośrodku traci 75 HP z 100 (jedno zgniecenie, bez drugiego), ląduje w luce; dociskanie do ściany i skręt w bok ślizga bez zacięć.

## Krok 195 — Zabójcze próby: poziomy zgniatacz, kategoria w kodzie i nowa próba Memory (laboratorium) `#decyzja` `#smiertelne-proby` `#oltarz-zgniatacza` `#memory`

**Skąd:** prośba właściciela 15.12.2026: „ołtarz jest fajny, zrób też jego poziomą wersję”, dodać kategorię zabójczych prób razem z ołtarzem zgniatacza i kolejną pułapkę „memory” — trzeba w odpowiedniej kolejności wchodzić na płytki w sali, płytki podświetlają się na 2 s i trzeba zdążyć; własna wariacja mile widziana. Praca na linii `lab` (PR do `lab`, wdrożenie na `/topdown/lab/`); do `main` tylko za zgodą.

**Co weszło:**
- **Ołtarz zgniatacza w dwóch kierunkach.** Wariant „poziomy” z prośby rozumiem jako ściany jadące z góry i z dołu (dotychczasowe jechały z boków). Ta sama czysta logika działa na układzie transponowanym (`CrusherAxis`, `crusherDims`, `toLayoutSpace` w `systems/Crusher.ts`): widok rysuje w układzie ruchu i obraca grafikę, `CrusherSite` zamienia współrzędne ciała tam i z powrotem. Pokój pasuje do osi, gdy ma długość ≥ 6 kafli wzdłuż ruchu i ≥ 5 wierszy w poprzek (`config/crusherConfig.ts`). Adresy: `?crusher=h` (z boków), `?crusher=v` (z góry i z dołu), `?crusher=1` (dowolny).
- **Kategoria „zabójczych prób” w kodzie** (zasady z kroku 194): `config/deadlyTrialConfig.ts` (szansa na piętro — 0 na piętrze 1, 30–35% dalej, kara ≥ 75% maks. HP, nagroda 2 przedmioty i 70 + 15 złota na piętro, czyli ponad 2× sakiewka, wagi rodzajów, wspólna barwa czaszki), `systems/DeadlyTrials.ts` (rodzaje `DeadlyTrialKind`, losowanie kolejności z wagami, kara), `dungeon/DeadlyTrialPlanner.ts` (jedna próba na piętro, najpierw ślepe odnogi, gdy na wylosowany rodzaj nie ma pokoju — następny). Kara i nagroda są wspólne, więc ołtarz i Memory nie mogą się rozjechać (test pilnuje progu 75% i 2× złota). `RoomKind.Memory`, ikonka minimapy wspólna z ołtarzem (czerwona). Adresy: `?memory=1`, `?trial=1` (dowolna).
- **Memory** (`systems/Memory.ts`, `config/memoryConfig.ts`, `world/MemorySite.ts`, `effects/MemoryView.ts`): pusty pokój z ołtarzem i siatką płytek (odstęp 2 kafli, 6–15 płytek, kafel przejścia między każdą parą). [E] zamyka kraty; płytki świecą po kolei (0,65 s + 0,28 s przerwy), potem „TERAZ TY!” i **2 s na każdy krok** (pierwszy krok rundy +1,5 s na dojście), pasek czasu pod ołtarzem. Pomyłka albo spóźnienie to porażenie (75% maks. HP winnego, bez drugiej szansy, kraty się otwierają bez nagrody); komplet rund to 2 przedmioty i złoto.
- **Własne wariacje:** (1) **rosnąca sekwencja** jak w „Simon says” — 4 rundy po 3, 4, 5 i 6 płytek, każda runda powtarza poprzednią i dokłada jeden krok; (2) **podział płytek w co-opie** — szachownica dwóch barw (obwódka płytki), płytkę zalicza tylko jej właściciel, więc krok partnera trzeba zostawić partnerowi; pierwsza runda zawsze zawiera płytki obu właścicieli, a gdy właściciel jest powalony, jego płytki zalicza każdy; (3) **wejście liczy się przy przekroczeniu granicy płytki** (stanie na niej od wcześniej nie jest krokiem), a wejście w pokazie i rozgrzewce jest bez kary.
- **Bot-partner** radzi sobie w obu próbach. Zgniatacz — bez zmian (luka). Memory — `MemorySite.refugeFor`: gdy to jego krok, idzie po kaflach przejścia (BFS bez płytek, `memoryPath`) do swojej płytki, w pozostałym czasie stoi na wolnym kaflu.

**Decyzje (bez pytania, wg wcześniejszej zgody na rekomendowane ścieżki):** „poziomy” = ściany z góry i z dołu; Memory nie zabija z pełnego zdrowia (jak zgniatacz), ale porażka kończy próbę bez nagrody; tylko jedna kara w próbie (kto zawinił, nie cały zespół).

**Testy:** `tests/systems/memory.test.ts` (układ płytek, sekwencje, co-op, droga bota, cały przebieg, okna 2 s), `tests/systems/deadlyTrials.test.ts` (próg 75%, nagroda ≥ 2× sakiewka, wagi, wymuszenia), `tests/dungeon/DeadlyTrialPlanner.test.ts` (zastąpił test planera zgniatacza), rozszerzone `tests/systems/crusher.test.ts` (oś, transpozycja). `npm run build` zielony.

**Weryfikacja w grze (dev, `window.__game`):** `?floor=2&seed=7&crusher=v` — ściany z góry i z dołu, luki jako pionowe pasy, zgniecenie 100 → 25 HP i przeniesienie do luki; `crusher=h` bez zmian. `?memory=1` — przejście 4 rund po kolei (nagroda +85 złota), zła płytka w 2. rundzie → 25 HP i otwarte kraty, brak ruchu w 2. rundzie → porażka po 3,5 s; z `bot=1` bot sam zalicza swoje płytki, bez pomyłek.

**Do oceny:** czytelność pokazu (czas świecenia 0,65 s), długość rund, czy podział płytek w co-opie bawi, siła kary przy porażce.

## Krok 196 — Zabójcze próby po ocenie: runy na płytkach Memory, większe odstępy, szybszy zgniatacz z sypiącym się tynkiem, kara „zostaje 25 HP” (laboratorium) `#ocena` `#decyzja` `#smiertelne-proby` `#memory` `#oltarz-zgniatacza`

**Skąd:** `#ocena` właściciela 16.12.2026 po teście kroku 195: w Memory za łatwo przypadkowo wcisnąć mijaną płytkę (większe odstępy); czytelność jest dobra, ale każda płytka ma dostać unikalny symbol runiczny, który się podświetla zamiast całej płytki; zwężające się ściany nieco szybciej plus efekt sypiącego się tynku; kara za nieudaną próbę ma zawsze zostawiać 25 HP.

**Co weszło:**
- **Odstępy w Memory:** płytki stoją co 3 kafle (dwa kafle przejścia), gdy pokój mieści 6+ płytek (np. 9×8); w ciasnych pokojach (od 7×5) dalej co 2 (`grid.spacings` `[3, 2]`). Strefa kroku płytki zmalała z ±14 do ±10 px, a sama płytka jest mała (24 px z kafla 32 px), więc mijanie jej bokiem nie liczy się jako krok.
- **Runy:** 15 różnych znaków 7×7 (`MEMORY_RUNES` w `config/memoryConfig.ts`); każda płytka ma własną (`MemoryPlate.rune`, unikalna w pokoju, losowa z seeda). W pokazie zapala się sama runa (barwa i poświata), a płytka zostaje kamienna; dobry krok zapala runę na zielono, pomyłka na czerwono. W co-opie obwódka płytki pokazuje właściciela.
- **Zgniatacz szybciej:** czas ruchu ok. −11% (`closeBaseMs` 3200, `closePerTileMs` 340; pokój 9 kafli: ok. 6,3 s zamiast 7 s).
- **Sypiący się tynk:** drobiny odpadają od czoła każdej jadącej ściany i spadają z sufitu w wolnej części pokoju; im szybciej jadą ściany, tym gęściej (18 → 110 drobin/s), w drżeniu przed ruchem kapie rzadko, w chwili zwarcia leci kurz ze wszystkich czół naraz (`CRUSHER_VISUAL.plaster`). Do tego ciągłe drżenie kamery przez cały ruch ścian (`moveShake`) zamiast jednego wstrząsu na starcie.
- **Kara „zostaje 25 HP”:** porażka w próbie (zgniecenie i pomyłka w Memory) zostawia bohaterowi dokładnie 25 HP (`penalty.leaveHp` w `config/deadlyTrialConfig.ts`; zasada 4 kategorii zmieniona z „≥ 75% maks. HP”). Kara omija tarcze i nietykalność (`Player.applyTrialPenalty`), żeby była przewidywalna. Kto miał mniej niż 25 HP, zostaje przy swoich (kara nie leczy) — próba nie zabija już nikogo.

**Decyzje (bez pytania):** „zawsze 25 HP” rozumiem jako „do 25 HP”, a nie „ustaw na 25” (to leczyłoby ranne postacie); kategoria dalej ma najwyżej jedną próbę na piętro i nagrodę 2 przedmioty + złoto.

**Testy:** `tests/systems/memory.test.ts` (odstęp 3 i 2 zależnie od pokoju, unikalne runy, strefa mniejsza niż kafel), `tests/systems/deadlyTrials.test.ts` i `crusher.test.ts` (kara zostawia 25 HP, nie leczy). `npm run build` zielony.

**Weryfikacja w grze:** `?floor=2&seed=7&memory=1&bot=1` — runy świecą pojedynczo, bot zalicza swoje płytki bez pomyłek; `?crusher=h|v` — zgniecenie 100 → 25 HP, tynk i drżenie widoczne w ruchu ścian.

## Krok 197 — Trzecia zabójcza próba: Pochodnie (próba światła; laboratorium) `#decyzja` `#smiertelne-proby` `#pochodnie`

**Skąd:** propozycja nr 1 z listy trzech kolejnych prób; właściciel 16.12.2026: „bierzemy wszystkie trzy. Przypomnę, że drugi akt ma być trudniejszy i usłany pułapkami”. Dwa pozostałe pomysły (Zalewana komnata, Wahadła) robią równolegle inne wątki, więc ten wpis dotyka wspólnych plików minimalnie (enum rodzajów, waga, planer, adres). Praca na linii `lab` (PR do `lab`, wdrożenie na `/topdown/lab/`); do `main` tylko za zgodą. **Numer kroku:** inne wątki mogły wziąć ten sam numer — przy scalaniu DEVLOG przenumerować.

**Co weszło:**
- **Zasada próby:** [E] przy ołtarzu zamyka kraty, pokój tonie w ciemności (1,8 s), a wzdłuż ścian stoi 6–8 zgaszonych pochodni (parzyście, równo na obwodzie, z dala od wejść). Bohater niesie iskrę — wystarczy podejść do pochodni (zasięg 20 px, bez przycisku). **Trzeba, żeby paliły się wszystkie naraz**, zanim minie 20 s od startu zegara.
- **Gaśnięcie od najdalszej:** zapalona pochodnia pali się ograniczony czas i gaśnie; pochodnie dalej od ołtarza palą się krócej (−250 ms na kafel względem najbliższej). Czas palenia wynika z szacunku okrążenia (`idealTourMs`: zachłanna trasa od ołtarza po wszystkich pochodniach w tempie 170 px/s) × 1,6 — w pokoju 9×8 to okrążenie ok. 1,5 s, a palenie ok. 2,4 s, więc trzeba biec po obwodzie, ścinać rogi i najlepiej dashować. Płonącej pochodni nie da się „dolać”, zgasłą można zapalić od nowa (stąd 20 s na kilka podejść). Zapalenie następuje przy **wejściu** w zasięg iskry, więc stanie obok nie zapala w kółko.
- **Co-op (własna wariacja):** każdy bohater niesie iskrę swojej barwy (niebieska i pomarańczowa), pochodnie mają te dwie barwy na przemian, a pochodnię zapala tylko ten, kogo jest barwa (powalony partner → zapala każdy). Barwy leżą na przemian, więc każdy obchodzi cały obwód (co drugą pochodnię) — czas palenia zostaje taki sam (`burn.coopScale` 1). Porażka obciąża tego, kto zostawił więcej zgaszonych pochodni swojej barwy (remis i solo — aktywującego).
- **Wygląd:** mrok to osobna warstwa tylko nad pokojem (`effects/LightTrialView.ts`, z kręgami światła bohaterów i palących się pochodni, które maleją wraz z paliwem); płomienie i iskry leżą nad mrokiem; zgaszone pochodnie mają tlący się pierścień, żeby dało się je znaleźć w ciemności; ostatnie 28% paliwa płomień miga. Rysowane w kodzie (jak zgniatacz i Memory). Pasek czasu pod ołtarzem i licznik „5/8” nad nim.
- **Kategoria:** `DeadlyTrialKind.Torches`, `RoomKind.Torches` (pusty pokój z ołtarzem, planery wrogów i kapliczek go pomijają), waga 2 (jak Memory), kara ze wspólnego configu — porażka zostawia 25 HP, nagroda 2 przedmioty i złoto. Nic nowego w zasadach kategorii.
- **Bot-partner:** zapala najbliższą zgaszoną pochodnię swojej barwy; gdy wypaliła się pod nim, odchodzi za zasięg iskry i wraca; poza pokojem wraca do gracza jak zawsze (`LightTrialSite.refugeFor`).
- **Adres:** `?torches=1` wymusza próbę (`?trial=1` losuje dowolną z czterech).
- Pliki: `systems/LightTrial.ts` (czysta logika), `config/lightTrialConfig.ts` (wszystkie liczby), `world/LightTrialSite.ts`, `effects/LightTrialView.ts`.

**Decyzje (bez pytania):** „gaszą się od najdalszej” — rozumiem jako krótszy czas palenia pochodni dalej od ołtarza (przy tej samej chwili zapalenia najdalsza gaśnie pierwsza); „wszystkie w ok. 20 s” — jako wszystkie naraz w oknie 20 s; porażka tylko przez upływ czasu (nie przez pierwsze zgaśnięcie), żeby można było poprawiać.

**Testy:** `tests/systems/lightTrial.test.ts` (układ: parzysta liczba, obwód, wejścia wolne, determinizm; czasy palenia: dalsze gasną wcześniej, okrążenie mieści się w paleniu z zapasem poniżej 2×; przebieg: wygrana, zbyt wolne okrążenie, brak „dolewania”, porażka po 20 s, co-op: kolor i wina), rozszerzone `deadlyTrials.test.ts` i `DeadlyTrialPlanner.test.ts`. `npm run build` zielony.

**Weryfikacja w grze:** `?hero=barbarian&floor=2&seed=7&torches=1` — ciemność, tlące się pierścienie, okrążenie teleportem → „ZALICZONE!”; bez ruchu po 20 s: 100 → 25 HP i kraty w górę; z `&bot=1`: bot zapala swoje pochodnie (poza pokojem sam wraca do gracza), wygrana we dwoje.

**Do oceny:** czas palenia (zapas okrążenia 1,6×), jasność mroku i widoczność zgaszonych pochodni, czy 20 s to dość na poprawki, czy w co-opie podział na barwy jest czytelny.
## Krok 198 — Zalewana komnata: próba wody (zabójcza próba, laboratorium) `#decyzja` `#smiertelne-proby` `#zalewana-komnata`

**Skąd:** propozycja nr 2 z trzech nowych zabójczych prób (koordynator 16.12.2026); właściciel: „bierzemy wszystkie trzy” i przypomniał, że **drugi akt ma być trudniejszy i usłany pułapkami** — wodę warto potem przenieść do Aktu II. Dwie pozostałe próby (Pochodnie, Wahadła) robią równolegle inne wątki, więc zmiany we wspólnych plikach są minimalne.

**Jak to działa:** pusty pokój z ołtarzem-czaszką na kamiennej wyspie w jednym z narożników siatki wysp (kamienne płyty 2×2 kafle, przerwa 1 kafel — dash ma ok. 2 kafli). [E] zamyka kraty (1,8 s drżenia), potem trujący szlam zalewa podłogę **od muru do środka** (pierścień co 0,52 s). Po zalaniu wynurza się **przełącznik** w przeciwległym narożniku (do tego czasu jest pod wodą — nie da się go zająć wcześniej). Trzeba dojść do niego **przeskokami dashem z wyspy na wyspę**; każda wyspa **kruszy się po jednym użyciu** (2,7 s po pierwszym kroku, pęka na ostatnią sekundę), a startowa po 4,6 s od początku przybierania. Kto stoi w wodzie (poza dashem) dłużej niż 0,16 s, ponosi karę całej kategorii (zostaje 25 HP), próba kończy się bez nagrody i woda opada. Dotknięcie wynurzonego przełącznika = wygrana: 2 przedmioty i złoto z wspólnego configu.

**Układ (`planFloodLayout`):** siatka do 3×3 wysp; start i przełącznik w przeciwległych narożnikach, więc trasa ma zawsze ≥ 2 przeskoki; reszta wysp losowa (60%), każda osiągalna ze startu — ślepe zaułki robią z trasy zagadkę (kruszą się po użyciu). Pokój co najmniej 8×5 albo 5×8 (`fitsFlood`).

**Co-op i bot:** wygrywa pierwszy, kto dotknie przełącznika; porażka któregokolwiek bohatera kończy próbę dla obu, a karę dostaje winny. **Bot-partner** skacze sam: `planFloodHop` (czysta logika) wybiera najkrótszą trasę po stojących wyspach, staje w miejscu, z którego lądowanie wypada w głębi następnej wyspy, i dashuje. W mózgu bota `refuge` może teraz nieść znacznik `dash` (`BotRefuge`), a do odnowienia dasha bot stoi (`refugeDashCooldownMs` 760 ms — odnowienie bota z walki to 1200 ms, za wolno na przeskoki).

**Pliki:** `config/floodConfig.ts` (wszystkie liczby i napisy), `systems/Flood.ts` (układ, stan, plan bota), `world/FloodSite.ts`, `effects/FloodView.ts` (woda, płyty, pęknięcia, dźwignia — rysowane w kodzie), `?flood=1`. Wspólne punkty z innymi próbami: `DeadlyTrialKind.Flood`, `RoomKind.Flood`, waga `flood` w `DEADLY_TRIAL_CONFIG`, `TrialConfigs.flood`, `setupTrial` i `refuge` w `GameScene`, kraty w `FloorDressing`, `?flood=1` w `startOverrides` — przy scalaniu z Pochodniami i Wahadłami to ostatnie miejsca do ręcznego zszycia, numer kroku też.

**Decyzje (bez pytania):** przełącznik zalany do końca przybierania (inaczej dałoby się czekać na nim od początku); kara i nagroda bez zmian względem kategorii; wyspy 2×2 z przerwą 1 kafel, bo dash ma stałą długość (przedmioty zmieniają tylko jego odnowienie).

**Testy:** `tests/systems/flood.test.ts` — dopasowanie pokoju, układ (wyspy w pokoju, przerwy, ≥ 2 przeskoki, osiągalność, deterministyczność), fazy i czasy, zwłoka w wodzie, kruszenie, wygrana, **symulacja bota na 7 rozmiarach pokoi × 80 seedów** (też z dashem 77 px Czarodziejki), plus planer próby (`DeadlyTrialPlanner.test.ts`). `npm run build` zielony.

**Weryfikacja w grze:** `?floor=2&seed=7&flood=1&bot=1` — bot przeskakuje po wyspach i dotyka przełącznika (wygrana, kraty się otwierają); `?floor=3&seed=3&flood=1` bez ruchu — wyspa startowa się wali, bohater zostaje z 25 HP.

## Krok 199 — Wahadła: zabójcza próba rytmu (laboratorium; numer 199 — trzy równoległe wątki miały 197; kolejność scalenia: Pochodnie 197, Zalewana komnata 198, Wahadła 199) `#decyzja` `#smiertelne-proby` `#wahadla`

**Skąd:** koordynator zaproponował trzy kolejne zabójcze próby (Pochodnie, Zalewana komnata, Wahadła); właściciel 16.12.2026: „bierzemy wszystkie trzy. Przypomnę, że drugi akt ma być trudniejszy i usłany pułapkami”. Ten krok to próba nr 3 — Wahadła (pozostałe dwie powstają w osobnych wątkach; wspólne pliki, czyli `DeadlyTrialKind`, `RoomKind`, planer i `GameScene`, zmieniłem minimalnie).

**Co weszło:**
- **Próba:** `DeadlyTrialKind.Pendulums` / `RoomKind.Pendulums`, wymuszenie `?pendulums=1`, losowanie z wagą 2 (razem ze zgniataczem 2 i Memory 2). Pasuje pokój o dłuższym boku ≥ 9 kafli i krótszym ≥ 5 (to ok. połowa zwykłych pokoi); dłuższy bok to oś drogi, więc działa poziomo i pionowo, a koniec startowy jest po stronie wejść do pokoju.
- **Przebieg:** [E] przy ołtarzu startowym zamyka kraty, 1,8 s wstępu (drżenie, belki się „rozkręcają”), potem 3 pasy co 64 px w poprzek drogi. Na każdym pasie kołysze się belka (parzyste pasy: **wahadło**, nieparzyste: **kosa**, dłuższa, z hakiem) od ściany do ściany; pośrodku zostaje przy ścianie co najmniej 38 px wolnej posadzki. Kto stoi w belce (ciało = promień 7 px), przegrywa: zostaje z 25 HP (wspólna kara kategorii, `applyTrialPenalty`), kraty otwierają się po 1,7 s, bez nagrody. Meta za ostatnim pasem (zielony cokół): 2 przedmioty i złoto jak w pozostałych próbach.
- **Narastający rytm:** okres wahnięcia spada z 3,0 s do 1,75 s przez 24 s od startu (`tempo` w `config/pendulumConfig.ts`); fazy pasów to losowa kolejność `0, ½, ¼, ¾` z seeda, więc okna otwierają się w różnych momentach. Sygnalizacja: **dźwięk** — „tyk” na pasie w każdym skrajnym wychyleniu (dwa razy na okres, z miejsca pasa), **obraz** — czerwona strefa na podłodze pod belką i pasy, które pulsują z prędkością belki i błyskają przy „tyku”; szyny zawieszenia z uchwytami przy ścianach.
- **Co-op:** na podłodze w środku odstępu przed każdym pasem jest płytka wstrzymania. Kto na niej stoi, zatrzymuje belkę tego pasa w miejscu (wstrzymana belka robi się jasnoniebieska) na najwyżej 2 s; potem płytka się blokuje i ładuje (łuk wokół płytki), działa znowu po naładowaniu do 1 s. Partner musi przejść, więc stojący na płytce sam przechodzi dopiero po zejściu z niej. Próbę wygrywają dopiero wszyscy żywi bohaterowie na mecie (powalony nie blokuje).
- **Bot-partner:** przechodzi próbę sam (`PendulumSite.refugeFor` → `pendulumBotTarget`): idzie po krawędzi pokoju, staje tuż przed pasem i rusza, gdy belka nie dosięgnie go w żadnym możliwym czasie przejścia (okno liczone dla chodu 140–260 px/s). Nie używa płytek wstrzymania.
- **Wydajność i klatki:** belki liczone w podkrokach po 16 ms, żeby wolna klatka nie przeskoczyła stojącego bohatera; zegar belek idzie razem z zegarem gry (ucięcie dopiero przy przerwie > 250 ms).

**Decyzje (bez pytania):** (1) zamiast jednego „długiego wahadła na pas” belka jest zamachem w poprzek pasa (od ściany do ściany), bo w widoku z góry tylko tak okno przejścia jest czytelne; (2) trafienie kończy próbę natychmiast jak pomyłka w Memory (bez drugiej szansy); (3) dash nie daje nietykalności w belce — pomaga tylko szybkością; (4) pasy są po 3 (pokój ma maks. 10 kafli); przy dłuższych pokojach w przyszłości do 4 (`lanes.max`).

**Testy:** `tests/systems/pendulums.test.ts` (układ i wymiary, obie osie i odwrócenie, fazy z seeda, płytki co-op, trafienia, przebieg próby i wygrana w co-opie, wstrzymanie i ładowanie płytek, bot przechodzi wszystkie pokoje/seedy/prędkości także przy wolnych klatkach 50 ms, w końcowym tempie przy ścianie jest okno ≥ 2× dłuższe niż przejście), `tests/dungeon/DeadlyTrialPlanner.test.ts`, `tests/systems/deadlyTrials.test.ts`, `tests/systems/startOverrides.pendulums.test.ts`. `npm run build` zielony.

**Weryfikacja w grze (Chromium bez GPU):** `?hero=barbarian&floor=2&seed=7&pendulums=1&bot=1` — bot (Czarodziejka) przechodzi 3 pasy 5/5 razy, po przeniesieniu lidera na metę 110 złota i 2 przedmioty, kraty w górę; `?hero=archer&floor=3&seed=3&pendulums=1` — pokój pionowy (oś y), wejście w belkę → 85 → 25 HP, kraty otwierają się, bez błędów w konsoli. Pierwsza wersja bota ginęła na ostatnim pasie przy wolnych klatkach (zatrzymywał się za miejscem oczekiwania, w strefie ostrzegawczej) — poprawione (cofa się na miejsce oczekiwania) i objęte testem klatek 50 ms.

**Czeka na ocenę:** tempo (3,0 → 1,75 s) i czas narastania, szerokość okna przy ścianie, czytelność czerwonych pasów w ciemnych piętrach, wygląd belki (rysowana w kodzie), hak kosy, wymiana płytek wstrzymania (2 s) w co-opie, czy 3 pasy wystarczą.

## Krok 200 — Start gry nie pada, gdy przeglądarka nie pobierze arkusza kafli (poprawka błędu z testu Pochodni; laboratorium) `#ocena` `#diagnostyka`

**Skąd:** właściciel 16.12.2026, po odpaleniu testu Pochodni na `/topdown/lab/` w przeglądarce, w której dawno nie grał: na ekranie startowym komunikat „TypeError: can't access property „groups", e is undefined” (Firefox).

**Przyczyna:** to nie próba Pochodni. `BootScene.create` woła `registerTorchAnimation(…, this.cache.json.get(jsonKey))` dla arkuszy kafli wszystkich biomów. Gdy przeglądarka nie pobrała któregokolwiek JSON-a (np. zepsuty wpis w cache po wdrożeniach), Phaser kończył ładowanie normalnie, a `tileset` był `undefined` → `tileset.groups` (w Chromium: „Cannot read properties of undefined (reading 'groups')”). Błąd dotyczył więc każdego linku, także Zalewanej komnaty i Wahadeł, ale tylko w przeglądarce z uszkodzonym plikiem. W raportach D1 nie ma tego błędu (żaden tester go nie zgłosił).

**Co weszło:** `core/assetRetry.ts` (czysto: co brakuje, adres z `?retry=N`, komunikat). `BootScene` po ładowaniu sprawdza arkusze kafli (JSON, PNG, klatki), brakujące pobiera ponownie (2 próby, z parametrem omijającym cache) i dopiero potem rzuca czytelny błąd „Nie udało się pobrać plików gry (…). Odśwież stronę z pominięciem cache (Ctrl+F5)”; do dziennika F9 trafia `tileset-missing`.

**Testy:** `tests/core/assetRetry.test.ts`. W przeglądarce (Playwright, blokada `graveyard_tileset.json`): stary kod — `reading 'groups'` (odtworzone); nowy kod — 404 w cache na pierwszym żądaniu: gra startuje po ponowieniu; plik zablokowany na stałe: komunikat o odświeżeniu zamiast `groups`. Próby Pochodnie, Zalewana komnata i Wahadła przeszły w Chromium bez błędów strony.

## Krok 201b — Czarodziejka po przejściu gry (numer 201 dzielony z wpisem „Tablica wyników”; kolejność scalenia: Tablica 201, reset 202, Czarodziejka 201b): słabszy promień, Supernowa z rozbiegiem, falami i Przeciążeniem (laboratorium) `#ocena` `#czarodziejka` `#balans` `#supernowa`

**Skąd:** właściciel (20.12.2026) przeszedł grę Czarodziejką (7 pięter, 886 zł, 22 przedmioty, 2 przemiany): „wydaje się zbyt silna, a jej superumiejętność jest bardzo niewidoczna i brakuje jej impactu”. Rdzeń klasy (ciągły promień + chód ze spowolnieniem) zostaje bez zmian (decyzja z kroku 180).

**Przyczyny przewagi** (analiza liczb z `loadout`, te same funkcje co w grze; pojedynczy cel, pełne 3 s Wyrwy + 1 s blokady; Ostrze i Rękawice to dwa przedmioty, które liczą się najbardziej):

| Zestaw | Barbarzyńca | Promień przed | Promień po |
|---|---|---|---|
| bez przedmiotów | 48/s | 47/s | 39/s |
| Ostrze ×2, Rękawice ×1 | 69/s | 71/s | 53/s |
| Ostrze ×4, Rękawice ×2 | 94/s | 101/s | 76/s |
| Ostrze ×5, Rękawice ×3 | 113/s | 124/s | 88/s |
| Ostrze ×8, Rękawice ×5 | 142/s | 158/s | 114/s |

1. **Premia z Ostrza rosła ×4 razem z Wyrwą** (premia wchodziła do `damagePerTick`, a Wyrwa mnoży całe tyknięcie), więc każdy przedmiot na obrażenia był u niej wart czterokrotnie więcej niż u barbarzyńcy.
2. **Rękawice skracały odstęp tyknięć w pełnej mierze**, a promień przy tym przebija wszystkich w linii (170 px, szerokość ×3) i bije z dystansu — w pojedynkę już wyprzedzał barbarzyńcę, a w tłumie i na bossach z uchylaniem się dochodzą przebicie i bezpieczeństwo.
3. Do tego kule w czasie blokady promienia, Passa (`outgoingMultiplier` działa na tyknięcia), Fala ostrza i Rozpęd liczone od impulsu promienia (co 3. tyknięcie).
Bot-partner tego nie pokazuje (nie trzyma PPM jak człowiek): na piętrze 3 z zestawem ×5/×3 Czarodziejka bota robiła 43/s, a barbarzyńca 57/s (`node tools/balance.mjs --items "blade*5,gloves*3,heart*3" --god 1 --floors 3-3 --only boss`) — to samo wąskie gardło co w pomiarze U8e.

**Co zmieniłem (promień):**
- `damagePerTick` 6 → 5; premia z Ostrza (`bladeDamageFraction` 0,34 → 0,4) jest osobnym polem `itemBonusPerTick` i rośnie z Wyrwą tylko do ×`growth.bonusMultiplier` = 2 (podstawa dalej ×4).
- `attackSpeedFraction` = 0,5: odstęp tyknięć dostaje połowę przyspieszenia z Rękawic i Rozpędu (`beamCooldownMultiplier`).
- Efekt: w pojedynkę promień to teraz ok. 75–80% barbarzyńcy w każdym zestawie (test pilnuje przedziału 60–90%), a przewaga zostaje w zasięgu, przebiciu i bezpieczeństwie. HP, chód, kule, teleport i statusy impulsu bez zmian.

**Supernowa (R) od nowa** (`config/heroConfig.ts` `ultimate`, `systems/Ultimate.ts`, `combat/UltimateManager.ts`):
- **Rozbieg 0,45 s:** pierścień zapada się do jądra, które rośnie i jaśnieje (już nietykalna; dźwięk akordu z `SoundCue.Ultimate`).
- **3 fale** po 0 / 170 / 340 ms od końca rozbiegu, promienie 90 / 140 / 200 px, obrażenia 50 / 55 / 65 (razem 170 w środku, wcześniej jedno kółko 88, promień 130); każda fala to gruby pierścień z wypełnieniem (`effects.supernovaWave`), tąpnięcie (`SoundCue.Nova`) i odrzut 380. Pierwsza fala daje fioletowy, półprzezroczysty błysk ekranu (nie pełna biel; `reduceFlashes` go pomija) i wstrząs ×2.
- **Pociski wrogów w kole fali znikają** (`ProjectileManager.clearInRadius`); fale bossów (`waves`) zostają — to ich mechanika.
- **Przeciążenie 3 s:** od pierwszej fali promień PPM świeci bez limitu i bez blokady (`BeamChannel.overcharge`), a Wyrwa startuje od 55% narastania (×2,1 obrażeń, ×1,8 szerokości na starcie). Widać to: jaśniejsza otoczka wokół promienia i trzy obracające się łuki przy Czarodziejce (mrugają w ostatniej sekundzie). Nietykalność 3 s od końca rozbiegu (jak wcześniej tarcza).
- **Ile to daje:** na arenie piętra 3 (750 HP, Ostrze ×5, Rękawice ×3, bohaterka stoi 90 px od bossa i trzyma PPM) Supernowa dokłada ok. +300 obrażeń w pierwszych 3,5 s (boss padł po ok. 5 s zamiast po 7–8 s); do porównania — Szał barbarzyńcy dokłada ok. +230 (z konfiguracji: ×1,5 obrażeń na sekundę przez 4 s). Pasek mocy jak dotąd (50 s albo zabicia).

**Narzędzia:** `tools/balance.mjs` dostał `--items <lista|default>` (zestaw jak po przejściu pięter albo własna lista `blade*5,gloves*3`) i `--god 1` (bot nie ginie, mierzymy same obrażenia).

**Testy:** `tests/systems/sorcery.test.ts` (podział premii, `beamCooldownMultiplier`, 60–90% barbarzyńcy dla pięciu zestawów, `BeamChannel.overcharge`: bez limitu, próg Wyrwy, brak blokady po puszczeniu, zniesienie blokady), `tests/systems/ultimate.test.ts` (oś czasu fal, `dueSupernovaWaves`, nietykalność z rozbiegiem). `npm run build` zielony.

**Weryfikacja w grze (Chromium, kroki 16 ms):** `?hero=sorceress&floor=3&seed=7&boss=1` — R: rozbieg, błysk, 3 pierścienie, łuki Przeciążenia, promień z otoczką; bez błędów w konsoli.

**Czeka na ocenę:** czy 75–80% barbarzyńcy w pojedynkę to dobra półka (nie za mało w nawale?), długość rozbiegu 0,45 s, siła 170 + Przeciążenie, czytelność błysku i pierścieni na jasnej posadzce (ruiny) i w ciemnych piętrach, czy Przeciążenie powinno też dawać szybszy chód.

## Krok 201 — Tablica wyników: kolejka nie blokuje się na odrzuconym wpisie; bezpiecznik kart uśpionych w raportach awarii (laboratorium; numer 201, bo 200 to PR #138) `#uwagi-testera` `#tablica-wynikow` `#diagnostyka`

**Skąd:** uwaga testera bulermiszcz z 2.11 („tablica highscore nie dodaje nowych wyników, cały czas są te same”) i zestawienie testerów z 16.12: crashe w skrzynce to głównie karty w tle (Android Firefox), czyli fałszywe alarmy wykrywacza „sesja urwana”. Właściciel 20.12: „zbadaj sprawę tablicy wyników i dodaj bezpiecznik dla uśpionych kart”.

**Śledztwo (tablica):** worker i baza działają — tabela `scores` ma 55 wpisów, ostatni z 7.12, odczyt `GET /scores` jest `no-store`, limit 50 wpisów, serwer przyjmuje poprawne wyniki. W bazie nie ma żadnego wyniku bulermiszcza z 2.11 (jego wpisy: 17.10, 7.11, 13.11), więc albo grał w tym czasie bez zapisu, albo wynik nie doszedł. Dwie przyczyny w kodzie:
- **Projekt ekranu (najpewniejsze):** ekran startowy pokazuje tylko top 3 oraz *najlepszy* własny wynik. Run z piętra 1 (złoto 0–300) nigdy nie wejdzie do top 3 i nie zmienia „najlepszego własnego” (u niego 855, miejsce 6), więc lista wygląda zawsze tak samo. Nowe wyniki widać tylko na ekranie śmierci. **Propozycja, nie wdrożona (zmiana wyglądu menu):** dopisać do sekcji wiersz „Ostatni: N zł · piętro P · miejsce M”.
- **Błąd (naprawiony):** kolejka niewysłanych wyników (`SharedHighscores.flushOutbox`) przy KAŻDYM błędzie przerywała wysyłkę. Wpis odrzucony na stałe przez workera (400 „invalid entry” — np. zegar komputera przesunięty o >24 h, zły bohater; 403 — zły origin) zostawał na czele kolejki na zawsze i blokował wszystkie późniejsze wyniki. Teraz odmowa 4xx (poza 408/429) wyrzuca wpis z kolejki i wysyłka idzie dalej; błędy tymczasowe (sieć, 429, 503, 5xx) nadal zatrzymują kolejkę do następnej próby. Wyrzucenie zapisuje zdarzenie `score-rejected` w dzienniku (F9). Czy to dotknęło bulermiszcza — nie da się stwierdzić (kolejka jest w jego przeglądarce).

**Bezpiecznik kart uśpionych:** przeglądarki usypiają i zwalniają ukryte karty bez `pagehide`, więc następny start widział „sesję urwaną” i (za zgodą) wysyłał raport `crash`. Teraz: (1) dziennik zapamiętuje, czy karta była ukryta w chwili ostatniego zapisu (`DiagSession.hidden`, ustawiane z `visibilitychange`); urwana sesja z `hidden` to zdarzenie informacyjne `previous-session-ended-in-background`, bez pytania o zgodę i bez wysyłki, a `abnormalPrev` w raporcie jej nie liczy (`endedInBackground`, `endedAbnormally`); (2) utrata WebGL na ukrytej karcie to `webgl-context-lost-hidden` (ostrzeżenie, nie krytyczne); (3) `webglcontextrestored` anuluje oczekujące zgłoszenie z utraty WebGL (`AutoReportPolicy.onRecovered`). Prawdziwe błędy JS i awarie widocznej karty działają jak dotąd.

**Testy:** `sharedHighscores.test.ts` (400 nie blokuje kolejki, 429/503 zatrzymują, `permanent`), `remoteScores.test.ts` (kod HTTP w błędzie), `autoReport.test.ts` (karta uśpiona w tle, anulowanie po przywróceniu WebGL), `diagnostics.test.ts` (`endedInBackground`, stary zapis bez pola).

## Znane ograniczenia i backlog

Porządek z kroku U0 (10.11.2026). Dawny backlog (kroki 20–184a) w całości w „Archiwum backlogu” na końcu pliku.

**1. Do oceny** `#ocena` — jedna lista z linkami do gry: `public/do-oceny.html` (w grze testerów `wvytz.github.io/topdown/do-oceny.html`, na podglądzie `…/topdown/upgrade/do-oceny.html`). Nowy krok z „czeka na ocenę” dopisuje tam pozycję; ocenioną przenosimy do wpisu kroku jako `#ocena` i usuwamy ze strony. Najpilniejsze: czas klatki na telefonie właściciela (`?perf=1`) — punkt odniesienia dla U1–U3.

**2. Otwarte decyzje właściciela** `#decyzja`
- Nazwa biomu piętra 5 (Zadymiona palarnia / mieszkanie gracza).
- Wspólna tablica wyników telefonów (zmiana w workerze).
- Gdzie wraca Pajęcze leże (poza wspinaczką od kroku 127); Kat Otchłani i Strażnik Bram poza wspinaczką od kroku 182.
- Dodatkowe sekretne komnaty po bossach innych niż Grzybnia.
- Większe nagrody i trudność w kolejnych kręgach (endless loop), finałowy boss wieży — z Aktem II.

**3. Do zrobienia — upgrade Aktu I** (`docs/UPGRADE.md`, gałąź `upgrade-fable`; przed każdym etapem i po nim `npm run shots` i `npm run perf`)
- **U1 fundament renderu — zrobione (krok U1).** Po nim: pomiar `?perf=1&gfx=medium` na telefonie właściciela → ewentualnie Średnia jako automat telefonu; poświata pochodni poza kadrem kosztuje przejście GPU — od kroku U3 tylko w kadrze.
- **U2 feel walki — zrobione (krok U2):** iskry, smuga, rozpad, hitstop tylko obrazu, wybuchy nad mrokiem, światło pocisków wrogów. Jaskrawsza krew — zrobione w U4c, smagnięcie Matki Pająków — w U6. Do oceny: długości hitstopu i próg ciężkiego ciosu (`config/combatFeelConfig.ts`).
- **U3 światło 2.0 — zrobione (krok U3):** światła pocisków, magii i wybuchów w mroku i Zaduchu, barwa na Wysokiej, Czarne Słońce, poświata tylko w kadrze. Do oceny: siła barw i Czarnego Słońca (`config/dynamicLightConfig.ts`), czas klatki telefonu z `?gfx=medium`. Nowe świecące elementy biomów → U4 razem z kaflami.
- **U4 kafle — zrobione (kroki U4a–U4c):** warianty płyt, progi, obwódka areny, nieregularny mur, mur wieży z wyrwami. Zrobione: U4b Grzybnia i Cmentarzysko, U4c Piekło, Lustrzana komnata i Ogród. Krew usunięta całkowicie (krok U4e, decyzja właściciela). Zadymiona palarnia zostaje na kaflach mieszkania (krok 138). U4f: skarbiec pająków w ukrytej komnacie Grzybni (czeka na ocenę: gęstość oplotu, piedestały, śluz).
- **U5 postacie — zrobione (kroki U5a–U5b, czeka na ocenę):** bezruch, trafienie, dash i śmierć wszystkich trzech bohaterów, akcent barwy barbarzyńcy, Totem z generatora, znaczniki P1/P2 w co-opie. Do oceny: czy ciała po śmierci i oddech w bezruchu „siedzą”.
- **U6 bossowie — zrobione (krok U6):** karta wejścia, kreski faz na pasku HP, śmierć Pożeracza i Palacza, błysk pazurów Matki Pająków, rekwizyty aren 6–7 z `tools/arena_props.py` (czeka na ocenę). Do rozważenia: osobny okrzyk/efekt w świecie przy zmianie fazy u bossów bez ryku.
- **U7 interfejs — zrobione (krok U7):** pikselowy krój na wszystkich ekranach, nowy HUD, karty w ramkach z rombami postępu, pauza/menu/wybór/minimapa w jednym stylu, „Moje przedmioty” i podpis runu na ekranie końca (czeka na ocenę). Do rozważenia: ikony przemian z generatora łupów zamiast samej ramki.
- **Pochodnie (krok 197, laboratorium)** `#pochodnie`: czeka na ocenę — czas palenia, jasność mroku, czytelność barw w co-opie.
- **Ołtarz zgniatacza (krok 193)** `#oltarz-zgniatacza`: czeka na ocenę — tempo, czytelność luk, kara, wygląd (rysowane w kodzie; ewentualny generator w `tools/`). Zgniatacz poziomy — krok 195 (laboratorium). Pomysł na później: wariant z wrogami w pokoju.
- **U8 rozgrywka — zrobione (kroki U8a–U8g, czeka na ocenę):** wydarzenia w pokojach (pochodnia, sakiewka, ciemny pokój), przeklęta skrzynia, Rozdeptanie, skok pajączka, pomiar botem (`docs/balance/U8e-2026-11-14.md`; propozycje liczb czekają na zgodę), złapanie Uciekiniera, własni wrogowie Lustrzanej komnaty i Bocianiego Ogrodu (U8g: polerka, spryskiwacz, wiadro z pianą, Odbicie; strach na wróble, sowa, ropucha, Cierniak — weszli do `main` w kroku 189).
- **U9 platformy — zrobione (kroki U9a–U9d):** U9a (bot goni bossa, wybiera przemianę, „Graj z botem” w menu), U9b (zmiana imienia w pauzie, filtr wulgaryzmów), U9c (usuwanie zapisów i wybór piętra dotykiem, podpowiedzi zależne od urządzenia), U9d (dźwięki ciężkiego zamachu, skoku pajączka i Rozdeptania) — etap zrobiony, czeka na ocenę.
- **U11 system wag** (`docs/WAGI.md`, pomysł właściciela 12.11.2026, `#wagi`): wagi ataków, Oddech i automatyczna garda, Zadyszka i atak kary, Szala (Passa i Odsłonięcie), arcade'owa sygnalizacja trafień zamiast krwi. **14.11.2026 `#decyzja` właściciel wybrał wersję lekką (§11): combo, pęknięcia i atak kary; Oddech i garda odłożone.** **U11a zrobione (czeka na ocenę):** Passa, pęknięcia, atak kary Kitera i Rushera/Czyhacza, `?wagi=0|1`. **U11b zrobione, U11a–U11b przyjęte przez właściciela 14.11.2026 (`#ocena`):** „!” w ciężkim zamachu, ciężkie ciosy Passy III, kara bossów, licznik na telefonie, unik bota, `npm run bench:wagi`. Dalej: strojenie liczb po ocenie właściciela; Oddech i garda tylko, jeśli wersja lekka okaże się za łatwa.

**4. Odłożone — tylko za zgodą właściciela**
- Kolidujące rekwizyty (zmieniają linię wzroku Kiterów).
- Szukanie bohatera przez wrogów po całym piętrze (od kroku 152 omijają rogi do miejsca, gdzie go widzieli).
- Synergie przedmiotów; kupiec między piętrami (z Aktem II); nowe rodzaje przedmiotów.
- Trzecia faza Wiedźmy z tarczą z ptaków i Wiedźma jako bohaterka — po upgradzie.
- Akt II (piekło z azteckimi torturami) — po upgradzie. **Propozycja z 11.11.2026: `docs/AKT2.md`** (Popielnik jako kryjówka po Wiedźmie, Zejście jako powtarzalne runy, Żar i Wota, etapy Z0–Z6+); zaakceptowana 11.11.2026, praca na gałęzi `akt-2`.

**5. Odrzucone:** ewolucje przedmiotów zmieniające sterowanie; lewitacja jako przemiana Butów (krok 151); beczki z prochem w ruinach (krok 48).

**6. Uwagi techniczne**
- Arena (11–13 kafli) jest wyższa niż widok w pionie (ok. 8,4 kafla); ataki są obszarowe z telegrafem, a od kroku 136 strzałka pokazuje bossa poza kadrem. Oddalenie kamery na arenie — tylko jeśli to nie wystarczy (zmienia balans).
- Domyślny pocisk wroga (pomarańczowe kółko z `BootScene`) nieużywany — zabezpieczenie.
- Podgląd upgradu nie wysyła wyników ani zgłoszeń F9 / „Napisz do autora” (build bez workera) — oceny właściciela zbieramy w czacie.
- `npm run perf` w kontenerze bez GPU mierzy pracę gry w JS wiarygodnie, ale odstęp klatek zależy od programowego rysowania — liczby absolutne tylko z prawdziwego urządzenia (`?perf=1`).

---

## Archiwum backlogu (stan po kroku 184a)

Dawny backlog bez zmian, do wyszukiwania historii decyzji i ocen. Aktualne listy są wyżej.



**Ocena właściciela po testach w grze (po kroku 20) — zaakceptowane:** `#ocena`
- [x] **Miecz barbarzyńcy (krok 21):** wygląd chodu i ciosu zaakceptowany.
- [x] **Kitery przy zoomie 2,0:** czytelność i zachowanie w porządku; reguła widoku (krok 18) zostaje.
- [x] **Martwa strefa kamery 60×45 px:** wygodna.
- [x] **Ślady szlamu po Novie:** nie przeszkadzają w odbiorze areny.
- [x] **Przedmioty bazowe bez pulsowania** (krok 20): dobrze widoczne na podłodze.
- [x] **Ogólnie:** gameplay czytelny i w pełni płynny.

**Ocena właściciela po testach leża (po kroku 23e) — zaakceptowane:** `#ocena` `#pajecze-leze`
- [x] **Pajęcze leże:** feel, spowolnienie (kokony, pajęczyny), wygląd postaci, pająki z sufitu.

**Ocena właściciela po teście walki z Matką Pająków (po kroku 25):** `#ocena` `#matka-pajakow`
- **Plama sieci:** wielkość (promień 60 px) w porządku.
- **Odległość lądowania sieci za bohaterem (85 px):** po kroku 26 zostaje — właściciel: „pajęczyny za naszymi plecami są fajne”.
- **Walka dalej „banalnie łatwa”.** Pomysły właściciela (do doprecyzowania na starcie kroku 26):
  - pajączki nie powinny wyskakiwać wszystkie naraz — zrobione w kroku 26 (spadają po kolei z sufitu pierścieniem wokół gracza);
  - pajączki mogłyby mieć skok do bohatera (doskok z dystansu zamiast samego biegu).
- Zasada „nie łagodzimy trudności” obowiązuje — tu kierunek jest odwrotny: walka ma być trudniejsza.

**Ocena właściciela po teście kroków 26–27:** `#ocena` `#matka-pajakow` walka „się zagęściła”; sprint, smagnięcie, strefa i trucizna w porządku. Matka Pająków **odłożona** — wracamy przy strojeniu. Szczegóły na końcu sekcji „Krok 27”.

**Matka Pająków — do zrobienia przy powrocie** `#matka-pajakow`:
- animacja smagnięcia jest słabo widoczna (właściciel zauważył ją przy drugim trafieniu) — wyraźniejszy ruch nóg albo błysk pazurów;
- sprawdzić wypychanie gracza przy ścianie po skoku (raz w moich testach gracz trafił w mur, przed poprawką);
- niezrealizowany pomysł: skok pajączka do bohatera;
- jaskrawsza krew (feedback po kroku 24).

**1. Następny etap (decyzja właściciela po kroku 27):** `#decyzja` nowe biomy i kolejne piętra — większy zbiór mechanik i poziomów tematycznych; strojenie wszystkiego później.

**Grzybnia (piętro 3) gotowa** `#grzybnia`: paleta, kafle i mgła (28a), płynne światło, zarażony pająk i grzybiec (28b), Król Pająków z paraliżem (29), purchawki (28c). Animacja śmierci Króla: krok 40.

**Plan właściciela po kroku 28c:** `#decyzja` najpierw powrót do „Mroku” (p. 2 backlogu) — zrobiony w kroku 30, test właściciela: „super” — potem kolejny biom. Krok 31: lekko losowa kolejność ataków bossów.

**Cmentarzysko (piętro 4) w toku** `#cmentarzysko`: krok 32a (paleta C, kafle, dekoracje, mgiełka) i 32b (zarażony i siewca) zrobione. Krok 33: Wampirzy Lord (spiżarnia, uczta, kąsanie, szarża, tasak, zew). Krok 39: wygląd z paczki właściciela — boss to teraz **Grzybowy Pożeracz** (zamach łapami zamiast tasaka, tron, kokony z zarażonymi); czeka na test właściciela.

**Boss Cmentarzyska — pomysł właściciela (po kroku 32a):** `#decyzja` `#cmentarzysko` `#wampirzy-lord`
- „wampirzy lord”, ale nie typowy wampir: zainfekowany człowiek, który **zjada mniejsze zombiaki**;
- zombiaki trzyma w **kokonach w swojej sali**; gdy przechodzi obok, kokony go **wzmacniają**;
- w ręce tasak albo nóż i widelec (do wyboru);
- zamiast głowy **wielka szczęka**, którą próbuje kąsać gracza;
- **decyzja właściciela:** broń to **tasak**; moja propozycja mechaniki przyjęta („działać według twojego planu”):
  - **Uczta:** 4–6 kokonów z zombiakami w sali; Lord co jakiś czas pożera kokon (ok. 1 s, zapowiedziane — okno na kontrę), leczy się i dostaje kumulujące się wzmocnienie (ciosy, chód); gracz może zniszczyć kokon wcześniej, ale wypuszcza wtedy małego zombiaka; po wściekłości („Głód!”) ucztuje częściej;
  - **kąsanie szczęką** z bliska (poza wzorem, jak smagnięcie Królowej) — trafienie leczy Lorda;
  - **szarża z kłapnięciem** — doskok do miejsca gracza z czerwoną strefą lądowania;
  - **cios tasakiem** — szeroki, ciężki zamach łukiem, wolny i bolesny;
  - **zew spiżarni** — jeden zombiak wychodzi z kokonu i zagania gracza;
- kolejność: najpierw zwykłe zombie (32b), potem Lord;
- właściciel: commit i push po każdym kroku („wrzucaj wszystko na GitHuba i lecimy dalej”).

**Nowy kierunek po kroku 143 — natłok mobów i zero błąkania** `#decyzja` `#feel` (etapy 1–3 zrobione w kroku 175): wizja i plan w dokumencie „TOP DOWN — czym ma być gra” (Claude Docs, 30.10.2026). Etap 0 (złoto samo leci, słabsze chmury) zrobiony w kroku 143. Czekają na decyzje właściciela: etap 1 — fale słabszych mobów zamiast „1–2 wrogów na pokój” (limit ok. 25 żywych, pomiar na telefonie), etap 2 — piętra maks. 8–9 pokojów i strzałka do najbliższej walki/areny, etap 3 — krótsze trwałe plamy bossów i mniej obrażeń w zamian za świtę w falach.

**Kandydatury na kolejne kroki** (wybiera właściciel):
- **Stan po kroku 25:** piętro 2 to Pajęcze leże, gotowe są:
  - arkusz kafli (fiolet, zieleń, biel);
  - Matka Pająków z pajączkami;
  - pająk jaskiniowy (Rusher) i nietoperz z falą (Kiter);
  - pająki spadające z sufitu;
  - kokony;
  - lepkie pajęczyny.
- **Kandydaci na kolejny krok** (wybiera właściciel): powrót do „Mroku” (p. 2), kolejny biom, ewentualne strojenie liczb leża.
- **Schody:** od kroku 47 wejście wyżej klawiszem E na schodach.
- **Szybki start:** `npm run dev`, potem `http://localhost:5173/?seed=7&floor=2`. Parametry `?seed=N&floor=M` działają też na Pages jako run testowy (bez zapisu wyniku, krok 41g).
- **Do oceny w testach właściciela:** trudność walki z Matką Pająków po kroku 27 (pościg, smagnięcie, trucizna). Śmierć Matki Pająków zaakceptowana (krok 24). Liczby leża (kroki 22–23e) zaakceptowane ogólnie; stroimy tylko na sygnał właściciela.
- **Exploit z ostrzałem bossa z korytarza naprawiony w kroku 86** (boss nietykalny z zewnątrz areny) — poniższy opis tylko historyczny.
- **Ewentualne uszczelnienie areny przed ostrzałem bossa z korytarza** (otwarte od kroku 9):
  - **Problem:** strzał budzi i rani bossa, zanim gracz wejdzie na arenę, a kraty opadają dopiero wtedy, gdy gracz jest w środku.
  - **Najpierw** sprawdzić w grze, czy da się na tym realnie zyskać (boss podchodzi do gracza).
  - **Jeśli tak, opcje do wyboru przez właściciela:**
    - boss uśpiony jest odporny na obrażenia spoza areny;
    - kraty opadają już przy pierwszym trafieniu bossa;
    - boss przebudzony strzałem od razu idzie do wejścia, z którego padł strzał.
  - Zgodnie z zasadą „nie łagodzimy trudności” — zmiana tylko uszczelnia exploit, nie osłabia bossa.

**2. Do oceny przy okazji**
- **Bańki żelu i rogi (krok 152):** `#coop` `#ocena` siła i opór przy przeciskaniu się obok partnera (90 px/s), kółko na wodzie i „plup”; czy wrogowie dalej gdzieś utykają (zgłoszenia z F9: `enemy`/pozycja).
- **Naprowadzany strzał barbarzyńcy (krok 146):** `#balans` skręt 480°/s, stożek ±70°, zasięg 200 px — czeka na test właściciela; otwarte: czy osłabić łucznika i Czarodziejkę.
- **Ekran blokady Safari (krok 142):** `#przegladarki` treść i wygląd; czy jakaś przeglądarka na iPhonie nie trafia przez pomyłkę na ekran (furtka `?safari=0`).
- **Mieszkanie gracza (krok 138):** `#mieszkanie-gracza` `#ocena` piętro 5 jako zagracone mieszkanie — gęstość śmieci, wygląd, nazwa biomu, ewentualni nowi wrogowie biomu.
- **Ogień walki (krok 144):** `#ogien` `#ocena` bociany zrzucające żar, kule ognia, płomienie na podłodze, światło ognia w mroku, zaciskający się pierścień telegrafu — siła poświaty i wstrząsu (płomienie nie parzą — decyzja 31.10), wydajność na telefonie. Następnie: postFX z przełącznikiem jakości.
- **Minimapa (krok 147):** `#minimapa` `#ocena` półprzezroczysta, smużka do areny/schodów, 5 kafli we mgle — czeka na test właściciela.
- **Bot-partner (krok 149):** `#bot-partner` `#ocena` ukryty tryb `?bot=1` — czy bot pomaga, a nie przeszkadza (odstępy, teleport, kiedy bije); później: unikanie telegrafów, czy wejdzie do menu (np. „Graj z botem”).
- **Paski duetu i strzałka do bossa (krok 136):** `#boss` `#ocena` dwa paski HP w duecie, strzałka do bossa poza kadrem — czeka na test właściciela.
- **Odliczanie po pauzie (krok 130):** `#ocena` 3-2-1 nad widoczną planszą po „Wznów” — długość, jasność nakładki, podpis.
- **Bezpieczny start bossów (krok 131):** `#boss` `#ocena` boss i świta z dala od bohaterów (5 kafli od bohatera i wejścia, świta 4 kafle od każdego bohatera), odsunięcie przed windą sprzątaczki — czeka na test właściciela i testera.
- **Wrogowie za kratami (krok 132):** `#zasadzka` wróg spoza zamkniętego pokoju czeka pod kratą, po jej podniesieniu zryw (450 ms, ×1,8) — długość i siła zrywu czekają na test właściciela.
- **Lustrzana komnata (kroki 124–127, od kroku 154 jedno piętro 6):** `#lustrzana-komnata`; odbicia postaci, błyski polerowania, mury, blondynka z ucieczką windą, brunetka z plątaniem i powrót blondynki — czekają na test właściciela. Pajęczy duet na piętrze 2 we wspinaczce; Pajęcze leże poza wspinaczką (do decyzji, gdzie wraca). Własni wrogowie biomu — krok U8g na `upgrade-fable`.
- **Czyhacz (krok 123):** `#czyhacz` czwarty archetyp — kryjówki biomów pod murem, subtelny znak, doskok z 0,6 s ostrzeżeniem, serie po 2 ciosy z zadyszką; częstość, czasy i wygląd czekają na test właściciela.
- **Gniazdownik (kroki 122–122a):** `#gniazdownik` trzeci archetyp; wersja ruin zaakceptowana, wersje biomów (122a) — wygląd i statusy stworków, częstość i rytm wylęgu — czekają na test właściciela.
- **Większy obraz (krok 118):** `#obraz` pełny ekran (F) i „Wypełnij okno” w pauzie — czeka na test właściciela (czy nierówne piksele przy „Wypełnij okno” przeszkadzają).
- **Dźwięk (krok 116):** `#dzwiek` brzmienie efektów, muzyka wieży i zaświatów, proporcje głośności (60% / 70%), czy coś przeszkadza w co-opie — czeka na test właściciela; lista i licencje w `docs/AUDIO.md`.
- **Tarczownik (kroki 99, 113):** `#elity` `#balans` szarża z telegrafem zamiast skoku, ogłuszenie po wbiciu w ścianę (bez tarczy), bomby go ranią; od kroku 113 obrót 35°/s, 1,6 s bez tarczy po każdym ciosie, HP ×1,8 — czeka na test właściciela.
- **Jeden tarczownik (krok 134):** `#boss` `#decyzja` Kat Otchłani (bez galerii — wybór właściciela) jedynym bossem Piekła (piętro 4), krąg 7 pięter. **Krok 182:** Kata zastąpił Palacz (kotłownia, drzwiczki pieca, ruszty) — czeka na test.
- **Bossowie z tarczą (krok 113):** `#boss` `#balans` odbicia w losową stronę (30–80°), wolniejszy obrót, okno bez tarczy po ataku, mniej HP — czeka na test właściciela.
- **Pajęczy duet (krok 112):** `#areny-bossow` Król i Matka Pająków naraz na arenie 3 — trudność, świta tylko Króla; potem decyzja o wspinaczce — czeka na test właściciela.
- **Hitboxy i wybuchy (krok 110):** `#ocena` `#balans` strefy łapią ślad stóp (5 px), pociski tułów (8 px); nowy telegraf i wybuch w promieniu strefy (bomby kultystów, wybuch elity, ataki bossów) — czeka na test właściciela.
- **Wypadanie za kratę areny (krok 98a):** `#ocena` bezpiecznik cofa gracza przepchniętego przez mur lub kratę; czy w teście właściciela sytuacja z Areny 5 się nie powtarza (F9: `player-unstuck`).
- **Ultimate (krok 98):** `#balans` czas ładowania paska mocy, siła szału (osłabiony w kroku 117: 4 s, ×0,8 czasu, ×1,2 obrażeń, 3% za zabicie), Supernowej i totemu, wygląd totemu (placeholder).
- **Balans przedmiotów (krok 117):** `#balans` `#ocena` tempo ataku (limit +60%), kieł (2/3/4 HP, sufit z bazowego HP), dash 70 px, przedmioty na limicie poza kartami i kapliczką — czeka na test właściciela.
- **Bohaterowie po kroku 97:** `#balans` `#czarodziejka` `#lucznik` ciągły ostrzał łucznika (co 0,34 s, co 3. mocna), fala uderzeniowa i powrót kul Czarodziejki (0,6 s), mocniejszy promień; czy barbarzyńca dalej jest OP.
- **Raport testera (24.10.2026): gra powtarzalna** `#ocena` — do osobnego kroku; właściciel przekaże więcej uwag.
- **HUD z ikonami (krok 67):** `#hud` rozmiar ikon (16 px 1:1 w slocie 28 px), czytelność liczników, czas podpisu (3 s).
- **Ekran śmierci (kroki 63–65):** `#ekran-smierci` styl Dark Souls / Castlevanii, czerwień spływająca przez litery (prędkość 18 px/s); tempo (napis po 0,6–2,2 s, tablica po 2,6 s), siła przyciemnienia (85%), wielkość napisu.
- **Ekran startowy (krok 60):** `#ekran-startowy` motyw TOP / DOWN z samotną wieżą **zaakceptowany**; do dostrojenia ewentualnie długość (ok. 4,3 s), siła wstrząsu, czytelność wieży w mroku — do oceny w teście właściciela.
- **Mrok:** krok 30 — wrogowie widoczni dopiero w świetle („Mrok” i mgła Grzybni). Zaakceptowane po teście właściciela.
- **Narzędzie dev:** `?seed=N&floor=M` w adresie startuje run od danego seeda i piętra (także na Pages jako run testowy bez zapisu wyniku, `systems/startOverrides.ts`, krok 41g). Np. `?seed=3&floor=2` = piętro z „Mrokiem”. Od kroku 148 taki run dostaje typowy zestaw przedmiotów (`&items=0` — bez), R po śmierci wraca na to samo piętro, a `testy.html` zbiera linki do aren bossów. `#ocena` czy liczba przedmiotów (ok. 19 na Wiedźmie) odpowiada normalnej grze.
- **Gęstość dekoracji:** detale lica (10%) i pajęczyny (35%).
- **Jaskrawsza krew** (feedback właściciela po kroku 24): posoka Matki Pająków i plamy mogłyby być bardziej jaskrawe — detal na później.

**3. Brakująca grafika**
- **Czarodziejka (kroki 36–38):** sprite'y, mechanika i ekran wyboru gotowe. Bohater przy wpisie na liście wyników: krok 89. Do rozważenia: strojenie liczb po testach.
- **Łucznik (krok 82):** sprite'y z generatora, mechanika i trzecia karta wyboru gotowe; czekają na ocenę właściciela (wygląd, liczby, upiory).
- Animacja ciosu barbarzyńcy: zrobiona w kroku 21.
- **Domyślny pocisk wroga** (pomarańczowe kółko z `BootScene`): obecnie nieużywany — mag i boss mają własne sprite'y. Zostaje jako zabezpieczenie.
- Łupy, kapliczka, pocisk gracza i znacznik celowania: zrobione w kroku 20.
- **Boss „Matka Pająków”:** wdrożony w kroku 22, klatki śmierci w kroku 24.
- **Strażnik (Sludge King) i Król Pająków:** animacje śmierci zrobione w kroku 40. Grzybowy Pożeracz nadal ginie bez animacji (krok 111 dodał mu animacje skoku i wyrzutu zarodników).

**4. Odłożone — tylko za zgodą właściciela**
- **Kolidujące rekwizyty** (kolumny, przewrócona kolumna): zmieniają linię wzroku Kiterów, czyli rozgrywkę.
- **Ozdobna obwódka areny bossa** i **przejścia materiałów** (dual-grid).
- **Wyszukiwanie drogi wrogów:** od kroku 152 wrogowie omijają rogi drogą po kaflach (tylko do ostatniego miejsca, gdzie widzieli bohatera); szukanie bohatera po całym piętrze — dalej tylko za zgodą właściciela.
- **Imię gracza na tablicy rekordów:** zrobione (wspólna lista wyników). Do rozważenia: zmiana zapamiętanego imienia z poziomu gry i filtr wulgaryzmów.
- **Co-op (od kroku 101, osobna gałąź):** `#coop` lokalny, wspólny ekran ze smyczą; decyzje właściciela w kroku 101. Zrobione: C0 (drużyna zamiast gracza, krok 101), C1 (urządzenia graczy i dołączanie, krok 102), C2 (drugi bohater, kamera ze smyczą, światło dla obu, krok 103; test: `?hero=barbarian&coop=archer`), C3 (kraty, zasadzki, pająki z sufitu dla dwóch, krok 104), C4 (powalenie i wskrzeszanie, łupy, kapliczka, karty i schody dla każdego, krok 105), C5 (menu co-op, ekran dołączania z różnymi bohaterami, HUD dla dwóch, krok 106), C6 (HP ×1,4 wrogów, ×1,7 bossów, +1 wróg na pokój, krok 107), C7 (tablica co-op, worker `/coop-scores` do wdrożenia, zapis z partnerem, krok 108), C8 (smoke z dwoma botami, wersja testowa `/coop/`, krok 109). Krok 119: powalone ciało bez kolizji i smyczy (wskrzeszanie działa za każdym razem, ciała nie da się przepchnąć). Co-op czeka na test właściciela; do strojenia: mnożniki HP, 40% HP po wskrzeszeniu, mikstura dla podnoszącego, karty bossa po kolei.
- **Pad (krok 114):** `#sterowanie` nowy układ (X/B ataki, A dash, Y — E, RB ultimate) i samo celowanie przy ataku bez prawej gałki — czeka na test właściciela; otwarte: czy pad z samym celowaniem zostaje na wspólnej tablicy.
- **Wersja mobilna (krok 96):** gotowa w `mobile.html`, czeka na test na telefonie i decyzję o wdrożeniu na Pages. Do rozważenia: wspólna tablica wyników telefonów (worker), usuwanie slotów i wybór piętra dotykiem (wiersze menu działają, X — tylko klawiatura), podpowiedzi zależne od urządzenia także na PC (pad). `#sterowanie`

**Menu, zapis i wybór piętra (krok 91)** `#ekran-startowy` `#zapis-gry` `#wybor-pietra`: czeka na ocenę właściciela. Rozstrzygnięte (91a): wybór piętra bez tablicy i bez bonusu na start. Otwarte: większe nagrody i trudność w kolejnych kręgach (endless loop, pomysł właściciela).

**Najlepsze wyniki na ekranie startowym (krok 94, propozycja właściciela)** `#ekran-startowy`: zrobione — top 3 wspinaczki i aren na środku menu, własny rekord i ostrzeżenie „ktoś cię wyprzedził”. Bez panelu, z miniaturkami (94a–94b). Czeka na ocenę: liczba wpisów.

**Areny bossów (krok 90, tryb testowy)** `#areny-bossow`: osobna tablica wyników zrobiona w kroku 91a (worker czeka na wdrożenie). Czeka na ocenę: leczenie między arenami, losowa kolejność aren.

**Wzbogacenie rozgrywki (propozycje po kroku 41g)** `#decyzja`: elity (krok 42) i pętla wieży (krok 43) zrobione. Czekają: **pokoje ryzyka** (zasadzka zrobiona w kroku 49; wydarzenia w pokojach — krok U8a; przeklęta skrzynia — krok U8b), **kupiec** między piętrami (zakup za złoto obniża wynik), **synergie przedmiotów** (tylko za zgodą właściciela), **finałowy boss**. Po kroku 93: nowe przedmioty z ceną/warunkiem i kupiec — następny krok po ocenie balansu (lista do akceptacji właściciela).

**Ruiny po apokalipsie (krok 155)** `#ruiny` `#lore`: śmieci i zniszczenie na piętrze 1 — czeka na ocenę (gęstość, kości vs łupy). Lore: im wyżej, tym mniej ruiny i więcej resztek cywilizacji.

**Żywe otoczenie (krok 156)** `#zywe-otoczenie`: Grzybnia (kępy grzybów, lampy, ćmy) i Cmentarzysko (znicze, kruki, ogniki) — czeka na ocenę: gęstość, odsłanianie wrogów przez światła, gaszenie zniczy dashem. Krok 157: Piekło (szczeliny, chrząszcze) i mieszkanie gracza (ekrany z komunikatem „do wieży”, karaluchy, puszki) — czeka na ocenę: gęstość, czytelność komunikatu, czy puszki i karaluchy nie rozpraszają. Dalej: interaktywne warunki dla Lustrzanej komnaty i Bocianiego Ogrodu (osobny wątek).

**Zmienne warunki aren (krok 160)** `#areny-zmienne` `#sprzataczki` `#brudna-wiedzma`: mokra posadzka i wiadra, walące się mury z butlami chloru, lustra (piętro 6); taras nad przepaścią z wiatrem, żywopłoty, słupy z gniazdami (piętro 7) — czeka na ocenę: tempo, siła upadku i wiatru, wygląd rekwizytów (do przeniesienia do generatora w `tools/`).

**Król Szlamu (krok 153)** `#krol-szlamu`: szlam zamiast ognia, kałuże i szlam od ścian — czeka na ocenę (siła spowolnień, tempo zwężania, fiolet). Kolejne kroki: ten sam poziom detalu dla ataków innych bossów; zwężanie areny u Kata Otchłani jako rozwinięcie.

**Przemiany przedmiotów (krok 150)** `#przemiany`: zrobione — 3. kopia przemienia każdy przedmiot, karta rozwoju, limity 3 kopii. Czeka na ocenę: liczby, wygląd (figury geometryczne → arkusze z generatora), limity, czytelność karty.

**Po przeglądzie buildu (krok 151)** `#przemiany` `#decyzja` — do omówienia z właścicielem („pamiętaj o kolejnych punktach”):
- **Nowa przemiana Butów** — lewitacja odrzucona (krok 151); na `upgrade-fable` krok U8c: Rozdeptanie, czeka na ocenę.
- [x] **Fala ostrza i Rozpęd u Czarodziejki:** od kroku 180 impuls promienia (co 0,6 s) liczy się jako atak główny.
- **Bot-partner:** goni bossa poza 220 px od gracza (łucznik i Czarodziejka prawie nie biją latającej Wiedźmy), wybiera kartę przemiany/rozwoju zamiast pierwszej; potem rzetelny pomiar siły 3 bohaterów botem.

**5. Odrzucone:** ewolucje przedmiotów **zmieniające sterowanie** (decyzja właściciela). Od kroku 150 przemiany przy 3. kopii — bez nowych przycisków.

**6. Drobne uwagi techniczne**
- **Boss bez reguły widoku:** arena (11–13 kafli) jest wyższa niż widok w pionie (ok. 8,4 kafla), więc uderzenie może spaść poza kadrem. Ataki są obszarowe i z telegrafem. Od kroku 136 strzałka przy krawędzi ekranu pokazuje bossa poza kadrem; oddalenie kamery na arenie — tylko jeśli to nie wystarczy.
- **Pozostałości testów w panelu przeglądarki:** wpisy „0 złota” na tablicy rekordów i dwa stare wpisy w konsoli z przeładowań HMR w kroku 18. Gra działa poprawnie.

**Uwagi testera z 6.11 — plan (decyzje właściciela 7.11)** `#uwagi-testera`:
- [x] Etap A (krok 161): skip odliczania, mniejszy odrzut, więcej elit, spacja w bezpiecznych menu.
- [x] Etap B, krok 162: „Moje przedmioty” w pauzie (ekran śmierci — jeszcze nie).
- [x] Etap B, krok 163: ikonki pokojów na minimapie (kapliczka, zasadzka, elita).
- [x] Etap B, krok 164: ustalone fale w zasadzce (6 scenariuszy po 3 fale).
- [x] Etap B, krok 165: groźniejsze pułapki ruin (kolce 2× na wrogach, wróg naciska płytę strzałek).
- [x] Etap B, krok 166: żywe otoczenie w ruinach, Lustrzanej komnacie i Bocianim Ogrodzie.
- [x] Etap C, krok 167: Czarodziejka ukryta z wyboru (cofnięte w kroku 180), `?zoom=1.6` (czeka na ocenę), `?heavy=1` — od kroku 171 domyślnie.
- [x] Etap C, krok 168: stała liczba pokojów na piętro, ścieżka główna + 1–2 odnogi (kapliczka w odnodze).
- [x] Etap C, krok 169: run kończy się zwycięstwem po piętrze 7 (ekran „ZWYCIĘSTWO”); finałowy boss wieży i Akt II — później.
- [x] Etap C, krok 170: 7 relikwii bossów (jedna z 3 kart po bossie to zawsze jego relikwia) — czekają na ocenę.

**Trzy wersje zasadzki (krok 183)** `#zasadzka` `#zaduch`: czekają na ocenę — tempo kaskady (1,4 s), siła wzmocnień bossa i nagroda za Uciekiniera, czy splątanie (−40%) i strzały w mroku są czytelne, wygląd Zaducha. Pomysł na później: dać szansę złapania uciekiniera (trafienie w locie) — na `upgrade-fable` krok U8f (dotyk w locie).

**Pożeracz jako kula z ciał (krok 184)** `#grzybowy-pozeracz`: czeka na ocenę — wygląd kuli, tempo szarpanego chodu, częstotliwość chwytu i leczenie z ugryzienia.

## Krok 202 — Reset tablic wyników (laboratorium; po przejściu gry Czarodziejką `#ocena`) `#decyzja` `#tablica-wynikow`

Powód (Wicio, 20.12.2026): stare wyniki pochodzą sprzed zmian balansu i testów, więc tablice zerujemy. Balans Czarodziejki to osobny wątek.

- **Wspólne tablice (D1 `tower-crawler-scores`):** skasowane `scores` (56 → 0), `arena_scores` (17 → 0), `coop_scores` (1 → 0); `reports` (6) i `contributors` nietknięte. Kopia przed skasowaniem: JSON z każdej tablicy i `przywroc-2026-12-20.sql` w `/mnt/project-files/backup-wynikow/` (przywrócenie: `npx wrangler d1 execute tower-crawler-scores --remote --file=przywroc-2026-12-20.sql`).
- **Powtarzalny sposób:** `worker/scripts/reset-scores.sh` — bez `--apply` tylko zlicza; z `--apply` robi kopię, sprawdza zgodność liczby wierszy kopii z bazą, kasuje trzy tablice i wypisuje liczby przed/po.
- **Przeglądarki graczy:** klucze magazynu tablic v1 → v2 (`HIGHSCORE_BOARDS`: rekordy lokalne, kolejka niewysłanych wyników, zapamiętane miejsce w menu). Bez tego lokalne rekordy wróciłyby na ekran startowy i stara kolejka wysłałaby stare wyniki na czystą tablicę (na PC i w telefonie, `.mobile`). Gra kasuje klucze v1 przy tworzeniu tablic (`purgeLegacyHighscores`, `HIGHSCORE_LEGACY_KEYS`). Kolejny reset: podbić `v2` → `v3`, dopisać v2 do kluczy zastarzałych.
- **Uwaga do wdrożenia:** dopóki gracze mają starą wersję gry, ich kolejka (v1) może wysłać stare wyniki po resecie; po wdrożeniu tej zmiany warto jeszcze raz uruchomić skrypt (kopia + skasowanie są idempotentne).
- **Testy:** `tests/persistence/highscoreBoards.test.ts` (klucze v2 różne od v1, kasowanie starych razem z `.mobile`, bez rzucania); istniejące testy biorą klucze z konfiguracji. Pełny `vitest` 3397 zielonych, `tsc` czysty.

## Krok 203 — Archiwum starych prób w laboratorium (laboratorium) `#decyzja` `#laboratorium`

**Skąd:** zgoda właściciela 20.12.2026 na zasadę „stare próby idą do archiwum”, żeby lista w `/topdown/lab/` nie rosła w nieskończoność. Tylko strona `public/lab.html`, bez zmian w grze.

- **Zasada:** wpis `EXPERIMENTS` ma 4. element — datę dodania lub ostatniej zmiany (`RRRR-MM-DD`; przy zmianie próby podbijamy datę). Wpis starszy niż `ARCHIVE_AFTER_DAYS` (30, jedna stała w kodzie strony) trafia sam do zwiniętej sekcji „Archiwum (N)” pod listą. Linki w archiwum działają jak dotąd, kod prób w grze nie jest ruszany. Wpis bez daty nigdy nie jest archiwizowany. Sekcja jest ukryta, gdy archiwum jest puste. Na stronie jedno zdanie opisuje zasadę.
- **Daty początkowe** (z historii gita): Czarodziejka (krok 201) 2026-12-20, wszystkie próby i zgniatacze 2026-12-16 (krok 196–199 zmieniały je ostatnio). Pierwsze wpisy trafią więc do archiwum po 15.01.2027.
- **Podgląd bez czekania:** `?dzis=RRRR-MM-DD` podstawia „dzisiaj” (np. `lab/?dzis=2027-01-17` — Czarodziejka na liście, 7 prób w archiwum).
- **Weryfikacja:** strona w Playwrightcie z trzema datami (dziś: 8 na liście; 17.01.2027: 1 + 7; 1.03.2027: 0 + 8), bez błędów w konsoli, zrzut sekcji rozwiniętej.

## Krok 204 — Zalewana komnata po ocenie: płyty toną po kolei, bez wajchy; aura ołtarza prób (laboratorium) `#ocena` `#smiertelne-proby` `#zalewana-komnata` `#aura-oltarza`

**Skąd:** ocena właściciela (20.12.2026) po obejrzeniu próby wody: (1) widok kapliczki/ołtarza jest mało atrakcyjny i szczegółowy — ma dostać mroczną obwódkę z emanującą energią, która eksploduje nieszkodliwą „mityczną” energią; (2) mechanika wody jest niedopracowana — potrzebny schemat odległości, żeby łatwo było przeskoczyć na kolejną płytkę, ale nie dało się przypadkiem wpaść do wody; (3) wajcha zdradza, która płytka ratuje — płytki mają być lekko wypiętrzone i zalewane jedna po drugiej, a gracz ratuje się skacząc z jednej na drugą. Zachowane: kara zabójczych prób (zostaje 25 HP), wspólna nagroda, bot-partner, co-op; arcade, bez krwi.

**Nowa zasada próby (zamiast przełącznika):**
- Po [E] kraty opadają, woda zalewa podłogę od muru do środka (jak dotąd), zostają same płyty, **wypiętrzone** nad posadzką (ściana boczna, cień).
- Potem płyty **toną po jednej** w losowej kolejności. Każda zapowiada się `warnMs` = 1,5 s wcześniej: przybywa pęknięć, drży, zalewa ją zielony nacieg od brzegów, bąble. Pierwsze zatonięcie po 2,6 s od końca zalewania, kolejne co 2,4 → 2,2 → … → 1,8 s (zapowiedź zawsze krótsza niż odstęp, więc naraz zapowiada się jedna płyta).
- Zostaje **jedna płyta** (nie wiadomo z góry która); po ostatnim zatonięciu jeszcze 2,2 s na suchym i wygrana. Nie ma wajchy ani innej wskazówki — liczy się czytanie zapowiedzi.
- Kolejność jest dobrana tak (`planFloodLayout`), że **stojące płyty zawsze tworzą spójny zbiór**, a pierwsza nie jest płytą startową: z płyty, która ma utonąć, zawsze jest skok na inną stojącą. Płyta po zatonięciu opada i zostaje jej ciemny obrys pod wodą.

**Schemat odległości (`config/floodConfig.ts`):** płyta 64 px, przerwa 24 px (siatka od 3×2 do 3×3, pokój ≥ 8×5 albo 5×8). Dash ma ok. 70 px (barbarzyńca), a Czarodziejki 77 px, ale rzeczywista długość waha się o kroki fizyki (77–95 px, przy niskim FPS więcej). **Dash z środka płyty ląduje w głębi sąsiedniej przy każdej długości 68–95 px** (test); startujesz z wewnętrznych ok. 45% płyty, nie z piksela. Z samej krawędzi długi dash może przelecieć dalej — to celowa granica „skok świadomy, nie przypadkiem”. Przekątna jest krótsza (34 px między rogami).
- **Brnięcie zamiast piechoty:** kto stoi w wodzie poza dashem, idzie ×0,4 (`wade`, `applyTerrainSlow`) i po `waterGraceMs` = 140 ms tonie (zapas 5 px przy krawędzi na przypadkowe stąpnięcie). Przerwy 24 px nie da się przejść pieszo, a stąpnięcie na brzeg i cofnięcie się nic nie kosztuje.

**Bot:** `planFloodHop` zna kolejność zatonięć; stoi na płycie do `hopLeadMs` = 2 s przed jej zatonięciem (czekając w punkcie, z którego dash `dashPx` = 76 ląduje w środku celu), po czym skacze na sąsiednią płytę, która utonie najpóźniej (ocalała — nigdy). Poprawka po teście w przeglądarce: wcześniej bot startował z samej krawędzi i dash dłuższy od nominalnego wyrzucał go za płytę.

**Aura ołtarza (`effects/AltarAura.ts`, `systems/AltarAura.ts`, `config/altarAuraConfig.ts`):** ciemna obwódka (elipsa z ząbkami i fioletową krawędzią) wokół ołtarza, z której unoszą się smugi energii (fiolet, błękit, złote iskry); co 5,2 s energia się zbiera (1,5 s: obwódka się zwęża i jaśnieje, drobiny lecą do środka), po czym **wybucha** (1,1 s): błysk, pierścień, promienie i iskry — nic nie rani (czysta ozdoba, barwa celowo inna niż czerwień kary). Po uruchomieniu ołtarza ostatni, większy wybuch i obwódka gaśnie. Cykl to czysta funkcja czasu. Aura jest przy ołtarzu **Zalewanej komnaty, zgniatacza, Memory i Pochodni** (wspólny wygląd kategorii); **Wahadła** (dwa ołtarze) bez zmian — do decyzji, czy dać aurę też start/meta.

**Pliki:** `systems/Flood.ts` (przepisany: płyty, kolejność, fazy `Sinking`, zapowiedź, `wading`), `config/floodConfig.ts`, `effects/FloodView.ts`, `world/FloodSite.ts`, `dungeon/DeadlyTrialPlanner.ts` (`fitsFlood` dostaje rozmiar kafla), `public/lab.html` (opis i data próby oraz ołtarzy z aurą).

**Testy:** `tests/systems/flood.test.ts` (40: dopasowanie pokoju, siatka i przerwy, schemat dasha 68–95 px, kolejność zatonięć spójna i bez płyty startowej na początku, czasy i zapowiedź, woda i zwłoka, wygrana dopiero po czasie na suchym, **symulacja bota 7 rozmiarów × 80 seedów**, także z dashem 77 px i losową rozbieżnością ±12 px), `tests/systems/altarAura.test.ts` (cykl: spokój → ładowanie → wybuch, bez nakładania). `npm run build` zielony.

**Weryfikacja w grze:** `?floor=2&seed=7&flood=1` — aura w czterech fazach cyklu, zalewanie, płyty z zapowiedzią i zatonięciem, porażka stojącego bohatera (25 HP); `?bot=barbarian` z P1 na ocalałej płycie — bot przeskoczył na ocalałą płytę i próba skończyła się wygraną, bez błędów w konsoli. Uwaga środowiska: Chromium bez GPU daje ok. 23 FPS i wtedy dash Czarodziejki leci ponad 100 px, więc bot-Czarodziejka bywa tam za daleko; przy 60 FPS rozrzut to 77–95 px.

**Czeka na ocenę** `#ocena`: tempo zatonięć (2,6 → 1,8 s) i długość zapowiedzi (1,5 s), czy płyty 64 px / przerwa 24 px są „łatwe, ale nie przypadkowe”, wygląd aury i rytm wybuchu (co 5,2 s), czy aura ma trafić też do Wahadeł.

## Krok 205 — Zalewana komnata: tury zatonięć, dwie płyty naraz i szybsze tempo (laboratorium) `#ocena` `#smiertelne-proby` `#zalewana-komnata`

**Skąd:** ocena właściciela po obejrzeniu kroku 204 (20.12.2026): ołtarz wygląda dobrze („detale później”), a tempo płyt: „np. dwie płyty odpadają w drugiej turze, a w reszcie skracamy czas o połowę”.

**Jak rozumiem „tury”** (wybrana wersja; do poprawienia, jeśli chodziło o co innego): tura = jedno zatonięcie (albo jedna para), po którym następuje przerwa.
- **Tura 1:** jedna płyta (jak dotąd, nie startowa), odstęp 2,6 s od końca zalewania, zapowiedź 1,5 s.
- **Tura 2:** **dwie płyty naraz** (losowa para), odstęp 2,4 s, zapowiedź 1,5 s.
- **Od tury 3:** po jednej płycie, ale **czas o połowę krótszy** — i odstęp, i zapowiedź (`rounds.fastFactor` 0,5): odstępy ok. 1,1 → 1,0 → 0,9 s (minimum 1,8 s × 0,5), zapowiedź 0,75 s zamiast 1,5 s. Liczby w `config/floodConfig.ts` (`rounds`, `timing`).
- Cała próba w pokoju 3×3 trwa po zalaniu ok. 7 tur zamiast 8 pojedynczych zatonięć, a w 3×2 cztery tury (1 + 2 + 1 + 1).

**Gwarancja skoku (`planFloodLayout`):** po każdej turze stojące płyty są spójne, a **każda tonąca płyta ma sąsiada, który zostaje po całej turze** — przy parze to sprawdzane osobno (płyta nie może mieć jedynego wyjścia na drugą tonącą). Para jest losowana spośród pasujących par; gdy żadna nie pasuje (nie zdarza się w rozmiarach pokoi próby), tura zostaje pojedyncza. Pierwsza tura nadal nie obejmuje płyty startowej.

**Bot** bez zmian w logice (zna kolejność, skacze `hopLeadMs` = 2 s przed zatonięciem na sąsiada, który utonie najpóźniej); wygrywa na wszystkich rozmiarach × 80 seedów, także z dashem 77 px i rozrzutem ±12 px.

**Testy:** `tests/systems/flood.test.ts` (44): tury (każda płyta raz, ocalała zostaje, spójność, **skok z każdej tonącej płyty na stojącą**, druga tura = dwie płyty, reszta po jednej), czasy tur i zapowiedzi (zapowiedź krótsza niż odstęp, ≥ 700 ms także w szybkich turach), zapowiedź per płyta, plus nowa **symulacja ludzkiego gracza** (czeka na zapowiedź, reaguje po 250/350/450 ms, dash z odnowieniem 700 ms, skok na płytę tonącą najpóźniej) — przechodzi próbę we wszystkich pokojach i seedach, więc najkrótsza zapowiedź (0,75 s) nie jest nie do przejścia. `npm run build` zielony (3429 testów).

**Weryfikacja w grze:** `?floor=2&seed=7&flood=1&bot=barbarian` z P1 przypiętym na ocalałej płycie — bot przeszedł obie fazy tempa, próba skończyła się wygraną, bez błędów w konsoli.

**Czeka na ocenę** `#ocena`: czy 0,75 s zapowiedzi i ok. 1 s między turami to dobry „arcade” czy za ciasno (pokrętła: `rounds.fastFactor`, `timing.warnMs`), czy dwie płyty naraz wystarczy w turze 2, czy dać dwie płyty także w dalszych turach przy pokoju 3×3.

## Krok 206 — Zalewana komnata: mostki, więcej głębi płyt i losowa trasa przy każdym podejściu (laboratorium) `#ocena` `#smiertelne-proby` `#zalewana-komnata`

**Skąd:** ocena właściciela po kroku 205 (20.12.2026): jest trudniej; (1) dodać wąskie połączenia między płytami, po których w ostateczności „na farcie” da się przebiec na sąsiednią; (2) więcej głębi i kontrastu między płytami a wodą, żeby czuć podniesienie; (3) do testów losowo znikające płyty — po pierwszym razie wiadomo już, gdzie iść.

- **Mostki** (`FloodLayout.bridges`, `config/floodConfig.ts` → `bridge`): wąski pas (6 px) na środku przerwy między płytami sąsiadującymi w osi (nie po przekątnej). Bezpieczny pas to szerokość mostka plus zapas 3 px na bok, czyli ok. 12 px — trzeba trafić środkiem ciała w wąski pas, więc to ostateczność „na farcie”, a nie zamiennik dasha (przy przerwie 24 px samo brnięcie w wodzie nadal topi). Mostek stoi, dopóki stoją obie łączone płyty, i znika razem z tonącą; stojący na nim w tej chwili wpada. Bot mostków nie używa.
- **Głębia i kontrast** (`effects/FloodView.ts`, `FLOOD_VISUAL`): woda ciemniejsza, kamień płyt jaśniejszy; ściana boczna 14 px (górna połowa jaśniejsza, dolna przy wodzie ciemna) z zielonym odbiciem i pianką na linii wody, trójwarstwowy cień rzucony na wodę, skosy światła na wierzchu płyty, mostki na poziomie płyt z własnym cieniem.
- **Losowa trasa (test):** `rerollEachAttempt` — przy każdym [E] kolejność zatonięć losuje się od nowa (`replanFloodRounds`, ten sam układ płyt, ołtarz i mostki), a strumień RNG pochodzi z chwili uruchomienia, nie z seeda piętra. Wyjątek od zasady „losowość deterministyczna” świadomie dla laboratorium: gracz ma za każdym razem inną trasę (w testach 40 losowań dało ponad 20 różnych kolejności). Gwarancje tur zostają (spójne stojące płyty, skok z każdej tonącej na stojącą). Wyłączenie: `rerollEachAttempt: false`.

**Testy:** `tests/systems/flood.test.ts` (49): mostki (tylko osie, w przerwie, wąskie, pas bezpieczny wąski, znikają z płytą), replan (te same płyty/mostki/start, nowe tury z gwarancjami, różnorodność, deterministyczny dla strumienia). `npm run build` zielony.

**Weryfikacja w grze:** `?floor=2&seed=7&flood=1` — zrzuty zalewania i tonięcia (płyty wyraźnie podniesione nad wodą, mostki widoczne, zapowiedź nacieku); `bot=barbarian` z graczem na ocalałej płycie wygrywa po przelosowaniu trasy, bez błędów w konsoli.

**Czeka na ocenę** `#ocena`: czy pas mostka (ok. 12 px) to „na farcie”, a nie za łatwo/za trudno; czy kontrast i głębia wystarczają; czy losowanie przy każdym [E] zostaje też poza testami.

## Krok 207 (laboratorium, gałąź `lab`): lej i zjazd płyty — Zalewana komnata

**Skąd:** prośba właściciela (20.12.2026) `#decyzja` `#zalewana-komnata`: „na środku pomieszczenia jest otwór, a całe pomieszczenie to wielki lej, który po aktywacji zapełni się wodą i zostawi te 9 płyt… po skończonej próbie nasza płyta zjedzie na dół i ruszymy dalej”.

- **Lej** (`effects/FloodView.ts`, rysowany raz): posadzka ciemnieje ku środkowi tarasami (pierścienie od otworu), między tarasami ciemny uskok i jasna krawędź, w środku czarny otwór ze zielonym żarem, który pulsuje i drży mocniej w zapowiedzi. Lej zostaje w pokoju po próbie jako dekoracja.
- **Woda z otworu:** `tileRing` liczy teraz odległość (Czebyszewa) od środka pokoju, więc woda tryska z otworu (gejzer piany) i rozlewa się ku murom (`ringMs` 430).
- **Zjazd:** po wygranej (`descentMs` 2800, dawniej `winHoldMs`) ocalała płyta z bohaterami (także partnerem) jedzie w otwór: rozwiera się szyb, płyta maleje i gaśnie, kamera drży i ciemnieje (`FloodState.descent(now)` daje postęp 0..1), bohaterowie są unieruchomieni na płycie. Po zjeździe lądują przy wejściu do pokoju („piętro niżej” = dalszy ciąg piętra), kraty idą w górę, nagroda wypada obok nich.
- Zasady próby bez zmian (kara 25 HP, wspólna nagroda, tury zatonięć, mostki, losowanie przy [E], bot).

**Testy:** `tests/systems/flood.test.ts` (49): pierścienie od środka, woda od otworu, `descent()`. `npm run build` zielony.
**Weryfikacja w grze:** `?floor=2&seed=7&flood=1&bot=barbarian`: lej i woda z otworu, zjazd, fade, lądowanie przy wejściu z otwartymi kratami i nagrodą, 0 błędów konsoli. Czarodziejka i co-op z człowiekiem nie sprawdzane w przeglądarce.

**Czeka na ocenę** `#ocena`: czy lej i otwór czytelnie „tłumaczą” próbę; czy lądowanie przy wejściu to dobry sens „ruszamy dalej” (alternatywa: prawdziwe przejście do nowego pokoju).

## Krok 208 (laboratorium, gałąź `lab`): asysta dasha i ostatnia para płyt — Zalewana komnata

**Skąd:** ocena właściciela (20.12.2026) `#ocena` `#zalewana-komnata`: skok po skosie na dwie ostatnie płyty jest nieprecyzyjny, ok. 1 próba na 10 kończy się chybionym dashem; czy da się delikatna asysta bez psucia „jednakowości ruchu w każdej lokacji”.

- **Układ:** ostatnia para płyt (ostatnia tonąca i ocalała) zawsze sąsiaduje **w osi**, nigdy tylko po przekątnej (`FloodConfig.finalPairOrthogonal`, `planSinkRounds`: tury, w których zostaje 2 płyty po przekątnej, są odrzucane, do 60 prób, potem plan bez reguły). Gwarancje skoku z kroków 204–205 bez zmian. Okno trafienia w płytę po przekątnej to ok. ±15° (z kąta do jej środka), w osi znacznie szersze, a między sąsiadami w osi jest też mostek.
- **Asysta dasha** (`systems/Flood.ts` → `assistDashDirection`, `config` → `dashAssist`): tylko w fazie tonięcia i tylko dla ludzkich bohaterów próby (`Player.dashAssist` ustawiany przez `FloodSite` na czas próby i zdejmowany na końcu; bot nie dostaje, poza próbą dash jest taki sam jak wszędzie). Celem jest punkt stojącej płyty najbliższy nominalnemu lądowaniu (długość dasha × kierunek), cofnięty od brzegu o 10 px. Jeśli leży w **stożku ±16°** od kierunku gracza i nie dalej niż **120 px**, kierunek jest dociągany o **85%** odchylenia. Płyta, która utonie w ciągu 150 ms, nie jest celem; kierunek, który już ląduje na płycie, nie jest zmieniany. Działa też dla blinku Czarodziejki (długość = prędkość × czas dasha, 77 px). Efektywne okno trafienia w płytę po skosie jest ok. 1,5–2× szersze.
- **Wyłączniki:** `FLOOD_CONFIG.dashAssist.enabled` i `?floodAssist=0` w adresie (porównanie).
- Ograniczenie: asysta zmienia tylko kierunek, nie długość dasha, więc z miejsca, z którego skok po skosie fizycznie nie sięga płyty, nie pomoże.

**Testy:** `tests/systems/floodAssist.test.ts` (14): stożek, zasięg, flaga, fazy poza tonięciem, płyty tonące, szersze okno trafienia, ostatnia para w osi (7 rozmiarów × 120 seedów, także po przelosowaniu przy każdym [E]), gwarancja skoku i spójność. Pełny `npm run build` zielony.
**Weryfikacja w grze:** `?floor=2&seed=7&flood=1` (solo): asysta ustawiona u gracza, brak z `&floodAssist=0`, dash po przekątnej działa, 0 błędów konsoli. Nie sprawdzano ręcznie Czarodziejki ani wpływu na odczucie ruchu.

**Czeka na ocenę** `#ocena`: czy stożek ±16° i 85% to „delikatnie” (można podnieść/obniżyć w `dashAssist`).

## Krok 209 (laboratorium, gałąź `lab`): ostatni klawisz na osi i dokładna długość dasha, diagnostyka `?input=1`

**Skąd:** ocena właściciela (20.12.2026) `#ocena`: (1) przy szybkim combo (lewo/prawo/góra + Spacja, dash po skosie) postać „stoi zamrożona”; (2) Czarodziejką trudniej trafić w zamierzone miejsce; asysta dasha z kroku 208 nie jest zauważalna.

**Wnioski z kodu:**
- Klawisze czyta Phaser (`addKey`, bez `repeat`, `JustDown` dla Spacji, reset na `blur`/ukrytej karcie) — silnik **obsługuje wiele klawiszy naraz**; sam nie blokuje żadnej kombinacji. Zamrożenie ma dwie możliwe przyczyny: (a) **sprzęt** — większość klawiatur (zwłaszcza membranowych) nie rozróżnia np. 3 strzałek + Spacji (ghosting), wtedy przeglądarka w ogóle nie dostaje zdarzenia ostatniego klawisza; (b) **kod** — przeciwne kierunki liczyły się jako 0 (`prawo − lewo`), więc przy przerzucaniu A→D (D wciśnięte, zanim A puszczone) ruch na chwilę gasł, a dash z zerowym ruchem leciał **w stronę myszy**, nie w stronę ruchu.
- Długość dasha: prędkość × czas było liczone po zegarze, a ciało porusza się co klatkę (krok 114), więc dash trwał do końca klatki, w której minął limit: blink Czarodziejki (nominalnie 77 px) lądował **77–95 px** przy 60 FPS, 77–83 przy 144 Hz, a >100 px przy ~23 FPS. Asysta z kroku 208 celowała w nominalne 77 px, więc przy takim rozrzucie często nie widać efektu.

**Zrobione:**
- **Ostatni klawisz** (`systems/axisInput.ts`, `resolveAxis`): przy przeciwnych klawiszach (WASD i strzałki razem) wygrywa wciśnięty później (`Key.timeDown`); puszczenie świeższego oddaje oś starszemu; remis = 0. Dotyczy lewo/prawo i góra/dół.
- **Dokładna długość dasha** (`systems/DashTravel.ts`, `config/dashTravelConfig.ts`, `Player`): dash liczy przebytą drogę wzdłuż kierunku; ostatnia klatka dostaje prędkość, która zatrzymuje ciało co do piksela (`min(prędkość, reszta / czas klatki)`), przelot (skok klatki) jest cofany wzdłuż toru. Zegar dasha ma zapas ×1,6 tylko jako bezpiecznik (ściana — dash stoi w miejscu). Dotyczy **wszystkich** bohaterów (średnia długość bez zmian: barbarzyńca 70 px, Czarodziejka 77 px, tylko bez rozrzutu). Wyłącznik: `DASH_TRAVEL_CONFIG.enabled`.
- **Diagnostyka `?input=1`** (`diagnostics/InputOverlay.ts`, `systems/InputTrace.ts`, `systems/inputProbe.ts`): nakładka w prawym górnym rogu — co widzi przeglądarka (surowe `keydown`/`keyup` z czasami), rekord klawiszy naraz, co gra z tego rozumie (kierunek ruchu), licznik wciśnięć Spacji i dashy, długość ostatniego dasha. Jeśli przy kombinacji ostatniego klawisza **nie ma** na liście „przeglądarka widzi”, to klawiatura/system go nie wysłał (nie błąd gry).
- Asysta dasha z kroku 208: nie zmieniałem jej siły; jest aktywna tylko w próbie wody, u ludzkich bohaterów. Po tej poprawce celuje w faktyczne lądowanie, więc powinna być odczuwalna.

**Druga tura (ten sam krok, po uwadze: „bezprzewodowa klawiatura do Surface Booka, sprawdź dogłębnie, multiplatformowość”):**
- **Czytanie źródeł Phasera 3.90:** klawiatura = nasłuch na `window`, zdarzenia trafiają do kolejki czyszczonej co klatkę i są przetwarzane tylko, gdy scena „przyjmuje wejście” (`canInput`); zdarzenie z `defaultPrevented` jest pomijane. Skutek: **zgubiony `keyup` zostawia klawisz „wciśniętym”**, a wtedy przeciwny kierunek dawał 0 — dokładnie objaw „postać stoi jak zamrożona”, niezależnie od sprzętu. Bezprzewodowa klawiatura (Bluetooth, uśpienie, gubienie pakietów) dokłada własne gubienie `keyup`/`keydown` — tego z poziomu strony nie da się naprawić, ale da się odróżnić.
- **Samonaprawa zawieszonych klawiszy** (`input/RawKeys.ts`, `staleKeyCodes`): niezależny od Phasera zapis klawiszy z `window` (faza przechwytywania, nic nie blokuje). Co klatkę `InputController` puszcza klawisz, który Phaser ma wciśnięty, a przeglądarka już puściła; w dzienniku `input-stale-key-released`, licznik w nakładce. Odwrotnego przypadku nie ruszamy. Działa na każdej platformie (PC/Mac/Linux, każda przeglądarka); dotyk na telefonie ma osobne sterowanie.
- **Bufor Spacji** (`DASH_TRAVEL_CONFIG.inputBufferMs` = 110): dash wciśnięty do 110 ms przed końcem odnowienia albo w trakcie poprzedniego rusza, gdy tylko może (wcześniej przepadał, co przy szybkim combo wyglądało jak „nic się nie dzieje”). Zaplątanie czyści bufor.
- **Nakładka `?input=1`** pokazuje też położenie kursora i „ile ms temu ruszył” (touchpad Windows na chwilę po pisaniu bywa wyciszany — celowanie stoi w miejscu, to nie błąd gry) oraz licznik puszczonych zawieszonych klawiszy.
- **Jak odróżnić sprzęt od kodu:** nakładka → „przeglądarka widzi”. Jeśli przy kombinacji (np. ← → ↑ + Spacja) któregoś klawisza tam **brak**, klawiatura/sterownik go nie wysłała (ghosting/rollover) — gra nie ma na to wpływu. Jeśli jest tam, a „gra rozumie ruch” jest inne, to błąd kodu.

**Testy:** `tests/systems/axisInput.test.ts`, `DashTravel.test.ts` (blink = 77 px przy 20–240 FPS i różnych fazach klatki), `InputTrace.test.ts`. Pełny `npm run build` zielony.
**Weryfikacja w przeglądarce (Chromium, ~25 FPS):** zgubiony keyup (keyup z `defaultPrevented`): ruch 0 → 1 zawieszony klawisz puszczony, potem D → x=+1; dwa Spacje 620 ms po sobie (odnowienie 700 ms) → 2 dashe dzięki buforowi.  `?hero=sorceress&input=1`: A potem D → ruch x=+1 (świeższy), po puszczeniu D → x=−1; 8 dashów po skosie: 77,0 px (jeden 64 — ściana) wobec 77–117 px przed zmianą; 0 błędów.

## Krok 210 (laboratorium, gałąź `lab`): test dasha `?dashtest=1`, gubione stuknięcie Spacji i opóźniony wybór kierunku

**Skąd:** ocena właściciela (20.12.2026) `#ocena`: nakładka `?input=1` jest nieczytelna — „możemy zmierzyć skuteczność i precyzję dasha w inny sposób zrozumiały dla nas obu?”; „dodaj ten test do laba”.

**Test dasha** (`scenes/DashTestScene.ts`, logika w `systems/DashTest.ts`, progi w `config/dashTestConfig.ts`, panel wyniku po polsku): puste pole, krzyżyk startu, zielony cel w odległości dasha (barbarzyńca 70, Czarodziejka 77 px). 20 prób: 8 kierunków (osie i skosy) × 2 + 4 „przerzuty” (najpierw przeciwny klawisz, potem właściwy + Spacja), losowa kolejność i przerwy. Bohater stoi na krzyżyku (liczy się sam skok). Wynik: trafienia (lądowanie do 16 px od środka) ogółem i osobno oś/skos/przerzut, średni i najgorszy błąd w px, faktyczna długość dasha, zły kierunek (>20°), czas reakcji, Spacje, których dash nie wykonał, oraz **podział winy**: SPRZĘT (przeglądarka nie dostała klawisza kierunku nawet 150 ms po Spacji), KOLEJNOŚĆ (klawisz doszedł po Spacji, średnio X ms), GRA (klawisze były, a gra ich nie przyjęła/zła kierunek/„stój”). Ostatnie 8 wyników zostaje w przeglądarce do porównań (bohater, data, opóźnienie kierunku); H — inny bohater, R — powtórz, C — kopiuj. Wynik nie trafia na żadną tablicę.

**Znaleziony błąd gry:** Phaser 3.90 w `Key.onUp` zeruje `_justDown`, więc **stuknięcie Spacji, w którym `keydown` i `keyup` wpadły w jedną klatkę, znikało** (dash się nie wykonywał). Przy 60 FPS to tylko bardzo krótkie tapnięcia, ale przy 24–30 FPS (słabszy laptop, Surface Book bez GPU) klatka ma 33–42 ms i szybkie stuknięcia giną. Poprawka: `systems/PressBuffer.ts` + `input/RawKeys.consumePress` — świeże wciśnięcia (do 150 ms, nie z pól tekstowych, czyszczone na `blur`) czekają na odczyt; dotyczy Spacji, E i R. Wykryte przez sam test (bot dostał 1/20 trafień).

**Kolejność palców:** bot, który wciska Spację 0–30 ms PRZED drugim klawiszem skosu, trafia tylko 20–50% (dash startuje w tej samej klatce z kierunkiem osi/myszy). Test to wykrywa i nazywa „KOLEJNOŚĆ”. Do porównania dodany **opóźniony wybór kierunku** (`systems/DashSettle.ts`, `DASH_TRAVEL_CONFIG.directionSettleMs`, domyślnie **0 = wyłączone**; `?settle=40` włącza w adresie): dash rusza `settle` ms po Spacji z kierunkiem z tamtej chwili; skos wciśnięty przed Spacją startuje od razu. W teście bota 50% → 100% trafień kosztem 40 ms opóźnienia dashów z osi/z miejsca. **Czeka na ocenę** `#ocena`: czy włączyć na stałe (i ile ms).

**Testy:** `tests/systems/DashTest.test.ts` (8), `PressBuffer.test.ts`, `DashSettle.test.ts`; pełny `npm run build` zielony. **Weryfikacja w Chromium (~25–40 FPS, bot z Playwright):** idealne wciśnięcie 20/20 (Czarodziejka, błąd 0 px, długość 77,0), Spacja po 0–30 ms przed kierunkiem 20–50% (KOLEJNOŚĆ), z `settle=40` 100%.

## Krok 211 (laboratorium, gałąź `lab`): opóźniony wybór kierunku dasha włączony na stałe (30 ms)

**Skąd:** wynik testu dasha od właściciela (21.12.2026, `#ocena`, Czarodziejka, bezprzewodowa klawiatura Surface Booka): trafione 14/20 (70%), po skosie 4/8; w 5 próbach drugi klawisz skosu doszedł średnio 11 ms po Spacji (KOLEJNOŚĆ), w 3 próbach przeglądarka nie dostała klawisza w ogóle lub po ponad 150 ms (SPRZĘT); zamrożeń 0, zgubionych Spacji 0.

- `DASH_TRAVEL_CONFIG.directionSettleMs` = **30 ms** (było 0): ok. 2 klatki, z zapasem nad zmierzonymi 11 ms. Skos wciśnięty przed Spacją rusza od razu; opóźnienie dotyczy dashy po osi i z miejsca (nie da się odróżnić „oś” od „skos z drugim klawiszem tuż po Spacji”). Tylko Spacja z klawiatury — pad nie czeka. `?settle=0` wyłącza (porównanie), `?settle=N` ustawia inną wartość.
- Panel wyniku testu zna opóźnienie i odpowiednio opisuje „KOLEJNOŚĆ”; `lab.html`: link „bez opóźnienia kierunku” do porównań.
- Nie do naprawienia w grze: 3 próby bez klawisza (klawiatura/połączenie albo zbyt późne wciśnięcie) — sprzęt.

**Weryfikacja (Chromium, bot, Spacja 0 ms przed kierunkiem, średnio 17 ms spóźnienia):** domyślnie 20/20, `?settle=0` 14/20; test na osiach bez spóźnienia nadal 20/20; `npm run build` zielony (3498 testów).
**Czeka na ocenę** `#ocena`: czy 30 ms nie przeszkadza w dashu po osi / z miejsca.

## Krok 212 (laboratorium, gałąź `lab`): budżet przedmiotów, najwyżej 2 fale nawały solo, Pogrzebacz poza arenami `#ocena` `#balans`

**Skąd:** uwagi właściciela po biegu łucznikiem (21.12.2026): „31 przedmiotów to przesada, niemal w każdym pokoju był event gwarantujący przedmiot, za dużo mikro mobków — czasem trzy fale w single”; po bossach 2. piętra miał już 6 typów przedmiotów. Dodatkowo: relikwia Pogrzebacz Palacza na Arenie Bossów nie ma tam efektu, a napis „RELIKWIA BOSSA” nachodził na drugą linię nazwy.

**Gdzie brały się przedmioty (pomiar: `tests/balance/itemBudget.test.ts`, odtwarza planowanie pięter 1–7 dla 200 seedów, zakłada, że gracz bierze wszystko i zabija wszystkich):**

| źródło | przed | po |
| --- | --- | --- |
| karta za bossa | 7,0 | 7,0 |
| kapliczka (była na każdym piętrze) | 7,0 | 1,9 |
| zasadzka | 4,5 | 1,9 |
| przeklęta skrzynia | 4,1 | 1,8 |
| zabójcza próba (2 przedmioty) | 4,2 | 1,5 |
| skarbiec pająków | 1,0 | 1,0 |
| elity (szansa 25%, 2–3 elity na piętro) | 7,0 | 1,4 |
| zwykli wrogowie | 1,1 | 0,6 |
| **razem na run** | **35,8** (26–43) | **17,1** (16–18) |
| po 2 pierwszych piętrach | 9,5 | 5,5 |

- **Budżet** (`config/itemBudgetConfig.ts`, `systems/ItemBudget.ts`, `systems/ItemSchedule.ts`): kapliczka, zasadzka, skrzynia i próba dzielą budżet — piętro 1 najwyżej 1 przedmiot, dalej 2, w kręgu 7 (budżet narasta równo z piętrami, więc nie wyczerpuje się na początku; próba może pożyczyć 1 z następnych pięter). Źródła dalej losują swoje szanse (zasadzka — harmonogram z seeda), budżet odcina nadmiar; harmonogram zależy tylko od seeda runu (zapis, wybór piętra). Kapliczka ma szansę 60% na piętro (ofiara kosztuje wynik). `enabled: false` wraca do dawnego stanu. `?ambush=`, `?trial=`, `?chest=1` dalej wymuszają źródło.
- **Elity** `ELITE_CONFIG.loot.itemChance` 25% → 6%, **wrogowie** `ENEMY_LOOT` 4–6% → 2–3%. Zestaw szybkiego startu (`PracticeLoadout`) liczy źródła z tego samego budżetu (dochodzą skrzynia, próba i elity).
- **Nawała solo:** `HORDE_CONFIG.soloMaxWaves` = 2 (piętra 5–7 miały 3 fale); co-op zostaje przy `wavesByFloor`. Zasadzka (3 fale upiorów) bez zmian.
- **Pogrzebacz Palacza:** `RELIC_CONFIG.inertInArenas` — na arenach bossów (są tam tylko bossowie i świta) relikwia nie jest oferowana; we wspinaczce działa jak dotąd.
- **Karta nagrody:** dwuwierszowa nazwa przesuwa podtytuł, kropki i opis o drugi wiersz (`RewardScene.createCard`).

**Weryfikacja:** `npm run build`; podgląd karty w Chromium (Pogrzebacz Palacza, Elektryczna strzała — dwa wiersze nazwy, bez nakładania). Liczby to model planowania, nie pełne biegi bota — **czeka na ocenę** `#ocena`: czy ok. 17 przedmiotów na run jest dobre, czy kapliczka na ~2 z 7 pięter nie jest za rzadka.

## Krok 213 (laboratorium, gałąź `lab`): wir miotły sprzątaczek `#sprzataczki` `#ocena`

**Skąd:** uwaga właściciela (21.12.2026): „sprzątaczki jeszcze nigdy nie zadały mi więcej niż jednego uderzenia; niech zaczną się kręcić wokół siebie z miotłą — duże obrażenia na dużym obszarze”.

**Dlaczego prawie nie trafiały (kod + pomiar botem przed zmianą):**
- Jedyny cios obszarowy to cios miotłą: strefa promienia 36–42 px, środek 30–34 px przed bossem, czyli zasięg ok. 66–76 px, z telegrafem 0,6 s. Kto trzyma dystans (łucznik, Czarodziejka) albo robi dash, praktycznie nie jest w zasięgu. Chlust to 6 obrażeń, plątanie 4 — oba lekkie; wiadro (tylko blondynka) działa z dystansu, ale ma 5 s odstępu i zadaje 5 + 14.
- Walka jest krótka: blondynka walczy tylko do 2/3 HP (potem ucieka windą), brunetka do połowy (wraca blondynka z 1/3 HP). Przy zestawie z ok. 15–30 przedmiotów to kilka sekund ataków — pierwszy atak blondynki zaczyna się po 1,2 s otwarcia i 0,75 s telegrafu, a pierwszy atak ze wzoru to chlust (6 obrażeń).
- Mierzone botem (`npm run bench:sprzataczki`, piętro 6, areny z `?boss=1`, 2 seedy × 3 bohaterowie, bot i P1 jako cele, dolewanie HP): walka trwa 35–55 s, 17–27 ataków ze wzoru, bot dostaje 19–28 trafień, ale większość to chlust (6) i plątanie (4); cios miotłą trafia 3–10 razy. Bot stoi w zasięgu — człowiek z unikami dostaje wielokrotnie mniej. Błędu (boss, który nie atakuje albo ginie przed ciosem) nie znalazłem: ataki ruszają zgodnie z `openingDelayMs`, ogłuszenie i poślizg na własnej kałuży tylko odsuwają kolejny atak (to zamierzone).

**Zrobione:**
- Nowy atak `BossAttackKind.BroomSpin` we wzorze obu sprzątaczek (`ai/cleanerAttacks.ts`, `core/bossTypes.ts` `BroomSpinDefinition`, `config/bossConfig.ts` `CLEANER_BROOM_SPIN`): telegraf **0,95 s** — cały pierwszy krąg (promień **80** px blondynka / **84** brunetka) świeci od zamachu, więc jest czas na odskok (bieg + dash ≈ 235 px). Potem **2 obroty co 0,45 s**, każdy o 14 px szerszy (odrzut z pierwszego obrotu zwykle nie wystarcza — trzeba odbiec), we wściekłości **3 obroty** i krótszy telegraf (×0,8). Obrażenia na trafienie: **15** blondynka, **18** brunetka (bazowo; na piętrze 6 po skalowaniu ok. 20 — to wartość zmierzona botem); skalują się z piętrem jak inne ataki (`scaleBossForFloor`). Odrzut 240/260. Po wirze **0,85 s** „zawrotu głowy” (po ciosie miotłą jest 0,6–0,65 s) — okno na kontratak. Boss w wirze stoi (strefy leżą na jego pozycji z chwili planu).
- Wygląd: ten sam telegraf co inne strefy (czerwień, zaciskający się pierścień); od `spinUpMs` = 0,3 s przed pierwszym uderzeniem boss **obraca się** (kierunek postaci w 8 kierunkach razem z ramieniem, pętla animacji „polerowania” z błyskami), a od bossa do zasięgu kręgu biegnie **ramię miotły** (jasny pas z ciemnym obrysem i włosiem na końcu; `CLEANER_FX_VISUAL.spin`, `BossFight.updateBroomSpin`). Każdy obrót kończy wybuch w barwie mydlin (jasny błękit zamiast ognia). Okrzyki: „Zakręcę ci w głowie!”, „Wirówka!”, „Uwaga, zamiatam!”. Używa istniejącej klatki 'broom' na zamach i 'polish' w obrocie — bez nowych arkuszy.
- Wyłącznik do porównań: `?spin=0` (sprzątaczki bez wiru; `withoutBroomSpin`). Liczby w `CLEANER_BROOM_SPIN` (blondynka) i nadpisaniu w `CLEANER_DARK`.
- Narzędzie: `npm run bench:sprzataczki -- [--heroes …] [--seeds N] [--spin 0,1]` (`tools/cleaner-bench.mjs`) — walka z botem na `?floor=6&boss=1`, liczy ataki, trafienia i HP wg rodzaju ataku.

**Pomiar botem (średnia z 2 seedów, piętro 6, wejście `?boss=1`; wir 0 → 1):**

| bohater | walka (s) | trafień | HP przyjęte | trafień wirem na użycie |
| --- | --- | --- | --- | --- |
| barbarzyńca | 44 → 46 | 28,5 → 34 | 319 → 525 | ok. 1,7 |
| łucznik | 35 → 45 | 19,5 → 30,5 | 203 → 485 | ok. 1,75 |
| Czarodziejka | 41 → 44 | 26 → 32,5 | 268 → 477 | ok. 1,3 |

Wir to teraz 5–7 użyć na walkę, a bot trafiony zostaje średnio 1,3–1,75 razy na użycie (stoi w zasięgu i dopiero potem odbiega); zadaje ok. 20 HP na trafienie. Łączne obrażenia wzrosły o ok. 60–140% względem walki bez wiru. Bot nie unika celowo (to prosty „wabik”), więc to **górna granica** — człowiek, który odskakuje w czasie telegrafu, dostanie 0–1 trafienia na wir; zdecydowanie bardziej niż wcześniej wymusza ruch i dash, ale nie zabija w ciemno.
**Testy:** `tests/ai/BroomSpin.test.ts` (10: strefy, okno na reakcję i dystans ucieczki, kontratak, wściekłość, ruch ramienia, skalowanie piętra, animacje w arkuszu, wzór bez wiru, mózg bossa naprawdę go losuje). `npm run build` zielony. **Weryfikacja w przeglądarce** (Chromium, `?hero=barbarian&seed=1&floor=6&boss=1`, gra zatrzymana i krokowana): zrzuty telegrafu, zakrętu, obu uderzeń i końca wiru w `screens/krok213-wir-miotly/`; 0 błędów w konsoli.

**Czeka na ocenę** `#ocena`: czy 15/18 obrażeń i telegraf 0,95 s są dobre (zbyt miękkie/zbyt twarde), czy sprzątaczki mają kręcić się tak samo często (wir to 1 z 3–4 ataków ze wzoru), czy ramię miotły ma być widoczniejsze. Nie sprawdzano ręcznie co-opu ani telefonu (wir używa zwykłych stref, więc działa u każdego bohatera).

## Krok 214 (laboratorium, gałąź `lab`): upgrade wizualny bossów, paczka 1 — Król Szlamu, pajęczy duet, Pożeracz `#bossowie` `#ocena`

**Skąd:** Wicio oddał stery („zrób super wizualny upgrade wszystkich bossów”). Zasada paczki: bez zmian mechaniki, hitboxów i projektów postaci — tylko oprawa; kolejne paczki dołożą pozostałych bossów (Palacz, Baron Dymu, sprzątaczki, Brudna Wiedźma).

**Zrobione (nowa warstwa, bez ruszania arkuszy — arkusze Matki Pająków nietknięte):**
- `config/bossFxConfig.ts` — motyw każdego bossa (barwy, kształt i tempo cząstek aury, poświata, wejście, śmierć) i wspólne liczby kształtu `BOSS_FX_SHAPE`; wpis bossa bez motywu = brak oprawy.
- `effects/BossStageFx.ts` — oprawa jednego bossa: **aura** (kwadraciki albo bąble 5×5 unoszą się/opadają wokół ciała, we wściekłości dochodzi druga warstwa w czerwieniach i poświata przyspiesza), **poświata na posadzce** (ADD, pasma z pikseli, pulsuje; tint czerwieni we wściekłości), **wejście** (pierścień pyłu rozchodzi się po posadzce + lekkie drżenie, raz przy pierwszym przebudzeniu), **śmierć** (dwa pierścienie odłamków w barwach bossa, deszcz odłamków z łukiem opadania, krótki błysk ADD w miejscu bossa zamiast zalewania ekranu). Cząstki skalują się z jakością (`screenFx.particles`) i szanują „mniej błysków”.
- Podpięcie w `combat/BossFight.ts` (cztery miejsca: utworzenie, `update`, `defeat`, `clearFight`). Śmierć w locie przenosi zwłoki na miejsce lądowania — oprawa śmierci wybucha tam, gdzie leży boss. Wyłącznik do porównań: `?bossFx=0`.
- Motywy paczki 1: Król Szlamu (fioletowe bąble, fiolet), Matka Pająków (zielone zarodniki i jedwab), Król Pająków (fioletowo-zielone zarodniki), Grzybowy Pożeracz (blade zarodniki opadające jak śnieg).
- Zrzuty przed/po: `screens/krok214-bossowie/`.

**Testy:** logika bez zmian; `npm run build` zielony; w przeglądarce (Chromium) piętra 1–3 z `?boss=1`: wejście, aura, wściekłość, śmierć — 0 błędów w konsoli.
**Uwaga zastana:** `deathBurst` (płaska tarcza) przy śmierci w locie ląduje na starej pozycji, zwłoki i nowa oprawa — na miejscu lądowania; nie ruszane.

## Krok 215 (laboratorium, gałąź `lab`): upgrade wizualny bossów, paczka 2 — Palacz, Baron Dymu, sprzątaczki, Brudna Wiedźma `#bossowie` `#ocena`

Ta sama warstwa co w kroku 214 (`effects/BossStageFx.ts`), tylko nowe motywy w `config/bossFxConfig.ts`: **Palacz** (iskry z pieca, rozgrzana poświata), **Baron Dymu** (kłęby szarego dymu, nie świecą nad mrokiem), **sprzątaczki** (bańki mydlin u blondynki, chłodniejsze bańki z chloru u brunetki), **Brudna Wiedźma** (opadające liście i pióra, pomarańczowe iskry, fioletowa poświata). Dodatkowo motywy Kata Otchłani i Strażnika Bram (poza wspinaczką). Bez zmian mechaniki, hitboxów i arkuszy. Zrzuty: `screens/krok214-bossowie/paczka2-przed-po.png`. `?bossFx=0` wyłącza. **Weryfikacja:** `npm run build`; Chromium, piętra 4–7 z `?boss=1`, 0 błędów. **Czeka na ocenę** `#ocena`: siła aur (czy mocniej/subtelniej), czy poświata ma być widoczniejsza.

## Krok 216 (laboratorium, gałąź `lab`): ekran wyboru nagrody za bossa — oprawa wg rzadkości `#ocena` `#interfejs`

**Skąd:** prośba właściciela (21.12.2026, zrzut „BOSS POKONANY / Wybierz nagrodę”): ekran ma być bardziej artystyczny i zdobiony, czytelność dalej ważniejsza; na zrzucie tytuły kart (ISKROWNIK, BUTY, MOKRY MOP) ledwo widać, a „PRZEMIANA” nachodzi na kropki poziomu.

**Usterki ze zrzutu (przyczyna → naprawa):**
- Tytuły ciemne: napis nazwy był tworzony **przed** grafiką karty, więc ramka z wypełnieniem 97% rysowała się nad nim. Teraz wszystko siedzi w kontenerze karty w kolejności: ramka → poświata → ikona → napisy; nazwa ma własną ciemną tabliczkę i jasną barwę rzadkości (przy krótkiej nazwie wielkość 3, przy długiej 2 z łamaniem).
- „PRZEMIANA” nachodzi na kropki: układ wnętrza karty był na sztywno (kropki 150 px od góry), a podtytuł „ELEKTRYCZNA STRZAŁA → PRZEMIANA” łamał się na dwa wiersze. Wnętrze liczy się teraz kolejno od góry (nazwa → podtytuł → kropki → opis), a postęp i stopka kotwiczą od dołu. Karta urosła z 292 do 312 px (`REWARD_CARD.height`), żeby zmieścić dwuwierszową nazwę i podtytuł.

**Oprawa (wszystko w pikselach, ten sam język co HUD z kroku U7):**
- **Rzadkości** (`config/rewardScreenConfig.ts`, `systems/RewardRarity.ts`, 5 poziomów): bazowa (stal, czysta ramka), efekt broni (bursztyn, narożniki), karta rozwoju (zieleń), **przemiana** (złoto) i **relikwia** (karmazyn) — te dwie mają drugą ramkę, klejnoty w rogach i na bokach, ruchome iskry wokół karty oraz błysk przebiegający po karcie co 3,4 s. Kolejność rozstrzygania jak od kroku 170 (przemiana, relikwia, rozwój, efekt, baza); teraz też stopka mówi o rodzaju („▲ rozwija twój przedmiot”).
- **Karta** (`ui/RewardDecor.ts`): ramka z kroku U7 + wewnętrzna linia i kątowniki, górna poświata w barwie rzadkości, ciemna stopka, klawisz wyboru w osobnej ramce, wstążka jako płytka, cokół ikony z pulsującą poświatą (trzy dyski ADD), rozdzielacze z rombem, tabliczka pod nazwą, romby postępu z miękką poświatą. Ikona unosi się o 3 px (kroki całkowite).
- **Tło:** winieta, dwa wolno obracające się wachlarze promieni (złoty; przy relikwii dodatkowo karmazynowy, w przeciwną stronę) i wznoszące się iskry w barwach kart na ekranie (złote, karmazynowe przy relikwii, zielone przy rozwoju).
- **Nagłówek:** złota sześciokątna tabliczka z zawijasami po bokach, wjazd z powiększenia (`Back.easeOut`), błyskająca gwiazdka na rogu napisu; długi napis („SPRZĄTACZKA UCIEKŁA!”) zmniejsza się sam. Legenda pod kartami to trzy romby w barwach rzadkości (zamiast „zielona/karmazynowa wstążka”).
- **Animacje:** karty wjeżdżają z dołu po kolei i są przygaszone do końca czasu ochronnego (`armDelayMs`, bez zmian: 900 ms), potem rozjaśniają się i stają aktywne; najechanie myszą / zaznaczenie padem unosi kartę o 5 px, dodaje poświatę i jaśniejszą ramkę; po wyborze wybrana karta urasta i sypie iskry, reszta gaśnie (300 ms, potem gra rusza — wybór nadal blokuje podwójne kliknięcie).
- **Dostępność i wydajność:** „Mniej błysków” wyłącza ruch (promienie, iskry, błysk, pulsowanie, iskry wyboru), jakość Niska ma połowę iskier, bez promieni i migotania gwiazdek; telefon (jakość Niska) działa na tych samych danych. Sterowanie bez zmian (mysz, 1–3, pad ← → A).
- Nowe liczby tylko w `config/rewardScreenConfig.ts`; test `tests/systems/rewardRarity.test.ts`.

**Weryfikacja:** `npm run build` (typy, testy, build) zielony; Chromium (`?hero=barbarian&seed=7&floor=4&boss=1`, w trybie dev **B** pokonuje bossa → ekran nagrody) i ekran wywołany z konsoli z trzema zestawami kart (przemiana + rozwój + relikwia; 2 relikwie + przemiana; baza + efekt + relikwia z dwuwierszową nazwą i nagłówkiem „SPRZĄTACZKA UCIEKŁA!”), kliknięcie wybiera właściwy przedmiot, 0 błędów w konsoli. Zrzuty przed/po: `screens/krok214-ekran-nagrody/`. Nie sprawdzano ręcznie pada, telefonu ani co-opu (ta sama obsługa wejść; co-op dopisuje tylko linię „P2 — … wybiera” pod nagłówkiem).

**Czeka na ocenę** `#ocena`: czy oprawa nie jest za bogata (iskry/promienie można zdjąć jednym przełącznikiem w configu), czy błysk po karcie przemiany/relikwii pasuje, czy bazowa karta (sama stal) nie wypada zbyt ubogo przy pozostałych. Ulepszenie wyglądu samych bossów — osobny etap.

**Poprawka po ocenie właściciela (21.12.2026, krok 216b):** „ramki są spoko, ten błysk niekoniecznie; dodaj klimatyczne mroczne tła, żeby tekst odróżniał się od koloru nagrody; kolor ma być motywem przewodnim, a nie wypełniać pełni pola”. **Błysk po karcie usunięty** (kod też). Tło karty jest teraz prawie czarne z cieniem rzadkości (`REWARD_THEMES[*].fill`), ciemnieje ku dołowi, ma winietę przy krawędziach, mgiełkę i runiczny pierścień za ikoną oraz rozsypany pył (`drawCardBackdrop`, `REWARD_SCREEN.card.dust`); kolor niosą obwódki, klejnoty, wstążka, tabliczka nazwy, kropki i stopka, a poświata za ikoną i górny pas są kilka razy słabsze. Ramki bez zmian. Zrzuty: `screens/krok214-ekran-nagrody/` (pliki `6-…`).


## Krok 217 (laboratorium, gałąź `lab`): nowe ikony przedmiotów, relikwii i przemian `#ocena` `#interfejs` `#przedmioty`

**Skąd:** prośba właściciela (21.12.2026): ramki ekranu nagrody są OK, teraz przerobić same obrazy przedmiotów — bogatsze, czytelniejsze, w stylu gry. Bez zmian mechaniki, identyfikatory i nazwy klatek zostają.

**Co powstało:**
- **Ikony 16×16 zamiast 12×12** (`tools/loot_icons.py`, nowy plik; siatki ASCII i szkice liniami/wzorem — miecz, szuriken, kokon, lotka). Wszystkie 12 przedmiotów i 7 relikwii narysowane od nowa: pełniejsze bryły, rampa 4 tonów ze światłem z lewej góry, własny detal na przedmiot (rysa i jelec miecza, odbłysk serca, sprzączka i klamra butów, knykcie rękawicy, piasek i opadający strumień klepsydry, łuk lodu itd.). Przerobione sylwetki, które były nieczytelne: Elektryczna strzała (grot + trzon + wyładowania), Kołczan (lotki, pas, klamra), Burzowy pęd (chmura z piorunem i smugami), Jedwab pająków (kokon z oplotem), Fajka Barona (z dymem), Mokry mop (z kroplami), Pióro bociana (pełna broda i czarny koniec).
- **Komórka atlasu 20×20** (`ITEM_CELL`): ciało 16×16 + obrys 1 px + obwódka rzadkości 1 px (złota — efekt broni, karmazynowa — relikwia, bez zmian). Ikony zajmują w HUD slot 24×24 prawie w całości (było 14 px w 24).
- **Ikony przemian** (`item_<id>_evo_0`, 12 sztuk, bez relikwii — te się nie przemieniają): rampa o stopień jaśniejsza, błękitna obwódka (`#9fe8ff`, ta sama co ramka przemiany w HUD) i dwie iskry. Pokazują się w HUD po 3. kopii, na karcie przemiany w ekranie nagrody i na stronie „Przedmioty” w pauzie (`itemFrames(id, kind, evolved)`, `itemIconFrame(id, evolved)`). Przedmioty leżące na ziemi i w zasadzkach bez zmian (bazowa ikona, relikwie i efekty iskrzą jak dawniej).
- Ekran nagrody: ramka ikony 62 → 70 px (`iconFrameSize`, `iconCenterY`, `titleTop` w `config/rewardScreenConfig.ts`), bo ikona 20 px × skala 3 = 60 px dotykała ramki.
- Pauza, strona „Przedmioty”: ikona w rzędzie przesunięta o 2 px (większa komórka).
- Generator: `python tools/loot_sprites.py` przebudowuje atlas (`loot.png` 320×164, 108 klatek); walidacja generatora (bez półprzezroczystości i czystej czerni/bieli) i test czytelności na posadzce (WCAG, STYLEGUIDE §6a) przechodzą bez poprawek progów.

**Testy:** `tests/assets/loot.test.ts` — komórka 20×20 każdej ikony, istnienie i błękitna obwódka ikon przemian, różność ikon bazowej i przemiany, relikwie bez wariantu przemiany; `npm run build` zielony.

**Weryfikacja:** Chromium (Vite dev, `?hero=barbarian&floor=1&seed=7&items=...` ze wszystkimi 19 przedmiotami): HUD z pełnym rzędem, ekran nagrody z kartą bazową, efektu broni, relikwii i przemiany (wywołany z konsoli jak w kroku 216). Arkusz przed/po i zrzuty w `screens/krok217-ikony/`.

**Czeka na ocenę** `#ocena`: czy ikony są rozpoznawalne w HUD (24 px) — najwięcej wątpliwości: Elektryczna strzała, Wampirzy kieł (zostały bliskie dawnym sylwetkom), Fajka Barona. Osobne ikony „na kartę” (większe niż HUD) są możliwe, ale wymagałyby nowego rozmiaru atlasu.

## Krok 218 (laboratorium, gałąź `lab`): ekran nagrody bez „świętowania” — surowo i ponuro `#ocena` `#interfejs`

**Skąd:** uwaga właściciela (21.12.2026): „ten ekran wygląda jak z jakiegoś SLOTS — jednorękiego bandyty; my tu nie świętujemy jackpotów, tylko przemy na przód byle przeżyć. Nie chodzi o to, by karty były ciemniejsze; zwiększ szczegółowość spriteów, bo trudno się domyślić, że to pięść albo but.”

**Zrobione (tło i kolory kart zostają jak po kroku 216b — karty nie ciemnieją):**
- **Usunięte wszystko, co świętuje:** obracające się promienie, kolorowe iskry i cząstki, migoczące gwiazdki wokół kart i przy nagłówku, pulsująca poświata i runiczny pierścień za ikoną, poświata wokół karty pod myszą, wybuch iskier po wyborze, klejnoty i druga ramka na przemianie/relikwii, odbicie `Back.easeOut` przy wejściu.
- **Nagłówek:** zwykły kostny napis (`#d8ccb0`) i cienka linia z krzyżem pod nim — ten sam język co ekran „POLEGŁEŚ”; bez złotej tabliczki i zawijasów.
- **Barwy rzadkości stłumione** (matowe złoto, wyblakła zieleń i czerwień, `REWARD_THEMES`), nadal tylko na obwódkach, wstążce, tabliczce nazwy, kropkach i stopce; romby legendy zastąpiły małe kwadraciki.
- **Ruch:** krótkie wyblaknięcie i podjazd o 14 px (`Quad`), unoszenie karty pod myszą o 3 px, po wyborze reszta kart gaśnie (180 ms); ikony stoją w miejscu.
- Kod ekranu jest krótszy: z `ui/RewardDecor.ts` zniknęły promienie, gwiazdki, tabliczka nagłówka, zawijasy i dyski poświaty; „Mniej błysków” nie ma już czego wyłączać na tym ekranie.

**Sprite'y:** nowe, bardziej szczegółowe ikony przedmiotów (16×16, rzadkości, relikwie, przemiany) wprowadził osobny krok 217 — ekran nagrody używa ich (przemiana ma ikonę przemiany); iskierki na ikonie przemiany są częścią tego sprite'a (zasada z HUD-u), nie ozdobą ekranu.

**Weryfikacja:** `npm run build` zielony (3536 testów); Chromium, trzy zestawy kart (przemiana + rozwój + relikwia; 2 relikwie + przemiana; baza + efekt + relikwia z nagłówkiem „SPRZĄTACZKA UCIEKŁA!”), kliknięcie wybiera właściwy przedmiot, 0 błędów w konsoli. Zrzuty: `screens/krok214-ekran-nagrody/8-…10-`.

**Krok 218b (uwaga właściciela: iskierki na ikonie przemiany to kasynowy wygląd):** na karcie nagrody ikona przemiany jest teraz rysowana z kopii klatki bez dwóch iskier w rogach, z zostawioną matową błękitną obwódką (`ui/RewardDecor.ts` `ensureCleanIcon`, czysta funkcja `systems/SparkleErase.ts`, barwa iskry i rozmiar narożnika w `EVOLVED_SPARKLE`). Atlas i generator `tools/loot_sprites.py` bez zmian (ikony przerabia osobny krok); HUD i łupy na ziemi dalej mają iskry. Iskry rozpoznawane po barwie wyłącznie w narożnikach, więc zmiana sprite'ów niczego nie psuje. Test `tests/systems/sparkleErase.test.ts`; zrzut `screens/krok214-ekran-nagrody/11-…`.


## Krok 219a (laboratorium, gałąź `lab`): ikony przedmiotów 24×24 (numer 219 zajął równolegle ekran nagrody) — czytelne sylwetki i detale `#ocena` `#interfejs` `#przedmioty`

**Skąd:** ocena właściciela (21.12.2026) po kroku 217: „zwiększ szczegółowość tych spriteów, bo ciężko jest się domyślić, że to akurat pięść albo but”. Ikony 16×16 były za małe na HUD i karty, więc dostały drugą, większą wersję; mała zostaje dla przedmiotów leżących na ziemi (żeby łup nie urósł względem monet i postaci).

**Co powstało:**
- **Ikony 24×24** (`tools/loot_icons24.py`, nowy plik): wszystkie 12 przedmiotów i 7 relikwii narysowane z kształtów (wielokąty, elipsy, linie wzdłuż osi) z automatycznym cieniowaniem (światło z lewej góry: jasna krawędź u góry i z lewej, cień u dołu i z prawej) i ręcznie dodanymi detalami. Charakterystyczne elementy: **but** z futrzanym mankietem, sznurówkami, klamrą, noskiem, podeszwą z bieżnikiem i obcasem; **pięść** z czterema kostkami, szparami między palcami, kciukiem i stalowym mankietem z nitami; Ognista pięść to ta sama bryła w pomarańczu z płomieniami; **klepsydra** z drewnianą ramą, strumieniem i kopcem piasku; **miecz** z rowkiem, jelcem z gałkami i owiniętą rękojęścią; Szuriken z dwutonowymi ramionami i złotą piastą; Kołczan z piórami strzał, obręczami i pasem; Burzowy pęd jako chmura z piorunem; kieł wygięty, z krwią; relikwie: korona ze szlamem, kokon z pajączkiem, ząb z zielonym śluzem, rozżarzony Pogrzebacz, Fajka Barona z dymem, mop z mokrymi pasmami, pióro bociana.
- **Atlas:** nowe klatki `icon_<id>` (19) i `icon_<id>_evo` (12 — przemiany, jaśniejsza rampa, błękitna obwódka i dwie iskry; relikwie bez wariantu) w komórce 28×28 (ciało 24 + obrys 1 px + obwódka rzadkości 1 px). Małe klatki `item_*` (20×20) bez zmian, wariant przemiany 20×20 z kroku 217 usunięty (nieużywany). `itemIconName(id, kind, evolved)` w `config/spriteConfig.ts`; `itemIconFrame` (karty, pauza) i HUD używają dużych ikon, przynęta zasadzki (`itemWorldFrame`) — małej.
- **Rozmiary w interfejsie** (`config/uiConfig.ts`, `rewardScreenConfig.ts`, `pauseConfig.ts`, `deathScreenConfig.ts`): slot HUD 24 → 32 px (ikona 1:1), panel partnera ikona 0,5×, karta nagrody ikona 3× (84 px) w ramce 90 px (wnętrze karty przesunięte o 22 px w dół; cztery wiersze opisu mieszczą się), pauza „Moje przedmioty”: ikona 28 px i wcięcie 34 px, ekran śmierci: slot 30 px (pas za napisem skrócił się o 6 px fade, żeby objął rząd).
- Iskry ikon przemian na karcie nagrody zamazuje istniejąca kopia czysta (`ensureCleanIcon`, krok 218) — działa bez zmian, bo iskry mają tę samą barwę i leżą w narożnikach.

**Testy:** `tests/assets/loot.test.ts` — rozmiary małych (20×20) i dużych (28×28) ikon, błękitna obwódka przemian i brak wariantu relikwii, obwódki rzadkości dużych ikon, różność i większa liczba pikseli niż w małych; `npm run build` zielony.

**Weryfikacja:** Chromium (Vite dev): HUD ze wszystkimi 19 ikonami (`?items=...`), karty nagrody (bazowa, efekt, relikwia, przemiana), strona „Moje przedmioty” z 19 pozycjami (cała lista się zmniejsza, jak dawniej przy tylu wpisach), ekran śmierci; zrzuty i arkusze przed/po w `screens/krok218-ikony/`.

**Czeka na ocenę** `#ocena`: czy sylwetki są teraz rozpoznawalne w HUD (32 px) i na kartach; kandydaci do dalszej poprawy: Elektryczna strzała, Wampirzy kieł, Fajka Barona, Mokry mop. Ikony 32×32 są możliwe, ale slot HUD musiałby urosnąć do ok. 40 px.

**Scalenie z ekranem nagrody (23.12, właściciel: „zostajemy przy obecnym ikonie, scalaj i wdrażamy”):** `lab` dostał równolegle animację przemiany (`ItemEvolveSequence`), która woła `itemIconFrame(id, bool)`; po zmianie podpisu na tier 1–3 animacja używa tieru 2 (przed) i 3 (po). `npm run build` zielony.

## Krok 220 (laboratorium, gałąź `lab`): forma przedmiotu rośnie z tierem; nowe serce, miecz i strzała `#ocena` `#interfejs` `#przedmioty`

**Skąd:** ocena właściciela (21.12.2026, 18:53) po kroku 219: „już jest lepiej; zapomniałem zaproponować, żeby formy przedmiotów ulepszały się z każdym tierem; niebieska otoczka na trzecim jest fajna; serce jest zdeformowane — powinno emanować świętością albo twardością; ten dzyndzel na końcu miecza jest dziwny”.

**Co powstało:**
- **Trzy formy ikony** (`tools/loot_icons24.py`, `tier_icon(id, tier)`): tier 1 = kopia 1, tier 2 = kopia 2 (dodatkowe detale: złota inkrustacja i rubin w mieczu, złota zbroja i krzyż na sercu, stalowy nosek i ćwieki butów, złote nity rękawic, złote ramy klepsydry, pierścień szurikena, drugi piorun strzały, boczne języki ognia, pięć strzał w kołczanie, oprawa z rubinem na kle, drugi piorun burzy, pływające kryształki lodu), tier 3 = przemiana (największa forma: skrzydlaty jelec, aureola nad sercem z jasnym krzyżem, skrzydełko i kolce w butach, kolce na kostkach, żarząca się klepsydra, ośmioramienny szuriken, kula błyskawic za grotem, żar biało-niebieski w płomieniach, wypełniony kołczan, krwawa tarcza przy kle, trzy pioruny burzy, więcej kryształów) + jaśniejsza rampa, błękitna obwódka i iskry (jak w kroku 219). Relikwie są pojedyncze, więc mają jedną formę.
- **Serce** przerysowane symetrycznie (dwa płaty i trójkąt, bez wybrzuszenia z prawej strony); tier 2 to „twardość” (złota zbroja), tier 3 — „świętość” (aureola, krzyż).
- **Miecz** narysowany wierszami po stałej przekątnej: prosty jelec z ukośnie ściętymi końcami (bez kulek), rękojeść z rzemieniem i okrągła głowica na końcu — nie wystaje już poza ikonę.
- **Elektryczna strzała** przerysowana (45°, stalowy grot z zadziorami, drewniany promień, lotki, błyskawica obok) — dawna była rozrzucona i trudna do odczytania.
- **Atlas:** `icon_<id>` (kopia 1), nowe `icon_<id>_t2` (12 sztuk) i `icon_<id>_evo` (12) — razem 139 klatek, 320×256. `itemIconName(id, kind, tier)` (`config/spriteConfig.ts`), czysta funkcja `itemIconTier` (`systems/ItemIconTier.ts`, typ `ItemIconTier` w `core/lootTypes.ts`): 1 kopia → 1, 2 → 2, przemiana → 3; relikwia zawsze 1, przedmiot bez przemiany najwyżej 2.
- **Gdzie widać tier:** HUD i „Moje przedmioty” (`BuildRow.tier`) pokazują formę zależną od liczby kopii; karta nagrody pokazuje formę, jaką przedmiot dostanie po wzięciu karty (kopie = `owned + 1`), a iskry ikony tieru 3 zamazuje `ensureCleanIcon` (też na kartach „po przemianie”).

**Testy:** `tests/systems/itemIconTier.test.ts` (progi tierów, relikwia, przedmiot bez przemiany), `tests/assets/loot.test.ts` (trzy różne formy każdego przedmiotu poza relikwią, błękitna obwódka tieru 3, relikwia jedna), `BuildSummary` z polem `tier`; `npm run build` zielony.

**Weryfikacja:** Chromium (Vite dev, bez błędów strony): HUD z mieszanką kopii (`?items=heart*2,boots*3,…`), karty nagrody z tierami 1/2/3 i dla przedmiotów z efektem, „Moje przedmioty”; arkusze „tiery” (wcześniej / kopia 1 / 2 / 3) w `screens/krok220-tiery/`.

**Czeka na ocenę** `#ocena`: czy każdy kolejny tier wyraźnie „rośnie” (najmniejsza różnica: Szuriken, Ognista pięść i Lodowy odłamek na tierze 2), i czy serce oraz miecz są już dobre.

**Dopisek (21.12, wieczór): Ognista pięść jako rękawica bokserska** `#ocena`: właściciel (szkic na kartce): klasyczna skórzana rękawica bokserska (zaokrąglony kciuk, szwy, mankiet ze sznurówką), a wokół niej ząbkowany płomień — żółty, pomarańczowy i czerwony — rosnący z tierem. `fire_fist(tier)` w `tools/loot_icons24.py`: 5 języków na kopii 1, 7 na kopii 2, 11 na przemianie (z jasnymi czubkami i błękitną obwódką); ciemny kontur odcina rękawicę od płomieni (litera `z` = kolor obrysu w `BIG_COLORS`). Zrzut przed/po: `screens/krok220-tiery/ognista-piesc-rekawica.png`. `npm run build` zielony (3551 testów).

## Krok 219 (laboratorium, gałąź `lab`): ekran nagrody ascetyczny + animacja przemiany jak ewolucja w Pokémonach `#ocena` `#interfejs`

**Skąd:** ocena właściciela (23.12.2026): „grafika mega na plus; nie podoba mi się tylko ten świecący wybór nagrody po pokonaniu bossa. Tło powinno być ascetyczno-minimalne, w mroczniejszej wersji naszego motywu, ale za to z animacją osiągnięcia ulepszenia przedmiotu, jakby animacja ewolucji w Pokémonach z poświatą dookoła.”

**Ekran wyboru (ascetycznie):** tło prawie czarne (dim 94%), płaskie ciemne karty bez tła-pyłu, narożników i wewnętrznych linii; kamienna ramka (`UI_PALETTE.edge`), barwa rzadkości tylko w 3-pikselowym pasku u góry karty, w napisach (etykieta, podtytuł, stopka, kropki) i w ramce pod myszą / padem; bez tabliczki pod nazwą i płytki wstążki, rozdzielacze to cienkie linie. Nagłówek, legenda i układ bez zmian (krok 218).

**Animacja przemiany (`effects/ItemEvolveSequence.ts`, `REWARD_SCREEN.evolve`):** po wybraniu karty **przemiany** (3. kopia) karty gasną, ekran robi się czarny, a stara ikona (×8) staje się białą sylwetką z jasnobłękitną poświatą (koncentryczne dyski ADD, barwa jak obwódka przemiany w HUD-zie). Sylwetka zmienia się ze starej w nową coraz szybciej (420 → 85 ms, 9 zmian, z tykaniem), potem biały błysk, nowa ikona w barwach (bez iskier, krok 218b), dwa pierścienie rozchodzące się od ikony, napisy „PRZEMIANA”, nowa nazwa i opis efektu. Trwa ok. 4 s; kliknięcie albo klawisz po 0,7 s pomija resztę. „Mniej błysków” zastępuje migotanie i błysk powolnym przenikaniem ikon (1,1 s). Pozostałe karty (nowy przedmiot, rozwój, relikwia) dalej tylko gasną na 0,18 s — animacja jest wyłącznie dla przemiany; na życzenie można dodać lżejszą wersję dla kolejnej kopii.

**Weryfikacja:** `npm run build` zielony; Chromium: karty (`12-…`) i klatki animacji (`13-…`) w `screens/krok214-ekran-nagrody/`, wybór przemiany wywołuje `onPick` z właściwym przedmiotem po animacji, 0 błędów w konsoli; smoke przed wdrożeniem.


## Krok 222 (laboratorium, gałąź `lab`): Zatopiona cysterna — podwodny biom po porażce w próbie wody, etap 1 `#zatopiona-cysterna` `#ocena`

**Skąd:** Wicio dał pełną swobodę: po NIEUDANEJ próbie Zalewanej komnaty (wpadnięcie do wody) ekipa trafia do podwodnego biomu; motyw — przetrwać na zalanym piętrze i znaleźć wyrwę w suficie, która prowadzi z powrotem na piętro, **zostawione w takim stanie, w jakim było**. Projekt (1 strona, pytania do Wicia, kolejne etapy): `/mnt/project-files/projekty/podwodny-biom/podwodny-biom.md`.

**Pętla (etap 1, grywalny szkielet):**
- Porażka w wodzie → kara jak dotąd (zostaje 25 HP), po 0,9 s „TONIESZ!” ekran ciemnieje i ekipa spada do cysterny (`FloodSite` woła `onSink`; wynik porażki bez nagrody zostaje bez zmian).
- **Cysterna** to osobna scena `UnderwaterScene` na planie z generatora piętra (rozmiar jak piętro 2; blok schodów jest wyrwą w stropie, start jak start piętra, więc wyrwa jest zawsze daleko). Oprawa tymczasowa: kafle ruin, turkusowy filtr (mnożenie), dwie warstwy kaustyk, światło wokół bohaterów, bąbelki — własny arkusz kafli to etap 3.
- **Tlen** (16 s płynięcia): opada w wodzie, w **bańce powietrza** rośnie 5× szybciej; pusty = utonięcie (4 HP co 0,9 s, z pominięciem tarcz). Bańki stoją co ok. 38 kafli drogi do wyrwy, jedna tuż przed wyrwą, jedna w sali startowej, część w salach bocznych — test pilnuje, by najdłuższy odcinek bez powietrza mieścił się w 60% zapasu tlenu.
- **Prądy** (3 strefy na drodze; smugi miętowe z prądem, pomarańczowe pod prąd, 75 px/s), **meduzy** (po torach, sinusoida, 5 HP i odrzut; poza salą startową, do 8), **skrzynie z wraków** (2 największe sale boczne, złoto 35 + 10/piętro).
- **Wyrwa:** jasny dysk z promieniami; na minimapie pojawia się dopiero po odkryciu. Dotknięta przez kogokolwiek z żywych → wszyscy wypływają (0,9 s).
- Pod wodą **nie walczysz** (atak, strzał, R i E wyłączone — zostaje płynięcie i dash); wrogowie wodni i obrona to etap 2. Brak pauzy w tej scenie (do dopisania).
- **Stan piętra zostaje:** scena piętra jest tylko uśpiona (`scene.sleep`), po powrocie `wake`; `PauseClock.mark/skipSince` wycina czas nurkowania z osi czasu gry (nic nie „wygasa”: odnowienia, zamachy). Test w przeglądarce: liczba wrogów, złoto i przedmioty przed i po są identyczne; bohaterowie wynurzają się w środku osuszonej komnaty (w otworze), komnata jest otwarta. HP z cysterny wraca na piętro, złoto ze skrzyń dolicza się do runu; poległy pod wodą wraca jako powalony (partner wskrzesza), a gdy polegną wszyscy — normalny ekran śmierci piętra.
- **Co-op:** obaj lecą razem (urządzenia jak na piętrze), każdy ma własny pasek tlenu (P2 cieńszy pod P1), smycz i wspólna kamera; bot-partner płynie za graczem (`BotPartnerInput`).
- HUD czyta stan z aktualnej sceny (`HudScene.useSource`), pole `oxygen` w `HudData` rysuje pasek „TLEN” u góry pośrodku.

**Pliki:** `systems/Underwater.ts` (czysta logika: plan, tlen, prąd, meduzy), `config/underwaterConfig.ts` (liczby i wygląd), `core/underwaterTypes.ts`, `scenes/UnderwaterScene.ts`, hak w `GameScene.diveUnderwater/surfaceFromDive`, `FloodSite.onSink/rescue`, `PauseClock.mark/skipSince`, `?flooded=1` (`startOverrides`, run testowy). Wpis w `public/lab.html`.

**Testy:** `tests/systems/underwater.test.ts` (plan deterministyczny, droga start → wyrwa na 40 seedach, bańki dają tlen na całej drodze na 60 seedach, meduzy i skrzynie na podłodze i z dala od lądowania, tlen: opadanie/napełnianie/utonięcie, prąd, bańki); `npm run build` zielony.
**Weryfikacja w przeglądarce (Chromium):** `?flooded=1` (solo i z botem), prawdziwa droga `?flood=1` (ołtarz → woda → zejście z płyt → cysterna → wyrwa → powrót), utonięcie wszystkich → ekran śmierci; 0 błędów w konsoli. Zrzuty: `screens/krok218-podwodny-biom/`.

**Czeka na ocenę** `#ocena`: czy tlen 16 s i odstęp baniek jest trafiony, czy bez broni pod wodą to dobry kierunek (pytanie do Wicia w dokumencie), wygląd (kaustyki, kolory), czy kara 25 HP także na dnie ma zostać. Backlog: pauza w cysternie, wrogowie wodni, własny arkusz kafli, dźwięk pod wodą, ciśnienie, wersja dla Aktu II.


## Krok 223 (laboratorium, gałąź `lab`): cysterna po uwagach Wicia — kara to sam spadek, komnata wyboru z pięcioma przedmiotami `#zatopiona-cysterna` `#decyzja`

**Skąd:** uwaga właściciela (21.12.2026): „kara za nieudaną próbę będzie spadek na to piętro i dopiero tam niech postacie zaczną tracić życie. A na koniec z obu tych biomów będzie komnata z pięcioma przedmiotami, każdy z graczy bierze jeden”.

- **Kara zmieniona (tylko Zalewana komnata):** porażka w wodzie nie zostawia już 25 HP, kara to sam spadek do cysterny. Życie bohaterowie tracą dopiero tam: meduza 12 HP (było 5), duszenie 8 HP co 0,9 s (było 4). Pozostałe zabójcze próby bez zmian (reguła 4 kategorii: 25 HP). Bohaterowie schodzą z pełnym HP, w cysternie HP nie wraca.
- **Komnata wyboru (współdzielony składnik, nazwa `ChoiceVaultSite`):** `world/ChoiceVaultSite.ts` (rysunek, zasięg, [E]), `systems/ChoiceVault.ts` (czysta logika: `pickVaultItems` — 5 różnych przedmiotów ważonych `weight`, `ChoiceVaultState` — kto wziął który piedestał, każdy bohater dokładnie jeden), `config/choiceVaultConfig.ts` (liczby i napisy). Pięć piedestałów z ikonami w rzędzie; [E] przy piedestale pokazuje nazwę i efekt, wzięty piedestał gaśnie (w co-opie z podpisem „wziął: P1”); gdy wszyscy żywi wzięli (solo: jeden), reszta przedmiotów rozwiewa się. Bot-partner sam bierze losowy wolny po 2,5 s. API: `new ChoiceVaultSite({ scene, center, party, pool, rng, grantItem, onDone?, isBot?, maxWidthPx? })`, `update(now, interactOf)`, `canTake` (flaga „można interakcję” w HUD).
- **Użycie w cysternie:** po wynurzeniu wyrwą bohaterowie lądują w osuszonej Zalewanej komnacie, a pod jej północnym murem stoi rząd piedestałów (pula = suma przedmiotów przydatnych obu bohaterom). Test `?flooded=1` (bez komnaty próby) stawia rząd nad miejscem startu piętra.
- Testy: `tests/systems/choiceVault.test.ts`; przeglądarka: solo (jeden przedmiot, koniec), z botem (P1 i bot po jednym, drugi raz nie da się wziąć, koniec), 0 błędów. Zrzuty: `screens/krok219-komnata-wyboru/`.
- **Czeka na ocenę** `#ocena`: czy 5 przedmiotów za samo przetrwanie cysterny to nie za dużo względem budżetu przedmiotów (krok 212), czy HP z cysterny ma w ogóle wracać (teraz tak, bez leczenia).

## Krok 224 (laboratorium, gałąź `lab`): POLEGŁEŚ na tle cysterny `#zatopiona-cysterna` `#ocena`

**Skąd:** uwaga Wicia (21.12.2026): „jak się topimy, niech napis POLEGŁEŚ pojawia się na biomie, na którym się utopiliśmy, a nie cofa nas do poprzedniego”.

- Utonięcie wszystkich nie zaciemnia już sceny podwodnej ani nie zatrzymuje jej po powrocie na piętro: `UnderwaterScene` zostaje na ekranie (bąbelki, kaustyki, pasek tlenu) jako tło zwykłego ekranu POLEGŁEŚ, a scena piętra budzi się pod nią (zasłonięta nieprzezroczystą kamerą cysterny) tylko po to, by przeprowadzić normalny koniec runu: wynik, tablica, R/C/M, pad, dotyk. Ekran śmierci HUD czyta przez scenę podwodną (`baseHud` niesie pole `death`).
- Bez zaciemnienia, bez fadeIn piętra, bez dźwięku wynurzenia i bez komnaty wyboru. Przed POLEGŁEŚ ekipa zostaje w kadrze 1,1 s (`UNDERWATER_CONFIG.defeat.holdMs`).
- R / C / M zatrzymują scenę podwodną (`awaitNewRun`); nowy run po śmierci w cysternie przełącza HUD z powrotem na `GameScene`.
- Ten sam wzorzec ma biom pułapek (PR #158, `climbFromVault`): scena biomu zamrożona i widoczna, piętro budzone pod spodem.
- Weryfikacja: `?flooded=1` i ręczne `diveUnderwater()` → zabicie → POLEGŁEŚ na tle cysterny → R → nowa wspinaczka z HUD piętra, 0 błędów.

## Krok 225 (laboratorium, gałąź `lab`): cysterna — radioaktywne ośmiornice i detale dna `#zatopiona-cysterna` `#ocena`

**Skąd:** uwaga Wicia (21.12.2026): „podwodny świat ok, dodaj większą szczegółowość i może jakieś macki czy radioaktywne ośmiornice łapiące nas i próbujące przyciągnąć do siebie”.

- **Ośmiornica** (`systems/Octopus.ts`, czysty automat `OctopusBrain`; liczby w `UNDERWATER_CONFIG.octopi`): w salach poza startową, nie bliżej niż 10 kafli od lądowiska i 5 od wyrwy, 1–3 na poziom. Fazy: spoczynek → **telegraf** 0,85 s (jedna macka wyciąga się ku ofierze, pulsujący czerwony znak na bohaterze i „!”; da się odpłynąć poza zasięg 150 px albo zrobić dash) → **chwyt** (przyciąga ku ciału coraz mocniej: 85 → 200 px/s w 1,3 s, więc samym płynięciem się nie ucieknie) → odpoczynek. **Dash zrywa uścisk** i ogłusza ją na 1,8 s; dociągnięty do ciała dostaje 14 obrażeń z odrzutem (bez krwi); po 3,2 s macka sama się męczy. Co-op: celuje w najbliższego, trzyma jednego bohatera naraz.
- **Detale dna** (`systems/UnderwaterDecor.ts` — czyste rozmieszczenie z seeda, `effects/UnderwaterArt.ts` — pikselowe tekstury z kodu): zmarszczki piasku, kamyki, koralowce (3 barwy), wachlarze, kołyszące się wodorosty, kości, zardzewiałe rury i beczki, muszle, glony i pąkle na licach murów. Duże rekwizyty stoją przy murach i omijają drogę do wyrwy, bańki, lądowisko, skrzynie i ośmiornice. Własny arkusz kafli cysterny wciąż do zrobienia (etap 3).
- Pułapka: dekoracje to osobne obrazy (nie Graphics), bo Graphics w WebGL przerysowuje wszystkie komendy co klatkę.
- Testy: `tests/systems/octopus.test.ts` (telegraf → chwyt, ucieczka w telegrafie, dash unika i zrywa, zmiażdżenie, zmęczenie, poległy, co-op, rozmieszczenie na 50 seedach, detale omijają drogę). Przeglądarka: telegraf, chwyt, zmiażdżenie, zerwanie dashem, 0 błędów.
- **Czeka na ocenę** `#ocena`: siła przyciągania i czas telegrafu, 14 obrażeń; bot-partner nie robi dasha z uścisku (dostaje zmiażdżenie).

## Krok 226 (laboratorium, gałąź `lab`): Komnaty Pułapek — piętro niżej po próbie ruchomych ścian, etap 1 `#komnaty-pulapek` `#ocena`

**Skąd:** prośba właściciela (21.12.2026): po zaliczeniu próby ruchomych ścian (zgniatacz) otwiera się pod ekipą klapa i zrzuca ją piętro niżej — tam większość ścian (albo losowa część) jest ruchoma, podłoga się kruszy, są ruchome piaski, a sale pełne zapadni i strzałek. Projekt (1 strona, pytania do Wicia, etapy): `/mnt/project-files/projekty/komnaty-pulapek/komnaty-pulapek.md`. Gałąź stoi na PR #157 (krok 218, cysterna) — używa tego samego mechanizmu wejścia i powrotu.

**Pętla:** koniec zgniatacza (ściany cofnięte, nagroda wypadła z ołtarza — także gdy kogoś zgnieciono, jak dotąd) → po 1,3 s pęka posadzka pod każdym bohaterem, otwiera się klapa (`effects/TrapdoorDropView.ts`), ekran ciemnieje i ekipa ląduje w Komnatach. Scena piętra tylko `sleep`/`wake` (jak cysterna): stan piętra (wrogowie, łupy, mapa) zostaje, `PauseClock.skipSince` wycina czas zejścia. Cel: **drabina** w ostatniej sali (blok schodów z generatora piętra; na minimapie po odkryciu). Po wspięciu ekipa staje obok ołtarza (`CrusherSite.surfacePoint`), HP i złoto ze skrzyń wracają na piętro, poległy w komnatach wraca jako powalony, gdy polegną wszyscy — normalny ekran śmierci. Pod ziemią brak walki (atak, strzał, R, E wyłączone) i brak wrogów; zostaje chód i dash.

**Pułapki** (wszystkie z telegrafem, bez krwi; każda sala poza startową dostaje 2, bliżej drabiny 3; liczby w `config/trapVaultConfig.ts`):
- **Ruchome ściany:** odcinki muru 2–4 kafle, głębokość 1–3, cykl 4,65 s (spoczynek, zapowiedź 0,8 s z czerwonym pasem i drżeniem, wysunięcie, trzymanie, cofanie). W 40% sal „większość ścian” (95% boków), w reszcie losowa część (45%). Ściana odpycha (6 obrażeń raz na wysunięcie), a gdy za plecami jest mur — zgniata (20 i przeniesienie na wolny kafel). Odcinki nie zasłaniają wejść; plan sprawdza BFS-em, że przy pełnym wysunięciu **wszystkich** ścian da się dojść do drabiny i do każdej skrzyni (inaczej zdejmuje ostatnie).
- **Kruszące się płyty:** pola 3–4×3–4 jasnych płyt z rysami; nadepnięta pęka (0,65 s), pęknięcie przeskakuje na sąsiadki po 0,42 s, po 1,25 s płyta znika na stałe. Wpadnięcie = 10 obrażeń i powrót na ostatni pewny kafel. Droga przez salę (najkrótsza trasa start → drabina) nigdy nie jest krucha; na kruchych polach leżą skrzynie ze złotem (3 na mapę).
- **Ruchome piaski:** wiry 2–3 kafle promienia: spowolnienie 50% i wciąganie do środka (46 px/s, mocniej w głębi); dash z nich wyrywa.
- **Zapadnie:** pas desek 2–3 kafle w poprzek drogi, przez całą szerokość sali; nadepnięta płyta drży 0,45 s, otwiera się na 1,8 s, potem się zamyka. Kto stoi — 12 obrażeń i powrót. Test (`trapVault.test.ts`) dowodzi, że bohater idący 175 px/s (najwolniejszy) przebiega pas bez upadku — „nie zatrzymuj się”.
- **Strzałki:** strzelnice w murze, linia strzału błyska 0,65 s, potem leci strzałka 330 px/s (9 obrażeń, raz na cykl); cykl 2,6 s z przesunięciem losowym.

**Pliki:** `systems/TrapVault.ts` (czysto: plan sal, ściany `pistonState`/`resolvePiston`, automaty `CrumbleField`/`TrapdoorField`, `dartState`, `sandPullAt`, `nearestSafeTile`), `config/trapVaultConfig.ts`, `core/trapVaultTypes.ts`, `scenes/TrapVaultScene.ts`, `effects/TrapdoorDropView.ts`; haki: `CrusherSite.onSurvived`, `GameScene.beginTrapDrop/dropToTrapVault/climbFromVault`. Kafle biomu piętra z ciepłą nakładką lochu — własny arkusz to etap 2. **Testy:** `tests/systems/trapVault.test.ts` (17: determinizm, droga do drabiny, start i okolica drabiny bez pułapek, kruche płyty poza drogą, przejście po pełnym wysunięciu ścian i do skrzyń, wszystkie rodzaje występują, cykle ścian/płyt/zapadni/strzałek, odpychanie i zgniatanie, piasek, bezpieczne miejsce). `?trapvault=1` zrzuca od razu (run testowy), `?crusher=1` to prawdziwa droga.

**Weryfikacja:** `npm run build` zielony (typy, testy, build). Chromium (Vite dev, `?floor=3&seed=4&trapvault=1`): zapadnia (stanie = 12 obrażeń i przeniesienie), kruche płyty (po 2,6 s dziura, 11 obrażeń), ściana (zgniecenie 20 i przeniesienie), drabina → piętro bez zmian (6 wrogów przed i po, złoto +45 ze skrzyni, scena komnat wyłączona). Prawdziwa droga `?floor=2&seed=7&crusher=1`: [E] przy ołtarzu → po ~12,5 s klapa i komnaty → drabina → bohater przy ołtarzu, ołtarz w stanie „zrobiony”. Zrzuty: `screens/krok219-komnaty-pulapek/`. Nie sprawdzano: co-opu i bota w komnatach (te same wejścia co cysterna; bot nie omija pułapek), telefonu/pada (ruch jak na piętrze), `npm run smoke`.

**Uzupełnienie (21.12.2026, uwaga właściciela „na koniec z obu biomów komnata z pięcioma przedmiotami”):** po wspięciu drabiną ekipa staje w pokoju ołtarza, a pod jego północnym murem stoi rząd pięciu piedestałów — współdzielona `ChoiceVaultSite` z kroku 219 (wątek cysterny; ten sam komponent, nie druga kopia): każdy bohater bierze jeden przedmiot przez [E] (solo jeden, co-op po jednym, bot sam po chwili), reszta znika. Pula to suma przydatnych obu bohaterom, nagroda tylko po wspięciu (`outcome 'climbed'`), nie po śmierci. Rząd: `CrusherSite.vaultRow()`. Pułapki zostają groźne — życie tracą w komnatach (zgodnie z uwagą; kara „spadek zamiast 25 HP” dotyczy cysterny). Numer kroku 220, bo wątek cysterny zajął 219.

**Poprawka (21.12.2026, uwaga właściciela „napis POLEGŁEŚ ma się pokazać na biomie, a nie cofać nas na poprzednie piętro”):** porażka w Komnatach Pułapek nie zaciemnia już ekranu ani nie pokazuje piętra. `TrapVaultScene.beginLost` czeka 1,1 s i oddaje `defeat`, a `GameScene.climbFromVault` przy porażce **nie zatrzymuje** sceny komnat: ta zostaje zamrożona i widoczna (po `finish` jej `update` nie rysuje), piętro budzi się ukryte (`scene.setVisible(false)`) tylko po to, by poprowadzić zwykły ekran śmierci (R/C/M, tablica), a HUD czyta jego dane. Przy zamknięciu sceny piętra (R, C, M) scena komnat jest zatrzymywana w `SHUTDOWN`. Test: bohater z 1 HP na zapadni, po 3,5 s POLEGŁEŚ na tle ścian komnat, R startuje nowy run bez zawieszonej sceny komnat.

**Szlif graficzny i życie w komnatach (21.12.2026, uwaga właściciela po teście: „pomysł super, wykonanie do gruntownego szlifowania graficznego; dodaj przeszkody typu wystająca cegła/filar i mobki do zagęszczenia atmosfery”):**
- **Własne kafle:** nowy biom generatora `sand_vault` (`python tools/tower_ruins_tiles.py --biome sand_vault`, paleta `piasek_pulapek`): złoto-ochrowa podłoga i brunatno-ceglaste mury z ciepłym cieniem zamiast szarego piaskowca ruin z filtrem; ten sam układ kafli co ruiny (wystrój `dressFloor` z biomu 1), arkusz `SAND_VAULT_TILESET_ASSET` ładowany w `BootScene` obok biomów. Walidacja czytelności generatora przechodzi. Nakładka MULTIPLY rozjaśniona (`0xd8c4a4`), piaski ciemniejsze (czytelne na złotej podłodze).
- **Przeszkody** (`placeObstacles` w `systems/TrapVault.ts`, `TRAP_VAULT_CONFIG.obstacles`): filary w głębi sal (1 na ~22 kafle, najwyżej 3, margines 1 kafla od murów, nie przy sąsiednich przeszkodach i pułapkach) i wystające cegły przy murze (szansa 55% na salę). Są prawdziwym murem w mapie planu (`plan.floor`), więc kolizja, linia wzroku strzałek i mobków, bot i minimapa działają same, a rysuje je zwykły renderer murów. Nie stoją na drodze start→drabina, na pułapkach, skrzyniach, w zasięgu piasków ani na pasach strzałek, w 3 kaflach od startu i drabiny; każda jest sprawdzana BFS-em (start łączy się z drabiną i skrzyniami także przy pełnym wysunięciu ścian).
- **Mobki** (`systems/VaultCreatures.ts`, `config/trapVaultConfig.ts` → `creatures`, sprite'y z map znaków `effects/VaultCreatureArt.ts`, rysunek i trafienia w `TrapVaultScene`): 1–2 na salę poza startową, najwyżej 12. **Skorpion** (błądzi przy gnieździe; gdy zobaczy bohatera na ≤105 px, zapowiedź 0,6 s: ogon w górę, czerwony błysk i pas skoku na podłodze; skok ok. 75 px, 8 obrażeń; po chybionym skoku w mur/filar ogłuszony 2,2 s — gwiazdki). **Strażnik** (ożywiony szkielet, człapie za bohaterem wolniej od niego; z bliska zamach kością 0,7 s z czerwonym kołem trafienia, cios 12 obrażeń, odpoczynek 1,3 s). Samo dotknięcie nie rani, tylko telegrafowany cios; bez krwi; **nie da się ich zabić** (w komnatach nie ma walki) — filary służą do wykorzystania (skok w mur ogłusza).
- **Testy:** `tests/systems/vaultCreatures.test.ts` (8: przeszkody tylko jako mur z otwartą drogą w 60 mapach, rozstawienie mobków, automat skorpiona i strażnika). Przeglądarka (`?hero=barbarian&floor=3&seed=4&trapvault=1`): skorpion telegraph → strike → stunned po uderzeniu w mur, strażnik telegraph → strike → recover z obrażeniami; prawdziwa droga `?floor=2&seed=7&crusher=1` działa jak wcześniej. Zrzuty: `screens/krok220-komnaty-pulapek/11…14`.
- **Do oceny Wicia:** czy mobki mają dać się zabijać (teraz tylko ominąć / ogłuszyć), ich liczba, wygląd strażnika; kolejne przeszkody (gruz z kruszącymi się blokami, kolumny z pochodniami), animowane sprite'y z generatora w `tools/` zamiast map znaków.

**Czeka na ocenę** `#ocena`: czy pułapki mają zabijać (teraz tak) czy zostawiać minimum HP, czy komnaty po drabinie mają być jednorazowe, tempo i czytelność telegrafów, gęstość pułapek (2–3 na salę). Backlog: pauza w komnatach, wspólna klasa bazowa scen cysterny i komnat (dziś ~120 linii powielone), własny arkusz kafli i dźwięk (zgrzyt ścian, sypanie piasku), wrogowie i pułapki łączone, odnogi z nagrodą, wersja dla Aktu II, wirtualne wyjście dla bota (omijanie pułapek).

## Krok 227 (laboratorium, gałąź `lab`): telefon — naprawy dotyku i tryb arcade `#sterowanie` `#decyzja` `#ocena`

**Skąd (23.12.2026):** właściciel: „sterowanie w mobilce to temat który przekreśla tą grę w obecnym stanie”. Testy w emulacji telefonu pokazały, że część winy to błędy: gałka ATAK/PPM miała środek w środku przycisku (dotyk kilka mm obok z drgnięciem = ręczne celowanie w stronę kciuka, SALWA strzelała od razu w bok, łucznik nie włączał ostrzału), obrót do pionu nie pauzował (życie 120 → 1 w 6 s), ZRYW bez ruchu leciał we wroga, samocel wybierał wrogów za ścianą. Decyzja właściciela z karty: „Naprawy i tryb arcade”.

**Naprawy:** przeciągnięcie przycisku ataku liczone od miejsca dotknięcia z progiem 18 px CSS (`dragDirection`), stuknięcie = krótko i bez przekroczenia progu; szybkie machnięcie strzela w jego stronę; obrót do pionu pauzuje grę (sceny cysterny i komnat zatrzymują się i wznawiają); ZRYW bez gałki od najbliższego wroga (`escapeDirection`, przy ścianie w bok); samocel tylko na widocznych (`canSee` w kontekście wejścia); sceny prób pod piętrem mają na telefonie gałkę i ZRYW (wcześniej nie miały żadnego sterowania); teksty pod dotyk (karty bohaterów, nagroda, pomoc w menu, puste sloty); strefa gałki ruchu liczona w px CSS.

**Tryb arcade (domyślny na telefonie):** `systems/arcadeAttack.ts` wybiera cel (najbliższy widoczny, trzymany z histerezą) i decyduje o ataku: barbarzyńca tnie tylko w zasięgu miecza (pudło zbija Passę), kule od 220 px, strzały od 250 px; bez wroga w zasięgu rozbija urny, skrzynie i kokony skarbu obok (bez purchawek i kokonów pająków, bo te szkodzą). Na ekranie ZRYW (duży), STRZAŁ / WYRWA / SALWA i ultimate, wokół celu złoty pierścień (`effects/FocusRing.ts`). Cofa to dla telefonu zasadę z kroku 141 „bez auto-ataku”. Telefon ma osobną tablicę wyników, więc łatwiejsze sterowanie nie miesza się z PC. Dawny układ: pauza → Sterowanie → „Atak: RĘCZNY” (zapamiętane w przeglądarce).

**Testy:** `tests/systems/arcadeAttack.test.ts` oraz nowe przypadki w `touchAim`, `touchLayout`, `pauseMenu`, `inputHints`, `TouchState`; `npm run build` zielony (3649 testów przed ostatnią poprawką napisów). **Weryfikacja:** Chromium z emulacją dotyku 915×412: bez dotykania ataku wszyscy trzej bohaterowie zabijają wrogów w pokoju, dotyk obok środka STRZAŁU/ATAKU z drgnięciem nie celuje ręcznie, łucznik w trybie ręcznym włącza ostrzał mimo drgnięcia, obrót zatrzymuje piętro i sceny prób, przełącznik w pauzie działa. Nie sprawdzono na prawdziwym telefonie.

**Czeka na ocenę** `#ocena`: wygoda pod kciukami, czy tryb arcade nie jest za łatwy, czy łucznik (chód ×0,8 przy ostrzale) nie jest za wolny, gdy strzela sam, zasięgi automatycznego ataku. Dalej z planu: czytelność menu i kart (etap 2), porządki co-opu (etap 3).

## Krok 228 (laboratorium, gałąź `lab`): telefon — guziki z ikonami `#sterowanie` `#grafika` `#ocena`

**Skąd (23.12.2026):** właściciel po kroku 227: „jest bomba możesz zaprojektować guziki do wersji mobilnej? same napisy są słabe.” (Krój pisma zmienia osobny wątek.)

**Co powstało:** guziki w stylu automatu z lat 80 — pikselowa czasza z odblaskiem w metalowym pierścieniu, przy wciśnięciu „wpada” o piksel. Na nich ikony 24×24 z generatora `tools/touch_icons.py` (arkusz `public/assets/ui/touch_icons.png`): miecz / kule / łuk, pocisk / Wyrwa / trzy strzały, szewrony zrywu, płomień / gwiazda / totem, dłoń „użyj” (zamiast „E”). Ataki w barwie klasy, zryw niebieski, ultimate czerwony z łukiem ładowania na pierścieniu, gotowy — złoty i mruga. Łucznik z włączonym ostrzałem ma łuk ze strzałką w kółku. Gałka ruchu to teraz czerwona kulka joysticka w metalowym gnieździe. Przycisk „PAUZA” bez zmian (decyzja z kroku 140).

**Technicznie:** `mobile/arcadeSprites.ts` rysuje guziki piksel po pikselu do małych płócien (w pamięci), `TouchOverlay` powiększa je bez wygładzania w pikselach urządzenia; barwy i rozmiar piksela w `TOUCH_ARCADE_STYLE`, przypisanie ikon w `TOUCH_ICONS`. Układ i strefy dotyku bez zmian. Usunięte: napisy na guzikach i `fitLabelUnit`. Nazwy (`TOUCH_LABELS`) zostają w podpowiedziach tekstowych.

**Testy i weryfikacja:** `npm run build` zielony (3650 testów, w tym nowy `tests/config/touchIcons.test.ts`); Chromium z emulacją telefonu 915×412: trzej bohaterowie, brak błędów na stronie. Nie sprawdzono na prawdziwym telefonie.

**Czeka na ocenę** `#ocena`: czy ikony są czytelne pod kciukiem, barwy, wielkość ikony w guziku.

## Krok 229 (laboratorium, gałąź `lab`): przemiana jako podgląd na karcie nagrody `#ocena` `#interfejs`

**Skąd (24.12.2026):** właściciel po kroku 219: „ta ewolucja powinna być jako element karty, tam wirować i ewoluować jako podgląd. Ten obecny pokemonowy styl nie pasuje jednak.”

**Co powstało:** karta przemiany zamiast nieruchomej ikony ma w cokole pętlę: stara forma stoi, rozpędza się w obrocie wokół pionowej osi, na „kancie” podmienia się w nową, wyhamowuje, po chwili przenika z powrotem. Wokół ikony przygaszona poświata w barwie karty i jeden cienki pierścień przy podmianie. Po wybraniu karty: reszta gaśnie, ostatni szybszy obrót, nowa forma zostaje i wraca gra (ok. 1,8 s). Pełnoekranowa animacja z kroku 219 usunięta.

**Technicznie:** czysta funkcja czasu `systems/EvolvePreview.ts`, rysowanie `effects/CardEvolvePreview.ts`, liczby w `REWARD_SCREEN.preview` i `previewLook`. „Mniej błysków”: bez obrotu i pierścienia, samo przenikanie.

**Testy i weryfikacja:** `tests/systems/evolvePreview.test.ts`; Chromium z ręcznym krokowaniem zegara (pętla i wybór karty, 0 błędów). Nie sprawdzono na telefonie ani w co-opie (te same ścieżki).

**Czeka na ocenę** `#ocena`: tempo obrotu, siła poświaty, długość zatrzymania po wyborze.

## Krok 230 (laboratorium, gałąź `lab`): czcionka gry na lata 80 `#grafika` `#interfejs` `#ocena`

**Skąd (24.12.2026):** właściciel: „czcionka której używamy jako naszej głównej musi zostać zmieniona na jakąś wersję pasującą do lat 80”.

**Kandydaci** (porównanie na prawdziwych ekranach: `screens/krok230-czcionka/`): **A „Automat”** (Press Start 2P, salony gier) — wybrany i wdrożony; B „Terminal” (VT323); C „Synth” (Audiowide). A ma najgrubsze kreski i najlepiej czyta się w drobnym rozmiarze; B zlewa W z M i Z z 2; C jest cienki.

**Jak:** gra dalej nie ładuje pliku fontu. `tools/pixel_font.py <automat|terminal|synth> <katalog z .woff>` przerabia font (paczka `@fontsource/…`, SIL OFL 1.1) na siatkę pikseli w `core/pixelFontData.ts`; `core/pixelFont.ts` dokłada polskie akcenty nad pełną literą (ogonek pod nią) i ręczne symbole (strzałki, gwiazdki…). Obrys, cień i rampa bez zmian, więc nowy krój działa od razu na PC i telefonie. Zmiana kroju na B albo C to jedno polecenie. Licencja: `public/licenses/OFL-PressStart2P.txt`.

**Układ:** wersalik ma nadal 7 pikseli, litery są ok. 15% szersze — odstęp liter zmniejszony do 1 piksela fontu (`extraGapFraction: 0`), szersze panele menu głównego i karty wyboru bohatera, łamanie długich komunikatów u góry ekranu. Bez zmian: logo TOP DOWN i napisy POLEGŁEŚ / ZWYCIĘSTWO (osobne litery w `core/pixelArt.ts`) oraz okienka HTML (imię, „Napisz do autora”, F9).

**Czeka na ocenę** `#ocena`: wybór kroju (A / B / C).

## Krok 231 (laboratorium, gałąź `lab`): telefon — suwak AUTO osobno dla każdej postaci `#sterowanie` `#decyzja` `#ocena`

**Skąd (24.12.2026):** właściciel po kroku 228: „Może dodać każdej postaci na mobilce suwak do włącz/wyłącz auto attack? Wydaje się to rozsądne i wygodne gdy ktoś będzie chciał chwilkę zagrać siedząc w tramwaju.”

**Co powstało:** suwak „AUTO” na ekranie gry, pod przyciskiem PAUZA. Włączony: atak leci sam (tryb arcade, domyślnie jak dotąd). Wyłączony: wraca duży guzik ataku, od razu w trakcie walki; ruch lewą gałką się nie przerywa. Wybór jest pamiętany osobno dla każdej postaci (`tower-crawler.touch-attack.v2`, lista postaci z atakiem ręcznym; dawne wspólne „ręczny” przechodzi na wszystkie). Pozycja w pauzie → Sterowanie przełącza tę samą rzecz dla bieżącej postaci, karta bohatera pokazuje jej ustawienie. Na małym telefonie suwak stoi tuż nad umiejętnością, więc narysowane kółko ma pierwszeństwo przed suwakiem (kciuk w walce go nie przełączy). Przy okazji teksty pomocy mówią o guzikach z ikonami.

**Kod:** `systems/attackModePrefs.ts` (czysta logika), `input/attackMode.ts`, `PlayerInputContext.hero`, `TouchScene` (rysunek i dotyk), `TOUCH_BUTTONS.autoSwitch`.

**Testy i weryfikacja:** nowy `tests/systems/attackModePrefs.test.ts`, `npm run build` zielony; Chromium z emulacją dotyku 915×412, 667×375 i 1280×800: stuknięcie w suwak przełącza, po przeładowaniu łucznik ma AUTO, a barbarzyńca pamięta ręczny, pauza obok działa. Nie sprawdzono na prawdziwym telefonie.

**Czeka na ocenę** `#ocena`: miejsce suwaka pod kciukiem, czy napis „AUTO” wystarcza.

## Krok 232 (laboratorium, gałąź `lab`): wystrój Zatopionej cysterny i Komnat Pułapek `#wystroj-biomow` `#zatopiona-cysterna` `#komnaty-pulapek` `#grafika` `#ocena`

**Skąd (24.12.2026, w nocy):** właściciel: „chciałbym żebyś dodał przez noc dodatkowe przedmioty do uatrakcyjnienia wnętrz biomu podwodnego I pustynnego. Niech Cię poniesie fantazja twórcza.”

**Co powstało.** Wszystko jest samym wyglądem: bez kolizji, bez wpływu na rozgrywkę, z seeda poziomu.
- **Cysterna — co zatopiło się razem z wieżą:** obalony posąg (wizytówka, prawie na każdym poziomie), łódź, wrak auta ze świecącą lampą, pianino z bąblami, dzwon, kotwica, przewrócona kolumna, automat z napojami, latarnia uliczna, telewizory, nurek w mosiężnym hełmie, amfory, koralowe „mózgi”, ukwiały, muszle z perłą otwierające się, gdy ktoś podpłynie, opona, łańcuchy na murach, rozgwiazdy, jeżowce, gumowe kaczki; żywe: ławice ryb (rozpierzchają się), kraby; z góry promienie światła i co kilkanaście sekund cień wielkiej ryby.
- **Komnaty Pułapek — krypta:** szkielet olbrzymiego węża zasypany piaskiem, kamienna dłoń z zieloną kulą, sarkofagi (jeden uchylony, ze świecącymi oczami), posągi szakali i kotów, obeliski, urny i dzbany kanopskie, dywany, obóz poprzedniego śmiałka z lampą, kosze z ogniem, malowidła, chorągwie, korzenie i strużki piasku sypiące się z murów; filary z kolizją dostały posągi (góra blednie, gdy stoi się za nimi); żywe: skarabeusze i węże uciekające przed bohaterem; z góry słupy światła.

**Decyzje.** Rzeczy omijają pułapki, linie strzałek, skrzynie, start, wyjście, bańki powietrza i ośmiornice; stojące trzymają się murów, żeby nie udawały przeszkód; wysokie przy północnym murze mają za sobą dość ściany. Pod turkusową nakładką cysterny rzeczy dostają lekką rozjaśnioną kopię (inaczej ginęły).

**Kod:** `tools/biome_props.py` → `public/assets/sprites/biomes/{uw,vault}-props.{png,json}`; `config/biomePropsConfig.ts`, `systems/BiomeProps.ts` (rozmieszczenie), `systems/FishSchool.ts`, `systems/VaultPropSpace.ts`, `effects/BiomePropsView.ts`; sceny `UnderwaterScene`, `TrapVaultScene`.

**Wydajność:** jeden atlas na biom, rzeczy poza kadrem są niewidoczne, na niskiej jakości bez promieni i z połową stworków. Pomiar na emulowanym Pixel 7 (procesor ×4 wolniejszy, bez GPU): praca gry w klatce +1 do +1,4 ms w cysternie i +0,6 do +1 ms w krypcie, liczba klatek bez zmian. Nie sprawdzono na prawdziwym telefonie.

**Testy i weryfikacja:** nowe `tests/systems/biomeProps.test.ts`, `tests/systems/fishSchool.test.ts`, `tests/assets/biomeProps.test.ts`; `npm run build` zielony (3686 testów w chwili kroku), smoke 3 piętra trzema bohaterami bez błędów, obie sceny w Chromium bez błędów konsoli.

**Czeka na ocenę** `#ocena`: gęstość (czy nie za dużo), które rzeczy wyrzucić albo powtórzyć, czy kosze z ogniem nie mylą się z pułapkami.

## Krok 233 (laboratorium, gałąź `lab`): płynność na telefonie i w co-opie `#wydajnosc` `#ocena`

**Skąd (24.12.2026):** właściciel: „Mobilka działa lepiej. Może tak zostać chociaż gra lekko przycina - możesz sprawdzić optymalizację pod telefony i coopy.”

**Co znalazł pomiar** (liczniki operacji graficznych w Chromium, emulacja Pixel 7 i co-op na PC):
- warstwa sterowania dotykowego to płótno na cały ekran — czyszczone i rysowane od nowa w każdej klatce (ok. 2,1 mln pikseli);
- każde światło w mroku było osobnym przejściem karty graficznej (telefon 18–56 przełączeń bufora na klatkę, co-op 51–84);
- z płomieniami na posadzce karta w każdej klatce kasowała i tworzyła bufor od nowa (mrok i ogień mają różne rozmiary);
- odkryta minimapa to ok. 3000 prostokątów liczonych co klatkę — im dalej na piętrze, tym wolniej;
- komnata próby była rysowana także wtedy, gdy leżała daleko poza kadrem.

**Zmiany (wygląd bez zmian):**
- `TouchOverlay`: przerysowuje tylko po zmianie i czyści tylko miejsca zajęte poprzednio (`systems/paintOps.ts`);
- `LightingOverlay`, `LightTrialView`: wszystkie światła jednym wycięciem (`beginDraw` / `endDraw`);
- `effects/CaptureTargets.ts` + `systems/SizePool.ts`: trwały bufor dla każdego rozmiaru warstwy (podmienia `beginCapture`/`endCapture` Phasera 3.90 — przy zmianie wersji Phasera sprawdzić);
- `ui/MinimapTiles.ts`: odkryte kafle jako jeden obrazek, przerysowywany po zmianie;
- `effects/OffscreenCull.ts` + `systems/viewCull.ts`: komnata próby poza kadrem nie jest rysowana (logika działa);
- puste warstwy ognia ukryte; napisy HUD nie przeliczają się, gdy nic się nie zmieniło.

**Liczby przed → po** (na klatkę, piętra 1 / 4 / 7):
- telefon: przełączenia bufora 18 / 56 / 21 → 9 / 21 / 9; tworzone bufory na piętrze 4: 1,4 → 0; czyszczone piksele warstwy dotyku 2,14 mln → ok. 20 tys.;
- co-op (PC, jakość Wysoka): przełączenia bufora 51 / 84 / 65 → 25 / 45 / 25; na Niskiej 9;
- minimapa w pełni odkryta: 19 277 poleceń rysowania → 77.
- `npm run perf` (piętro 7, bez GPU, więc tylko porównanie): PC 20,6 → 25,3 i w nawale 17,4 → 21 FPS, co-op 17,9 → 22,1, telefon (CPU ×4) 15,6 → 22,2 i w nawale 17,6 → 21,1. Praca samej logiki w klatce na telefonie prawie bez zmian (p50 ok. 10–12 ms).

**Czego emulacja nie mierzy:** prawdziwej karty graficznej telefonu, ekranów 90/120 Hz, grzania i dławienia po kilku minutach, baterii. Na telefonie: `?perf=1` pokazuje licznik w rogu.

**Testy i weryfikacja:** nowe `tests/systems/{SizePool,paintOps,viewCull}.test.ts`; `npm run build` zielony; `npm run smoke` solo i `--coop` (piętra 1–6, 1 seed) bez błędów; zrzuty z emulacji dotyku: gałka, przyciski po puszczeniu, plamy ognia, minimapa, komnata próby.

**Czeka na ocenę** `#ocena`: czy na prawdziwym telefonie przycina mniej. Backlog, gdyby nadal przycinało: poświata pochodni na PC w co-opie (Wysoka) to reszta przełączeń bufora — można obniżyć automat w co-opie; ramki i paski HUD rysowane co klatkę (ok. 600 prostokątów).

## Krok 234 (laboratorium, gałąź `lab`): podwodny poziom to zatopione toalety biurowca `#zatopiona-cysterna` `#wystroj-biomow` `#grafika` `#decyzja` `#ocena`

**Skąd (24.12.2026):** właściciel po kroku 232: „biom podwodny pamiętaj znajduje się w starej wieży. więc powinien mieć rzeczy dostępne w budynku np. starym biurowcu, albo możesz przerobić ten biom na zatopioną toaletę!” `#decyzja`

**Co powstało.**
- **Własne kafle** (etap 3 z planu cysterny): `flooded_wc` — płytki w szachownicę, mozaika w korytarzach, kratki ściekowe i wyrwane płytki, betonowe mury z białymi kafelkami i niebieskim paskiem na licach, podajniki, lusterka i kratki (`tools/wc_tiles.py`, `tools/tower_ruins_tiles.py --biome flooded_wc`, `FLOODED_WC_DRESSING`).
- **Wystrój** zamiast łodzi, auta, posągu i koralowców: kabiny (jedna zajęta, jedna z urwanymi drzwiami), umywalki z pękniętymi lustrami, pisuary, sedesy — bulgoczące i takie, które unoszą deskę, gdy się podpłynie (w środku złota kaczka), biurka z monitorem, kserokopiarka, wózek sprzątaczki, dystrybutor wody, automat, szafy na akta, krzesła, rośliny, kosze, tabliczki „mokra podłoga”, rury, suszarki, zegary, plakaty; drobiazgi: rolki, kartki, kubki, klawiatury.
- **Żywe:** ławice ryb i żaby (zamiast krabów); cień wielkiej ryby usunięty. Ze starych detali zostały beczki, rury, okruchy i grzyb.
- Skrzynia „z wraku” to teraz biurowy sejf; turkus wody trochę jaśniejszy, żeby kafelki były czytelne.

**Decyzje.** Rozgrywka bez zmian (tlen, bańki, prądy, meduzy, ośmiornice). Nazwy w kodzie (`Underwater*`, `?flooded=1`) zostają.

**Testy i weryfikacja:** dekorowanie nowym arkuszem w `tests/dungeon/FloorDressing.test.ts`, zaktualizowane testy wystroju i atlasów; `npm run build` zielony, smoke bez błędów, scena w Chromium bez błędów konsoli. Nie sprawdzono na prawdziwym telefonie.

**Czeka na ocenę** `#ocena`: czy to się czyta jako toalety, gęstość rzeczy, jasność wody.

## Krok 235 (laboratorium, gałąź `lab`): sale końcowe podziemnych biomów i bicie stworków `#wystroj-biomow` `#zatopiona-cysterna` `#komnaty-pulapek` `#decyzja` `#ocena`

**Skąd (24.12.2026):** `#decyzja`
- „motyw »faraoński« jest wspaniały tylko też brakuje tego połączenia fabularnego, więc może miejsce docelowe gdzie znajdujemy powrót na »górę« powinno być gabinetem złola(złego bohatera) jak w Indianie Jonesie. Duże dębowe biurko, po bokach piedestały z artefaktami przeszłości, jakaś sztuczna zbroja… i musimy mieć możliwość atakowania tych skorpionów i innych mniejszych stworzeń”
- „możemy z tego pomieszczenia zrobić końcowe na każdy biom tego typu. zróbmy z tego dużego pomieszczenia toaletę z lustrami i kabinami jak jest tylko oddzielimy to stanowisko komputerowe i zrobimy z niego małe biuro za cienkim regipsem, będzie to biuro klozetowej.”

**Co powstało.**
- **Sale końcowe** (`systems/FinalRoom.ts`, czysto i bez losowości; `config/finalRoomConfig.ts`): arena z wyjściem dostaje stały układ, losowy wystrój jej nie rusza.
  - Zalane toalety: kabiny pod murami (też bokiem pod bocznymi), umywalki z lustrami, pisuary i **biuro klozetowej** za cienkim regipsem z lamperią i drzwiami — biurko z monitorem, lampa, fotel, regał z papierem, stolik z czajnikiem i radiem, robótka; obok drzwi stolik „2 zł”. Biuro stoi zawsze (sprawdzone na 1500 seedach): najpierw w narożniku, a gdy się nie da — gdzie indziej pod murem.
  - Komnaty Pułapek: **gabinet złola** przy drabinie — dębowe biurko z lampą i fotelem, czerwony chodnik, koksowniki, piedestały z artefaktami (bożek, czaszka, maska, waza, tablica), zbroja, regały, portret i mapa świata. W tej sali nie ma pułapek ani przeszkód.
- **Bicie stworków** (`combat/TrialCombat.ts`): w obu podziemnych biomach działa zwykły atak i umiejętność bohatera. Skorpiony (30 HP), strażnicy grobowców (80 HP) i meduzy (24 HP) giną od ciosów, strzał i promienia; ryby, żaby, skarabeusze i węże — od jednego trafienia. Na telefonie jest przycisk umiejętności (i ataku, gdy auto wyłączone).

**Decyzje.**
- Stworki nie dają złota, łupów ani ładunku ultimate; ultimate w biomach pod spodem jest wyłączone.
- Ośmiornic nie da się zabić (są zagrożeniem do omijania).
- Regips ma kolizję — to jedyne nowe rzeczy, przez które nie da się przejść; strzały i ciosy przez niego przechodzą.

**Testy i weryfikacja:** `tests/systems/finalRoom.test.ts` (układ, biuro nie zagradza drogi, sala z drabiną bez pułapek), trafienia w `tests/systems/vaultCreatures.test.ts`; w przeglądarce ciosy barbarzyńcy, łucznika i Czarodziejki zabijają stworki, przyciski dotykowe widoczne, zrzuty sal dla kilku seedów.

**Czeka na ocenę** `#ocena`: układ obu sal, czytelność regipsu pod wodą, HP stworków. Backlog: bot może na chwilę wejść w regips (ratuje go teleport), ośmiornice jako cel do bicia, łup z gabinetu.

## Krok 235: poprawki telefonu z laboratorium w grze testerów `#sterowanie` `#wydajnosc` `#decyzja`

**Skąd (24.12.2026):** właściciel: „jak ta mobilna poprawka? do testowania pod standardowym linkiem?” i „nie no musisz wdrożyć tą poprawkę”.

**Co trafiło z `lab` do `main`:** kroki 227 (tryb arcade i naprawy dotyku), 228 (guziki z ikonami), 231 (suwak AUTO dla każdej postaci) i 233 (płynność na telefonie i w co-opie). Reszta laboratorium (próby, cysterna, Komnaty Pułapek, czcionka, ekran nagrody) zostaje w `lab`.

**Dopasowania przy przenoszeniu:** pauza i suwak AUTO mają tę samą szerokość co w `lab` (116), bo przy węższej napis „AUTO” dotykał krawędzi, a gałka wystawała; `TRIAL_SCENES` jest puste (sceny prób są tylko w `lab`); czas trzymania kierunku ucieczki to `TOUCH_ESCAPE.holdMs` (w `lab` z `dashTravelConfig`); poza kadrem nierysowany jest pokój zgniatacza; `public/lab.html` i `LightTrialView` nie istnieją na `main`. Wpisy kroków powyżej powstały w laboratorium.

**Weryfikacja:** `npm run build` (3326 testów), `npm run smoke` solo i `--coop` bez błędów, zrzuty dotyku w emulacji (Pixel 7 i 667×375), suwak AUTO przełącza się i zapisuje. Na prawdziwym telefonie nie sprawdzone.

## Krok 236: czysty ekran główny i świąteczny przelot `#ocena` `#decyzja`

**Skąd (24.12.2026):** właściciel ze zrzutem menu: „oczyśćmy trochę ten przeładowany ekran główny. zostawmy tylko Kontynuuj, Nowa Wspinaczka oraza co-op. tekst stereowanie zastąpmy zębatką i dajmy obok przycisku mute”, a potem: „dodać małą animację z mikołajem oraz gwiazdom betlejemską przelatującymi raz po raz na tle naszego domyślnego widoku”.

**Menu:** trzy pozycje w niższych panelach z większym odstępem. „Sterowanie” to zębatka po lewej od głośnika — ta sama pozycja kursora co dawniej (↑ ↓ / pad), mysz i dotyk jak zwykle; opis pokazuje prawy panel. Podpis głośnika zszedł pod przycisk.

**Schowane, nie usunięte** (kod zostaje, przywraca je wpis w `MENU_ORDER`): „Graj z botem” (dalej `?bot=1`), „Areny bossów” (zakładka na wyborze bohatera zostaje, więc i tablica aren na środku), „Wybór piętra”, „Wczytaj grę”. Skoro nie ma wczytywania, z pauzy zniknęło też „Zapisz grę” i klawisze 1–3 (`SAVE_CONFIG.manualSlots`), żeby nikt nie zapisał czegoś, czego nie odzyska; „Kontynuuj” (autozapis) działa bez zmian. Zapisane wcześniej sloty zostają w przeglądarce.

**Przelot:** Mikołaj z dwoma reniferami (pierwszy z czerwonym nosem) w prawo, przerwa, gwiazda betlejemska z ogonem w lewo, przerwa, w kółko. Przed napisem TOP, pod panelami. Grafika z siatek znaków w `config/holidayConfig.ts`, tor i kalendarz w `systems/holidayFlyby.ts`. Widać go od 1 grudnia do 6 stycznia.

**Testy i weryfikacja:** nowy `tests/systems/holidayFlyby.test.ts`, poprawiony `mainMenu.test.ts`; `npm run build` zielony; Chromium: PC i emulacja Pixel 7 (zębatka z klawiatury, myszy i dotyku, puste wiersze nie reagują), film z 23 s przelotu. Na prawdziwym telefonie i padzie nie sprawdzone.

Numer 236 ma też wpis niżej (poziomy przedmiotów, tylko `lab`) — oba wątki wzięły go równolegle; następny wolny to 237.

## Krok 236 (laboratorium, gałąź `lab`): poziomy przedmiotów +1…+5 i pięć miejsc `#przedmioty` `#decyzja` `#ocena`

**Skąd (24.12.2026):** właściciel: „dodajmy poziomy jak w mu online +1 +2 i co trzeci poziom przedmiot będzie ewoluował w mocniejszą wersję siebie”. Po dokumencie projektowym `#decyzja` na karcie: „Tak, z 5 miejscami” — etap 1, tylko laboratorium.

**Co powstało.**
- Kopia przedmiotu to jego **poziom**: +1 i +2 wzmacniają liczbę, **+3 to dzisiejsza przemiana**, +4 i +5 dają mniejsze przyrosty. Wyżej się nie da (+6 i kuźnia w kapliczce to etap 2, +9 z Aktem II).
- **5 miejsc** na różne przedmioty; relikwie bossów osobno, bez miejsca i poziomów. Przy pełnych miejscach karty, kapliczka, próby, skrzynie i łupy dają tylko ulepszenia posiadanych. Przedmiot, którego nikt w drużynie nie może wziąć, zamienia się na ziemi w ulepszenie albo (gdy wszystko jest na +5) w złoto. Co-op: przedmiot spoza twoich miejsc leży dla partnera.
- Napisy: karty „+N → +N+1” z pięcioma kropkami (trzecia złota) i licznikiem miejsc, „+N” na ikonach w HUD i na ekranie końca, puste ramki wolnych miejsc w HUD, „Moje przedmioty” z „miejsca x/5”.

**Liczby na poziomach +1…+5** (`config/lootConfig.ts`, `config/itemEvolutionConfig.ts`): Ostrze +3/6/9/11/13 obrażeń; Serce +20/40/60/75/90 (i +20 od przemiany); Buty +10/20/30/34/38%; Rękawice +12/24/36%, potem szybszy Rozpęd; Klepsydra −20/40/50%, potem dłuższa nietykalność po dashu (+40/80 ms); Szuriken przebicie 1–5; Elektryczna strzała: Iskrownik 0,8/0,7/0,65 s; Ognista pięść 3/5/6/7/7, wybuch 12/15/18; Kołczan do 3 ładunków, potem +10/20% obrażeń strzału z ładunku; Kieł 2/3/4, tarcza 15/18/21%; Burzowy pęd 10/16/22/26/30; Lodowy odłamek 40/50/60/65/70%. Statystyki na +1…+3 bez zmian; zmienia się to, że przedmioty kończą się na +5 (Buty i Ostrze nie mają już nieskończonych kopii).

**Kod:** `systems/ItemLevels.ts` (miejsca, poziomy, zamiana łupu, układ slotów), tablice w configach (`modifiers` przedmiotów to sumy na +1, +2, …), `ItemEvolution`/`ItemUsefulness`/`PlayerLoadout`/`WeaponEffects`, `LootManager.substitute`, `ItemSlotView`, `RewardScene`, `ChoiceVaultSite`, `AmbushManager`, `PracticeLoadout`. Zapisy działają (poziom = liczba kopii); tablice wyników bez zmian.

**Testy i weryfikacja:** nowy `tests/systems/itemLevels.test.ts`, `npm run build` zielony (3713 testów); budżet przedmiotów na run bez zmian (17,1); zrzuty z Chromium: HUD, „Moje przedmioty”, karty za bossa; `npm run smoke` solo, `--coop` i `--bot` (wynik w opisie PR).

**Czeka na ocenę** `#ocena`: czy 5 miejsc to nie za mało, czy przemiany dochodzą w odpowiednim tempie, czy przyrosty +4/+5 czuć.

## Krok 237: całe laboratorium w grze testerów `#decyzja`

**Skąd:** właściciel 24.12: „Wdrażaj i scalaj”.

**Co weszło:** gałąź `lab` (kroki 195–236) scalona do `main`, plus gotowa poprawka z PR #138 (krok 200, ponawianie arkuszy kafli). Testerzy dostają m.in. zabójcze próby w zwykłej wspinaczce (od piętra 2), Zatopione toalety i Komnaty Pułapek, poziomy przedmiotów +1…+5 i 5 miejsc, nowe ikony i ekran nagrody, czcionkę z lat 80, oprawę bossów, wir miotły i poprawki dasha.

**Decyzje przy scalaniu:**
- `public/lab.html` nie trafia do gry testerów (`tools/deploy-pages.mjs` usuwa go poza `--subdir lab`).
- `?spin=0` robi teraz run testowy — bez tego dałoby się wyłączyć atak bossa z wynikiem na tablicy.
- PR #10 (stary wpis DEVLOG z października) zostawiony bez zmian.

## Krok 238 (laboratorium, gałąź `lab`): ikony statusów nad postaciami `#hud` `#elity` `#przedmioty` `#ocena`

**Skąd (24.12.2026):** właściciel ze zrzutem elity: „dodajmy wiersz nad tekstem z cechami potwora w którym umieścimy rząd ikonek statusów odpowiadających umiejętnościom/kategorii potwora. wszystko ma być ze sobą powiązane - umiejętność>status>kategoria. myślę o podobnym systemie do wyświetlania nad naszą postacią […] dodaj w opcjach 2 checkboxy”. Poprosił o propozycję do przetestowania.

**Łańcuch** (`config/statusIconConfig.ts`): umiejętność (cecha elity, atak potwora, przedmiot, relikwia) → **status** (jedna ikona 13×13, znak 9×9) → **kategoria** (barwa ramki: Atak czerwona, Kontrola fioletowa, Obrona stalowa, Ruch błękitna, Życie zielona). Ten sam status ma tę samą ikonę u potwora i u bohatera (np. Szybki = Buty = Pośpiech; Wampiryczny = Wampirzy kieł = Wysysa życie). Test pilnuje, że każda cecha i każdy przedmiot mają status.

**Co widać.**
- Elita: nad napisem z cechami rząd ikon — najpierw cechy w kolejności słów, po odstępie sposób walki i efekty ataków (trucizna, spowolnienie, skok…). Zwykli wrogowie i bossowie bez ikon.
- Bohater: pasek HP nad głową; nad nim pulsujące, „wypełnione” ikony tego, co właśnie działa (trucizna, spowolnienie, unieruchomienie, poślizg, tarcza); wyżej po jednej ikonie na status z przedmiotów (po 6 w rzędzie). Poziomy zostają w HUD. W co-opie pasek stoi nad trójkątem gracza.
- Pauza → „Dźwięk i obraz”: dwa checkboxy (pasek HP, ikony statusów), domyślnie włączone, zapamiętane.
- „Moje przedmioty”: pod nazwą ikona z podpisem „status · kategoria”.

**Kod:** `systems/StatusIcons.ts` (które ikony), `effects/statusBadges.ts` (tekstury z siatek znaków), `effects/HeroOverhead.ts`, `EliteMarker`; `PlayerLoadout.items`; `DisplaySettings.overheadHp/overheadIcons`.

**Testy i weryfikacja:** `tests/systems/statusIcons.test.ts`; `npm run build` i `npm run smoke` (wynik w opisie PR); Chromium: elity, co-op z botem, emulacja telefonu, pauza.

**Czeka na ocenę** `#ocena`: wielkość i gęstość ikon nad postacią, czytelność znaków, podział na kategorie. Backlog: ikony u bossów i zwykłych wrogów, podpis ikony po najechaniu / dotknięciu.


## Krok 238: poprawki ekranu głównego i śpiący Mikołaj `#ocena` `#decyzja`

**Skąd (24.12.2026):** właściciel ze zrzutem: „trochę rozjeżdża nam się na prawym panelu 'rozpoczęta wspinaczka' dopasuj lepiej czcionkę i jej rozmiar. przywróć do ekranu startowego opcję gry areny bossów. do tej animacji z lecącym mikołajem dodaj drugą opcję że leci ale śpi odchylony do tylu a prezenty same spadają. zapisz te grafiki w #studio”.

**Panel opisu:** po zmianie kroju (krok 230) długie tytuły wychodziły za ramkę. Tytuł łamie się teraz na dwa wiersze (ten sam rozmiar, bez ułamkowego skalowania pikseli), a opis zjeżdża pod niego. Dotyczy też „Co-op · dwóch graczy”.

**Areny bossów:** wróciły jako czwarta pozycja menu (podpis bez „· TEST”, żeby się mieścił; zakładka na wyborze bohatera bez zmian).

**Śpiący Mikołaj:** drugi wariant zaprzęgu w kolejce przelotów (Mikołaj, śpiący, gwiazda): głowa odchylona, zamknięte oko, „Z z z”, z tyłu sań wypadają koziołkujące prezenty. Tor i prezenty w `systems/holidayFlyby.ts` (`presentsAt`, bez stanu i losowania), grafika w `config/holidayConfig.ts`.

**Studio:** grafiki wyeksportowane z gry do plików projektu (`ekran-glowny/sprite/`); publikuje je wątek od TOP DOWN Studio.

**Testy i weryfikacja:** rozszerzone `tests/systems/{holidayFlyby,mainMenu}.test.ts`; `npm run build` i smoke zielone; Chromium: PC (panel przy zapisie z piętra 28, klik „Areny bossów”, film przelotu) i emulacja Pixel 7. Na prawdziwym telefonie nie sprawdzone.

## Krok 239 (laboratorium, gałąź `lab`): przygaszone, większe ikony przedmiotów od +3 `#hud` `#przedmioty` `#ocena` `#decyzja`

**Skąd (24.12.2026):** właściciel po kroku 238, ze zrzutem: „te itemy nad nami miałyby być tylko ledwie widoczne takie wytłumione nie rzucające się na pierwszy plan ale wiesz, że są; zrób większe miniaturki i pokazuj tylko od itemów +3”.

**Zmiana:** ikony z przedmiotów nad bohaterem mają skalę 1,5, alfę 0,4 i pokazują się od poziomu +3 (`STATUS_ICON_VISUAL.hero.itemScale`, `itemAlpha`, `itemMinLevel`). Relikwie nie mają poziomów, więc nad postacią ich nie ma. Pulsujące efekty (trucizna, spowolnienie…), pasek HP i ikony elit bez zmian; „Moje przedmioty” pokazuje wszystko jak dotąd.

**Czytanie prośby:** „miniaturki” to powiększone ikony statusów (nie rysunki przedmiotów). Wariant z rysunkami przedmiotów pokazany właścicielowi tylko na zrzucie.

**Testy i weryfikacja:** nowy przypadek w `tests/systems/statusIcons.test.ts`; `npm run build`, `npm run smoke`; zrzuty z Chromium.

## Krok 240 (laboratorium, gałąź `lab`): bez ikon przedmiotów nad postacią `#hud` `#przedmioty` `#decyzja`

**Skąd (24.12.2026):** właściciel: „dobra zrezygnujmy na razie z wyświetlania tych itemów”.

**Zmiana:** `STATUS_ICON_VISUAL.hero.showItems: false`. Pasek HP, pulsujące efekty na bohaterze, ikony elit i ikony w „Moje przedmioty” zostają. Kod ikon przedmiotów (od +3, skala 1,5, alfa 0,4) zostaje — włącza go ta flaga.

**Testy i weryfikacja:** `npm run build`, `npm run smoke`.

## Krok 241: ikony statusów w grze testerów `#hud` `#decyzja`

**Skąd (24.12.2026):** właściciel po kroku 240: „scalaj i wdrażaj”.

**Co weszło:** kroki 238–240 z `lab` — ikony nad elitami (umiejętność → status → kategoria), pasek HP i pulsujące efekty nad bohaterem, dwa checkboxy w pauzie, ikony w „Moje przedmioty”. Ikony przedmiotów nad postacią zostają wyłączone (`showItems: false`).

**Weryfikacja:** `npm run build`, `npm run smoke`, `npm run smoke -- --coop`; wdrożenie na GitHub Pages z `main`.


## Krok 242: przedmioty w pasku HUD w kolejności znalezienia `#hud` `#przedmioty` `#ocena` `#decyzja`

**Skąd (24.12.2026):** właściciel ze zrzutem (Pajęczy jedwab na samym końcu paska, za pustymi miejscami): „drugi raz się natknąłem na tą sytuację z umiejscowienia pajęczego kokonu […] itemy w pasku pod paskiem hp powinien zawsze być w kolejności chronologicznej od znalezienia”.

**Przyczyna:** `slotRow` (krok 236) układał przedmioty, potem puste ramki, a relikwie zawsze za nimi.

**Zmiana:** pasek (HUD i panel partnera w co-opie) pokazuje wszystko w kolejności pierwszego zdobycia, relikwie też; wolne miejsca są na końcu. Relikwie dalej nie zajmują miejsc. Ulepszenie (+2, +3…) nie przesuwa przedmiotu. Pauza i ekran końca runu miały tę kolejność już wcześniej.

**Testy i weryfikacja:** `tests/systems/itemLevels.test.ts`; `npm run build`, `npm run smoke`; Chromium (`?hero=sorceress&seed=7&floor=3&items=hourglass,fire-fist,spider-silk,blade`).

## Krok 243 (laboratorium, gałąź `lab`): skarbiec złola — artefakt za zapadniami i opisy eksponatów `#komnaty-pulapek` `#wystroj-biomow` `#decyzja` `#ocena`

**Skąd (25.12.2026):** `#decyzja`
- „świetny design! ten końcowy pokój może być na zasadzie tego ukrytego pokoju na pajęczej arenie! na środku pomieszczenia będzie trzeba przejść po zapadniach by podnieść losowy »artefakt Indiego«”
- „do tych eksponatów musimy dodać informacje o każdym z nich po naciśnięciu e”

**Co powstało.**
- **Artefakt** na środku gabinetu: piedestał na wyspie w pierścieniu zapadni (5×5), losowo bożek, czaszka, maska, waza albo tablica. Podniesienie daje losowy przedmiot z puli (tej z poziomami, do 5 miejsc; gdy nic się nie mieści — 150 złota) i posadzka zapada się pierścieniami od środka. Zapadnie jak w komnatach (upadek 12 HP, powrót na pewny kafel), dash przelatuje.
- **Opisy:** `[E]` przy piedestale, zbroi, portrecie albo mapie otwiera tabliczkę z opisem; drugie `[E]` albo odejście zamyka. Na telefonie pojawia się przycisk z dłonią, na padzie działa przycisk interakcji.
- Liczby i teksty: `config/finalRoomConfig.ts` (`ARTIFACT_FIELD`, `EXHIBITS`); układ: `systems/FinalRoom.ts`; karta: `effects/ExhibitCard.ts`.

**Decyzje.** Artefakt to nie nowy rodzaj przedmiotu, tylko opakowanie dla przedmiotu z puli. Komnata wyboru po wyjściu drabiną zostaje, więc artefakt jest dodatkowy. Trofeum trafia do bohatera dopiero po wyjściu drabiną.

**Testy i weryfikacja:** `tests/systems/finalRoom.test.ts` (pole na 40 seedach, poza wyjściem i rzeczami, opisy, zawalanie pierścieniami); w przeglądarce `[E]`, podniesienie, zawalanie i przedmiot po wyjściu drabiną, przycisk na telefonie. Na padzie nie sprawdzone.

**Czeka na ocenę** `#ocena`: trudność zapadni, teksty opisów, czy artefakt ma zastąpić komnatę wyboru.

## Krok 244 (laboratorium, gałąź `lab`): nagrody na rzymskich kolumnach `#komnaty-pulapek` `#zatopiona-cysterna` `#grafika` `#decyzja` `#ocena`

**Skąd (25.12.2026):** „nagrody w tym pomieszczeniu jak i podwodnym są nieproporcjonalnie duże. popraw piedestały na których się znajdują. utwórz je na wzór rzymskich filarów” `#decyzja`

**Co powstało.** Komnata wyboru (po Komnatach Pułapek i po toaletach): ikony w rozmiarze łupu na ziemi (wcześniej dwa razy większe), pod każdą marmurowa kolumna ze żłobkowanym trzonem i głowicą (`column_frames` w `tools/loot_sprites.py`, klatka `column_0`). Wzięta nagroda gaśnie razem z przyciemnioną kolumną.

**Testy i weryfikacja:** `tests/assets/loot.test.ts` (atlas), zrzuty z gry po obu biomach.

## Krok 244: po Komnatach Pułapek bohater nie może się ruszyć `#blad` `#ocena`

(Numer 243 zajął skarbiec złola na `lab`.)

**Skąd (24.12.2026):** właściciel ze zrzutem: „jak mogłem spaść na dół i utknąć bez ruchu zablokowany w akcji po poprawnym wykonaniu pomieszczenia piasku”.

**Spaść:** to zamierzone — po zaliczeniu zgniatacza klapa zrzuca do Komnat Pułapek (krok 226).

**Utknąć:** błąd, odtworzony w Chromium. Warunek: utrata fokusu okna (alt-tab, zrzut ekranu, zablokowanie telefonu) w Komnatach Pułapek albo w cysternie.
- Auto-pauza wstrzymywała śpiące piętro zamiast sceny próby, a „Wznów” budziło je w tle (`resume` na śpiącej scenie).
- Po powrocie `PauseClock.skipSince` liczył czas pauzy drugi raz (znacznik był surowym czasem). Czas gry cofał się przed wejście i dash zrobiony w tle „trwał” w przyszłości: bohater bez sterowania, wciskany w ścianę.

**Zmiana:**
- Pauza, wznowienie i wyjście do menu działają na scenie, w którą się gra (`GameScene.playedScene`); piętro zostaje uśpione.
- `PauseClock.mark` zwraca czas gry, więc pauza w trakcie próby nie jest wycinana dwa razy.
- Przy powrocie zegar hitstopu jest zerowany (`HitstopClock.reset` także przerwę): cofnięty czas mógł wstrzymać rysowanie albo hitstopy.
- Telefon: powrót z pionu do poziomu nie wznawia próby, jeśli w międzyczasie otwarto pauzę.

**Zostaje:** w obu scenach prób nie ma pauzy z klawisza (Esc / P) ani przycisku na telefonie, tylko z utraty fokusu.

**Testy i weryfikacja:** `tests/systems/pauseClock.test.ts`, `tests/systems/combatFeel.test.ts`; `npm run build`, `npm run smoke`; Chromium (`?trapvault=1&autopause=1` i `?flooded=1&autopause=1`: utrata fokusu w próbie, wznowienie, drabina, ruch; „M” z pauzy w próbie wraca do menu).

## Krok 245: pochodnia z wyzwania znika po walce `#ocena` `#grzybnia`

**Skąd (25.12.2026):** właściciel ze zrzutem z własnego runu: słup po wyzwaniu „zabij, zanim zgaśnie” (w Grzybni z błękitnym płomieniem) „wprowadził mnie w błąd bo myślałem że to kapliczka. nawet cofnąłem się by sprawdzić drugi raz!”.

**Zmiana:** po wygranej płomień buchnął i sypnął złotem jak dotąd, a po chwili płomień, światło i słup gasną i znikają; po przegranej słup też znika (`ROOM_EVENT_CONFIG.torch.vanish`, `RoomEventManager.vanishTorch`).

**Testy i weryfikacja:** `npm run build`, `npm run smoke`, `npm run smoke -- --coop`; zrzuty przed/po (`?hero=sorceress&floor=2&seed=7&event=torch`).

## Krok 246 (laboratorium, gałąź `lab`): galarety, trudniejsze 2. piętro i gęstszy co-op `#galareta` `#trudnosc` `#coop` `#decyzja` `#ocena`

**Skąd (25.12.2026):** właściciel:
- „zwiększ trudność drugiego poziomu. dodaj więcej przeciwników może utwórz po jeszcze jednym rodzaju przeciwnika jakiejś galarecie innego koloru na każdym poziomie. galareta ma melee attaki i spowalnia bo można w nią wejść i w taki sposób aktywować”
- „dodaj też większe zagęszczenie mobów w trybie CO-OP żeby gra była bardziej wymagająca. wczoraj dwaj bratankowie skończyli naszą wersję 1.0”

**Galareta** (piąty archetyp, `EnemyType.Jelly`):
- Śpi płasko na posadzce. Budzi ją wejście w nią albo cios; przez 0,45 s się wypiętrza i jeszcze nie bije.
- Nie blokuje ruchu (także wrogom). Kto stoi w środku, chodzi o 45% wolniej (i 0,3 s po wyjściu); dash przelatuje bez spowolnienia. Bohater w środku prześwituje przez nią.
- Pełznie wolno (55), wpełza na bohatera i bije wręcz (9 obrażeń, zamach 0,45 s). 40 HP, czyli 3 ciosy barbarzyńcy. Daje trochę złota, bez przedmiotów.
- Kolor zależy od piętra: 1 zielona, 2 różowa, 3 fioletowa, 4 pomarańczowa, 5 bursztynowa, 6 błękitna, 7 czerwona (`tools/jelly_sprites.py`).
- Rozstawienie (`config/jellyConfig.ts`, własny strumień RNG): dodatkowo do pozostałych wrogów, tylko zwykłe pokoje, z dala od wejść. Piętro 1: co drugi pokój po jednej; piętro 2: każdy pokój 1–2; dalej 75% pokojów 1–2. Co-op: o jedną więcej w pokoju.
- Śpiąca galareta nie liczy się do sufitu tłumu, nie blokuje „Drogi wolnej” ani wydarzeń w pokoju, a atak auto na telefonie celuje w nią dopiero, gdy nie ma innego celu. Nie bywa elitą i nie robi ataku kary.

**Piętro 2:** 2–3 wrogów na pokój (było 1–2), nawała w każdym pokoju (było 80%), fale po 7 stworków (było 5). Boss bez zmian.

**Co-op:** +2 wrogów na pokój (było +1), +4 stworki w fali (było +2), sufit tłumu 34 (było 22), do tego dodatkowa galareta. HP bez zmian.

**Czytanie prośby:** „trudność drugiego poziomu” dotyczy piętra 2, galarety stoją na każdym piętrze. Piętro 2 ma teraz więcej wrogów niż piętro 3 — do decyzji, czy podnieść też 3–7.

**Testy i weryfikacja:** `tests/systems/jelly.test.ts`; `npm run build`, `npm run smoke`, `npm run smoke -- --coop`; Chromium: wejście w śpiącą galaretę na piętrach 1, 2 i 4 (budzi się, chód 0,55×), pokój na piętrze 2 solo (25 żywych) i w co-opie (40).

**Czeka na ocenę** `#ocena`: siła i liczba galaret, czy piętro 2 i co-op są dość wymagające, płynność co-opu przy większym tłumie.

## Krok 247 (laboratorium, gałąź `lab`): czasy walk z bossami i czas runu przy wyniku `#wyniki` `#bossowie` `#hud` `#decyzja`

**Skąd (25.12.2026):** tester Leon (8 lat) biega od bossa do bossa; na propozycję licznika czasu i tabeli rekordów właściciel: „tak chcę jeszcze prosty zapisas h:min:sec obok wyniku”.

**Co powstało:**
- Stoper każdej walki z bossem pod jego paskiem, obok rekord do pobicia („CZAS 0:12.3 · REKORD 0:21.4 MISIEK”). Po walce czas nad kartami nagrody i pod miejscem paska; złoty przy nowym rekordzie.
- Rekordy na ekranie głównym: środek przełącza co 7 s (albo po kliknięciu) tablice wyników ↔ „REKORDY BOSSÓW” ↔ „TWOJE CZASY” (gdy ktoś ma lepsze) ↔ co-op (gdy ktoś w nim grał). Bez nowej pozycji w menu.
- Czas runu h:mm:ss przy wyniku: linia wyniku i wiersze tablic na ekranie końca oraz wiersze w menu.
- Worker: kolumna `time_ms` w tablicach, nowa tabela `boss_times`, trasy `GET`/`POST /boss-times` (zapis tylko lepszych czasów), migracja `0006_times.sql`.

**Decyzje:**
- Liczy się czas gry: bez pauzy i wyboru kart, z czasem w komnatach pod piętrem. Czas runu jedzie w punkcie kontrolnym piętra; run zaczęty przed tym krokiem czasu nie pokazuje.
- Czas nie wpływa na miejsce w rankingu — dalej decyduje złoto (areny: arena).
- Rekord na bossa to najkrótszy czas bez podziału na bohaterów; co-op osobno. Runy spoza tablic (testowe, ze slotu) rekordów nie ustawiają.
- Na wspólną listę trafiają czasy z imieniem; telefon ma rekordy tylko lokalne (jak tablice wyników).
- W menu, gdy wpis ma czas, piętro zostaje tylko na ekranie końca (wiersz nie mieścił się w środku ekranu), a długie imię skraca się do 10 znaków.

**Testy i weryfikacja:** `tests/systems/bossRecords.test.ts`, `tests/persistence/bossRecordStore.test.ts`, `tests/worker/index.test.ts`; `npm run build`, `npm run smoke`, `npm run smoke -- --coop` (po jednym potknięciu bota na schodach w każdym; powtórzone przejścia czyste); Chromium: walka, karty, ekran śmierci, menu, telefon.

**Stan (25.12):** najpierw scalone do `main` i wdrożone, po słowach właściciela „wstrzymajmy się i działajmy na boku, jutro to scalimy, jak sobie dzisiaj pograją” cofnięte: `gh-pages` i worker wróciły do poprzednich wersji, `main` ma rewert (PR #191). W bazie D1 zostały puste kolumny `time_ms` i pusta tabela `boss_times` (stary worker ich nie używa). **Przy scalaniu do `main`:** wdrożyć worker (`npx wrangler deploy`; migracja już wykonana), potem grę.

## Krok 248 (laboratorium, gałąź `lab`): łączone ataki, ratunek pod presją i „kto więcej” `#coop` `#decyzja` `#ocena`

**Skąd (25.12.2026):** właściciel wybrał etap pierwszy „współpracy” w co-opie („rób po kolei tak jak napisałeś”). Dalsze etapy: elity z parą tarcz, bossowie na dwoje.

**Łączone ataki** (`systems/CoopCombo.ts`, `COOP_CONFIG.combo`):
- Cel spowolniony albo podpalony przez jednego bohatera obrywa od drugiego ×2 (boss ×1,6), z błyskiem, napisem „COMBO!” i dźwiękiem (`effects/ComboFx.ts`). Jedno combo na cel co 1,2 s (boss 2,5 s).
- Żeby działało od 1. piętra, w co-opie drugi atak (rzut, salwa, promień) spowalnia o 20% na 2 s. Przedmioty (Ognista pięść, Lodowy odłamek, Jedwab) też naznaczają.
- Tarcza od frontu blokuje combo. Gra solo bez zmian (trafienia nie mają autora, `Hit.credit`).

**Ratunek pod presją** (`systems/Revive.ts`, `COOP_CONFIG.revivePenalty`): kolejne powalenie tego samego bohatera na piętrze to 3 → 4,5 → 6 → 7,5 s podnoszenia i 40 → 30 → 20 → 15% HP. Nowe piętro zeruje licznik.

**„Kto więcej”** (`systems/CoopScore.ts`, `scenes/CoopRaceScene.ts`): po bossie, przed kartami — obrażenia, pokonani, combo, podniesienia i upadki od wejścia na piętro. Zamyka Enter, klik albo A na padzie po 1,2 s.

**Testy i weryfikacja:** `tests/systems/coopCombo.test.ts`, `coopScore.test.ts`, `revive.test.ts`; `npm run build`, `npm run smoke -- --coop` (piętra 1–4, trzy pary); Chromium: cios 20 → 40 po salwie partnera, podnoszenie 3 → 4,5 s, ekran po bossie i karty po nim.

**Czeka na ocenę** `#ocena`: siła combo (szczególnie na bossach), czy spowolnienie z drugiego ataku nie ułatwia za bardzo, długość podnoszenia, czy ekran po bossie cieszy testerów.

## Krok 249 (laboratorium, gałąź `lab`): para tarcz i znaki bossa w co-opie `#coop` `#elity` `#bossowie` `#decyzja` `#ocena`

**Skąd (25.12.2026):** drugi etap „współpracy” z propozycji, którą właściciel przyjął („rób po kolei tak jak napisałeś”): elity z parą tarcz i bossowie na dwoje. Gra solo bez zmian.

**Para tarcz** (nowa cecha elity tylko w co-opie, `systems/TwinShield.ts`, `ELITE_CONFIG.twin`):
- Jedna elita na piętro dostaje ją zamiast tarczy Tarczownika albo pierwszej cechy (własny strumień RNG, reszta piętra bez zmian; `?tarcze=1` — wszystkie).
- Przez tarcze przechodzi 10% obrażeń i żadne statusy. Kto uderzy, tego barwą świeci jedna tarcza (2,5 s), a po przeciwnej stronie mruga strzałka w barwie partnera. Cios partnera z tej strony (≥110°) rozbija obie na 4 s i ogłusza na 0,9 s.
- Gdy partner leży, tarcz nie ma. HP tej elity ×1,6 (zwykła elita ×2,5).

**Znaki bossa** (`systems/BossMarks.ts`, `combat/BossMarkManager.ts`, `COOP_CONFIG.bossMarks`):
- Przy 2/3 i 1/3 HP (duet: razem) boss się osłania i nie przyjmuje obrażeń, a na arenie stają dwa znaki w barwach graczy, każdy 60 HP. Swój bije tylko właściciel.
- Rozbity znak odrasta po 3 s, jeśli drugi stoi. Po obu boss stoi 2,5 s.
- Gdy partner leży, drugi rozbija oba sam i nic nie odrasta.

**Bot-partner** zachodzi elitę od drugiej strony, bije tylko swój znak i czeka z dobiciem, aż gracz nadgoni.

**Wybór:** z dwóch pomysłów z propozycji (łańcuch między graczami albo dwa znaki) — znaki: działają z każdym bossem i każdą postacią.

**Testy i weryfikacja:** `tests/systems/twinShield.test.ts`, `bossMarks.test.ts`, `tests/ai/PartnerBotBrain.test.ts`; `npm run build`, `npm run smoke`, `npm run smoke -- --coop`; Chromium: tarcze (krążą, trzymane, pękają), znaki (cudzy cios nic nie robi, rozbite oba zdejmują osłonę), bot bije swój znak.

**Czeka na ocenę** `#ocena`: czytelność tarcz i znaków, czy 3 s na drugi znak wystarcza, czy jedna taka elita na piętro to nie za mało.

## Krok 250 (laboratorium, gałąź `lab`): telefon — linie na szwach kafli, równe 60 klatek i przyciski po śmierci `#sterowanie` `#wydajnosc` `#ocena`

**Skąd (25.12.2026):** właściciel, Pixel 9a: „widać lekkie rozmazanie pikseli i widać i czuć spadek klatek. Czy to jest za słaby telefon?”. Na drugim zrzucie przyciski ekranu śmierci zachodzą na siebie i na tabelę.

**Co było na zrzutach:** same piksele są ostre (płótno 960×540 powiększone równo ×2). Rozmazanie to cienkie linie (1 piksel płótna) w rzędach na szwach kafli: jasna w ciemnym murze, ciemna na jasnej posadzce. Przy zoomie 1,6 GPU telefonu (Mali) na szwie sięga o teksel poza klatkę arkusza. W emulacji bez GPU tego nie widać.

**Kafle** (`systems/tileExtrude.ts`, `effects/ExtrudedTileset.ts`): po załadowaniu każdy arkusz kafli dostaje 1 px obwódki z powtórzonych skrajnych pikseli (mapa i klatki pochodni czytają już ten arkusz). Generatory i pliki PNG bez zmian. Działa też na PC.

**Klatki** (`systems/FramePacer.ts`, tylko telefon): przy odświeżaniu ≥105 Hz gra rysuje co drugie (120 → 60, 144 → 72), czas pomijanej klatki przechodzi na następną. `?fps=max` wyłącza do porównania. PC bez zmian.

**Licznik `?perf=1`:** u góry pośrodku (w rogu zasłaniał sterowanie), pokazuje też odświeżanie ekranu, układ graficzny, rozmiar obrazu i jakość.

**Ekran śmierci:** przyciski niżej i szersze (`TOUCH_DEATH_BUTTONS`), test pilnuje, że stoją pod tablicą.

**Weryfikacja:** `npm run build`, `npm run smoke`; emulacja ekranu Pixel 9a (2424×1080): piętra 1, 3, 6 rysują się bez zmian w kaflach, ekran śmierci z pełną tablicą bez nakładania, praca gry 2–4 ms w klatce, 9–11 przełączeń bufora. Na prawdziwym telefonie nie sprawdzone: to, czy linie znikły i czy klatki są równe, rozstrzygnie zrzut właściciela z `?perf=1`.

**Zostaje:** przy zoomie 1,6 piksele świata mają na ekranie nierówną szerokość (3 albo 4 piksele telefonu) i przy ruchu lekko „pływają”. Równe byłyby przy zoomie całkowitym (za blisko) albo rysowaniu w pełnej rozdzielczości telefonu (duża przeróbka).

## Krok 251 (laboratorium, gałąź `lab`): telefon — klawisze pauzy i AUTO, karta modyfikatora piętra `#sterowanie` `#hud` `#ocena`

**Skąd (25.12.2026):** właściciel ze zrzutem z telefonu: „nie podobają mi się jeszcze te przyciski pauza i auto. Tak samo jak system wyświetlania komunikatu o modyfikatorze poziomu” (trzy wiersze „Kapliczka łaski: …” zasłaniały grę).

**Pauza i AUTO** (`mobile/arcadeSprites.ts` `keySprite`, `TOUCH_SYSTEM_KEYS`, `systems/touchLayout.ts` `placeSystemKeys`): zamiast podłużnych napisów na płótnie dwa kwadratowe klawisze automatu na warstwie dotyku — pauza z dwiema belkami, AUTO z napisem i lampką (zielony ze złotą obwódką, gdy włączony; szary, gdy nie). Na szerokim telefonie stoją w prawym czarnym pasie u góry, jeden pod drugim; na ekranie 16:9 i tablecie w rzędzie pod minimapą.

**Modyfikator piętra** (`ui/FloorModifierCard.ts`, `HUD_LAYOUT.modifierCard`, `cardPhase`): mała karta u góry pośrodku (ikona, nazwa, jedna krótka linia — pole `short`) przez ok. 3 s, potem pod przedmiotami zostaje sama ikona. Pełny opis w pauzie pod „Gra wstrzymana”. Usunięty drugi, taki sam komunikat z `GameScene` i długi napis pod przedmiotami. Zmiana działa też na PC.

**Grafika:** 6 ikon 16×16 z `tools/modifier_icons.py` → `public/assets/ui/floor_modifiers.png`; klawisze rysowane w kodzie.

**Weryfikacja:** `npm run build`, `npm run smoke`; emulacja telefonu 923×411 i 640×360: karta, ikona po karcie, AUTO włączone i wyłączone, pauza z klawisza. Na prawdziwym telefonie nie sprawdzone.

## Krok 252 (laboratorium, gałąź `lab`): mniejsza karta modyfikatora piętra `#hud` `#ocena`

**Skąd (25.12.2026):** właściciel po kroku 251: „możesz zmniejszyć i wyostrzyć ten komunikat? Litery mają być wyraźne, ale niech harmonicznie wpisuje się w resztę UI”.

**Karta** (`HUD_LAYOUT.modifierCard`, `ui/FloorModifierCard.ts`): wysokość 68 → 50, ikona ×3 → ×2 (32 px, jak sloty przedmiotów), tło i nity jak pod minimapą (gra prześwituje), opis w barwie zwykłego tekstu HUD. Krój i wielkość liter bez zmian (skala 2 — mniejsza byłaby na telefonie nieczytelna), więc węższą kartę dają krótsze linie (`short`, do 22 znaków, np. „Ofiara -50%”). Góra karty pod wierszem złota (y = 72); komunikat ze środka ekranu, gdyby wypadł w tym czasie, schodzi pod kartę.

**Podwójny „Złota żyła”** na zrzutach właściciela (żółty i fioletowy naraz, stare przyciski) to wersja sprzed kroku 251 — tam usunięto oba i została sama karta.

**Weryfikacja:** `npm run build`, `npm run smoke`; emulacja ekranu 2423×1079 (płótno ×2, zrzut bez przeskalowania). Poprzedni obrazek porównawczy był pomniejszony i przez to nieostry.

## Krok 253 (laboratorium, gałąź `lab`): telefon — mniej gubionych klatek w walkach z bossami `#wydajnosc` `#sterowanie` `#krol-szlamu` `#ocena`

**Skąd (25.12.2026):** właściciel z Pixela 9a (nagranie ekranu, klatki z niego): w walkach z bossami 52–54 FPS, p95 31–33 ms, 2–3% klatek poniżej 30. Sama praca gry mieściła się w 6–14 ms, więc klatki gubiło to, co dzieje się poza nią.

**Sterowanie dotykowe** (`mobile/TouchOverlay.ts`, `systems/layerPlacement.ts`): jedno płótno na cały ekran (ok. 2,6 mln pikseli) telefon wysyłał do karty graficznej od nowa przy każdym ruchu kciuka. Teraz każdy guzik, klawisz, gniazdo gałki i kulka ma własne małe płótno; ruch gałki tylko je przesuwa (CSS), rysujemy wyłącznie to, co się zmieniło. Warstwy liczone w pikselach urządzenia (kontener zmniejszony o `devicePixelRatio`) — wygląd co do piksela taki jak wcześniej.

**Szlam Slimera** (`effects/SludgeCreepView.ts`, `systems/growingPixels.ts`): przy każdym pikselu wzrostu gra przemalowywała całą arenę i mury w trzech dużych płótnach, wszystko w jednej klatce. Teraz domalowuje tylko czoło szlamu, jedną warstwę na klatkę, a płótno górnej krawędzi murów jest przycięte (480×544 → 480×35). Obraz identyczny (porównanie co do piksela).

**Pomiar** (emulacja Pixel 9a, procesor spowolniony 4×, ruch gałką przez 12 s): płótna sterowania ok. 1000 → 8 tys. pikseli na klatkę; wysyłane piksele szlamu ok. 110 → 59 tys. na klatkę; praca gry p95 41 → ok. 30–33 ms (Slimer) i 27–34 → 24 ms (pająki).

**Weryfikacja:** `npm run build`, `npm run smoke`; porównanie zrzutów sterowania i szlamu przed i po. Na prawdziwym telefonie nie sprawdzone — nagrywanie ekranu samo zabiera klatki, więc lepszy pomiar to zwykły zrzut z `?perf=1` po walce.

## Krok 254 (laboratorium, gałąź `lab`): pad na Steam Decku i pad Xbox `#sterowanie` `#blad` `#ocena`

Zgłoszenie właściciela ze zdjęciem (25.12): „Absurdem jest, że guzik A uruchamia zgłoś autorowi, a B uruchamia pauzę” na Steam Decku w przeglądarce (tryb pulpitu). Do tego: pad Microsoftu ma działać.

**Przyczyna.** Gra nie dostawała pada. W trybie pulpitu Steam zamienia przyciski na klawiaturę i mysz (A = Enter, B = Esc, ≡ = Esc, Y = Spacja, krzyżak i lewa gałka = strzałki, spusty = kliknięcia), a Enter w grze otwierał czat (krok 133). Przytrzymanie **≡** przez kilka sekund przełącza Decka w tryb pada i wtedy działa zwykły układ z kroku 114 (bez zmian, jest taki sam jak na padzie Xbox).

**Zmiany.**
- Czat „Napisz do autora” w grze pod **T** zamiast Entera (w pauzie jak był).
- Enter to drugi klawisz E (w trybie myszy przycisk A otwiera schody i kapliczkę). Czytany tylko ze zdarzeń sceny, więc Enter z pauzy nie złoży ofiary po wznowieniu.
- Ekran końca runu: podpisy dla pada (A / Y / B, wpisywanie imienia A / B), a Enter i Esc działają jak A i B (bez tego w trybie myszy nie dało się z niego wyjść przyciskami).
- Pauza: podpowiedź na dole zależy od urządzenia; zębatka w menu pokazuje układ pada, gdy gracz gra padem albo siedzi na Decku.
- Steam Deck (Linux, ekran 1280×800): w menu i pauzie napis „przytrzymaj ≡”, dopóki gra nie zobaczy pada (`input/steamDeck.ts`, `looksLikeSteamDeck`). Znak ≡ dodany do kroju.
- Solo przy kilku padach gra ten, którego gracz używa (`pickActivePad`) — pad Xbox podłączony do Decka nie przegrywa z wbudowanym.
- **Błąd przy okazji:** w Komnatach Pułapek i cysternie Esc, P ani Start nie otwierały pauzy (piętro śpi i nie słyszy wejścia). Sceny przekazują pauzę do piętra (`input/pauseBinding.ts`).

**Weryfikacja.** `npm run build`; Chromium z ekranem 1280×800 i podstawionym padem: menu, wybór bohatera, gra (A/B/X/Y nie pauzują i nie otwierają czatu), Start, pauza z podstronami, śmierć i restart, pauza w Komnatach Pułapek. Układ przycisków: `steamdeck/uklad-pada.png` w plikach projektu. Nie sprawdzone na prawdziwym Decku ani w Firefoksie.

**Czeka na ocenę** `#ocena`: czy na Decku przytrzymanie ≡ włącza pada w jego przeglądarce. Gdyby nie — przeglądarka z Flatpaka może nie widzieć pada: `flatpak --user override --filesystem=/run/udev:ro org.mozilla.firefox` w Konsole i restart przeglądarki. Backlog: w trybie myszy (bez przełączenia) B nadal pauzuje, bo Steam wysyła za B i ≡ ten sam Esc; nie ma też ultimate ani celowania gałką.

## Krok 256: X na Steam Decku to znów podstawowy atak `#sterowanie` `#blad` `#ocena`

Właściciel 25.12 (po wdrożeniu kroku 255): „Zmień jeszcze przypisanie guzika X, żeby to był podstawowy atak”. W układzie gry X był atakiem od kroku 114. Najpewniejsza przyczyna: **Firefox na Linuksie podaje dla pada Decka X i Y na odwrót** — kolejność odwraca tylko sterownikom `xpad` i `microsoft` (`LinuxGamepad.cpp`), a pad Steama to nie jest żaden z nich. Fizyczne X otwierało więc schody, a Y atakowało.

- `orderedButtons`: dla padów Valve (`28de-…`) w Firefoksie na Linuksie zamienia X i Y (`SWAPPED_XY_PAD`). Pad Xbox i inne przeglądarki bez zmian.
- Układ się nie zmienia: X i RT atak, Y kapliczka i schody.

**Weryfikacja:** testy, `npm run build`. Nie sprawdzone na prawdziwym Decku `#ocena`. Gdyby X dalej nie atakował: wiadomość z pauzy („Napisz do autora”) niesie w dzienniku nazwę pada, po niej widać, co przeglądarka zgłasza.


## Krok 257 (laboratorium, gałąź `lab`): pierwszy boss to Szlamgur `#krol-szlamu` `#nazwa` `#decyzja`

- **Decyzja właściciela (25.12):** „Szlamgur jako nazwa dla pierwszego bossa”. Wcześniej „Slimer” (krok U7g).
- Zmienione: `FLOOR_GUARDIAN.name` (karta wejścia, pasek życia, baner wściekłości, wybór piętra) i etykieta w `BOSS_RECORD_ORDER` (rekordy w menu, czas po walce); opisy na stronach podglądu, README i CLAUDE.md. Tytuł „Król Szlamu” zostaje.
- Rekordy czasu nie giną: kluczem jest `BossId.FloorGuardian` (`floor-guardian`), a nie nazwa. Zapisy, tablica w przeglądarce i worker bez zmian.
- Tylko `lab`; do `main` idzie ze scaleniem 26.12.

## Krok 258 (laboratorium, gałąź `lab`): menu przełącza wyniki i czasy `#decyzja`

**Prośba właściciela (25.12):** „Może dodajmy jakiś przełącznik albo raz na 10 sekund niech przełącza się widok wyników ze wspinaczki na widok z wynikiem czasowym. Na górze solo, na dole co-op.”

**Co powstało:**
- Środek menu ma dwa widoki i przełącznik **WYNIKI · CZASY** nad nimi; zmieniają się same co 10 s, klik (stuknięcie) w środek zmienia od razu.
- **WYNIKI** — bez zmian w treści: wspinaczka i areny (solo) na górze, co-op na dole.
- **CZASY** — „CZASY SOLO” na górze, „CZASY CO-OP” na dole; czasy walk z bossami z kroku 247.

**Decyzje (do oceny):**
- „Wynik czasowy” = czasy bossów (czas całego runu stoi już przy wyniku).
- W widoku czasów są tylko pokonani bossowie: pełna lista z kreskami w obu trybach nachodziła na logo.
- Osobna strona „Twoje czasy” wypadła; własny rekord dalej ma inny kolor, a najlepszy własny czas widać po walce.

**Testy i weryfikacja:** `npm run build`; zrzuty obu widoków w przeglądarce (przykładowe dane).

## Krok 259 (laboratorium, gałąź `lab`): w co-opie „POLEGLIŚCIE” `#coop` `#ekran-smierci` `#decyzja`

- **Decyzja właściciela (26.12):** „musimy zmienić komunikat przy porażce w coopie na POLEGLIŚCIE”.
- Ekran końca runu w co-opie (także z botem) pokazuje **POLEGLIŚCIE**, w solo dalej **POLEGŁEŚ**; ZWYCIĘSTWO bez zmian. Wybór napisu: `deathHeadline` (`systems/deathScreen.ts`), liczby w `COOP_DEATH_SCREEN` (`config/deathScreenConfig.ts`).
- Przy okazji: podstawiony pad w `tools/smoke.mjs` i `tools/lib/gameHarness.mjs` dostał `id` — bez niego od kroku 254 gra się wywracała, więc `npm run smoke -- --coop` nie mógł działać.
- **Testy i weryfikacja:** `npm run build`; zrzut ekranu porażki w co-opie w przeglądarce (run testowy); `npm run smoke -- --coop` (1 piętro) bez błędów. Tylko `lab`; do `main` na słowo właściciela.

## Krok 260 (laboratorium, gałąź `lab`): pady 8BitDo `#sterowanie` `#blad` `#ocena`

- **Prośba właściciela (26.12, zdjęcie 8BitDo Lite SE przy laptopie):** „musimy zmapować też sterowanie pod pady 8bit do”.
- **Przyczyna:** Lite SE ma dwa tryby. **S** udaje Nintendo Switch Pro — przeglądarki znają jego układ, ale A/B i X/Y są na obudowie na odwrót niż na Xboxie, więc napisy gry kłamały, a w menu prawy przycisk „A” cofał. **D** (D-input) to układ, którego przeglądarka nie zna — przyciski trafiały w przypadkowe akcje.
- **Jeden układ według położenia** (jak Deck i Xbox): lewy — atak, prawy — drugi atak, dolny — dash, górny — kapliczka i schody.
- **Tryb D** (`systems/padLayout.ts`, liczby w `config/gamepadConfig.ts`): surowe przyciski 8BitDo (kolejność jak w bazie SDL_GameControllerDB) przełożone na układ standardowy, prawa gałka i krzyżak czytane z osi (inaczej na Windows i na Linuksie); Firefox na Linuksie udaje układ standardowy, więc ma osobną poprawkę (prawa gałka przychodzi jako spusty).
- **Napisy jak na obudowie:** pady Nintendo i 8BitDo zatwierdzają w menu przyciskiem z napisem A (prawym), cofają B (dolnym); podpowiedzi o walce (HUD, „Sterowanie”) mówią Y — atak, A — strzał, B — dash, X — kapliczka. 8BitDo Ultimate (napisy jak Xbox) i pady Xbox bez zmian.
- **Testy i weryfikacja:** `tests/systems/padLayout.test.ts`; przeglądarka z podstawionymi padami w czterech wariantach (tryb D w Chrome na Windows i Linuksie, tryb D w Firefoksie na Linuksie, tryb S). **Nie sprawdzone na prawdziwym padzie** — układ trybu D wynika ze źródeł przeglądarek i bazy SDL. Tylko `lab`; do `main` na słowo właściciela.

## Krok 262 (laboratorium, gałąź `lab`): pady PlayStation i wybór typu pada `#sterowanie` `#ocena` `#decyzja`

- **Prośba właściciela (26.12):** „A co ze sterowaniem padami od PS? Przygotuj ustawienia również pod pady do pleja, w ustawieniach zrobimy wybór”.
- **Układ:** DualShock i DualSense przeglądarki mapują same, według położenia — ✕ dash i „OK”, ○ drugi atak i „wróć”, □ atak, △ kapliczka i schody. Brakowało napisów: gra mówiła o A, B, X, Y.
- **Napisy PlayStation** (`PAD_LABEL_NAMES` w `config/gamepadConfig.ts`): ✖ ○ □ △, L1/R1, L2/R2, OPTIONS; duże symbole w pikselowej czcionce. Menu i ekrany między grą przez `menuHint` (`input/padHints.ts`), napisy o walce przez `padText`.
- **Wybór pada** (`input/padChoice.ts`, zapamiętany w przeglądarce): Automatyczny / Xbox / PlayStation / Nintendo (8BitDo). W menu głównym na zębatce i w pauzie → Sterowanie; zmienia się strzałkami ← → (pad: krzyżak albo gałka) lub kliknięciem. Zatwierdzenie go nie zmienia, bo przy „Nintendo” przycisk zatwierdzający zamienia się z cofającym. Przydaje się, gdy Steam udaje, że pad PlayStation to Xbox.
- Przy okazji: komentarz klasy `PauseScene` wrócił nad klasę (jak w kroku 261 na `main`).
- **Testy i weryfikacja:** `tests/systems/padLayout.test.ts`, `pauseMenu.test.ts`; `npm run build`; przeglądarka z podstawionym DualSense (menu, HUD, pauza, przełączanie wyboru); `npm run smoke`. **Nie sprawdzone na prawdziwym padzie.** Tylko `lab`; do `main` na słowo właściciela.

## Krok 263 (laboratorium, gałąź `lab`): w co-opie „Kontynuuj” nie zamienia sterowania `#coop` `#sterowanie` `#blad` `#ocena`

- **Zgłoszenie właściciela (27.12):** po zajrzeniu w przedmioty w co-opie i wyjściu do menu, po wznowieniu jego postać się nie ruszała — sterowanie przeskoczyło z pada na klawiaturę.
- **Przyczyna:** zapis pamięta partnera, ale nie urządzenia, a „Kontynuuj” zawsze dawało P1 klawiaturę z myszą i P2 pada (`coopFromSave`). Same „Moje przedmioty” i „Wznów” z pauzy działały dobrze (sprawdzone).
- **Teraz:** gra pamięta urządzenia z ostatniego co-opu, dopóki karta przeglądarki jest otwarta (`systems/coopResume.ts`). Po odświeżeniu strony albo odłączeniu pada „Kontynuuj” pokazuje ekran „WRACAMY DO GRY”: dwaj bohaterowie z zapisu, każdy dołącza swoim urządzeniem; kto wybierze bohatera P1, jest P1. Run z botem bez zmian.
- **Testy i weryfikacja:** `tests/systems/coopResume.test.ts`; `npm run build`; przeglądarka z podstawionym padem (pauza → przedmioty → wznów, menu → Kontynuuj, odświeżenie → ekran dołączania); `npm run smoke -- --coop` (2 piętra) bez błędów. Tylko `lab`; do `main` na słowo właściciela.
