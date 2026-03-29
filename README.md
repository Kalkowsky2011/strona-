# Streamer Hub

Strona streamera z:

- publicznym frontendem dla widzow
- osobnym panelem `/admin`
- backendem zapisujacym konfiguracje po stronie serwera
- logowaniem admina przez login i haslo
- logowaniem widzow przez Twitch
- systemem punktow i sklepem

## Jak uruchomic

1. Najprostsze uruchomienie:

```powershell
node server.js
```

Domyslny panel admina bedzie wtedy mial:

- login: `MaksymilianKalka`
- haslo: `Maksymilian11`

2. Jesli chcesz kiedys zmienic haslo, wygeneruj hash swojego hasla:

```powershell
node generate-password-hash.js moje_haslo
```

3. Skopiuj wynik i uruchom serwer z innymi danymi admina:

```powershell
$env:ADMIN_USERNAME="twoj_login"
$env:ADMIN_PASSWORD_HASH="TU_WKLEJ_HASH"
node server.js
```

4. Otworz:

- `http://localhost:3000/` - publiczna strona
- `http://localhost:3000/admin` - panel admina

Jesli nie ustawisz zmiennych srodowiskowych, serwer odpali sie z domyslnym kontem `MaksymilianKalka / Maksymilian11`.

## Jak dziala panel admina

1. Wejdz na `/admin`.
2. Zaloguj sie loginem i haslem ustawionym w zmiennych srodowiskowych.
3. Backend zaklada sesje `HttpOnly` w ciasteczku.
4. Tylko zalogowany admin moze pobierac i zapisywac konfiguracje przez `/api/admin/config`.
5. Publiczna strona nie ma juz panelu konfiguracji.

## Jak ustawic logowanie Twitch dla widzow

1. Wejdz do panelu Twitch Developers i utworz aplikacje.
2. Skopiuj `Client ID`.
3. Ustaw `OAuth Redirect URL` na `http://localhost:3000/`.
4. Zaloguj sie do `/admin`.
5. W panelu wpisz:
   - `Twitch Client ID`
   - `Twitch Redirect URI`
6. Zapisz zmiany.

## Jak dziala system widzow

1. Widz klika `Zaloguj przez Twitcha`.
2. Twitch przekierowuje go z powrotem na strone.
3. Strona tworzy lokalny profil punktow przypisany do konta Twitch w tej przegladarce.
4. Po zalogowaniu widz moze odebrac dzienne punkty i wydawac je w sklepie.

## Gdzie zapisuja sie dane

- konfiguracja strony: `data/config.json`
- lokalne profile widzow po stronie frontendu: `localStorage`

## Ograniczenie obecnej wersji

Panel admina i konfiguracja sa juz chronione po stronie serwera, ale punkty widzow nadal sa lokalne w przegladarce. Jesli pozniej zechcesz miec wspolne punkty dla wszystkich uzytkownikow, trzeba bedzie przeniesc tez system widzow do bazy danych.
