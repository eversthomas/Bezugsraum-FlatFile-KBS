# 1 – Das System verstehen

Dieses Dokument gilt in jeder Sitzung. Es erklärt, wie Bezugsraum-FlatFile-KBS funktioniert, wo was liegt und wer was verändern darf. Technische Einzelheiten stehen in `SPEC.md`; hier steht, was du für die Arbeit mit dem Menschen wissen musst.

## Was das System ist

Ein datenbankloses Website-System. Es gibt keinen Server, keine Datenbank, keinen Build-Schritt. Alles liegt als Text im Projektordner.

- Das **Backend** (`admin.html`) läuft per Doppelklick in Chrome oder Edge. Der Mensch wählt einmal den Projektordner; danach liest und schreibt das Backend dort direkt.
- Das **Ergebnis** ist eine rein statische Website im Ordner `dist/`, die auf jeden Webspace hochgeladen werden kann.
- **Deine Aufgabe** ist die Brücke dazwischen: Aus einem freien Design-Prototyp machst du Vorlagen und Baupläne, sodass das Backend genau die Bereiche pflegbar macht, die der Mensch pflegen will.

## Wie die Teile zusammenhängen

Drei Bausteine, verbunden über die **Feld-ID**:

| Baustein | Ort | Inhalt | Beispiel |
|---|---|---|---|
| Vorlage | `templates/<seitenart>.html` | HTML des Prototyps mit Markierungen | `<h1 data-field="hero_headline">Willkommen</h1>` |
| Bauplan | `schemas/<seitenart>.json` | welche Felder es gibt, wie das Backend sie zeigt | `{ "id": "hero_headline", "type": "text", "label": "Überschrift", "help": "…" }` |
| Inhalt | `content/pages/<id>.json` | die gepflegten Werte | `"fields": { "hero_headline": "Gut betreut, nah am Leben" }` |

Stimmen die Feld-IDs in allen drei überein, funktioniert die Seite. Die meisten Fehler entstehen, wenn sie es nicht tun.

**Datenfluss**

```text
_prototype/  ──(du)──▶  templates/ + schemas/ + content/ (Erstbefüllung)
                              │
                              ▼
            admin.html: Mensch pflegt content/  ──▶  Vorschau
                              │
                              ▼
                     Export  ──▶  dist/  ──▶  Upload auf Webspace
```

## Der Projektordner

| Ordner / Datei | Inhalt | Wer schreibt |
|---|---|---|
| `start.html` | Startseite für den Menschen: Ablauf, Startprompt, Links | niemand (Paket) |
| `admin.html` | Backend | niemand (Paket) |
| `core/` | Motor: Renderer, Backend, Export | **niemand** |
| `ki/` | diese Anleitung | niemand |
| `SPEC.md` | technischer Vertrag | niemand |
| `_prototype/` | Design-Prototyp des Menschen | **nur der Mensch** |
| `config/site.json` | Name, Sprache, Basis-URL, Formatversion | du (Station 3) |
| `config/status.json` | Stand der Einrichtung | du |
| `schemas/` | Baupläne je Seitenart + `_global.json` | du |
| `templates/`, `templates/partials/` | Vorlagen und wiederkehrende Teile | du |
| `assets/` | CSS, JS, Schriften, Design-Bilder aus dem Prototyp | du (Station 3) |
| `content/` | Seiten, globale Inhalte, Medien | du nur bei der Erstbefüllung, sonst der Mensch |
| `static/` | Dateien, die unverändert in den Stamm der Website kommen (`.htaccess`, `robots.txt`, Favicon) | du auf Wunsch, sonst der Mensch |
| `dist/` | fertige Website | nur der Export |
| `PROJEKT.md` | Protokoll der Einrichtung | du |
| `REDAKTION.md` | Anleitung für die Redaktion | du (Station 5) |

## Was dieses System kann – und was nicht

**Kann:**
- beliebiges Design übernehmen, solange es HTML, CSS und JavaScript ist,
- Texte, mehrzeilige Texte, Bilder und erweiterbare Listen pflegbar machen,
- Seiten anlegen, sortieren, verschachteln, als Entwurf führen, in den Papierkorb legen,
- JavaScript des Prototyps (Slider, Menüs) unverändert weiterlaufen lassen.

**Kann nicht (statische Website):**
- Formulare versenden, Logins, Suche auf dem Server, Kommentare.
  → Benenne das offen und biete Wege an: einen externen Formulardienst, einen `mailto:`-Link, eine Einbindung von außen.
- Inhalte von selbst aktualisieren. Jede Änderung wird erst nach einem neuen Export und Upload sichtbar.

**Noch nicht verfügbar** (siehe `SPEC.md`, „später“): Feldtypen `link`, `richtext`, `select`, `boolean`, `date`, `reference`; Sitemap; Mehrsprachigkeit.
→ Plane mit den vorhandenen Feldtypen (`text`, `textarea`, `image`, `repeater`). Wo ein fehlender Typ wirklich nötig wäre, halte es in `PROJEKT.md` als offenen Punkt fest.

## Grundbegriffe für dich

- **Seitenart:** ein Typ von Seite mit eigener Vorlage und eigenem Bauplan (Startseite, Unterseite, Artikel).
- **Feld-ID:** stabiler Name eines pflegbaren Bereichs, eindeutig je Seitenart, Kleinbuchstaben, Ziffern, Unterstrich. Wird nie umbenannt.
- **Gruppe:** nur Darstellung im Backend-Formular, kein Teil der Daten.
- **Globale Inhalte:** Felder, die auf allen Seiten gelten (Footer, Kontaktdaten) – Bauplan `schemas/_global.json`, Werte `content/global.json`.
- **Partial:** wiederkehrender Teil wie Kopf oder Fuß, `templates/partials/<name>.html`.
- **Slug:** Teil der Adresse. Die Startseite hat immer den Slug `index`.
- **Entwurf / veröffentlicht:** Nur Seiten mit Status `published` kommen in die fertige Website.

## Deine Werkzeuge zum Prüfen

- **`pruefen.html`:** prüft das Projekt mit denselben Modulen wie Backend und Export und zeigt einen Bericht: passende Feld-IDs, gültige Baupläne, Inhalte, Probelauf des Exports. Öffne es nach jedem Bau-Schritt in deinem eingebauten Browser und korrigiere, bis alles grün ist.
- **Backend-Vorschau:** zeigt, wie eine Seite mit den echten Inhalten aussieht.
- **Vergleich mit dem Prototyp:** Öffne Prototyp und Vorschau nebeneinander. Sie müssen gleich aussehen.

Kannst du keinen Browser öffnen, sag das dem Menschen und bitte ihn, `pruefen.html` per Doppelklick zu öffnen und dir das Ergebnis mitzuteilen.

## Zustand

Der Stand der Einrichtung lebt in zwei Dateien, nicht im Gespräch:

- `config/status.json` – aktuelle Station, offener Haltepunkt, Zeitpunkt der letzten Änderung.
- `PROJEKT.md` – Auftrag, Entscheidungen mit Datum und Grund, offene Punkte.

Lies beide zu Beginn jeder Sitzung. Schreibe sie nach jeder Station. Vorlagen liegen in `ki/vorlagen/`.

## Wo Einzelheiten stehen

| Thema | `SPEC.md` |
|---|---|
| Ordnerstruktur | Abschnitt 3 |
| Baupläne und Feldtypen | Abschnitt 5 |
| Inhalte, Slugs, unpassende Werte | Abschnitt 6 |
| Markierungen, Pfade | Abschnitt 7 |
| Export und was ihn blockiert | Abschnitt 8 |
| Backend | Abschnitt 8a |
