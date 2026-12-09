# 2 – Prototyp in Vorlagen umwandeln

Dieses Dokument brauchst du in Station 1 (Verstehen) und Station 3 (Bauen).

**Ziel:** Die fertige Website sieht exakt aus wie der Prototyp. Pflegbar ist genau das, was der Mensch in Station 2 bestätigt hat. Du veränderst das Design nicht – du ergänzt nur Markierungen.

---

## Station 1 – Den Prototyp lesen

Alles, was eine Entscheidung des Menschen braucht, kommt auf die **Entscheidungsliste** (siehe `ki/SKILL.md`, Station 1) – nummeriert, mit deiner Empfehlung.

### 0. Format des Prototyps

Prototypen kommen nicht immer als schlichtes HTML. Erkenne zuerst das Format:

- **Schlichtes HTML/CSS/JS:** der Normalfall, weiter mit Abschnitt 1.
- **Komponenten- oder Werkzeugformat** (z. B. Dateien wie `*.dc.html`, eigene Elemente wie `<x-…>`, Platzhalter wie `{{ … }}`, Schleifen-/Bedingungselemente wie `<sc-for>`/`<sc-if>`, Zustände in einem `<script>`): Es muss erst in **statisches HTML** überführt werden. Jede Ansicht, die das Werkzeug per Zustand umschaltet, wird zu einer eigenen Seite bzw. einem Seitentyp; Schleifen werden zu ausgeschriebenen Dummy-Einträgen (später `data-repeat`); Bedingungen zu festen Varianten oder `data-if`.
- **Laufzeitdateien des Werkzeugs** (Hilfsskripte, Komponentenbibliotheken, Ordner wie `_ds/`, `uploads/`) übernimmst du nicht. Melde sie in der Bestandsaufnahme.
- **Responsives Verhalten per JavaScript** (ein Skript setzt je nach Fensterbreite Inline-Styles): übersetze es in CSS-Media-Queries in einem eigenen Stylesheet unter `assets/css/`, mit dem Umbruchpunkt aus dem Skript. Kleine Menü-Skripte (Klasse umschalten) bleiben.

Diese Überführung ist eine Änderung an der Form, nicht am Aussehen: Kündige sie auf der Entscheidungsliste an, das Ergebnis muss genauso aussehen wie der Prototyp.

### 1. Bestandsaufnahme

Liste alles auf, was in `_prototype/` liegt (eine `LIESMICH.txt` ignorierst du):

- HTML-Dateien,
- Stylesheets (eigene Dateien und `<style>`-Blöcke),
- Skripte (eigene Dateien und Inline-Skripte),
- Bilder, Schriften, Icons,
- externe Ressourcen (Google Fonts, CDNs, eingebettete Karten oder Videos) – Schriften sollen lokal werden; der Download kommt auf die Entscheidungsliste,
- Verweise auf Dateien, die **fehlen** (Bilder, Seiten).

### 2. Seitentypen erkennen

- **Mehrere HTML-Dateien mit gleichem Aufbau** sind meist **ein** Seitentyp mit mehreren Seiten.
- **Deutlich verschiedener Aufbau** bedeutet eigene Seitentypen (Startseite, Unterseite, Artikel, Team).
- **Nur eine HTML-Datei:** meist die Startseite. Empfiehl zusätzlich einen schlichten Seitentyp „Unterseite“ (gleicher Kopf und Fuß, einfacher Inhaltsbereich), damit später weitere Seiten möglich sind.
- **Eine Datei, die mehrere „Seiten“ per Reiter oder Anker zeigt:** auf die Entscheidungsliste – eine lange Seite oder mehrere Seiten?

### 3. Wiederkehrende Teile erkennen

Was auf allen Seiten gleich ist – Kopf, Navigation, Fuß – wird zu einem Partial. Inline-Skripte darin wandern mit. Die Navigation wird zur automatischen Seitennavigation.

### 4. Links zwischen Seiten erkennen

Notiere jeden Link auf eine andere Seite des Prototyps (`kontakt.html`, `impressum.html`, Knöpfe, Fußzeile). Diese Links werden in Station 3 mit `data-link` an die echten Seiten gebunden.

- **Zielseite vorhanden:** sie wird eine Seite im Projekt.
- **Zielseite fehlt im Prototyp** (typisch: Impressum, Datenschutz, Kontakt): auf die Entscheidungsliste. Empfehlung: als **Entwurf** mit Seitentyp „Unterseite“ anlegen, Inhalt füllt der Mensch später im Backend. Alternative: Link entfernen (Designänderung).

### 5. Listen erkennen

Gleich aufgebaute Geschwister-Elemente (Karten, Leistungen, Teammitglieder, FAQ) sind Kandidaten für eine erweiterbare Liste (`repeater`). Notiere je Liste: Was ist ein Eintrag? Welche Teile hat er?

### 6. Bilder unterscheiden

- **Inhaltsbilder** (Fotos, Illustrationen zu einem Text) → Kandidaten für pflegbare Bilder.
- **Designbilder** (Logo, Hintergründe, Muster, Icons) → bleiben fest in `assets/`.
- **Fehlende Bilddateien:** auf die Entscheidungsliste. Empfehlung: Feld leer lassen (es wird dann ausgeblendet) und in „Offene Punkte“ vermerken; der Mensch lädt das Bild später im Backend hoch.

### 7. Skripte verstehen

- Notiere kurz, was jedes Skript tut (Menü, Slider, Akkordeon) und auf welche Klassen es sich verlässt. Diese Klassen bleiben unverändert.
- **Inhalte im JavaScript** (Texte in einem Array, aus dem ein Slider gebaut wird) sind so nicht pflegbar → Entscheidungsliste: ins HTML verlagern oder fest lassen.

### 8. Gemischte Inhalte

Ein Element, das Text **und** einen Link oder eine Hervorhebung enthält (`<p>Mo–Fr 9–18 Uhr · <a href="tel:…">0284 …</a></p>`), kann nicht als Ganzes pflegbar werden, ohne den Link zu verlieren. → Entscheidungsliste. Empfehlung: als festen Text lassen und in „Offene Punkte – Core“ „Richtext“ vermerken. Alternative: den Textteil in ein eigenes `<span>` fassen (Strukturänderung, nur mit Zustimmung).

### 8a. Werte in Inline-Styles

Farben, Hintergrundbilder oder Breiten stehen oft direkt am Element (`style="background:#2F5FFF"`). `data-attr` kann einen `style` nicht teilweise setzen. Entscheidungsliste mit dieser Empfehlung:

1. **Fest lassen**, wenn sich der Wert selten ändert (Normalfall).
2. Soll eine **Farbe** pflegbar sein (z. B. je Kategorie): Feldtyp `color` und Markierung `data-style` – direkt am Element (`data-style="background:farbe"`, keine Designänderung) oder über eine CSS-Variable, wenn die Farbe an mehreren Stellen gebraucht wird (siehe `ki/5-listen-und-verweise.md`). Andere Werte (Bilder, Breiten) bleiben fest; vermerke den Wunsch in „Offene Punkte – Core“.

### 9. Was nicht abbildbar ist

Siehe `ki/1-system.md`, „Was dieses System kann“. Häufig: Formulare mit Versand, Suche, Logins, Kommentare, **Dropdown-Menüs**, **mehrere Menüs** (z. B. Haupt- und Fußmenü), **Listen in Listen**.

**Listen aus anderen Seiten** (neueste Beiträge, Kategorien, verwandte Artikel, Termine) und **Zuordnungen zwischen Seiten** kann das System – lies dafür `ki/5-listen-und-verweise.md`. Jeder Fund kommt mit einem Lösungsweg auf die Entscheidungsliste.

### 10. Seitentitel und Name

- Der Renderer setzt den `<title>` der Startseite auf den Website-Namen, auf Unterseiten „Titel – Name“. Hat der Prototyp einen längeren Startseitentitel („Café Lindenhof – Frühstück & Kuchen“), geht der Zusatz verloren. Melde das kurz und vermerke es in „Offene Punkte – Core“.
- Schlage als Website-Namen (`site.name`) den Markennamen vor (Logo-Text), nicht den ganzen `<title>`.

### 11. Reservierte Namen prüfen

Verwendet der Prototyp selbst `data-field`, `data-html`, `data-image`, `data-attr`, `data-if`, `data-repeat`, `data-partial`, `data-link`, `data-class`, `data-style`, `data-format`, `data-count` oder die Listenangaben `data-type`, `data-where`, `data-sort`, `data-limit`, `data-offset`, `data-exclude`? Dann melde es – diese Namen gehören dem System (Filter- und Sortierskripte nutzen sie oft).

### Ergebnis von Station 1

- Bericht in Alltagssprache (Seitentypen, wiederkehrende Teile, Listen, Auffälligkeiten) und die Entscheidungsliste.
- Bestandsaufnahme und Entscheidungen in `PROJEKT.md`.

---

## Station 3 – Bauen

Arbeite in dieser Reihenfolge. Trage nach jedem Schritt `schritt` in `config/status.json` ein. **Prüfpunkte** nach Schritt 5 und Schritt 7 (siehe unten).

### Schritt 1 – Dateien übernehmen

- Stylesheets, Skripte, Schriften und Designbilder nach `assets/`. Unterordner beibehalten (`_prototype/css/main.css` → `assets/css/main.css`).
- **Schriften** von externen Diensten (z. B. Google Fonts) nach Zustimmung aus Haltepunkt 1 herunterladen und nach `assets/fonts/` legen, mit eigener `@font-face`-Regel in einem eigenen Stylesheet; den externen Verweis entfernen.
- **Inhaltsbilder** nach `content/media/`, Dateinamen bereinigt (Kleinbuchstaben, Bindestriche, keine Umlaute).
- Dateien **nicht verändern**. Einzige Ausnahme: Pfade in CSS (`url(…)`), falls sich die Ordnerstruktur geändert hat.
- Bilder größer als etwa 500 KB oder breiter als 2000 px: in `PROJEKT.md` unter „Qualität“ vermerken (der Core verkleinert nur Bilder, die im Backend hochgeladen werden).

### Schritt 2 – Vorlagen anlegen

- Je Seitentyp: die passende HTML-Datei des Prototyps nach `templates/<seitentyp>.html` kopieren.
- **Pfade relativ zur Vorlage:** Ressourcen `../assets/…`, Inhaltsbilder `../content/media/…`. Absolute Pfade (`/css/…`) ebenso umstellen. So sieht die Vorlage direkt im Browser aus wie der Prototyp.
- Dummy-Inhalte bleiben stehen. Sie werden beim Zusammensetzen ersetzt.

### Schritt 3 – Wiederkehrende Teile auslagern

- Kopf und Fuß nach `templates/partials/header.html` bzw. `footer.html` kopieren – als HTML-Fragment ohne `<html>` und `<body>`. Pfade im Partial relativ zur Partial-Datei: `../../assets/…`.
- **In der Vorlage bleibt das Original stehen** und bekommt die Markierung direkt auf das äußere Element:
  ```html
  <header class="site-header" data-partial="header">
    … Original-Kopf aus dem Prototyp als Dummy …
  </header>
  ```
  Beim Zusammensetzen wird das ganze Element durch das Partial ersetzt. Die Vorlage sieht im Browser weiter aus wie der Prototyp. Markierungen **innerhalb** des Platzhalters werden weder ausgewertet noch geprüft – sie dürfen als Teil des Dummys stehen bleiben.
- **Kopf oder Fuß aus mehreren Geschwister-Elementen** (z. B. `<header>` plus ein fixiertes Overlay-Menü daneben): Ein Platzhalter kann nur ein Element ersetzen. Empfehlung auf der Entscheidungsliste: das zweite Element in ein eigenes Partial auslagern (`<div data-partial="menue">`), statt die Struktur umzubauen.

### Schritt 4 – Markierungen setzen

| Zweck | Markierung | Beispiel |
|---|---|---|
| Text | `data-field` | `<h1 data-field="hero_headline">Willkommen</h1>` |
| Bild | `data-image` | `<img src="../content/media/hero.jpg" alt="" data-image="hero_bild">` |
| Link auf eine Seite | `data-link` | `<a href="kontakt.html" data-link="kontakt">Kontakt</a>` |
| Klasse je nach Wert | `data-class` | `<a class="active" data-class="active:current">` |
| Attribut aus Wert | `data-attr` | `<a href="#" data-attr="href:url; title:titel">` |
| nur zeigen, wenn gefüllt | `data-if` | `<figure data-if="kopf_bild"> … </figure>` |
| erweiterbare Liste | `data-repeat` | siehe unten |
| wiederkehrender Teil | `data-partial` | siehe Schritt 3 |
| globaler Wert | `global.<feld>` | `<p data-field="global.footer_adresse">…</p>` |
| Seitenwerte | `page.title`, `page.description` | `<h1 data-field="page.title">` |
| Website-Name | `site.name` | `<a class="brand" data-field="site.name">` |
| Datum formatiert | `data-format` | `<time data-field="datum" data-format="d. MMMM yyyy" data-attr="datetime:datum">` – Platzhalter: `d dd M MM MMM MMMM yy yyyy` |
| Farbe aus Wert | `data-style` | `<a data-style="--kat-farbe:hauptkategorie.farbe">` |
| Wert einer verwiesenen Seite | Punktnotation | `<span data-field="hauptkategorie.title">` |
| Liste aus Seiten | `data-repeat="pages"` | siehe `ki/5-listen-und-verweise.md` |
| Anzahl passender Seiten | `data-count="pages"` | siehe `ki/5-listen-und-verweise.md` |
| pflegbarer Link (Feldtyp `link`) | Punktnotation | `<a data-attr="href:mehr.url; target:mehr.target" data-field="mehr.label">` |
| Link zur Startseite | `home` | `<a class="brand" data-attr="href:home">` |

- `<title>`, `<meta name="description">`, `lang` und Canonical setzt der Renderer selbst. Nicht markieren.
- **Jedes optionale Feld** braucht `data-if` – auf dem Element selbst oder auf dem umschließenden Element, damit nichts Leeres stehen bleibt.
- **Links auf andere Seiten** immer mit `data-link="<slug>"` (Startseite: `data-link="index"`). Den Dummy-`href` des Prototyps darfst du stehen lassen; er wird ersetzt.

**Erweiterbare Liste:** `data-repeat` steht auf dem **direkten Elternelement** der Einträge. Das **erste Kind** ist die Vorlage für jeden Eintrag; weitere Dummy-Kopien dürfen stehen bleiben und werden entfernt. Innerhalb gelten **nur** die IDs der Unterfelder sowie `page.*`, `global.*`, `site.*`, `home` – nicht die übrigen Felder der Seite. (Bei Listen aus Seiten – `data-repeat="pages"` – gelten andere Regeln, siehe `ki/5-listen-und-verweise.md`.)

```html
<div class="leistungen-list" data-repeat="leistungen">
  <article class="leistung">
    <h3 data-field="titel">Allgemeinmedizin</h3>
    <p data-field="text">Untersuchung und Beratung …</p>
  </article>
  <article class="leistung">…Dummy, wird entfernt…</article>
</div>
```

**Navigation** (flach, eine Ebene):

```html
<nav class="site-nav" data-repeat="nav">
  <a class="active" href="index.html"
     data-field="title"
     data-attr="href:url; aria-current:current"
     data-class="active:current">Start</a>
  <a href="ueber-uns.html">Über uns</a>
</nav>
```

`data-class="active:current"` setzt die Klasse `active` nur beim Eintrag der aktuellen Seite und entfernt sie bei allen anderen – auch wenn sie im Prototyp am ersten Link steht. Heißt die Klasse im Prototyp anders (`is-current`, `selected`), nimm diesen Namen.

### Schritt 5 – Baupläne schreiben

Nach `ki/3-redaktion.md`. Jede Feld-ID in einer Vorlage braucht ein Feld im Bauplan des Seitentyps (bzw. in `schemas/_global.json` für `global.*`). Dazu `config/site.json`: `name` (Markenname), `language` aus `<html lang>`, `baseUrl` nur, wenn die Domain bekannt ist, `specVersion` wie in `SPEC.md`. Trage außerdem die Hauptfarbe des Prototyps als Akzentfarbe des Backends ein: `"admin": { "accent": "#2F5FFF" }` – meist die Farbe von Knöpfen oder Links. So fühlt sich das Backend nach der eigenen Website an; ist die Farbe zu hell, gleicht das Backend den Kontrast selbst aus.

**Prüfpunkt 1:** Lies `config/pruefbericht.md`. Jetzt werden Vorlagen und Baupläne gegeneinander geprüft (Markierung ohne Feld, Feld ohne Markierung, optionales Feld ohne `data-if`).

### Schritt 6 – Erstbefüllung

Je Seite eine Datei `content/pages/<id>.json`. Texte **wörtlich** aus dem Prototyp, Alt-Texte aus dem Prototyp.

```json
{
  "id": "start",
  "type": "start",
  "title": "Start",
  "slug": "index",
  "description": "Hausarztpraxis in Kamp-Lintfort – persönliche Betreuung für die ganze Familie.",
  "parent": null,
  "order": 10,
  "inMenu": true,
  "status": "published",
  "fields": {
    "hero_headline": "Gut betreut, nah am Leben",
    "hero_bild": { "src": "media/praxis.jpg", "alt": "Heller Empfangsbereich der Praxis" },
    "leistungen": [
      { "titel": "Allgemeinmedizin", "text": "Untersuchung, Beratung und Behandlung." }
    ]
  }
}
```

- `id` = Dateiname, frei wählbar und danach unveränderlich (für die Startseite z. B. `start`). `slug` der Startseite ist immer `index`.
- `order` in Zehnerschritten (10, 20, 30) in der Reihenfolge der Navigation.
- `parent`: `null`, solange es keine Unterordnung gibt.
- `inMenu`: `true` für Seiten der Hauptnavigation; `false` z. B. für Impressum und Datenschutz.
- `status`: `published` für Seiten aus dem Prototyp; Seiten, die laut Entscheidungsliste neu angelegt werden, als `draft`.
- `description`: ein sachlicher Vorschlag aus dem Seiteninhalt (etwa 50–160 Zeichen), in `PROJEKT.md` als Vorschlag vermerkt.
- Bildwerte: `src` relativ zum Website-Stamm (`media/…`), **nicht** `content/media/…`.

Globale Inhalte in `content/global.json`:

```json
{ "fields": { "footer_adresse": "Musterstraße 1\n47475 Kamp-Lintfort" } }
```

### Schritt 7 – Prüfen

**Prüfpunkt 2:** Lies `config/pruefbericht.md`. Ziel: keine roten Befunde, jeder gelbe behoben oder in `PROJEKT.md` begründet. Danach Probeexport (der Prüfmonitor macht ihn im Speicher mit).

**Selbstprüfung**, falls kein aktueller Prüfbericht vorliegt:
- Jede `data-field`/`data-image`/`data-repeat`-ID gibt es im Bauplan (oder sie ist `page.*`, `global.*`, `site.*`, `nav`, `home`).
- Jedes Feld im Bauplan wird in einer Vorlage benutzt.
- Jedes optionale Feld hat `data-if`.
- Jeder Link auf eine andere Seite hat `data-link`, und die Zielseite existiert.
- Jede Seite hat `id`, `type`, `title`, `slug`, `description`, `status`, `fields`; genau eine hat `slug: "index"`.
- Jede Bilddatei, auf die ein Inhalt verweist, liegt in `content/media/`.

### Schritt 8 – Vergleich mit dem Prototyp

Bitte den Menschen erst in Station 4, die Vorschau im Backend anzusehen. Vergleiche vorher selbst, soweit du kannst: Vorlage und Prototyp müssen im Aufbau gleich sein.

---

## Stolperfallen

| Falsch | Warum | Richtig |
|---|---|---|
| `data-field` auf einem Element mit Kind-Elementen | ersetzt die ganze innere Struktur durch Text | Markierung auf das innerste Textelement |
| `data-field` auf Text mit `<strong>`, `<em>`, Links | Formatierung und Links gehen verloren | fest lassen, „Richtext“ vermerken (Station 1, Punkt 8) |
| `data-repeat` auf einem Container, der auch eine Überschrift enthält | die Überschrift wird zur Vorlage für jeden Eintrag | in Station 1 klären; nur mit Zustimmung umbauen |
| Link `href="kontakt.html"` ohne `data-link` | wird in Partials und Unterseiten zu einem kaputten Pfad | `data-link="kontakt"` |
| `class="active"` in der Navigationsvorlage ohne `data-class` | jeder Menüpunkt wird „aktiv“ | `data-class="active:current"` |
| `<div data-partial="header"></div>` leer | Vorlage zeigt im Browser keinen Kopf | Markierung auf das Original-Element |
| Dummy-Bild aus `assets/` für ein Inhaltsbild | Inhaltsbilder gehören nicht ins Design | `../content/media/…` |
| `src: "content/media/…"` im Inhalt | doppelter Pfad | `src: "media/…"` |
| Klassen umbenennen, CSS „aufräumen“ | verändert das Design, kann Skripte brechen | nichts am Design ändern |
| Feld-IDs mit Umlauten, Punkten oder Bindestrichen | ungültig | `hero_ueberschrift` |
| zwei Seitentypen mit derselben Vorlage | Doppelarbeit, Abweichungen | ein Seitentyp, mehrere Seiten |
| Seitenfeld innerhalb einer Liste verwenden | ist dort nicht erreichbar | Unterfeld anlegen oder `page.*`/`global.*` |

## Bekannte Grenzen

- **Navigation:** eine Ebene, ein Menü. `parent` ordnet nur die Seitenliste im Backend. Dropdowns und ein zweites Menü (z. B. im Fuß) gibt es noch nicht – Fußlinks mit `data-link` einzeln setzen.
- **Feste Links** auf bestimmte Seiten: `data-link`. **Links, die die Redaktion ändern soll** (Knopftext und Ziel): Feldtyp `link`.
- **Formatierte Texte** (Absätze, Fettungen, Links im Fließtext) gibt es noch nicht. `textarea` erzeugt nur Zeilenumbrüche.
- **Startseitentitel:** nur der Website-Name.
