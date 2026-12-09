# SPEC – Bezugsraum-FlatFile-KBS

Stand: v0.18 (link-Ausgabe, data-if=pages, where-Literale, Liste-in-Liste, Prüf-Fehlalarme)
Zweck: Verbindlicher Vertrag zwischen Core (Backend, Renderer, Export), KI und Projektdaten.
Alles, was hier steht, gilt für Cursor, für die spätere KI-Führung und für das Beispielprojekt.

---

## 1. Grundprinzipien

- **Kein Server, kein Node, kein Build.** Backend und Website bestehen aus HTML, CSS und Vanilla-JS.
- **Dateizugriff nur über die File System Access API** (Chrome/Edge). Der Nutzer wählt einmal den Projektordner, danach liest und schreibt das Backend dort.
- **Daten sind Text.** Alle Konfiguration und Inhalte liegen als JSON im Projektordner, lesbar für Mensch und KI.
- **Die KI baut Struktur, der Mensch pflegt Inhalte.** Die KI schreibt `schemas/`, `templates/`, `config/`. In `content/` schreibt sie nur bei der Erstbefüllung.
- **Templates bleiben der Prototyp.** Sie sind gültiges HTML, sehen im Browser aus wie der Prototyp und werden nur durch `data-`-Attribute ergänzt.

---

## 2. Technische Leitplanken (aus dem Machbarkeitstest)

1. **Keine ES-Module.** Chrome blockiert `<script type="module">` bei `file://`. Der Core nutzt klassische `<script src="…">`-Dateien und einen globalen Namespace `window.KBS`.
2. **Kein `fetch()` für Projektdateien.** Unter `file://` ist das blockiert. Jeder Zugriff auf Projektdateien läuft über `core/lib/fs.js`.
3. **`fs.js` ist die einzige Stelle, die Dateizugriff und Browser-Speicher kennt** (File System Access API, IndexedDB für den gemerkten Ordner). Alle anderen Module rufen nur dessen Funktionen auf – Dateien: `readJSON`, `writeJSON`, `readText`, `writeText`, `readBlob`, `writeBlob`, `stat`, `list`, `exists`, `ensureDir`, `copyDir`, `removeFile`, `removeDir`, `moveFile`; Ordner und Berechtigung: `isSupported`, `pickProject`, `restoreProject`, `requestPermission`, `getHandle`, `attachRoot` (Tests). So bleibt ein späterer Wechsel auf einen Mini-Server möglich. Allgemeine Browser-Funktionen wie `DOMParser`, Canvas oder `URL` dürfen auch andere Module nutzen.
4. **HTML-Verarbeitung über `DOMParser`,** nicht über Textersetzung mit regulären Ausdrücken.
5. **Keine externen Bibliotheken, keine CDNs.**
6. **Alle Fehler sichtbar machen,** nie still scheitern.
7. Unterstützte Browser fürs Backend: Chrome, Edge. Andere Browser bekommen eine klare Meldung.

---

## 2a. Modularer Aufbau des Core

Ziel: Jede Entscheidung soll sich später an genau einer Stelle korrigieren lassen.

### Module und ihre Zuständigkeit

```text
core/
├── lib/
│   ├── fs.js              # Dateizugriff (einzige Stelle mit Datei- und Speicherzugriff)
│   ├── slugs.js           # Slug-Regeln: Format, Umschrift, Eindeutigkeit, reservierte Namen
│   ├── schema.js          # Schemas lesen und prüfen
│   ├── content.js         # Inhalte lesen, schreiben, gegen Schema prüfen
│   ├── pages.js           # Seiten anlegen/duplizieren/Papierkorb/Sortieren; Abfrage queryPages (pages/count)
│   ├── validators.js      # Prüfregeln je Feldtyp (Register)
│   ├── render.js          # Renderer-Kern: lädt Template, ruft Direktiven auf
│   ├── directives/        # ein Baustein pro data-Markierung
│   │   ├── field.js       # data-field
│   │   ├── html.js        # data-html
│   │   ├── image.js       # data-image
│   │   ├── attr.js        # data-attr
│   │   ├── if.js          # data-if
│   │   ├── repeat.js      # data-repeat
│   │   ├── partial.js     # data-partial
│   │   ├── link.js        # data-link
│   │   ├── class.js       # data-class
│   │   ├── style.js       # data-style
│   │   ├── format.js      # data-format
│   │   └── count.js       # data-count
│   ├── paths.js           # Umrechnung relativer Pfade
│   ├── export.js          # Export nach dist/ (inkl. dryRun für pruefen.html)
│   ├── check.js           # Projektprüfung Templates ↔ Schemas ↔ Inhalt
│   ├── report.js          # Gruppierung Prüfbericht / Export-Meldungen
│   └── migrate.js         # geplant: Migrationen zwischen specVersions (Datei noch nicht vorhanden)
└── admin/
    ├── app.js             # Start und Orchestrierung
    ├── shell.js           # Layout, Kopfzeile, Meldezeile
    ├── pages.js           # Seitenliste
    ├── form.js            # Formular, Dirty-State, Speichern
    ├── preview.js         # Vorschau (austauschbar)
    ├── media.js           # Bild-Upload
    ├── styles.css
    └── fieldtypes/        # ein Baustein pro Feldtyp
        ├── text.js
        ├── textarea.js
        ├── image.js
        ├── repeater.js
        ├── date.js
        ├── reference.js
        ├── color.js
        ├── select.js
        └── link.js
```

Abhängigkeiten laufen nur in eine Richtung: `admin` → `lib`. Kein Modul in `lib` setzt voraus, dass `admin` geladen ist. Innerhalb von `lib` greift nur `fs.js` auf Dateien und Browser-Speicher zu.

### Register statt fester Verdrahtung

- **Direktiven:** Jede Datei in `directives/` meldet sich selbst an:
  `KBS.directives.register('field', { phase: 'value', apply(element, context) { … } })`.
  Phasen in fester Reihenfolge: `partial` → `structure` (repeat) → `condition` (if) → `value` (field, html, image, attr, class, link, style, format, count). Danach folgt die Pfad-Umrechnung durch den Renderer selbst. Innerhalb einer Phase gilt die Reihenfolge der Registrierung.
  Der Renderer kennt keine einzelne Markierung, er arbeitet nur das Register Phase für Phase ab. Eine neue Markierung ist eine neue Datei, die sich mit Phase registriert – ohne Änderung an `render.js`.
  Reserviert sind genau die Namen, die im Register stehen (`data-<name>`). Andere `data-`-Attribute werden ignoriert, nicht gewarnt.
- **Feldtypen:** Jede Datei in `fieldtypes/` meldet sich selbst an:
  `KBS.fieldtypes.register('text', { render(field, value, ctx), read(element), validate(field, value), reveal(element) })`.
  `reveal` macht nach Verlassen des Feldes oder beim Speichern die Fehler am Feld sichtbar.
  `ctx` liefert Hilfsfunktionen und Zustand (z. B. Medien-Upload, Meldungen, `disabled` im Nur-Lesen-Modus).
  Das Formular kennt keinen einzelnen Feldtyp. Ein neuer Feldtyp ist eine neue Datei und eine neue Zeile in der Tabelle in Abschnitt 5.4.
- **Prüfregeln:** Die Regeln je Feldtyp liegen in `lib/validators.js` als Register mit zwei Funktionen:
  `KBS.validators.register('text', { matches(field, value), validate(field, value) })`.
  - `matches` sagt nur, ob der Wert die **Form** des Feldtyps hat (z. B. String bei `text`, Objekt mit `src` bei `image`, Liste von Objekten bei `repeater`). Als „noch nicht gesetzt“ passen zu jedem Typ nur genau `undefined`, `null` und `""`. Alle anderen Werte – auch solche, die nach der Leer-Definition in 7.2 als „leer“ gelten (`{}`, `[]`, `false`, `{ "alt": "…" }`) – müssen die Form des Typs haben, sonst gilt 6.1b. Die Leer-Definition aus 7.2 dient nur der Pflichtprüfung und `data-if`, nie der Formprüfung.
  - `validate` liefert die Meldungen (Pflicht, Länge, Inhalt). Beim `repeater` prüft es jeden Eintrag mit den Regeln seiner Unterfelder.
  Das **Formular** entscheidet allein über `matches`, ob es den Feldtyp anzeigt oder den Platzhalter für unpassende Werte (6.1b). Es kennt dafür keinen Feldtyp namentlich.
  `content.js` prüft ausschließlich über dieses Register. Die Feldtypen im Backend rufen dieselben Regeln auf, statt eigene zu haben. Damit prüfen Backend und Export identisch – mit oder ohne geladenes `admin`. Jede Regel steht genau einmal im Code.
- **Kommunikation Formular ↔ Feldtyp** läuft nur über die drei Funktionen `render`, `read`, `validate` und über `ctx`. Zusätzliche Eigenschaften am DOM-Element sind nicht erlaubt; wird eine weitere Fähigkeit gebraucht, kommt sie als dokumentierte Funktion ins Register.
- Unbekannte Feldtypen erzeugen eine sichtbare Warnung, keinen Absturz.

### Migrationen

- Jede Änderung am Format von `content/`, `schemas/` oder `config/` erhöht `specVersion` um 1.
- Zu jeder Erhöhung gehört eine Funktion in `migrate.js`:
  `KBS.migrations[2] = function (projekt) { … }` hebt ein Projekt von Version 1 auf Version 2.
- Beim Öffnen eines Projekts vergleicht das Backend dessen `specVersion` mit der des Core. Ist das Projekt älter:
  1. Das Backend zeigt an, was sich ändert, und fragt nach.
  2. Es legt eine Sicherung an: `_backup/<datum>-v<alt>/` mit `config/`, `schemas/`, `content/`.
  3. Es führt die Migrationen nacheinander aus.
- Ist das Projekt neuer als der Core, öffnet das Backend es nur lesend und meldet das.
- Migrationen werden nie gelöscht, damit auch sehr alte Projekte angehoben werden können.

---

## 3. Ordnerstruktur eines Projekts

```text
/projekt-root
├── start.html          # Einstieg für Menschen (Doppelklick, ohne Server)
├── admin.html          # Einstieg Backend (Doppelklick)
├── pruefen.html        # Projektprüfung / Prüfmonitor (Doppelklick; schreibt config/pruefbericht.md)
├── SPEC.md             # dieses Dokument
├── README.md           # Orientierung für Mensch und übernehmende KI
├── CLAUDE.md           # Kurzregeln für Claude; verweist auf ki/SKILL.md
├── AGENTS.md           # Kurzregeln für Agents; verweist auf ki/SKILL.md
├── .cursor/rules/      # Cursor-Regeln (kbs.mdc)
├── PROJEKT.md          # Protokoll der Einrichtung (KI + Mensch)
├── REDAKTION.md        # Anleitung für die Redaktion (nach Übergabe)
├── docs/               # Entwicklungsdokumentation (Reviews u. a.) – nicht Teil eines Nutzerprojekts
├── ki/                 # Anleitung für die KI – Teil des Pakets
├── core/               # Motor – wird von der KI nie verändert
│   ├── admin/          # Oberfläche (CSS, JS)
│   └── lib/            # fs.js, schema.js, check.js, render.js, export.js, …
├── _prototype/         # Design-Prototyp, unverändert (Input)
├── config/
│   ├── site.json       # globale Einstellungen
│   ├── status.json     # Stand der KI-Einrichtung (siehe unten)
│   ├── pruefbericht.md # letzter Bericht von pruefen.html (Prüfmonitor; vom Export ignoriert)
│   └── pruefbericht.json # maschinenlesbare Kurzfassung desselben Berichts
├── schemas/            # Baupläne der Seitentypen
├── templates/          # HTML-Templates (eine Datei pro Seitentyp)
│   └── partials/       # wiederverwendbare Teile (header, footer)
├── assets/             # CSS, JS, Fonts, Design-Bilder aus dem Prototyp
├── content/
│   ├── global.json     # Inhalte globaler Bereiche (Header, Footer)
│   ├── pages/          # eine JSON-Datei pro Seite
│   └── media/          # hochgeladene Bilder
├── static/             # optional: Dateien, die unverändert in den Stamm von dist/ kopiert werden (.htaccess, robots.txt, favicon.ico)
└── dist/               # Export-Ergebnis – gehört allein dem Export, wird bei jedem Export vollständig neu erzeugt
```

**Während der Entwicklung** liegen im Repository die Prüfstände `beispiel/`, `beispiel-blog/` und `beispiel-blog-2/`. Es sind Projektordner mit `config/`, `schemas/`, `templates/`, `assets/`, `content/` (ohne `core/`, `admin.html`, `SPEC.md`, `_prototype/` – die liegen im Repository-Stamm). Das Backend öffnet sie nur lesend, sobald `erwartet/` vorhanden ist (Prüfstand-Schutz).

- `beispiel/` – schlichte Praxis-Site inkl. Soll-HTML in `erwartet/` (Renderer-/Export-Vergleich).
- `beispiel-blog/` – Blog aus Testlauf 1 **vor** Paket 3 (Regression; manuelle Listen/Text-Übergänge); `erwartet/` enthält nur einen Hinweis.
- `beispiel-blog-2/` – derselbe Blog **mit** Paket-3-Mitteln (`reference`, `pages`-Listen, `date`/`color`, …) inkl. Soll-HTML in `erwartet/` für Start, eine Kategorie und einen Beitrag.

Für manuelle Schreibtests dient `spielwiese/`.

`docs/` (inkl. `docs/reviews/`) ist Entwicklungsdokumentation und gehört nicht zu einem Nutzerprojekt. `ki/` ist Anleitung für die KI und Teil des ausgelieferten Pakets. Einstieg für die KI: `ki/SKILL.md` (Kurzverweise: `CLAUDE.md`, `AGENTS.md`, `.cursor/rules/kbs.mdc`).

### Repository (Werkstatt) und Nutzerpaket

Das **Git-Repository** ist die Werkstatt: neben dem auslieferbaren Kern liegen hier `tests/`, `beispiel/`, `spielwiese/`, `_spike/`, `docs/`, `werkzeuge/`, Reviews und dieses Entwicklungs-`README.md`.

Das **Nutzerpaket** (erzeugt mit `werkzeuge/paket-erstellen.sh` nach `build/kbs-paket/`) enthält nur, was ein Mensch für die Einrichtung braucht: `admin.html`, `start.html`, `pruefen.html`, `SPEC.md`, `CLAUDE.md`, `AGENTS.md`, `.cursor/rules/`, `core/`, `ki/` sowie Projektordner mit minimalem Gerüst (`_prototype/`, `assets/`, `templates/partials/`, `schemas/` inkl. `_global.json` mit leeren `groups`, `content/global.json` mit leeren `fields`, `content/pages/`, `content/media/`, `static/`, `config/site.json`). Nicht enthalten: Tests, Prüfstand, Spike, Docs, Repository-README, `Editorial-UX-Skill/`, `.git`.

### config/status.json

Maschinenlesbarer Stand der Einrichtung. Die KI legt die Datei in Station 0 an und aktualisiert sie nach jeder Station und an jedem Haltepunkt. Feldbedeutung und Beispiel: `ki/vorlagen/status-erklaerung.md`. Kurz:

| Feld | Bedeutung |
|---|---|
| `formatVersion` | Version dieses Formats (`1`) |
| `station` | aktuelle Station `0`–`5` |
| `stationName` | `ankommen`, `verstehen`, `markieren`, `bauen`, `ausprobieren`, `uebergeben` |
| `schritt` | `null` oder `1`–`8`: in Station 3 der zuletzt abgeschlossene Bauschritt; sonst `null` (siehe `ki/vorlagen/status-erklaerung.md`) |
| `haltepunkt` | `null` oder `seitenarten` / `bereiche` / `abnahme` |
| `wartetAufMensch` | KI wartet auf eine Entscheidung |
| `abgeschlossen` | Einrichtung beendet |
| `aenderungsbesuch` | spätere Änderung läuft |
| `aktualisiert` | ISO-Zeitpunkt |
| `hinweis` | ein Satz für Menschen |

Vorlage für den Inhalt: `ki/vorlagen/status.json`. Vorlage für `PROJEKT.md`: `ki/vorlagen/PROJEKT.md`.

### config/pruefbericht.md / pruefbericht.json

`pruefen.html` schreibt nach jeder Prüfung (und bei geänderten Projektdateien im Prüfmonitor) einen Bericht nach `config/pruefbericht.md` und parallel `config/pruefbericht.json`: Zeitstempel, Gesamtstatus (rot/gelb/grün), gebündelte Fehler und Hinweise. Die Kurzfassung zählt **Ursachen**, nicht Einzelfälle (z. B. „2 Hinweise“, nicht „30 gelb“). Gleiche Ursache mit mehreren Zielen wird ein Befund („2 Links zeigen auf Entwürfe: …“). Befunde aus Partials nennen das Partial und „betrifft alle N Seiten“. Abhilfe nur, wo sinnvoll – keine generische Abhilfe für grüne Einträge. Beide Dateien gehören nicht zur Website; der Export ignoriert sie.

---

## 4. config/site.json

```json
{
  "specVersion": 1,
  "name": "Beispielpraxis",
  "language": "de",
  "baseUrl": "",
  "admin": {
    "accent": "#2F5FFF"
  }
}
```

- `specVersion`: Version des Datenformats (ganze Zahl). Der Core prüft sie beim Laden.
- `baseUrl`: optional, z. B. `https://www.beispiel.de`, für spätere Sitemap und Canonical-Links.
- `admin` (optional): Einstellungen nur für das Backend. `admin.accent` ist eine Hex-Farbe für Knöpfe, aktive Seite, Fokus und Akzente. Fehlt sie, gilt die neutrale Standardfarbe. Erreicht die Farbe auf Knöpfen (weiße Schrift) keinen Kontrast von 4,5 : 1, berechnet das Backend automatisch eine dunklere Variante.

**Drei Versionen, nicht verwechseln:**
- `specVersion` (ganze Zahl, z. B. `1`) – Version des Datenformats. Steht in `site.json` und als `KBS.specVersion` im Core. Ändert sich nur bei Formatänderungen und löst Migrationen aus.
- `KBS.version` (z. B. `0.1.0`) – Version des Core-Codes. Wird bei Releases erhöht, unabhängig vom Stand dieses Dokuments.
- Der „Stand“ oben in diesem Dokument – nur Überarbeitungsstand der SPEC. Kein Code prüft ihn.

---

## 5. Schemas (Baupläne)

### 5.1 Seitentyp-Schema – `schemas/<typ>.json`

```json
{
  "type": "seite",
  "label": "Unterseite",
  "template": "seite.html",
  "creatable": true,
  "help": "Für alle normalen Inhaltsseiten.",
  "groups": [
    {
      "label": "Kopfbereich",
      "help": "Der obere Bereich mit Überschrift und Bild.",
      "fields": [
        { "id": "kopf_headline", "type": "text", "label": "Überschrift",
          "help": "Kurz und klar, höchstens 60 Zeichen.", "maxLength": 60, "required": true },
        { "id": "kopf_bild", "type": "image", "label": "Bild",
          "help": "Querformat, mindestens 1200 px breit." }
      ]
    }
  ]
}
```

`creatable` (optional, Standard `true`): Wenn `false`, erscheint dieser Seitentyp nicht unter „Neue Seite“ und lässt sich nicht duplizieren. Typisch für die Startseite.

### 5.2 Globales Schema – `schemas/_global.json`

Gleicher Aufbau, aber ohne `type` und `template`. Beschreibt Felder, die auf allen Seiten gelten (z. B. Footer-Adresse).

### 5.3 Regeln

- **Gruppen sind nur Darstellung.** Sie gliedern das Formular im Backend, haben aber keinen Einfluss auf Datenablage oder Template. Felder dürfen jederzeit zwischen Gruppen verschoben werden.
- **Feld-IDs sind pro Seitentyp eindeutig.** Empfohlen ist ein sprechendes Präfix nach Bereich: `hero_headline`, `kopf_bild`.
- **IDs sind stabil.** Eine Feld-ID wird nie umbenannt. Neue Felder dürfen jederzeit hinzukommen.
- **Entfernte Felder:** Inhalte bleiben in `content/` erhalten, das Backend zeigt sie als „verwaist“ an. Gelöscht wird nie automatisch.
- IDs: Kleinbuchstaben, Ziffern, Unterstrich. Keine Umlaute, keine Punkte.
- `help` ist bei jedem Feld erwünscht. Das ist der Hilfetext für die Redaktion.

### 5.4 Feldtypen

Schema-Optionen auf Seitentyp-Ebene: `creatable` (siehe 5.1).

| Typ | Wert in content | Optionen | Ab Schritt |
|---|---|---|---|
| `text` | `"string"` | `maxLength`, `required`, `placeholder` | 3 |
| `textarea` | `"string"` (Zeilenumbrüche erlaubt) | `maxLength`, `rows` | 3 |
| `image` | `{ "src": "media/datei.jpg", "alt": "…" }` | `maxWidth` (Standard 1600) | 3 |
| `repeater` | `[ { … }, { … } ]` | `fields`, `min`, `max`, `itemLabel` (ID des Unterfelds für die Kurzbeschriftung), `itemName` (Bezeichnung eines Eintrags, z. B. „Leistung“) | 3b |
| `date` | `"2026-11-28"` (ISO `YYYY-MM-DD`) | `required` | Blog |
| `reference` | Seiten-**ID** (String) bzw. mit `multiple: true` eine Liste von IDs | `targetType` (Seitentyp-ID, Pflicht), `multiple`, `max` | Blog |
| `color` | `"#2F5FFF"` (Hex, 3 oder 6 Stellen) | `required` | Blog |
| `select` | einer der Options-Werte (String) | `options` (Liste von Strings **oder** `{ value, label }`), `required` | Blog |
| `link` | siehe unten – zwei eindeutige Formen | – | Blog |
| `richtext` | `"<p>…</p>"` (eingeschränktes HTML) | – | später |
| `boolean` | `true/false` | – | später |

**`link` – genau eine von zwei Formen** (kein Raten zwischen ID und Pfad):
- Intern: `{ "page": "<seiten-id>", "label": "…", "newTab": false }`
- Extern: `{ "url": "https://…\|mailto:…\|tel:…\|#…", "label": "…", "newTab": false }`  
  Erlaubte `url`-Schemata wie bei sicheren URLs (7.2). Relative Projektpfade sind in `url` nicht vorgesehen.

**`reference`:** speichert immer die Seiten-`id`, nie den Slug. `targetType` begrenzt die Auswahlliste im Backend.

**`select.options`:** entweder `["a","b"]` (dann `value = label`) oder `[{ "value": "a", "label": "Anzeige A" }, …]`.

Ein `repeater` enthält eine eigene `fields`-Liste. Deren IDs müssen nur innerhalb des Repeaters eindeutig sein (`titel`, `text`). Verschachtelte Repeater sind in v1 nicht erlaubt. `specVersion` bleibt `1` (keine Migration).

---

## 6. Inhalte

### 6.1 Seiten – `content/pages/<id>.json`

```json
{
  "id": "ueber-uns",
  "type": "seite",
  "title": "Über uns",
  "slug": "ueber-uns",
  "description": "Lernen Sie das Team der Beispielpraxis kennen.",
  "parent": null,
  "order": 2,
  "inMenu": true,
  "status": "published",
  "fields": {
    "kopf_headline": "Wer wir sind",
    "kopf_bild": { "src": "media/team.jpg", "alt": "Das Team vor der Praxis" }
  }
}
```

- `id` = Dateiname, unveränderlich. Weicht `id` vom Dateinamen ab, meldet das Backend den Widerspruch und speichert unter dem Dateinamen – es entsteht nie eine zweite Datei.
- **Reservierte Seiten-IDs:** `global` und jede ID, die mit `_` beginnt (z. B. `_trash`). Beim Anlegen und Duplizieren weicht die Erzeugung mit Suffix aus (`global-2`, `_notiz-2`), damit keine Kollision mit dem Eintrag „Globale Inhalte“ oder internen Ordnern entsteht.
- `slug` = Teil der URL, Regeln siehe 6.1a.
- `description` = Beschreibung für Suchmaschinen (Meta-Description). Jede Seite hat sie, das Backend zeigt sie immer an.
- `parent` = nur für Seitenbaum und Navigation, **nicht** für die URL. Zeigt `parent` auf eine unbekannte Seite oder entsteht ein Zyklus, erscheint die Seite in der Seitenliste auf oberster Ebene mit Hinweis – sie wird nie unsichtbar.
- `status`: Nur der Wert `published` (genau so geschrieben) veröffentlicht eine Seite. Jeder andere Wert, auch ein fehlender, gilt als Entwurf. Entwürfe werden nicht exportiert.
- `fields` ist flach, Schlüssel = Feld-IDs aus dem Schema.

### 6.1a Slug-Regeln

- Erlaubt: Kleinbuchstaben `a–z`, Ziffern `0–9`, Bindestrich. Kein Bindestrich am Anfang oder Ende, keine doppelten Bindestriche. Maximal 60 Zeichen.
- Schlägt das Backend einen Slug aus dem Titel vor, schreibt es um: zuerst `ä → ae`, `ö → oe`, `ü → ue`, `ß → ss`, `æ → ae`, `œ → oe`, `ø → o`, `ł → l`; danach werden alle übrigen Akzente entfernt (`é → e`, `å → a`); Leerzeichen und Satzzeichen → Bindestrich. Leerraum am Rand wird beim Prüfen, Speichern und Export gleichermaßen entfernt bzw. als Fehler gewertet – ein Slug wird nie mit Leerzeichen gespeichert.
- Der Slug-Vorschlag erscheint bei neuen Seiten automatisch und bei bestehenden Seiten auf Knopfdruck („Aus Titel übernehmen“).
- **Eindeutig über alle Seiten,** Entwürfe eingeschlossen. Ein doppelter Slug ist ein Fehler an beiden Seiten.
- **Genau eine Seite hat den Slug `index`.** Sie ist die Startseite, muss veröffentlicht sein, und ihr Slug ist im Backend nicht änderbar – außer es gibt mehrere Seiten mit `index`; dann sind alle betroffenen Slug-Felder bearbeitbar, damit der Konflikt lösbar ist.
- **Reserviert:** `assets`, `media` (sie würden im Export mit den gleichnamigen Ordnern kollidieren).
- **Kollision mit `static/`:** Ein Slug kollidiert nur, wenn in der obersten Ebene von `static/` ein Ordner oder eine Datei **genau** diesen Namen trägt (ohne Endung, ohne Unterscheidung von Groß- und Kleinschreibung). `static/kontakt.pdf` und die Seite `kontakt` vertragen sich also; `static/kontakt/` und die Seite `kontakt` nicht. Die Meldung nennt die kollidierende Datei.
- **`static/` darf nicht enthalten:** `assets/`, `media/`, `index.html` in der obersten Ebene. Andernfalls blockiert der Export mit einer Meldung, die die Datei nennt.

### 6.1b Werte, die nicht zum Feldtyp passen

- Ein Wert, der nicht zur Form des Feldtyps passt (z. B. ein Objekt in einem `text`-Feld, Text in einem `image`-Feld, eine Liste in `textarea`), wird **nie umgewandelt**. Das Formular zeigt ihn wie einen unbekannten Feldtyp als ruhigen Platzhalter mit Hinweis („Dieser Inhalt passt nicht zum Feldtyp und bleibt unverändert“). Beim Speichern bleibt er unverändert.
- Auch ein `text`-Feld entfernt keine vorhandenen Zeilenumbrüche, die der Nutzer nicht selbst geändert hat.
- **Unbekannte Schlüssel bleiben erhalten:** zusätzliche Schlüssel in einer Seite (z. B. `seoTitle`), in `global.json` und in Bildobjekten (z. B. `focus`). Speichern schreibt auf eine Kopie der Originaldaten, statt sie neu aufzubauen.
- **Geltungsbereich:** Diese Regeln gelten für alle Werte – Schema-Felder **und** Seiteneigenschaften (`title`, `description`, `slug`, `status`, `parent`, `order`, `inMenu`) **und** die Hülle `fields` selbst.
- **Beschädigte Dateien:** Ist eine Seiten-JSON oder `global.json` nicht lesbar (ungültiges JSON) oder ist `fields` kein Objekt (fehlt, ist Liste oder Text), öffnet das Backend diese Datei **nur lesend** mit dem Hinweis: „Diese Datei ist beschädigt und wird nicht verändert. Bitte von Hand oder mit der KI reparieren.“ Speichern ist für diese Datei gesperrt (Knopf deaktiviert, `Cmd/Strg+S` ohne Wirkung, keine Erfolgsmeldung). Es wird nie eine `fields`-Hülle ergänzt oder umgebaut.
- **Eine beschädigte Datei sperrt nie das ganze Backend.** Alle anderen Seiten bleiben bearbeitbar. Die beschädigte Seite steht in der Seitenliste mit Markierung und Dateinamen. Dasselbe gilt für eine Seite, deren Schema fehlt: Sie erscheint markiert, mit Hinweis „Schema `<typ>` fehlt“, und ist nur lesend.
- **Unpassender Wert in einem Pflichtfeld:** Der Platzhalter bietet „Wert ersetzen“. Nach Rückfrage („Der bisherige Inhalt geht verloren“) wird das Feld leer und bearbeitbar. Ohne diese ausdrückliche Handlung bleibt der Wert erhalten.
- **Zeilenumbrüche:** `\r\n` bleibt erhalten, solange das Feld nicht bearbeitet wird. Ein `text`-Feld, dessen gespeicherter Wert Zeilenumbrüche enthält, wird als `textarea` angezeigt, damit Bearbeiten keine Umbrüche löscht.
- Ein leeres, nicht verpflichtendes Bildfeld wird als „kein Bild“ gespeichert (Schlüssel fehlt oder `null`), nie als `{ "src": "", "alt": "" }`. Ein gesetztes Bild lässt sich im Formular wieder entfernen.
- **Leer bei den Blog-Feldtypen** (gleiche Funktion wie 7.2): `date` / `select` / `color` / einfaches `reference`: fehlender Schlüssel, `null` oder `""`. Mehrfach-`reference`: fehlend, `null` oder `[]`. `link`: fehlend, `null`, oder Objekt ohne brauchbares `page` bzw. `url` (leerer String zählt als unbrauchbar).
- **`reference` speichert IDs**, nie Slugs. Verwaiste oder falsch typisierte Ziele bleiben im Wert erhalten; Backend zeigt einen Hinweis. Ob Export blockiert, regelt Abschnitt 8.

### 6.2 Globale Inhalte – `content/global.json`

```json
{
  "fields": {
    "footer_adresse": "Musterstraße 1\n47475 Kamp-Lintfort",
    "footer_hinweis": "Termine nach Vereinbarung"
  }
}
```

### 6.3 Medien

- Liegen in `content/media/`. Pfade in Inhalten sind relativ zum Website-Stamm: `media/datei.jpg`.
- Beim Hochladen:
  - **JPG und PNG** werden per Canvas auf `maxWidth` verkleinert. Mit Transparenz → PNG, ohne → JPG.
  - **WebP, AVIF und GIF** werden unverändert übernommen, weil sie animiert sein können und bereits effiziente Formate sind.
  - **SVG** wird übernommen, aber vorher bereinigt: `<script>`-Elemente, `on…`-Attribute und `javascript:`-Verweise werden entfernt (per `DOMParser`).
  - Es entsteht nie ein schwarzer Hintergrund durch Umwandlung.
- Dateinamen werden bereinigt: Kleinbuchstaben, Bindestrich statt Leerzeichen, keine Umlaute.

---

## 7. Templates

### 7.1 Aufbau

- `templates/<seitentyp>.html` – ein vollständiges HTML-Dokument pro Seitentyp, abgeleitet aus dem Prototyp.
- `templates/partials/<name>.html` – wiederverwendbare Teile (Header, Footer). Ein Partial ist ein HTML-Fragment ohne `<html>`/`<body>`.
- Der Prototyp-Inhalt (Dummy-Texte, Beispielbilder) bleibt im Template stehen. Er wird beim Rendern ersetzt und dient nur dazu, dass das Template im Browser wie der Prototyp aussieht.

### 7.2 Markierungen

| Attribut | Wirkung |
|---|---|
| `data-field="hero_headline"` | ersetzt den Textinhalt des Elements (HTML-escaped). Jeder Zeilenumbruch aus `textarea` wird zu `<br>`, auch doppelte (`\n\n` → `<br><br>`). Es entstehen keine zusätzlichen Absätze – echte Absätze sind Aufgabe von `richtext`. |
| `data-html="inhalt_text"` | ersetzt den Inhalt als HTML (nur für `richtext`) |
| `data-image="hero_bild"` | setzt bei `<img>` die Attribute `src` und `alt` und **entfernt `width`, `height`, `srcset` und `sizes`**, weil sie zum Dummy-Bild gehörten. Alle anderen Attribute (`class`, `loading`, …) bleiben. Ist der Wert leer, wird das ganze `<img>` entfernt – ein Dummy-Bild bleibt nie stehen. |
| `data-attr="href:url; title:titel"` | setzt Attribute aus Werten. Leere Werte (siehe „leer“) entfernen das Attribut. Ungültige Attributnamen erzeugen eine Warnung, keinen Abbruch. Verboten sind Attribute, die mit `on` beginnen, sowie `srcdoc` – sie werden mit Warnung übersprungen. |
| `data-if="hero_bild"` | entfernt das Element, wenn der Wert leer ist |
| `data-if="pages"` | wahr, wenn die Liste **so wie ausgegeben** mindestens einen Eintrag hätte (K2 / v0.18 Präzisierung). Filter: `data-type`, `data-where`, `data-exclude`; **`data-offset` zählt** (Offset größer als die Trefferzahl → falsch). **`data-limit` spielt keine Rolle**, außer `data-limit="0"` → falsch. Steht es am Element mit `data-repeat="pages"`, gelten dessen Attribute; Auswertung **vor** dem Expandieren. Ohne `data-type` an einem Element ohne `data-repeat="pages"`: Fehler in der Prüfung, Element ausgeblendet + Warnung. |
| `data-repeat="leistungen"` | Schleife: Das **erste Kind-Element** ist die Vorlage für jeden Eintrag, alle weiteren Kinder (Dummy-Kopien aus dem Prototyp) werden entfernt. Innerhalb gelten die Feld-IDs des Repeaters (`data-field="titel"`). |
| `data-repeat="pages"` | Schleife über **veröffentlichte** Seiten. Filter und Sortierung über begleitende Attribute (siehe unten). Pro Eintrag: flache Felder der Seite plus `title`, `slug`, `url`, `description`, `current`, `id`. |
| `data-count="pages"` | setzt den Textinhalt auf die **Anzahl** der Seiten nach denselben Filtern wie `data-repeat="pages"` (`data-type`, `data-where`, `data-exclude`; **vor** `data-limit`/`data-offset`). |
| `data-partial="header"` | ersetzt das Element vollständig durch den Inhalt von `templates/partials/header.html`. Das Platzhalter-Element selbst (inklusive seiner Attribute) verschwindet. Ein Partial darf mehrere Wurzelelemente haben. |
| `data-link="kontakt"` | setzt `href` auf die veröffentlichte Seite mit diesem Slug in Stamm-Form (`index` → `/`, sonst `<slug>/`); danach normale Pfadumrechnung. Fehlt die Zielseite oder ist sie Entwurf: Warnung und Element wird entfernt (kein toter `#`-Link). |
| `data-class="active:current"` | fügt die CSS-Klasse hinzu, wenn der Wert nicht leer ist, und entfernt sie sonst – auch wenn sie schon im Template steht. Mehrere Paare mit Semikolon (`klasse:schlüssel; …`). |
| `data-style="background:farbe; color:textfarbe"` | setzt erlaubte Inline-CSS-Eigenschaften aus Werten. Erlaubt: `color`, `background`, `background-color`, `border-color` und **eigene Variablen** `--name`. Werte nur Farben: Hex (`#rgb`/`#rrggbb`), `transparent`, `currentColor`, `rgb()`/`rgba()`/`hsl()`. Kein `url()`, keine anderen Werte. `background` nur mit Farbwert. Ungültig → Eigenschaft weglassen + Warnung. |
| `data-format="d. MMM yyyy"` | formatiert den Wert eines `date`-Felds (ISO) am Element. Platzhalter: `d`, `dd`, `M`, `MM`, `MMM`, `MMMM`, `yy`, `yyyy`. Monatsnamen aus `site.language` (mindestens `de`, `en`). Unbekanntes Muster → ISO-Rohwert + Warnung. |

**Attribute an `data-repeat="pages"`, `data-count="pages"` und `data-if="pages"`:**
- `data-type="beitrag"` – Seitentyp (**Pflicht**, außer die Prüfung/Warnung greift)
- `data-where="kategorie~=page.id"` – Filter mit `=`, `!=`, `~=` (`~=` = enthält, für Mehrfach-`reference`; bei Einfach-`reference` wie `=`)
- `data-sort="-datum,title"` – Sortierschlüssel; `-` = absteigend; fehlende/ungültige Werte ans Ende (nur Repeat/Count)
- `data-limit` / `data-offset` – Begrenzung / Versatz (ganze Zahlen ≥ 0); bei `data-repeat` beide wirksam; bei `data-count` ignoriert; bei `data-if="pages"`: Offset wirksam, Limit nur als Sonderfall `0` (sonst ignoriert)
- `data-exclude="self"` – aktuelle Seite aus der Liste nehmen

`data-repeat="pages"`, `data-count="pages"` und `data-if="pages"` nutzen **dieselbe** Abfrage in `lib` (eine Implementierung für Renderer, Export, Prüfung, Vorschau). Nur `status === "published"`. Leere Liste: mit `data-if="pages"` auf demselben Element (oder einem Elternelement mit denselben Filtern) ausblendbar. Soft-Limit der Abfrage: 500 Treffer + Warnung.

**`data-where` rechte Seite (C3):** Wert in **einfachen Anführungszeichen** ist wörtlich (`kategorien~='politik'`). Ohne Anführungszeichen: Lookup-Schlüssel (`page.id`, `page.hauptkategorie`, …). Ein Schlüssel, der nicht auflösbar ist (unbekannt oder leer): **Warnung** mit Vorlagenpfad und Attribut; die Liste ist leer (kein stilles Leerlaufen).

**Mehrfach-`reference` als Repeat-Quelle:** `data-repeat="kategorien"` (Feld-ID) durchläuft die referenzierten **veröffentlichten** Seiten; Kontext je Eintrag wie bei `pages`. Entwurf-Ziele entfallen (Wert leer) mit gebündelter Warnung je Ziel.

**Liste in Liste (C6):** Erlaubt ist **genau ein** Fall: Innerhalb eines Eintrags von `data-repeat="pages"` darf `data-repeat="<feld>"` stehen, wenn `<feld>` ein **Mehrfach-`reference`** des Eintrags ist (z. B. Kategorie-Chips). Entwürfe/fehlende Ziele entfallen wie gewohnt. **Jede andere** Verschachtelung (`pages` in `pages`, `repeater` in `pages`, `pages` im `repeater`, Objekt-Repeater in Repeater) wird **nicht gerendert** (Element entfernt) und erzeugt eine Warnung mit Vorlagenpfad.

Alle `data-`-Markierungen werden beim Rendern aus dem Ergebnis entfernt.

**Pflichtfelder prüft nicht der Renderer.** Der Renderer kennt keine Schemas. `required`, `maxLength` usw. prüft `content.js` über `KBS.validators` – beim Speichern im Backend und vor dem Export.

**Tests räumen auf:** Testfälle, die Direktiven registrieren, entfernen sie danach wieder (`KBS.directives.unregister(name)`), damit Tests sich nicht gegenseitig beeinflussen.

**Reservierte Namen (Direktiven):** `data-field`, `data-html`, `data-image`, `data-attr`, `data-if`, `data-repeat`, `data-partial`, `data-link`, `data-class`, `data-style`, `data-format`, `data-count`.  
**Reservierte Begleit-Attribute** (nur an `data-repeat="pages"` / `data-count="pages"` gültig, keine eigenen Direktiven): `data-type`, `data-where`, `data-sort`, `data-limit`, `data-offset`, `data-exclude`.  
Nur die Direktiven-Namen zählen als Markierungen. Alle anderen `data-`-Attribute (z. B. vom Prototyp-JavaScript genutzte) bleiben unangetastet erhalten. Die KI prüft in Station 1, ob der Prototyp reservierte Namen bereits für eigene Zwecke verwendet, und meldet das.

**Relative `.html`-Links** in Vorlagen und Partials (Prototyp-Rest, z. B. `href="karte.html"`), die keine Projektdatei meinen, erzeugen in Export und Prüfung eine deutliche Warnung mit Quelldatei und Ziel. Für interne Seitenlinks `data-link` oder stamm-relative Pfade (`/karte/`) verwenden.

**Was als „leer“ gilt** (für `data-if`, `data-attr`, `data-image` und für die Prüfung von Pflichtfeldern – überall dieselbe Funktion): `undefined`, `null`, `false`, ein leerer oder nur aus Leerzeichen bestehender String, eine leere Liste, ein Objekt ohne Schlüssel, ein Objekt mit Schlüssel `src`, aber leerem `src` oder ein Objekt nur mit `alt`, sowie `link`-Objekte ohne brauchbares `page`/`url`. Die Zahl `0` gilt als vorhanden.

**Verweis auf Entwurf beim Lookup** (Punktnotation, Listen, `data-if`): Das Ziel gilt als **leer** (nicht blockierend). Pro Ziel eine gebündelte Warnung. Elemente mit `data-if` auf diesem Wert entfallen. **Fehlendes** Ziel oder **falscher Typ** (`targetType`): Fehler – blockiert den Export, aber nur wenn die **Quellseite veröffentlicht** ist (gleiche Regel für Punktnotation und Listen).

**Sichere URLs:** Für URL-Attribute (`href`, `src`, `action`, `formaction`, `poster`, `cite`) aus Inhaltswerten werden vor der Prüfung Steuerzeichen und Leerraum am Rand entfernt. Erlaubt sind nur relative Pfade sowie `http:`, `https:`, `mailto:`, `tel:` und Anker (`#…`). Alles andere (z. B. `javascript:`, `data:`) wird mit Warnung entfernt. Bei Feldtyp `link` entscheidet die Form: `page` → interne Seiten-URL; `url` → sichere URL wie oben – **kein Raten** zwischen ID und Pfad.

**Werte, die nicht passen, warnen immer:** ein fehlender Schlüssel, ein Objekt in `data-field` (außer erlaubte Punktnotation), keine Liste in `data-repeat`, unerlaubte Listen-Verschachtelung (siehe C6 oben).

**Gültigkeitsbereich im Repeater:** Innerhalb eines `data-repeat` beziehen sich Namen ohne Präfix nur auf das aktuelle Element. Es gibt keinen Rückgriff auf Felder der Seite. Erreichbar bleiben `page.*`, `global.*`, `site.*`, `home`. **Punktnotation über Verweise** funktioniert auch **innerhalb von Listen-Einträgen** – eine Ebene ab dem Eintrag (z. B. `kategorie.title` in einer Beitragskarte aus `data-repeat="pages"`).

**Partials:** Ein Partial wird in einen `<template>`-Wrapper geparst, damit auch Tabellenzeilen und andere Fragmente erhalten bleiben. Rekursionsschutz über die Kette der eingebundenen Namen: Taucht ein Name in seiner eigenen Kette erneut auf, wird mit Warnung abgebrochen. Maximale Tiefe 10. Die Anzahl gleicher Partials auf einer Seite ist unbegrenzt.

**`data-html`:** Markierungen innerhalb eingefügter HTML-Inhalte werden nicht ausgewertet. Die Bereinigung des HTML selbst folgt mit dem Feldtyp `richtext`.

**Reihenfolge beim Rendern:** zuerst `data-partial` (rekursiv, damit Partials selbst Markierungen enthalten dürfen), danach `data-repeat`, `data-if`, dann alle übrigen Markierungen (`data-field`, `data-attr`, `data-style`, `data-format`, `data-count`, …), zuletzt die Pfad-Umrechnung. Phasen: `data-format` und `data-style` in Phase `value`; `data-count` in Phase `value`.

### 7.3 Verfügbare Werte

- Feld-IDs der Seite direkt: `hero_headline`
- `page.title`, `page.description`, `page.slug`
- `global.<feld>` – z. B. `global.footer_adresse`
- `site.name`, `site.language`
- `nav` – Liste der Menüseiten für `data-repeat="nav"`. Jedes Element hat `title`, `url` und `current` (`"page"` bei der aktuellen Seite, sonst leer).
- `home` – URL der Startseite. Für Logo- oder Brand-Links: `<a href="../../index.html" data-attr="href:home">`.
- **Punktnotation über `reference`:** `kategorie.title`, `kategorie.url`, `kategorie.farbe` → Meta bzw. Felder der referenzierten Seite. Bei `multiple` ist der Schlüssel eine Liste (`data-repeat` darauf). Nur **eine** Lookup-Ebene (kein `kategorie.eltern.title`). Entwurf-Ziel → leer + gebündelte Warnung; fehlend/falscher Typ → Fehler bei veröffentlichter Quelle (7.2 / 8).
- **Punktnotation über `link` (K1):** `<feld>.url` = fertige Adresse (`page` → Seiten-URL relativ zur Ausgabeseite wie `data-link`; `url` → Adresse nach sicherer-URL-Prüfung). `<feld>.label` = Text. `<feld>.target` = `"_blank"` wenn `newTab`, sonst leer (leeres `target` wird nicht ausgegeben). Setzt ein `<a>` `target="_blank"` aus einem link-Feld, ergänzt der Renderer `rel="noopener"` (vorhandenes `rel` wird erweitert). Entwurf/fehlende `{page}` → `.url` leer + Warnung/Fehler wie bei `reference` → `data-if="mehr.url"` blendet aus. Gilt im Seitenkontext, im `repeater` und in `data-repeat="pages"`.
- **`pages`-Eintrag:** flache Felder + `title`, `slug`, `url`, `description`, `current`, `id`. Anzahl über `data-count="pages"`, nicht über `pages.count`.

`nav[].url` und `home` liegen im Kontext in Stamm-Form vor (siehe 7.5). Die Tabelle unten beschreibt, was **in der fertigen Ausgabe** steht, nachdem der Renderer einmal auf die Ausgabeseite umgerechnet hat.

**URL-Konvention für alle internen Links in der Ausgabe (`nav[].url`, `home`):**
- immer relativ zur gerade gerenderten Seite,
- immer mit abschließendem `/`,
- Startseite = Website-Stamm.

| von \ nach | Startseite | `ueber-uns` |
|---|---|---|
| Startseite (`dist/index.html`) | `./` | `ueber-uns/` |
| Unterseite (`dist/kontakt/index.html`) | `../` | `../ueber-uns/` |

Ein Link auf die gerade gerenderte Seite selbst ist immer `./`.

Beispiel Navigation:
```html
<nav data-repeat="nav">
  <a href="index.html" data-field="title" data-attr="href:url; aria-current:current">Start</a>
  <a href="ueber-uns.html">Über uns</a>
</nav>
```

### 7.4 Kopfbereich (automatisch)

Der Renderer setzt in jedem Dokument automatisch:
- `<title>` = `page.title` + ` – ` + `site.name` (Startseite: nur `site.name`)
- `<meta name="description">` = `page.description` (wird angelegt, falls nicht vorhanden)
- `<html lang>` = `site.language`
- `<link rel="canonical">`, falls `site.baseUrl` gesetzt ist: Startseite `{baseUrl}/`, Unterseiten `{baseUrl}/{slug}/`. Ein abschließender `/` in `baseUrl` wird vorher entfernt.

### 7.4a Schnittstelle des Renderers

`KBS.render.page({ templateHtml, templatePath, partials, page, pages, global, site })` liefert `{ html, warnings }`:
- `html` – fertiges Dokument als String, beginnend mit `<!DOCTYPE html>`
- `warnings` – Liste verständlicher Hinweise (z. B. „Feld `hero_untertitel` im Template, aber nicht im Inhalt“). Warnungen brechen das Rendern nie ab. Backend und Export zeigen sie an.

### 7.5 Pfade

- Pfade sind **immer relativ zu der Datei geschrieben, in der sie stehen**: in `templates/start.html` also `../assets/style.css`, in `templates/partials/header.html` entsprechend `../../assets/logo.svg`. So sieht jede Datei direkt im Browser richtig aus.
- Der Renderer rechnet Pfade aus Partials zuerst relativ zur Partial-Datei auf, bevor er sie in die Seite einsetzt.

**Interne Konvention (eine einzige Regel, keine Heuristik):**
1. Beim Einlesen werden alle relativen Pfade in Templates und Partials sofort auf den **Website-Stamm** umgerechnet (`../assets/a.css` in `templates/start.html` → `assets/a.css`). Pfade ohne `./` gelten dabei ebenfalls als relativ zur Datei.
2. Inhaltswerte (`media/…`, `kontakt/`), `nav[].url` und `home` sind ebenfalls relativ zum Website-Stamm.
3. Ganz am Ende wird jeder Pfad **genau einmal** relativ zur Ausgabeseite umgerechnet.
- Nie umgerechnet werden: `http:`, `https:`, protokollrelative URLs (`//…`), `#…`, `mailto:`, `tel:`, `data:`.
- Query (`?…`) und Anker (`#…`) werden vor der Umrechnung abgetrennt und danach unverändert wieder angehängt.
- Ein abschließender `/` bleibt immer erhalten.
- Die Umrechnung gilt für `src`, `href`, `poster`, `action` und jeden Eintrag in `srcset`.
- Ein Pfad, der mit `/` beginnt, gilt als relativ zum Website-Stamm.
- **Stamm-Form interner Seiten-URLs:** Startseite `/`, Unterseiten `<slug>/`. Die Umrechnung auf die Ausgabeseite ergibt bei identischem Ziel automatisch `./`. Dafür gibt es keine Sonderbehandlung – es ist das normale Ergebnis der relativen Berechnung.
- Protokollrelative URLs (`//…`) gelten auch in Inhaltswerten als sicher.
- Ein reiner Anker mit Pfad zur eigenen Datei (`./#top`) wird zu `#top`.
- In `srcset` werden Einträge mit `data:`-URL nicht zerlegt und nicht umgerechnet.

---

## 8. Export

### Ablauf – erst prüfen und rendern, dann schreiben
1. **Prüfen:** alle veröffentlichten Seiten und `global.json` über `content.js`, Slug-Regeln (6.1a), Templates und **alle Partials, die ein Template oder Partial einbindet** (auch nicht vorhandene).
2. **Rendern im Speicher:** alle veröffentlichten Seiten. Dabei werden alle Verweise gesammelt.
3. **Verweise prüfen** (siehe unten).
4. **Erst wenn 1–3 fehlerfrei sind:** `dist/` leeren und neu schreiben. Scheitert etwas vorher, bleibt der bisherige Inhalt von `dist/` unangetastet.

### Welche Verweise geprüft werden
- Geprüft wird jeder Verweis in **allen** URL-Attributen (`src`, `href`, `srcset`, `poster`, `action`, auch `<a href>`) und in CSS-`url(…)` aus `assets/`, dessen Ziel in der Ausgabe unter `assets/` oder `media/` liegt. Das Ziel muss in `assets/` bzw. `content/media/` existieren. Fehlt es, blockiert der Export.
- Prozent-Kodierung wird vor der Prüfung aufgelöst (`mein%20logo.svg` → `mein logo.svg`). Query und Anker werden ignoriert.
- Verweise auf Dateien in `static/` (z. B. `/favicon.ico`) gelten als erfüllt, wenn die Datei in `static/` liegt; sonst **Warnung**, keine Blockade.
- Verweise auf Seiten (`ueber-uns/`): Gibt es keine veröffentlichte Seite mit diesem Slug, **Warnung**.
- Alle anderen lokalen Verweise: **Warnung**.
- Externe Verweise und `data:`-URLs werden nicht geprüft.

### Was den Export blockiert – vollständige Liste
1. **Veröffentlichte Seiten und `global.json`:** Fehler nach `KBS.validators` (Pflicht, Länge, unpassende Werte), beschädigte Datei (6.1b), fehlendes Schema.
2. **Slugs:** Format, reservierte Namen und `static/`-Kollision bei veröffentlichten Seiten; Eindeutigkeit über **alle** Seiten einschließlich Entwürfen; keine oder mehrere Startseiten `index`.
3. **Templates und Partials:** fehlend oder nicht lesbar.
4. **Verweise:** fehlende Ziele unter `assets/` und `media/`.
5. **`static/`:** enthält `assets/`, `media/` oder `index.html` in der obersten Ebene.
6. **Seitendateien, die nicht lesbar sind** (ungültiges JSON) – weil ihr Status nicht feststellbar ist.
7. **`reference` und `link.page` auf veröffentlichten Quellseiten:** Ziel **fehlt** oder hat **falschen Typ** (`targetType`). Gleiches gilt für Punktnotation und Listen, die solche Ziele auflösen.

**Nicht blockierend** (nur Warnung): Fehler in Entwürfen (auch fehlendes Schema, Slug-Format), abweichende `id` (6.1), Warnungen des Renderers, Verweise auf `static/`, Seiten oder andere lokale Ziele, die nicht gefunden werden, **`reference`/`link.page` auf ein Entwurfs-Ziel** (Wert gilt als leer; gebündelte Warnung je Ziel; Elemente mit `data-if` entfallen).

**Warnungen** werden nach dem Export vollständig aufgelistet.

### Meldungen
Fehler und Warnungen erscheinen **vollständig** und **alle auf einmal** (alle Stufen werden durchlaufen, soweit möglich), jede genau einmal, in verständlicher Sprache: Seitentitel, Feld-Label (nicht die technische ID) und Problem. Zum Beispiel: „Über uns – Überschrift: Pflichtfeld ist leer.“ oder „Kontakt – Bild: Datei media/team.jpg fehlt.“ Mehrere Meldungen stehen als Liste untereinander, nicht als Fließtext.

### Ausgabe
- `dist/` gehört allein dem Export. Eigene Dateien gehören nach `static/`.
- **URL-Form:** Jede veröffentlichte Seite wird zu `dist/<slug>/index.html` und ist online unter `/<slug>/` erreichbar. Startseite: `dist/index.html`.
- **URLs sind flach:** Die Position im Seitenbaum (`parent`) beeinflusst die URL nicht. Wird eine Seite verschoben, bleibt ihre Adresse gleich.
- Interne Links zeigen auf den Ordner (`../ueber-uns/`), nicht auf `index.html`.
- `assets/` wird nach `dist/assets/` kopiert, `content/media/` nach `dist/media/`, jeweils ohne versteckte Dateien (Name beginnt mit `.`) und ohne `LIESMICH.txt`.
- `static/` wird unverändert in den Stamm von `dist/` kopiert, **einschließlich** versteckter Dateien wie `.htaccess` – `.DS_Store` und `LIESMICH.txt` werden ausgelassen.
- `config/pruefbericht.md` wird nicht exportiert.
- Alle Pfade relativ. `dist/` funktioniert auf jedem Webspace ohne Server-Konfiguration.
- Hinweis: Lokal per Doppelklick in `dist/` zeigen Links auf Ordner statt Seiten. Zum lokalen Ansehen dient die Vorschau im Backend.
- Vorschau im Backend und Export nutzen denselben Renderer (`core/lib/render.js`).

---

## 8a. Backend (ab Schritt 3)

### Einstieg und Start
- `admin.html` im Projektstamm, geöffnet per Doppelklick. Lädt `core/lib/*` und `core/admin/*` als klassische Skripte.
- Beim Start nacheinander: Browser prüfen (Chrome/Edge) → gespeicherten Projektordner wiederherstellen, sonst „Projektordner wählen“ → `config/site.json` lesen und `specVersion` mit `KBS.specVersion` vergleichen. Bei Abweichung: verständliche Meldung, nur lesen (Migrationen folgen später).
- Die Kopfzeile zeigt den Namen des geöffneten Ordners und bietet „Ordner wechseln“.
- **Ordnerwechsel** setzt den Zustand vollständig zurück (Formular, Nur-Lesen-Modus, Vorschau- und Bild-Cache). Tastatur- und Fenster-Ereignisse werden nur einmal angemeldet. Offene Änderungen und laufende Uploads werden wie beim Seitenwechsel behandelt.
- **Prüfstand-Schutz:** Enthält der gewählte Ordner einen Unterordner `erwartet/`, öffnet das Backend ihn nur lesend mit dem Hinweis „Das ist der Prüfstand. Für Handtests bitte spielwiese/ öffnen.“
- **Noch nicht eingerichtet:** Nur wenn weder Seiten-Vorlagen (`templates/*.html`) noch Seitenart-Baupläne noch Seiten existieren. Dann öffnet das Backend keine Redaktionsoberfläche, sondern eine ruhige Seite mit Verweis auf `start.html` (bei vorhandenem Prototyp in `_prototype/` angepasster Text). Die Meldung nennt den gewählten Ordnernamen. Sobald Vorlagen und Baupläne da sind, prüft `pruefen.html` Markierungen auch ohne Seiten (unbekannte Markierung, ungenutztes Feld, optionales Feld ohne `data-if` – `data-if` auf demselben Element zählt). Der Zustand erscheint nie als grüner Befund.
- **Prüfung ohne Fehlalarme:** `data-link`-Werte sind Seiten-Slugs, keine Feld-IDs. Marker unterhalb von `[data-partial]`-Platzhaltern zählen nicht. Partials werden nur gegen Baupläne der Vorlagen geprüft, die sie (transitiv) einbinden. Befunde werden dedupliziert. `data-if` warnt nicht bei fehlendem Schlüssel (optional leer = entfernen).
- **Gemerkter Projektordner:** IndexedDB speichert den Handle unter einem Schlüssel, der vom Ordner der geöffneten Seite abhängt (`location.href` ohne Dateiname). Nach dem Wiederherstellen prüft das Backend, ob `handle.name` zum Ordnernamen aus `location.pathname` passt und ob `admin.html` im Ordner liegt. Bei Abweichung: Nachfrage „Ordner ‚Y‘ wählen“ / „Trotzdem ‚X‘ verwenden“. Der Ordnername steht in der Kopfzeile von Backend und `pruefen.html`.
- Beim Öffnen werden alle Seiten einmal geprüft, damit die Markierung „Hinweise“ in der Seitenliste von Anfang an stimmt.
- Jeder Schritt mit klarer, deutschsprachiger Meldung, falls er scheitert. Fehlt eine Datei beim Laden, nennt die Meldung den Pfad auf Deutsch (z. B. „Datei fehlt: „schemas/_global.json“.“); ein roher Browser-Fehlertext darf nur als Detail darunter stehen.

### Projektprüfung (`pruefen.html`)
- Nach der Ordnerwahl prüft `pruefen.html` automatisch und schreibt `config/pruefbericht.md` (Zeitstempel, Status rot/gelb/grün, Befunde mit Datei, Problem und Abhilfe).
- **Prüfmonitor:** Solange der Tab offen bleibt, prüft die Seite alle 3 Sekunden, ob sich Projektdateien geändert haben, und schreibt den Bericht bei Bedarf erneut (zusätzlich spätestens alle 45 Sekunden und beim Zurückkehren in den Tab). Sichtbarer Hinweis mit Ordnernamen und Uhrzeit des letzten Berichts. Häufigste Ursache für „kein Bericht“: falscher gemerkter Ordner (siehe Gemerkter Projektordner) – dann landet der Bericht woanders oder die Beobachtung trifft die KI-Änderungen nicht.
- `config/pruefbericht.md` wird vom Export ignoriert (liegt nicht unter `dist/`).

### Aufbau der Oberfläche
Drei Bereiche:
1. **Seitenliste** links: Baum nach `parent` und `order`, Status sichtbar (Entwurf / veröffentlicht), darüber ein fester Eintrag „Globale Inhalte“.
2. **Formular** in der Mitte: zuerst die Seiteneigenschaften (`title`, `slug`, `description`, `status`, `inMenu`), dann die Gruppen aus dem Schema mit ihren Feldern.
3. **Vorschau** rechts: die gerenderte Seite, umschaltbar auf Handy-Breite.

**Feste Kopfzeile:** Ordnername, Titel und Status der geöffneten Seite (Entwurf/veröffentlicht), Markierung „ungespeichert“, Speichern und Exportieren bleiben beim Scrollen sichtbar. Nur Formular-, Seitenlisten- und Vorschau-Bereiche scrollen.

**Verschiebbare Spalten:** Trennbalken zwischen Seitenliste | Formular | Vorschau (Maus ziehen, Tastatur mit `role="separator"` und Pfeiltasten, Doppelklick setzt die Standardbreite). Mindestbreiten gelten. Die Breiten werden pro Projektordner in `localStorage` gemerkt (Schlüssel analog zum IndexedDB-Handle der Seite).

**Formular-Gliederung:** Seiteneigenschaften sind ein kompakter erster Abschnitt. Schema-Gruppen sind einklappbare Karten mit Titel, Hilfetext und Zähler für offene Pflichtfelder/Fehler. Bis drei Gruppen starten alle offen, sonst nur die erste; Gruppen mit Fehlern öffnen sich. Zustand je Seitentyp gemerkt. Oben im Formular bleibt eine Sprungleiste zu allen Abschnitten sichtbar. Repeater-Karten zeigen eingeklappt Kurzbeschriftung und ggf. Vorschaubild.

**Auto-Export (optional):** Schalter „Auto-Export“ in der Kopfzeile, Standard aus, Merker pro Projektordner. Nach dem Speichern, entprellt (1,5 s): Probeexport; nur wenn fehlerfrei wird `dist/` geschrieben, sonst kurze Meldung und `dist/` unangetastet. Anzeige „zuletzt exportiert: HH:MM“.

Die Gestaltung folgt dem Editorial-UX-Skill (Entwicklungsordner `Editorial-UX-Skill/`, nicht Teil des Nutzerpakets): ruhig, aufgeräumt, Hilfetexte direkt am Feld.

### Formular und Feldtypen
- Jeder Feldtyp ist ein Baustein in `core/admin/fieldtypes/` mit `render(field, value, ctx)` → Element, `read(element)` → Wert, `validate(field, value)` → Liste von Meldungen.
- Hilfetexte (`help`) stehen sichtbar unter dem Label, nicht versteckt hinter Icons. Gruppen-Hilfen stehen unter der Gruppenüberschrift.
- `maxLength` mit Zeichenzähler.
- **Bildfeld:** Datei wählen → per Canvas auf `maxWidth` verkleinern → als bereinigter Dateiname in `content/media/` speichern (bei Namensgleichheit Suffix `-2`, `-3`, …). Vorschaubild im Formular. Alt-Text-Feld direkt darunter. Fehlt der Alt-Text, erscheint ein Hinweis zur Barrierefreiheit.
- **Slug ändern:** Hinweis, dass sich damit die Adresse der Seite ändert.
- **`date`:** natives Datumsfeld; Speichern als ISO `YYYY-MM-DD`.
- **`reference`:** Auswahlliste der Seiten mit `targetType`; Entwürfe mit Zusatz „(Entwurf)“. Mehrfach: Chips + Hinzufügen, begrenzt durch `max`. Ziel-Entwurf → Warnung am Feld, kein Speichern-Block.
- **`color`:** Hex-Textfeld + nativer Farbwähler, synchron.
- **`select`:** Dropdown aus `options` (Strings oder `{ value, label }`).
- **`link`:** Umschalter **Seite / Adresse** – genau eine Form (`page` oder `url`), plus Label und „In neuem Tab“. Kein Raten zwischen ID und Pfad.

### Speichern
- Ausdrücklicher Button „Speichern“ und `Cmd/Strg+S`. Ungespeicherte Änderungen sind sichtbar markiert. Beim Seitenwechsel oder Schließen mit offenen Änderungen wird nachgefragt.
- **Frisch lesen beim Öffnen:** Eine Seite wird beim Öffnen immer frisch von der Platte gelesen, sofern sie keine ungespeicherten Änderungen hat. So landet ein zwischenzeitlich geänderter Stand (KI, zweiter Tab) im Formular, bevor der Redakteur weiterarbeitet.
- Vor dem Speichern prüft `content.js` gegen das Schema. **Speichern ist trotz Fehlern immer möglich** – niemand soll Arbeit verlieren. Fehler stehen am Feld und in einer Übersicht. Der Export (Schritt 4) wird durch Fehler blockiert.
- Felder, die im Inhalt stehen, aber nicht mehr im Schema, werden als „verwaist“ angezeigt und beim Speichern unverändert erhalten.
- Fehler an den Seiteneigenschaften (Titel, Slug, …) erscheinen ebenso am Feld wie Fehler an Schema-Feldern.
- **Eingaben während des Speicherns gehen nie verloren:** Wird während des Schreibens weiter getippt, bleibt die Seite danach als „ungespeichert“ markiert. Ein laufender Bild-Upload wird beim Seitenwechsel abgeschlossen und seinem Feld zugeordnet oder mit Hinweis abgebrochen.
- **Änderungen von außen:** Vor dem Speichern vergleicht das Backend den Änderungszeitpunkt der Datei mit dem beim Laden. Wurde sie inzwischen geändert (z. B. von der KI oder in einem zweiten Tab), fragt es nach: „Datei wurde außerhalb geändert – überschreiben, neu laden oder abbrechen?“
- **Dialog bei offenen Änderungen:** drei eindeutige Knöpfe „Speichern“, „Verwerfen“, „Abbrechen“ – überall, auch vor dem Export. Es ist immer höchstens ein Dialog offen.
- **Während des Exports** sind Speichern, Ordnerwechsel und Seitenwechsel gesperrt. Ein laufender Upload wird vor dem Export abgeschlossen.
- **Außen gelöschte Datei:** Beim Speichern verständliche Meldung („Die Datei wurde außerhalb gelöscht“) mit dem Angebot, sie mit dem aktuellen Formularstand neu anzulegen.
- **Speicherergebnis:** „Gespeichert.“ erscheint nur ohne Fehler. Mit Fehlern – auch seitenübergreifenden wie doppelten Slugs – „Gespeichert mit Hinweisen“, und die Seitenliste aktualisiert ihre Markierungen für alle betroffenen Seiten.

### Vorschau
- Nutzt `KBS.render.page` mit dem aktuellen, auch ungespeicherten Formularstand, aktualisiert verzögert (ca. 300 ms nach der letzten Eingabe).
- Warnungen des Renderers erscheinen unter der Vorschau.
- **Ressourcen in der Vorschau:** Eine Vorschau aus dem Speicher kann relative Pfade nicht auflösen, und ein abgeschotteter iframe darf unter `file://` keine Blob-URLs des Backends laden (in Chrome nachgewiesen: „Not allowed to load local resource: blob:null/…“). `core/admin/preview.js` bettet deshalb alles direkt ein:
  - Stylesheets als `<style>` (mit erhaltenem `media`-Attribut), `url(…)` darin als `data:`-URL, auch mit `?` oder `#` im Pfad,
  - Bilder (`src`, `srcset`, `poster`) und Schriften als `data:`-URL mit korrektem MIME-Typ,
  - Skripte als Inline-`<script>` an derselben Stelle; Skripte mit `defer` ans Ende von `<body>`; jedes `</script` im Inhalt wird als `<\/script` maskiert,
  - `@import` in CSS wird aufgelöst und eingebettet, sofern das Ziel im Projekt liegt,
  - das Vorschau-Dokument selbst über `srcdoc`.
  Die Zuordnung Ausgabepfad → Projektdatei erfolgt auch hier ausschließlich über `KBS.paths.outputToProject`.
- **Externe Ressourcen** (`https://…`) bleiben in der Vorschau als Verweis erhalten, wie im Export.
- **Fehlende Dateien** stoppen die Vorschau nicht. Die Seite wird ohne die Datei gezeigt, eine Warnung nennt sie – das gilt für CSS, Skripte, Bilder und `url()`-Ziele gleichermaßen.
- **Partials** werden in Vorschau, Export und Tests über **eine** gemeinsame Funktion in `lib` geladen.
- **Reihenfolge:** Jede Aktualisierung bekommt eine laufende Nummer. Nur das Ergebnis der jüngsten wird angezeigt.
- **Speicher:** Für die Vorschau werden Bilder als verkleinerte Kopie (max. 1200 px Breite) zwischengespeichert – auch Bilder aus CSS. **Alle** Caches der Vorschau sind begrenzt (Richtwert: 50 MB) und entfernen die am längsten nicht genutzten Einträge.
- **Meldungen veralteter Läufe** werden verworfen, nicht angezeigt.
- Blob-URLs sind nur innerhalb des Backends selbst erlaubt (z. B. Vorschaubild im Bildfeld), nie in der Vorschau.
- Links in der Vorschau sind deaktiviert. Die Logik bleibt vollständig in `preview.js`, damit sie später ausgetauscht werden kann.

### Präzisierungen nach dem Plan zu Schritt 3
- **Noch nicht unterstützte Feldtypen** (z. B. `richtext` oder `boolean`, solange sie nicht gebaut sind): Das Formular zeigt einen ruhigen Platzhalter („Dieses Feld kann ab einer späteren Version hier bearbeitet werden“). Der Wert wird beim Speichern **unverändert** übernommen. Gleiches gilt für unbekannte Feldtypen, dann zusätzlich mit Warnung.
- **Wann Fehler erscheinen:** Zeichenzähler laufen live mit. Fehlermeldungen am Feld erscheinen erst beim Verlassen des Feldes oder beim Speichern, nicht bei jedem Tastendruck. Ist ein Fehler einmal sichtbar, verschwindet er live, sobald er behoben ist.
- **Seiten mit Hinweisen** sind in der Seitenliste markiert, damit „gespeichert mit Hinweisen“ nicht wie „fertig“ wirkt.
- **Bildschirmbreite:** Schritt 3 ist für Desktop ab ca. 1280 px gebaut. Die Vorschau lässt sich ein- und ausblenden, damit das Formular auf kleineren Bildschirmen Platz bekommt.
- **Nach einem Bild-Upload** wird die Vorschau sofort aktualisiert, ohne Verzögerung.
- **Vorschau-Isolation:** Die Vorschau läuft in einem `<iframe sandbox="allow-scripts">` (ohne `allow-same-origin`), damit Skripte aus dem Prototyp laufen, aber nicht auf das Backend zugreifen können. Links werden durch ein in die Vorschau eingefügtes kleines Skript blockiert.
- **Eine Zuordnung für Vorschau und Export:** Welche Projektdatei hinter einem Pfad der fertigen Seite steckt (`assets/…` → `assets/…`, `media/…` → `content/media/…`), bestimmt eine einzige Funktion in `paths.js` (`KBS.paths.outputToProject`). Vorschau und Export nutzen beide diese Funktion.
- **Tests ohne Ordnerwahl:** `tests/fake-handle.js` liefert Speicher-Handles; das echte `fs.js` läuft darüber. Damit lassen sich Content, Schema und Export ohne echten Ordner testen.

### Repeater im Formular (Schritt 3b)
- **Darstellung:** Jeder Eintrag ist eine eigene, einklappbare Karte. Eingeklappt zeigt sie eine Kurzbeschriftung: den Wert des in `itemLabel` genannten Unterfelds, sonst „`itemName` 1“, „`itemName` 2“ … Neue Einträge sind aufgeklappt, beim Öffnen einer Seite sind alle eingeklappt, sobald es mehr als drei sind.
- **Hinzufügen:** Knopf „+ \<itemName\> hinzufügen“ unter der Liste (fehlt `itemName`, dann „+ Eintrag hinzufügen“). Der neue Eintrag erscheint am Ende, aufgeklappt, mit Fokus im ersten Feld.
- **Reihenfolge:** Knöpfe „nach oben“ / „nach unten“ an jeder Karte (tastaturbedienbar). Ziehen mit der Maus ist optional und nie der einzige Weg.
- **Entfernen:** Knopf an jeder Karte, ohne Rückfrage, aber mit „Rückgängig“ in der Meldezeile für einige Sekunden. Begründung: Das Entfernen eines Eintrags ist bis zum Speichern vollständig umkehrbar (Rückgängig, „Verwerfen“) und damit keine riskante Aktion. **Bestätigung bleibt Pflicht für Aktionen, die sofort und endgültig Dateien verändern** – etwa eine Seite löschen.
- **Bezeichnungen:** `itemName` benennt einen Eintrag („Leistung“). Daraus werden „+ Leistung hinzufügen“ und die Ersatzbeschriftung „Leistung 2“. Fehlt `itemName`, gilt „Eintrag“. `itemLabel` ist immer die **ID eines Unterfelds**; ist es keine gültige ID, warnt die Schemaprüfung.
- **`min` / `max`:** Ist `max` erreicht, ist „Hinzufügen“ deaktiviert mit Erklärung. Ist `min` erreicht, ist „Entfernen“ deaktiviert. Ein Unterschreiten von `min` in bestehenden Daten ist ein Fehler, kein Absturz.
- **Unterfelder:** alle Feldtypen außer `repeater` (keine Verschachtelung). Sie nutzen dieselben Bausteine aus `fieldtypes/` und dieselben Prüfregeln aus `validators.js`.
- **Meldungen** nennen den Eintrag: „Leistungen – Eintrag 2 – Titel: Pflichtfeld ist leer.“ Ein Eintrag mit Fehler ist auch eingeklappt erkennbar markiert.
- **Daten:** Unbekannte Schlüssel innerhalb eines Eintrags bleiben erhalten (6.1b). Ein Eintrag, der kein Objekt ist, wird als Platzhalter angezeigt und unverändert erhalten. Unpassende Unterfeld-Werte ebenfalls (6.1b); bei **Pflicht-Unterfeldern** bietet der Platzhalter „Wert ersetzen“ – nach Rückfrage wird das Unterfeld leer und bearbeitbar, ohne Bestätigung bleibt der Wert.
- **Vorschau:** Jede Änderung, auch Hinzufügen, Entfernen und Umsortieren, aktualisiert die Vorschau wie Tippen.

### Seitenverwaltung (Schritt 3c)

**Anlegen**
- Knopf „+ Neue Seite“ über der Seitenliste. Ein kurzer Dialog fragt: Titel, Seitentyp, übergeordnete Seite (optional).
- Angeboten werden alle Seitentypen aus `schemas/` außer `_global`. Ein Schema kann mit `"creatable": false` verhindern, dass weitere Seiten dieses Typs angelegt werden (z. B. die Startseite).
- Der Slug wird aus dem Titel vorgeschlagen (6.1a) und ist im Dialog änderbar.
- `id` und Dateiname werden einmalig aus dem Slug gebildet, bei Gleichheit mit Suffix `-2`, `-3`. Die `id` ändert sich danach nie, auch wenn der Slug geändert wird.
- Neue Seiten sind **Entwürfe**, `inMenu: true`, `order` hinter den Geschwistern, alle Felder leer. Nach dem Anlegen öffnet sich die Seite im Formular.

**Duplizieren**
- In den Seiteneigenschaften: „Seite duplizieren“. Bei Schema `"creatable": false` ist der Knopf deaktiviert mit Erklärung (kein zweites Exemplar dieses Typs).
- Die Kopie heißt „Kopie von …“, bekommt einen freien Slug mit `-kopie`, ist ein Entwurf. **Übernommen werden alle Schlüssel der Vorlage**, auch unbekannte (z. B. `seoTitle`); geändert werden nur `id`, `title`, `slug`, `status` (Entwurf) und `order`. Medien-Dateien werden nicht kopiert, nur die Verweise in den Feldern.

**Löschen**
- In den Seiteneigenschaften: „Seite löschen“, **mit Bestätigung**, die den Seitentitel nennt.
- Die Startseite (`index`) kann nicht gelöscht werden.
- Eine Seite mit Unterseiten kann nicht gelöscht werden; die Meldung bittet, die Unterseiten zuerst zu verschieben oder zu löschen.
- **Verweise:** Wird die Seite von anderen Seiten per `reference` oder `link.page` referenziert, warnt die Bestätigung mit **Anzahl und Liste** der verweisenden Seiten (Titel), bevor der Papierkorb greift.
- **Papierkorb statt endgültigem Löschen:** Die Datei wird nach `content/_trash/<id>-<datum>.json` verschoben. Medien bleiben unangetastet.
- In der Seitenliste gibt es unten einen Eintrag „Papierkorb“ mit „Wiederherstellen“. Wiederhergestellte Seiten kommen als Entwurf zurück; ist ihr Slug inzwischen vergeben, wird er mit Suffix ergänzt.
- Fehlt die ehemalige Elternseite, landet die wiederhergestellte Seite auf der **obersten Ebene** mit Hinweis („Elternseite fehlt“).
- `content/_trash/` wird von Seitenliste, Prüfung und Export ignoriert.

**Sortieren und Verschieben**
- In der Seitenliste: Knöpfe „nach oben“ / „nach unten“ innerhalb derselben Ebene, tastaturbedienbar. Ziehen mit der Maus ist optional.
- Die übergeordnete Seite wird in den Seiteneigenschaften über eine Auswahl „Übergeordnete Seite“ geändert. Angeboten werden nur Seiten, die keinen Zyklus erzeugen (nicht die Seite selbst, keine ihrer Unterseiten). Nach dem Speichern einer neuen Elternseite steht die Seite **am Ende der neuen Geschwister** (`order` entsprechend).
- `order` wird beim Sortieren für die betroffenen Geschwister neu durchnummeriert (10, 20, 30 …).
- **Sortieren schreibt sofort,** unabhängig vom Formular: Für jede betroffene Datei wird der aktuelle Stand frisch gelesen, nur `order` geändert und zurückgeschrieben. Ist die geöffnete Seite betroffen und hat ungespeicherte Änderungen, wird nur ihr `order` im Formular nachgezogen; die übrigen ungespeicherten Änderungen bleiben unberührt.
- **Gemerkter Dateistand:** Der beim Laden gemerkte Änderungszeitpunkt wird nach dem Sortieren nur erneuert, wenn die Datei vor dem Sortieren noch dem gemerkten Stand entsprach. War sie außen geändert, bleibt der alte Merker – beim nächsten Speichern erscheint der Konfliktdialog.
- Liegt in der Ebene eine **beschädigte** Datei, ist Sortieren in dieser Ebene gesperrt (Hinweis). Fehlt nur das Schema, darf `order` trotzdem geschrieben werden (Seite sonst nur lesend).
- Scheitert ein Schreibvorgang beim Sortieren: abbrechen, melden, Seitenliste neu von der Platte lesen (keine stille halbe Nummerierung).

**Allgemein**
- Alle Datei-Aktionen (Anlegen, Duplizieren, Löschen, Wiederherstellen, Sortieren) aktualisieren Seitenliste und Markierungen sofort und melden das Ergebnis in der Meldezeile.
- Im Nur-Lesen-Modus (Prüfstand, neuere `specVersion`) sind alle diese Aktionen gesperrt.
- Ungespeicherte Änderungen vor Anlegen, Duplizieren, Löschen oder Wiederherstellen werden mit dem bekannten Dialog behandelt.

### Später (nicht Teil des Backend-Meilensteins)
Hilfe-Panel im Backend · Migrationen. Die KI-Einrichtung läuft über `ki/SKILL.md`, `pruefen.html`, `PROJEKT.md` und `config/status.json`.

---

## 9. Beispielprojekt `beispiel/` (Testgrundlage)

Eine fiktive „Beispielpraxis“ mit:

- **Startseite** (`schemas/start.json`, `templates/start.html`)
  - Gruppe „Hero“: `hero_headline` (text), `hero_intro` (textarea), `hero_bild` (image)
  - Gruppe „Leistungen“: `leistungen` (repeater mit `titel` text, `text` textarea), drei Einträge
- **Unterseite** (`schemas/seite.json`, `templates/seite.html`), zwei Seiten: „Über uns“, „Kontakt“
  - Gruppe „Kopfbereich“: `kopf_headline` (text), `kopf_bild` (image)
  - Gruppe „Inhalt“: `inhalt_text` (textarea)
- **Global** (`schemas/_global.json`)
  - Gruppe „Footer“: `footer_adresse` (textarea), `footer_hinweis` (text)
- Partials `header.html` (Seitenname + Navigation) und `footer.html`
- Ein schlichtes Stylesheet `assets/style.css`
- Zwei Bilder in `content/media/`
- **`erwartet/`:** von Hand geschriebene Soll-Ausgabe für `index.html` und `ueber-uns/index.html`. Damit wird der Renderer in Schritt 2 geprüft.

Erfolgskriterium: Der Export erzeugt in `dist/` dieselben Seiten wie in `erwartet/`, und die Seite funktioniert auf einem Webspace.

**Vergleich Renderer ↔ `erwartet/`:** Verglichen wird die Struktur, nicht der Text der Datei. Beide Seiten werden mit `DOMParser` eingelesen und normalisiert:
- Leerraum am Anfang und Ende von Textknoten wird entfernt, mehrfacher Leerraum zu einem Leerzeichen zusammengefasst, reine Leerraum-Knoten entfallen.
- Die Reihenfolge der Attribute spielt keine Rolle.
- Kommentare werden ignoriert.
Gleich sind zwei Seiten, wenn danach Elemente, Attribute und Texte übereinstimmen. Die Testseite meldet bei Abweichungen den Pfad zum ersten abweichenden Element.

---

## 9a. Tests

- Testseiten liegen im Repository-Stamm unter `tests/` und werden wie das Backend per Doppelklick geöffnet.
- Sie nutzen ausschließlich die Core-Module, keine eigenen Kopien davon.
- **Tests prüfen Verhalten, nie den Quelltext.**
- **`fs.js` wird über `tests/fake-handle.js` getestet:** Die Nachbildung liefert `FileSystemDirectoryHandle` / `FileHandle` im Speicher (inkl. Chrome-Fehlerarten wie `NotFoundError` und `TypeMismatchError`). Das echte `core/lib/fs.js` läuft darüber.
- **Testseiten schreiben nie in einen echten Ordner;** sie arbeiten auf einer Kopie im Speicher (`KBS.fs.attachRoot` mit Handles aus `fake-handle.js`).
- `tests/render-test.html` – rendert die Seiten aus `beispiel/` und vergleicht sie mit `beispiel/erwartet/`. Eine Seite ist nur grün, wenn die Struktur gleich ist **und** keine Warnungen auftreten. Das gerenderte HTML wird immer angezeigt, auch bei ✗.
- `tests/unit-test.html` – kleine Einzelfälle ohne Ordnerwahl (Randfälle von Pfaden, Direktiven, Sicherheit). Jeder Befund aus einem Review bekommt hier einen Testfall, bevor er behoben wird.
- `tests/content-test.html`, `tests/export-test.html`, `tests/form-test.html`, `tests/check-test.html` – Schema/Content, Export, Formular und Projektprüfung auf Speicher-Kopie (`fake-handle.js`).
- `tests/pruefstand-test.html` – `beispiel/` und `beispiel-blog-2/` gegen `erwartet/`; `beispiel-blog/` nur Rendern ohne Fehler (kein Vergleich).
- **`export-test.html` mit `beispiel/`** exportiert die Speicher-Kopie von `beispiel/` und vergleicht `index.html` und `ueber-uns/index.html` mit `erwartet/` – das ist das Erfolgskriterium aus Abschnitt 9. Eigene Testprojekte laufen getrennt davon und dürfen diesen Vergleich nicht verdecken.
- Ein Test ersetzt nie genau die Funktion, die er prüfen soll.
- `fake-handle.js` verhält sich bei ungültigen Namen wie Chrome (`TypeError`) und legt keine Pfade mit `/` als einen Namen an. `tests/fake-fs.js` entfällt.
- Gemeinsame Anzeige- und Vergleichsfunktionen der Testseiten liegen in `tests/helpers.js`.
- Beim Vergleich wird nach dem Entfernen von Kommentaren `normalize()` aufgerufen. `&nbsp;` bleibt als eigenes Zeichen erhalten.

---

## 10. Reserviert für später

- Hilfe-Panel im Backend zum Lesen von `config/status.json` / Einrichtungsfortschritt
- Sitemap, Open-Graph-Felder, optionaler SEO-Titel pro Seite
- Weiterleitungen bei geänderten Slugs
- Mehrsprachigkeit

---

## 11. Entscheidungsprotokoll

| Datum | Entscheidung | Begründung |
|---|---|---|
| 2026-12-07 | Kein Server, File System Access API | Machbarkeitstest per `file://` in Chrome bestanden |
| 2026-12-07 | Templates mit `data-`-Markierungen statt Mustache | Templates bleiben gültiges HTML und sehen aus wie der Prototyp |
| 2026-12-07 | Ordner-URLs (`/slug/`), flach | stabile, SEO-taugliche Adressen ohne Server-Konfiguration |
| 2026-12-07 | Gruppen nur Darstellung, flache Feld-IDs | Felder umsortierbar ohne Datenmigration |
| 2026-12-07 | `description` als Pflichtbestandteil jeder Seite | SEO von Anfang an |
| 2026-12-07 | Direktiven und Feldtypen als Register-Bausteine | Erweiterung und Syntaxwechsel ohne Umbau des Kerns |
| 2026-12-07 | Migrationen über `specVersion` mit automatischer Sicherung | Formatänderungen bleiben korrigierbar, ohne Redaktionsdaten zu gefährden |
| 2026-12-07 | Projekt unter Git, Commit nach jedem Schritt | jeder Entwicklungsschritt umkehrbar |
| 2026-12-07 | Präzisierungen nach Schritt 1: URL-Konvention, `home`, Partial-Semantik, Pfadbasis, Render-Reihenfolge, `textarea` nur `<br>`, `data-image` entfernt `width`/`height`, `erwartet/` als Entwicklungsartefakt | Unklarheiten aus dem Cursor-Bericht |
| 2026-12-07 | Link auf aktuelle Seite = `./`; strukturierter DOM-Vergleich für Tests; Testseiten unter `tests/` | Vorbereitung Schritt 2 |
| 2026-12-07 | Renderer liefert `{ html, warnings }`; reservierte Direktiv-Namen, fremde `data-`-Attribute bleiben; Definition „leer“; Canonical-Form | Präzisierungen aus dem Bericht zu Schritt 2 |
| 2026-12-07 | Sichere URLs, verbotene Attribute, einheitliche Leer-Prüfung, Repeater-Gültigkeitsbereich, Partial-Rekursion über Namenskette, eine Pfadkonvention (alles zum Stamm, einmal zur Seite), Direktiven mit Phasen, Test grün nur ohne Warnungen, Unit-Tests | Review von Claude Code zu Schritt 2 |
| 2026-12-07 | Drei Versionen getrennt (specVersion, KBS.version, SPEC-Stand) | Code nicht an Dokumentrevisionen koppeln |
| 2026-12-07 | Backend: Speichern trotz Fehlern, Export blockiert bei Fehlern; Vorschau über Blob-URLs in eigenem Modul | keine verlorene Arbeit; austauschbare Vorschau-Technik |
| 2026-12-08 | Vorschau über `data:`-URLs und `srcdoc` statt Blob-URLs (ersetzt den Blob-Teil der vorigen Zeile) | Chrome blockiert Blob-URLs im abgeschotteten iframe unter `file://` |
| 2026-12-08 | Slug-Regeln: Zeichen, Eindeutigkeit über alle Seiten, genau eine Startseite `index`, reservierte Namen | Review Schritt 4 (K4, S9, P2) |
| 2026-12-08 | Nur `published` wird exportiert und geprüft; Entwürfe blockieren nie (außer Slug-Eindeutigkeit); Warnungen blockieren nicht | Review Schritt 4 (S10, P3) |
| 2026-12-08 | Unpassende Werte und unbekannte Schlüssel werden nie umgewandelt oder gelöscht; unbekannter Status gilt als Entwurf | Review Schritt 4 (K3, S3, P4) – kein versehentliches Veröffentlichen |
| 2026-12-08 | Export: erst prüfen und rendern, dann `dist/` schreiben; `static/` für eigene Dateien | Review Schritt 4 (S1) – kein halber Export |
| 2026-12-08 | Prüfregeln als Register in `lib/validators.js`, keine Abhängigkeit `lib` → `admin` | Review Schritt 4 (S17) – Backend und Export prüfen identisch |
| 2026-12-08 | Bildformate: Transparenz → PNG, sonst JPG, SVG/GIF unverändert | Review Schritt 4 (S18) |
| 2026-12-08 | Verweisprüfung nur für Ziele unter `assets/` und `media/` (blockierend); `static/`, Seiten und sonstige lokale Ziele nur Warnung | Nachprüfung 4b (K6, L1) |
| 2026-12-08 | Vollständige Liste der Export-Blockaden; Entwürfe blockieren nur über Slug-Eindeutigkeit | Nachprüfung 4b (L2, S21, S22) |
| 2026-12-08 | Beschädigte Dateien (ungültiges JSON, `fields` kein Objekt) nur lesend, nie umgebaut; 6.1b gilt auch für Seiteneigenschaften | Nachprüfung 4b (K3-Rest, L4) |
| 2026-12-08 | „Wert ersetzen“ für unpassende Werte nur nach Rückfrage | Nachprüfung 4b (L3) |
| 2026-12-08 | `static/`-Kollision nur bei exakt gleichem Namen; `static/` darf `assets/`, `media/`, `index.html` nicht enthalten | Nachprüfung 4b (S26, L5) |
| 2026-12-08 | Prüfregister mit `matches` und `validate`; Formular entscheidet über `matches` | Nachprüfung 4b (S17, L10) |
| 2026-12-08 | Bild-Upload: nur JPG/PNG verkleinern; WebP, AVIF, GIF unverändert; SVG bereinigt | Nachprüfung 4b (L12) |
| 2026-12-08 | Prüfstand-Schutz: Ordner mit `erwartet/` nur lesend | Nachprüfung 4b (K8) – Prüfstand bleibt unverändert |
| 2026-12-08 | Repeater: Entfernen mit Rückgängig statt Rückfrage; Bestätigung nur bei sofort endgültigen Datei-Aktionen; `itemName` neben `itemLabel` | umkehrbare Aktionen brauchen keine Rückfrage |
| 2026-12-08 | Seiten löschen über Papierkorb (`content/_trash/`) mit Wiederherstellen; Startseite und Seiten mit Unterseiten nicht löschbar | keine verlorenen Inhalte |
| 2026-12-08 | Sortieren schreibt sofort nur `order`, frisch gelesen; offene Formulare bleiben unberührt | keine Konflikte mit ungespeicherten Änderungen |
| 2026-12-08 | SPEC v0.13: Speichern frisch lesen; Sortieren erneuert Merker nur bei unveränderter Datei; beschädigte Ebene sperrt Sortieren; Schema fehlt darf order; Schreibfehler bricht ab; Duplizieren respektiert creatable und kopiert alle Schlüssel; reservierte IDs `global`/`_…`; neue Eltern → Ende der Geschwister; Wiederherstellen ohne Eltern → oberste Ebene | Review Backend (K11, K12, S5–S7, S13–S15) |
| 2026-12-08 | „Wert ersetzen“ (6.1b) gilt auch für Pflicht-Unterfelder im Repeater | Review-Widerspruch geklärt |
| 2026-12-09 | `pruefen.html` + `check.js`; Einstieg über `ki/SKILL.md` statt `START.md`; `status.json` / `PROJEKT.md` / `REDAKTION.md` in der Ordnerstruktur | KI-Einrichtungsdokumente |
| 2026-12-09 | Prüfmonitor → `config/pruefbericht.md`; Teilstände ohne Seiten prüfbar; `data-link` / `data-class`; `schritt` in `status.json`; Paket ohne LIESMICH in assets/media/static | Review KI-Dokumente (K1–K4, S9/S10/S13, N8) |
| 2026-12-09 | Prüfstand `beispiel-blog/` (Blog aus Testlauf 1) als zweiter lesender Regressions-Prüfstand | Testbericht 1 |
| 2026-12-09 | IndexedDB-Handle je Seitenordner; Plausibilität nach restore; Ordnername in UI | Testbericht 1 (D9) |
| 2026-12-09 | Prüfung: data-link nicht als Feld-ID; Partials nur eingebunden; Platzhalter-Marker ignoriert; data-if ohne undefined-Warnung; Entwurf-Links entfernen | Testbericht 1 (B3–B5) |
| 2026-12-09 | `report.js`: gebündelter Prüfbericht (md+json), Export-Meldungen mit `<details>` | Testbericht 1 (B6, D10.4) |
| 2026-12-09 | Prüfmonitor: Ordner/Zeit sichtbar, Fokus-Refresh, Zwangsprüfung 45 s; Ursache „kein Bericht“ = oft falscher Ordner | Testbericht 1 (Monitor) |
| 2026-12-09 | SPEC v0.15: Ordner-Handle je Projekt, Prüfung ohne Fehlalarme, gebündelter Bericht | Testbericht 1 |
| 2026-12-09 | Backend: feste Kopfzeile mit Ordner, Seitentitel, Status, Speichern/Export | Testbericht 1 (D10.1) |
| 2026-12-09 | Backend: verschiebbare Spalten mit Tastatur und localStorage je Projekt | Testbericht 1 (D10.2) |
| 2026-12-09 | Backend: einklappbare Formulargruppen, Sprungleiste, kompakte Repeater | Testbericht 1 (D10.3) |
| 2026-12-09 | Backend: modernes CSS über Variablen; optional `admin.accent` in site.json mit Kontrastkorrektur | Testbericht 1 (D10) |
| 2026-12-09 | Bericht: gebündelte Hinweiszahl, Partial „alle N Seiten“, mehrere Entwurf-Ziele als ein Befund | Testbericht 1 |
| 2026-12-09 | Optionaler Auto-Export nach Speichern (Probe zuerst, dist/ nur ohne Fehler) | Testbericht 1 (D10.5) |
| 2026-12-09 | `werkzeuge/projekt-aktualisieren.sh`; README Update-Pfad; Version auf start.html | Testbericht 1 |
| 2026-12-09 | SPEC v0.16: Backend-Oberfläche, Accent, Auto-Export, Projekt-Update | Testbericht 1 (Paket 2) |
| 2026-12-09 | Blog-Feldtypen `date`/`reference`/`color`/`select`/`link`; `data-repeat="pages"` + `data-count`; Punktnotation über Verweise (eine Ebene, auch in Listen); `data-style` inkl. `--vars`; `data-format` mit festem Platzhaltersatz | Paket 3 |
| 2026-12-09 | Verweis auf Entwurf: nicht blockierend (leer + Warnung); fehlend/falscher Typ blockiert Export nur bei veröffentlichter Quelle; `link` zwei Formen `page`/`url` ohne Raten; `select.options` auch Stringliste; `specVersion` bleibt 1 | Paket 3 Freigabe |
| 2026-12-09 | Prüfstand: `beispiel-blog/` vor Paket 3 belassen; neu `beispiel-blog-2/` mit `erwartet/` | Paket 3 |
| 2026-12-09 | Backend: Löschwarnung bei referenzierten Seiten; Entwürfe in Seitenauswahl mit „(Entwurf)“ | Paket 3 |
| 2026-12-09 | **K1** link-Punktnotation `.url`/`.label`/`.target` + `rel="noopener"` | review-ki-v4 |
| 2026-12-09 | **K2** `data-if="pages"` = Trefferbedingung (gemeinsame Abfrage mit count) | review-ki-v4 |
| 2026-12-09 | **v0.18, Präzisierung K2:** `data-if="pages"` wie Ausgabeliste (Offset zählt; Limit nur bei `0` falsch); `data-count` unverändert ohne Offset/Limit | Klärung nach Implementierung |
| 2026-12-09 | **C3** `data-where` mit wörtlichen Werten in `'…'`; unauflösbarer Schlüssel → Warnung | review-ki-v4 |
| 2026-12-09 | **C6** Liste in Liste: nur Mehrfach-reference in `pages`-Eintrag; sonst entfernen + Warnung | review-ki-v4 |
| 2026-12-09 | **C1** check: Mehrfach-reference als `data-repeat` kein marking-unknown | review-ki-v4 |
| 2026-12-09 | **C2** check: field-unused berücksichtigt Punktnotation/where/sort/style/link | review-ki-v4 |
| 2026-12-09 | SPEC v0.18; Prüfstand `beispiel-blog-2/` um link/if-pages/where-Literal/Chips ergänzt | review-ki-v4 |
