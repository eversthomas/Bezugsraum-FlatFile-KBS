# Review der KI-Dokumente (`ki/`, Einstiegsdateien, `start.html`, `pruefen.html`)

Stand: Commit `40120d1`, SPEC v0.13. Am Projekt wurde nichts geändert; neu ist nur diese Datei. Das Paket entstand mit `werkzeuge/paket-erstellen.sh` in `build/kbs-paket/` (von Git ignoriert). Die Probe lief in einer Kopie außerhalb des Projekts.

**Methode**

- Alle Dokumente vollständig gelesen und mit Code und SPEC abgeglichen (`core/lib/schema.js`, `check.js`, `content.js`, `slugs.js`, `render.js`, `export.js`, `core/admin/*`).
- Paket erzeugt und als leeres Projekt geprüft: `pruefen.html`, `admin.html` und Export liefen über den echten Code mit einem Speicher-Ordner (`tests/fake-handle.js`).
- Probe: Station 0 und 1 mit einem selbst erdachten Prototyp. Danach habe ich Station 3 nach `ki/2-umwandlung.md` wörtlich nachgebaut, um zu sehen, ob die Anleitung ein funktionierendes Projekt ergibt.
- Nicht geprüft: echter Ordnerdialog und echte Festplatte (der Dialog lässt sich nicht automatisieren).

## Ergebnis

**Das Gerüst trägt, aber die Anleitung ist an vier Stellen nicht ausführbar oder führt still zu einem Fehler.** Die Stationen, Haltepunkte, Sprachregeln und der Zustand in `PROJEKT.md` / `status.json` sind klar und passen zu SPEC und Code. Kritisch sind die Prüfschleife von Station 3, die für die KI nicht benutzbar ist (K1), die Prüfpunkte nach Schritt 3 und 6, die nichts prüfen (K2), und zwei Punkte, an denen der Export „ok“ meldet, obwohl die Website anders aussieht oder Links kaputt sind (K3, K4).

| Stufe | Anzahl |
|---|---|
| kritisch | 4 (K1–K4) |
| sollte | 14 (S1–S14) |
| Schönheit | 8 (N1–N8) |

Das leere Paket verhält sich freundlich (Abschnitt 4). Die Ausnahme sind tote Links auf `start.html` (S9) und `LIESMICH.txt`-Dateien im Export (S10).

---

## 1. Kritisch

### K1. Die Prüfschleife von Station 3 setzt Fähigkeiten voraus, die die KI nicht hat
**Fundstellen:** `ki/1-system.md` Z. 84–90; `ki/SKILL.md` Z. 85 (Station 3) und Z. 89 (Station 4); `ki/2-umwandlung.md` Z. 66 und 142–146.

Die Anleitung sagt: „Öffne `pruefen.html` … in deinem eingebauten Browser und korrigiere, bis alles grün ist.“ Das scheitert:

- `pruefen.html` und `admin.html` brauchen `showDirectoryPicker`, einen nativen Ordnerdialog mit Klick des Menschen. Der Dialog lässt sich nicht automatisieren (`core/lib/fs.js:145`).
- Im eingebauten Browser der Claude-App ist `showDirectoryPicker` nicht vorhanden. Beobachtung: `file://` wird als statischer Schnappschuss (`data:`-URL) gezeigt, die Skripte laden nicht und `KBS` ist `undefined`. Über `http://` lädt die Seite und meldet „Dieses Werkzeug braucht Chrome oder Edge“. Das ist für eine KI irreführend.
- Der Ersatz „Kannst du keinen Browser öffnen, sag das dem Menschen …“ (`ki/1-system.md` Z. 90) kollidiert mit „Keine Rückfragen in dieser Station“ (`ki/SKILL.md` Z. 85). Er sagt auch nicht, wie der Mensch das Ergebnis weitergibt. `pruefen.html` hat dafür weder Kopierknopf noch Datei-Ausgabe.
- Station 4 sagt „Öffne … Backend (`admin.html`) und bitte den Menschen …“. Auch hier kann nur der Mensch öffnen.

**Folge:** Die KI baut Station 3 ohne Rückmeldung oder unterbricht gegen die Regel. Die Qualität hängt dann an einem Schritt, der nicht beschrieben ist.

**Richtung:**
- Der Mensch führt die Prüfung aus, und die Anleitung beschreibt diesen Schritt (einmal, am Ende von Station 3 und nach jeder Korrekturrunde, mit klarem Wortlaut für den Menschen).
- Besser noch: `pruefen.html` schreibt den Bericht zusätzlich als Text nach `config/pruefbericht.txt`. Der Ordner ist ohnehin schreibbar gewählt, und die KI liest die Datei von der Platte. Ein Knopf „Bericht kopieren“ wäre die kleinere Lösung.

### K2. `pruefen.html` prüft an den in `ki/2` genannten Prüfpunkten nichts
**Fundstellen:** `ki/2-umwandlung.md` Z. 66 („nach den Schritten 3, 6 und 8“); `core/lib/content.js:393` (`notSetup = types.length === 0 || pages.length === 0`); `core/lib/check.js:229–240`.

Gemessen in der Probe:

| Stand | Ergebnis von `pruefen.html` |
|---|---|
| nach Schritt 3 (Partials, noch keine Baupläne) | „Noch nicht eingerichtet“ |
| nach Schritt 6 (Baupläne und `site.json`, noch keine Seiten) | „Noch nicht eingerichtet“ |
| nach Schritt 8 (Seiten vorhanden) | echte Prüfung |

- Die ersten beiden Prüfpunkte sind wirkungslos. Der Abgleich Markierung ↔ Bauplan läuft erst, wenn mindestens eine Seite existiert.
- Die Meldung lautet „Starte die Einrichtung mit deiner KI“ und erscheint als **grüner** Befund (`level: ok`). Mitten in Station 3 ist das irreführend.
- Schritt 3 liegt zudem vor Schritt 5 (Baupläne). Dort kann es noch keine Baupläne geben.

**Richtung:** Entweder die Prüfpunkte in `ki/2` auf „nach Schritt 7 und 8“ ändern. Oder `check.js` prüft, sobald `schemas/*.json` und Vorlagen existieren, auch ohne Seiten (Markierungen ↔ Baupläne), und meldet „noch nicht eingerichtet“ nur, wenn beides fehlt.

### K3. Interne Links des Prototyps werden still zerstört; die Anleitung sagt nichts dazu
**Fundstellen:** `ki/2-umwandlung.md` Z. 74–85 (Pfade), Z. 150–161 (Stolperfallen); SPEC 7.5; `core/lib/export.js` (Verweisprüfung).

Praktisch jeder Prototyp hat Links auf andere Seiten (Fuß: „Impressum“, Knopf „Kontakt“, Fließtext). Die Anleitung behandelt nur Pfade zu Ressourcen. In der Probe habe ich im Fuß-Partial vier Varianten ausprobiert:

| im Partial geschrieben | Ergebnis in `dist/index.html` | Bewertung |
|---|---|---|
| `href="karte.html"` (so steht es im Prototyp) | `templates/partials/karte.html` | kaputt, wegen der Pfadumrechnung relativ zur Partial-Datei |
| `href="../../index.html"` | `index.html` | zeigt auf keine Datei, die es gibt |
| `href="../../karte/"` | `karte/` | richtig |
| `href="/karte/"` | `karte/` | richtig |

Der Export meldet trotzdem **ok**: Lokale Verweise außerhalb von `assets/` und `media/` sind nur Warnungen (SPEC 8, „Verweise“). In `pruefen.html` erscheint ein gelber Befund unter vielen.

**Richtung:** In `ki/2` (Schritt 2–4) und in den Stolperfallen eine Regel ergänzen, zum Beispiel: „Links auf andere Seiten des Prototyps schreibst du als `/<adresse>/`, die Startseite als `/`.“ Dazu: Gibt es die Zielseite nicht, in Station 1 nachfragen (siehe S4).

### K4. Die Dummy-Klasse `active` wird auf alle Navigationspunkte kopiert
**Fundstellen:** `ki/2-umwandlung.md` Z. 115–124 (Navigationsbeispiel) und Z. 165 („Aktive Klasse in der Navigation“).

Das erste Kind eines `data-repeat` ist die Vorlage für **jeden** Eintrag. Trägt der Prototyp die Klasse `active` am ersten Link (typisch: „Start“), erhält in der Ausgabe jeder Menüpunkt diese Klasse. Gemessen:

```html
<a class="active" href="../">Start</a>
<a class="active" href="./" aria-current="page">Karte</a>
```

`ki/2` Z. 165 erwähnt nur, das System setze `aria-current="page"`. Dass die Klasse in der Vorlage stehen bleibt und sich vervielfältigt, steht nirgends. Die Website sieht dann sichtbar anders aus als der Prototyp, und `pruefen.html` meldet dazu nichts.

**Richtung:** Die Klasse in der Navigations-Vorlage entfernen oder, falls das CSS sie braucht, die CSS-Regel auf `[aria-current="page"]` ergänzen. Beides ist eine Designänderung mit Zustimmung (Haltepunkt 1). Der Absatz in `ki/2` sollte das so sagen. Dazu gehört eine Stolperfalle-Zeile.

---

## 2. Sollte

### S1. Leeres Platzhalter-Element bei Partials
`ki/2` Z. 85: „In den Vorlagen an ihrer Stelle: `<div data-partial="header"></div>`.“ Dann zeigt die Vorlage im Browser keinen Kopf mehr. Das widerspricht SPEC 1 / 7.1 und `ki/2` Z. 77 („sieht direkt im Browser aus wie der Prototyp“). `beispiel/templates/start.html` macht es anders: Der Prototyp-Kopf bleibt als Dummy im Platzhalter stehen, und der Renderer ersetzt das Element samt Inhalt. Die Anleitung sollte das so beschreiben.

### S2. Wohin zeigt das Dummy-Bild eines Inhaltsbilds?
`ki/2` Z. 92 zeigt `<img src="../assets/img/dummy.jpg" data-image="hero_bild">`. Z. 138 und die Stolperfalle in Z. 161 sagen aber: Inhaltsbilder kommen nach `content/media/`, „nicht nach `assets/`“. `beispiel/` verweist mit `../content/media/…` auf das echte Bild. Der Beispielcode in `ki/2` führt also zu einem kaputten Bild in der Vorlage. Vorschlag: einheitlich `../content/media/<datei>` verwenden.

### S3. Für `content/pages/*.json` gibt es in `ki/` kein Beispiel
`ki/2` Z. 134–140 (Schritt 7) nennt Dateinamen und Textregeln, aber nicht die Struktur einer Seite: `id` (= Dateiname), `type`, `title`, `slug`, `description`, `parent`, `order`, `inMenu`, `status`, `fields`. Der Hinweis auf SPEC 6 steht nur in einer Tabelle in `ki/1` Z. 107, und `beispiel/` fehlt im Paket. Offen bleiben die Werte: `order` 1, 2, 3 oder 10, 20, 30? (Das Backend nummeriert 10, 20, 30 …, SPEC 8a). `inMenu: false` für Impressum und Datenschutz? Was ist `parent` bei flachen Seiten (`null`)? Vorschlag: ein vollständiges Seitenbeispiel in `ki/2` (und eines für `global.json`).

### S4. Fragen in Station 3 und Station 1 sind nicht geregelt
- `ki/SKILL.md` Z. 85: „Keine Rückfragen in dieser Station.“ Dagegen:
  - `ki/2` Z. 156: „… sonst nachfragen“
  - `ki/SKILL.md` Z. 112: „nachfragen oder die sichere Variante wählen“
- Station 1 erzeugt mehrere Entscheidungen: Unterseite vorschlagen (`ki/2` Z. 25), lange Seite oder Aufteilung (Z. 26), JS-Inhalte ins HTML verlagern (Z. 47), `.active`-CSS (Z. 165), Links auf nicht vorhandene Seiten (siehe K3). Haltepunkt 1 nennt nur „Seitenarten und wiederkehrende Teile“. Gleichzeitig gilt „immer nur eine Frage“ (`ki/SKILL.md` Z. 40).
- In der Probe hatte die Navigation Links zu `karte.html` und `kontakt.html`, die es nicht gibt. Die Anleitung sagt nicht, ob die KI diese Seiten anlegt, die Links entfernt oder fragt. Ebenso fehlt eine Regel für ein nicht vorhandenes Bild (`img/hero.jpg`).

Vorschlag: In Station 1 alle offenen Entscheidungen als nummerierte Liste sammeln und als Teil von Haltepunkt 1 abarbeiten, jeweils mit Empfehlung. Station 3 bleibt ohne Rückfragen, mit einer Regel „im Zweifel sichere Variante, in `PROJEKT.md` unter ‚Offene Punkte‘ vermerken“.

### S5. `status.json`: Anlage, Haltepunkt-Zuordnung, Wiederaufnahme
- Station 0 (`ki/SKILL.md` Z. 67–71) legt nur `PROJEKT.md` an. Dass auch `config/status.json` entsteht, steht nur in `status-erklaerung.md` Z. 3 und SPEC Z. 162.
- Die Zuordnung Haltepunkt 1/2/3 ↔ `seitenarten` / `bereiche` / `abnahme` steht nirgends. Sie ist ableitbar, aber nicht ausgesprochen.
- Station 3 ist die längste Station und läuft ohne Rückfragen. Wird sie unterbrochen (Kontext voll, Abbruch), gibt `status.json` keinen Hinweis, bei welchem der acht Schritte die KI war. „Fortsetzen“ (Z. 20) kann dann nur aus den Dateien raten. Vorschlag: Feld `schritt` oder ein Eintrag je Schritt in `PROJEKT.md` („Verlauf“).
- `ki/SKILL.md` Z. 65 sagt „nach jeder Station“, SPEC Z. 162 „nach jeder Station **und an jedem Haltepunkt**“. Das sollte gleich lauten.

### S6. Gemischter Inhalt: Text mit Link oder `<strong>` im selben Element
`ki/2` Z. 5 („du ergänzt nur Markierungen“) und Z. 154–155 (Stolperfallen) lassen offen, was bei `<p>Di–So 9–18 Uhr · <a href="tel:…">02842 5555</a></p>` geschieht. In der Probe war das der Fuß: Das `<p>` kann nicht `data-field` tragen, ohne den Link zu verlieren. Ein zusätzliches `<span>` wäre eine Strukturänderung. Die Anleitung braucht eine Regel („Textteil in ein Element ohne Klasse fassen, nur nach Zustimmung, oder als fester Text lassen und als Wunsch ‚Richtext‘ vermerken“).

### S7. „Kann nicht“-Liste ist unvollständig
`ki/1` Z. 58–72 nennt Formulare, Logins, Suche, Kommentare. Es fehlen Dinge, die Prototypen häufig haben und die das System nicht abbildet:
- **Dropdown-Menüs.** Die Navigation ist flach und ignoriert `parent` (`core/lib/render.js`, `buildNav`: nur `inMenu` und `published`, sortiert nach `order`). Gleichzeitig steht in `ki/1` Z. 63 „Seiten … verschachteln“, was missverständlich ist.
- **Verschachtelte Listen** (SPEC 5.4, 7.2).
- **Seitenfelder innerhalb einer Liste.** `page.*`, `global.*`, `site.*` und `home` sind erreichbar, Feld-IDs der Seite nicht (SPEC 7.2 „Gültigkeitsbereich“). Diese Regel fehlt in `ki/2` Z. 103.
- **Mehrere Menüs** (Haupt- und Fußmenü): Es gibt nur ein `nav`.

Das gehört in Station 1 (`ki/2` Z. 49–51 „Was nicht abbildbar ist“).

### S8. Export: Knopf und Ort fehlen
Station 5 (`ki/SKILL.md` Z. 95): „Erkläre, wie die fertige Website erzeugt und hochgeladen wird.“ Der Knopf heißt im Backend **„Exportieren“** (`core/admin/shell.js:29`) und schreibt nach `dist/` im Projektordner. Beides steht in keinem `ki/`-Dokument. Die Sprachtabelle (`ki/SKILL.md` Z. 61) übersetzt „Export“ mit „fertige Website erzeugen“, im Backend steht „Exportieren“. Bitte beides aufeinander abstimmen und den Knopfnamen nennen.

### S9. `start.html` im Paket enthält tote Links
Die erste Seite, die ein Mensch sieht, verweist im Abschnitt „Wichtige Links“ auf `README.md`, `dist/index.html` und im Abschnitt „Für die Entwicklung“ auf `spielwiese/`, `beispiel/` und fünf `tests/*.html`. Nichts davon liegt im Paket (SPEC 3, „Nutzerpaket“). `dist/index.html` gibt es erst nach dem Export. Der Entwicklungsblock hat in einem Nutzerpaket nichts zu suchen. Vorschlag: `paket-erstellen.sh` entfernt oder ersetzt diese Abschnitte, oder `start.html` blendet sie nur aus, wenn `tests/` existiert.

### S10. `LIESMICH.txt`-Dateien landen im Export
Gemessen im Probeexport des leeren Pakets: `dist/LIESMICH.txt`, `dist/assets/LIESMICH.txt` und `dist/media/LIESMICH.txt` (aus `static/`, `assets/` und `content/media/`, siehe `werkzeuge/paket-erstellen.sh`, Funktion `write_liesmich`). Der Text ist harmlos, wird aber öffentlich ausgeliefert. Vorschlag: Der Export überspringt `LIESMICH.txt` (oder das Skript legt versteckte Platzhalter an; versteckte Dateien werden bei `assets/` und `media/` ohnehin nicht kopiert, bei `static/` aber schon, siehe SPEC 8 „Ausgabe“).

### S11. „Grün“ ist nicht definiert, und das Beispiel erzeugt selbst Gelb
`ki/SKILL.md` Z. 85 verlangt „alles grün“. `pruefen.html` unterscheidet grün, gelb und rot. „Alles in Ordnung“ erscheint nur ohne gelbe Befunde. In der Probe lieferten ein optionales Bild ohne `data-if`, ein optionales Textfeld ohne `data-if` und das optionale globale Feld je einen gelben Befund (`optional-no-if`), dazu zwei Export-Warnungen („Kein Wert für data-image“, „Element entfernt“). `ki/2` Z. 92 zeigt selbst `<img … data-image="hero_bild">` ohne `data-if`. Zu klären:
- Reicht „keine roten“ oder wird jedes Gelb abgearbeitet?
- `data-if` darf auf **demselben** Element stehen (`check.js` erkennt das, `ki/3` Z. 82 sagt nur „umschließend“).

### S12. Änderungsbesuch ist an den Kanten offen
`ki/SKILL.md` Z. 98–103:
- Ein neues Design bedeutet einen neuen Prototyp. `_prototype/` gehört nur dem Menschen, und die KI löscht nichts. Wie kommt der neue Prototyp hinein (ersetzen, in Unterordner)? Das steht nicht da.
- Neue Seitenarten brauchen Erstbefüllung. Die harte Regel „In `content/` nur bei der Erstbefüllung (Station 3)“ (alle Einstiegsdateien) lässt offen, ob das für neue Seiten einer alten Einrichtung zählt.
- Was wird aus `abgeschlossen` in `status.json`, wenn `aenderungsbesuch: true` ist? (`status-erklaerung.md` sagt nur „nach Station 5“.)

### S13. SPEC: `creatable` ist im Schema-Abschnitt nicht beschrieben
`ki/1` Z. 106 verweist für Baupläne auf SPEC Abschnitt 5. Dort fehlt `creatable` (5.1 Beispiel, 5.4 Optionen). Es steht nur in 8a / 3c (SPEC Z. 173). Der Code beachtet es (`core/lib/pages.js:114`, `core/admin/app.js:297`), `ki/3` benutzt es korrekt im Beispiel. Die Optionen `itemName`, `itemLabel`, `min`, `max`, `maxWidth`, `rows`, `placeholder` stehen dagegen in 5.4 und passen zum Code. Außerdem: SPEC 2a führt `migrate.js` auf, die Datei existiert nicht (`core/lib/`).

### S14. `ki/4` hält zwei Punkte für „erledigt der Core“, die es nicht allgemein sind
`ki/4` Z. 81: „Bildgrößen – A – Der Core verkleinert hochgeladene Bilder.“ Das gilt nur für Uploads im Backend (`core/admin/media.js`). Bilder, die die KI in Station 3 nach `content/media/` kopiert, und Bilder in `assets/` bleiben unverändert. Station 3 sollte zu große Bilder melden oder die Redaktion beim ersten Austausch darauf hinweisen. Ähnlich bei „Aktuelle Seite in der Navigation – A“ (Z. 56): Das hängt von `data-attr="aria-current:current"` in der Vorlage ab (siehe K4).

---

## 3. Schönheit

- **N1. Erfahrungsstufen:** `ki/SKILL.md` Z. 48 kennt zwei („Einsteigerin oder erfahrener Vibe-Coder“), `ki/vorlagen/PROJEKT.md` Z. 10 drei („Einsteiger / etwas Erfahrung / Vibe-Coder“).
- **N2. Anrede:** `start.html` und die `LIESMICH.txt` verwenden „Sie“, `ki/3` (Station-2-Beispiel) und die Backend-Meldungen („Lege deinen Prototyp …“, `core/lib/content.js:409`) „du“. `ki/SKILL.md` legt die Anrede nicht fest. Die KI schreibt `REDAKTION.md` und spricht den ganzen Ablauf in einer Form; es sollte eine Vorgabe geben.
- **N3. Wörter:** Das Backend sagt „Seitentyp“ (`core/admin/app.js:444`), die KI-Dokumente „Seitenart“. Die Sprachtabelle in `ki/SKILL.md` Z. 52–62 führt „Seitenart“ nicht auf.
- **N4. Seitentitel der Startseite:** Der Renderer setzt `<title>` der Startseite auf `site.name` allein (SPEC 7.4). Ein Titel wie „Café Lindenhof – Frühstück & Kuchen“ im Prototyp verliert dabei den Zusatz. `ki/2` Z. 101 sagt nur „Markiere sie nicht“. Station 1 sollte den Verlust melden. Auch die Herkunft von `site.name` (Logo-Text oder `<title>`, `ki/2` Z. 132) ist bei solchen Titeln nicht eindeutig.
- **N5. Startseiten-`id`:** `ki/2` Z. 136 verlangt `id` und `slug` `index`, `beispiel/` nutzt `id: "start"`. Beides gilt, ein Satz würde den Unterschied klären.
- **N6. Prototyp-Prüfung:** `ki/SKILL.md` Z. 68 („Liegt in `_prototype/` ein Prototyp?“) nennt nicht, dass dort im frischen Paket eine `LIESMICH.txt` liegt, die nicht zählt (der Code ignoriert sie).
- **N7. Zeitstempel:** `status.json` und `PROJEKT.md` verlangen Datum und ISO-Zeitpunkt. Eine KI ohne Uhr braucht den Hinweis, die Systemzeit (`date`) zu lesen.
- **N8. Kleinigkeiten:** SPEC „Stand v0.13“ (Z. 3) ist älter als der letzte Eintrag im Entscheidungsprotokoll (2026-12-09). `tests/check-test.html` fehlt in SPEC 9a. SPEC 8a verweist auf einen `Editorial-UX-Skill` „im Projektordner“, der nicht im Paket liegt. In dieser Sitzung ist außerdem ein Plugin-Skill `kbs-einrichtung` mit gleicher Beschreibung wie `ki/SKILL.md` geladen; eine zweite Kopie kann auseinanderlaufen (nicht geprüft, ob identisch).

---

## 4. Das leere Paket (Aufgabe 4)

Das Skript läuft fehlerfrei durch (55 Dateien, alle Ausschlusschecks grün: kein `tests/`, `beispiel/`, `docs/`, `werkzeuge/`, `.git`, kein README).

| Prüfung | Ergebnis |
|---|---|
| `pruefen.html` (echter `check.js`) | freundlich: ein grüner Befund „Dieses Projekt ist noch nicht eingerichtet. Lege deinen Prototyp in `_prototype/` und starte die Einrichtung …“, `dist/` unberührt |
| `pruefen.html` mit Prototyp in `_prototype/` | Meldung ändert sich: „In `_prototype/` liegt schon ein Prototyp“ |
| `admin.html` | Tor „Noch nicht eingerichtet“ mit den Knöpfen „start.html öffnen“ und „Ordner wechseln“, kein Fehlertext |
| Export (Probelauf und echt) | `ok: false`, `notSetup: true`, eine freundliche Meldung, **kein** `dist/` angelegt |
| Browser ohne `showDirectoryPicker` | verständliche Meldung (siehe K1 zur Eignung für die KI) |

**Auffällig:** S9 (tote Links in `start.html`), S10 (`LIESMICH.txt` im Export). Beides stört nicht beim Einrichten.

Zusatz aus dem Nachbau von Station 3 mit gültigem Inhalt (Probe-Projekt): Das Beispiel-Bauplan aus `ki/3` besteht die Strukturprüfung ohne Befund; Repeater, `global.*`, `site.name`, `href:home` und der Export `dist/<slug>/index.html` funktionieren wie dokumentiert; `<title>`, `lang` und Beschreibung setzt der Renderer wie beschrieben. Nicht wie beschrieben wirken K2, K3, K4 und S1/S2.

---

## 5. Probe: Station 0–1 mit eigenem Prototyp (Aufgabe 5)

**Prototyp:** `_prototype/index.html` (Kopf mit Logo und Navigation mit `class="active"`, Hero mit Überschrift, Satz und Bild, drei Karten, Fuß mit Adresse, Öffnungszeiten und `tel:`-Link, Inline-Skript im Fuß, `css/main.css`, `js/menu.js`, Navigation mit zwei nicht vorhandenen Seiten, Bild `img/hero.jpg` nicht angelegt).

**Station 0:** Die Schritte waren machbar. Unklar blieben: `status.json` anlegen (S5), `LIESMICH.txt` in `_prototype/` (N6), Erfahrungsstufen (N1), Anrede (N2), Uhrzeit (N7).

**Station 1:** Die acht Abschnitte in `ki/2` führten zu diesem Bericht, wie die Anleitung ihn verlangt:

- *Seitenarten:* nur eine Datei, Startseite. Der Vorschlag „schlichte Unterseite“ (Z. 25) passt. Die Nav-Links auf `karte.html` und `kontakt.html` wurden jedoch nicht behandelt (S4).
- *Wiederkehrende Teile:* Kopf und Fuß, eindeutig. Der Inline-Skript im Fuß wandert mit ins Partial; die Anleitung sagt dazu nichts (kein Fehler, aber unbesprochen).
- *Listen:* die drei Karten als Liste, direkt unter einem Elternelement, passt zu Z. 34.
- *Bilder:* das Hero-Bild ist ein Inhaltsbild. Die fehlende Datei hat keine Regel (S4).
- *Skripte:* `menu.js` greift auf `.menu` zu. Die Klasse muss bleiben; das deckt Z. 46.
- *Nicht abbildbar:* der Fuß mit Text und Link in einem Element (S6).
- *Reservierte Namen:* keine, einfach zu prüfen.
- *Aktive Klasse:* erkannt (Z. 165), aber die Folge für die Vorlage nicht (K4).

**Wo musste ich raten?**

1. Wie zeige ich dem Menschen offene Entscheidungen, ohne gegen „eine Frage auf einmal“ zu verstoßen (S4)?
2. Was ist mit Nav-Links auf Seiten, die es nicht gibt (S4, K3)?
3. Wie sehen die Seitendaten aus (S3)?
4. Wo liegt das Dummy-Bild (S2)?
5. Wie bleibt die Vorlage im Browser dem Prototyp ähnlich, wenn Kopf und Fuß ausgelagert sind (S1)?

---

## 6. Abgleich der Dokumente

**Stimmt (geprüft gegen Code und SPEC):**

- Pfade und Dateinamen: `config/site.json`, `config/status.json`, `schemas/_global.json`, `content/pages/<id>.json`, `content/global.json`, `content/media/`, `templates/partials/`, `static/`, `dist/`; die Ordnerstruktur in `ki/1` Z. 39–56 entspricht SPEC 3 und dem Paket.
- Markierungen: Namen und Wirkung von `data-field`, `data-image`, `data-attr`, `data-if`, `data-repeat`, `data-partial`, `global.*`, `page.*`, `site.name`, `nav`, `home` entsprechen SPEC 7.2 / 7.3 und dem Code. Der erste Kind-Eintrag ist die Vorlage, weitere Dummys werden entfernt (geprüft).
- Feldtypen und Optionen: `text`, `textarea`, `image`, `repeater` und `maxLength`, `required`, `maxWidth`, `itemName`, `itemLabel`, `min`, `max`, `creatable` stimmen mit SPEC 5.4 und `core/` überein. Nicht vorhandene Typen (`link`, `richtext`, `select`, `boolean`, `date`, `reference`) nennt `ki/1` zu Recht.
- IDs und Slugs: Feld-IDs `[a-z0-9_]` (`schema.js`), Slug-Format und `index` (`slugs.js`), nur `published` kommt in den Export.
- Export: erst prüfen, dann schreiben; `static/` unverändert in den Stamm; `.htaccess` und `robots.txt` über `static/`.
- `status.json`: `ki/vorlagen/status.json`, `status-erklaerung.md` und SPEC 3 haben dieselben neun Felder mit denselben Werten.
- Sicherheit und Barrierefreiheit in `ki/4`: `javascript:`-Filter, SVG-Bereinigung, `lang`, `aria-current`, `<title>`, Canonical mit `baseUrl`, Sitemap und Open Graph als „fehlt noch“ entsprechen dem Code und SPEC 10.

**Untereinander und zu den Einstiegsdateien:** `CLAUDE.md`, `AGENTS.md` und `.cursor/rules/kbs.mdc` haben dieselben sieben harten Regeln wie `ki/SKILL.md` (Wortlaut leicht gekürzt, kein Widerspruch) und verweisen alle auf `ki/SKILL.md`. Widersprüche gibt es nur an den Stellen S4, S5 (Zeitpunkt der `status.json`-Pflege) und S12.

---

## 7. Empfohlene Reihenfolge

1. **K1** (Prüfweg für die KI) und **K2** (Prüfpunkte): zusammen angehen, denn beides betrifft die Prüfschleife von Station 3.
2. **K3, K4, S1, S2, S6** in `ki/2` (Links, aktive Klasse, Partials, Dummy-Bild, gemischter Inhalt): eine Überarbeitung der Schritte 2–4 und der Stolperfallen.
3. **S3** (Seitenbeispiel) und **S4/S5** (Fragen, Zustand): `ki/2`, `ki/SKILL.md`, `status-erklaerung.md`.
4. **S9, S10, S13** am Paket und an der SPEC.
5. Übrige Punkte, wenn der Rest steht.
