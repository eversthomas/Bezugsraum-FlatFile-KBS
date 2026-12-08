# Nachprüfung Paket 1–3 gegen SPEC v0.10

Geprüft ist Commit `c7a7853`. Am Projekt wurde nichts geändert, neu ist nur diese Datei.

**Ergebnis:** K3-Rest, K6, K7, K8 und S20 sind behoben. Neu sind zwei kritische Befunde (K9, K10).

## Testlauf (Headless-Chrome, `file://`)

| Testseite | Ergebnis |
|---|---|
| `unit-test.html` | 53 / 53 grün |
| `content-test.html` | 28 / 28 grün |
| `form-test.html` | 26 / 26 grün |
| `export-test.html` mit `beispiel/` | grün, `index` und `ueber-uns` gleich `erwartet/` |
| `render-test.html` mit `beispiel/` | 2 / 2 grün |

Ordnerwahl und Handles sind nachgebildet, `fs.js` ist das echte. Echte Handles über `localhost` habe ich diesmal nicht gebraucht.

## Die fünf Punkte

| Nr. | Behoben | Eigener Prüffall |
|---|---|---|
| K3-Rest | **ja** | `global.json` ohne `fields`, mit Liste und als ungültiges JSON, Seite mit `fields` als Text oder ohne `fields`: Eingabe gesperrt, Datei nach „Speichern“ unverändert, Export blockiert |
| K6 | **ja** | Favicon und Logo in `static/`, Links auf Seiten, `%20`, `data:`-`srcset` → Export läuft. Fehlendes PDF und fehlendes `url()`-Ziel → Abbruch |
| K7 | **ja** | Fehlendes und verschachtelt fehlendes Partial → Abbruch, altes `dist/` bleibt |
| K8 | **ja** | `beispiel/` ist gleich dem Stand vor `2fda2fc`. Das Backend öffnet den Prüfstand nur lesend, 0 Schreibzugriffe |
| S20 | **ja** | `erwartet/index.html` bzw. `ueber-uns` absichtlich verfälscht → jeweils genau dieser Vergleich rot |

Reste dazu stehen in der Liste „Sollte“.

## Neue kritische Befunde

**K9. Eine einzige problematische Seite sperrt das ganze Backend** (`app.js`, `loadProjectData`)

| Im Projekt | Anzeige statt Oberfläche |
|---|---|
| eine Seiten-JSON mit Syntaxfehler | „Projekt konnte nicht gelesen werden – KBS.schema.load: type fehlt“ |
| ein **Entwurf** ohne Schema-Datei | „Projekt konnte nicht gelesen werden – NotFoundError“ |

Für jede Seite wird das Schema ohne Absicherung geladen. SPEC 6.1b verlangt, nur die beschädigte Datei lesend zu öffnen. Bei Entwürfen ist ein fehlendes Schema nur eine Warnung. Die Meldung nennt auch die Datei nicht.
*Test:* `content/pages/z.json` = `{"id":"z",` → Seitenliste erscheint, `z` ist markiert.

**K10. „Speichern“ zerstört leere Formen in Textfeldern** (`validators.js`, `matchesText`)
Was als „leer“ gilt, passt jetzt zu `text` und `textarea`. Das Formular zeigt den Wert dann als Text und schreibt ihn so zurück, auch ohne Bearbeitung:

| Vorher | Nach „Speichern“ |
|---|---|
| `{"alt":"Langer Text"}` | `"[object Object]"` |
| `{"src":"","notiz":"wichtig"}` | `"[object Object]"` |
| `{}` | `"[object Object]"` |
| `false` | `"false"` |
| `[]` | `""` |

Das kann passieren, wenn ein Bildfeld im Schema zum Textfeld wird. Vor Paket 1–3 blieb der Wert erhalten.
Die SPEC trägt dazu bei („Ein leerer Wert passt immer“). Gemeint sein sollte nur `undefined`, `null` und `""`.
*Test:* `KBS.validators.matches({type:'text'}, {alt:'x'})` → `false`.

## Sollte (nicht im Detail geprüft)

- „Speichern“ auf einer beschädigten Datei meldet „Gespeichert.“ oder „Gespeichert mit Hinweisen“, geschrieben wird nichts.
- Ein Entwurf ohne `fields` blockiert den Export.
- Slug als Objekt wird `"[object Object]"`, `inMenu: "false"` wird `true`, ein Bild mit leerem `src` verliert Zusatzschlüssel.
- Ein vorhandener Link auf `../content/media/p.pdf` zeigt in `dist/` ins Leere, ohne Warnung.
- `url()` in einem CSS-Kommentar blockiert den Export.
- Partials: `data-partial=header` ohne Anführungszeichen wird nicht erkannt (Export läuft ohne Partial durch). Ein Verweis im Kommentar oder in einem ungenutzten Partial blockiert.
- Export mit „Verwerfen“: Das Formular zeigt die verworfene Eingabe weiter, gilt aber als gespeichert.
- Seitenwechsel ist während des Exports möglich.
- „Wert ersetzen“ (SPEC 6.1b) fehlt.
- `@import` wird in der Vorschau nicht eingebettet (SPEC 8a).
- Ein fehlerhaftes SVG wird beim Upload als Fehlerseite des Parsers gespeichert.

## Schönheit

Keine neuen geprüft.
