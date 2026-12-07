# Backend-Checkliste (Schritt 3–4)

Chrome oder Edge, `admin.html` per Doppelklick öffnen. Als Projektordner **`spielwiese/`** wählen (nicht den Repository-Stamm, nicht `beispiel/`).

`beispiel/` bleibt der feste Prüfstand für `render-test.html` / `export-test.html`.

Zielbreite: Desktop ab ca. 1280 px.

---

## Start

- [ ] Anderer Browser ohne File System Access API → klare Meldung, kein Absturz
- [ ] Gate „Projektordner wählen“ erscheint; nach Wahl von `spielwiese/` lädt die Oberfläche
- [ ] Gespeicherter Ordner: nach Reload ggf. „Zugriff erlauben“, dann wieder drin
- [ ] Kopfzeile zeigt den Projektnamen aus `spielwiese/config/site.json`

## Seitenliste und Formular

- [ ] Links: „Globale Inhalte“, darunter die Seiten (Reihenfolge nach `order`)
- [ ] Status „Veröffentlicht“ / „Entwurf“ sichtbar (Meta unter dem Titel)
- [ ] Startseite öffnen: Seiteneigenschaften (Titel, Slug, Beschreibung, Status, Menü) oben
- [ ] Schema-Gruppen mit Hilfetexten unter Label/Überschrift
- [ ] Feld „Leistungen“ (Repeater): ruhiger Platzhalter, kein Absturz
- [ ] Zeichenzähler bei begrenzten Textfeldern läuft live mit
- [ ] Pflichtfeld leeren und **weiter tippen**: noch keine Fehlermeldung am Feld
- [ ] Feld verlassen (Blur): Fehlermeldung erscheint
- [ ] Fehler beheben: Meldung verschwindet live
- [ ] Slug ändern → Hinweis zur öffentlichen Adresse

## Speichern

- [ ] Tippen setzt „● Ungespeichert“
- [ ] Button Speichern und `Cmd/Strg+S` speichern
- [ ] Nach Speichern ohne Fehler: Status „Gespeichert.“, Dirty weg
- [ ] Pflichtfeld leer speichern: Fehler am Feld + Übersicht; Speichern trotzdem; Status „Gespeichert mit Hinweisen“
- [ ] Seite mit Hinweisen in der Liste mit Badge „Hinweise“ markiert
- [ ] Änderung landet in `spielwiese/content/pages/…`
- [ ] Verwaistes Feld: in JSON einen Extra-Key setzen, Seite öffnen → Abschnitt „Verwaiste Inhalte“; nach Speichern Key noch da

## Seitenwechsel / Dirty

- [ ] Mit offenen Änderungen andere Seite wählen → Nachfrage Speichern / Verwerfen
- [ ] Tab schließen mit Dirty → Browser-Warnung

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

## Vorschau

- [ ] Rechts gerenderte Seite mit CSS und Bildern (nicht „nacktes“ HTML)
- [ ] DevTools: **keine** Fehler „Not allowed to load local resource: blob:…“
- [ ] iframe nutzt `srcdoc` (kein `blob:`-`src`); `sandbox="allow-scripts"`
- [ ] Ressourcen in der Vorschau sind `data:`-URLs bzw. eingebettetes `<style>` / Inline-`<script>`
- [ ] Tippen bleibt flüssig (Cache)
- [ ] Umschalter Desktop / Handy (ca. 390 px)
- [ ] „Vorschau aus/ein“ blendet die Spalte um
- [ ] Klick auf Nav-Links in der Vorschau führt nicht aus dem Backend
- [ ] Renderer-Warnungen erscheinen unter der Vorschau (falls auslösbar)

## Formular-Bildvorschau

- [ ] Bestehendes Bild zeigt Vorschaubild im Formular (Blob-URL im Backend-Dokument ist ok)
- [ ] Nach Upload erscheint das neue Bild im Formularfeld und in der Seitenvorschau

## Export

- [ ] Button „Exportieren“ in der Kopfzeile
- [ ] Bei ungespeicherten Änderungen: Nachfrage vor dem Export
- [ ] Meldezeile zeigt Fortschritt, danach Zusammenfassung (Seiten / dist/)
- [ ] Unter `spielwiese/dist/` entstehen die veröffentlichten Seiten sowie `assets/` und `media/`
- [ ] Entwürfe fehlen in `dist/`
- [ ] Pflichtfeld absichtlich leeren, speichern, exportieren → Export abgebrochen mit verständlicher Fehlerliste

## Nur-Lesen / Version

- [ ] (Optional) In `spielwiese/config/site.json` `specVersion` auf `2` setzen → Meldung, nur lesen; danach wieder auf `1` setzen
