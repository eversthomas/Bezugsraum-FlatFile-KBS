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

1. **Kann ein Beitrag mehreren Kategorien angehören?** Empfehlung: ja. Dann gibt es zwei Felder: eine **Hauptkategorie** (Farbe und Beschriftung der Karte) und **Kategorien** (alle Zuordnungen). Regel für die Redaktion: Die Hauptkategorie wird unter „Kategorien“ immer mit ausgewählt – nur dann erscheint der Beitrag auf ihrer Kategorieseite.
2. **Wie viele Einträge zeigt die Startseite?** Wert aus dem Prototyp übernehmen.
3. **„Mehr laden“ oder Seitenzählung:** Der Core kennt keine Seitenzählung. Empfehlung: alle Einträge ausgeben und ein vorhandenes „Mehr laden“-Skript des Prototyps beibehalten; sonst feste Anzahl.
4. **Verwandte Beiträge:** Empfehlung: gleiche Hauptkategorie, ohne den Beitrag selbst, höchstens drei; der Abschnitt verschwindet, wenn es keine gibt.
5. **Feste Rubrik auf der Startseite** (z. B. „Aus der Kategorie Politik“): möglich mit einem festen Wert im Filter.

### Grenzen bei Terminen

- `date` kennt **keine Uhrzeit**, `data-format` **keinen Wochentag**. Uhrzeit oder „Sa, 19:30 Uhr“ als eigenes `text`-Feld.
- **„Nur kommende Termine“** lässt sich nicht automatisch filtern. Vergangene Termine nimmt die Redaktion zurück in den Entwurf.
- Ein Enddatum ist ein zweites `date`-Feld.

Diese Punkte kommen auf die Entscheidungsliste, wenn der Prototyp Termine zeigt.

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
          "help": "Bestimmt Farbe und Beschriftung der Karte. Bitte unter „Kategorien“ ebenfalls auswählen." },
        { "id": "kategorien", "type": "reference", "targetType": "kategorie", "multiple": true,
          "label": "Kategorien", "required": true,
          "help": "Auf diesen Kategorieseiten erscheint der Beitrag – die Hauptkategorie immer mit auswählen." }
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
          "help": "Farbe der Kategorie-Marke auf Karten und im Kopf der Kategorieseite." },
        { "id": "einleitung", "type": "textarea", "label": "Einleitung", "maxLength": 300,
          "help": "Ein bis zwei Sätze unter dem Namen der Kategorie." }
      ]
    }
  ]
}
```

### Weitere Feldtypen

| Typ | Wofür |
|---|---|
| `date` | jedes Datum, nach dem sortiert oder das angezeigt wird (ohne Uhrzeit) |
| `reference` | Zuordnung zu einer anderen Seite (einzeln oder mit `multiple`); `targetType` ist Pflicht |
| `color` | Farben, die die Redaktion wählen darf |
| `select` | Auswahl aus festen Werten (`options`, als Liste von Texten oder `{ value, label }`) |
| `link` | Knopf oder Link mit Beschriftung – Ziel ist eine Seite **oder** eine Adresse |

Lege dem Menschen in Station 2 in Alltagssprache vor: „Bei jedem Beitrag wählst du Datum und Kategorien aus. Startseite und Kategorieseiten füllen sich dann von selbst.“

---

## Station 3 – Vorlagen

### Was in einem Listeneintrag zur Verfügung steht

Innerhalb von `data-repeat="pages"` (und einer Liste über einen Mehrfach-Verweis) gelten die Felder der **jeweiligen Seite** plus `title`, `url`, `slug`, `description`, `id` und `current` (`"page"` bei der gerade gezeigten Seite, für `data-class`). Verwiesene Seiten erreichst du mit einer Ebene Punktnotation: `hauptkategorie.title`, `hauptkategorie.farbe`. `page.*`, `global.*`, `site.*` und `home` bleiben erreichbar. Das unterscheidet sich vom `repeater`, in dem nur seine Unterfelder gelten.

### Neueste Beiträge (Startseite)

```html
<div class="beitragsliste"
     data-repeat="pages" data-type="beitrag" data-sort="-datum" data-limit="4">
  <a class="karte" href="#" data-attr="href:url"
     data-style="--kat-farbe:hauptkategorie.farbe">
    <span class="karte-kategorie" data-if="hauptkategorie.title" data-field="hauptkategorie.title">Politik</span>
    <h3 data-field="title">Beispieltitel</h3>
    <p data-if="auszug" data-field="auszug">Kurztext …</p>
    <time data-field="datum" data-format="d. MMMM yyyy" data-attr="datetime:datum">1. Januar 2026</time>
  </a>
  <a class="karte" href="#">…Dummy, wird entfernt…</a>
</div>
```

- `data-repeat="pages"` erzeugt die Liste aus **veröffentlichten** Seiten des Typs.
- `data-if="hauptkategorie.title"` blendet die Marke aus, solange die Kategorie noch Entwurf ist – sonst bliebe eine leere Marke stehen.
- Jedes optionale Feld (hier `auszug`) braucht `data-if`.

### Farben aus Feldern

Zwei Wege, beide ohne Skript:

1. **Die Farbe steht im Prototyp direkt am Element** (`style="background:#2F5FFF"`): Setze `data-style="background:hauptkategorie.farbe"` an **dasselbe** Element. Die übrigen Stil-Angaben und Klassen bleiben – das ist keine Designänderung.
2. **Die Farbe wird an mehreren Stellen oder im CSS gebraucht:** CSS-Variable setzen (`data-style="--kat-farbe:hauptkategorie.farbe"`) und im Stylesheet `var(--kat-farbe)` nutzen. Das neue CSS ist eine kleine Designänderung und kommt auf die Entscheidungsliste.

Erlaubt sind nur Farbwerte (Hex, `rgb()`, `hsl()`, `transparent`, `currentColor`) und die Eigenschaften laut SPEC 7.2; alles andere wird verworfen.

### Datum

`data-format` kennt diese Platzhalter: `d dd M MM MMM MMMM yy yyyy` (Monatsnamen in der Sprache der Website). Keine Wochentage, keine Uhrzeit – ein unbekanntes Muster ergibt das ISO-Datum und eine Warnung. Für Maschinen zusätzlich `data-attr="datetime:datum"`.

### Kategorieseite

```html
<header class="kategorie-kopf" data-style="--kat-farbe:farbe">
  <h1 data-field="page.title">Politik</h1>
  <p data-if="einleitung" data-field="einleitung">Einleitung …</p>
  <p><span data-count="pages" data-type="beitrag" data-where="kategorien~=page.id">12</span> Beiträge</p>
</header>

<div data-repeat="pages" data-type="beitrag"
     data-where="kategorien~=page.id" data-sort="-datum">
  …Karte wie oben…
</div>
```

`data-where` kennt genau **einen** Vergleich (`=`, `!=`, `~=` für „enthält“ bei Mehrfach-Verweisen). Ein ODER über zwei Felder gibt es nicht – deshalb die Regel „Hauptkategorie immer auch unter Kategorien“.

### Beitragsseite

```html
<article>
  <span class="kategorie-marke" data-style="--kat-farbe:hauptkategorie.farbe"
        data-if="hauptkategorie.title" data-field="hauptkategorie.title">Politik</span>
  <h1 data-field="page.title">Titel</h1>
  <time data-field="datum" data-format="d. MMMM yyyy" data-attr="datetime:datum">1. Januar 2026</time>
  <img src="../content/media/dummy.jpg" alt="" data-if="bild" data-image="bild">

  <ul class="chips" data-repeat="kategorien">
    <li data-style="--kat-farbe:farbe"><a href="#" data-attr="href:url" data-field="title">Politik</a></li>
    <li>…Dummy…</li>
  </ul>
</article>

<section class="verwandt"
         data-if="pages" data-type="beitrag"
         data-where="hauptkategorie=page.hauptkategorie" data-exclude="self">
  <h2>Verwandte Beiträge</h2>
  <div data-repeat="pages" data-type="beitrag"
       data-where="hauptkategorie=page.hauptkategorie" data-exclude="self"
       data-sort="-datum" data-limit="3">
    …Karte…
  </div>
</section>
```

- `data-repeat="kategorien"` durchläuft einen Mehrfach-Verweis; Entwürfe entfallen.
- **Leere Liste samt Überschrift ausblenden:** `data-if="pages"` mit denselben Filterangaben wie die Liste (inklusive `data-offset`). Steht es an der Liste selbst, nimmt es deren Angaben.

### Feste Rubrik (Startseite)

Ein Wert in einfachen Anführungszeichen ist wörtlich gemeint:

```html
<div data-repeat="pages" data-type="beitrag" data-where="kategorien~='politik'" data-sort="-datum" data-limit="3">…</div>
```

Ohne Anführungszeichen ist der Wert ein Schlüssel (z. B. `page.id`).

### Liste in Liste

Erlaubt ist **genau ein Fall**: In einem Listeneintrag darf ein Mehrfach-Verweis **dieses Eintrags** durchlaufen werden (z. B. alle Kategorien als Chips in einer Beitragskarte). Jede andere Verschachtelung wird nicht ausgegeben und erzeugt eine Warnung.

### Pflegbare Links (Feldtyp `link`)

```html
<a class="knopf" href="#" data-if="mehr.url"
   data-attr="href:mehr.url; target:mehr.target" data-field="mehr.label">Mehr erfahren</a>
```

`mehr.url` ist die fertige Adresse (zur Seite oder nach außen), `mehr.label` der Text, `mehr.target` ergibt `_blank`, wenn „in neuem Tab“ gewählt ist; `rel="noopener"` ergänzt der Renderer. Feste Links auf bestimmte Seiten bleiben `data-link`.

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
| `data-where="kategorien~=politik"` ohne Anführungszeichen | `politik` wird als Schlüssel gesucht | `'politik'` für feste Werte |
| ODER-Filter über zwei Felder | gibt es nicht | Hauptkategorie zusätzlich unter Kategorien |
| Liste in Liste außer Mehrfach-Verweis des Eintrags | wird nicht ausgegeben | auf die Beitragsseite verlagern |
| Überschrift über einer Liste, die leer sein kann | leere Überschrift bleibt stehen | Abschnitt mit `data-if="pages"` |

## Prüfbericht

- Felder, die nur über Punktnotation (`hauptkategorie.farbe`, `mehr.url`), in `data-where`, `data-sort` oder `data-style` gelesen werden, gelten als verwendet.
- **Filter-Schlüssel nicht auflösbar** (Warnung mit Vorlagenpfad): Meist fehlen die Anführungszeichen um einen festen Wert, oder der Feldname ist falsch geschrieben. Die Liste bleibt leer, bis das behoben ist.
- Verweis auf einen **Entwurf**: Warnung, Export läuft. Verweis auf eine **fehlende** Seite oder einen falschen Seitentyp in einer veröffentlichten Seite: Fehler, Export blockiert.

## Für die Redaktion (`REDAKTION.md`)

- Neue Beiträge erscheinen **automatisch** auf Start- und Kategorieseiten, sobald sie veröffentlicht sind.
- Reihenfolge = Erscheinungsdatum.
- Hauptkategorie immer auch unter „Kategorien“ auswählen.
- Eine Kategorie, die noch Entwurf ist, erscheint nicht; Beiträge darin werden trotzdem veröffentlicht, nur ohne Kategorie-Marke. Das Backend zeigt am Beitrag eine Warnung.
- Kategorien nicht löschen, solange Beiträge sie verwenden: Das Backend warnt davor, und ein veröffentlichter Beitrag mit gelöschter Kategorie blockiert den Export.
