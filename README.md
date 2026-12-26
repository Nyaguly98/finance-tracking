# haushaltsbuch

## Designvorlage für neue Seiten

Das Login gibt den Stil vor. Dunkle violette Flächen, violett-blaue Verläufe
und die Schrift Inter sind zentral in `client/src/main.css` hinterlegt.
Neue Seiten mit Navigation erhalten den Seitenrahmen und die Inhaltsbreite
automatisch über `App.vue`. `Dashboard-Vue.vue` zeigt ein Beispiel.

- Für Inhaltskarten `app-card` und für Formularfelder `field-surface` verwenden.
- Für Aktionen die vorhandene `Button`-Komponente verwenden. Der Standard-Button
  nutzt den Verlauf des Login-Buttons.
- Für Texte und Flächen die Theme-Klassen wie `text-foreground`,
  `text-muted-foreground` und `bg-card` verwenden.

## Backend

Das Express-Backend liegt in `server` und verwendet TypeScript.
Als Datenbankanbindung wird MongoDB mit Mongoose verwendet.

```sh
cd server
npm install
copy .env.example .env
npm run dev
```

Die API läuft standardmäßig unter `http://localhost:3000`. Zum Prüfen steht
`GET /api/health` bereit.

In `server/.env` muss `MONGODB_URI` auf eine lokale MongoDB-Instanz oder einen
MongoDB-Atlas-Cluster zeigen. Der Server startet erst, wenn die Verbindung zur
Datenbank erfolgreich hergestellt wurde.

### Offener Punkt für den Produktivstart

Für die Bestätigungsmails noch einen SMTP-Anbieter auswählen, die Absenderdomain
verifizieren und die SMTP-Zugangsdaten, `MAIL_FROM` und die öffentliche
`CLIENT_ORIGIN` gemäß `server/.env.example` konfigurieren. Anschließend den
Bestätigungslink mit einem echten Postfach testen.

### Vor dem Deployment

- **Rate-Limit hinter einem Reverse-Proxy:** Die Login-, Registrierungs- und
  Rücksetz-Limits zählen pro IP-Adresse. Läuft der Server hinter einem Proxy
  (Nginx, Load Balancer, Hosting-Plattform), in `server/src/app.ts`
  `app.set('trust proxy', <Anzahl der Proxys>)` setzen. Sonst teilen sich alle
  Nutzer die IP des Proxys und damit ein gemeinsames Limit (z. B. 15
  Login-Versuche pro 15 Minuten für alle zusammen).

### Verschlüsselung der Einträge

Name, Betrag, Gesamtsumme und Notiz von Einnahmen und Ausgaben werden im Server
mit AES-256-GCM verschlüsselt, bevor sie in MongoDB landen
(`server/src/encryption.ts`). Art, Intervall, Kategorie und Datum bleiben lesbar,
weil die Datenbank danach sortiert und filtert. Jeder verschlüsselte Wert ist an
Konto und Feld gebunden und lässt sich nicht in ein anderes Konto kopieren.

- **Schlüssel:** `DATA_ENCRYPTION_KEYS` in `server/.env` (Format und Befehl zum
  Erzeugen siehe `server/.env.example`). Ohne gültigen Schlüssel startet der
  Server nicht.
- **Sichern:** Geht der Schlüssel verloren, sind alle Einträge unwiderruflich
  unlesbar. Den Schlüssel getrennt von den Datenbank-Backups aufbewahren, z. B.
  in einem Passwortmanager oder Secret-Manager des Hostings.
- **Rotieren:** Neuen Schlüssel mit neuer ID vorne anstellen, z. B.
  `2:<neu>,1:<alt>`. Neue Werte nutzen Schlüssel 2, alte bleiben lesbar. Den alten
  Schlüssel erst entfernen, wenn alle Einträge neu verschlüsselt sind (dafür gibt
  es noch kein Skript).
- **Kommunikation:** Gegenüber Nutzern von „verschlüsselt gespeichert“ sprechen,
  nicht von Ende-zu-Ende-Verschlüsselung. Der Server kann die Daten mit dem
  Schlüssel lesen.
- **Vor dem Deployment:** Zusätzlich die Festplattenverschlüsselung des
  Datenbank-Hostings aktivieren (bei MongoDB Atlas Standard) und die Verbindung zur
  Datenbank per TLS absichern.

### Später ergänzen

- **Nutzungsbedingungen und Datenschutz:** Der Link im Registrierungsformular
  (`client/src/Login-Register.vue`) zeigt noch auf `#`. Sobald die Texte
  vorliegen, die Seiten anlegen und dort verlinken.

### Sitzungseinstellungen

Nach 30 Minuten Inaktivität wird die Sitzung gesperrt. Eine persönliche Einstellung
für die Inaktivitätssperre ist für die Kontoeinstellungen vorgesehen.

This template should help get you started developing with Vue 3 in Vite.

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Vue (Official)](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Recommended Browser Setup

- Chromium-based browsers (Chrome, Edge, Brave, etc.):
  - [Vue.js devtools](https://chromewebstore.google.com/detail/vuejs-devtools/nhdogjmejiglipccpnnnanhbledajbpd)
  - [Turn on Custom Object Formatter in Chrome DevTools](http://bit.ly/object-formatters)
- Firefox:
  - [Vue.js devtools](https://addons.mozilla.org/en-US/firefox/addon/vue-js-devtools/)
  - [Turn on Custom Object Formatter in Firefox DevTools](https://fxdx.dev/firefox-devtools-custom-object-formatters/)

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) to make the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vite.dev/config/).

## Project Setup

```sh
cd client
npm install
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Type-Check, Compile and Minify for Production

```sh
npm run build
```

### Run Unit Tests with [Vitest](https://vitest.dev/)

```sh
npm run test:unit
```

### Run End-to-End Tests with [Playwright](https://playwright.dev)

```sh
# Install browsers for the first run
npx playwright install

# When testing on CI, must build the project first
npm run build

# Runs the end-to-end tests
npm run test:e2e
# Runs the tests only on Chromium
npm run test:e2e -- --project=chromium
# Runs the tests of a specific file
npm run test:e2e -- tests/example.spec.ts
# Runs the tests in debug mode
npm run test:e2e -- --debug
```

### Lint with [ESLint](https://eslint.org/)

```sh
npm run lint
```
