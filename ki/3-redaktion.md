# 3 – Baupläne für eine gute Redaktion

Dieses Dokument brauchst du in Station 2 (Markieren) und Station 3 (Bauen).

**Ziel:** Jemand ohne Technikkenntnisse kann die Website pflegen, ohne zu raten. Das Backend zeigt nur, was gepflegt werden soll – in der Sprache und Reihenfolge, in der man die Seite sieht.

**Leitsatz:** Weniger ist mehr. Jedes Feld ist eine Entscheidung, die die Redaktion später treffen muss. Mach nur pflegbar, was sich wirklich ändert.

---

## Pflegbar oder fest?

| Eher pflegbar | Eher fest |
|---|---|
| Überschriften und Texte, die sich ändern können | Navigationsbeschriftungen (kommen aus den Seitentiteln) |
| Inhaltsbilder (Fotos, Team, Räume) | Logo, Hintergründe, Muster, Icons |
| Kontaktdaten, Öffnungszeiten, Adresse | rein gestalterische Texte („Mehr erfahren“) |
| Listen, die wachsen können (Leistungen, Team, FAQ) | feste Strukturen, die das Layout tragen |
| Seitenbeschreibung für Suchmaschinen (immer) | |

Im Zweifel: Vorschlag machen und in Station 2 fragen. Lieber ein Feld zu wenig als eines, das niemand versteht.

## Wo gehört ein Feld hin?

- **Auf allen Seiten gleich** (Footer, Kontakt, Social-Media-Links) → global: `schemas/_global.json`, im Template `global.<feld>`. Nie pro Seite doppelt.
- **Je Seite verschieden** → Bauplan der Seitentyp.
- **Mehrere Seiten mit gleichem Aufbau** → eine Seitentyp, nicht mehrere.
- **Die Hauptüberschrift entspricht dem Seitentitel?** → `page.title` verwenden statt eines eigenen Felds. Dann pflegt die Redaktion den Titel nur einmal.

## Feldtyp wählen

| Typ | Für | Nicht für |
|---|---|---|
| `text` | Überschriften, kurze Zeilen, Beschriftungen | Absätze |
| `textarea` | Absätze, Adressen, mehrzeilige Angaben (nur Zeilenumbrüche) | fett, kursiv, Links im Text |
| `image` | Inhaltsbilder mit Alt-Text | Logo, Hintergründe aus CSS |
| `repeater` | gleich aufgebaute, erweiterbare Einträge | einen einzelnen Block |

Weitere Typen (Link, Richtext, Auswahl, Datum) gibt es noch nicht. Braucht ein Bereich sie wirklich, vermerke das in `PROJEKT.md` als offenen Punkt.

## Fehlende Feldtypen – Übergangsmuster

Solange es die Typen noch nicht gibt (siehe `ki/1-system.md`), gelten diese Übergänge. Vermerke jeden davon in `PROJEKT.md` unter „Offene Punkte – Core“, damit er später umgestellt werden kann.

| Gebraucht | Übergang | Hilfetext-Beispiel |
|---|---|---|
| Datum | `text` | „Datum wie es angezeigt wird, z. B. 9. Nov 2026.“ |
| Farbe | `text` | „Farbcode mit #, z. B. #2F5FFF.“ |
| Link auf eine Seite | `text` + `data-attr="href:<feld>"` | „Adresse der Zielseite, z. B. ueber-mich/ – so wie sie in der Seitenliste steht.“ |
| Auswahl aus festen Werten | `text` | „Eine dieser Möglichkeiten: …“ |

Achtung: Diese Übergänge prüft niemand automatisch (Tippfehler, nicht vorhandene Seiten). Sag das dem Menschen.

## Feld-IDs

- Kleinbuchstaben, Ziffern, Unterstrich: `hero_headline`, `kontakt_telefon`.
- Präfix nach Bereich der Seite, damit sie eindeutig und sortierbar sind.
- Sprechend, aber kurz. Einmal vergeben, nie umbenannt.

## Beschriftungen (`label`)

Schreibe, was die Redaktion auf der Seite **sieht**, nicht, wie es technisch heißt.

| Schlecht | Gut |
|---|---|
| Hero Headline | Große Überschrift oben |
| Teaser Text | Einleitungstext unter der Überschrift |
| CTA | Text auf dem Knopf |
| Footer Address | Adresse im Fuß der Seite |

## Hilfetexte (`help`)

Jedes Feld bekommt einen. Ein guter Hilfetext beantwortet in einem bis zwei Sätzen: **Wo erscheint das? Was passt hinein? Wie lang?**

Formel: *Erscheint … · Empfohlen … · Beispiel …*

| Schlecht | Gut |
|---|---|
| „Die Überschrift.“ | „Erscheint groß ganz oben auf der Startseite. Kurz und einladend, höchstens 60 Zeichen.“ |
| „Bild hochladen.“ | „Großes Bild neben der Überschrift. Querformat, mindestens 1600 px breit. Hell und freundlich wirkt am besten.“ |
| „Alt-Text eingeben.“ | (gehört nicht hierher – das Backend erklärt Alt-Texte selbst) |

Auch jede **Gruppe** bekommt einen kurzen Hilfetext: welcher Teil der Seite gemeint ist.

## Gruppen

- Reihenfolge wie auf der Seite: von oben nach unten.
- Benannt nach dem sichtbaren Bereich: „Oberer Bereich“, „Leistungen“, „Kontakt“.
- Höchstens etwa sieben Felder je Gruppe. Werden es mehr, teilen.

## Pflicht oder optional?

- **Pflicht** (`required: true`) nur, wenn die Seite ohne den Wert kaputt oder sinnlos wäre (Hauptüberschrift).
- **Optional** ist der Normalfall.
- **Jedes optionale Feld braucht im Template ein `data-if`** – auf dem Element selbst oder auf dem umschließenden Element –, damit kein leerer Rahmen, keine leere Überschrift, kein leeres Bild stehen bleibt.

## Längen (`maxLength`)

- Orientiere dich am Design: Wie lang ist der Dummy-Text, ab wann bricht das Layout?
- Faustregel: etwa das Anderthalbfache des Dummy-Texts, gerundet.
- Nenne die Grenze im Hilfetext.

## Bilder

- `maxWidth`: etwa doppelte Anzeigebreite im Design (für scharfe Darstellung), meist 1200–1600.
- Im Hilfetext: Format (quer, hoch, quadratisch), Mindestbreite, Bildwirkung.

## Erweiterbare Listen

- `itemName`: wie ein Eintrag heißt („Leistung“, „Teammitglied“).
- `itemLabel`: welches Unterfeld als Kurzbeschriftung dient (meist der Titel).
- `min` und `max` aus dem Design ableiten: Ein Raster mit drei Spalten verträgt vielleicht 3 bis 9 Einträge.
- Höchstens etwa sieben Unterfelder je Eintrag. Mehr wird im Backend unübersichtlich – prüfe, ob einige fest bleiben können.
- Mehrere Listen auf einer Seite: jede in eine eigene Gruppe, in der Reihenfolge der Seite.
- Unterfelder wie normale Felder: Beschriftung, Hilfetext, Pflicht nur wenn nötig.

## Beispiel: Bauplan einer Startseite

```json
{
  "type": "start",
  "label": "Startseite",
  "template": "start.html",
  "creatable": false,
  "help": "Die erste Seite, die Besucher sehen.",
  "groups": [
    {
      "label": "Oberer Bereich",
      "help": "Der erste Eindruck: Überschrift, kurzer Text und Bild.",
      "fields": [
        { "id": "hero_headline", "type": "text", "label": "Große Überschrift oben",
          "help": "Erscheint groß ganz oben. Kurz und einladend, höchstens 60 Zeichen.",
          "maxLength": 60, "required": true },
        { "id": "hero_intro", "type": "textarea", "label": "Einleitungstext",
          "help": "Zwei bis drei Sätze unter der Überschrift. Höchstens 240 Zeichen.",
          "maxLength": 240 },
        { "id": "hero_bild", "type": "image", "label": "Bild neben der Überschrift",
          "help": "Querformat, mindestens 1600 px breit.", "maxWidth": 1600 }
      ]
    },
    {
      "label": "Leistungen",
      "help": "Die Kacheln unter dem oberen Bereich.",
      "fields": [
        { "id": "leistungen", "type": "repeater", "label": "Leistungen",
          "help": "Jede Leistung erscheint als eigene Kachel. Drei bis sechs wirken am besten.",
          "itemName": "Leistung", "itemLabel": "titel", "min": 1, "max": 9,
          "fields": [
            { "id": "titel", "type": "text", "label": "Name der Leistung",
              "help": "Kurz, höchstens 40 Zeichen.", "maxLength": 40, "required": true },
            { "id": "text", "type": "textarea", "label": "Beschreibung",
              "help": "Ein bis zwei Sätze, höchstens 160 Zeichen.", "maxLength": 160 }
          ] }
      ]
    }
  ]
}
```

## Station 2 – den Vorschlag vorlegen

Lege den Vorschlag **je Seitentyp** in Alltagssprache vor – pflegbar und fest getrennt, ohne IDs und ohne JSON:

> **Startseite – das kannst du später selbst ändern:**
> – die große Überschrift oben und den Text darunter
> – das Bild daneben
> – die Leistungs-Kacheln: Name und Beschreibung, Kacheln hinzufügen, entfernen und umsortieren
>
> **Das bleibt fest:** Logo, Farben, die Knöpfe „Termin vereinbaren“.
>
> **Auf allen Seiten gleich und an einer Stelle pflegbar:** Adresse und Telefonnummer im Fuß.
>
> Passt das so, oder soll noch etwas pflegbar werden?

## Selbstprüfung vor dem Bauen

- Versteht jemand ohne Technikwissen jede Beschriftung, ohne die Seite daneben zu sehen?
- Hat jedes Feld einen Hilfetext mit „wo, was, wie lang“?
- Ist jedes optionale Feld im Template mit `data-if` abgesichert?
- Gibt es Felder, die sich vermutlich nie ändern? → streichen.
- Steht etwas Globales doppelt in mehreren Seitentypen? → nach `_global.json`.
