# 4 – Qualität: Sicherheit, Barrierefreiheit, SEO, KI-SEO

Dieses Dokument brauchst du in Station 4 und immer dann, wenn der Mensch um eine Prüfung bittet („Prüf meine Website“).

**Ziel:** Die Website ist sicher, für alle zugänglich und gut auffindbar – für Suchmaschinen und für KI-Systeme.

## Drei Arten von Punkten – unterscheide sie immer

| Art | Bedeutung | Was du tust |
|---|---|---|
| **A – erledigt der Core** | Das System sorgt automatisch dafür | nur prüfen, ob es greift |
| **B – liegt in Vorlage oder Inhalt** | hängt vom Prototyp oder von der Redaktion ab | **vorschlagen**, nach Zustimmung umsetzen. Designänderungen nie still |
| **C – fehlt dem Core noch** | kann das System heute nicht | in `PROJEKT.md` unter „Offene Punkte – Core“ vermerken, ggf. Übergangslösung anbieten |

## Wie du die Ergebnisse vorlegst

Ordne jeden Befund einer Stufe zu und lege ihn in Alltagssprache vor:

1. **Vor dem Veröffentlichen erledigen** – rechtlich nötig oder spürbar schädlich.
2. **Empfohlen** – deutliche Verbesserung mit wenig Aufwand.
3. **Für später** – sinnvoll, aber nicht dringend.

Je Befund: *was* – *warum* (ein Satz) – *dein Vorschlag* – *wer es tut* (du, die Redaktion, später der Core). Nicht mehr als zehn Punkte auf einmal; den Rest in `PROJEKT.md`.

---

## Sicherheit

Eine statische Website hat wenig Angriffsfläche: keine Datenbank, kein Login, kein Server-Code. Prüfe trotzdem:

| Punkt | Art | Prüfung / Vorschlag |
|---|---|---|
| Unsichere Links und Attribute aus Inhalten | A | Der Core filtert `javascript:`-Links und `on…`-Attribute |
| SVG-Uploads | A | Der Core entfernt Skripte aus SVGs |
| Externe Skripte (CDNs, Tracking) | B | Auflisten. Jedes fremde Skript kann die Seite verändern. Vorschlag: lokal in `assets/` ablegen oder weglassen |
| Links mit `target="_blank"` | B | feste Links: `rel="noopener"` ergänzen; bei `link`-Feldern ergänzt es der Renderer |
| Eingebettete Inhalte (Videos, Karten) | B | Datenschutzfreundliche Variante vorschlagen (z. B. YouTube „nocookie“, Karte erst nach Klick) |
| Sicherheits-Header | C / Übergang | Bei Apache-Hosting eine `static/.htaccess` anbieten mit `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (nur Benötigtes). HSTS und Content-Security-Policy nur nach Rückfrage – sie können die Seite blockieren, wenn sie falsch gesetzt sind |
| Geheimnisse in Dateien | B | Keine Zugangsdaten, API-Schlüssel oder privaten Notizen in `assets/`, `content/` oder `static/` |

## Datenschutz und Pflichtangaben (Deutschland)

| Punkt | Art | Prüfung / Vorschlag |
|---|---|---|
| Impressum und Datenschutzerklärung | B | Gibt es beide Seiten, **veröffentlicht** und von jeder Seite erreichbar (meist im Fuß)? Wenn nicht: Stufe 1. Inhalte schreibt nicht die KI – Hinweis auf Generatoren oder Fachleute |
| Links auf Entwürfe | B | Verweist eine veröffentlichte Seite auf einen Entwurf, fehlt das Ziel online. Stufe 1: Zielseite veröffentlichen oder Link entfernen |
| Externe Schriften (z. B. Google Fonts) | B | Laden Schriften von fremden Servern, Vorschlag: lokal in `assets/fonts/` ablegen. Stufe 1 |
| Tracking, Cookies | B | Auflisten. Ohne Einwilligungslösung: Stufe 1, Vorschlag weglassen |

## Barrierefreiheit

Maßstab ist WCAG 2.2, Stufe AA.

| Punkt | Art | Prüfung / Vorschlag |
|---|---|---|
| Sprache der Seite (`lang`) | A | aus `config/site.json` |
| Aktuelle Seite in der Navigation | A, wenn markiert | `aria-current="page"` – nur, wenn die Navigationsvorlage `data-attr="aria-current:current"` trägt (siehe `ki/2`) |
| Alt-Texte | B | Inhaltsbilder: aussagekräftiger Alt-Text (Redaktion, das Backend weist darauf hin). Rein dekorative Bilder im Template: `alt=""` |
| Genau eine `h1` je Seite, Überschriften ohne Sprünge | B | Reihenfolge `h1 → h2 → h3` prüfen |
| Bereiche (Landmarks) | B | `header`, `nav`, `main`, `footer` vorhanden? |
| Farbkontraste | B | Text zu Hintergrund mindestens 4,5 : 1, große Schrift 3 : 1. Abweichungen mit konkretem Farbvorschlag nennen – Designänderung, also fragen. Häufiger Fall: hellgraue Nebentexte (z. B. `#9a9a9a` auf Weiß); Vorschlag `#767676` |
| Sichtbarer Fokus | B | Ist bei Tastaturbedienung erkennbar, wo man ist? `outline: none` ohne Ersatz ist ein Befund |
| Sprunglink „Zum Inhalt“ | B | empfohlen |
| Verständliche Linktexte | B | „Mehr erfahren“ nur mit Zusammenhang; sonst ergänzen |
| Karten als Links | B | Ist eine ganze Karte anklickbar, soll sie ein `<a>` sein – kein `div` mit Klick-Skript |
| Symbol-Knöpfe | B | Knöpfe nur mit Symbol (Menü, Suche, Schließen) brauchen einen zugänglichen Namen (`aria-label`) |
| Knöpfe sind `<button>`, Links sind `<a>` | B | Klick-Elemente ohne passendes Element melden |
| Bewegung | B | Animationen respektieren `prefers-reduced-motion` |
| Zoom | B | `user-scalable=no` oder `maximum-scale=1` im Viewport entfernen |
| Mobile Bedienung | B | Tippflächen mindestens etwa 44 × 44 px |

## SEO

| Punkt | Art | Prüfung / Vorschlag |
|---|---|---|
| `<title>` und Meta-Description | A | Der Core setzt beides |
| Description je Seite gefüllt | B | jede veröffentlichte Seite, etwa 50–160 Zeichen, eigener Text je Seite (Redaktion) |
| Eindeutige Seitentitel | B | keine zwei Seiten mit gleichem Titel |
| Lesbare Adressen | A/B | Slugs aus dem Titel; kurz und sprechend |
| Canonical-Link | A, braucht Angabe | Nur mit `baseUrl` in `config/site.json`. Frage nach der künftigen Domain |
| `robots.txt` | Übergang | in `static/robots.txt`, auf Wunsch mit Verweis auf eine Sitemap |
| Sitemap | C | noch nicht automatisch. Vermerken |
| Open Graph (Vorschau beim Teilen) | C / Übergang | Eine feste, websiteweite Angabe (Bild, Name) im Template ist möglich; seitenbezogen erst mit Core-Unterstützung |
| Bildgrößen | A / B | Der Core verkleinert nur Bilder, die im Backend hochgeladen werden. Bilder aus der Erstbefüllung und aus `assets/` bleiben, wie sie sind: große Dateien (über etwa 500 KB oder 2000 px) melden; Empfehlung an die Redaktion, sie einmal über das Backend neu hochzuladen |
| Lazy Loading | B | `loading="lazy"` für Bilder außerhalb des ersten Bildschirms vorschlagen |
| Schriften | B | lokal und nur benötigte Schnitte |

## KI-SEO – auffindbar für KI-Systeme

KI-Assistenten lesen Websites anders als Suchmaschinen: Sie brauchen klaren, gut gegliederten Text und eindeutige Fakten.

| Punkt | Art | Prüfung / Vorschlag |
|---|---|---|
| Klare Struktur | B | sinnvolle Überschriften, Absätze, Listen. Wichtige Inhalte als Text, nicht nur in Bildern oder Skripten |
| Eindeutige Fakten | B | Name, Angebot, Ort, Kontakt, Öffnungszeiten als Text auf der Seite – nicht nur in Grafiken |
| `llms.txt` | Übergang | Eine kurze Markdown-Übersicht der Website (Wer, Was, wichtigste Seiten mit Links) in `static/llms.txt`. Biete an, sie zu schreiben, und weise darauf hin, dass sie bei inhaltlichen Änderungen von Hand aktualisiert werden muss |
| Strukturierte Daten (JSON-LD, z. B. `Organization`, `LocalBusiness`) | C | noch nicht aus Inhalten erzeugbar. Feste Angaben im Template würden bei Änderungen veralten – deshalb vermerken statt einbauen, außer der Mensch wünscht es ausdrücklich |
| Zugriff für KI-Crawler | B / Entscheidung | Ob KI-Crawler die Seite lesen dürfen, entscheidet der Mensch. Erkläre kurz Vor- und Nachteile; Umsetzung über `static/robots.txt` |

## Am Ende

- Halte alle Befunde mit Stufe und Entscheidung in `PROJEKT.md` fest.
- Umgesetztes erneut mit `pruefen.html` und dem Vergleich zum Prototyp prüfen.
- Punkte der Art C gesammelt unter „Offene Punkte – Core“ – sie zeigen, was das System als Nächstes lernen sollte.
