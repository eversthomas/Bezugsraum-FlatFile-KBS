# Testbericht 1 – Bezugsraum-FlatFile-KBS, erster Einrichtungslauf (Blog „interaktionen“)

Stand: 2026-12-09 · Prüfer: Claude (Sitzung „Prüfer“, nicht Einrichter) · Projekt: `kbs-interaktionen-2027-test`
Methode: Code- und Dateilesen (`core/`, `ki/`, `SPEC.md`, `templates/`, `schemas/`, `content/`, `dist/`, `config/pruefbericht.md`, `PROJEKT.md`, `config/status.json`). **Nichts im Browser getestet**; Aussagen zum Browser-Verhalten (IndexedDB, `file://`) sind aus dem Code abgeleitet und als solche markiert. Am Projekt wurde nichts verändert, diese Datei ist die einzige neue.

Einstufungen: **kritisch** (blockiert den Zweck / täuscht), **sollte** (deutliche Verbesserung), **Schönheit**.

---

## Zusammenfassung

Ein Blog-Prototyp (eine einzige Datei im Design-Werkzeug-Format `.dc.html`, sechs Ansichten per JavaScript) wurde in 5 Seitentypen, 2 Partials, 17 Seiten (9 Beispielbeiträge, 4 Kategorien, Start, Über mich, 2 Entwürfe) umgewandelt; Export nach `dist/` läuft durch (15 Seiten). Die größte Schwäche des Systems für Blogs ist, dass es **keine Beziehungen und keine Listen aus Seiten** kennt: Beitragslisten auf Start und Kategorie sind von Hand gepflegte Kopien (`repeater`) der Beitragsdaten, die Kategorie eines Beitrags ist ein freier Text samt zwei Hex-Farbfeldern, und Karten konnten zunächst nicht auf Beiträge verlinken (Übergang: Textfeld „Adresse“). Dazu kamen fehlender Datumstyp, fehlender Farbtyp und der Zwang, Farben über ein eigenes JavaScript zu setzen. Der Prüfbericht ist unbrauchbar: **199 von 199 roten Befunden sind falsch positiv** – `data-link="<slug>"` wird als Feld-ID geprüft (`check.js:308`), und jede Markierung wird zusätzlich je Seitentyp für alle Partials **und** für die Dummy-Kopien in den `data-partial`-Platzhaltern gezählt (95 + 95 + 9 = 199). Die 55 gelben Befunde bestehen zu 25 aus Rauschen („Kein Wert für data-if“ bei leeren optionalen Feldern) und zu 30 aus einer einzigen echten Ursache (zwei Entwurfsseiten, 15-fach wiederholt). Beim Backend ist der Ordner-Handle in IndexedDB unter **einem festen Schlüssel** abgelegt (`fs.js:12-14`), `admin.html` und `pruefen.html` teilen ihn – das erklärt sehr wahrscheinlich, warum zuerst ein anderes Projekt erschien. Der Einrichtungsprozess hielt Stationen und Haltepunkte ein; Abweichungen und Lücken in `ki/` stehen unter E.

---

## A) Wie wurde der Blog umgesetzt?

### A1 – Beiträge, Kategorien, Listen (Befund, **kritisch** für Blogs)

**Seitentypen** (`schemas/`): `start` (nicht anlegbar), `beitrag`, `kategorie`, `ueber` (nicht anlegbar), `unterseite`.

**Kategorie eines Beitrags** – freier Text, keine Beziehung zur Kategorie-Seite. `schemas/beitrag.json`, Gruppe „Kopfzeile“:

```json
{ "id": "kategorie",  "type": "text", "required": true, "maxLength": 30 },
{ "id": "farbe",      "type": "text", "required": true, "placeholder": "#2F5FFF" },
{ "id": "textfarbe",  "type": "text", "required": true, "placeholder": "#1D3FD1" }
```

`content/pages/beitrag-5.json` (Auszug): `"fields": { "kategorie": "Politik", "farbe": "#2F5FFF", "textfarbe": "#1D3FD1", "datum": "9. Nov 2026", "lesezeit": "4 Min", … }`.
Folgen: Tippfehler („Politk“) erzeugt stillschweigend eine neue „Kategorie“; Farbe und Name stehen an drei Orten (Beitrag, Kategorie-Seite `kat_farbe`, feste Links in `templates/partials/header.html`); **genau eine** Kategorie je Beitrag.

**Beitragslisten** – überall `repeater` mit **kopierten** Daten, nicht aus den Beitragsseiten erzeugt:

| Ort | Bauplan | Vorlage (Markierung) |
|---|---|---|
| Startseite, Nebenbeiträge | `schemas/start.json` → `neben_beitraege` (repeater) | `templates/start.html`: `<div data-if="neben_beitraege" data-repeat="neben_beitraege" …>` |
| Startseite, „Weitere Artikel“ | `weitere_artikel` (repeater, max 40) | `<div data-if="weitere_artikel" data-repeat="weitere_artikel" data-kbs-more="4" …>` |
| Kategorie-Seite | `schemas/kategorie.json` → `beitraege` (repeater, max 60) | `templates/kategorie.html`: `data-repeat="beitraege" data-kbs-list` |
| Beitrag, „Verwandte Artikel“ | `schemas/beitrag.json` → `verwandte` (repeater) | `templates/beitrag.html`: `data-repeat="verwandte"` |

Jeder Eintrag dupliziert `titel`, `auszug`, `datum`, `lesezeit`, `kategorie`, `farbe`, `textfarbe`, `bild` des eigentlichen Beitrags. Ändert die Redaktion den Beitrag, bleiben vier Kopien veraltet. Ein neuer Beitrag erscheint nirgends von selbst; er muss auf Start **und** Kategorie von Hand als Karte angelegt werden (steht in `REDAKTION.md`). Sortierung nach Datum, „die letzten N“ und „verwandte = gleiche Kategorie“ macht niemand automatisch.

**Verlinkung der Karten** – Core kann Seitenverweise nur über `data-link="<fester slug>"`. Übergang (Station 4): Pflichtfeld `adresse` je Karte, in der Vorlage `<a href="#" data-attr="href:adresse" …>`, Wert z. B. `das-ende-der-selbstoptimierung/` (stamm-relativ, vom Renderer umgerechnet; `dist/index.html` enthält `href="das-ende-der-selbstoptimierung/"`). Der Slug wird **von Hand** getippt, nichts prüft, ob die Seite existiert (kaputter Link wird weder vom Backend noch im Export gemeldet).

**Kleine JavaScript-Helfer** (`assets/js/site.js`, projektspezifisch, weil der Core es nicht kann):
- Farben: `data-attr="data-farbe:farbe"` → Skript setzt `el.style.background`; ohne JavaScript bleibt überall die Dummy-Farbe Blau.
- Anzahl „n Beiträge“ auf der Kategorie-Seite: `list.children.length + ' Beiträge'` (zählt DOM-Kinder).
- „Mehr laden“: erste 4 Karten sichtbar, Rest per `display:none`.
- Aktive Kategorie-Chip: Vergleich `location.pathname` mit `a.href`.
- Anfangsbuchstabe der Farbfläche: reines CSS (`.kbs-initial{font-size:0 !important}` + `::first-letter`), Buchstabe = erster Buchstabe des Kategorienamens (Trick, um ein Feld zu sparen).

Navigation: **keine** `data-repeat="nav"`; Start/Über mich/Kategorien sind feste `data-link`-Links, weil das Kategorien-Dropdown zwischen den Menüpunkten steht und der Core nur eine flache Liste kennt.

### A2 – Was der Core können müsste (Vorschlag, im Stil von SPEC 7.2)

Ziel: Der Blog oben lässt sich **ohne Kopien, ohne Farb-Skript, ohne getippte Adressen** abbilden.

**Neue Feldtypen** (SPEC 5.4, bisher „später“):

| Typ | Wert | Optionen | Zweck |
|---|---|---|---|
| `date` | `"2026-11-28"` (ISO) | `required` | Datum, sortierbar, `<time datetime>` |
| `reference` | `"politik"` (Seiten-ID) oder, mit `multiple: true`, `["politik","ki"]` | `targetType: "kategorie"`, `multiple`, `max` | Beitrag → Kategorie(n); im Backend Auswahlliste/Chips mit Seitentitel |
| `color` | `"#2F5FFF"` | – | Hex mit Farbwähler, validiert |
| `select` | `"wert"` | `options` | feste Auswahl |
| `link` | `{url,label,newTab}` | – | schon vorgesehen |

**Werte über Referenzen** (Punktnotation, wie `page.title`/`global.x`): `kategorie.title`, `kategorie.url`, `kategorie.farbe` (= Feld `farbe` der referenzierten Seite). Bei `multiple` ist `kategorie` eine Liste und mit `data-repeat="kategorie"` durchlaufbar.

**Neue Quelle für `data-repeat`: Seiten** (SPEC 7.2, neben Feld-IDs und `nav`):

```html
<!-- Startseite: die vier neuesten Beiträge -->
<div data-repeat="pages" data-type="beitrag" data-sort="-datum" data-limit="4">
  <a data-attr="href:url">
    <h3 data-field="title">…</h3>
    <p data-field="auszug">…</p>
    <time data-field="datum" data-format="d. MMM yyyy" data-attr="datetime:datum">…</time>
  </a>
</div>

<!-- Kategorie-Seite: alle Beiträge dieser Kategorie -->
<div data-repeat="pages" data-type="beitrag" data-where="kategorie~=page.id" data-sort="-datum">…</div>

<!-- Beitrag: verwandte (gleiche Kategorie, nicht dieser) -->
<div data-repeat="pages" data-type="beitrag" data-where="kategorie~=page.kategorie" data-exclude="self" data-limit="3">…</div>
```

Regeln: nur `published`; Ausgabe-Kontext je Eintrag = alle Felder der Seite flach + `title`, `slug`, `description`, `url`, `current`; `page.*`, `global.*`, `site.*`, `home` bleiben erreichbar (bisher „nur Unterfelder“); `data-where` mit `=`, `!=`, `~=` (enthält, für `multiple`) gegen Feld-IDs oder `page.*`; `data-sort="-datum,title"` (`-` = absteigend); `data-limit`, `data-offset`; `data-exclude="self"`. Leere Liste → mit `data-if` auf demselben Element ausblendbar. Anzahl: `data-field="pages.count"` bzw. benannte Quelle (`data-repeat="pages" data-as="posts"` → `posts.count`).

**Farben ohne Skript:** Direktive `data-style="background:kategorie.farbe; color:kategorie.textfarbe"` – setzt Inline-Stil-Eigenschaften, Werte gegen eine CSS-Farb-Whitelist geprüft (Parallele zu `data-attr`, das `style` nicht zusammensetzen kann).

**Zusätzlich:** Export prüft, dass jede `reference` auf eine **veröffentlichte** Seite des Zieltyps zeigt; Backend-Vorschau rendert Listen mit; `check.js` kennt Quelle `pages` und prüft `data-where`/`data-sort`-Felder gegen den Bauplan des Zieltyps. „Mehr laden“ bleibt (rein clientseitig) Sache der Vorlage; optional `data-limit-reveal="4"`.

Mit dem Vorschlag schrumpft der Blog auf: `beitrag` (title, `kategorie` reference multiple, `datum`, `auszug`, `beitragsbild`, `absaetze`, `tags`), `kategorie` (title, `farbe`, `textfarbe`), `start`/`kategorie`/`beitrag` ohne Listenfelder; keine Adress-, Farb- und Datums-Kopien.

---

## B) Prüfbericht (`config/pruefbericht.md`)

Befund vorab: Die Datei entstand erst um 2026-12-09 18:25:01 Z (19:25 lokal), obwohl der Tab laut Nutzer ab dem Ende von Station 2 lief; zum Zeitpunkt der Selbstprüfung in Station 3 (ca. 18:58 lokal, 25 s Wartezeit, zweimal geprüft) existierte sie **nicht** (**sollte**: Monitor schreibt nicht sofort / nicht bei Dateiänderungen durch die KI; Ursache unbekannt, ggf. Schreibrecht erst nach Nutzeraktion – prüfen). `PROJEKT.md` enthält deshalb den inzwischen überholten Satz „Prüfmonitor schrieb keinen config/pruefbericht.md“.

Bericht: 280 Einträge = **199 rot, 55 gelb, 26 grün**, Gesamtstatus rot, **aber** letzter grüner Eintrag „Probeexport im Speicher erfolgreich (mit 55 Export-Warnung(en))“ – der Export funktioniert, der Bericht meldet trotzdem rot.

### B3 – Warum rund 200 rote Befunde zu `data-link` (**kritisch**)

Ursache `core/lib/check.js:307-310`:

```js
if (el.hasAttribute('data-link')) {
  pushKey(el, 'data-link', el.getAttribute('data-link'));   // slug wird als Feld-ID abgelegt
}
```

`pushKey` legt den Wert in `out.keys`; ab Zeile ~625 wird jeder Schlüssel gegen den Bauplan geprüft und bei Nichtfinden gemeldet (`check.js:~636-641`):

```js
if (fieldMap[key]) { usedTop[key] = true; return; }
if (key.indexOf('.') === -1) {
  add('err', 'marking-unknown', 'Markierung „' + key + '“ (' + ref.attr + '): kein Feld im Bauplan „' + type + '“. Erlaubt ohne Bauplan: page.*, site.*, global.*, nav, home.', scan.source);
}
```

Ein `data-link="politik"` ist keine Feld-ID, sondern ein Seiten-Slug (SPEC 7.2) – kann nie im Bauplan stehen, ist also **immer** rot. Nachrechnung der 199: `header.html` 12 `data-link` × 5 Seitentypen = **60**; `footer.html` 7 × 5 = **35**; die in jede Vorlage kopierten Platzhalter (`<header data-partial="header">…12 Links…`, `<footer data-partial="footer">…7 Links…`) 19 × 5 = **95**; echte Seiten-Links (`beitrag` 1, `kategorie` 4, `ueber` 4) = **9** → 60+35+95+9 = 199 ✓.

**Korrektur:**
1. `data-link` nicht in `out.keys` legen, sondern `out.links.push(slug)`; im Schritt „Markierung → Bauplan“ ignorieren (oder `if (ref.attr === 'data-link') return;` vor Zeile ~636).
2. Eigene Prüfung `data-link`: Slug existiert? `published`? (Meldung gelb/rot mit Zielseite; ist dort schon vorhanden: `directives/link.js`). Ohne Seitenwissen im Schema-Check dafür `KBS.pages`/`listPages` nutzen.
3. Gleiches für `data-class` prüfen: der Wert nach `:` (`current`) wird ebenfalls als Schlüssel geführt (`check.js:~313-326`) – harmlos, nur weil `current` in `isBuiltinKey` steht; außerhalb von `data-repeat="nav"` wäre es ein Fehlalarm.

### B4 – Warum werden Partials einmal pro Seitentyp geprüft (**sollte**)

`check.js:~528-536`:

```js
Object.keys(schemas).forEach(function (type) {
  …
  var relevant = scans.filter(function (s) {
    return s.source === tplPath || s.source.indexOf('templates/partials/') === 0;   // ALLE Partials für JEDEN Typ
  });
```

Jede Partial-Datei wird für jeden der 5 Typen gegen dessen Bauplan geprüft und `add(...)` dedupliziert nicht → Befunde ×5 (hier: header 60 = 12×5, footer 35 = 7×5). Zusätzlich scannt `scanTemplate` (`check.js:~239-243`, `querySelectorAll`) auch die **Dummy-Inhalte innerhalb der `data-partial`-Platzhalter** der Vorlagen; beim Rendern verschwinden diese komplett (SPEC 7.2: „Das Platzhalter-Element selbst … verschwindet“) – die Marker darin sind also nie wirksam, werden aber doppelt geprüft (95 der 199).

**Korrektur:**
1. Beim Scannen eines Templates `[data-partial]`-Elemente als **Blätter** behandeln: Marker unterhalb nicht sammeln.
2. Partials je Vorlage nur dann prüfen, wenn die Vorlage sie (transitiv) einbindet (`scan.partials`), nicht pauschal alle.
3. Befunde mit Schlüssel `(code, source, key, attr)` **deduplizieren** und die betroffenen Seitentypen zusammenfassen („in: beitrag, kategorie, …“). Partials sollten nur `page.*`, `site.*`, `global.*`, `home`, `nav` und feste `data-link` verwenden; typspezifische Feld-IDs in Partials sind ein eigener, einmaliger Befund.

### B5 – Echt oder Rauschen? (**sollte**)

Die 55 gelben Export-Warnungen (aus `rendered.warnings`, `export.js:495`):

| Meldung | Anzahl | Wertung |
|---|---|---|
| `data-link="impressum"`/`"datenschutz"`: Zielseite „…“ ist Entwurf und fehlt im Export (`directives/link.js`) | 15 + 15 | **echt** (eine Ursache: zwei Entwürfe), aber 30-fach wiederholt (je veröffentlichte Seite ×2). Bei Wiederholung zusammenfassen. Außerdem bleibt `href="#"` (Dummy aus der Vorlage) als toter Link in `dist/` stehen. |
| `Kein Wert für data-if="bild"` (14), `"beitragsbild"` (9), `"haupt_bild"` (1), `"ueber_bild"` (1) | 25 | **Rauschen**: optionales Bildfeld fehlt im Inhalt (legt der Backend-Speicher bei „kein Bild“ gar nicht an, SPEC 6.1b: „Schlüssel fehlt oder null“) → `lookup` liefert `undefined` → `directives/if.js` warnt trotzdem (`if (value === undefined) warnings.push(...)`). Genau der gewollte Normalfall. |

Rot: alle 199 sind Rauschen (B3/B4). Grün: 17× „Seite … ist gültig“ + 7 Baupläne + je 1 site/global/Probeexport – zu kleinteilig. Das generische `defaultFix` (`check.js:~46-70`) hängt an **jeden** Eintrag ohne eigene Abhilfe den Satz „Befund prüfen und Datei bzw. Markierung korrigieren.“ an, auch an **grüne** (80×) – irreführend.

**Korrektur `data-if`:** nur warnen, wenn der Schlüssel dem Renderer als **unbekannt** gilt. Der Renderer kennt keine Schemas (SPEC 7.2) → entweder `KBS.render.page({…, knownKeys})` mit den Feld-IDs aus dem Bauplan oder die Warnung nur bei Tippfehler-Verdacht (Schlüssel weder im Bauplan noch in `page/global/site`) im Check statt im Renderer ausgeben.

### B6 – Vorschlag gebündelter, lesbarer Bericht (**Schönheit/sollte**)

Gruppiert nach Ursache statt nach Datei; Wiederholungen als Zähler; Grünes nur als Zeile. Beispiel (so sähe dieses Projekt aus):

```markdown
# Prüfbericht – 2026-12-09 19:25 · Status: GELB (Export möglich)

Export (Probe, im Speicher): erfolgreich · 15 Seiten · 2 Entwürfe übersprungen
Geprüft: 17 Seiten · 5 Baupläne · 5 Vorlagen · 2 Partials → keine Fehler

## Fehler (0)
## Hinweise (1)
1. **Link auf Entwurf** – `data-link="impressum"`, `"datenschutz"` zeigen auf Entwürfe; der Link bleibt als `#` stehen.
   Betrifft: Fuß (`templates/partials/footer.html`) → erscheint auf allen 15 Seiten.
   Abhilfe: Seiten veröffentlichen oder Link entfernen.
## Ohne Befund
Baupläne ✓ · Inhalte ✓ · Bilder ✓ · site.json ✓
```

Zusätzlich maschinenlesbar `config/pruefbericht.json` (Code, Ebene, Ort, Zähler, Abhilfe). Fehlerebene nur, wenn der Export **blockiert** wäre; „unbekannter Schlüssel“ = Fehler, „Entwurf als Ziel“ = Hinweis.

---

## C) Export und `dist/`

### C7 – Ordner-Links und Doppelklick (`file://`)

Ausgabe (aus `dist/`): Alle Seiten-Links sind relative Ordnerlinks – `dist/index.html`: `href="politik/"`, `href="ueber-mich/"`, `href="./"`; `dist/politik/index.html`: `href="../"`, `href="../ki/"`, `href="./"`. Per Doppelklick lädt Chrome unter `file://` für Ordner-URLs eine **Verzeichnisliste** statt `index.html` (kein Verzeichnis-Index ohne Server). Auf einem Webserver ist es korrekt (und gewollt, vgl. SPEC 7.3 „immer mit abschließendem `/`“).

Geprüfter Vorschlag: **Export fügt jeder Seite ein Inline-Skript hinzu, das nur unter `file://` `…/`-Links um `index.html` ergänzt.**

Risiken:
- Das Ergebnis enthält ab sofort **Code in jeder Produktionsseite**, der nur für die Entwicklung gebraucht wird; jeder Produktionsfehler (Regex, `<a download>`, Query/Anker `?x#y`, `mailto:`, externe Links, `<base>`, `srcset`) trifft echte Besucher.
- Strenge Content-Security-Policy (`script-src 'self'`, wie in `ki/4-qualitaet.md` als Hardening vorgeschlagen) würde **Inline-Skripte blocken** → man müsste CSP lockern oder `'unsafe-inline'`/Hash pflegen.
- Wirkt erst nach dem Laden (kurzer Moment mit Ordnerlink; klickt man zu früh, Listenansicht); bei deaktiviertem JS wirkungslos.
- Verdeckt echte Fehler: Linkprüfung im Browser zeigt „funktioniert“, obwohl die Produktions-URL anders aufgelöst wird.
- Zusätzlicher Test- und Pflegeaufwand; Zeichen für eine Besonderheit im Export, die in SPEC 8 begründet werden müsste.

Alternativen (Reihenfolge der Empfehlung):
1. **Exportoption „Für lokales Öffnen“** (Checkbox im Export-Dialog, Standard aus): schreibt dasselbe `dist/`, aber hängt **beim Export** `index.html` an Ordnerlinks (nur interne Seitenlinks, nicht Anker/extern). Kein Laufzeitcode, kein Risiko für die Produktion; optional in `dist-lokal/` neben `dist/`, damit nie versehentlich hochgeladen. (Der Renderer kennt `KBS.paths.pageUrl`; eine Variante `pageUrl(…, {indexFile:true})` genügt.)
2. **Hinweis statt Technik:** im Export-Ergebnis „Zum Ansehen `dist/` mit einem lokalen Server öffnen (z. B. `python3 -m http.server`)“ – widerspricht aber „kein Server nötig“.
3. **Vorschau im Backend** (existiert; Links sind dort deaktiviert, SPEC 8a) so erweitern, dass Seitenwechsel in der Vorschau möglich sind – ersetzt den Bedarf, `dist/` von Hand zu öffnen.
4. Immer `index.html` in den Links: funktioniert überall, zerstört aber saubere URLs/Canonicals (`/politik/index.html` statt `/politik/`) – nicht empfohlen.

Hinweis aus dem Projekt: `assets/js/site.js` vergleicht Pfade mit `norm()` (entfernt `index.html`/`/`), sodass „aktive Kategorie-Chip“ mit beiden Varianten funktioniert – bei Option 1 ist das schon abgedeckt.

### C8 – Meldungen eines Exports dieses Projekts

Probeexport (Prüfbericht, vermutlich identisch zum echten Export): **0 Fehler, 55 Warnungen**:
- 30× Link auf Entwurf (impressum 15, datenschutz 15), siehe B5.
- 25× „Kein Wert für data-if=…“ (bild 14, beitragsbild 9, haupt_bild 1, ueber_bild 1).
Das gebündelte Ergebnis wären 2 Hinweise statt 55 Zeilen (Entwurfslinks aus dem Fuß; „optionale Bilder leer“ gar nicht). Weitere Beobachtungen am Ergebnis `dist/`: 15 Seitenordner, `assets/`, `media/` (leer, da keine Inhaltsbilder), `dist/index.html` 18,8 KB; keine Reste von `data-field`/`data-repeat` etc. (nur projekteigene `data-farbe`, `data-textfarbe`, `data-kbs-*`, die der Core bewusst unangetastet lässt, SPEC 7.2); Entwurfs-Links bleiben als `href="#"` stehen (tote Links). Die Export-Meldung im Backend (`app.js:~1155-1190`) hängt alle Warnungen als flache `\n`-Liste an `setStatus` – bei 55 Zeilen unübersichtlich (siehe D10).

---

## D) Backend (Code unter `core/admin/` und `core/lib/fs.js`)

### D9 – Warum öffnete `admin.html` beim ersten Mal ein anderes, zuvor genutztes Projekt? (**kritisch**, Datenverlust-Risiko)

Befund aus dem Code (im Browser **nicht** reproduziert): `core/lib/fs.js:12-14` definiert **eine** feste Ablage:

```js
var IDB_NAME = 'bezugsraum-kbs';
var IDB_STORE = 'handles';
var IDB_KEY = 'projectDir';
```

`pickProject()` schreibt den gewählten Ordner mit `idbSet(handle)` unter diesem Schlüssel (`fs.js:172-176`), `restoreProject()` (`fs.js:186-199`) liest ihn **ohne jede Prüfung**, ob der Ordner zu der gerade geöffneten Datei gehört. `app.js:~1483-1490` ruft `restoreProject()` beim Start; bei `granted` (oder nach „Zugriff erlauben“) geht es mit dem gemerkten Ordner weiter. `pruefen.html:264,280` benutzt dieselbe `KBS.fs` und damit **denselben Schlüssel** → öffnet man `pruefen.html` in Projekt A und danach `admin.html` in Projekt B (oder umgekehrt), übernimmt die zweite Seite den Ordner der ersten.

Ob Chrome alle `file://`-Seiten in **einem** IndexedDB-Ursprung zusammenfasst, ist aus dem Code nicht belegbar; nach üblichem Verhalten (alle `file://`-Dokumente teilen sich einen gemeinsamen, nicht pro Ordner getrennten Speicher) ist das wahrscheinlich und würde das Symptom vollständig erklären. Die angezeigte Meldung „Dieses Projekt ist noch nicht eingerichtet“ (`content.js:425-426`, `assessSetup`) nennt dabei **nicht** den geöffneten Ordner, so dass die Verwechslung unauffällig war. Schreibzugriffe (Speichern, Export, `pruefbericht.md`) gingen bei einem verwechselten Ordner ins **falsche Projekt**.

Vorschlag:
1. **Schlüssel pro Speicherort der Datei:** `IDB_KEY = 'projectDir:' + location.href.replace(/[^/]*$/, '')` (Pfad der Ordners, in dem `admin.html`/`pruefen.html` liegt). Jedes Projekt merkt seinen eigenen Ordner; ein kopiertes/verschobenes Projekt fragt neu.
2. **Plausibilitätsprüfung nach `restoreProject()`:** `handle.name` mit dem Ordnernamen aus `location.pathname` (vorletztes Segment, URL-dekodiert) vergleichen; zusätzlich muss der Ordner `admin.html` und `core/` enthalten (`getFileHandle('admin.html')`). Bei Abweichung **nachfragen**: „Dein Browser hat den Ordner ‚X‘ gemerkt, diese Seite liegt aber in ‚Y‘. [Ordner ‚Y‘ wählen] [Trotzdem ‚X‘ verwenden]“.
3. **Ordnername immer sichtbar** in der Kopfzeile des Backends und in `pruefen.html` (heute nicht sofort erkennbar).
4. Optional: Projektkennung `projectId` (UUID) in `config/site.json`, die `admin.html` beim ersten Speichern prüft; schützt auch gegen kopierte Ordner.
5. Meldung „noch nicht eingerichtet“ um den gewählten Ordnernamen und „falscher Ordner?“ ergänzen.

### D10 – Vorschläge Oberfläche (**Schönheit/sollte**)

Ist-Zustand (Auszug): `styles.css:~280-310` Dreispalten-Grid mit fixen Breiten (`grid-template-columns: var(--sidebar) minmax(360px, 1fr) var(--preview)`), nur `.kbs-pane-head` ist `position: sticky; top: 0` (Kopf der **Formularspalte**, aber nicht der Gesamtseite); `form.js:~424-437` rendert Gruppen als flache Überschrift + Hilfetext (kein Ein-/Ausklappen, keine Navigation); Repeater-Karten sind einklappbar (`.is-collapsed`), Gruppen nicht; Export-Ergebnis geht über `setStatus` (`app.js:~1155-1190`) als Fließtext.

1. **Fixierte Kopfzeile mit Speichern:** Kopf (Seitentitel, Status Entwurf/veröffentlicht, Speichern, Exportieren, „ungespeichert“-Marke) dauerhaft sichtbar bei langen Formularen; Speichern per Cmd/Strg+S existiert bereits (`app.js:~1257`).
2. **In der Breite verschiebbare Spalten:** Trennbalken (Pointer-Drag) zwischen Seitenliste | Formular | Vorschau; Breiten in `localStorage` je Projekt merken; Doppelklick = zurücksetzen. Grid-Variablen (`--sidebar`, `--preview`) existieren schon – nur Setzen per JS nötig.
3. **Bessere Gliederung langer Formulare** (siehe E12, Blog-Seitentyp hat 4 Gruppen, Start 5 mit Listen mit je 8 Unterfeldern): einklappbare Gruppen (`<details>`), Sprungleiste/„Inhaltsverzeichnis“ links im Formular, Zähler „3 Pflichtfelder offen“, Gruppen standardmäßig zu, wenn leer; Listen-Einträge kompakt mit Vorschau (Titel + Thumbnail), nicht alle 8 Felder gleichzeitig offen; Pflichtfelder markiert; Hex-Felder mit Farbmuster daneben (bis es `color` gibt).
4. **Export-Meldungen als einklappbare Zusammenfassung:** Kopfzeile „Export fertig – 15 Seiten · 0 Fehler · 2 Hinweise“, darunter `<details>` je Hinweisgruppe (mit Zähler und betroffenen Seiten); Fehler standardmäßig offen. Dieselbe Gruppierung wie B6 verwenden.
5. **Schalter „Nach dem Speichern automatisch exportieren“** (Standard aus, pro Projekt gemerkt): nach erfolgreichem Speichern Probeexport im Speicher; **nur wenn fehlerfrei** `dist/` schreiben, sonst Meldung und `dist/` unangetastet (entspricht SPEC 8 „erst prüfen, dann schreiben“). Mit Entprellung (z. B. 1,5 s nach letztem Speichern) und Statuszeile „zuletzt exportiert: 19:25“.
6. Kleinigkeiten: Ordnername in der Kopfzeile (siehe D9); „Seite veröffentlichen“-Schalter neben Speichern; Warnung beim Veröffentlichen, wenn verlinkte Seiten Entwurf sind (Befund B5).

---

## E) Der Einrichtungsprozess

### E11 – Wurden Stationen und Haltepunkte eingehalten?

Quelle: `PROJEKT.md` (Verlauf), `config/status.json` (final: `station 5`, `abgeschlossen: true`), Gesprächsverlauf.

| Station / Haltepunkt | Ergebnis | Anmerkung |
|---|---|---|
| 0 Ankommen | eingehalten | Frage für Frage (Zweck, Pflege, Erfahrung, Domain); Ablauf und drei Haltepunkte genannt; `PROJEKT.md`/`status.json` aus Vorlagen angelegt. |
| 1 Verstehen, **Haltepunkt 1** | eingehalten | Bestandsaufnahme und 15 nummerierte Entscheidungen mit Empfehlung; Mensch nahm alle an; Entscheidungen mit Datum im Protokoll. |
| 2 Markieren, **Haltepunkt 2** | eingehalten | Vorschlag je Seitentyp in Alltagssprache; Bestätigung; Aufforderung, `pruefen.html` zu öffnen (kam unmittelbar nach der Bestätigung, nicht „zum Abschluss“, inhaltlich gleichwertig). |
| 3 Bauen | weitgehend eingehalten | Keine Rückfragen **bis auf** Schrift-Download (Download ist laut Sicherheitsregeln der Umgebung zustimmungspflichtig; siehe E12). `status.json.schritt` wurde nur zu 3, 6 und 8 gesetzt, nicht nach **jedem** Schritt (SKILL.md verlangt jeden). Prüfbericht war beim Prüfpunkt nicht vorhanden → Selbstprüfung (laut SKILL.md erlaubt). |
| 4 Ausprobieren, **Haltepunkt 3** | eingehalten | Nutzer öffnete Backend (zuerst falscher Ordner, D9), Qualitätsprüfung nach `ki/4` mit Stufen 1–3 und 10 Punkten; Umsetzung nach Auswahl; Abnahme. |
| 5 Übergeben | eingehalten | `REDAKTION.md`, Export-/Upload-Erklärung, `abgeschlossen: true`. |

Entscheidungsliste: geführt, vollständig (15 Einträge, jeweils Empfehlung + Entscheidung + Datum), Seitentypen und wiederkehrende Teile als Tabellen, „Pflegbare Bereiche“ je Typ, „Offene Punkte“ und „Offene Punkte – Core“ gefüllt.

**Abweichungen / Verstöße gegen `ki/SKILL.md` und `CLAUDE.md`:**
1. **Struktur des Prototyps verändert** (Regel: „Struktur, Klassen und CSS unverändert“; Änderungen vorschlagen): `<article>`→`<a>` bei Karten, Wrapper-`<div data-repeat>` um Beitragsabsätze, innere `<span>` für Datum/Lesezeit, Overlay-Menü **in** `<header>` verschoben, Kopf-`<div onclick>`→`<a>`. Jeweils unter „Entscheidungen“ in `PROJEKT.md` vermerkt, aber nur Teile waren vorher mit dem Menschen abgestimmt.
2. **Design bewusst geändert** (nach Zustimmung): Kommentarbereich und Suche entfernt (Entscheidungen 8, 9).
3. **Neue Vorlage ohne Prototyp-Vorlage:** Seitentyp `unterseite` ist eine Eigengestaltung (nach Stil der Über-mich-Seite); der Seitentyp war bestätigt, das Aussehen wurde nicht vorgelegt (nur in `PROJEKT.md` vermerkt).
4. **Schreiben in `content/` außerhalb Station 3:** In Station 4 wurden vorhandenen Seiten die neuen Felder `adresse`/`haupt_adresse` ergänzt (nur neue, leere Felder; vorhandene Werte unverändert, per JSON laden/ergänzen/speichern). Die Regel erlaubt Erstbefüllung nur in Station 3 und im Änderungsbesuch; hier lief weder noch (Station 4 mit Mensch-Auswahl). Inhaltlich unkritisch, formal Abweichung. Dabei wurde die Datei neu formatiert (Einrückung/Sortierung) – im Test stand `content/pages/start.json` zudem mit einer vom Nutzer im Backend geänderten Beschreibung („…ohne Floskeln, ne?“); sie blieb erhalten.
5. **Unvollständiger Zustand in `PROJEKT.md`:** Der Satz zum fehlenden Prüfbericht (siehe B) ist überholt; `status.json.schritt` nicht nach jedem Schritt.
6. **Stillschweigende technische Entscheidungen** (im Protokoll, aber nicht dem Menschen vorgelegt): Farb-Skript, `::first-letter`-Trick, feste Kategorie-Links, fehlende `data-repeat="nav"`.
7. **Behauptung der KI zum Prüfmonitor** (zweimal „Prüfmonitor hat nie einen Bericht geschrieben“) war zum Zeitpunkt wahr, später falsch (Bericht 19:25). Besser: „noch nicht vorhanden“.

### E12 – Wo `ki/` klarer sein müsste (**sollte**, teils kritisch für Blogs)

1. **Prototyp-Formate.** `ki/2-umwandlung.md` setzt „HTML-Dateien, Stylesheets, Skripte“ voraus. Der Prototyp kam als **Komponentenformat** (`.dc.html`, `<x-dc>`, `{{ … }}`, `<sc-for>`, `<sc-if>`, `<image-slot>`, Zustandsmaschine im `<script type="text/x-dc">`, sechs Ansichten in einer Datei). Fehlende Anleitung: wie man ein solches Format „flach“ in statisches HTML überführt, was mit Runtime-Dateien (`support.js`, `image-slot.js`), `_ds/`, `uploads/` geschieht (hier: ignoriert), und dass ein-Datei-Mehr-Ansichten (`ki/2` §2 nennt nur „Reiter oder Anker“) so zu behandeln sind wie dort beschrieben, aber mit JS-Zustand statt Ankern.
2. **Responsives Verhalten per JavaScript** (`isMobile` setzt `grid-template-columns`/`display` als Inline-Style): keine Aussage, dass daraus **Media-Queries** werden und wie (`!important` gegen Inline-Style). Wurde improvisiert (`assets/css/site.css`).
3. **Blog-Strukturen/Kategorien/Listen.** `ki/2` §5 „Listen erkennen“ kennt nur **eigene** Repeater-Listen (Leistungen, Team, FAQ). Nicht behandelt: Listen, die **aus anderen Seiten** erzeugt werden (Beitragslisten, Kategorien, „Verwandte“, Archiv, Suche), und deren Grenzen im Core (kein `reference`, keine Seitenlisten, kein Datum, keine Mehrfach-Zuordnung). Es fehlt eine Anleitung „Blog/Magazin“: Standard-Seitentypen, Entscheidungsliste „Beitragslisten: von Hand / Übergang mit Adressfeld / auf Core warten“, Muster für Karten-Links (`data-attr="href:adresse"`), und dass Karten als **Link-Elemente** gebaut werden sollten statt als anklickbare `div`.
4. **Wert in Inline-Styles pflegbar machen.** Farben, Hintergrundbilder, Breiten stehen im Prototyp als `style="background:…"`. `data-attr` kann `style` nicht zusammensetzen; `ki/` sagt nichts dazu. Hier: JS-Workaround (`data-farbe` → `el.style.background`) – das gehört entweder in den Core (`data-style`, A2) oder in `ki/` als „bewusst fest lassen oder Skript-Muster“.
5. **Mehrere Wurzelelemente in Partials.** `ki/2` Schritt 3 sagt, `data-partial` stehe „direkt auf dem äußeren Element“; `SPEC 7.2` erlaubt Partials mit mehreren Wurzeln, aber die Vorlage kann nur **ein** Platzhalter-Element tragen. Der Kopf im Prototyp besteht aus `<header>` und einem fixierten Overlay-Menü als Geschwister; Lösung hier: Overlay **in** den Header verschieben. Fehlt: Muster/Entscheidungsregel („Geschwister in einen Platzhalter bringen oder Struktur ändern“).
6. **Dummy-Markierungen in Platzhaltern.** `ki/2` Schritt 3 lässt das Original samt aller `data-link`-Marker im Platzhalter stehen – der Check (B4) wertet sie aus. Entweder Anweisung ändern („Marker im Platzhalter weglassen“) oder Check ändern (Vorschlag B4); beides in `ki/` erwähnen.
7. **Download-Regeln vs. „Keine Rückfragen in Station 3“.** Die Umgebung verlangt Zustimmung vor jedem Download (hier: Schrift). `ki/SKILL.md` Station 3 verbietet Rückfragen, `ki/4` empfiehlt lokale Schriften (Stufe 1). Fehlt: Schriftabruf bereits bei **Haltepunkt 1** (Entscheidungsliste) abfragen: „Darf ich die Schrift X von Y herunterladen (ca. N KB)?“ – dann ist Station 3 unterbrechungsfrei. Außerdem sollte `ki/2` Schritt 1 (Dateien übernehmen) ausdrücklich Schriften abdecken (Prototyp lädt von Google Fonts).
8. **Backend-Gestaltung und -Gliederung.** `ki/3` begrenzt Gruppen auf „etwa sieben Felder“, sagt aber nichts über Repeater mit vielen Unterfeldern (hier 7–8), über Reihenfolge nach Sichtbarkeit bei mehreren gleichartigen Listen, über Hilfetext-Vorlagen für Hex-Farben/Adressen oder über das Ausweichen auf Textfelder für Daten, die es als Typ nicht gibt (Datum, Farbe, Adresse). Vorschlag: Abschnitt „Fehlende Feldtypen – Übergangsmuster“.
9. **Prüfbericht als Qualitätstor.** `ki/SKILL.md` Station 3 sagt, der Monitor schreibe nach jeder Änderung neu; es fehlt, was zu tun ist, wenn er nach z. B. 20 s nichts liefert (hier: Selbstprüfung, später kam ein Bericht mit 199 Fehlalarmen). Ergänzen: „Bericht mit Zeitstempel nach der letzten Änderung abwarten (bis 60 s), bekannte Fehlalarme listen (`data-link` …), im Zweifel Selbstprüfung (Skript) und kurzen Hinweis an den Menschen“.
10. **Entscheidungsliste skaliert schlecht.** Bei großen Prototypen (hier 15 Punkte, 6 Ansichten, Framework-Format) kann der Mensch nicht jede Zeile sinnvoll bewerten; `ki/SKILL.md` erlaubt eine Frage am Ende. Ergänzen: gruppieren (Muss-Entscheidungen / Empfehlungen im Block) und Auswirkungen auf **Design** farbig/ausdrücklich kennzeichnen (hier: Nr. 8, 9, 13).
11. **Statusdatei-Granularität.** `ki/vorlagen/status-erklaerung.md` nennt `schritt` 1–8, SKILL.md verlangt Pflege „nach jedem Schritt“; praktisch umständlich bei Skript-Generierung. Besser: „mindestens nach den Prüfpunkten 1 und 2 und am Ende“.
12. **Zugriffs-/Ordnerhinweise.** `ki/1-system.md` erwähnt `pruefen.html`/`admin.html` und den Ordnerdialog, aber nicht, dass beide den **gleichen** gemerkten Ordner benutzen (D9). Bis zur Core-Korrektur in `start.html`/`REDAKTION.md`: „Beim ersten Öffnen immer ‚Anderen Ordner wählen‘ prüfen.“

### E13 – „Offene Punkte – Core“ aus `PROJEKT.md`

Wörtlich (Abschnitt „Offene Punkte – Core“):

- Sitemap, Open Graph, JSON-LD (Article), Datumsfeld mit `<time>`, Link-/Seitenverweis-Felder (reference) (bis dahin Übergang: Textfeld „Adresse“ je Karte, bei neuen Beiträgen von Hand), Seitenlisten aus Beiträgen, Datumsfeld, Richtext für Beitragstexte, Startseitentitel.

Dazu aus dem Verlauf, aber **nicht** in dieser Liste: Farbtyp/`data-style`; Mehrfach-Kategorien; Navigation mit Dropdown oder mehreren Menüs (Kategorien-Dropdown fest im Partial); Footer-/Kopfmenüs aus Seiten (feste Links); Prüfbericht-/Backend-Befunde aus diesem Bericht; Export „Für lokales Öffnen“.

---

## Für Cursor – umsetzbare Aufgaben (Core und SPEC)

| # | Aufgabe | Dateien | Einstufung |
|---|---|---|---|
| 1 | `data-link` nicht als Feld-Schlüssel prüfen (`out.links` statt `pushKey`); eigene Link-Prüfung (Slug existiert, `published`) | `core/lib/check.js:~307-310`, Block ~625-645 | **kritisch** |
| 2 | Marker unterhalb von `[data-partial]`-Platzhaltern in Vorlagen **nicht** sammeln | `core/lib/check.js:~239-243`, Scan-Schleife | **kritisch** |
| 3 | Partials nur gegen Vorlagen prüfen, die sie einbinden; Befunde nach `(code,source,key)` deduplizieren und Seitentypen zusammenfassen | `core/lib/check.js:~528-536`, `add(...)` | sollte |
| 4 | `data-if`-Warnung nur bei unbekanntem Schlüssel (Schema-Wissen an Renderer geben oder Warnung in den Check verlegen); Entwurfs-Linkwarnung je Ziel nur einmal mit Quellenzahl | `core/lib/directives/if.js`, `directives/link.js`, `export.js:~495` | sollte |
| 5 | `defaultFix` ohne generischen Text für grüne/unbekannte Codes; Bericht gruppiert + `pruefbericht.json` (Format B6) | `core/lib/check.js:~46-118` | sollte |
| 6 | Link auf Entwurf: konfigurierbares Verhalten (Element entfernen / `href` entfernen statt `#` stehen lassen); Backend warnt beim Veröffentlichen | `directives/link.js`, `core/admin/app.js` | sollte |
| 7 | **Ordner-Handle pro Speicherort** (`IDB_KEY` aus `location.href`), Plausibilitätsprüfung (`handle.name`, `admin.html`), Nachfrage bei Abweichung, Ordnername in Kopfzeile von `admin.html` und `pruefen.html`, Meldung „noch nicht eingerichtet“ mit Ordnername | `core/lib/fs.js:12-14, 166-200`, `core/admin/app.js:~1470-1530`, `core/lib/content.js:~425`, `pruefen.html:~264,280` | **kritisch** |
| 8 | **Feldtypen** `date`, `reference` (mit `multiple`), `color`, `select`, `link`; Formular-Komponenten (Datumswähler, Seitenauswahl, Farbfeld), Validatoren, Export-Prüfung (Referenz auf veröffentlichte Seite) | SPEC 5.4/6, `core/admin/fieldtypes/`, `core/lib/validators.js`, `content.js` | **kritisch** (Blog) |
| 9 | **Seitenlisten**: `data-repeat="pages"` mit `data-type`, `data-where` (`=`,`!=`,`~=`), `data-sort`, `data-limit`, `data-offset`, `data-exclude="self"`, Ausgabe-Kontext (Felder flach + `title/slug/url/description/current`), `page.*`/`global.*` im Repeater erreichbar, `pages.count`; Backend-Vorschau und `check.js` unterstützen | SPEC 7.2/7.3, `core/lib/directives/repeat.js`, `render.js`, `check.js` | **kritisch** (Blog) |
| 10 | Werte über Referenz (`kategorie.title`, `kategorie.url`, `kategorie.farbe`), Mehrfachreferenz als durchlaufbare Liste | `core/lib/render.js` (Lookup), SPEC 7.3 | **kritisch** (Blog) |
| 11 | Direktive `data-style` (Stil-Eigenschaft aus Wert, Farb-Whitelist) und `data-format` für `date` (`d. MMM yyyy`, Sprache aus `site.language`) | `core/lib/directives/`, SPEC 7.2 | sollte |
| 12 | Export: Option „Für lokales Öffnen“ (Ordnerlinks → `…/index.html`), kein Laufzeitskript in Produktionsseiten | `core/lib/export.js`, `core/lib/paths.js` (`pageUrl`), `core/admin/app.js` | sollte |
| 13 | Export-Meldungen gruppiert/einklappbar (Zähler, `<details>`), Fehler offen | `core/admin/app.js:~1155-1190`, `shell.js`, `styles.css` | sollte |
| 14 | Auto-Export-Schalter „nach Speichern, nur ohne Fehler“, entprellt, pro Projekt gemerkt | `core/admin/app.js`, `core/lib/export.js` | Schönheit |
| 15 | Backend-Layout: fixierte Gesamt-Kopfzeile, verschiebbare Spalten (Breiten in `localStorage`), einklappbare Gruppen + Sprungleiste, kompakte Listeneinträge, Farbmuster neben Hex | `core/admin/styles.css:~280-310`, `form.js:~424-437`, `shell.js` | Schönheit/sollte |
| 16 | Monitor: Bericht auch nach Änderungen durch die KI zuverlässig neu schreiben; Zeitstempel/Aktualität im Dateikopf; Ursache untersuchen, warum bis ~25 min kein Bericht entstand | `pruefen.html`, `check.js` (`projectFingerprint`) | sollte |
| 17 | SPEC: Dokumentierte Erwartung an `data-partial`-Platzhalter (Inhalt wird nicht ausgewertet); optional Partials mit mehreren Wurzeln im Platzhalter abbildbar (z. B. `data-partial="header" data-partial-siblings="2"`) | SPEC 7.2 | sollte |
| 18 | Startseitentitel (`seoTitle`/`homeTitle` in `site.json` oder Seitenfeld), Sitemap, Open Graph, JSON-LD | SPEC 7.4, 8 | sollte |
| 19 | Optional: Validierung „Textfeld, das wie Adresse genutzt wird“ → `reference` wäre die saubere Lösung (Aufgabe 8); bis dahin Prüfung im Check, ob `data-attr="href:…"`-Ziele existieren (Slug aus `adresse`) | `core/lib/check.js`, `export.js` | sollte |

## Für die KI-Anleitung – konkrete Ergänzungen (`ki/`)

1. **`ki/2-umwandlung.md` neuer Abschnitt „Prototyp in Komponentenformat / Framework / Zustandsmaschine“** (Station 1): erkennen (`.dc.html`, `<x-dc>`, `sc-for`, `{{ }}`, Zustand im Skript), flach in statisches HTML überführen, Runtime-Dateien/`_ds/`/`uploads/` ausdrücklich ignorieren und melden, Ansichten = Seitentypen, JS-Zustände = Entscheidungsliste.
2. **Abschnitt „Responsives Verhalten aus JavaScript“:** Media-Queries mit `!important` gegen Inline-Styles, Breakpoint aus dem Skript übernehmen, kleine Menü-Skripte (Klasse `is-open`).
3. **Abschnitt „Blog / Magazin“:** Standard-Seitentypen (Start, Beitrag, Kategorie, Über mich, Unterseite), Entscheidungsvorlage „Beitragslisten“ (von Hand / Übergang mit Textfeld `adresse` + `data-attr="href:adresse"` / auf Core warten), Karten als `<a>`, Kategorie als Text + Farbe (bis `reference`), Datum als Text (bis `date`), Warnung vor Doppelpflege. Hinweis auf Grenzen: neue Beiträge erscheinen nicht automatisch in Listen.
4. **Abschnitt „Werte in Inline-Styles“:** Entscheidungsbaum (fest lassen / Textfeld + `data-attr` auf `data-*` und Skript / auf Core `data-style` warten), mit Hinweis, dass Fallback ohne JavaScript eine Dummy-Farbe ist.
5. **`ki/2` Schritt 3 (Partials):** Marker im Platzhalter-Dummy weglassen oder ausdrücklich erlauben (je nach Core-Entscheidung); Regel für Kopf/Fuß mit Geschwister-Elementen (Overlay in `<header>` verschieben oder in separaten Partial auslagern).
6. **`ki/2` Schritt 1 und `ki/SKILL.md` Station 1:** Schriften/Downloads **früh** abfragen (Haltepunkt 1: „Darf ich ‚Urbanist‘ von Google Fonts herunterladen, ca. 45 KB?“), damit Station 3 ohne Unterbrechung läuft.
7. **`ki/3-redaktion.md` Abschnitt „Fehlende Feldtypen – Übergangsmuster“:** Datum (`text` mit Beispiel), Farbe (`text` Hex + Beispiel + Hilfetext), Adresse (`text` mit Muster `slug/`), Auswahl (Text + Hinweis). Außerdem Empfehlung zu Repeater-Größe (≤ 7 Unterfelder) und Gruppenaufteilung bei vielen Listen.
8. **`ki/SKILL.md` Station 3:** Verfahren beim Prüfbericht präzisieren (Wartezeit, Aktualität, bekannte Fehlalarme dokumentieren, Selbstprüfskript anbieten) und Klarstellung, dass **Notiz in `PROJEKT.md` „Prüfbericht noch nicht vorhanden“** zu schreiben ist, nicht „nie“.
9. **`ki/SKILL.md` Harte Regeln:** Präzisieren, ob ergänzende Felder in **bestehenden** Seiten in Station 4 erlaubt sind (Regel „In `content/` nur Station 3 / Änderungsbesuch“); Vorschlag: „Neue, leere Felder in bestehenden Seiten dürfen nach Zustimmung auch in Station 4 befüllt werden“.
10. **`ki/SKILL.md` Station 1:** Entscheidungsliste bei > 10 Punkten gruppieren und **Designänderungen** gesondert kennzeichnen; `unterseite`-Eigengestaltung vorab zeigen.
11. **`ki/4-qualitaet.md`:** Punkt „Links, die ins Leere laufen (Entwurf als Ziel)“ in Stufe 1; „Kontrast `#9a9a9a` auf Weiß“ als häufiger Design-Befund mit Standardvorschlag `#767676`; „Karten als Links“ und „Symbol-Knöpfe ohne Namen“ als Standardpunkte; Hinweis auf `file://`-Verhalten beim lokalen Prüfen von `dist/` (Ordnerlinks → Liste), solange Core-Option fehlt.
12. **`ki/1-system.md` / `start.html` / `REDAKTION.md`-Vorlage:** Hinweis, dass `admin.html` und `pruefen.html` sich den gemerkten Ordner teilen; beim Start Ordnernamen prüfen (Verweis auf D9); Hinweis, `dist/` lokal nur mit „Für lokales Öffnen“-Export oder per Server anzusehen.
13. **Beispiel-Lauf/Regressions-Testfall:** Dieses Projekt (Blog, Komponentenformat, 15 Seiten, 199 Fehlalarme) als Testfall im Entwicklungs-Repository ablegen, damit die Korrekturen B3/B4 messbar werden (Erwartung nach Fix: 0 rot, 1 gelb).
