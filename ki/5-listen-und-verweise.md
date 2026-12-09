# 5 – Listen und Verweise: Blog, Magazin, News, Termine

Dieses Dokument brauchst du in Station 1 bis 3, sobald der Prototyp **Inhalte zeigt, die aus anderen Seiten stammen**: Beitragslisten, „neueste Artikel“, Kategorien, verwandte Beiträge, Terminübersichten, Teamübersichten aus Einzelseiten.

Die genaue Schreibweise aller Markierungen steht in `SPEC.md` (Abschnitte 5.4, 7.2, 7.3). Bei Abweichungen gilt die SPEC.

**Grundsatz:** Jeder Inhalt wird **genau einmal** gepflegt – im Beitrag selbst. Listen auf Start-, Kategorie- oder Beitragsseiten werden daraus **automatisch** erzeugt. Keine Kopien von Titeln, Bildern oder Daten in Listenfeldern.

---

## Station 1 – erkennen

Typische Hinweise im Prototyp:

- mehrere gleich aufgebaute Karten, die jeweils auf eine eigene Seite führen (Beitrag, Termin, Projekt),
- Seiten, die eine Auswahl solcher Karten zeigen (nach Kategorie, nach Datum, „weitere Artikel“),
- Kennzeichnungen an Karten (Kategorie, Farbe, Datum, Lesezeit).

Daraus ergeben sich meist:

| Seitentyp | Rolle |
|---|---|
| `beitrag` (oder `termin`, `projekt` …) | die eigentlichen Inhalte, je eine Seite |
| `kategorie` | Sammelseite mit Namen, ggf. Farbe und Beschreibung |
| `start` | Einstieg mit den neuesten Einträgen |
| `unterseite`, `ueber` … | übrige Seiten |

**Entscheidungsliste**, typische Punkte mit Empfehlung:

1. **Kann ein Beitrag mehreren Kategorien angehören?** Empfehlung: ja (`kategorien`, mehrfach), plus eine **Hauptkategorie** für Farbe und Beschriftung der Karte.
2. **Wie viele Einträge zeigt die Startseite?** Wert aus dem Prototyp übernehmen.
3. **„Mehr laden“ oder Seitenzählung:** Der Core kennt keine Seitenzählung. Empfehlung: alle Einträge ausgeben und ein vorhandenes „Mehr laden“-Skript des Prototyps beibehalten; sonst feste Anzahl.
4. **Verwandte Beiträge:** Empfehlung: gleiche Hauptkategorie, ohne den Beitrag selbst, höchstens drei.

---

## Station 2 – Baupläne

### Beitrag

```json
{
  "type": "beitrag",
  "label": "Beitrag",
  "template": "beitrag.html",
  "groups": [
    {
      "label": "Einordnung",
      "help": "Wann und wo der Beitrag erscheint.",
      "fields": [
        { "id": "datum", "type": "date", "label": "Erscheinungsdatum", "required": true,
          "help": "Bestimmt die Reihenfolge in allen Listen – neueste zuerst." },
        { "id": "hauptkategorie", "type": "reference", "targetType": "kategorie",
          "label": "Hauptkategorie", "required": true,
          "help": "Bestimmt Farbe und Beschriftung der Karte." },
        { "id": "kategorien", "type": "reference", "targetType": "kategorie", "multiple": true,
          "label": "Weitere Kategorien",
          "help": "Der Beitrag erscheint zusätzlich auf diesen Kategorieseiten." }
      ]
    },
    {
      "label": "Vorschau",
      "help": "So erscheint der Beitrag in Listen.",
      "fields": [
        { "id": "auszug", "type": "textarea", "label": "Kurztext für Listen", "maxLength": 200,
          "help": "Zwei Sätze, die neugierig machen. Höchstens 200 Zeichen." },
        { "id": "bild", "type": "image", "label": "Beitragsbild",
          "help": "Querformat, mindestens 1600 px breit." }
      ]
    }
  ]
}
```

Der Titel des Beitrags ist `page.title` – kein eigenes Feld.

### Kategorie

```json
{
  "type": "kategorie",
  "label": "Kategorie",
  "template": "kategorie.html",
  "groups": [
    {
      "label": "Darstellung",
      "fields": [
        { "id": "farbe", "type": "color", "label": "Farbe", "required": true,
          "help": "Farbe der Kategorie-Marke auf Karten und Kopf der Kategorieseite." },
        { "id": "einleitung", "type": "textarea", "label": "Einleitung", "maxLength": 300 }
      ]
    }
  ]
}
```

### Weitere neue Feldtypen

| Typ | Wofür |
|---|---|
| `date` | jedes Datum, nach dem sortiert oder das angezeigt wird |
| `reference` | Zuordnung zu einer anderen Seite (einzeln oder mit `multiple`) |
| `color` | Farben, die die Redaktion wählen darf |
| `select` | Auswahl aus festen Werten (`options`) |
| `link` | Knopf oder Link mit Beschriftung – Ziel ist eine Seite **oder** eine Adresse |

Lege dem Menschen in Station 2 in Alltagssprache vor: „Bei jedem Beitrag wählst du Datum und Kategorien aus. Startseite und Kategorieseiten füllen sich dann von selbst.“

---

## Station 3 – Vorlagen

### Neueste Beiträge (Startseite)

```html
<div class="beitragsliste"
     data-repeat="pages" data-type="beitrag" data-sort="-datum" data-limit="4">
  <a class="karte" href="#" data-attr="href:url"
     data-style="--kat-farbe:hauptkategorie.farbe">
    <span class="karte-kategorie" data-field="hauptkategorie.title">Politik</span>
    <h3 data-field="title">Beispieltitel</h3>
    <p data-field="auszug">Kurztext …</p>
    <time data-field="datum" data-format="d. MMMM yyyy" data-attr="datetime:datum">1. Januar 2026</time>
  </a>
  <a class="karte" href="#">…Dummy, wird entfernt…</a>
</div>
```

- `data-repeat="pages"` erzeugt die Liste aus **veröffentlichten** Seiten des Typs.
- Je Eintrag stehen alle Felder der Seite bereit, dazu `title`, `url`, `slug`, `description`.
- Wie eine **leere** Liste samt Überschrift ausgeblendet wird, steht in `SPEC.md` 7.2 – richte dich genau danach.
- **Farbe ohne Skript:** `data-style` setzt eine CSS-Variable; im Stylesheet nutzt die Karte `var(--kat-farbe)`. Steht die Farbe im Prototyp direkt als `style="background:#…"`, ersetze das durch `background: var(--kat-farbe)` in einer eigenen CSS-Regel – das ist eine kleine Designänderung und kommt auf die Entscheidungsliste.

### Kategorieseite

```html
<h1 data-field="page.title">Politik</h1>
<p><span data-count="pages" data-type="beitrag" data-where="kategorien~=page.id">12</span> Beiträge</p>

<div data-repeat="pages" data-type="beitrag"
     data-where="kategorien~=page.id" data-sort="-datum">
  …Karte wie oben…
</div>
```

Damit ein Beitrag auch auf der Seite seiner **Haupt**kategorie erscheint, wähle die Hauptkategorie zusätzlich unter „Weitere Kategorien“ – oder filtere die Kategorieseite über beide Felder, wenn die SPEC das erlaubt. Halte die gewählte Regel im Hilfetext fest.

### Verwandte Beiträge (Beitragsseite)

```html
<div data-repeat="pages" data-type="beitrag"
     data-where="hauptkategorie=page.hauptkategorie" data-exclude="self"
     data-sort="-datum" data-limit="3">
  …Karte…
</div>
```

### Erstbefüllung

- Kategorieseiten zuerst anlegen, dann Beiträge – Verweise speichern die **Seiten-ID** (`"hauptkategorie": "politik"`, `"kategorien": ["politik", "ki"]`).
- Datum aus dem Prototyp in ISO-Form übertragen (`"2026-11-09"`); das sichtbare Format kommt aus `data-format`.

---

## Stolperfallen

| Falsch | Warum | Richtig |
|---|---|---|
| Liste auf der Startseite als `repeater` mit kopierten Titeln | doppelte Pflege, veraltet sofort | `data-repeat="pages"` |
| Kategorie als Textfeld | Tippfehler erzeugen neue „Kategorien“ | `reference` mit `targetType` |
| Farbe je Beitrag | Farbe gehört zur Kategorie | `color` an der Kategorie, Zugriff über `hauptkategorie.farbe` |
| Datum als Text („9. Nov 2026“) | nicht sortierbar | `date` + `data-format` |
| Verweis über Slug | Slugs können sich ändern | Verweise speichern IDs |
| Liste innerhalb eines Listeneintrags (z. B. alle Kategorien als Chips in jeder Karte) | Listen in Listen sind laut SPEC eingeschränkt | auf der Karte nur die Hauptkategorie zeigen; alle Kategorien auf der Beitragsseite |

## Für die Redaktion (`REDAKTION.md`)

- Neue Beiträge erscheinen **automatisch** auf Start- und Kategorieseiten, sobald sie veröffentlicht sind.
- Reihenfolge = Erscheinungsdatum.
- Eine Kategorie, die noch Entwurf ist, erscheint nicht – Beiträge darin werden trotzdem veröffentlicht, nur ohne Kategorie-Marke.
- Kategorien nicht löschen, solange Beiträge sie verwenden; das Backend warnt davor.
