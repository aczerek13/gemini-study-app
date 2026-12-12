# 🎓 Gemini Akademia AI — Mobilna Aplikacja Edukacyjna (React Native + Expo + Gemini API)

Mobilna aplikacja na **Android / iOS (Expo)** oraz **Web**, połączona z oficjalnym SDK **`@google/genai`**.

## Najważniejsze funkcje
1. **Autoryzacja konta Google + Dobór modelu AI wg poziomu subskrypcji**:
   - Obsługa logowania Google OAuth 2.0 (`expo-auth-session` + weryfikacja tokenu po stronie backendu przez `google-auth-library`) oraz szybkiego trybu konta deweloperskiego do natychmiastowych testów w Expo Go.
   - Automatyczne mapowanie planu konta na silnik AI:
     - **Google Standard (Free)** → `gemini-2.5-flash`
     - **Google One AI Plus** → `gemini-2.5-flash` z aktywnym budżetem rozumowania (`thinkingBudget: 2048`) i powiększoną pulą zadań
     - **Google One AI Pro** → `gemini-2.5-pro` z głębokim rozumowaniem (`thinkingBudget: 4096`)
   - Opcja wklejenia własnego klucza Google AI Studio (**BYOK**) bezpośrednio w Ustawieniach aplikacji na telefonie.
2. **Zero Promptów — wrzuć dowolny plik i od razu rozpocznij sesję**:
   - Obsługa **zdjęć z aparatu**, **galerii**, **PDF-ów**, dokumentów **Word (`.docx`)**, plików tekstowych (`.txt`, `.md`, `.csv`, `.json`) oraz **kodu źródłowego**.
   - Po wybraniu pliku AI automatycznie:
     - odczytuje treść, wykresy, wzory i notatki,
     - rozpoznaje przedmiot, etap edukacji i poziom trudności (`1–10`),
     - układa interaktywny **Plan Nauki** podzielony na moduły (kliknięcie modułu uruchamia jego omówienie bez pisania promptu),
     - generuje **autorskie zadania otwarte** (z podpowiedziami i sprawdzaniem odpowiedzi przez AI na skali `0–100 pkt`),
     - tworzy **interaktywny Quiz ABCD** z wyjaśnieniami oraz **Fiszki** do powtórek.
3. **Dwa tryby prowadzącego: Wykładowca vs Korepetytor**:
   - **🎓 Wykładowca** — prowadzi uporządkowany wykład, tłumaczy teorię, definicje i rozwiązane przykłady krok po kroku.
   - **🧠 Korepetytor** — uczy aktywnie 1-na-1 metodą sokratejską, zadaje pytania naprowadzające i daje wskazówki zamiast gotowców.
   - Roli można używać domyślnie z Ustawień lub przełączać ją **na żywo w trakcie trwającej sesji**.

---

## Szybkie uruchomienie

### 1. Klucz Gemini API
Pobierz klucz z https://aistudio.google.com/apikey i wpisz go w `server/.env`:
```env
GEMINI_API_KEY=AIzaSy...
```
*(Alternatywnie możesz wkleić klucz bezpośrednio na ekranie logowania lub w **Ustawieniach** w aplikacji mobilnej).*

### 2. Start jednym kliknięciem (Windows)
Uruchom plik `start-all.bat` lub w dwóch terminalach:

**Terminal 1 — Backend API (port 4000):**
```powershell
cd g:\Projekty\ZabawaAG\gemini-study-app\server
npm.cmd run dev
```

**Terminal 2 — Aplikacja mobilna Expo:**
```powershell
cd g:\Projekty\ZabawaAG\gemini-study-app\mobile
npm.cmd start
```
- **Na telefonie (Android / iOS)**: zainstaluj **Expo Go** ze sklepu Google Play / App Store i zeskanuj kod QR z terminala (aplikacja automatycznie wykryje lokalny adres IP komputera w sieci Wi-Fi).
- **W przeglądarce (podgląd Web)**: naciśnij klawisz `w` w terminalu Expo lub uruchom `npm.cmd run web`.

### 3. (Opcjonalnie) Pełne produkcyjne Google OAuth 2.0
Aby włączyć natywne okno Google Sign-In OAuth:
1. W Google Cloud Console utwórz **OAuth 2.0 Client ID** (Web / Android / iOS).
2. Wpisz identyfikator klienta w `server/.env` (`GOOGLE_CLIENT_ID=...`) oraz w `mobile/.env` (`EXPO_PUBLIC_GOOGLE_CLIENT_ID=...`).
