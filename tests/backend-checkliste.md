# Backend-Checkliste (Schritt 3)

Chrome oder Edge, `admin.html` per Doppelklick öffnen. Als Projektordner **`beispiel/`** wählen (nicht den Repository-Stamm).

Zielbreite: Desktop ab ca. 1280 px.

---

## Start

- [ ] Anderer Browser ohne File System Access API → klare Meldung, kein Absturz
- [ ] Gate „Projektordner wählen“ erscheint; nach Wahl von `beispiel/` lädt die Oberfläche
- [ ] Gespeicherter Ordner: nach Reload ggf. „Zugriff erlauben“, dann wieder drin
- [ ] Kopfzeile zeigt Projektname „Beispielpraxis“

## Seitenliste und Formular

- [ ] Links: „Globale Inhalte“, darunter Start, Über uns, Kontakt (Reihenfolge nach `order`)
- [ ] Status „Veröffentlicht“ / „Entwurf“ sichtbar (Meta unter dem Titel)
- [ ] Startseite öffnen: Seiteneigenschaften (Titel, Slug `index`, Beschreibung, Status, Menü) oben
- [ ] Gruppen Hero mit Hilfetexten unter Label/Überschrift
- [ ] Feld „Leistungen“ (Repeater): ruhiger Platzhalter, kein Absturz
- [ ] Zeichenzähler bei `hero_headline` läuft live mit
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
- [ ] `content/pages/start.json` im Ordner enthält die Änderung
- [ ] Verwaistes Feld: in JSON einen Extra-Key setzen, Seite öffnen → Abschnitt „Verwaiste Inhalte“; nach Speichern Key noch da

## Seitenwechsel / Dirty

- [ ] Mit offenen Änderungen andere Seite wählen → Nachfrage Speichern / Verwerfen
- [ ] Tab schließen mit Dirty → Browser-Warnung

## Globale Inhalte

- [ ] „Globale Inhalte“ öffnen: Footer-Felder
- [ ] Ändern, speichern → `content/global.json` aktualisiert
- [ ] Vorschau zeigt Änderung am Footer der ersten Seite

## Bild-Upload

- [ ] Bei Hero-Bild Datei wählen → Datei landet in `content/media/` (bereinigter Name)
- [ ] Gleicher Dateiname erneut → Suffix `-2`
- [ ] Formular zeigt Vorschaubild; Alt-Feld darunter
- [ ] Alt leer bei gesetztem Bild → A11y-Hinweis (kein Blocker)
- [ ] Nach Upload aktualisiert sich die Seitenvorschau **sofort** (ohne 300 ms-Warten)

## Vorschau

- [ ] Rechts gerenderte Seite mit CSS und Bildern (nicht „nacktes“ HTML)
- [ ] DevTools: **keine** Fehler „Not allowed to load local resource: blob:…“
- [ ] iframe nutzt `srcdoc` (kein `blob:`-`src`); `sandbox="allow-scripts"`
- [ ] Ressourcen in der Vorschau sind `data:`-URLs bzw. eingebettetes `<style>` / Inline-`<script>`
- [ ] Tippen bleibt flüssig (Cache: Bilder/CSS werden nicht bei jedem Tastendruck neu gelesen)
- [ ] Umschalter Desktop / Handy (ca. 390 px)
- [ ] „Vorschau aus/ein“ blendet die Spalte um
- [ ] Klick auf Nav-Links in der Vorschau führt nicht aus dem Backend
- [ ] Renderer-Warnungen erscheinen unter der Vorschau (falls auslösbar)

## Formular-Bildvorschau

- [ ] Bestehendes Bild (z. B. Hero) zeigt Vorschaubild im Formular (Blob-URL im Backend-Dokument ist ok)
- [ ] Nach Upload erscheint das neue Bild im Formularfeld und in der Seitenvorschau

## Nur-Lesen / Version

- [ ] (Optional) In `config/site.json` `specVersion` auf `2` setzen → Meldung, nur lesen; danach wieder auf `1` setzen
