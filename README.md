# PlanDiff CSV

Narzędzie webowe do porównywania rewizji harmonogramów MS Project (`.mpp` wyeksportowanych do `.csv`) oraz analizy trendów czasowych i postępu prac dla 2–12 wersji pliku.

**Wykonał:** Artur Wierzbicki

---

## Główne funkcje

- **Porównanie A vs B** — zestawienie dwóch rewizji harmonogramu z wykrywaniem zmian dat, czasu trwania, `% wykonania`, ścieżki krytycznej oraz zapasów.
- **Odporność na zmianę GUID** — łączenie zadań między rewizjami po kluczu logicznym (`WBS + znormalizowana nazwa`) z jednoczesną diagnostyką zmian identyfikatora `GUID`.
- **Historia i trendy (2–12 rewizji CSV)** — wizualizacja przesunięć terminów `Start` / `Koniec`, czasu trwania oraz `% wykonania` w formie osi czasu (paski Gantta) wraz z filtrem poddrzewa WBS.
- **Eksport / wydruk do PDF** — układ dostosowany do druku poziomego (`@media print`) z zachowaniem kolorów pasków trendu oraz stopki autora.
- **Gotowe makro VBA (`Modul1CSV.bas`)** — moduł do MS Project umożliwiający powtarzalny, wsadowy eksport plików `.mpp` do ujednoliconego formatu `.csv` (separator `;`, kodowanie UTF-16 LE).

---

## Jak wyeksportować pliki `.mpp` do `.csv` (makro VBA)

1. Pobierz plik **`Modul1CSV.bas`** (znajduje się w katalogu `public/` lub pod przyciskiem **„Pobierz .BAS”** w aplikacji).
2. Otwórz MS Project i przejdź do edytora VBA skrótem **`Alt + F11`**.
3. Wybierz **`File -> Import File...`** (`Plik -> Importuj plik...`) i wskaż pobrany plik `Modul1CSV.bas`.
4. W kodzie makra (`EksportujWieleMppDoCsv`) ustaw:
   - `folderPath` — katalog z plikami wejściowymi `.mpp`,
   - `outputFolderPath` — katalog docelowy na pliki wynikowe `.csv`.
5. Uruchom makro (`F5`) — wygenerowane pliki `.csv` są gotowe do wczytania w **PlanDiff CSV**.

---

## Uruchomienie lokalne (dla programisty)

Wymagany **Node.js** (wersja 18+):

```bash
# 1. Instalacja zależności
npm install

# 2. Uruchomienie serwera deweloperskiego
npm run dev

# 3. Budowanie wersji produkcyjnej
npm run build