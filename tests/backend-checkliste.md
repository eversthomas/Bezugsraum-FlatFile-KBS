# Backend-Checkliste (Schritt 3–4, SPEC v0.17)

Chrome oder Edge, `admin.html` per Doppelklick öffnen. Als Projektordner **`spielwiese/`** wählen (nicht den Repository-Stamm, nicht `beispiel/`).

`beispiel/` bleibt der feste Prüfstand für `render-test.html` / `export-test.html`.

Zielbreite: Desktop ab ca. 1280 px.

---

## Start

- [ ] Anderer Browser ohne File System Access API → klare Meldung, kein Absturz
- [ ] Gate „Projektordner wählen“ erscheint; nach Wahl von `spielwiese/` lädt die Oberfläche
- [ ] Gespeicherter Ordner: nach Reload ggf. „Zugriff erlauben“, dann wieder drin
- [ ] Kopfzeile zeigt **Ordnernamen** (und optional den Seitennamen aus `site.json`)
- [ ] „Ordner wechseln“ in der Kopfzeile öffnet die Ordnerwahl erneut
- [ ] Beim Öffnen: Seiten mit Fehlern tragen von Anfang an die Marke „Hinweise“

## Seitenliste und Formular

- [ ] Links: „Globale Inhalte“, darunter die Seiten (Reihenfolge nach `order`)
- [ ] Status „Veröffentlicht“ / „Entwurf“ sichtbar (jeder Status ≠ `published` = Entwurf)
- [ ] Seite mit unbekanntem `parent`: erscheint oben, Meta „Elternseite fehlt“
- [ ] Startseite öffnen: Seiteneigenschaften (Titel, Slug, Beschreibung, Status, Menü) oben
- [ ] Slug der Startseite (`index`) ist **nicht änderbar**
- [ ] Schema-Gruppen mit Hilfetexten unter Label/Überschrift
- [ ] Feld „Leistungen“ (Repeater): bearbeitbare Karten, kein Platzhalter
- [ ] Repeater: Kurzbeschriftung aus `itemLabel` (sonst „Leistung N“ / `itemName`)
- [ ] Repeater: „+ Leistung hinzufügen“ hängt neuen Eintrag aufgeklappt ans Ende
- [ ] Repeater: nach oben / nach unten ändert die Reihenfolge (Tastatur ok)
- [ ] Repeater: Entfernen ohne Rückfrage; „Rückgängig“ erscheint in der Meldezeile
- [ ] Repeater: bei `max` ist Hinzufügen deaktiviert mit Erklärung; bei `min` Entfernen deaktiviert
- [ ] Repeater: Fehler am Unterfeld nennt den Eintrag; eingeklappte Karte mit Fehler ist markiert
- [ ] Zeichenzähler bei begrenzten Textfeldern läuft live mit
- [ ] Pflichtfeld leeren und **weiter tippen**: noch keine Fehlermeldung am Feld
- [ ] Feld verlassen (Blur): Fehlermeldung erscheint
- [ ] Fehler beheben: Meldung verschwindet live
- [ ] Slug ändern → Hinweis zur öffentlichen Adresse
- [ ] Ungültiger Slug (Umlaute, `a/..`, `assets`) → Fehler am Feld / beim Speichern-Hinweis

## Seitenverwaltung (Schritt 3c)

- [ ] „+ Neue Seite“: Dialog Titel, Typ, Elternseite, Slug; legt Entwurf an und öffnet ihn
- [ ] Typ `start` erscheint nicht (`creatable: false`)
- [ ] „Seite duplizieren“: „Kopie von …“, Slug mit `-kopie`, Entwurf, Inhalte inkl. Bild-Verweisen
- [ ] „Seite löschen“ mit Bestätigung (Titel genannt) → Papierkorb; Meldezeile bestätigt
- [ ] Startseite (`index`) und Seiten mit Unterseiten: Löschen deaktiviert / Meldung
- [ ] Papierkorb unten in der Liste: „Wiederherstellen“ → Entwurf; belegter Slug bekommt Suffix
- [ ] ↑ / ↓ in der Seitenliste sortiert sofort (Geschwister, order 10/20/30 …)
- [ ] „Übergeordnete Seite“: keine Selbst-/Nachfahren-Auswahl; Speichern ordnet neu ein
- [ ] Mit ungespeicherten Änderungen: Anlegen/Duplizieren/Löschen/Wiederherstellen → Speichern/Verwerfen/Abbrechen
- [ ] Nur-Lesen (Prüfstand): alle Seitenaktionen gesperrt

## Speichern

- [ ] Tippen setzt „● Ungespeichert“
- [ ] Button Speichern und `Cmd/Strg+S` speichern
- [ ] Nach Speichern ohne Fehler: Status „Gespeichert.“, Dirty weg
- [ ] Pflichtfeld leer speichern: Fehler am Feld + Übersicht; Speichern trotzdem; Status „Gespeichert mit Hinweisen“
- [ ] Seite mit Hinweisen in der Liste mit Badge „Hinweise“ markiert
- [ ] Änderung landet in `spielwiese/content/pages/…`
- [ ] Verwaistes Feld: in JSON einen Extra-Key setzen, Seite öffnen → Abschnitt „Verwaiste Inhalte“; nach Speichern Key noch da
- [ ] Leeres optionales Bild speichern → in der JSON **kein** `{ "src": "", "alt": "" }` (Schlüssel fehlt)
- [ ] Gesetztes Bild → „Bild entfernen“ → speichern → Bildschlüssel weg
- [ ] Während Speichern weiter tippen → danach wieder „Ungespeichert“
- [ ] Datei außerhalb ändern (z. B. JSON-Zeitstempel), dann Speichern → Dialog **Überschreiben / Neu laden / Abbrechen**

## Seitenwechsel / Dirty

- [ ] Mit offenen Änderungen andere Seite wählen → Dialog **Speichern / Verwerfen / Abbrechen**
- [ ] Tab schließen mit Dirty → Browser-Warnung
- [ ] Während Bild-Upload Seite wechseln → Hinweis, Wechsel blockiert bis Upload fertig

## Globale Inhalte

- [ ] „Globale Inhalte“ öffnen: Footer-Felder
- [ ] Ändern, speichern → `spielwiese/content/global.json` aktualisiert
- [ ] Vorschau zeigt Änderung am Footer

## Bild-Upload

- [ ] Bild wählen → Datei landet in `spielwiese/content/media/` (bereinigter Name)
- [ ] Gleicher Dateiname erneut → Suffix `-2`
- [ ] Formular zeigt Vorschaubild; Alt-Feld darunter
- [ ] Alt leer bei gesetztem Bild → A11y-Hinweis (kein Blocker)
- [ ] Nach Upload aktualisiert sich die Seitenvorschau **sofort**
- [ ] **SVG** hochladen → unverändert als `.svg` in `media/` (kein Raster)
- [ ] **GIF** hochladen → unverändert als `.gif` (Animation bleibt)
- [ ] PNG **ohne** Transparenz → wird als JPG gespeichert
- [ ] PNG/WebP **mit** Transparenz → PNG, Transparenz bleibt

## Vorschau

- [ ] Rechts gerenderte Seite mit CSS und Bildern (nicht „nacktes“ HTML)
- [ ] DevTools: **keine** Fehler „Not allowed to load local resource: blob:…“
- [ ] iframe nutzt `srcdoc` (kein `blob:`-`src`); `sandbox="allow-scripts"`
- [ ] Ressourcen in der Vorschau sind `data:`-URLs bzw. eingebettetes `<style>` / Inline-`<script>`
- [ ] Externe `https://`-Stylesheets/Skripte bleiben als Verweis erhalten
- [ ] Fehlende CSS/JS-Datei → Seite trotzdem sichtbar, Warnung nennt die Datei
- [ ] Tippen bleibt flüssig (Cache; große Bilder verkleinert auf max. 1200 px Breite)
- [ ] Schneller Seitenwechsel: zuletzt gewählte Seite gewinnt in der Vorschau
- [ ] Umschalter Desktop / Handy (ca. 390 px)
- [ ] „Vorschau aus/ein“ blendet die Spalte um
- [ ] Klick auf Nav-Links in der Vorschau führt nicht aus dem Backend
- [ ] Renderer-Warnungen erscheinen unter der Vorschau (falls auslösbar)

## Formular-Bildvorschau

- [ ] Bestehendes Bild zeigt Vorschaubild im Formular (Blob-URL im Backend-Dokument ist ok)
- [ ] Nach Upload erscheint das neue Bild im Formularfeld und in der Seitenvorschau

## Oberfläche (Paket 2)

- [ ] Kopfzeile bleibt beim Scrollen im Formular sichtbar (Ordner, Seitentitel, Status Entwurf/veröffentlicht, Ungespeichert, Speichern, Export)
- [ ] Trennbalken zwischen Seitenliste | Formular | Vorschau: mit Maus ziehbar, mit Fokus + Pfeiltasten, Doppelklick setzt zurück
- [ ] Spaltenbreiten bleiben nach Reload (pro Projektordner) erhalten
- [ ] Formular: Seiteneigenschaften als erster einklappbarer Abschnitt
- [ ] Schema-Gruppen als Karten; Sprungleiste oben bleibt beim Scrollen sichtbar
- [ ] Mehr als 3 Gruppen: nur die erste startet offen (oder gemerkter Zustand)
- [ ] Speichern mit Fehlern öffnet betroffene Gruppen; Zähler „Pflicht offen / Fehler“ sichtbar
- [ ] Repeater eingeklappt: Kurzbeschriftung + Vorschaubild, falls Bildfeld vorhanden
- [ ] Optional in `config/site.json`: `"admin": { "accent": "#2F5FFF" }` → Knöpfe/Akzente ändern sich; sehr helle Farbe wird abgedunkelt
- [ ] Auto-Export-Schalter (Standard aus): nach Speichern erscheint nach ~1,5 s Export; bei Fehlern bleibt `dist/` unangetastet
- [ ] „zuletzt exportiert: HH:MM“ nach manuellem oder Auto-Export

## Export

- [ ] Button „Exportieren“ in der Kopfzeile
- [ ] Bei ungespeicherten Änderungen: Nachfrage vor dem Export
- [ ] Meldezeile zeigt Fortschritt, danach **gebündelte** Zusammenfassung (Ursachen, einklappbare Hinweise)
- [ ] Unter `spielwiese/dist/` entstehen die veröffentlichten Seiten sowie `assets/` und `media/`
- [ ] `spielwiese/static/robots.txt` erscheint als `dist/robots.txt`
- [ ] Entwürfe fehlen in `dist/`
- [ ] Entwurf mit leerem Pflichtfeld → Export **läuft** (Entwurf blockiert nicht)
- [ ] Doppelter Slug (auch Entwurf vs. veröffentlicht) → Export abgebrochen, Meldung an beiden
- [ ] Pflichtfeld auf **veröffentlichter** Seite leer → Export abgebrochen mit verständlicher Fehlerliste (vollständig, ohne technische Feld-IDs)
- [ ] Fehlende Startseite `index` → Export abgebrochen
- [ ] Bei Fehler bleibt altes `dist/` unangetastet (vorherigen Export anlegen, dann Fehler provozieren)

## Blog-Feldtypen und Listen (Paket 3)

- [ ] Feldtyp **Datum**: ISO speichern, ungültig → Fehler
- [ ] Feldtyp **Verweis**: Auswahl nach `targetType`; Entwürfe mit „(Entwurf)“; Mehrfach mit Chips/`max`
- [ ] Feldtyp **Farbe**: Hex + Farbwähler synchron
- [ ] Feldtyp **Auswahl**: String-`options` und `{value,label}`
- [ ] Feldtyp **Link**: Umschalter Seite/Adresse; genau eine Form
- [ ] Seite löschen, auf die verwiesen wird → Warnung mit Anzahl und Titeln
- [ ] Verweis auf fehlende Seite / falschen Typ bei **veröffentlichter** Quelle → Export blockiert
- [ ] Verweis auf **Entwurf**-Ziel → Export läuft (Warnung); `data-if` blendet aus
- [ ] Optional: `beispiel-blog-2/` nur lesend öffnen; Start/Politik/Beitrag mit Seitenlisten

## Nur-Lesen / Version

- [ ] (Optional) In `spielwiese/config/site.json` `specVersion` auf `2` setzen → Meldung, nur lesen; danach wieder auf `1` setzen
