#!/usr/bin/env bash
# Erzeugt ein leeres Nutzerpaket.
# Ohne Argument: build/kbs-paket/ (wird geleert und neu befüllt).
# Mit Argument: Zielordner (muss fehlen oder leer sein), z. B.
#   werkzeuge/paket-erstellen.sh ~/Sites/kbs-test-1
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [[ "${1:-}" != "" ]]; then
  OUT="$1"
  if [[ "$OUT" != /* ]]; then
    OUT="$(pwd)/$OUT"
  fi
  if [[ -e "$OUT" ]]; then
    if [[ ! -d "$OUT" ]]; then
      echo "FEHLER: Ziel existiert und ist kein Ordner: $OUT" >&2
      exit 1
    fi
    if [[ -n "$(ls -A "$OUT" 2>/dev/null || true)" ]]; then
      echo "FEHLER: Ziel existiert und ist nicht leer: $OUT" >&2
      exit 1
    fi
  fi
else
  OUT="$ROOT/build/kbs-paket"
  rm -rf "$OUT"
fi

echo "Paket erstellen …"
echo "  Quelle: $ROOT"
echo "  Ziel:   $OUT"

mkdir -p "$OUT"

# --- Stammdateien ---
for f in admin.html start.html pruefen.html SPEC.md CLAUDE.md AGENTS.md; do
  if [[ ! -f "$ROOT/$f" ]]; then
    echo "FEHLER: Fehlt in der Quelle: $f" >&2
    exit 1
  fi
  cp "$ROOT/$f" "$OUT/$f"
done
if [[ -f "$ROOT/LICENSE" ]]; then
  cp "$ROOT/LICENSE" "$OUT/LICENSE"
else
  echo "HINWEIS: LICENSE fehlt in der Quelle – Paket ohne Lizenzdatei." >&2
fi

mkdir -p "$OUT/.cursor/rules"
cp "$ROOT/.cursor/rules/kbs.mdc" "$OUT/.cursor/rules/kbs.mdc"

# --- core/ und ki/ vollständig ---
cp -R "$ROOT/core" "$OUT/core"
cp -R "$ROOT/ki" "$OUT/ki"

# --- Projektordner (LIESMICH nur wo sinnvoll; nicht in assets/media/static) ---
write_liesmich() {
  local dir="$1"
  local text="$2"
  mkdir -p "$OUT/$dir"
  printf '%s\n' "$text" > "$OUT/$dir/LIESMICH.txt"
}

mkdir -p "$OUT/assets" "$OUT/content/media" "$OUT/static"

write_liesmich "_prototype" \
  "Lege hier deinen Design-Prototyp ab (eine HTML-Datei oder ein Ordner mit HTML/CSS/JS). Dieser Ordner wird von der KI nicht verändert."

write_liesmich "templates/partials" \
  "Wiederkehrende Teile (z. B. header.html, footer.html). Die KI legt sie bei der Einrichtung an."

write_liesmich "schemas" \
  "Baupläne der Seitentypen (JSON) und _global.json. Die KI legt Seitentypen bei der Einrichtung an."

write_liesmich "content/pages" \
  "Eine JSON-Datei pro Seite. Die KI befüllt sie nur bei der Erstbefüllung; danach pflegt die Redaktion."

# Minimales gültiges Gerüst (leeres Projekt ist lesbar, aber „noch nicht eingerichtet“)
cat > "$OUT/schemas/_global.json" << 'EOF'
{
  "label": "Globale Inhalte",
  "groups": []
}
EOF

cat > "$OUT/content/global.json" << 'EOF'
{
  "fields": {}
}
EOF

mkdir -p "$OUT/config"
cat > "$OUT/config/site.json" << 'EOF'
{
  "specVersion": 1,
  "name": "",
  "language": "de",
  "baseUrl": ""
}
EOF

# --- Ausschlüsse prüfen ---
FAIL=0
check_absent() {
  local rel="$1"
  if [[ -e "$OUT/$rel" ]]; then
    echo "FEHLER: Ausgeschlossen, aber vorhanden: $rel" >&2
    FAIL=1
  fi
}

check_absent "tests"
check_absent "beispiel"
check_absent "spielwiese"
check_absent "_spike"
check_absent "docs"
check_absent "README.md"
check_absent "Editorial-UX-Skill"
check_absent ".git"
check_absent "werkzeuge"
check_absent "build"
check_absent "assets/LIESMICH.txt"
check_absent "content/media/LIESMICH.txt"
check_absent "static/LIESMICH.txt"

if [[ "$FAIL" -ne 0 ]]; then
  echo "Paket ungültig – Abbruch." >&2
  exit 1
fi

# Pflichtinhalt kurz prüfen
for need in admin.html start.html pruefen.html SPEC.md CLAUDE.md AGENTS.md \
  .cursor/rules/kbs.mdc core/lib/kbs.js ki/SKILL.md config/site.json \
  schemas/_global.json content/global.json \
  _prototype/LIESMICH.txt templates/partials/LIESMICH.txt; do
  if [[ ! -e "$OUT/$need" ]]; then
    echo "FEHLER: Fehlt im Paket: $need" >&2
    FAIL=1
  fi
done

if [[ "$FAIL" -ne 0 ]]; then
  echo "Paket unvollständig – Abbruch." >&2
  exit 1
fi

echo
echo "Fertig: $OUT"
echo "Enthalten (Auszug):"
find "$OUT" \( -type f -o -type d \) -mindepth 1 | sed "s|^$OUT/||" | sort | head -80
COUNT=$(find "$OUT" -type f | wc -l | tr -d ' ')
echo "… insgesamt $COUNT Dateien."
echo
echo "Ausgeschlossen (nicht im Paket): tests/, beispiel/, spielwiese/, _spike/, docs/, README.md, Editorial-UX-Skill/, .git, werkzeuge/"
