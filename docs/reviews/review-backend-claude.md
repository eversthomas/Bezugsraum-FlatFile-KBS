# Review Meilenstein „Backend fertig“ (zweite, unabhängige Prüfung)

Stand: Code von `8da4252` (der spätere Commit `1a1db36` ändert nur `review-backend.md` und `spielwiese/…/impressum.json`), SPEC v0.12.
Am Projekt wurde nichts geändert; neu ist nur diese Datei. Die vorhandene `review-backend.md` stammt nicht aus dieser Prüfung und blieb unangetastet.

**Methode:** Headless Chrome über `file://`, das echte `admin.html` mit Speicher-Handles (echtes `fs.js` darüber), Bedienung per Klick. Parallele und schnelle Abläufe mit künstlich verzögerten Schreibzugriffen (20–500 ms). Nicht geprüft: echter Ordnerdialog und echte Festplatte.

## Ergebnis

**Noch nicht fertig: zwei kritische Befunde (K11, K12)**, beide in der Verbindung von Sortieren und Speichern. Anlegen, Löschen/Papierkorb, Nur-Lesen und der Redaktionsablauf bis zum Export funktionieren.

## 1. Testseiten

| Seite | Ergebnis |
|---|---|
| unit-test | 63 / 63 |
| content-test | 51 / 51 |
| form-test | 74 / 74 |
| export-test mit `beispiel/` (inkl. Vergleich mit `erwartet/`) | 48 / 48, dazu 2 Info-Zeilen |
| render-test mit `beispiel/` | 2 / 2, dazu 1 Info-Zeile |

K9 und K10 aus 4c: **behoben** (eigene Fälle: kaputtes JSON und fehlendes Schema sperren nur die eine Seite; `{alt}`, `{}`, `false`, `[]`, `{src,notiz}` in Textfeldern bleiben beim Speichern erhalten). „Speichern“ bei beschädigter Datei ist jetzt gesperrt, ein Entwurf ohne `fields` blockiert den Export nicht mehr, „Wert ersetzen“ funktioniert.

## 2. Kritische Befunde

### K11. Sortieren schaltet die Erkennung von Außenänderungen ab
`app.js` `movePageInList` setzt nach dem Sortieren `diskMtimes` für **alle** neu nummerierten Geschwister auf den neuen Stand. Die Inhalte im Speicher bleiben alt.

- *Test A (offene Seite):* „Beta“ öffnen, Feld ändern → Datei außen ändern → „Beta“ nach oben → Speichern. **Kein Dialog**, die Außenänderung ist überschrieben.
- *Test B (Nachbarseite, wiegt schwerer):* „Gamma“ außen ändern (Text und Beschreibung) → „Alpha“ nach unten → **danach** „Gamma“ öffnen. Das Formular zeigt den alten Stand; nach Speichern sind beide Außenänderungen weg, ohne Dialog.

Betroffen ist genau der Fall „KI oder Hand ändert Dateien, während das Backend offen ist“. (Test A deckt sich mit K11 der vorhandenen `review-backend.md`; Test B geht darüber hinaus.)
*Richtung:* `diskMtimes` nur nachziehen, wenn die Datei vor dem Sortieren noch dem gemerkten Stand entsprach; sonst so lassen oder die Seite neu laden.

### K12. Nach dem ersten Speichern schreibt das Formular eine veraltete `order` zurück
`saveCurrent` ersetzt in `state.pages` das Seitenobjekt, das Formular arbeitet aber mit dem alten weiter (`form.js` `read()`: `page.order = data.order`). Sortieren aktualisiert nur das neue Objekt.

- *Test A:* „Gamma“ (order 30) ändern und speichern → zweimal nach oben (Datei: 20) → Feld ändern, speichern. Datei hat wieder **30**, gleich wie „Alpha“. Meldung: „Gespeichert.“
- *Test B (im Redaktionsablauf aufgetreten):* neue Seite speichern → übergeordnete Seite wählen → speichern. Die Meldung sagt „Gespeichert.“, aber „ungespeichert“ bleibt stehen (order 10 in der Datei). Beim Seitenwechsel „Speichern“ → order springt auf den alten Wert **23**.

Widerspricht SPEC 8a („wird nur ihr `order` im Formular nachgezogen“).
*Richtung:* nach dem Speichern das vorhandene Objekt aktualisieren statt ersetzen, oder das Formular neu aufbauen.

## 3. Datei-Aktionen im Überblick

| Fall | Ergebnis |
|---|---|
| Anlegen (Umlaute, order, Entwurf) | in Ordnung; Ausnahme Titel „Global“ (S6) |
| Duplizieren | Inhalte kopiert; S5, S7 |
| Löschen mit Außenänderung | aktueller Dateistand landet im Papierkorb |
| Startseite, Seite mit Unterseiten | Löschen gesperrt |
| Wiederherstellen (Slug inzwischen belegt) | Suffix, Zusatzschlüssel erhalten |
| Schreibfehler beim Löschen | Original bleibt, Fehlermeldung |
| Beschädigte Datei im Papierkorb | Meldung, Datei bleibt |
| Ungespeicherte Änderungen | Dialog erscheint; S1, S2 |
| Nur-Lesen (Prüfstand) | keine Aktion möglich, 0 Schreibzugriffe |
| Doppelklick Sortieren | Datei und Liste stimmen überein |

## 4. Repeater

In Ordnung: unbekannte Schlüssel, Nicht-Objekt-Einträge, unpassende Unterwerte und `\r\n` überstehen Sortieren und Speichern; Meldungen nennen Eintrag und Feld; `min`/`max` sperren die Knöpfe mit Erklärung; Vorschau folgt Hinzufügen, Sortieren, Entfernen und Rückgängig. Probleme: S8–S12.

## 5. Redaktionsablauf (Kopie von `spielwiese/`)

Öffnen → Seite anlegen → ausfüllen, veröffentlichen → sortieren, unterordnen → Leistung hinzufügen → duplizieren, löschen, wiederherstellen → Export. Ergebnis: 4 Seiten, Navigation stimmt, Entwürfe und Papierkorb fehlen in `dist/`. Auffällig waren K12 beim Unterordnen und die falschen Warnungen beim Export (S3).

## 6. „Sollte behoben werden“

| Nr. | Befund | Testfall |
|---|---|---|
| S1 | Nach „Verwerfen“ und anschließendem „Abbrechen“ (Löschen, Neue Seite) steht der Text noch im Formular, gilt aber als gespeichert; Seitenwechsel verliert ihn ohne Warnung | Feld ändern → Seite löschen → Verwerfen → Abbrechen → Seite wechseln |
| S2 | Abgebrochener Elternwechsel bleibt im Speicher und wird später doch geschrieben (`saveCurrent` ändert `prevPage` vor der Konfliktprüfung) | Eltern wählen, Datei außen ändern, Speichern → Abbrechen → Seite wechseln → Verwerfen → zurück, Text ändern, speichern: neuer `parent` in der Datei |
| S3 | **Jedes korrekte Bild erzeugt beim Export eine falsche Warnung** „zeigt auf content/media/“; echte Warnungen gehen unter (`export.js` prüft auch `ref.projectPath`; nur `ref.raw` ist richtig). Der Test prüft nur den positiven Fall | Bildfeld `media/p.png`, exportieren |
| S4 | Sortieren ändert mehr als `order`: auf unbeteiligten Seiten wird `{"src":"","alt":"Entwurfstext"}` entfernt | solche Seite anlegen, Nachbarn sortieren |
| S5 | Duplizieren verliert unbekannte Seitenschlüssel (`seoTitle`) und macht aus `inMenu:"false"` `true` | Seite mit beidem duplizieren |
| S6 | Titel „Global“ ergibt `global.json` als Seiten-ID; die Seite lässt sich nie öffnen, bearbeiten oder löschen | Neue Seite „Global“ |
| S7 | `creatable:false` ist über „Duplizieren“ umgehbar (zweite Startseite). In `beispiel/schemas/start.json` fehlt `creatable:false` ganz | Startseite duplizieren |
| S8 | Repeater-Fehler verschwindet nach der Korrektur nicht (Liste und rote Karte bleiben) | leeren Pflichttitel ausfüllen |
| S9 | Fehlt der Repeater-Schlüssel, meldet das Formular `min`, Prüfung und Export nicht; die Seite wird veröffentlicht | `fields:{}`, `min:1`, exportieren |
| S10 | Rückgängig-Zeitschalter leert nach 8 s die Meldezeile, auch ein Exportergebnis oder eine Fehlerliste | Eintrag entfernen → exportieren → warten |
| S11 | „Rückgängig“ bleibt nach Seitenwechsel stehen, stellt nichts wieder her und markiert die andere Seite als geändert | entfernen → wechseln → Verwerfen → Rückgängig |
| S12 | Karte verschieben, während ihr Bild lädt: Bild fehlt im Eintrag, Speichern meldet „Gespeichert.“ | Upload starten, sofort „Nach unten“ (Verzögerung 500 ms) |
| S13 | Sortieren meldet Erfolg, obwohl eine Nachbarseite außen beschädigt wurde und übersprungen ist; bei Schreibfehler bleibt eine halbe Nummerierung (doppelte `order`), Liste und Dateien weichen ab | Nachbarn zerstören bzw. Schreibfehler auslösen |
| S14 | Zwei Papierkorb-Einträge schnell wiederhergestellt: beide bekommen denselben Slug (Export blockiert) | zwei Einträge `x`, beide sofort klicken |
| S15 | Wiederherstellen ersetzt ein unpassendes `fields` durch `{}` und löscht die Papierkorb-Datei (nur nach Handänderung im Papierkorb) | `fields:["wichtig"]` in `_trash/` |

## „Schönheit“

- Doppelklick auf „Duplizieren“ erzeugt zwei Kopien.
- Leerer Titel oder ungültiger Slug schließt den Anlege-Dialog; Eingaben sind weg.
- „Rückgängig“ kann `max` überschreiten (4 von 3).
- Speichern ergänzt in Repeater-Einträgen `"text": ""` und macht aus `null` `""`.
- „Bild entfernen“ ist im Nur-Lesen-Modus klickbar.
- Schreibfehler beim Löschen hinterlässt einen leeren Eintrag im Papierkorb.

## SPEC-Treue und Lücken

**Abweichungen:** K12 (order nachziehen), S4 (Sortieren ändert nur `order`), S8 (Fehler verschwindet live), S9 (Backend und Export prüfen identisch), S13 (nie still scheitern). Außerdem fehlt „Wert ersetzen“ für unpassende Unterwerte im Repeater.

**In der SPEC noch zu regeln:**
1. Sortieren bei außen geänderten Dateien: Wann darf der gemerkte Stand erneuert werden? (K11)
2. Darf eine Seite mit `creatable:false` dupliziert werden? (S7)
3. Welche Schlüssel übernimmt „Duplizieren“? (S5)
4. Reservierte Seiten-IDs, mindestens `global`. (S6)
5. `order` beim Wechsel der übergeordneten Seite (der Code hängt hinten an).
6. Wiederherstellen, wenn die Elternseite fehlt (heute: Seite mit „Elternseite fehlt“).
7. Darf Sortieren eine nur lesende Seite (Schema fehlt) schreiben?

**Redaktionell:** Stand-Zeile „vor Schritt 3c“, `lib/pages.js` fehlt im Modulbaum, „Nicht in Schritt 3“ nennt noch den Export.
