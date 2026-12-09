# Bezugsraum-FlatFile-KBS

Ein flat-file Content-System ohne Server: Backend und Website sind HTML, CSS und Vanilla-JS. Redaktion läuft im Browser (Chrome/Edge) über die File System Access API; Inhalte und Konfiguration liegen als JSON und Templates im Projektordner.

Der verbindliche Vertrag für Verhalten, Datenformat und Module ist **[SPEC.md](SPEC.md)** (Stand v0.16). Dieses README fasst Orientierung und Einstieg zusammen.

## Ein Website-Projekt beginnen

### So beginnst du ein Website-Projekt

1. **Herunterladen:** Lade die Datei `bezugsraum-kbs-<version>.zip` aus dem neuesten Release herunter und entpacke sie per Doppelklick. Es entsteht der Ordner `mein-website-projekt`.
2. **Umbenennen:** Gib dem Ordner den Namen deiner Website, zum Beispiel `cafe-lindenhof`, und lege ihn dorthin, wo du arbeiten möchtest, zum Beispiel in `Sites`. Lege **keinen zusätzlichen Ordner** darum herum.
3. **Kontrollieren:** Direkt in deinem Ordner liegen `start.html`, `admin.html`, `core`, `ki` und `_prototype`.
4. **Prototyp ablegen:** Lege deinen Design-Prototyp – eine HTML-Datei oder mehrere, mit CSS, Bildern und Skripten – in den vorhandenen Ordner `_prototype`. Lege keinen neuen Ordner an; er heißt genau `_prototype` (mit „e“ am Ende).
5. **KI öffnen:** Starte Claude Code oder Cursor in einer neuen Sitzung und öffne **genau deinen Website-Ordner** – den Ordner, in dem `start.html` liegt.
   - Claude Code im Terminal: `cd "<Pfad zu deinem Ordner>"` und dann `claude`
   - Claude-App: deinen Ordner als Arbeitsordner wählen
   - Cursor: Datei → Ordner öffnen
6. **Starten:** Kopiere den Startprompt und füge ihn ein. Die KI führt dich durch alles Weitere.

**Merkregel:** Der Ordner, in dem `start.html` liegt, ist der Ordner, den die KI bekommt.

**Weitere Website:** Diesen Ordner im Finder duplizieren (Rechtsklick → Duplizieren) und umbenennen – am besten, bevor du einen Prototyp hineinlegst. Oder das Release-ZIP erneut entpacken.

Der Startprompt steht in `start.html` (Knopf „Kopieren“):

```text
Lies ki/SKILL.md und führe mich durch die Einrichtung meiner Website.
```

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
| `pruefen.html` | Projektprüfung / Prüfmonitor → schreibt `config/pruefbericht.md` und `.json` |
| `beispiel-blog/` | Blog-Prüfstand **vor** Paket 3 (Regression), nur lesend |
| `beispiel-blog-2/` | derselbe Blog **mit** Paket-3-Mitteln inkl. `erwartet/` |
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
| `LICENSE` | MIT-Lizenz |

Die Struktur eines **Projektordners** (was das Backend öffnet) steht in SPEC Abschnitt 3 (`config/`, `schemas/`, `templates/`, `content/`, `dist/`, …).

Gibt es in diesem Ordner `tests/` und `beispiel/`, ist das die **Werkstatt** zur Entwicklung des Systems – kein Website-Projekt. Für eine echte Website ein Release-ZIP oder ein Testpaket verwenden.

## KI-Einrichtung (`ki/`)

- Einstieg: `ki/SKILL.md` (Stationen 0–5, Haltepunkte, harte Regeln).
- Details: `ki/1-system.md` … `ki/4-qualitaet.md`, Vorlagen unter `ki/vorlagen/`.
- Fortschritt: `config/status.json` (inkl. Feld `schritt` in Station 3) und `PROJEKT.md`.
- Prüfung: Mensch öffnet `pruefen.html` (Chrome/Edge) und wählt denselben Projektordner wie im Backend; der **Prüfmonitor** prüft bei Dateiänderungen erneut und schreibt `config/pruefbericht.md` / `.json` für die KI.

## Schnellstart (Werkstatt)

1. Diesen Ordner in Chrome oder Edge öffnen.
2. `admin.html` per Doppelklick starten – oder zuerst `start.html`.
3. Als Projektordner `spielwiese/` wählen (nicht `beispiel/` – das ist der Prüfstand).
4. Seiten bearbeiten, speichern, bei Bedarf exportieren (`dist/` entsteht im gewählten Projektordner).

Tests: Dateien unter `tests/` per Doppelklick öffnen (ebenfalls Chrome/Edge).  
`tests/pruefstand-test.html` vergleicht `beispiel/` und `beispiel-blog-2/` mit `erwartet/` (über den lokalen HTTP-Server der Werkstatt); `beispiel-blog/` wird nur gerendert, ohne Soll-Vergleich.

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
- Nach Testlauf 1 (SPEC v0.15): IndexedDB-Handle je Seitenordner, Prüfung ohne `data-link`-Fehlalarme, gebündelter Bericht (`report.js`), Export-Hinweise einklappbar
- Backend-Oberfläche (SPEC v0.16): feste Kopfzeile, Spalten ziehen, Formulargruppen, `admin.accent`, Auto-Export, `projekt-aktualisieren.sh`
- Blog-Fähigkeit (SPEC v0.17 / Paket 3): `date`, `reference`, `color`, `select`, `link`; `data-repeat="pages"` / `data-count`; Punktnotation; `data-style` / `data-format`; Prüfstand `beispiel-blog-2/`
- SPEC v0.18: link-Ausgabe (`.url`/`.label`/`.target`), `data-if="pages"`, where-Literale, erlaubte Liste-in-Liste, Prüf-Fehlalarme behoben
- Release-ZIP und Einstiegsanleitung (ab `KBS.version` 0.1.0)

### Neu in 0.2.0

- Blog-Funktionen: Listen aus Seiten (`data-repeat="pages"` / `data-count` / `data-if="pages"`), Verweise, Datum, Farben, pflegbare Links
- Backend-Verbesserungen (Feldtypen, Löschwarnung, Entwurf-Markierung in Auswahllisten)
- Weniger Fehlalarme im Prüfbericht (Mehrfach-Verweis als Liste, Cross-Schema-Nutzung)

Feldtypen derzeit: `text`, `textarea`, `image`, `repeater`, `date`, `reference`, `color`, `select`, `link`.

## Offene Punkte

Aus SPEC („Später“ / Abschnitt 10) und Reviews:

- Hilfe-Panel im Backend (**Schritt 5**) zum Lesen von `config/status.json`
- **Migrationen** (`migrate.js` ist in SPEC 2a als geplant gekennzeichnet, Datei fehlt noch)
- weitere Feldtypen (z. B. `richtext`, `boolean`)
- SEO-Erweiterungen, Weiterleitungen bei Slug-Änderung, Mehrsprachigkeit

Reviews: `docs/reviews/`.

## Testpaket erzeugen

Entwicklung / Handtest ohne GitHub-Release:

```bash
# Standardziel: build/kbs-paket/ (wird geleert und neu befüllt)
./werkzeuge/paket-erstellen.sh

# Eigenes Ziel (muss fehlen oder leer sein)
./werkzeuge/paket-erstellen.sh ~/Sites/kbs-test-1
```

Ergebnis ohne Argument: `build/kbs-paket/` (`build/` steht in `.gitignore`). Enthalten u. a. `admin.html`, `start.html`, `pruefen.html`, `LICENSE`, `core/`, `ki/`, minimales Gerüst. Details: SPEC Abschnitt 3.

## Projekt auf eine neue Version bringen

### Für Nutzer (Release-ZIP)

1. Neuestes Release-ZIP herunterladen und entpacken.
2. Im **bestehenden** Website-Projekt nur diese Systemdateien und Ordner ersetzen (Projektdaten bleiben):
   - `core/`
   - `ki/`
   - `.cursor/`
   - `admin.html`
   - `pruefen.html`
   - `start.html`
   - `SPEC.md`
   - `LICENSE`
   - `CLAUDE.md`
   - `AGENTS.md`
3. Nicht überschreiben: `config/`, `schemas/`, `templates/`, `assets/`, `content/`, `static/`, `_prototype/`, `dist/`, `PROJEKT.md`, `REDAKTION.md`.
4. `start.html` öffnen – dort steht die Systemversion (`KBS.version`).

### Für die Entwicklung (Skript)

Aus der Werkstatt heraus ein bestehendes Testprojekt aktualisieren:

```bash
./werkzeuge/projekt-aktualisieren.sh ~/Sites/mein-website-projekt
```

Das Skript erzeugt zuerst ein frisches Paket und ersetzt nur die Systemdateien oben. Es bricht ab, wenn das Ziel kein Projekt ist (`config/site.json` fehlt), die Werkstatt ist (`tests/` + `beispiel/`) oder ein Prüfstand (`erwartet/`).

## Neue Version veröffentlichen

Voraussetzung: Arbeitsbaum sauber, `KBS.version` in `core/lib/kbs.js` ist die neue Version (z. B. `0.1.1`).

### Terminal

```bash
# 1. Version in core/lib/kbs.js anheben, alles committen und pushen
git add -A && git commit -m "Version 0.1.1" && git push

# 2. Versionsmarke setzen und pushen (löst .github/workflows/release.yml aus)
git tag v0.1.1
git push --tags
```

### GitHub Desktop

1. `KBS.version` anheben und committen, Branch pushen.
2. Menü **Repository → Create Tag…** → Name `v0.1.1` (muss zu `KBS.version` passen).
3. **Push origin** bzw. Tags mit pushen, sodass die Marke auf GitHub ankommt.

Die Automatik prüft die Übereinstimmung Marke ↔ `KBS.version`, baut das Paket und legt ein Release mit `bezugsraum-kbs-<version>.zip` an (Ordner darin: `mein-website-projekt/`).

## Lizenz

Dieses Projekt steht unter der **MIT-Lizenz**. Der vollständige Text steht in [LICENSE](LICENSE). Copyright (c) 2026 Tom Evers (BezugsSysteme.de).

## Haftungsausschluss

Diese Software wird ohne Gewähr bereitgestellt, wie in der MIT-Lizenz beschrieben. Die Nutzung erfolgt auf eigenes Risiko. Für Datenverluste, Fehlfunktionen oder Schäden, die aus der Nutzung entstehen, wird keine Haftung übernommen – sichere deine Projektordner regelmäßig.
Für die mit diesem System erstellten Websites ist allein der jeweilige Betreiber verantwortlich. Das gilt insbesondere für Inhalte, Impressum, Datenschutz (DSGVO), Barrierefreiheit und die Einhaltung weiterer rechtlicher Vorgaben. Die Hinweise des Systems und der KI-Anleitung zu Sicherheit, Barrierefreiheit und SEO ersetzen keine rechtliche oder fachliche Beratung.
Von einer KI erzeugte Vorlagen, Texte und Einstellungen müssen vor der Veröffentlichung geprüft werden.

## Nächste Schritte

1. **Schritt 5** – Hilfe-Panel / Einrichtungsfortschritt im Backend
2. Weitere Feldtypen, Migrationen, SEO
