#!/usr/bin/env bash
# Ersetzt nur Systemdateien in einem bestehenden Projektordner
# durch den Inhalt eines frisch erzeugten Nutzerpakets.
#
# Nutzung:
#   werkzeuge/projekt-aktualisieren.sh <projektordner>
#
# Projektdaten (config/, schemas/, templates/, assets/, content/, static/,
# _prototype/, dist/, PROJEKT.md, REDAKTION.md, …) bleiben unberührt.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [[ "${1:-}" == "" ]]; then
  echo "Nutzung: werkzeuge/projekt-aktualisieren.sh <projektordner>" >&2
  exit 1
fi

TARGET="$1"
if [[ "$TARGET" != /* ]]; then
  TARGET="$(pwd)/$TARGET"
fi

if [[ ! -d "$TARGET" ]]; then
  echo "FEHLER: Zielordner fehlt: $TARGET" >&2
  exit 1
fi

if [[ ! -f "$TARGET/config/site.json" ]]; then
  echo "FEHLER: Kein Projekt (config/site.json fehlt): $TARGET" >&2
  exit 1
fi

# Werkstatt (dieses Repo) und Prüfstände nicht anfassen
if [[ -d "$TARGET/tests" && -d "$TARGET/beispiel" ]]; then
  echo "FEHLER: Das Ziel ist die Werkstatt (tests/ + beispiel/), kein Projekt." >&2
  exit 1
fi
if [[ -d "$TARGET/erwartet" ]]; then
  echo "FEHLER: Das Ziel ist ein Prüfstand (erwartet/ vorhanden)." >&2
  exit 1
fi

TMP="$(mktemp -d "${TMPDIR:-/tmp}/kbs-update.XXXXXX")"
cleanup() {
  rm -rf "$TMP"
}
trap cleanup EXIT

echo "Frisches Paket erzeugen …"
bash "$ROOT/werkzeuge/paket-erstellen.sh" "$TMP/paket"

SYSTEM_ITEMS=(
  core
  ki
  .cursor
  admin.html
  pruefen.html
  start.html
  SPEC.md
  LICENSE
  CLAUDE.md
  AGENTS.md
)

echo
echo "Es werden ersetzt (aus dem frischen Paket):"
for item in "${SYSTEM_ITEMS[@]}"; do
  if [[ -e "$TMP/paket/$item" ]]; then
    echo "  - $item"
  else
    echo "FEHLER: Fehlt im Paket: $item" >&2
    exit 1
  fi
done
echo
echo "Unberührt bleiben u. a.: config/, schemas/, templates/, assets/, content/,"
echo "static/, _prototype/, dist/, PROJEKT.md, REDAKTION.md"
echo
echo "Ziel: $TARGET"

for item in "${SYSTEM_ITEMS[@]}"; do
  src="$TMP/paket/$item"
  dst="$TARGET/$item"
  if [[ -d "$src" ]]; then
    rm -rf "$dst"
    cp -R "$src" "$dst"
  else
    cp "$src" "$dst"
  fi
done

VERSION="?"
if [[ -f "$TARGET/core/lib/kbs.js" ]]; then
  VERSION="$(sed -n "s/.*version: *'\\([^']*\\)'.*/\\1/p" "$TARGET/core/lib/kbs.js" | head -1)"
fi

echo
echo "Fertig. Systemdateien aktualisiert (KBS.version: ${VERSION})."
echo "Projektdaten wurden nicht verändert."
