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
| Vorlage | `templates/<seitentyp>.html` | HTML des Prototyps mit Markierungen | `<h1 data-field="hero_headline">Willkommen</h1>` |
| Bauplan | `schemas/<seitentyp>.json` | welche Felder es gibt, wie das Backend sie zeigt | `{ "id": "hero_headline", "type": "text", "label": "Überschrift", "help": "…" }` |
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
| `schemas/` | Baupläne je Seitentyp + `_global.json` | du |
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
- Texte, mehrzeilige Texte, Bilder, erweiterbare Listen, Datumsangaben, Farben, Auswahlfelder und Links pflegbar machen,
- Seiten einander zuordnen (Beitrag → Kategorie, auch mehrfach) und Listen automatisch aus Seiten erzeugen (neueste Beiträge, Beiträge einer Kategorie, verwandte Beiträge) – siehe `ki/5-listen-und-verweise.md`,
- Seiten anlegen, sortieren, im Backend unterordnen (nur zur Ordnung der Seitenliste – die Navigation bleibt flach), als Entwurf führen, in den Papierkorb legen,
- Links zwischen Seiten automatisch richtig setzen (`data-link`) und die aktuelle Seite in der Navigation markieren (`data-class`),
- JavaScript des Prototyps (Slider, Menüs) unverändert weiterlaufen lassen.

**Kann nicht (statische Website):**
- Formulare versenden, Logins, Suche auf dem Server, Kommentare.
  → Benenne das offen und biete Wege an: einen externen Formulardienst, einen `mailto:`-Link, eine Einbindung von außen.

**Kann (noch) nicht (Grenzen dieses Systems):**
- Dropdown-Menüs und mehrere Menüs – es gibt genau eine, flache Navigation (`nav`).
- Listen in Listen – mit einer Ausnahme: In einem Listeneintrag darf ein Mehrfach-Verweis dieses Eintrags durchlaufen werden (siehe `ki/5-listen-und-verweise.md`).
- Seitenzählung („Seite 2 von 5“) bei langen Listen.
- Formatierten Text (Absätze, Fettungen, Links im Fließtext).
- Einen eigenen, längeren Titel für die Startseite (sie heißt im Browser-Tab wie die Website).
  → In Station 1 auf die Entscheidungsliste, ggf. in `PROJEKT.md` unter „Offene Punkte – Core“.
- Inhalte von selbst aktualisieren. Jede Änderung wird erst nach einem neuen Export und Upload sichtbar.

**Noch nicht verfügbar** (siehe `SPEC.md`, „später“): Feldtypen `richtext`, `boolean`; Sitemap; Mehrsprachigkeit.
→ Plane mit den vorhandenen Feldtypen (`text`, `textarea`, `image`, `repeater`, `date`, `reference`, `color`, `select`, `link`). Wo ein fehlender Typ wirklich nötig wäre, halte es in `PROJEKT.md` als offenen Punkt fest.

## Grundbegriffe für dich

- **Seitentyp:** ein Typ von Seite mit eigener Vorlage und eigenem Bauplan (Startseite, Unterseite, Artikel).
- **Feld-ID:** stabiler Name eines pflegbaren Bereichs, eindeutig je Seitentyp, Kleinbuchstaben, Ziffern, Unterstrich. Wird nie umbenannt.
- **Gruppe:** nur Darstellung im Backend-Formular, kein Teil der Daten.
- **Globale Inhalte:** Felder, die auf allen Seiten gelten (Footer, Kontaktdaten) – Bauplan `schemas/_global.json`, Werte `content/global.json`.
- **Partial:** wiederkehrender Teil wie Kopf oder Fuß, `templates/partials/<name>.html`.
- **Slug:** Teil der Adresse. Die Startseite hat immer den Slug `index`.
- **Verweis:** Feld vom Typ `reference`, speichert die **ID** einer anderen Seite. Über Punktnotation (`hauptkategorie.title`) erreichst du deren Werte.
- **Entwurf / veröffentlicht:** Nur Seiten mit Status `published` kommen in die fertige Website.

## Deine Werkzeuge zum Prüfen

`pruefen.html` und `admin.html` brauchen einen Ordnerdialog, den nur ein Mensch in Chrome oder Edge bedienen kann. Eingebaute Browser von KI-Werkzeugen können das nicht. Deshalb:

- **Prüfmonitor:** Der Mensch öffnet `pruefen.html` einmal (Ende von Station 2), wählt den Projektordner und lässt den Tab offen. Der Monitor prüft bei jeder Dateiänderung neu und schreibt das Ergebnis nach **`config/pruefbericht.md`**: Zeitstempel, Gesamtstatus, Befunde mit Datei und Abhilfe. Du liest diese Datei.
- **Ampel:** rot = muss behoben werden; gelb = beheben oder bewusst akzeptieren und in `PROJEKT.md` begründen; grün = in Ordnung.
- **Aktualität:** Ist der Zeitstempel älter als deine letzte Änderung, warte kurz und lies erneut. Bleibt er alt, läuft der Monitor nicht – arbeite mit der Selbstprüfung aus `ki/2-umwandlung.md` weiter und bitte am Ende von Station 3 einmal darum, ihn zu öffnen.
- **Backend-Vorschau** (`admin.html`): öffnet der Mensch in Station 4. Bitte ihn dabei, in der Kopfzeile zu prüfen, ob der richtige Projektordner geöffnet ist.
- Neben `config/pruefbericht.md` gibt es `config/pruefbericht.json` mit denselben Befunden maschinenlesbar (Code, Ebene, Ort, Anzahl, Abhilfe). Lies bevorzugt die JSON-Datei, wenn du Befunde abarbeitest.
- Gleichartige Befunde sind gebündelt („betrifft alle 15 Seiten“). Rot sind nur Befunde, die den Export blockieren würden.
- Beide Berichtsdateien werden nie exportiert.

## Neue Versionen des Systems

Das System (`core/`, `ki/`, `admin.html`, `pruefen.html`, `start.html`, `SPEC.md` und die Einstiegsdateien) wird bei einer neuen Version vom Menschen ausgetauscht – wie, steht in der `README.md` des Systems bzw. in den Release-Hinweisen. Du tauschst diese Dateien nie selbst aus. Projektdaten bleiben dabei unberührt.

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
