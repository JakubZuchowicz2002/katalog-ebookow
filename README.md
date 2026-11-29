# Katalog e-booków z ograniczonym dostępem

Aplikacja internetowa umożliwiająca przeglądanie katalogu e-booków, rejestrację użytkowników, zarządzanie kontem oraz zakup i pobieranie publikacji cyfrowych. Projekt został zrealizowany z wykorzystaniem Next.js i usług Google Cloud.

System wykorzystuje mechanizmy kontroli dostępu, dzięki którym pliki EPUB są dostępne wyłącznie dla użytkowników posiadających aktywny zakup.

## Technologie

### Aplikacja
- Next.js 16
- React
- TypeScript
- CSS Modules
- Firebase Authentication
- Firebase Admin SDK
- Cloud Firestore

### Infrastruktura Google Cloud
- Cloud Run – środowisko uruchomieniowe aplikacji.
- Cloud Storage – przechowywanie plików EPUB.
- Cloud CDN – dystrybucja plików i weryfikacja podpisanych ciasteczek dostępowych.
- External Application Load Balancer – obsługa ruchu przychodzącego.
- Cloud Armor – filtrowanie i blokowanie nieautoryzowanych żądań.
- Cloud KMS – zarządzanie kluczami szyfrującymi.
- Secret Manager – bezpieczne przechowywanie klucza podpisującego ciasteczka CDN.
- Cloud Logging – rejestrowanie zdarzeń i żądań.
- Cloud Monitoring – monitorowanie infrastruktury.

## Funkcjonalności

### Użytkownicy
- Rejestracja i logowanie.
- Uwierzytelnianie za pomocą Firebase Authentication.
- Profil użytkownika.
- Role użytkowników i rozdzielenie uprawnień.
- Portfel demonstracyjny.

### Katalog i biblioteka
- Przeglądanie opublikowanych e-booków.
- Wyświetlanie szczegółów publikacji.
- Zakup książek z wykorzystaniem środków demonstracyjnych.
- Biblioteka zakupionych publikacji.
- Zapisywanie książek na później.
- Usuwanie książek z listy zapisanych.
- Czytanie i pobieranie zakupionych publikacji EPUB.

### Panel administracyjny i redakcyjny
- Zarządzanie użytkownikami.
- Zarządzanie środkami użytkowników.
- Zarządzanie publikacjami.
- Rozdzielenie uprawnień administratora i redaktora.

## Model bezpieczeństwa

Dostęp do plików EPUB jest kontrolowany na kilku poziomach.

1. Użytkownik uwierzytelnia się za pomocą Firebase Authentication.
2. Backend aplikacji weryfikuje token Firebase.
3. Aplikacja sprawdza w Cloud Firestore, czy użytkownik posiada aktywny zakup danej publikacji.
4. Po pozytywnej weryfikacji aplikacja generuje podpisane ciasteczko Cloud CDN.
5. Cloud Armor kontroluje żądania kierowane do zasobów EPUB.
6. Cloud CDN weryfikuje podpis, termin ważności i zakres ścieżki ciasteczka.
7. Pliki są udostępniane wyłącznie po pomyślnej weryfikacji dostępu.

Lista zapisanych książek nie przyznaje uprawnień do pobierania ani czytania publikacji. Dostęp do treści wymaga aktywnego zakupu.

### Przechowywanie plików

Pliki EPUB przechowywane są w prywatnym Cloud Storage. Dostęp do zasobów jest kontrolowany przez Cloud CDN i mechanizm podpisanych ciasteczek.

Zastosowano:
- Uniform bucket-level access.
- Public Access Prevention.
- Szyfrowanie z wykorzystaniem Cloud KMS.
- Oddzielenie opublikowanych publikacji od plików roboczych.

## Monitorowanie i logowanie

Do monitorowania działania systemu wykorzystywane są Cloud Logging i Cloud Monitoring.

Rejestrowane i analizowane są między innymi:
- poprawne pobrania plików EPUB (HTTP 200);
- odmowy dostępu wynikające z braku aktywnego zakupu (HTTP 403);
- żądania blokowane przez Cloud Armor;
- żądania obsługiwane przez aplikację Cloud Run.

Logi umożliwiają rozróżnienie odmów dostępu po stronie aplikacji od blokad na poziomie infrastruktury Google Cloud.

## Struktura projektu

```text
katalog-ebookow/
├── public/
├── scripts/
├── src/
│   ├── app/
│   │   ├── account/
│   │   ├── admin/
│   │   ├── api/
│   │   │   └── v1/
│   │   ├── book/
│   │   ├── catalog/
│   │   ├── editor/
│   │   ├── login/
│   │   ├── read/
│   │   └── register/
│   └── lib/
├── .env.local
├── Dockerfile
├── next.config.ts
├── package.json
└── README.md
```

## Uruchomienie lokalne

### Wymagania

- Node.js w wersji zgodnej z konfiguracją projektu.
- npm.
- Dostęp do skonfigurowanego projektu Firebase.
- Wymagane zmienne środowiskowe.

### Instalacja zależności

```bash
npm install
```

### Konfiguracja środowiska

Utwórz plik `.env.local` i uzupełnij wymagane zmienne środowiskowe dotyczące:

- konfiguracji Firebase;
- Firebase Admin SDK;
- adresu aplikacji;
- integracji z Cloud CDN;
- klucza podpisującego ciasteczka dostępu.

Nie należy umieszczać kluczy prywatnych, danych kont serwisowych ani innych poufnych danych w repozytorium.

### Uruchomienie serwera deweloperskiego

```bash
npm run dev
```

Aplikacja będzie dostępna pod adresem:

```text
http://localhost:3000
```

### Kompilacja produkcyjna

```bash
npm run build
```

Uruchomienie wersji produkcyjnej lokalnie:

```bash
npm run start
```

## Wdrożenie Google Cloud Run

Aplikacja jest wdrażana jako usługa Google Cloud Run.

Podstawowe informacje o środowisku:

| Parametr | Wartość |
|---|---|
| Usługa | `katalog-ebookow` |
| Region | `europe-central2` |
| Platforma | Google Cloud Run |
| Środowisko | Node.js |
| Baza danych | Cloud Firestore |
| Uwierzytelnianie | Firebase Authentication |

Wdrożenie z wykorzystaniem Google Cloud CLI:

```bash
gcloud run deploy katalog-ebookow --source . --region europe-central2
