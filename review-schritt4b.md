# Nachprüfung: Korrekturen zu Schritt 4 gegen SPEC v0.9

Geprüft ist Commit `14501e4`, also einschließlich `a573835` und des dazwischenliegenden `2fda2fc` („letzte backend tests“). Am Projekt wurde nichts geändert, neu ist nur diese Datei.

**Vorab:** Der Export läuft jetzt, und die meisten Datenverluste sind behoben. Vier Punkte sind kritisch:

- Ein Klick auf „Speichern“ kann den globalen Inhalt von der Website verschwinden lassen (K3, Rest).
- Der Export blockiert gültige Projekte, etwa mit Favicon in `static/` (K6).
- Der Export läuft trotz fehlendem Partial durch (K7).
- Der Prüfstand `beispiel/` wurde verändert, `render-test` ist rot (K8).

## Testlauf (Headless-Chrome 158, `file://`)

| Testseite | Ergebnis |
|---|---|
| `unit-test.html` | 44 / 44 grün |
| `content-test.html` | 27 / 27 grün |
| `form-test.html` | 18 / 18 grün |
| `export-test.html` ohne Ordnerwahl | 16 / 16 grün |
| `export-test.html` mit `beispiel/` | **rot:** 16 grün, 1 rot („erwartet/ vorhanden“), siehe S20 |
| `render-test.html` mit `beispiel/` | **rot:** Startseite weicht ab, siehe K8 |

**Methode:** Eigene Prüffälle, nicht die Testfälle des Projekts. Das echte `fs.js` lief über nachgebildete Handles. Export von `beispiel/` und `spielwiese/` sowie das Fehlerverhalten der Handles habe ich zusätzlich mit echten Chrome-Handles über `localhost` geprüft. Nicht geprüft sind der echte Ordnerdialog, Edge und die Checkliste von Hand.

## Befunde aus review-schritt4.md

**Stand:** 15 behoben, 11 teilweise, 8 nicht behoben.

### Kritisch

| Nr. | Stand | Nachweis mit eigenem Prüffall |
|---|---|---|
| K1 | behoben | `exists()` liefert `true` für Ordner. Export mit echten Handles läuft zweimal hintereinander |
| K2 | behoben | Seite ohne Bild speichern → kein Schlüssel `b`. „Bild entfernen“ und speichern → Schlüssel weg. `{src:'',alt:''}` blockiert den Export nicht |
| K3 | **teilweise** | Siehe unten |
| K4 | behoben | Doppelter Slug bei veröffentlicht + veröffentlicht, veröffentlicht + Entwurf, Entwurf + Entwurf und zweimal `index` → Abbruch, Meldung an beiden Seiten |
| K5 | behoben | `export-test` und `render-test` mit gewähltem Ordner: 0 Schreibzugriffe, 0 Löschungen |

**K3 im Einzelnen.** Behoben sind unbekannter `status`, Objekt in `text`, Liste in `textarea`, Zeilenumbruch in unverändertem `text` und Text in `image`. Offen:

- **Kritisch: `global.json` ohne `fields`** (`content.js:177-182`). Das Formular meldet den Fehler, „Speichern“ schreibt aber ein leeres `"fields": {}` dazu. Danach gilt die Datei als gültig. Vorher blockierte der Export, jetzt läuft er durch und der Footer ist leer. Eingaben in diesem Zustand gehen verloren. SPEC 6.1b: „nicht stillschweigend geleert“.
  *Test:* `global.json` = `{"footer":"x"}`, speichern → Datei unverändert, Export blockiert weiter.
- `fields` als Liste oder Text wird umgebaut: `["x"]` → `{"0":"x"}`, bei einer Seite `"kaputt"` → `{"0":"k","1":"a",…}`.
- Die Seiteneigenschaften haben keinen Schutz: `description: {de:'x'}` → `"[object Object]"`, `title: ['A','B']` → `"A,B"`.
- `image` mit `src: 5` wird zu `"5"`. Ein leeres `src` mit weiterem Schlüssel (`credit`) wird samt Schlüssel gelöscht.
- `textarea` schreibt `\r\n` als `\n` zurück. Ändert man in einem `text`-Feld mit Umbruch ein Wort, verschwinden alle Umbrüche.

### Sollte

| Nr. | Stand | Nachweis und Rest |
|---|---|---|
| S1 | behoben | Template fehlt, altes `dist/index.html` bleibt. Für Partials siehe K7 |
| S2 | behoben | Tippen während des Speicherns → bleibt „ungespeichert“. Seitenwechsel während Upload wird mit Hinweis verhindert. Für Ordnerwechsel siehe S24 |
| S3 | behoben | `seoTitle`, `_note`, `focus`, verwaiste Felder und `version` in `global.json` bleiben (Ausnahme unter K3) |
| S4 | behoben | Datei außen geändert → Dialog mit drei Knöpfen. „Abbrechen“ lässt die Datei, „Neu laden“ zeigt den neuen Stand |
| S5 | behoben | Speichern bei `id` ≠ Dateiname erzeugt keine zweite Datei. Folgefehler: S22, S23 |
| S6 | **teilweise** | Unbekannter `parent` ist sichtbar. Bei einem Zyklus `a ↔ b` mit Kind `c` fehlen **alle drei** (`pages.js:44-61`). SPEC 6.1: „nie unsichtbar“ |
| S7 | behoben | Ordnername und „Ordner wechseln“ vorhanden. Folgefehler: S24 |
| S8 | behoben | Fehlendes Bild bricht den Export ab. Zur Meldung siehe S11, zur Prüfung K6 |
| S9 | **teilweise** | Zeichen, Länge 60/61, `assets`, `media` und fehlende Startseite werden erkannt. Leerzeichen am Rand nicht (S25) |
| S10 | **teilweise** | Inhaltsfehler im Entwurf blockieren nicht. Fehlendes Schema (S21), abweichende `id` (S22) und reservierter Slug blockieren doch |
| S11 | **teilweise** | Siehe unten |
| S12 | behoben | Externe CSS und JS bleiben, `media="print"` bleibt, `defer` steht am Ende |
| S13 | **teilweise** | Fehlende CSS und JS: Vorschau läuft, Warnung nennt sie. Fehlende Bilder und `url()`-Ziele: keine Warnung |
| S14 | behoben | Verzögerter erster Lauf überholt den zweiten nicht. Die Fehlermeldung eines veralteten Laufs erscheint aber noch in der Statuszeile |
| S15 | **teilweise** | 30 Rauschbilder zu 3,1 MB: `srcdoc` 17 MB (vorher 84 MB bei 2 MB je Bild), 57 ms je Aktualisierung. `dataCache` wächst weiter unbegrenzt (80 SVGs → 80 Einträge), Bilder aus CSS werden nicht verkleinert |
| S16 | **teilweise** | Fehler am Titel- und Slug-Feld erscheinen. Doppelte Slugs haben beim Öffnen keine Marke, und nach dem Speichern steht „Gespeichert.“ trotz Fehler am Feld (`app.js:57`, `content.js:217` ohne `pages`) |
| S17 | **teilweise** | `content.js` prüft mit und ohne Admin identisch, neue Regeln greifen. `form.js:29-47, 365, 395` kennt aber `text`, `textarea` und `image` namentlich. Ein neuer Textfeldtyp macht aus einem Objekt `"[object Object]"` (SPEC 2a: „Das Formular kennt keinen einzelnen Feldtyp“) |
| S18 | behoben | PNG und WebP ohne Transparenz → JPG, mit → PNG und transparent. SVG und GIF bytegleich. 2000 px → 1600 px |
| S19 | **teilweise** | `fake-handle.js` mit echtem `fs.js`, Quelltext-Prüfungen habe ich nicht mehr gefunden. Der Vergleich mit `erwartet/` läuft nie (S20). Der K5-Test ersetzt genau die Funktion, die er prüfen soll (`export-test.html:329-340`). Für Vorschau, Medien und `app.js` gibt es keine Tests |

**S11 im Einzelnen.** Alle Fehler und Warnungen werden genannt, ohne Feld-IDs. Offen:

- `.kbs-status` hat `white-space: normal`. 30 Fehler stehen als ein Fließtextblock da (`styles.css:147`).
- „Referenzierte Datei fehlt“ nennt weder Seitentitel noch Feld-Label.
- Nicht vollständig auf einmal: Bei leerem Pflichtfeld **und** fehlendem Bild erscheint nur das Pflichtfeld.

### Schönheit

| Nr. | Stand | Nachweis und Rest |
|---|---|---|
| N1 | nicht behoben | Zweite Direktive der Phase `partial` wird nicht angewendet |
| N2 | **nicht behoben, jetzt sollte** | `data:`-`srcset` wird zerlegt. Die Vorschau macht daraus `templates/R0lG…`, und der **Export bricht ab**. SPEC 7.5 verlangt es nun ausdrücklich |
| N3 | **nicht behoben, jetzt sollte** | `./#top` → `../templates/#top`, `href=".."` → `href=""`. Ersteres steht nun in SPEC 7.5 |
| N4 | nicht behoben | `<input data-field>` bleibt ohne `value` |
| N5 | nicht behoben | `data-html` mit Objekt → `[object Object]`, keine Warnung |
| N6 | **nicht behoben, jetzt sollte** | `url(../f.woff?#iefix)` → `url("")`, `@import` bleibt, `preview.js:205-224` hat weiter eine eigene Zuordnung. SPEC 8a verlangt `?`/`#` und `outputToProject` |
| N7 | behoben | `.DS_Store` und `.env` fehlen in `dist/`, `static/.htaccess` und `.well-known/` sind da |
| N8 | **teilweise** | Seiten- und Ordnerwechsel haben drei Knöpfe. Der Export fragt noch mit „OK = … / Abbrechen = …“ (`app.js:394`) |
| N9 | nicht behoben | Tippen während des Exports aktiviert „Speichern“ wieder (`shell.js:138`). „Ordner wechseln“ bleibt aktiv |
| N10 | nicht behoben | `loadPartials` weiter in `export.js`, `preview.js`, `render-test.html` |

## Neue Befunde

### Kritisch

**K6. Der Export verlangt Dateien, die er nicht verlangen darf** (`export.js:70-105, 314-328`)
Geprüft wird jeder lokale Verweis gegen den Projektordner, nicht nur `assets/` und `content/media/` (SPEC 8, Stufe 3). Jeder dieser Fälle bricht ab, und im Backend lässt sich nichts dagegen tun:

| Template | Meldung |
|---|---|
| `<link rel="icon" href="/favicon.ico">`, Datei in `static/` | `favicon.ico` fehlt |
| `<img src="/logo.svg">`, Datei in `static/` | `logo.svg` fehlt |
| `<link rel="next" href="/a/">` oder `<iframe src="/a/">` auf eine Seite | `a` fehlt |
| `mein%20logo.svg`, Datei `assets/mein logo.svg` | `assets/mein%20logo.svg` fehlt |
| `data:`-`srcset` (N2) | `templates/R0lG…` fehlt |

Umgekehrt bleibt unbemerkt: `<a href>` auf ein fehlendes PDF in `media/` und `url()` in CSS auf eine fehlende Datei.
Abhilfe: Nur Ziele unter `assets/` und `content/media/` prüfen, Prozent-Kodierung auflösen, `<a>` auf diese Ordner mitprüfen.
*Test:* Favicon in `static/` → `run().ok === true`. `<a href="../content/media/weg.pdf">` → `false`.

**K7. Ein fehlendes Partial blockiert den Export nicht** (`export.js:35-60, 241-248`)
Geprüft wird nur, ob **vorhandene** Partials lesbar sind. Mit `data-partial="header"` ohne Datei meldet der Export Erfolg, ersetzt `dist/` und liefert Seiten ohne Kopfbereich. SPEC 8: blockiert.
*Test:* Template mit `data-partial="gibtsnicht"`, altes `dist/index.html` → `ok === false`, alte Datei bleibt.

**K8. Der Prüfstand ist verändert** (`beispiel/content/pages/start.json`, Commit `2fda2fc`)
Überschrift und Hero-Bild sind geändert, `content/media/heinz-sw.png` (2,3 MB) kam dazu, `erwartet/` blieb. SPEC 3 verbietet das. `render-test` ist deshalb rot. Mit der alten Überschrift und `praxis.svg` stimmt die Ausgabe wieder.
*Test:* `render-test.html` mit `beispiel/` ist grün.

### Sollte

**S20. `export-test` vergleicht nie mit `erwartet/`** (`export-test.html:427-437`)
`runMemoryCases()` hängt nach der Speicher-Kopie eigene Mini-Projekte an. `runBeispielCompare()` läuft dann gegen das letzte davon und meldet „Bitte Ordner beispiel/ wählen“. Das Erfolgskriterium aus SPEC 9 wird damit nicht geprüft.
*Test:* Nach den Speicher-Fällen die Kopie neu anhängen → „index ↔ erwartet“ erscheint.

**S21. Ein Entwurf ohne Schema-Datei bricht den Export ab** (`export.js:149-156`)
Das Schema wird vor der Prüfung auf „veröffentlicht“ geladen. Meldung: „Export fehlgeschlagen: NotFoundError“.
*Test:* Entwurf mit `type:"neu"` ohne Schema → `ok === true`.

**S22. Abweichende `id` blockiert den Export dauerhaft** (`export.js:135-141`)
Auch bei Entwürfen. SPEC 8 nennt das nicht als Blockade, und das Backend kann die `id` nicht ändern. Die Meldung nennt die `id` statt den Seitentitel.
*Test:* `kopie.json` mit `id:"orig"` als Entwurf → `ok === true`.

**S23. Eine kopierte Seitendatei verschwindet nach dem Speichern aus der Liste** (`app.js:313-315`)
`b.json` mit `id:"a"`: Nach dem Speichern von A steht A zweimal in der Liste und die Kopie fehlt, bis neu geladen wird.
*Test:* Nur nach `_sourceId` ersetzen, nicht zusätzlich nach `id`.

**S24. Der Ordnerwechsel setzt den Zustand nicht zurück** (`app.js:464-521`, `media.js:11`)
- Tastatur- und Schließen-Listener kommen jedes Mal neu dazu. Nach zwei Wechseln schreibt ein `Cmd+S` dreimal.
- „Nur lesen“ bleibt auch im nächsten, passenden Projekt aktiv.
- Die Bild-Miniaturen des alten Projekts erscheinen im neuen, wenn der Pfad gleich ist.
- Während eines Uploads wird ohne Hinweis gewechselt.

*Test:* Wechseln, dann `Cmd+S` → genau ein Schreibzugriff, Formular bedienbar.

**S25. Leerzeichen im Slug landen im Ordnernamen** (`slugs.js:32, 56`)
Die Prüfung kürzt vorher, Speichern und Export nicht. `" a "` gilt als fehlerfrei, in `dist/` entsteht der Ordner `" ueber "`.
*Test:* `KBS.slugs.checkFormat(' a ').length > 0`.

**S26. `static/` und Slugs** (`slugs.js:141-147`, `export.js:348-382`)
- Reserviert wird auch der Name ohne Endung: `static/kontakt.pdf` verbietet die Seite `kontakt`. Die SPEC sagt das nicht.
- `static/index.html` meldet „Die Adresse „index“ ist reserviert“ an der Startseite, ohne die Datei zu nennen.
- `static/assets/style.css` überschreibt `assets/style.css` ohne Hinweis.

*Test:* `static/kontakt.pdf` plus Seite `kontakt` → `ok === true`. `static/assets/…` → Meldung.

**S27. Repeater werden gar nicht geprüft** (`validators.js:74-78`)
Ein verpflichtender Repeater mit dem Wert `"kaputt"` wird exportiert. SPEC 8 nennt Pflichtfelder und unpassende Werte als Blockade.
*Test:* `{type:'repeater', required:true}` mit Text → Fehler.

**S28. `</script>` in einer Skriptdatei zerbricht die Vorschau** (`preview.js:330-343`)
`var s="<script></script>";` in `assets/a.js`: Das Skript endet mitten im String, der Rest steht als Text auf der Seite.
*Test:* Beim Einbetten `</script` zu `<\/script` maskieren.

### Schönheit

| Nr. | Befund | Testfall |
|---|---|---|
| N11 | `export.js:201-229` ist toter Code. Das Slug-Format von Entwürfen wird nirgends geprüft, „reserviert“ aber blockiert | Eine klare Regel, siehe SPEC-Lücken |
| N12 | `tests/fake-fs.js` liegt noch da, `schema.js:9` nennt es. `fake-handle.js` meldet ungültige Namen als `NotFoundError` statt `TypeError` und legt `a/b` an | Wie echte Handles |
| N13 | Bei zwei Seiten mit `index` sind beide Slug-Felder gesperrt, im Backend nicht lösbar | Feld nur sperren, wenn eindeutig |
| N14 | `Cmd+S` bei offenem Dialog legt einen zweiten darüber | genau ein Dialog |
| N15 | Außen gelöschte Datei: „Speichern fehlgeschlagen: NotFoundError“, die Eingabe lässt sich nicht sichern | verständliche Meldung, neu anlegen anbieten |

## Randfälle zu SPEC 6.1a, 6.1b und 8

| Regel | In Ordnung | Abweichung |
|---|---|---|
| 6.1a Zeichen, Länge | `-a`, `a-`, `a--b`, `A`, `ä`, `a b`, `a_b`, `a.b`, 61 Zeichen abgelehnt | Leerzeichen am Rand (S25) |
| 6.1a Umschrift | „Über uns“, „Straße & Co.“, Kürzung ohne Bindestrich am Ende | Das Backend schlägt noch keinen Slug vor. „Café“ → `caf` (SPEC-Lücke) |
| 6.1a Eindeutigkeit, `index` | alle Kombinationen, `index` als Entwurf blockiert | N13 |
| 6.1a Reserviert | `assets`, `media`, Ordner in `static/` | S26 |
| 6.1b Werte, Schlüssel, Bild | Platzhalter und Erhalt in den Fällen der SPEC | Rest unter K3 |
| 6.1 Status | `Draft`, `true`, `Published` werden nicht exportiert und bleiben erhalten | – |
| 8 Reihenfolge | Abbruch vor dem Leeren von `dist/` | K7 |
| 8 Dateien | fehlendes Bild erkannt, `?v=2` korrekt | K6 |
| 8 Entwürfe, Meldungen | Inhaltsfehler im Entwurf blockieren nicht, jede Meldung einmal | S10, S11 |
| 8 Kopieren | versteckte Dateien wie vorgegeben | S26 |

## Lücken in der SPEC

| Nr. | Einstufung | Lücke | Vorschlag |
|---|---|---|---|
| L1 | sollte | 8, Stufe 3: Was ist ein „Verweis“? Offen sind `<a href>` auf Dateien, CSS-`url()`, Ziele in `static/`, Prozent-Kodierung | Aufzählung wie in K6 |
| L2 | sollte | „Entwürfe blockieren nie außer Eindeutigkeit“ gegen „Verstöße gegen die Slug-Regeln“. Offen auch: fehlendes Schema, defekte JSON-Datei, abweichende `id` | Liste der Blockaden vervollständigen |
| L3 | sollte | 6.1b: Ein unpassender Wert in einem Pflichtfeld blockiert den Export, das Backend bietet keinen Ausweg | „Wert verwerfen“ nach Rückfrage |
| L4 | sollte | 6.1b gilt dem Wortlaut nach nur für Felder, nicht für `title`, `description` oder `fields` selbst | ausdrücklich einschließen |
| L5 | sollte | 6.1a „jeder Name in `static/`“: mit oder ohne Endung, Groß-/Kleinschreibung, Kollision mit `assets/`, `media/`, `index.html` | festlegen |
| L6 | Schönheit | 2a: `slugs.js` fehlt im Baum, seine Zuständigkeit ist nirgends beschrieben | ergänzen |
| L7 | Schönheit | 2a: Kommentar „`fs.js` … einzige Stelle mit Browser-API“ widerspricht 2.3 | „einzige Stelle mit Dateizugriff“ |
| L8 | Schönheit | 2.3 nennt `attachRoot`, `pickProject`, `restoreProject`, `requestPermission`, `getHandle`, `isSupported` nicht | ergänzen |
| L9 | Schönheit | 2a und 8a nennen drei Feldtyp-Funktionen, im Register gibt es zusätzlich `reveal` | aufnehmen |
| L10 | Schönheit | Offen, wer die Form eines Werts kennt (für S17) und wie `repeater` und spätere Typen geprüft werden | z. B. `matches` im Prüfregister |
| L11 | Schönheit | 6.1a: Umschrift für `é`, `å`, `ł` fehlt | Akzente auf Grundbuchstaben |
| L12 | Schönheit | 6.3: animiertes WebP verliert beim Umwandeln die Animation, SVG wird samt Skripten übernommen | bewusst entscheiden |
| L13 | Schönheit | 8a: Ordnerwechsel und Export während eines Uploads sind nicht geregelt | wie Seitenwechsel |

## Empfohlene Reihenfolge

1. Rest von K3 (`global.json`), weil er Inhalte von der Website nimmt.
2. K8, danach S20, damit die Tests den Prüfstand wirklich prüfen.
3. K6, K7 und N2 als ein Paket in `export.js`, vorher L1 und L2 in der SPEC klären.
4. S6, S21 bis S24.
