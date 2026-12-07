# Prüfbericht: `core/lib/` und `tests/render-test.html` gegen SPEC v0.6

**Vorab: `render-test.html` ist derzeit vermutlich rot.** In `beispiel/content/pages/ueber-uns.json` steht uncommittet `"title": "Über Dichuns"`, erwartet wird „Über uns“. Mit dem ursprünglichen Titel stimmen beide Seiten ohne Warnungen mit `erwartet/` überein.

Ich habe nichts am Projekt geändert. Die Renderer- und Vergleichsbefunde sind in Headless-Chrome nachgestellt. Die Befunde zu `fs.js` und zur Lesbarkeit stammen nur aus dem Code.

## Kurzantworten

| Schwerpunkt | Ergebnis |
|---|---|
| 1. SPEC-Treue | Beispiel passt, in Randfällen mehrere Abweichungen |
| 2. Escaping | `data-field` und Kopfbereich sind sicher, `data-attr` lässt `javascript:` durch |
| 3. Pfade | Größte Schwachstelle |
| 4. Repeater/Partials | Normalfälle laufen, auch Partial mit Repeater und Repeater mit `data-if`. Der Rekursionsschutz ist grob |
| 5. Abschnitt 2a | Keine ES-Module, Dateizugriff nur in `fs.js`. **Das Register ist nicht eingehalten** |
| 6. Lesbarkeit | Vor allem die Pfad-Heuristik ist schwer zu durchschauen |

## Testhelfer

Alle Testfälle nutzen diese Funktion und brauchen keine Ordnerwahl. Standard ist eine Unterseite, `{slug:'index'}` ist die Startseite.

```js
function r(body, fields = {}, o = {}) {
  const page = { id: 'x', slug: o.slug || 'x', title: 'T', fields };
  const res = KBS.render.page({ templateHtml: '<body>' + body, templatePath: 'templates/seite.html',
    page, pages: o.pages || [page], partials: o.partials || {}, global: o.global || {}, site: { name: 'S' } });
  return { doc: new DOMParser().parseFromString(res.html, 'text/html'), w: res.warnings };
}
const A = '<a data-attr="href:u">l</a>';
```

## Kritisch

**K1. `data-attr` erzeugt ausführbare URLs** (`attr.js:37`, `paths.js:137`)
`javascript:` und `data:text/html` werden unverändert übernommen. Auf der Startseite überleben auch `" javascript:…"` und `"java\tscript:…"`. Abhilfe: Steuer- und Leerzeichen entfernen, dann nur `http`, `https`, `mailto`, `tel` und relative Pfade zulassen, sonst warnen. Die SPEC sollte das festschreiben.
*Test:* `r(A, {u:'java\tscript:alert(1)'}, {slug:'index'})` → kein `href`, eine Warnung.

## Sollte behoben werden

### Pfade

**S1. Interne Links verlieren den Schrägstrich** (`paths.js:157`)
Die Erkennung kennt nur `a-z0-9-`. Bei Slugs wie `ueber_uns` oder `über-uns` wird aus `../ueber_uns/` ein `../ueber_uns`. Das verstößt gegen 7.3.
*Test:* `r('<nav data-repeat="nav"><a data-attr="href:url">a</a></nav>', {}, {pages:[…Seite mit slug 'ueber_uns', inMenu, published]})` → `../ueber_uns/`.

**S2. Template-Pfade ohne `./` gelten als Website-Stamm** (`paths.js:209`)
Laut 7.5 sind sie relativ zur Datei.
*Test:* `r('<img src="bild.jpg">')` → `../templates/bild.jpg`, ist `../bild.jpg`.

**S3. Absolute und besondere URLs werden zerstört**

| *Test:* `r(A, {u: …})` | Soll | Ist |
|---|---|---|
| `//cdn.example.com/a.js` | unverändert | `../cdn.example.com/a.js` |
| `" https://example.com/a"` | getrimmt | `../ https:/example.com/a` |
| `x.html?u=https://a.de/b` | Query unverändert | `…?u=https:/a.de/b` |
| `?a=1` | `?a=1` | `../?a=1` |
| `/impressum/` | Schrägstrich bleibt | `../impressum` |

Abhilfe: `?…` und `#…` vor dem Normalisieren abtrennen, `//` ausnehmen, den End-Schrägstrich erhalten.

**S4. Die Nav-Heuristik trifft auch Inhalte und Templates** (`paths.js:148`)
Ein Inhaltswert `kontakt/` bleibt auf Unterseiten unverändert und führt ins Leere. `./` und `../assets/` im Template werden ebenfalls nicht umgerechnet.
*Test:* `r(A, {u:'kontakt/'})` → `../kontakt/`.

**S5. `srcset` und `poster` bleiben unbehandelt** (SPEC-Lücke)
Bei `data-image` bleibt außerdem das Dummy-`srcset` stehen, und der Browser zeigt dann das Dummy-Bild. Der Code folgt hier der SPEC („alle anderen Attribute bleiben“), die SPEC sollte also geändert werden.
*Test:* `r('<img data-image="b" srcset="../assets/d.jpg 2x">', {b:{src:'media/a.jpg'}})` → kein `srcset`.

### Werte und Direktiven

**S6. Fehlendes Bild lässt das Dummy-Bild stehen** (`image.js:10`)
Es landet samt Dummy-`alt` in der Ausgabe. Ein leeres `src` ergibt `src=""` ohne Warnung.
*Test:* `r('<img data-image="b" src="../assets/dummy.jpg">')` → kein Dummy-`src`.

**S7. „Leer“ wird uneinheitlich behandelt** (`if.js:21`, `attr.js:34`)
- `data-if` hält `{alt:'a'}` und `{}` für gefüllt, obwohl das Bildobjekte ohne `src` sind.
- `data-attr` macht aus `false` ein `hidden="false"`, das Element ist also versteckt.

*Test:* `r('<p data-if="b">x</p>', {b:{alt:'a'}})` → kein `<p>`. `r('<div data-attr="hidden:a">x</div>', {a:false})` → kein `hidden`.

**S8. Stille Fehler** (gegen 2.6)
Fehlende Schlüssel in `data-attr`, Objekte in `data-field` (`[object Object]`) und Nicht-Listen in `data-repeat` erzeugen keine Warnung.
*Test:* `r(A).w.length > 0`.

**S9. Ungültiger Attributname bricht das Rendern ab** (`attr.js:37`)
Das verstößt gegen 7.4a.
*Test:* `r('<a data-attr="a b:u">a</a>', {u:'1'})` → Warnung statt Exception.

**S10. `data-attr` darf `onclick`, `srcdoc` und `style` aus Inhalten setzen**
Die SPEC erlaubt „beliebige Attribute“. Ich würde `on*` und `srcdoc` dort verbieten.
*Test:* `r('<a data-attr="onclick:u">a</a>', {u:'alert(1)'})` → kein `onclick`.

**S11. Markierungen in `data-html`-Inhalten werden ausgeführt** (`render.js:175`)
`data-attr` und `data-image` laufen nach `data-html` und greifen deshalb auch auf eingefügten Inhalt. `data-html` bereinigt außerdem nichts, was spätestens mit `richtext` nötig wird.
*Test:* `r('<div data-html="h">d</div>', {h:'<span data-attr="title:global.g">s</span>'}, {global:{g:'X'}})` → kein `title`.

### Repeater und Partials

**S12. Fehlende Repeater-Werte kommen von der Seite** (`render.js:51`)
Hat ein Eintrag kein `titel`, erscheint das `titel` der Seite.
*Test:* `r('<ul data-repeat="l"><li data-field="titel">d</li></ul>', {titel:'SEITE', l:[{}]})` → leeres `<li>`.

**S13. Verschachtelte Repeater liefern leere Listen**
Die SPEC verbietet sie, die Warnung nennt aber nur „Kein Wert“.
*Test:* `r('<div data-repeat="a"><div><ul data-repeat="b"><li>d</li></ul></div></div>', {a:[{b:[{}]}]})` → Warnung enthält „verschachtelt“.

**S14. Rekursionsschutz zählt Einsetzungen statt Tiefe** (`render.js:129`)
Binden sich A und B gegenseitig ein, entstehen 100 Kopien. Schon 99 harmlose Partials melden fälschlich einen Abbruch. Abhilfe: die Kette der Partial-Namen mitführen und beim Wiederholen abbrechen.
*Test:* `r('<div data-partial="p"></div>'.repeat(99), {}, {partials:{p:'<i>.</i>'}}).w` → leer. Bei A↔B: genau je eine Kopie.

**S15. Partials verlieren Inhalt ohne Warnung** (`partial.js:25`)
Der `<div>`-Wrapper verwirft `<tr>`-Wurzeln. Ein überzähliges `</div>` schneidet den Rest ab. Ein `<template>` als Wrapper löst beides.
*Test:* `r('<table><tbody data-partial="p"></tbody></table>', {}, {partials:{p:'<tr><td>1</td></tr>'}})` → ein `<td>` ist vorhanden.

### Architektur, `fs.js`, Test

**S16. Der Renderer ist fest verdrahtet** (`render.js:15`, `:113`, `:176`)
2a verlangt: „Eine neue Markierung ist eine neue Datei.“ Tatsächlich wird eine neu registrierte Direktive nie ausgeführt. Abhilfe: Jede Direktive meldet Phase und Werttyp beim Registrieren mit. Dabei auch klären: 2a will Warnungen bei unbekannten Markierungen, 7.2 lässt fremde `data-`-Attribute unangetastet.
*Test:* `KBS.directives.register('upper', {apply:e => e.textContent='OK'}); r('<p data-upper="x">d</p>')` → `OK`.

**S17. `exists()` verschluckt jeden Fehler** (`fs.js:268`)
Auch ein Berechtigungsfehler ergibt `false`.
*Test (mit gewähltem Ordner):* Handle ohne Berechtigung, `KBS.fs.exists('config/site.json')` → wird abgelehnt.

**S18. Der DOM-Vergleich im Test meldet Fehlalarme** (`render-test.html:171`)
Nach dem Entfernen von Kommentaren fehlt `node.normalize()`.
*Test:* `compareHtml('<p>a <!--c--> b</p>', '<p>a b</p>') === null`.

## Schönheit

| Befund | Testfall |
|---|---|
| `data-field` nutzt eigenes Escaping und `innerHTML`. `textContent` plus `<br>`-Knoten ist einfacher; in `<textarea>` erscheint heute `<br>` als Text | `r('<textarea data-field="u"></textarea>', {u:'a\nb'})` → Wert ohne `<br>` |
| `global.constructor` gibt Funktionsquelltext aus | `data-field="global.constructor"` → leer |
| `copyDir` liest jede Datei zusätzlich unnötig als Text (`fs.js:293`) | `readText` zählen, während `copyDir` läuft → 0 Aufrufe |
| `restoreProject` hat zwei identische `if`-Zweige (`fs.js:159`) | reine Bereinigung, bestehendes Verhalten beibehalten |
| `render.page` verändert das übergebene `partialPaths` | `{}` übergeben, danach noch leer |
| Veraltet: Rückgabetyp im Kopfkommentar von `render.js`, `KBS.version` ist `0.5` | `KBS.version === '0.6'` |
| Der Test normalisiert auch `&nbsp;` weg | `compareHtml('<p>a&nbsp;b</p>', '<p>a b</p>') !== null` |
| Der Test bleibt bei Warnungen grün | beide Beispielseiten: `warnings.length === 0` |

## Empfehlung zur Wartbarkeit

S1 bis S4 haben dieselbe Ursache: `rewriteDocument` muss am Wert erraten, ob ein Pfad aus Template, Partial, Inhalt oder Navigation stammt. Einfacher wäre eine einzige Konvention:

1. Template-Pfade gleich nach dem Einlesen auf den Website-Stamm umrechnen, so wie heute schon bei Partials.
2. `nav` und `home` ebenfalls relativ zum Stamm liefern.
3. Am Ende genau einmal relativ zur Ausgabeseite umrechnen.

Damit entfällt `isInternalNavUrl` komplett. Ich würde mit K1 und diesem Pfad-Umbau beginnen.
