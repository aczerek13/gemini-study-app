# 🎓 Gemini Akademia AI

Mobilna aplikacja edukacyjna (**Android / iOS — React Native + Expo** oraz **Web / PWA**) połączona z oficjalnym SDK **`@google/genai`**.

Wrzuć zdjęcie notatek, podręcznika, PDF, dokument Word (`.docx`) lub dowolny plik — **bez wpisywania promptów**. AI samo odczytuje zawartość, rozpoznaje poziom i zakres materiału, układa interaktywny plan nauki, tworzy autorskie zadania, quizy i fiszki oraz prowadzi sesję jako **Wykładowca** lub **Korepetytor**.

📱 **Pobierz na Androida (`.apk` — EAS Build):** https://expo.dev/accounts/aczerek13/projects/gemini-akademia-ai/builds/da4d0fd3-cad5-41a8-b9bc-a60c88a1b7a0  
🌐 **Wersja na żywo (Web / PWA na iPhone i Android):** https://gemini-study-app-mobile.vercel.app  
⚙️ **Backend API (Render):** https://gemini-akademia-server.onrender.com/api/health

---

## ✨ Najważniejsze funkcje

### 1. Konto Google, własny klucz AI Studio (BYOK) i dobór poziomu AI
- Logowanie adresem Gmail z ochroną konta własnym **PIN-em / hasłem** (szyfrowane `scrypt`), opcjonalnym **kodem zaproszenia (`INVITE_CODE`)** oraz wsparciem dla pełnego **Google OAuth 2.0** (`expo-auth-session` + `google-auth-library`).
- Wbudowane sprawdzanie klucza Google AI Studio na żywo (`/api/verify-key`) i przycisk szybkiego przejścia do https://aistudio.google.com/apikey — idealne do **wariantu dla znajomych (0 zł kosztów serwera)**.
- Mapowanie poziomu planu na silnik **`gemini-3.8-flash`** i budżet rozumowania (`ThinkingLevel`):

| Plan w aplikacji | Model Gemini | Tryb rozumowania | Zakres sesji |
| :--- | :--- | :--- | :--- |
| **Google Standard (Free)** | `gemini-3.8-flash` | `LOW` *(Fast)* | 4 pytania quizowe, 2 zadania otwarte, 5 fiszek |
| **Google One AI Plus** | `gemini-3.8-flash` | `MEDIUM` *(Thinking)* | 5 pytań quizowych, 3 zadania otwarte, 7 fiszek |
| **Google One AI Pro** | `gemini-3.8-flash` | `HIGH` *(Deep Pro)* | 6 pytań quizowych, 4 zadania otwarte, 8 fiszek |

### 2. Zero Promptów — wrzuć plik i od razu się ucz
Obsługuje **aparat**, **galerię zdjęć**, **PDF**, **DOCX**, pliki tekstowe (`.txt`, `.md`, `.csv`, `.json`) i kod źródłowy. Zaraz po przesłaniu pliku Gemini automatycznie generuje:
- **Analizę zakresu i poziomu trudności** (etap edukacji, skala `1–10`, szacowany czas nauki, kluczowe pojęcia),
- **Interaktywny Plan Nauki** — dotknięcie dowolnego modułu od razu uruchamia jego omówienie lub ćwiczenie,
- **Autorskie zadania otwarte** z podpowiedziami, ocenianiem odpowiedzi przez AI (`0–100 pkt`) i przyciskami generowania kolejnych zadań (*Łatwiejsze / Kolejne / Trudniejsze*),
- **Interaktywny Quiz ABCD** z natychmiastowym wyjaśnieniem oraz **Fiszki** do powtórek.

### 3. Dwa tryby prowadzenia sesji (przełączane na żywo)
- **🎓 Wykładowca** — prowadzi uporządkowany wykład, tłumaczy teorię, definicje i rozwiązane przykłady krok po kroku.
- **🧠 Korepetytor** — uczy aktywnie 1-na-1 metodą sokratejską, zadaje pytania naprowadzające i daje wskazówki zamiast gotowych odpowiedzi.

---

## 📱 Instalacja na telefonie (dla znajomych)

- **iPhone (iOS) oraz Android (bez instalacji ze sklepu — PWA):**
  Otwórz https://gemini-study-app-mobile.vercel.app w Safari (iOS) lub Chrome (Android) → wybierz **Dodaj do ekranu początkowego / głównego**. Aplikacja uruchamia się pełnoekranowo jak natywna apka.
- **Natywny plik `.apk` na Androida (EAS Build):**
  ```powershell
  cd mobile
  npx.cmd eas-cli login
  npx.cmd eas-cli build -p android --profile preview
  ```
- **Natywna aplikacja iOS (TestFlight — wymaga konta Apple Developer):**
  ```powershell
  cd mobile
  npx.cmd eas-cli build -p ios --profile ios-preview
  ```

Więcej szczegółów dotyczących hostingu i udostępniania znajdziesz w [UDOSTEPNIANIE_ZNAJOMYM.md](./UDOSTEPNIANIE_ZNAJOMYM.md).

---

## 💻 Uruchomienie lokalne (Development)

### Struktura projektu
- `server/` — Backend API (**Node.js + Express + TypeScript + `@google/genai`**)
- `mobile/` — Aplikacja mobilna i Web (**React Native + Expo SDK 58 + TypeScript**)
- `render.yaml` — Blueprint automatycznego wdrożenia backendu na Render.com
- `mobile/vercel.json` — Konfiguracja wdrożenia Web/PWA na Vercel
- `mobile/eas.json` — Konfiguracja budowania `.apk` (Android) oraz iOS w Expo EAS

### Start na Windows
1. Opcjonalnie ustaw `GEMINI_API_KEY` w `server/.env` (lub zostaw puste i wklej klucz w samej aplikacji).
2. Uruchom `start-all.bat` albo odpal w dwóch terminalach:

```powershell
# Terminal 1 — Backend API (port 4000)
cd server
npm.cmd install
npm.cmd run dev

# Terminal 2 — Aplikacja mobilna Expo
cd mobile
npm.cmd install
npm.cmd start
```
*(W terminalu Expo zeskanuj kod QR w aplikacji **Expo Go** lub naciśnij `w`, aby otworzyć podgląd w przeglądarce).*
