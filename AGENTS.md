# Hinweise für Agents

Diese Regeln gelten für alle Agents (Claude, Codex und andere), die an diesem
Repository arbeiten.

## CI pflegen

Die CI liegt in `.github/workflows/ci.yml` und läuft bei jedem Pull Request und
jedem Push auf `master`. Sie prüft:

- **Client:** Typecheck, oxlint, ESLint, Vitest, Build, Playwright-E2E (Chromium)
- **Server:** Typecheck, Build

Wer das Projekt erweitert, hält die CI im selben Pull Request aktuell. Konkret:

- **Neue Prüfung oder neues Skript:** Kommt ein neues `package.json`-Skript für
  Tests, Lint oder Build dazu, den passenden Schritt in `ci.yml` ergänzen.
- **Neue Tests:** Vitest-Tests unter `client/src/**/__tests__` und E2E-Tests
  unter `client/e2e` laufen automatisch mit. Sobald der Server Tests bekommt,
  einen Testschritt im Job `server` ergänzen. Brauchen sie eine Datenbank,
  MongoDB als Service-Container im Job starten.
- **Neues Paket oder Verzeichnis:** Einen eigenen Job anlegen oder einen
  bestehenden erweitern, inklusive `npm ci` und Cache auf die richtige
  `package-lock.json`.
- **Node-Version:** Bei Änderungen an `engines` in `package.json` auch
  `NODE_VERSION` in `ci.yml` anpassen.
- **Neue Umgebungsvariablen:** Was die Tests brauchen, in `ci.yml` mit
  Testwerten setzen. Niemals echte Geheimnisse eintragen, dafür GitHub Secrets
  verwenden.
- **Lint in der CI nie mit `--fix`:** Die CI soll Fehler melden, nicht still
  korrigieren.

Eine rote CI wird behoben, nicht umgangen: keine Tests überspringen, keine
Schritte entfernen und keine Regeln abschalten, nur damit sie grün wird. Ist das
ausnahmsweise nötig, im Pull Request begründen.

## Vor dem Push prüfen

Vor jedem Push dieselben Prüfungen lokal laufen lassen:

```sh
npm run type-check
cd client && npx oxlint . --deny-warnings && npx eslint . --max-warnings 0
npx playwright test --project=chromium
```

## Arbeitsweise mit Git

- Änderungen auf einem eigenen Branch machen und per Pull Request nach `master`
  bringen, damit die CI sie prüft.
- Im Arbeitsverzeichnis können Änderungen anderer Sitzungen liegen. Nur die
  eigenen Dateien committen. Für parallele Arbeit einen eigenen Worktree
  verwenden, statt den Branch im gemeinsamen Verzeichnis zu wechseln.

## Offene Punkte

Siehe `README.md`, Abschnitte „Vor dem Deployment“ und „Später ergänzen“.
