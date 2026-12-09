# Review Backend-Meilenstein (nach 3b/3c)

Geprüft ist Commit `8da4252`. Am Projekt wurde nichts geändert, neu ist nur diese Datei.

**Methode:** SPEC v0.12 und `review-schritt4c.md` gelesen; alle Testseiten ausgeführt; Datei-Aktionen und Repeater gegen SPEC 8a und 6.1b im Code und mit Speicher-Handles nachgestellt; Redaktionsablauf bis Export auf einer Speicher-Kopie von `beispiel/` (ohne echten Ordnerdialog). Echter Chrome-Ordnerdialog und `render-test.html` mit Handle: nicht ausgeführt.

**Ergebnis:** Die automatischen Tests sind grün. Ein neuer kritischer Befund (K11) betrifft Speichern nach Sortieren, wenn die Datei dazwischen außen geändert wurde. K9/K10 aus 4c bleiben behoben (weiterhin durch Tests abgedeckt).

## Testlauf (Chrome, `http://127.0.0.1:8767`, Cache aus)

| Testseite | Ergebnis |
|---|---|
| `unit-test.html` | 63 / 63 grün |
| `content-test.html` | 51 / 51 grün |
| `form-test.html` | 74 / 74 grün |
| `export-test.html` (Speicher-Fälle) | 36 / 36 grün |
| `export` Speicher-Kopie `beispiel/` → DOM-Vergleich `erwartet/` | `index` und `ueber-uns` gleich |
| `render-test.html` mit Ordnerwahl | ⚠️ Limited: nicht gestartet (braucht echten Handle) |

## Datensicherheit der neuen Datei-Aktionen

| Aktion | Ungespeichert | Außenänderung | Beschädigt | Nur-Lesen | Schnell hintereinander |
|---|---|---|---|---|---|
| Anlegen | Dirty-Dialog | – (neue Datei) | – | gesperrt | Dialog-Sperre (`dialogOpen`) |
| Duplizieren | Dirty-Dialog; Kopie von Disk | frisch `loadPage` | abgelehnt | gesperrt | wie Anlegen |
| Löschen / Papierkorb | Dirty-Dialog + Bestätigung mit Titel | verschiebt aktuelle Datei | Knopf ausgeblendet | gesperrt | eine Aktion nach Dialog |
| Wiederherstellen | Dirty-Dialog | – | ungültige Trash-JSON abgelehnt | gesperrt | – |
| Sortieren | **kein** Dirty-Dialog (SPEC); `order` im Formular-Objekt nachgezogen | siehe **K11** | beschädigte Seiten nicht in Geschwisterliste | gesperrt | keine Serialisierung (Sollte) |
| Verschieben (Eltern) | mit Speichern; `order` ans Ende der neuen Geschwister | normale mtime-Prüfung beim Speichern | – | Feld disabled | – |

`content/_trash/` erscheint nicht in `listPages` und damit nicht in Prüfung/Export (nachgestellt).

Sortieren schreibt über `writeOrderOnly` → frisch lesen, ganze Datei zurück mit neuem `order` (Inhalt der Disk bleibt). Meldezeile und `diskMtimes`-Update danach: ohne Außenänderung kein falscher Konfliktdialog.

## Repeater (3b)

Beobachtet über `form-test` / `unit-test` und Code:

- Unbekannte Schlüssel und Nicht-Objekt-Einträge bleiben (6.1b).
- Meldungen nennen „… – Eintrag N – …“; eingeklappte Karten mit `has-error`.
- `min`/`max` steuern Knöpfe; Unterschreitung von `min` ist Validierungsfehler.
- `itemName` / `itemLabel` wie SPEC 5.4 / 8a (Schema `spielwiese`: `creatable: false`, `itemLabel: "titel"`).
- Änderungen rufen `onChange` auf → Vorschau-Debounce wie Tippen.

## Redaktionsablauf (Speicher-Kopie)

Nachgestellt: Projekt laden → Seitenliste → Formular/Repeater-Daten erhalten → Seite anlegen/duplizieren → sortieren → in Papierkorb → wiederherstellen (Slug-Suffix) → Export `beispiel/`-Kopie → Struktur gleich `erwartet/`.  
⚠️ Limited: kein Durchklicken in `admin.html` mit echtem `spielwiese/`-Handle; Nur-Lesen-Prüfstand und Dirty-Dialoge im UI nur aus Code + Unit-Verhalten abgeleitet.

## SPEC-Treue und Lücken

- 3b/3c fachlich weitgehend umgesetzt (`KBS.pages`, Repeater, Meldezeile, Papierkorb, Sortieren sofort).
- **Lücken / Verzug in der SPEC-Datei:** Kopfzeile noch „v0.12 (vor Schritt 3c)“; Modulbaum 2a ohne `lib/pages.js`; „Nicht in Schritt 3 · Export“ obwohl Export längst Teil des Meilensteins ist; Repeater-Bullet „+ Eintrag hinzufügen“ vs. Bezeichnungen mit `itemName`; `beispiel/schemas/start.json` ohne `"creatable": false` (nur `spielwiese/`).

## Neue kritische Befunde

**K11. Nach Sortieren überschreibt „Speichern“ Außenänderungen ohne Nachfrage** (`app.js` `movePageInList`, `pages.js` `writeOrderOnly`)

Ablauf (nachgestellt mit fake-handle):

1. Formular hält Stand `fields.t = "formular"`, gemerkte mtime = T0.  
2. Datei außen auf `"AUSSEN"` geschrieben.  
3. Sortieren liest frisch (`AUSSEN`), schreibt nur neues `order`, App setzt `diskMtimes` auf die neue mtime.  
4. Speichern: mtime stimmt mit dem gemerkten Wert überein → **kein** Dialog „außerhalb geändert“.  
5. Formularstand `"formular"` landet auf Disk; `"AUSSEN"` ist weg.

SPEC 8a verlangt frisches Lesen beim Sortieren und Erhalt ungespeicherter Formularänderungen – nicht, dass die mtime-Baseline Außenänderungen „schluckt“.
*Test:* Außen `t="AUSSEN"` → `moveSibling` → `diskMtimes` auf Post-Sort-mtime setzen → `savePage` mit altem Formularwert → Disk wieder `"formular"`, kein Konflikterkennungspfad.

## Sollte (kurz)

- Sortieren/Verschieben-Knöpfe während Bild-Upload nicht gesperrt (Anlegen/Löschen prüfen Upload).
- Parallele Sortier-Klicks: keine Warteschlange; in einem Doppel-`Promise.all` blieb die Ordnung zufällig konsistent, Serialisierung fehlt trotzdem.
- `beispiel/schemas/start.json` ohne `creatable: false` – zweite Startseite im Prüfstand anlegbar.
- Alte offene Punkte aus `review-schritt4c` (u. a. beschädigt speichert mit Erfolgsmeldung, Export-„Verwerfen“-Anzeige, `@import` in Vorschau) nicht erneut durchgeprüft.

## Schönheit (kurz)

- SPEC-Modulbaum ohne `pages.js`; Stand-Zeile und „Nicht in Schritt 3“ veraltet.
- Repeater-SPEC: zwei Formulierungen für den Hinzufügen-Knopf.
- Sortier-Pfeile in der Seitenliste sind knapp (Zielgröße) – Hypothese ohne Messung.
