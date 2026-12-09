# Review ki/ gegen SPEC v0.17 und Code (Paket 3) – review-ki-v4

Stand: 2026-12-09 · geprüft: `SPEC.md` (v0.17), alle Dateien in `ki/`, besonders `ki/5-listen-und-verweise.md`;
Code: `core/lib/directives/*`, `render.js`, `pages.js`, `validators.js`, `check.js`, `export.js`.
Am Projekt wurde nichts geändert; diese Datei ist das einzige Ergebnis.

## 1. Kurzfassung

- Die **Kernbeispiele aus `ki/5` funktionieren** und liefern, was das Dokument verspricht: Startseitenliste, Kategorieseite mit Zähler, verwandte Beiträge, `data-style`-Variable, `data-format`, Punktnotation in Listeneinträgen. Die JSON-Baupläne aus `ki/5` sind schema-gültig.
- **Zwei kritische Abweichungen:** Der Feldtyp `link` lässt sich in keiner Vorlage ausgeben, und das in `ki/5` verlangte „Ausblenden einer leeren Liste nach SPEC 7.2“ funktioniert nicht – `data-if` auf dem Listenelement entfernt die Liste immer.
- Daneben: sieben „sollte“-Punkte (Beispielvorlagen verletzen die eigene Regel „optionales Feld braucht `data-if`“, Draft-Kategorie lässt eine leere Marke stehen, nicht existierende ODER-Filter, Liste-in-Liste falsch beschrieben, Terminlisten-Grenzen, …) und einige Schönheitsfehler.
- Außerdem Beobachtungen zum **Core**, die die KI-Einrichtung stören (rote Falschmeldung von `pruefen.html` bei `data-repeat="kategorien"`, wörtliche Werte in `data-where`), siehe Abschnitt 5.

## 2. Testaufbau

Headless-Chrome (CDP, `file://`), `tests/fake-handle.js` + echtes `fs.js`, **Export im Speicher** mit allen Core-Skripten. Projekt:

| Seite | Typ | Inhalt |
|---|---|---|
| `politik` | kategorie | Farbe `#2F5FFF` |
| `ki` | kategorie | Farbe `#E4572E` |
| `start` | start | Liste `data-repeat="pages"` (hier `data-limit="3"`, um das Limit sichtbar zu machen; `ki/5` nennt 4) |
| `b1` „Eins“ | beitrag | 2026-11-09, Haupt `politik`, weitere `[politik, ki]` |
| `b2` „Zwei“ | beitrag | 2026-10-01, Haupt `politik`, weitere `[politik]` |
| `b3` „Drei“ | beitrag | 2026-11-20, Haupt `ki`, weitere `[ki]` |
| `b4` „Vier“ | beitrag | 2026-09-05, Haupt `ki`, weitere `[ki, politik]` |

Bauplan-JSON von Beitrag und Kategorie **wörtlich aus `ki/5`** geparst; die drei HTML-Beispiele (Neueste Beiträge, Kategorieseite, Verwandte Beiträge) **unverändert** übernommen. Zusätzlich ein Lauf mit Randfällen (Entwurfs-Kategorie, `link`-Feld, leere Liste, Liste in Liste, `data-repeat="kategorien"`, `data-format`-Muster, wörtliches `data-where`) und `KBS.check.runProject` (Logik von `pruefen.html`). Testdateien liegen außerhalb des Projekts im Scratchpad der Sitzung (`/private/tmp/claude-501/s/654925932128/scratchpad/`).

### Ergebnis der Beispiele aus `ki/5`

| Beispiel | Erwartet laut Dokument | Ergebnis |
|---|---|---|
| Startseite, sort `-datum`, limit | neueste zuerst, Dummy-Karte weg | ✓ Drei (20.11.), Eins (09.11.), Zwei (01.10.); Dummy entfernt; Begleit-Attribute entfernt |
| `data-style="--kat-farbe:hauptkategorie.farbe"` | CSS-Variable je Karte | ✓ `style="--kat-farbe: #E4572E;"` bzw. `#2F5FFF` |
| `data-field="hauptkategorie.title"` in Karte | Name der Hauptkategorie | ✓ „KI“ / „Politik“ |
| `data-format="d. MMMM yyyy"` + `data-attr="datetime:datum"` | „9. November 2026“ / `datetime="2026-11-09"` | ✓ |
| `data-attr="href:url"` | Seiten-URL, relativ zur Ausgabeseite | ✓ `drei/` auf der Startseite, `../drei/` auf Kategorieseiten |
| Kategorieseite `kategorien~=page.id` | Beiträge der Kategorie | ✓ Politik: Eins, Zwei, Vier · KI: Drei, Eins, Vier |
| `data-count="pages" … data-where="kategorien~=page.id"` | Anzahl wie die Liste | ✓ 3 / 3 (Zähler ignoriert `limit`, wie in SPEC 7.2) |
| Verwandte Beiträge `hauptkategorie=page.hauptkategorie` + `exclude="self"` + limit | gleiche Hauptkategorie ohne den Beitrag | ✓ Eins → Zwei; Drei → Vier |
| „Hauptkategorie zusätzlich unter Weitere Kategorien wählen“ | Beitrag erscheint auf der Hauptkategorie-Seite | ✓ (nach Code: `~=` prüft nur das Feld `kategorien`) |
| Bauplan-JSON | gültig | ✓ `schema-ok` für beide |

Ebenfalls bestätigt: Punktnotation eine Ebene, auch in Listen-Einträgen; `date`/`reference`/`color` samt Optionen (`required`, `targetType`, `multiple`); `data-format`: `d. MMM yyyy` → „9. Nov 2026“, `dd.MM.yy` → „09.11.26“, unbekanntes Muster (`EEEE, d. MMMM`) → ISO + Warnung (wie SPEC); `data-style` direkt mit `background`/`color` (siehe S5); `data-where` mit `!=`; `data-exclude="self"`; `data-count` vor `limit`; `select`-Optionen als String-Liste; Entwurfs-Kategorie nicht blockierend (Probeexport ok, gebündelte Warnung).

---

## 3. Abweichungen

Einstufung: **K** kritisch (Anweisung führt zu kaputtem Ergebnis oder widerspricht Code/SPEC so, dass die KI Falsches baut) · **S** sollte (korrigieren, sonst Irrwege oder gelbe Berichte) · **N** Schönheit.

### Kritisch

#### K1 – Feldtyp `link` lässt sich in Vorlagen nicht ausgeben
**Fundstellen:** `ki/5-listen-und-verweise.md:105` (Tabelle „Weitere neue Feldtypen“, „Knopf oder Link … Ziel ist eine Seite **oder** eine Adresse“); `ki/2-umwandlung.md:151` („pflegbarer Link (Feldtyp `link`) | siehe `SPEC.md` 7.3“); `ki/3-redaktion.md:42`; `ki/1-system.md:59, 82` (listet `link` als pflegbar/plan­bar).

**Was falsch ist:** Der Feldtyp existiert (Backend, Validator), aber es gibt keine Schreibweise, ihn zu rendern. `SPEC.md` 7.3 enthält – anders als `ki/2` behauptet – nichts dazu; 7.2 („Sichere URLs“) beschreibt nur die Semantik („`page` → interne Seiten-URL; `url` → sichere URL“), nicht die Markierung. Test mit `mehr = { "page": "ki", "label": "Zur KI", "newTab": true }` bzw. `{ "url": "https://x.de/?a=1", "label": "Extern" }`:

| Vorlage | Ausgabe |
|---|---|
| `data-attr="href:mehr"` | `href="../[object Object]"` (Export-Warnung „Verweis auf Seite „[object Object]““) |
| `data-attr="href:mehr.url"`, `data-attr="href:mehr.page"` | Attribut fehlt, Warnung „Kein Wert …“ |
| `data-field="mehr.label"` | leer, Warnung „Kein Wert …“ |

Grund: `render.js` `resolveReferenceProp` löst Punktnotation nur für **String-IDs** auf, nicht für Objektwerte. `pruefen.html` bleibt dabei **grün** bzw. nennt nur „kein Wert“-Warnungen, weil `check.js` Punktnotation über `link` ausdrücklich erlaubt (`dot-not-ref` überspringt `link`).

**Korrekt (heute):** In `ki/` darf `link` nicht als in Vorlagen nutzbar dargestellt werden. Bis der Core es kann: in `ki/2:151` und `ki/5:105` „noch nicht in Vorlagen ausgebbar – nicht verwenden; in `PROJEKT.md` unter „Offene Punkte – Core“ vermerken“. Tragfähige Ersatzwege: interner Knopf → `reference` mit `data-attr="href:ziel.url"` (getestet, funktioniert) oder fester Link mit `data-link="<slug>"`; externer Knopf → `text`-Feld mit Adresse und `data-attr="href:feld"` (läuft durch die sichere-URL-Prüfung). Alternativ Core nachziehen (z. B. `mehr.url`/`mehr.label` für `link`-Objekte) und SPEC 7.3 ergänzen; dann in `ki/` genau diese Schreibweise nennen.

#### K2 – Ausblenden leerer Listen: Verweis auf SPEC 7.2 führt zu einer Liste, die immer verschwindet
**Fundstelle:** `ki/5-listen-und-verweise.md:131` („Wie eine **leere** Liste samt Überschrift ausgeblendet wird, steht in `SPEC.md` 7.2 – richte dich genau danach.“)

**Was falsch ist:** SPEC 7.2 sagt nur: „Leere Liste: mit `data-if` auf demselben Element ausblendbar.“ – ohne Schlüssel und ohne Beispiel. Im Code gibt es keinen Schlüssel, der das leistet. Test mit `<div data-if="pages" data-repeat="pages" data-type="…">`:

- Typ ohne Treffer (`termin`): Element entfernt ✓ (gewollt)
- Typ **mit** Treffern (`beitrag`, `limit="1"`): Element **ebenfalls entfernt** ✗

Ursache: `data-if="pages"` wird über `lookup("pages")` aufgelöst → `undefined` → „leer“ → immer entfernt. Phasenreihenfolge (Repeat vor `data-if`) ändert daran nichts. Es gibt keinen Test dafür (`grep` in `tests/`, `beispiel-blog-2/`: nirgends). Ohne Ausblenden bleibt bei leerem Ergebnis ein leerer Container samt Überschrift (z. B. `<div class="verwandt">\n</div>` bei einem Beitrag ohne Verwandte).

**Korrekt (heute):** Entweder Core-Funktion bauen (z. B. `data-if` am Repeat-Element wertet die Trefferzahl aus) und dann **die tatsächliche Schreibweise in SPEC 7.2 und `ki/5`** festschreiben – oder `ki/5:131` ehrlich fassen: „Eine leere Liste lässt sich derzeit nicht samt Überschrift ausblenden; Überschrift deshalb nur dort setzen, wo die Liste nie leer ist (z. B. Startseite), oder als offenen Punkt vermerken.“ `data-if="pages"` darf nirgends empfohlen werden. Dieselbe Lücke betrifft SPEC 7.2 selbst.

---

### Sollte

#### S1 – Beispielkarten verletzen die eigene Regel „optionales Feld braucht `data-if`“
**Fundstellen:** `ki/5:118–125` (Karte) vs. `ki/3-redaktion.md:87` und `ki/2-umwandlung.md:155`.

**Was falsch ist:** `auszug` ist im Bauplan (`ki/5:65`) **nicht** `required`, die Karte setzt aber `<p data-field="auszug">` ohne `data-if`. `pruefen.html` meldet daraufhin gelb „Optionales Feld „auszug“ ohne data-if“ – nach `SKILL.md` muss jeder gelbe Befund behoben oder begründet werden. Dasselbe gilt für `bild`, sobald die Karte es zeigt.

**Korrekt:** `<p data-if="auszug" data-field="auszug">Kurztext …</p>` (Muster wie `beispiel-blog-2/templates/start.html`).

#### S2 – Entwurfs-Kategorie: „nur ohne Kategorie-Marke“ stimmt nur mit zusätzlichem `data-if`
**Fundstellen:** `ki/5:180` („Beiträge darin werden trotzdem veröffentlicht, nur ohne Kategorie-Marke“), Karte `ki/5:120`.

**Was falsch ist:** Test (Beitrag mit `hauptkategorie` = Entwurfs-Kategorie): Export ok, aber die Karte enthält `<span class="karte-kategorie"></span>` – eine **leere Marke** (sichtbar, wenn die Klasse Polster/Hintergrund hat) und die Variable `--kat-farbe` fehlt. Dazu gelbe Meldungen: „Verweisziel … ist Entwurf“, „Kein Wert für data-field="hauptkategorie.title"“, „Kein Wert für data-style-Schlüssel „hauptkategorie.farbe““.

**Korrekt:** Karte `<span class="karte-kategorie" data-if="hauptkategorie.title" data-field="hauptkategorie.title">` (getestet, funktioniert); im Redaktionsabschnitt erwähnen, dass das Backend am Beitrag eine Warnung zeigt. `ki/5:180` entsprechend präzisieren.

#### S3 – „Filter über beide Felder, wenn die SPEC das erlaubt“ – sie erlaubt es nicht
**Fundstelle:** `ki/5:146`.

**Was falsch ist:** `data-where` kennt genau **einen** Ausdruck (`feld OP wert`). Kein ODER, kein `;`/`,`-Verbund (Code: `matchWhere` mit einer Regex; Rest wird als Schlüssel behandelt und findet nichts → leere Liste).

**Korrekt:** Satz streichen und festlegen: „Die Hauptkategorie wird zusätzlich in „Weitere Kategorien“ gewählt (Regel im Hilfetext festhalten).“ – Das ist die einzige funktionierende Variante; so ist sie auch getestet.

#### S4 – „Listen in Listen sind laut SPEC eingeschränkt“ – SPEC sagt „nicht erlaubt“, der Code warnt
**Fundstellen:** `ki/5:174` (Stolperfallen), `ki/1-system.md:83`, `ki/2-umwandlung.md` (Abschnitt 9).

**Was falsch ist:** SPEC 7.2: „verschachtelte Repeater sind in v1 nicht erlaubt“ (Warnung). Test: `data-repeat="kategorien"` innerhalb einer `pages`-Karte erzeugt die Warnung „verschachtelte Repeater sind in v1 nicht erlaubt“ **und rendert trotzdem** (Ergebnis nicht verlässlich). „Eingeschränkt“ lädt zum Ausprobieren ein.

**Korrekt:** „Listen in Listen sind nicht möglich (SPEC 7.2: verschachtelte Repeater nicht erlaubt) – erzeugt eine Warnung im Export und im Prüfbericht.“ Dazu das Gegenstück ergänzen, das in `ki/5` fehlt (siehe S6): alle Kategorien als Chips gehören auf die **Beitragsseite** (nicht in die Karte).

#### S5 – `data-style` direkt mit `background`/`color`: wird als Designänderung dargestellt, ist es nicht
**Fundstellen:** `ki/5:132`; `ki/2-umwandlung.md:74–77`.

**Was falsch ist:** Beide Stellen kennen nur den Umweg über eine CSS-Variable und eine eigene CSS-Regel („kleine Designänderung → Entscheidungsliste“). SPEC 7.2 erlaubt aber `background`, `background-color`, `color`, `border-color` direkt. Test: `<a style="padding:4px;background:#000" data-style="background:hauptkategorie.farbe;color:hauptkategorie.farbe">` → `style="padding: 4px; background: rgb(47, 95, 255); color: …"`. Der Prototyp-Stil bleibt, nur der Farbwert wird ersetzt – keine Strukturänderung, keine Designentscheidung nötig.

**Korrekt:** Zwei Varianten nennen: (a) Farbe steht inline im Prototyp → `data-style="background:hauptkategorie.farbe"` direkt am selben Element, Klassen/CSS bleiben; (b) Farbe wird an mehreren Stellen oder in CSS benutzt → CSS-Variable `--kat-farbe`. Ungültige Werte (`url()`, Farbnamen) werden verworfen – Farben nur als Hex/`rgb()`/`hsl()`.

#### S6 – Fehlendes Rezept: Mehrfach-Verweis ausgeben (`data-repeat="kategorien"`), und `pruefen.html` meldet dafür rot
**Fundstellen:** `ki/5:30, 174` (Entscheidung „mehrere Kategorien“, „alle Kategorien auf der Beitragsseite“) – ohne Beispiel.

**Was fehlt/falsch ist:** SPEC 7.2 definiert `data-repeat="<feldid>"` auf einer Mehrfach-`reference`. Getestet funktioniert:

```html
<ul class="chips" data-repeat="kategorien">
  <li data-style="--kat-farbe:farbe"><a href="#" data-attr="href:url" data-field="title">Politik</a></li>
  <li>…Dummy…</li>
</ul>
```

→ ein `<li>` je veröffentlichter Kategorie, Entwürfe entfallen mit Warnung. **Aber:** `check.js` meldet für `title`, `url`, `farbe` **rot** „kein Feld im Bauplan „beitrag““ (siehe Abschnitt 5, C1). Die KI, die nach SPEC baut, läuft also in einen roten Bericht, den `ki/` nicht erklärt.

**Korrekt:** Rezept in `ki/5` (Station 3) aufnehmen; bis `check.js` korrigiert ist, Hinweis: „`pruefen.html` meldet hier fälschlich rot → nicht umbauen, in `PROJEKT.md` unter „Offene Punkte – Core“ vermerken.“

#### S7 – Beispiele verwenden Felder des Baupläne nicht → gelbe „nicht verwendet“-Meldungen; Schema-Hilfetexte versprechen mehr als die Vorlagen zeigen
**Fundstellen:** `ki/5:67` (`bild`), `ki/5:88–90` (`farbe`: „Farbe der Kategorie-Marke auf Karten und **Kopf der Kategorieseite**“; `einleitung`), Kategorieseite `ki/5:136–144`.

**Was falsch ist:** Folgt man den Beispielen wörtlich, kommen `bild` (Beitrag), `einleitung` und – auf der Kategorie-Vorlage selbst – `farbe` in keiner Vorlage seines Seitentyps vor. Ergebnis im Bericht: `field-unused` für `bild`, `einleitung`, `farbe` (und `datum`/`hauptkategorie`/`kategorien`, solange `beitrag.html` sie nicht selbst zeigt). Cross-Seiten-Nutzung (z. B. `hauptkategorie.farbe` in der Startseite) zählt `check.js` nicht als Verwendung des Felds `farbe` (Fehlalarm, siehe Abschnitt 5, C2). Außerdem fehlt die Beitragsseite als Beispiel ganz.

**Korrekt:** Kategorieseite ergänzen: `<p data-if="einleitung" data-field="einleitung">`, Kopf mit `data-style="--kat-farbe:farbe"` (oder die Hilfetexte kürzen); kurzer Beitragsseiten-Ausschnitt mit `datum`, `hauptkategorie.title`, `bild` (`data-if`), `auszug`; und einen Satz: „`field-unused` für ein Farbfeld, das nur über `hauptkategorie.farbe` gelesen wird, ist ein bekannter Fehlalarm → in `PROJEKT.md`.“

#### S8 – Grenzen für „Termine“ nicht genannt (Titel und Intro versprechen Terminübersichten)
**Fundstellen:** `ki/5:1` (Titel), `ki/5:3` („Terminübersichten“), `ki/5:101` (`date`).

**Was fehlt:** Belegt per Code/Test: `date` kennt **keine Uhrzeit**; `data-format` kennt **keinen Wochentag** und keine Zeit (`EEEE, d. MMMM` → ISO + Warnung); `data-where` kennt nur `=`, `!=`, `~=` – **„nur kommende Termine“** (Datum ≥ heute) ist nicht ausdrückbar; kein „bis“-Datum außer als zweites `date`-Feld. Das gehört in Station 1 auf die Entscheidungsliste.

**Korrekt:** Abschnitt „Grenzen bei Terminen“: Uhrzeit/Wochentag als `text`-Feld (z. B. „Sa, 19:30 Uhr“), Vergangenes nicht automatisch ausblenden (Redaktion entwirft/veröffentlicht), Sortierung nach `date` bleibt möglich.

---

### Schönheit

- **N1 – `ki/2-umwandlung.md:92`** (Reservierte Namen prüfen) nennt nur neun Direktiven. Es fehlen `data-style`, `data-format`, `data-count` und die Begleit-Attribute `data-type`, `data-where`, `data-sort`, `data-limit`, `data-offset`, `data-exclude` (SPEC 7.2, „Reservierte Namen“). Gerade `data-type`/`data-sort`/`data-limit` kommen in Prototypen mit Filter- und Sortier-Skripten oft vor.
- **N2 – `ki/5:130`** „dazu `title`, `url`, `slug`, `description`“: SPEC 7.2/7.3 nennt zusätzlich `id` und `current` (`current` = `"page"` bei der aktuellen Seite; nützlich für „aktuell“-Markierung in Listen via `data-class`).
- **N3 – `ki/2-umwandlung.md:158`** „Innerhalb gelten nur die IDs der Unterfelder …“: Für `data-repeat="pages"` und `data-repeat="<Mehrfachverweis>"` sind es die Felder der **verwiesenen Seite** plus `title`/`url`/`slug`/`description`/`id`/`current`, jeweils mit einer Ebene Punktnotation. Ein Satz dazu im Abschnitt „Erweiterbare Liste“ verhindert Verwechslung mit `repeater`.
- **N4 – `ki/5:123`/`ki/2:146`**: Das Format `d. MMMM yyyy` ist korrekt; sinnvoll ist ein Verweis auf die vollständige Platzhalterliste (`d dd M MM MMM MMMM yy yyyy`, SPEC 7.2) und das Verhalten bei unbekanntem Muster (ISO + Warnung), damit die KI nicht `EEEE`/`HH:mm` versucht.
- **N5 – `ki/5:174`** (Stolperfalle „Verweis über Slug“ u. a.) wäre mit der Zeile „`data-where` vergleicht gegen Werte der Seite (`page.id`, `page.hauptkategorie`), nicht gegen Text“ ergänzbar (siehe Abschnitt 5, C3).
- **N6 – `ki/5:181`** „das Backend warnt davor“: korrekt (SPEC 8a „Löschwarnung“, Papierkorb statt Löschen). Ergänzend: Gelöschte Kategorien fehlen danach als Verweisziel; ein veröffentlichter Beitrag mit fehlendem Ziel **blockiert den Export** (SPEC 8, Punkt 7) – das ist nicht dasselbe wie „Entwurf“ (nur Warnung).

---

## 4. Geprüft ohne Abweichung

- Reihenfolge `date` → ISO `YYYY-MM-DD` und Speichern von IDs (nie Slugs): `ki/5:160–161, 173` ✓ (SPEC 5.4, 6.1b).
- `reference`: `targetType` Pflicht, `multiple`, `max` ✓; `select.options` beide Formen ✓ (`ki/5:104` nennt nur `options`; Details stehen in SPEC 5.4); `color` Hex 3/6 Stellen ✓.
- Zähler `data-count`: dieselbe Abfrage wie die Liste, **vor** `limit`/`offset` ✓ (`ki/5:138`).
- Entscheidungsliste Station 1 (`ki/5:28–33`): „Der Core kennt keine Seitenzählung“ ✓ (nur `limit`/`offset`, kein Blättern); Verwandte-Regel entspricht dem getesteten Beispiel ✓.
- Redaktionsabschnitt `ki/5:176–181`: „Neue Beiträge erscheinen automatisch“, „Reihenfolge = Erscheinungsdatum“ ✓ (bei gleichem Datum bleibt die Reihenfolge der Dateiliste – nicht garantiert).
- `ki/SKILL.md` verweist korrekt auf `ki/5` (Station 1–3); `ki/1-system.md:92` („Verweis speichert die **ID**, Punktnotation `hauptkategorie.title`“) ✓.

## 5. Beobachtungen zum Core (außerhalb von `ki/`, aber für die KI-Einrichtung relevant)

- **C1 – `check.js`: Falschalarm rot bei `data-repeat="<Mehrfachverweis>"`.** Felder in der Liste (`title`, `url`, `farbe`) werden gegen den Bauplan der **aktuellen** Seite geprüft: „Markierung „title“ (data-field): kein Feld im Bauplan „beitrag““. SPEC 7.2 nennt diese Schreibweise ausdrücklich. (Dieselbe Prüfung überspringt `data-repeat="pages"` korrekt.) → eigener Testfall in `tests/check-test.html`.
- **C2 – `check.js`: `field-unused`-Fehlalarm** für Felder, die nur über Punktnotation einer anderen Vorlage gelesen werden (`farbe` über `hauptkategorie.farbe`) bzw. nur in `data-where`/`page.<feld>` stehen (`hauptkategorie`).
- **C3 – `data-where` mit wörtlichem Wert** (`data-where="hauptkategorie=politik"`) liefert **still** eine leere Liste (rechte Seite wird nur als Schlüssel nachgeschlagen, `lookup("politik")` → `undefined`). SPEC 7.2 sagt dazu nichts; weder Warnung noch Fehler. Für „feste Rubrik auf der Startseite“ (häufig in Prototypen) bräuchte es Literale oder wenigstens eine Warnung.
- **C4 – `link`:** siehe K1 (Core + SPEC 7.3 ergänzen).
- **C5 – leere Liste ausblenden:** siehe K2 (Core + SPEC 7.2 präzisieren).
- **C6 – `data-repeat` innerhalb einer Liste:** rendert trotz „nicht erlaubt“ (nur Warnung). Entweder konsequent abweisen oder SPEC auf „eingeschränkt: eine Ebene, mit Warnung“ ändern – dann wäre auch der Wortlaut in `ki/` richtig.

## 6. Empfohlene Reihenfolge

1. Entscheidung zu K1 und K2 (Core nachziehen **oder** `ki/` auf „geht nicht“ stellen) – beides ändert, was die KI in Station 3 baut.
2. `ki/5` überarbeiten: S1–S3, S5–S8 (alles reiner Text); `ki/1`, `ki/2` an S4/N1/N3 angleichen.
3. C1–C3 als Core-Aufgaben aufnehmen (Testfälle zuerst, SPEC 8-Regel „jeder Befund bekommt einen Testfall“).
