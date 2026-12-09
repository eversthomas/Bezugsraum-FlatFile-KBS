# Bezugsraum-FlatFile-KBS

Ein flat-file Content-System ohne Server: Backend und Website sind HTML, CSS und Vanilla-JS. Redaktion läuft im Browser (Chrome/Edge) über die File System Access API; Inhalte und Konfiguration liegen als JSON und Templates im Projektordner.

Der verbindliche Vertrag für Verhalten, Datenformat und Module ist **[SPEC.md](SPEC.md)** (Stand v0.14). Dieses README fasst Orientierung und Einstieg zusammen.

## Grundprinzipien

Kurz aus der SPEC:

- Kein Server, kein Node, kein Build; kein CDN, keine externen Bibliotheken.
- Dateizugriff nur über `core/lib/fs.js` (File System Access API).
- Daten sind Text (JSON); Templates bleiben gültiges HTML mit `data-`-Markierungen.
- Die KI baut Struktur (`schemas/`, `templates/`, `config/`); der Mensch pflegt Inhalte.
- Unterstützte Browser fürs Backend: Chrome und Edge.

Details: SPEC Abschnitte 1 und 2.

## Ordnerstruktur (Repository)

| Pfad | Rolle |
|---|---|
| `core/` | Motor (lib + admin) – von der Projekts-KI nicht verändern |
| `admin.html` | Einstieg Backend (Doppelklick) |
| `pruefen.html` | Projektprüfung / Prüfmonitor → schreibt `config/pruefbericht.md` |
| `start.html` | Einstieg für die Einrichtung (Prompt + Links) |
| `tests/` | Testseiten (unit, content, form, export, render, check) |
| `beispiel/` | fester **Prüfstand** inkl. `erwartet/`; Backend öffnet ihn nur lesend |
| `spielwiese/` | Ordner für **Handtests** (wie ein echtes Projekt) |
| `_spike/` | frühe Machbarkeitstests / Spike |
| `ki/` | Anleitung für die KI (`SKILL.md`, Stationen, `vorlagen/`) |
| `werkzeuge/` | Hilfsskripte (z. B. Paketierung) |
| `docs/` | Entwicklungsdokumentation (nicht Teil eines Nutzerprojekts) |
| `docs/reviews/` | Review-Berichte (`review-*.md`) |
| `SPEC.md` | Vertrag |

Die Struktur eines **Projektordners** (was das Backend öffnet) steht in SPEC Abschnitt 3 (`config/`, `schemas/`, `templates/`, `content/`, `dist/`, …).

## KI-Einrichtung (`ki/`)

- Einstieg: `ki/SKILL.md` (Stationen 0–5, Haltepunkte, harte Regeln).
- Details: `ki/1-system.md` … `ki/4-qualitaet.md`, Vorlagen unter `ki/vorlagen/`.
- Fortschritt: `config/status.json` (inkl. Feld `schritt` in Station 3) und `PROJEKT.md`.
- Prüfung: Mensch öffnet `pruefen.html` (Chrome/Edge); der **Prüfmonitor** prüft bei Dateiänderungen erneut und schreibt `config/pruefbericht.md` für die KI.

## Schnellstart

1. Diesen Ordner in Chrome oder Edge öffnen.
2. `admin.html` per Doppelklick starten – oder zuerst `start.html` für die KI-Einrichtung.
3. Als Projektordner `spielwiese/` wählen (nicht `beispiel/` – das ist der Prüfstand).
4. Seiten bearbeiten, speichern, bei Bedarf exportieren (`dist/` entsteht im gewählten Projektordner).

Tests: Dateien unter `tests/` per Doppelklick öffnen (ebenfalls Chrome/Edge).

## Arbeitsweise

- **Cursor** baut und ändert Code und SPEC nach Auftrag.
- **Claude Code** prüft (Reviews); Befunde werden unter `docs/reviews/` festgehalten und gegen die SPEC geklärt.
- **SPEC.md** ist der Vertrag: bei Unklarheiten gilt die SPEC; Widersprüche melden, nicht still entscheiden.
- **Commits** nach abgeschlossenen Schritten/Teilen; klarer Bezug zum Inhalt.
- **Chrome per Doppelklick** (`file://`) ist der maßgebliche Laufweg für Backend und Tests.

## Stand

Erledigt (laut Commits und SPEC):

- Schritte **0–4** (Fundament, Renderer, Export, Backend/Vorschau)
- **3b** Repeater, **3c** Seitenverwaltung
- Meilenstein **„Backend fertig“** (SPEC v0.13)
- KI-Paket und Prüfmonitor (SPEC v0.14): `pruefen.html` → `config/pruefbericht.md`, Teilstände ohne Seiten, Direktiven `data-link` / `data-class`

Feldtypen derzeit: `text`, `textarea`, `image`, `repeater`.

## Offene Punkte

Aus SPEC („Später“ / Abschnitt 10) und Reviews:

- Hilfe-Panel im Backend (**Schritt 5**) zum Lesen von `config/status.json`
- **Migrationen** (`migrate.js` ist in SPEC 2a als geplant gekennzeichnet, Datei fehlt noch)
- weitere Feldtypen (z. B. `link`, `richtext`)
- SEO-Erweiterungen, Weiterleitungen bei Slug-Änderung, Mehrsprachigkeit

Reviews: `docs/reviews/`.

## Paket erstellen

Ein leeres Nutzerpaket (ohne Tests, Prüfstand und Entwicklungsdokumentation):

```bash
./werkzeuge/paket-erstellen.sh
```

Ergebnis: `build/kbs-paket/` (`build/` steht in `.gitignore`). Enthalten u. a. `admin.html`, `start.html`, `pruefen.html`, `core/`, `ki/`, minimales Gerüst (`schemas/_global.json`, `content/global.json`, `config/site.json`). Keine `LIESMICH.txt` in `assets/`, `content/media/` oder `static/` (Export überspringt `LIESMICH.txt` ohnehin). Details: SPEC Abschnitt 3.

## Nächste Schritte

1. **Schritt 5** – Hilfe-Panel / Einrichtungsfortschritt im Backend
2. Weitere Feldtypen, Migrationen, SEO
