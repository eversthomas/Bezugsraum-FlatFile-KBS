# SPEC – Bezugsraum-FlatFile-KBS

Stand: v0.8.1 (Plan Schritt 3 freigegeben)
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
3. **`fs.js` ist die einzige Stelle, die die Browser-API kennt.** Alle anderen Module rufen nur dessen Funktionen auf (`readJSON`, `writeJSON`, `readText`, `writeText`, `writeBlob`, `list`, `exists`, `ensureDir`, `copyDir`, `removeDir`). So bleibt ein späterer Wechsel auf einen Mini-Server möglich.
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
│   ├── fs.js              # Dateizugriff (einzige Stelle mit Browser-API)
│   ├── schema.js          # Schemas lesen und prüfen
│   ├── content.js         # Inhalte lesen, schreiben, gegen Schema prüfen
│   ├── render.js          # Renderer-Kern: lädt Template, ruft Direktiven auf
│   ├── directives/        # ein Baustein pro data-Markierung
│   │   ├── field.js       # data-field
│   │   ├── html.js        # data-html
│   │   ├── image.js       # data-image
│   │   ├── attr.js        # data-attr
│   │   ├── if.js          # data-if
│   │   ├── repeat.js      # data-repeat
│   │   └── partial.js     # data-partial
│   ├── paths.js           # Umrechnung relativer Pfade
│   ├── export.js          # Export nach dist/
│   └── migrate.js         # Migrationen zwischen specVersions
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
        └── repeater.js    # ab Schritt 3b
```

Abhängigkeiten laufen nur in eine Richtung: `admin` → `lib`. Innerhalb von `lib` greift nur `fs.js` auf die Browser-API zu.

### Register statt fester Verdrahtung

- **Direktiven:** Jede Datei in `directives/` meldet sich selbst an:
  `KBS.directives.register('field', { phase: 'value', apply(element, context) { … } })`.
  Phasen in fester Reihenfolge: `partial` → `structure` (repeat) → `condition` (if) → `value` (field, html, image, attr). Danach folgt die Pfad-Umrechnung durch den Renderer selbst. Innerhalb einer Phase gilt die Reihenfolge der Registrierung.
  Der Renderer kennt keine einzelne Markierung, er arbeitet nur das Register Phase für Phase ab. Eine neue Markierung ist eine neue Datei, die sich mit Phase registriert – ohne Änderung an `render.js`.
  Reserviert sind genau die Namen, die im Register stehen (`data-<name>`). Andere `data-`-Attribute werden ignoriert, nicht gewarnt.
- **Feldtypen:** Jede Datei in `fieldtypes/` meldet sich selbst an:
  `KBS.fieldtypes.register('text', { render(field, value, ctx), read(element), validate(field, value) })`.
  `ctx` liefert Hilfsfunktionen und Zustand (z. B. Medien-Upload, Meldungen, `disabled` im Nur-Lesen-Modus).
  Das Formular kennt keinen einzelnen Feldtyp. Ein neuer Feldtyp ist eine neue Datei und eine neue Zeile in der Tabelle in Abschnitt 5.4.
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
├── admin.html          # Einstieg Backend (Doppelklick)
├── START.md            # Einstieg für die KI (Schritt 5)
├── SPEC.md             # dieses Dokument
├── core/               # Motor – wird von der KI nie verändert
│   ├── admin/          # Oberfläche (CSS, JS)
│   └── lib/            # fs.js, schema.js, render.js, export.js
├── _prototype/         # Design-Prototyp, unverändert (Input)
├── config/
│   └── site.json       # globale Einstellungen
├── schemas/            # Baupläne der Seitentypen
├── templates/          # HTML-Templates (eine Datei pro Seitentyp)
│   └── partials/       # wiederverwendbare Teile (header, footer)
├── assets/             # CSS, JS, Fonts, Design-Bilder aus dem Prototyp
├── content/
│   ├── global.json     # Inhalte globaler Bereiche (Header, Footer)
│   ├── pages/          # eine JSON-Datei pro Seite
│   └── media/          # hochgeladene Bilder
└── dist/               # Export-Ergebnis – wird bei jedem Export neu erzeugt
```

**Während der Entwicklung** liegt im Repository zusätzlich der Ordner `beispiel/`. Er ist ein Projektordner mit `config/`, `schemas/`, `templates/`, `assets/`, `content/` (ohne `core/`, `admin.html`, `START.md`, `SPEC.md`, `_prototype/` – die liegen im Repository-Stamm) und dient als Testgrundlage. Das Backend wählt ihn als Projektordner.

Zusätzlich enthält `beispiel/` den Ordner `erwartet/` – ein reines Entwicklungsartefakt mit von Hand geschriebenen Soll-Ausgaben. Er gehört nicht zur Projektstruktur, wird nie exportiert und vom Backend ignoriert.

`beispiel/` ist ein fester Prüfstand und wird nur zusammen mit `erwartet/` geändert. Für manuelle Tests dient `spielwiese/`.

---

## 4. config/site.json

```json
{
  "specVersion": 1,
  "name": "Beispielpraxis",
  "language": "de",
  "baseUrl": ""
}
```

- `specVersion`: Version des Datenformats (ganze Zahl). Der Core prüft sie beim Laden.

**Drei Versionen, nicht verwechseln:**
- `specVersion` (ganze Zahl, z. B. `1`) – Version des Datenformats. Steht in `site.json` und als `KBS.specVersion` im Core. Ändert sich nur bei Formatänderungen und löst Migrationen aus.
- `KBS.version` (z. B. `0.1.0`) – Version des Core-Codes. Wird bei Releases erhöht, unabhängig vom Stand dieses Dokuments.
- Der „Stand“ oben in diesem Dokument – nur Überarbeitungsstand der SPEC. Kein Code prüft ihn.
- `baseUrl`: optional, z. B. `https://www.beispiel.de`, für spätere Sitemap und Canonical-Links.

---

## 5. Schemas (Baupläne)

### 5.1 Seitentyp-Schema – `schemas/<typ>.json`

```json
{
  "type": "seite",
  "label": "Unterseite",
  "template": "seite.html",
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

| Typ | Wert in content | Optionen | Ab Schritt |
|---|---|---|---|
| `text` | `"string"` | `maxLength`, `required`, `placeholder` | 3 |
| `textarea` | `"string"` (Zeilenumbrüche erlaubt) | `maxLength`, `rows` | 3 |
| `image` | `{ "src": "media/datei.jpg", "alt": "…" }` | `maxWidth` (Standard 1600) | 3 |
| `repeater` | `[ { … }, { … } ]` | `fields`, `min`, `max`, `itemLabel` | 3b |
| `link` | `{ "url": "…", "label": "…", "newTab": false }` | – | später |
| `richtext` | `"<p>…</p>"` (eingeschränktes HTML) | – | später |
| `select` | `"wert"` | `options` | später |
| `boolean` | `true/false` | – | später |
| `date` | `"2026-12-07"` | – | später |
| `reference` | `"seiten-id"` | `targetType` | später |

Ein `repeater` enthält eine eigene `fields`-Liste. Deren IDs müssen nur innerhalb des Repeaters eindeutig sein (`titel`, `text`). Verschachtelte Repeater sind in v1 nicht erlaubt.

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

- `id` = Dateiname, unveränderlich.
- `slug` = Teil der URL. Die Startseite hat den Slug `index`.
- `description` = Beschreibung für Suchmaschinen (Meta-Description). Jede Seite hat sie, das Backend zeigt sie immer an.
- `parent` = nur für Seitenbaum und Navigation, **nicht** für die URL.
- `status`: `published` oder `draft`. Entwürfe werden nicht exportiert.
- `fields` ist flach, Schlüssel = Feld-IDs aus dem Schema.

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
- Beim Hochladen werden Bilder per Canvas auf `maxWidth` verkleinert und als JPG gespeichert (PNG mit Transparenz bleibt PNG).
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

**Pflichtfelder prüft nicht der Renderer.** Der Renderer kennt keine Schemas. `required`, `maxLength` usw. prüft `content.js` gegen das Schema – beim Speichern im Backend und vor dem Export. Fehlende Pflichtwerte blockieren den Export mit einer verständlichen Meldung.

**Tests räumen auf:** Testfälle, die Direktiven registrieren, entfernen sie danach wieder (`KBS.directives.unregister(name)`), damit Tests sich nicht gegenseitig beeinflussen.
| `data-attr="href:url; title:titel"` | setzt Attribute aus Werten. Leere Werte (siehe „leer“) entfernen das Attribut. Ungültige Attributnamen erzeugen eine Warnung, keinen Abbruch. Verboten sind Attribute, die mit `on` beginnen, sowie `srcdoc` – sie werden mit Warnung übersprungen. |
| `data-if="hero_bild"` | entfernt das Element, wenn der Wert leer ist |
| `data-repeat="leistungen"` | Schleife: Das **erste Kind-Element** ist die Vorlage für jeden Eintrag, alle weiteren Kinder (Dummy-Kopien aus dem Prototyp) werden entfernt. Innerhalb gelten die Feld-IDs des Repeaters (`data-field="titel"`). |
| `data-partial="header"` | ersetzt das Element vollständig durch den Inhalt von `templates/partials/header.html`. Das Platzhalter-Element selbst (inklusive seiner Attribute) verschwindet. Ein Partial darf mehrere Wurzelelemente haben. |

Alle `data-`-Markierungen werden beim Rendern aus dem Ergebnis entfernt.

**Reservierte Namen:** `data-field`, `data-html`, `data-image`, `data-attr`, `data-if`, `data-repeat`, `data-partial`. Nur diese sind Direktiven. Alle anderen `data-`-Attribute (z. B. vom Prototyp-JavaScript genutzte) bleiben unangetastet erhalten. Die KI prüft in Station 1, ob der Prototyp reservierte Namen bereits für eigene Zwecke verwendet, und meldet das.

**Was als „leer“ gilt** (für `data-if`, `data-attr`, `data-image` und für die Prüfung von Pflichtfeldern – überall dieselbe Funktion): `undefined`, `null`, `false`, ein leerer oder nur aus Leerzeichen bestehender String, eine leere Liste, ein Objekt ohne Schlüssel, ein Objekt mit Schlüssel `src`, aber leerem `src` oder ein Objekt nur mit `alt`. Die Zahl `0` gilt als vorhanden.

**Sichere URLs:** Für URL-Attribute (`href`, `src`, `action`, `formaction`, `poster`, `cite`) aus Inhaltswerten werden vor der Prüfung Steuerzeichen und Leerraum am Rand entfernt. Erlaubt sind nur relative Pfade sowie `http:`, `https:`, `mailto:`, `tel:` und Anker (`#…`). Alles andere (z. B. `javascript:`, `data:`) wird mit Warnung entfernt.

**Werte, die nicht passen, warnen immer:** ein fehlender Schlüssel, ein Objekt in `data-field`, keine Liste in `data-repeat`, ein verschachtelter Repeater („verschachtelte Repeater sind in v1 nicht erlaubt“).

**Gültigkeitsbereich im Repeater:** Innerhalb eines `data-repeat` beziehen sich Namen ohne Präfix nur auf das aktuelle Element. Es gibt keinen Rückgriff auf Felder der Seite. Erreichbar bleiben `page.*`, `global.*`, `site.*`, `home`.

**Partials:** Ein Partial wird in einen `<template>`-Wrapper geparst, damit auch Tabellenzeilen und andere Fragmente erhalten bleiben. Rekursionsschutz über die Kette der eingebundenen Namen: Taucht ein Name in seiner eigenen Kette erneut auf, wird mit Warnung abgebrochen. Maximale Tiefe 10. Die Anzahl gleicher Partials auf einer Seite ist unbegrenzt.

**`data-html`:** Markierungen innerhalb eingefügter HTML-Inhalte werden nicht ausgewertet. Die Bereinigung des HTML selbst folgt mit dem Feldtyp `richtext`.

**Reihenfolge beim Rendern:** zuerst `data-partial` (rekursiv, damit Partials selbst Markierungen enthalten dürfen), danach `data-repeat`, `data-if`, dann alle übrigen Markierungen, zuletzt die Pfad-Umrechnung.

### 7.3 Verfügbare Werte

- Feld-IDs der Seite direkt: `hero_headline`
- `page.title`, `page.description`, `page.slug`
- `global.<feld>` – z. B. `global.footer_adresse`
- `site.name`, `site.language`
- `nav` – Liste der Menüseiten für `data-repeat="nav"`. Jedes Element hat `title`, `url` und `current` (`"page"` bei der aktuellen Seite, sonst leer).
- `home` – URL der Startseite. Für Logo- oder Brand-Links: `<a href="../../index.html" data-attr="href:home">`.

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
- Der Renderer rechnet alle relativen `src`/`href`-Angaben auf den Speicherort der Ausgabeseite um.
- Nicht umgerechnet werden: absolute URLs (`https://`), `#…`, `mailto:`, `tel:`, `data:`.
- Bildwerte aus Inhalten (`media/…`) sind relativ zum Website-Stamm und werden ebenfalls passend umgerechnet.

---

## 8. Export

- Erzeugt `dist/` vollständig neu.
- **URL-Form:** Jede veröffentlichte Seite wird zu `dist/<slug>/index.html` und ist online unter `/<slug>/` erreichbar. Startseite: `dist/index.html`.
- **URLs sind flach:** Die Position im Seitenbaum (`parent`) beeinflusst die URL nicht. Wird eine Seite verschoben, bleibt ihre Adresse gleich.
- Interne Links zeigen auf den Ordner (`../ueber-uns/`), nicht auf `index.html`.
- `assets/` wird nach `dist/assets/` kopiert, `content/media/` nach `dist/media/`.
- Alle Pfade relativ. `dist/` funktioniert auf jedem Webspace ohne Server-Konfiguration.
- Hinweis: Lokal per Doppelklick in `dist/` zeigen Links auf Ordner statt Seiten. Zum lokalen Ansehen dient die Vorschau im Backend.
- Vorschau im Backend und Export nutzen denselben Renderer (`core/lib/render.js`).

---

## 8a. Backend (ab Schritt 3)

### Einstieg und Start
- `admin.html` im Projektstamm, geöffnet per Doppelklick. Lädt `core/lib/*` und `core/admin/*` als klassische Skripte.
- Beim Start nacheinander: Browser prüfen (Chrome/Edge) → gespeicherten Projektordner wiederherstellen, sonst „Projektordner wählen“ → `config/site.json` lesen und `specVersion` mit `KBS.specVersion` vergleichen. Bei Abweichung: verständliche Meldung, nur lesen (Migrationen folgen später).
- Jeder Schritt mit klarer, deutschsprachiger Meldung, falls er scheitert.

### Aufbau der Oberfläche
Drei Bereiche:
1. **Seitenliste** links: Baum nach `parent` und `order`, Status sichtbar (Entwurf / veröffentlicht), darüber ein fester Eintrag „Globale Inhalte“.
2. **Formular** in der Mitte: zuerst die Seiteneigenschaften (`title`, `slug`, `description`, `status`, `inMenu`), dann die Gruppen aus dem Schema mit ihren Feldern.
3. **Vorschau** rechts: die gerenderte Seite, umschaltbar auf Handy-Breite.

Die Gestaltung folgt dem Editorial-UX-Skill im Projektordner: ruhig, aufgeräumt, Hilfetexte direkt am Feld.

### Formular und Feldtypen
- Jeder Feldtyp ist ein Baustein in `core/admin/fieldtypes/` mit `render(field, value, ctx)` → Element, `read(element)` → Wert, `validate(field, value)` → Liste von Meldungen.
- Hilfetexte (`help`) stehen sichtbar unter dem Label, nicht versteckt hinter Icons. Gruppen-Hilfen stehen unter der Gruppenüberschrift.
- `maxLength` mit Zeichenzähler.
- **Bildfeld:** Datei wählen → per Canvas auf `maxWidth` verkleinern → als bereinigter Dateiname in `content/media/` speichern (bei Namensgleichheit Suffix `-2`, `-3`, …). Vorschaubild im Formular. Alt-Text-Feld direkt darunter. Fehlt der Alt-Text, erscheint ein Hinweis zur Barrierefreiheit.
- **Slug ändern:** Hinweis, dass sich damit die Adresse der Seite ändert.

### Speichern
- Ausdrücklicher Button „Speichern“ und `Cmd/Strg+S`. Ungespeicherte Änderungen sind sichtbar markiert. Beim Seitenwechsel oder Schließen mit offenen Änderungen wird nachgefragt.
- Vor dem Speichern prüft `content.js` gegen das Schema. **Speichern ist trotz Fehlern immer möglich** – niemand soll Arbeit verlieren. Fehler stehen am Feld und in einer Übersicht. Der Export (Schritt 4) wird durch Fehler blockiert.
- Felder, die im Inhalt stehen, aber nicht mehr im Schema, werden als „verwaist“ angezeigt und beim Speichern unverändert erhalten.

### Vorschau
- Nutzt `KBS.render.page` mit dem aktuellen, auch ungespeicherten Formularstand, aktualisiert verzögert (ca. 300 ms nach der letzten Eingabe).
- Warnungen des Renderers erscheinen unter der Vorschau.
- **Ressourcen in der Vorschau:** Eine Vorschau aus dem Speicher kann relative Pfade nicht auflösen. Das Modul `core/admin/preview.js` ersetzt deshalb Stylesheets, Skripte, Bilder und `url(…)`-Angaben in CSS durch Blob-URLs, die es über `fs.js` lädt. Links in der Vorschau sind deaktiviert. Diese Logik bleibt vollständig in `preview.js`, damit sie später ausgetauscht werden kann.

### Präzisierungen nach dem Plan zu Schritt 3
- **Noch nicht unterstützte Feldtypen** (z. B. `repeater` in Schritt 3): Das Formular zeigt einen ruhigen Platzhalter („Dieses Feld kann ab einer späteren Version hier bearbeitet werden“). Der Wert wird beim Speichern **unverändert** übernommen. Gleiches gilt für unbekannte Feldtypen, dann zusätzlich mit Warnung.
- **Wann Fehler erscheinen:** Zeichenzähler laufen live mit. Fehlermeldungen am Feld erscheinen erst beim Verlassen des Feldes oder beim Speichern, nicht bei jedem Tastendruck. Ist ein Fehler einmal sichtbar, verschwindet er live, sobald er behoben ist.
- **Seiten mit Hinweisen** sind in der Seitenliste markiert, damit „gespeichert mit Hinweisen“ nicht wie „fertig“ wirkt.
- **Bildschirmbreite:** Schritt 3 ist für Desktop ab ca. 1280 px gebaut. Die Vorschau lässt sich ein- und ausblenden, damit das Formular auf kleineren Bildschirmen Platz bekommt.
- **Nach einem Bild-Upload** wird die Vorschau sofort aktualisiert, ohne Verzögerung.
- **Vorschau-Isolation:** Die Vorschau läuft in einem `<iframe sandbox="allow-scripts">` (ohne `allow-same-origin`), damit Skripte aus dem Prototyp laufen, aber nicht auf das Backend zugreifen können. Links werden durch ein in die Vorschau eingefügtes kleines Skript blockiert.
- **Eine Zuordnung für Vorschau und Export:** Welche Projektdatei hinter einem Pfad der fertigen Seite steckt (`assets/…` → `assets/…`, `media/…` → `content/media/…`), bestimmt eine einzige Funktion in `paths.js` (`KBS.paths.outputToProject`). Vorschau und Export nutzen beide diese Funktion.
- **Tests ohne Ordnerwahl:** `tests/fake-handle.js` liefert Speicher-Handles; das echte `fs.js` läuft darüber. Damit lassen sich Content, Schema und Export ohne echten Ordner testen.

### Nicht in Schritt 3
Seiten anlegen, löschen, sortieren · Repeater (Schritt 3b) · Export (Schritt 4) · Einrichtungsmodus und Hilfe-Panel (Schritt 5) · Migrationen.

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
- `tests/content-test.html`, `tests/export-test.html`, `tests/form-test.html` – Schema/Content, Export und Formularverhalten auf Speicher-Kopie (`fake-handle.js`).
- Beim Vergleich wird nach dem Entfernen von Kommentaren `normalize()` aufgerufen. `&nbsp;` bleibt als eigenes Zeichen erhalten.

---

## 10. Reserviert für später

- `PROJEKT.md` – Projektprotokoll (Entscheidungen, für Mensch und KI)
- `config/status.json` – aktueller Stand des KI-Prozesses, vom Backend gelesen (Einrichtungsmodus)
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
