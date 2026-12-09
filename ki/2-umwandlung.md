# 2 – Prototyp in Vorlagen umwandeln

Dieses Dokument brauchst du in Station 1 (Verstehen) und Station 3 (Bauen).

**Ziel:** Die fertige Website sieht exakt aus wie der Prototyp. Pflegbar ist genau das, was der Mensch in Station 2 bestätigt hat. Du veränderst das Design nicht – du ergänzt nur Markierungen.

---

## Station 1 – Den Prototyp lesen

### 1. Bestandsaufnahme

Liste alles auf, was in `_prototype/` liegt:

- HTML-Dateien (eine oder mehrere),
- Stylesheets (eigene Dateien und `<style>`-Blöcke),
- Skripte (eigene Dateien und Inline-Skripte),
- Bilder, Schriften, Icons,
- externe Ressourcen (Google Fonts, CDNs, eingebettete Karten oder Videos).

### 2. Seitenarten erkennen

- **Mehrere HTML-Dateien mit gleichem Aufbau** (gleicher Kopf, gleicher Fuß, ähnlicher Inhaltsbereich) sind meist **eine** Seitenart mit mehreren Seiten.
- **Deutlich verschiedener Aufbau** bedeutet eigene Seitenarten (Startseite, Unterseite, Artikel, Team).
- **Nur eine HTML-Datei:** Das ist meist die Startseite. Schlage zusätzlich eine schlichte Unterseite vor (gleicher Kopf und Fuß, einfacher Inhaltsbereich), damit später weitere Seiten möglich sind – und frage nach.
- **Eine Datei, die mehrere „Seiten“ per Reiter oder Anker zeigt:** Frage, ob das eine lange Seite bleibt oder in mehrere Seiten aufgeteilt werden soll.

### 3. Wiederkehrende Teile erkennen

Was auf allen Seiten gleich ist – Kopf, Navigation, Fuß – wird zu einem Partial. Die Navigation wird zur automatischen Seitennavigation (siehe unten).

### 4. Listen erkennen

Gleich aufgebaute Geschwister-Elemente (Karten, Leistungen, Teammitglieder, FAQ, Termine) sind Kandidaten für eine erweiterbare Liste (`repeater`). Notiere je Liste: Was ist ein Eintrag? Welche Teile hat er?

### 5. Bilder unterscheiden

- **Inhaltsbilder** (Fotos, Illustrationen zu einem Text) → Kandidaten für pflegbare Bilder.
- **Designbilder** (Logo, Hintergründe, Muster, Icons) → bleiben fest in `assets/`.

Im Zweifel: fest lassen und in Station 2 fragen.

### 6. Skripte verstehen

- Notiere kurz, was jedes Skript tut (Menü, Slider, Akkordeon).
- Prüfe, ob ein Skript sich auf bestimmte Klassen oder Strukturen verlässt. Diese dürfen beim Markieren nicht verändert werden.
- **Inhalte im JavaScript** (z. B. Texte in einem Array, aus dem ein Slider gebaut wird) sind so nicht pflegbar. Benenne das und biete an, sie ins HTML zu verlagern – nur nach Zustimmung.

### 7. Was nicht abbildbar ist

Formulare mit Versand, Suche, Logins, Kommentarfunktionen: klar benennen, Alternativen anbieten (`ki/1-system.md`, „Was dieses System kann“).

### 8. Reservierte Namen prüfen

Verwendet der Prototyp selbst `data-field`, `data-html`, `data-image`, `data-attr`, `data-if`, `data-repeat` oder `data-partial`? Dann melde es – diese Namen gehören dem System.

### Ergebnis von Station 1

- Ein Bericht in Alltagssprache für den Menschen (Seitenarten, wiederkehrende Teile, Listen, Auffälligkeiten).
- Die Bestandsaufnahme in `PROJEKT.md`.

---

## Station 3 – Bauen

Arbeite in dieser Reihenfolge. Prüfe nach den Schritten 3, 6 und 8 mit `pruefen.html`.

### Schritt 1 – Assets übernehmen

- Kopiere Stylesheets, Skripte, Schriften und Designbilder nach `assets/`. Behalte die Unterordner des Prototyps bei (`_prototype/css/main.css` → `assets/css/main.css`).
- Verändere die Dateien **nicht**. Einzige Ausnahme: Pfade in CSS (`url(…)`), falls sich die Ordnerstruktur geändert hat.
- `<style>`- und Inline-Skript-Blöcke dürfen im Template bleiben.

### Schritt 2 – Vorlagen anlegen

- Je Seitenart: eine HTML-Datei des Prototyps nach `templates/<seitenart>.html` kopieren.
- **Pfade** zu Ressourcen so anpassen, dass sie **relativ zur Template-Datei** stimmen: `css/main.css` → `../assets/css/main.css`. So sieht die Vorlage direkt im Browser aus wie der Prototyp.
- Absolute Pfade (`/css/main.css`) ebenfalls auf `../assets/…` umstellen.
- Dummy-Inhalte bleiben stehen. Sie werden beim Zusammensetzen ersetzt.

### Schritt 3 – Wiederkehrende Teile auslagern

- Kopf und Fuß nach `templates/partials/header.html` bzw. `footer.html` verschieben – als HTML-Fragment ohne `<html>` und `<body>`.
- Pfade im Partial relativ zur Partial-Datei: `../../assets/…`.
- In den Vorlagen an ihrer Stelle: `<div data-partial="header"></div>`. Das Platzhalter-Element verschwindet beim Zusammensetzen vollständig.

### Schritt 4 – Markierungen setzen

| Zweck | Markierung | Beispiel |
|---|---|---|
| Text | `data-field` | `<h1 data-field="hero_headline">Willkommen</h1>` |
| Bild | `data-image` | `<img src="../assets/img/dummy.jpg" alt="" data-image="hero_bild">` |
| Attribut aus Wert | `data-attr` | `<a href="#" data-attr="href:url; title:titel">` |
| nur zeigen, wenn gefüllt | `data-if` | `<figure data-if="kopf_bild"> … </figure>` |
| erweiterbare Liste | `data-repeat` | siehe unten |
| wiederkehrender Teil | `data-partial` | `<div data-partial="footer"></div>` |
| globaler Wert | `global.<feld>` | `<p data-field="global.footer_adresse">…</p>` |
| Seitenwerte | `page.title`, `page.description` | `<h1 data-field="page.title">` |
| Website-Name | `site.name` | `<a class="brand" data-field="site.name">` |

`<title>`, `<meta name="description">`, `lang` und Canonical setzt der Renderer selbst. Markiere sie nicht.

**Erweiterbare Liste:** `data-repeat` steht auf dem **direkten Elternelement** der Einträge. Das **erste Kind** ist die Vorlage für jeden Eintrag; weitere Dummy-Kopien dürfen stehen bleiben und werden entfernt. Innerhalb gelten die IDs der Unterfelder.

```html
<div class="leistungen-list" data-repeat="leistungen">
  <article class="leistung">
    <h3 data-field="titel">Allgemeinmedizin</h3>
    <p data-field="text">Untersuchung und Beratung …</p>
  </article>
  <article class="leistung">…Dummy, wird entfernt…</article>
</div>
```

**Navigation:**

```html
<nav class="site-nav" data-repeat="nav">
  <a href="#" data-field="title" data-attr="href:url; aria-current:current">Start</a>
  <a href="#">Über uns</a>
</nav>
```

Logo- oder Markenlink zur Startseite: `data-attr="href:home"`.

### Schritt 5 – Baupläne schreiben

Nach `ki/3-redaktion.md`. Jede Feld-ID in einer Vorlage braucht ein Feld im Bauplan der Seitenart (bzw. in `_global.json` für `global.*`).

### Schritt 6 – `config/site.json`

`name` aus dem Prototyp (Logo-Text oder `<title>`), `language` aus `<html lang>`, `baseUrl` leer, solange die Adresse unbekannt ist, `specVersion` wie in `SPEC.md`.

### Schritt 7 – Erstbefüllung

- Je Seite des Prototyps eine Datei `content/pages/<id>.json`. Die Startseite hat `id` und `slug` `index`.
- Texte **wörtlich** aus dem Prototyp übernehmen.
- Inhaltsbilder nach `content/media/` kopieren (Dateinamen bereinigt: Kleinbuchstaben, Bindestriche, keine Umlaute), Alt-Texte aus dem Prototyp.
- `description` je Seite: einen sachlichen Vorschlag aus dem Seiteninhalt formulieren und in `PROJEKT.md` als Vorschlag vermerken.
- Neue Seiten bekommen Status `published`, wenn sie im Prototyp vorhanden waren.

### Schritt 8 – Prüfen

1. `pruefen.html` öffnen, bis alles grün ist.
2. Prototyp und Vorschau nebeneinander vergleichen – sie müssen gleich aussehen.
3. Probeexport.

---

## Stolperfallen

| Falsch | Warum | Richtig |
|---|---|---|
| `data-field` auf einem Element mit Kind-Elementen (`<div data-field="x"><h2>…</h2><p>…</p></div>`) | ersetzt die ganze innere Struktur durch Text | Markierung auf das innerste Textelement setzen |
| `data-field` auf Text mit `<strong>`, `<em>`, Links | Formatierung geht verloren | als fester Text belassen oder in `PROJEKT.md` vermerken: „bräuchte Richtext“ |
| `data-repeat` auf einem Container, der auch eine Überschrift enthält | die Überschrift wird zur Vorlage für jeden Eintrag | Einträge in ein eigenes Elternelement fassen – nur wenn das Design dadurch unverändert bleibt, sonst nachfragen |
| Klassen umbenennen, CSS „aufräumen“ | verändert das Design, kann Skripte brechen | nichts am Design ändern |
| Feld-IDs mit Umlauten, Punkten oder Bindestrichen | ungültig | `hero_ueberschrift` |
| zwei Seitenarten mit derselben Vorlage | Doppelarbeit, Abweichungen | eine Seitenart, mehrere Seiten |
| Pfade relativ zu `_prototype/` stehen lassen | Vorlage findet nichts | relativ zur Template-Datei |
| Inhalte in `assets/` ablegen | nicht pflegbar | Inhaltsbilder nach `content/media/` |

## Bekannte Grenzen

- **Aktive Klasse in der Navigation:** Kennzeichnet der Prototyp die aktuelle Seite mit einer Klasse (z. B. `.active`), kann das System das derzeit nicht nachbilden – es setzt `aria-current="page"`. Melde das in Station 1 und schlage vor, die Regel im CSS um `[aria-current="page"]` zu ergänzen. Das ist eine Designänderung und braucht die Zustimmung des Menschen.
- **Links als pflegbare Felder** (Text plus Ziel) gibt es noch nicht. Buttons und Links bleiben fest, oder du nutzt zwei Textfelder mit `data-attr` – nur, wenn der Mensch das ausdrücklich braucht.
- **Formatierte Texte** (Absätze, Fettungen, Listen im Fließtext) gibt es noch nicht. `textarea` erzeugt nur Zeilenumbrüche.
