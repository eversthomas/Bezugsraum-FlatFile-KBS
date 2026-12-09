# config/status.json – Bedeutung der Felder

Die KI legt `config/status.json` in Station 0 aus `ki/vorlagen/status.json` an und aktualisiert sie nach jeder Station, an jedem Haltepunkt und in Station 3 mindestens nach den Prüfpunkten (Schritt 5 und 7) und am Ende. Zeitpunkte stammen aus der Systemzeit. Das Backend kann sie später lesen, um den Fortschritt anzuzeigen.

| Feld | Werte | Bedeutung |
|---|---|---|
| `formatVersion` | `1` | Version dieses Formats |
| `station` | `0`–`5` | aktuelle Station |
| `stationName` | `ankommen`, `verstehen`, `markieren`, `bauen`, `ausprobieren`, `uebergeben` | lesbarer Name |
| `schritt` | `null` oder `1`–`8` | in Station 3: zuletzt abgeschlossener Bauschritt aus `ki/2-umwandlung.md`; sonst `null` |
| `haltepunkt` | `null`, `seitenarten` (Haltepunkt 1: Seitentypen und Entscheidungsliste), `bereiche` (Haltepunkt 2), `abnahme` (Haltepunkt 3) | offener Haltepunkt |
| `wartetAufMensch` | `true` / `false` | die KI hat eine Frage gestellt und wartet |
| `abgeschlossen` | `true` / `false` | Einrichtung beendet (nach Station 5); bleibt während eines Änderungsbesuchs `true` |
| `aenderungsbesuch` | `true` / `false` | gerade läuft eine spätere Änderung; danach wieder `false` |
| `aktualisiert` | ISO-Zeitpunkt | letzte Änderung |
| `hinweis` | Text, ein Satz | was gerade passiert, für Menschen lesbar |

Beispiel während Haltepunkt 2:

```json
{
  "formatVersion": 1,
  "station": 2,
  "stationName": "markieren",
  "schritt": null,
  "haltepunkt": "bereiche",
  "wartetAufMensch": true,
  "abgeschlossen": false,
  "aenderungsbesuch": false,
  "aktualisiert": "2026-12-09T16:10:00+01:00",
  "hinweis": "Vorschlag für pflegbare Bereiche liegt vor und wartet auf Bestätigung."
}
```
