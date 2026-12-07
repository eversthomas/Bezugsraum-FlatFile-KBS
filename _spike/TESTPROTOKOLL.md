# Testprotokoll – File System Access API Spike

Projekt: Bezugsraum-FlatFile-KBS  
Datei: `_spike/fs-test.html`  
Datum: _______________  
Tester: _______________

## Ablauf

1. `fs-test.html` per Doppelklick öffnen (`file://`).
2. Als Projektordner `_spike/testprojekt` wählen.
3. Tests 1–7 nacheinander ausführen und Ergebnis eintragen.
4. Für „Chrome nach Browser-Neustart“: Browser komplett beenden, neu starten, Seite erneut öffnen, Handle-Wiederherstellung prüfen.

## Ergebnis-Tabelle

| Test | Chrome (Doppelklick) | Edge (Doppelklick) | Chrome nach Browser-Neustart | Cursor-Browser | Safari (erwartet: Fehlermeldung) |
|------|----------------------|--------------------|------------------------------|----------------|----------------------------------|
| 1. Umgebung prüfen | | | | | |
| 2. Projektordner wählen | | | | | |
| 3. Inhalt lesen | | | | | |
| 4. Inhalt speichern | | | | | |
| 5. Export testen | | | | | |
| 6. Bild testen | | | | | |
| 7. Handle merken / wiederherstellen | | | | | |

## Legende (Vorschlag)

- `OK` – funktioniert wie erwartet
- `FEHLER` – kurz beschreiben (oder Log-Zeile kopieren)
- `n/a` – nicht getestet / nicht verfügbar

## Freitext / Auffälligkeiten

-

## Geänderte Dateien prüfen (nach Speichern / Export / Bild)

- `testprojekt/content/start.json` – Titel/Text übernommen?
- `testprojekt/dist/index.html` – angelegt und Inhalt korrekt?
- `testprojekt/content/media/test.jpg` – angelegt und sichtbar?

## Fazit Machbarkeit

-
