# 🤝 Jak udostępnić aplikację znajomym (0 zł kosztów dla Ciebie)

Aplikacja jest już skonfigurowana pod **Wariant dla Znajomych**:
- **Ty płacisz 0 zł za AI** — zostawiasz `GEMINI_API_KEY` na serwerze puste. Każdy znajomy przy pierwszym wejściu klika w aplikacji przycisk **„🔑 Pobierz darmowy klucz z Google AI Studio ↗”**, generuje swój klucz na własnym koncie Google w 10 sekund i wkleja go w aplikacji (przycisk **„Sprawdź”** od razu testuje, czy klucz działa).
- **Każdy znajomy ma osobne konto chronione własnym PIN-em/hasłem** (+ możesz ustawić wspólny `INVITE_CODE`, np. `ekipa2026`, żeby nikt obcy z internetu nie zakładał kont).

---

## Krok 1: Wrzuć projekt na GitHub i odpal darmowy serwer (Render.com)

1. Wrzuć folder `gemini-study-app` jako repozytorium na swoje konto **GitHub**.
2. Wejdź na https://render.com (darmowe konto), kliknij **New +** → **Blueprint** i wskaż to repozytorium (Render sam wykryje plik `render.yaml`).
3. W zakładce **Environment** na Renderze możesz wpisać `INVITE_CODE` (np. `znajomi123`), a `GEMINI_API_KEY` zostaw **puste**.
4. Po ~2 minutach dostaniesz stały adres swojego serwera, np.:
   `https://gemini-akademia-server.onrender.com`

---

## Krok 2: Wyślij aplikację znajomym na telefon (masz 2 darmowe sposoby naraz!)

### Sposób A — Link na każdy telefon (iPhone + Android jako aplikacja Web/PWA — najszybszy!)
1. Wejdź na https://vercel.com (darmowe konto) → **Add New Project** → wybierz swoje repozytorium z GitHuba.
2. Jako **Root Directory** ustaw `mobile`.
3. W **Environment Variables** dodaj jedną zmienną:
   - `EXPO_PUBLIC_API_URL` = `https://gemini-akademia-server.onrender.com` *(Twój adres z Kroku 1)*
4. Kliknij **Deploy**. Dostaniesz link (np. `https://gemini-akademia.vercel.app`), który wysyłasz znajomym na Messengerze/Discordzie:
   - Na **iPhonie (Safari)**: *Udostępnij* → **Dodaj do ekranu początkowego** (instaluje się jak aplikacja!).
   - Na **Androidzie (Chrome)**: *Menu (⋮)* → **Dodaj do ekranu głównego**.

### Sposób B — Natywny instalator `.apk` na Androida (z aparatem i powiadomieniami)
Dzięki gotowemu plikowi `mobile/eas.json` możesz zbudować plik `.apk` w darmowej chmurze Expo (bez instalowania Android Studio):
```powershell
cd g:\Projekty\ZabawaAG\gemini-study-app\mobile
npx.cmd eas-cli login
# Ustaw adres swojego serwera z Kroku 1 w pliku mobile/.env:
# EXPO_PUBLIC_API_URL=https://gemini-akademia-server.onrender.com
npx.cmd eas-cli build -p android --profile preview
```
Po zakończeniu chmura Expo wygeneruje **link oraz kod QR do pobrania pliku `.apk`**, który wysyłasz znajomym z Androidem!

---

## Co robi znajomy po otwarciu aplikacji? (30 sekund)
1. Wybiera swój plan (**Free / Google One AI Plus / Google One AI Pro**).
2. Klika **„🔑 Pobierz darmowy klucz z Google AI Studio ↗”** → loguje się swoim kontem Google → klika *Create API key* → wkleja klucz i klika **„Sprawdź”**.
3. Wpisuje swój Gmail + ustala swój PIN i klika **Wejdź do aplikacji**.
4. Robi zdjęcie notatek lub wrzuca PDF — AI automatycznie odpala sesję nauki!
