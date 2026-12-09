# Prüfbericht: Stand nach Schritt 4 gegen SPEC v0.8.1

Geprüft ist Commit `04a97ab`. Am Projekt wurde nichts geändert, neu ist nur diese Datei.

**Vorab: Der Export funktioniert im Browser nicht.** Er bricht mit `TypeMismatchError` ab (K1). Alle Testseiten, die ohne Ordnerwahl laufen, sind trotzdem grün.

## Testlauf (Headless-Chrome 158, `file://`)

| Testseite | Ergebnis | Dateizugriff |
|---|---|---|
| `unit-test.html` | 41 / 41 grün | keiner |
| `content-test.html` | 26 / 26 grün | `fake-fs.js` |
| `render-test.html` | 2 / 2 grün, keine Warnungen | echtes `fs.js`, nachgebildete Ordner-Handles |
| `export-test.html` | **rot:** 1 grün, dann Abbruch `TypeMismatchError` | wie oben |
| `export-test.html`, K1 nur im Testbrowser umgangen | alle Prüfungen grün, Ausgabe gleich `erwartet/` | wie oben |

**Grenzen der Prüfung:** Den echten Ordnerdialog kann Headless-Chrome nicht bedienen, und den Browser-internen Speicher sperrt es unter `file://`. Deshalb liefen `render-test`, `export-test` und das Backend gegen Handles im Speicher. K1 habe ich zusätzlich mit echten Chrome-Handles über `localhost` bestätigt. Edge und das Aussehen der Oberfläche sind nicht geprüft.

## Kurzantworten

| Schwerpunkt | Ergebnis |
|---|---|
| SPEC-Treue | Renderer weitgehend treu. Abweichungen in Vorschau, Formular und Medien. Die SPEC widerspricht sich an einigen Stellen |
| Datensicherheit | **Ja, das Backend kann Inhalte verlieren.** Verwaiste Felder und Repeater-Werte bleiben aber erhalten, ein fehlgeschlagenes Speichern lässt die Datei intakt |
| Architektur 2a | Dateizugriff nur in `fs.js`, keine ES-Module. `content.js` hängt aber an den Admin-Feldtypen |
| Vorschau | Isolation stimmt (`sandbox="allow-scripts"`). Treue, Reihenfolge und Speicher haben Lücken |
| Export | Blockiert (K1). Dahinter fehlen Prüfungen für Slugs und Bilddateien |
| Wartbarkeit | Gut gegliedert. Das Hauptproblem sind Tests, die grün sind, wo der Code bricht |

## Testhelfer

Die Testfälle bauen auf diesen Helfern auf. Geladen sind `fake-fs.js`, die Core-Module, die Feldtypen und `form.js`. In `unit-test.html` die Nummern mit Präfix `R4-` führen, damit sie nicht mit denen aus Review 2 kollidieren.

```js
const schema = { type:'s', template:'s.html', groups:[{ fields:[
  { id:'t', type:'text' }, { id:'b', type:'image' } ] }] };
const base = () => ({
  'config/site.json': { specVersion:1, name:'S' },
  'schemas/_global.json': { groups:[] }, 'content/global.json': { fields:{} },
  'schemas/s.json': schema, 'templates/s.html': '<body><p data-field="t"></p>' });
const pg = (id, extra = {}) => ({ id, type:'s', title:id, slug:id, status:'published', fields:{}, ...extra });
const read = data => KBS.admin.form.render(document.createElement('div'),
  { mode:'page', schema, data }).read();
```

## Kritisch

**K1. `exists()` wirft bei jedem Ordner, der Export bricht ab** (`fs.js:271-277`)
`getFileHandle()` auf einen Ordner meldet `TypeMismatchError`, nicht `NotFoundError`. `exists()` reicht den Fehler weiter, und `export.js:117` fragt `exists('assets')`. Beim nächsten Versuch scheitert schon `exists('dist')`. Das kam mit der Korrektur zu S17 aus Review 2.
Abhilfe: Bei `TypeMismatchError` mit `getDirectoryHandle()` weiterprüfen.
*Test:* `fake-fs` muss sich wie Chrome verhalten, oder ein Stub-Handle wirft `TypeMismatchError`. `await KBS.fs.exists('assets')` → `true`.

**K2. Ein leeres optionales Bild blockiert den Export** (`content.js:59-68`, `fieldtypes/image.js:156`)
Das Formular speichert für ein nie gefülltes Bildfeld `{src:'', alt:''}`. `content.js` meldet das als Fehler, auch ohne `required`. Öffnen und Speichern genügt. Außerdem lässt sich ein gesetztes Bild nicht mehr entfernen.
*Test:* `KBS.content.validatePage(pg('a', {fields:{b:{src:'',alt:''}}}), schema).errors` → leer.

**K3. Speichern verändert Werte, die niemand angefasst hat** (`form.js:112-124, 249-293`, `fieldtypes/text.js:15`)

| Inhalt vorher | Nach „Speichern“ |
|---|---|
| `status: "Draft"` oder ein anderer unbekannter Wert | `"published"`, **der Entwurf wird veröffentlicht** |
| Objekt in einem `text`-Feld (z. B. nach Typwechsel im Schema) | `"[object Object]"` |
| Liste in einem `textarea`-Feld | `"a,b"` |
| Zeilenumbruch in einem `text`-Feld | entfernt |
| Text in einem `image`-Feld | leeres Bildobjekt |
| `global.json` ohne `fields`-Hülle (Renderer und Prüfung akzeptieren das) | alle Werte leer |

Abhilfe: Passt ein Wert nicht zum Feldtyp, wie bei unbekannten Typen verfahren: anzeigen und unverändert durchreichen.
*Test:* `read(pg('a', {fields:{t:{x:1}}})).fields.t` → `{x:1}`. `read(pg('a', {status:'Draft'})).status` → nicht `'published'`.

**K4. Doppelte Slugs überschreiben sich beim Export** (`export.js:164-172`)
Mit zweimal `ueber-uns` meldet der Export „Export fertig: 3 Seiten“. In `dist/` steht nur die zuletzt geschriebene. Das gilt auch für zwei Startseiten.
*Test:* `KBS.fs.seed({...base(), 'content/pages/a.json':pg('a',{slug:'x'}), 'content/pages/b.json':pg('b',{slug:'x'})}); (await KBS.export.run()).ok` → `false`.

**K5. `export-test.html` verändert das gewählte Projekt und räumt nicht auf** (`export-test.html:188-218`)
Der Test überschreibt `start.json` und legt `entwurf.json` an, beides ohne `try/finally`. Nach dem Abbruch durch K1 blieb `entwurf.json` liegen. Die Seite stellt außerdem automatisch den zuletzt gewählten Ordner wieder her, also womöglich den, mit dem zuletzt im Backend gearbeitet wurde.
Abhilfe: Projekt in den Speicher kopieren und dort testen, mindestens `try/finally` und Abbruch, wenn `erwartet/` fehlt.
*Test:* `KBS.export.run` so ersetzen, dass es wirft. Nach dem Testlauf ist `content/pages/` unverändert.

## Sollte behoben werden

### Datensicherheit

**S1. `dist/` wird gelöscht, bevor gerendert ist** (`export.js:113-175`)
Fehlt ein Template, ist der alte Export weg und der neue halb: In `dist/` lagen nur `assets/`, `media/` und `index.html`. Auch eigene Dateien wie `.htaccess` sind gelöscht.
Abhilfe: Erst alle Seiten im Speicher rendern, dann löschen und schreiben.
*Test:* `dist/index.html` vorab anlegen, `templates/s.html` entfernen, `run()` → alte Datei bleibt.

**S2. Eingaben während Speichern oder Upload gehen verloren** (`app.js:186-214`, `fieldtypes/image.js:136`)
Wer während des Speicherns weitertippt, sieht danach „gespeichert“. Beim Seitenwechsel kommt keine Nachfrage, die Eingabe ist weg. Wechselt man während eines Uploads die Seite, liegt die Datei in `media/`, aber kein Feld verweist darauf, und die neue Seite gilt als ungespeichert.
*Test:* `writeJSON` verzögern, speichern, Feld ändern → „Ungespeichert“ bleibt sichtbar.

**S3. Unbekannte Schlüssel werden beim Speichern gelöscht** (`form.js:268-279`, `fieldtypes/image.js:157`)
Betrifft zusätzliche Schlüssel in der Seite (`seoTitle`), in `global.json` und im Bildobjekt (`focus`).
Abhilfe: Auf eine Kopie der Originaldaten schreiben statt neu aufzubauen.
*Test:* `read(pg('a', {seoTitle:'x'})).seoTitle` → `'x'`.

**S4. Änderungen von außen werden überschrieben** (`app.js:228-240`)
Das Backend liest einmal beim Start. Ändert die KI oder ein zweiter Tab eine Datei, überschreibt „Speichern“ sie ohne Hinweis.
*Test:* Seite öffnen, Datei per `writeJSON` ändern, speichern → Nachfrage.

**S5. `id` ungleich Dateiname erzeugt eine zweite Datei** (`content.js:179`)
`kontakt.json` mit `id:"contact"` ergibt beim Speichern zusätzlich `contact.json`.
*Test:* So eine Datei laden → `listPages()` meldet den Widerspruch.

**S6. Seiten mit unbekanntem `parent` sind unsichtbar** (`pages.js:29-37`)
Sie fehlen in der Liste, werden aber exportiert. Dasselbe gilt für Eltern-Zyklen.
*Test:* `KBS.admin.pages.buildTree([pg('a',{parent:'gibtsnicht'})]).length` → `1`.

**S7. Der Projektordner lässt sich nicht wechseln** (`app.js:446-495`)
Nach der ersten Wahl öffnet das Backend immer diesen Ordner. Wer einmal `beispiel/` gewählt hat, bearbeitet dauerhaft den Prüfstand.
*Test (Checkliste):* In der Kopfzeile gibt es „Ordner wechseln“.

### Export und Prüfung

**S8. Fehlende Bilddateien fallen nicht auf**
`spielwiese/` verweist heute auf zwei Dateien, die es dort nicht gibt: `media/praxis.svg` (Kontakt) und `media/bildschirmfoto-2026-12-07-um-21-07-24.png` (Über uns). Der Export meldet trotzdem Erfolg.
*Test:* `fields:{b:{src:'media/fehlt.jpg'}}` → `run()` nennt die Datei.

**S9. Slugs werden nicht geprüft** (`content.js:105`)
`a/../../x` bricht den Export erst ab, nachdem `dist/` schon geleert ist. `über uns?` landet unverändert in Ordnername und Canonical-Link. Ohne Seite `index` entsteht ohne Meldung keine Startseite.
*Test:* `validatePage(pg('a',{slug:'a/..'}), schema).errors` → Slug-Fehler.

**S10. Ein unfertiger Entwurf blockiert die ganze Website** (`export.js:98-107`)
Die SPEC sagt dazu nichts Eindeutiges. Ich würde Entwürfe nicht prüfen.
*Test:* Entwurf mit leerem Pflichtfeld plus gültige Seite → `run().ok === true`.

**S11. Meldungen sind unvollständig** (`app.js:275-300`)
Von Warnungen erscheint nur die Anzahl, entgegen 7.4a. Von Fehlern erscheinen höchstens drei, mit technischen Pfaden wie `fields.kopf_headline`. Jeder Pflichtfeld-Fehler steht doppelt da (siehe S17).
*Test:* Export mit vier Fehlern → alle vier sind lesbar, jeder einmal.

### Vorschau

**S12. Die Vorschau weicht vom Export ab** (`preview.js:191-226`)
Externe Stylesheets und Skripte (`https://…`) werden entfernt. Beim Einbetten gehen `defer` und `media="print"` verloren: Druck-CSS gilt dann am Bildschirm, und Skripte laufen zu früh.
*Test:* Template mit beidem → externe Verweise bleiben, `media` bleibt, `defer`-Skripte stehen am Ende des `body`.

**S13. Eine fehlende CSS- oder JS-Datei stoppt die Vorschau** (`preview.js:203, 221`)
Es bleibt die vorherige Seite stehen, mit der Meldung „NotFoundError“.
*Test:* `assets/style.css` entfernen → Seite wird gezeigt, Warnung nennt die Datei.

**S14. Eine alte Vorschau kann die neue überholen** (`preview.js:287-344`)
Bei schnellem Wechsel Start → Kontakt zeigte das Formular Kontakt, die Vorschau Start.
*Test:* `readText` für ein Template verzögern, zweimal `update()` → der letzte Aufruf gewinnt (Laufnummer).

**S15. Der Speicherbedarf wächst mit jedem Bild** (`preview.js:14, 337-344`)
Jede Aktualisierung baut ein neues Dokument mit allen Bildern als Base64.

| Bilder zu je 2 MB | `srcdoc` | Dauer je Aktualisierung |
|---|---|---|
| 1 | 2,8 MB | 16 ms |
| 10 | 28 MB | 132 ms |
| 30 | 84 MB | 329 ms |

Der Cache wird nie verkleinert. Abhilfe: Für die Vorschau verkleinerte Bilder zwischenspeichern.
*Test:* 30 Bilder → `srcdoc` unter 10 MB.

### Formular, Medien, Architektur

**S16. Seiteneigenschaften zeigen keine Fehler am Feld, Hinweis-Marken fehlen nach dem Öffnen** (`form.js:19-21`, `app.js:203`)
SPEC 8a verlangt beides. Die Marke „Hinweise“ erscheint erst nach dem Speichern der jeweiligen Seite.
*Test:* Projekt mit leerem Titel öffnen → Marke sichtbar, nach Speichern Fehler am Titelfeld.

**S17. `content.js` hängt an den Admin-Feldtypen** (`content.js:33-81`)
`lib` ruft `KBS.fieldtypes.get(...).validate` auf, das nur `admin` füllt. Ohne Admin prüft der Export anders als mit. Zusätzlich sind `text`, `textarea` und `image` fest verdrahtet, und dieselbe Regel steht an drei Stellen.
Abhilfe: Prüfregeln je Typ in `lib` registrieren, das Formular benutzt sie nur.
*Test:* `validatePage` liefert mit und ohne geladene Feldtypen dieselbe Liste.

**S18. Bildformate** (`media.js:66-87, 110`)
Jedes PNG bleibt PNG, auch ohne Transparenz (laut 6.3 nur mit). Transparentes WebP und SVG werden zu JPG mit **schwarzem** Hintergrund, GIF-Animationen gehen verloren.
*Test:* Transparentes WebP hochladen → Pixel bleibt transparent.

**S19. Tests sind grün, wo der Code bricht** (`unit-test.html:311-315`, `fake-fs.js:241, 262`)
Der Test zu S17 aus Review 2 durchsucht nur den Quelltext nach „NotFoundError“. `fake-fs` verhält sich bei `exists()` anders als `fs.js`, und `copyDir` kopiert als Text. Für Backend, Vorschau und Medien gibt es keine automatischen Tests.
Abhilfe: Handles nachbilden statt `fs.js` ersetzen, dann läuft das echte `fs.js` in jedem Test.
*Test:* K1 muss rot werden, bevor er behoben wird.

## SPEC: unklar oder widersprüchlich

| Nr. | Einstufung | Befund | Prüffall |
|---|---|---|---|
| P1 | sollte | 8a verlangt Blob-URLs (auch Protokoll in 11), die Vorschau nutzt zu Recht `data:`-URLs | SPEC nennt `data:` |
| P2 | sollte | Keine Regeln für Slugs (Zeichen, Eindeutigkeit, Pflicht zu `index`) | zu K4, S9 |
| P3 | sollte | Offen, ob Entwürfe geprüft werden und was den Export sonst blockiert | zu S8, S10 |
| P4 | sollte | Offen, was bei Werten passiert, die nicht zum Feldtyp passen | zu K3 |
| P5 | Schönheit | Die Tabelle in 7.2 ist durch zwei Absätze zerrissen, vier Direktiven stehen außerhalb | Markdown-Vorschau |
| P6 | Schönheit | 7.5 enthält die alte und die neue Pfadregel doppelt | Abschnitt lesen |
| P7 | Schönheit | In 4 steht `baseUrl` hinter dem Absatz über Versionen | Abschnitt lesen |
| P8 | Schönheit | 2.3 nennt `readBlob`, `stat`, `removeFile` nicht, 9a nicht `content-test` und `export-test` | Abgleich mit dem Code |
| P9 | Schönheit | „In `lib` greift nur `fs.js` auf die Browser-API zu“, 2.4 verlangt aber `DOMParser` im Renderer | „Browser-API“ als Dateizugriff definieren |

## Schönheit

| Nr. | Befund | Testfall |
|---|---|---|
| N1 | `render.js:123-131, 187` kennt `partial` und `repeat` noch namentlich. Eine zweite Direktive der Phase `partial` läuft nie | zweite registrieren → wird angewendet |
| N2 | `srcset` mit `data:`-URL wird am Komma zerlegt | `<img srcset="data:image/svg+xml,%3Csvg%3E 1x">` → unverändert |
| N3 | `./#top` im Template wird zu `../templates/#top`, `href=".."` zu `href=""` | beide Fälle prüfen |
| N4 | `data-field` auf `<input>` ergibt ein leeres Feld, weil `value` nicht als Attribut gesetzt wird | Ausgabe enthält `value="…"` |
| N5 | `data-html` mit Objekt ergibt `[object Object]` ohne Warnung | `warnings.length > 0` |
| N6 | CSS-`url()` mit `?` oder `#` wird in der Vorschau leer, `@import` nicht aufgelöst. Die Pfad-Zuordnung steht dort ein zweites Mal statt `outputToProject` | `url(f.woff?#iefix)` → `data:` |
| N7 | Export kopiert `.DS_Store` und andere versteckte Dateien | `dist/assets/.DS_Store` fehlt |
| N8 | Der Dialog beim Seitenwechsel ist schwer zu verstehen („Speichern rückgängig machen“) | Checkliste: Speichern, Verwerfen, Abbrechen als eigene Knöpfe |
| N9 | `shell.setDirty` aktiviert den Speichern-Knopf immer, auch während des Exports | Knopf bleibt deaktiviert |
| N10 | `loadPartials` gibt es in Export, Vorschau und Test je einmal | eine Funktion in `lib` |

## Wartbarkeit für eine andere KI

Die Gliederung ist gut: kleine Module, klare Zuständigkeiten, deutsche Kommentare mit SPEC-Verweisen. Stolperstellen:

- Feldtypen und Formular verständigen sich über unbeschriebene Eigenschaften am DOM-Element (`_kbsReveal`, `_kbsGetValue`, `_kbsPassthrough`). Das gehört in die Beschreibung des Registers.
- Ein neuer Feldtyp braucht heute auch Änderungen in `content.js` (S17).
- Fünf Testseiten kopieren Anzeige- und Vergleichscode. Ein gemeinsames `tests/helpers.js` würde reichen.
- Die grüne Testanzeige sagt wenig über Backend und Export (S19).

## Empfohlene Reihenfolge

1. K1 zusammen mit S19, damit der Fehler zuerst im Test sichtbar wird.
2. K3 und K2, danach S3 (alle in `form.js` und den Feldtypen).
3. K4, S1, S8, S9 als ein Paket „Export prüft erst, schreibt dann“.
4. K5, bevor `export-test.html` wieder auf einem echten Ordner läuft.
