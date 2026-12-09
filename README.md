# Bezugsraum-FlatFile-KBS

Ein flat-file Content-System ohne Server: Backend und Website sind HTML, CSS und Vanilla-JS. Redaktion läuft im Browser (Chrome/Edge) über die File System Access API; Inhalte und Konfiguration liegen als JSON und Templates im Projektordner.

Der verbindliche Vertrag für Verhalten, Datenformat und Module ist **[SPEC.md](SPEC.md)** (Stand v0.13). Dieses README fasst nur Orientierung und Einstieg zusammen.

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
| `pruefen.html` | Projektprüfung (Doppelklick) |
| `tests/` | Testseiten (unit, content, form, export, render, check) |
| `beispiel/` | fester **Prüfstand** inkl. `erwartet/`; Backend öffnet ihn nur lesend |
| `spielwiese/` | Ordner für **Handtests** (wie ein echtes Projekt) |
| `_spike/` | frühe Machbarkeitstests / Spike |
| `ki/` | Anleitung für die KI (Teil des Pakets; u. a. `SKILL.md`, `vorlagen/`) |
| `werkzeuge/` | Hilfsskripte (z. B. Paketierung) |
| `docs/` | Entwicklungsdokumentation (nicht Teil eines Nutzerprojekts) |
| `docs/reviews/` | Review-Berichte (`review-*.md`) |
| `SPEC.md` | Vertrag |

Die Struktur eines **Projektordners** (was das Backend öffnet) steht in SPEC Abschnitt 3 (`config/`, `schemas/`, `templates/`, `content/`, `dist/`, …).

## Schnellstart

1. Diesen Ordner in Chrome oder Edge öffnen.
2. `admin.html` per Doppelklick starten.
3. Als Projektordner `spielwiese/` wählen (nicht `beispiel/` – das ist der Prüfstand).
4. Seiten bearbeiten, speichern, bei Bedarf exportieren (`dist/` entsteht im gewählten Projektordner).

Tests: Dateien unter `tests/` per Doppelklick öffnen (ebenfalls Chrome/Edge). Maßgeblich ist das Verhalten im Browser, nicht nur die Automatisierung.

## Arbeitsweise

- **Cursor** baut und ändert Code und SPEC nach Auftrag.
- **Claude Code** prüft (Reviews); Befunde werden unter `docs/reviews/` festgehalten und gegen die SPEC geklärt.
- **SPEC.md** ist der Vertrag: bei Unklarheiten gilt die SPEC; Widersprüche melden, nicht still entscheiden.
- **Commits** nach abgeschlossenen Schritten/Teilen; klarer Bezug zum Inhalt.
- **Chrome per Doppelklick** (`file://`) ist der maßgebliche Laufweg für Backend und Tests.

## Stand

Erledigt (laut Commits und SPEC):

- Schritte **0–4** (Fundament, Renderer, Export, Backend/Vorschau)
- **3b** Repeater
- **3c** Seitenverwaltung (anlegen, duplizieren, Papierkorb, Sortieren)
- Meilenstein **„Backend fertig“** inkl. Korrekturen (u. a. SPEC v0.13, Review-Befunde K11/K12, S1–S15)

Feldtypen derzeit: `text`, `textarea`, `image`, `repeater`.

## Offene Punkte

Aus SPEC („Später“ / Abschnitt 10) und Reviews, noch nicht umgesetzt:

- Einrichtungsmodus und Hilfe-Panel (**Schritt 5**), KI-Führung über `ki/SKILL.md`
- **Migrationen** (`migrate.js`, `specVersion`)
- weitere Feldtypen (z. B. `link`, `richtext` – SPEC nennt Platzhalter bis dahin)
- SEO-Erweiterungen (Sitemap, Open Graph, optionaler SEO-Titel), Weiterleitungen bei Slug-Änderung, Mehrsprachigkeit
- Hilfe-Panel im Backend zum Einrichtungsfortschritt

Bekannte Restthemen aus Reviews nur, soweit nicht bereits behoben: siehe `docs/reviews/review-backend.md` / `docs/reviews/review-backend-claude.md` und neuere Commits.

## Paket erstellen

Ein leeres Nutzerpaket (ohne Tests, Prüfstand und Entwicklungsdokumentation):

```bash
./werkzeuge/paket-erstellen.sh
```

Ergebnis: `build/kbs-paket/` (`build/` steht in `.gitignore`). Details und Abgrenzung Repository ↔ Paket: SPEC Abschnitt 3.

## Nächste Schritte

1. **Schritt 5** – Hilfe-Panel / Einrichtungsfortschritt im Backend
2. Weitere Feldtypen, Migrationen, SEO
