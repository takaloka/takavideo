#!/usr/bin/env bash
set -euo pipefail

# `python` is absent on stock macOS and most current distros, so resolve the
# interpreter instead of assuming a name. Override with PYTHON=... when needed.
PY="${PYTHON:-$(command -v python3 || command -v python)}"
if [ -z "$PY" ]; then
  echo "check: no python3 interpreter found (set PYTHON=/path/to/python)" >&2
  exit 1
fi

# A directory, not `mktemp -t ...js`: BSD mktemp appends its suffix after the
# template, which would leave node without a .js extension to parse as ESM.
tmpdir=$(mktemp -d -t takaloka-check.XXXXXXXX)
script="$tmpdir/check.js"
trap 'rm -rf "$tmpdir"' EXIT

"$PY" compile.py
"$PY" -c "import pathlib; print(pathlib.Path('editor.html').read_text().split('<script>')[-1].split('</script>')[0])" > "$script"
node --check "$script"
node tests.mjs
for t in identity server agents orchestra artifact hardening compose story critique person space speech; do node "local/$t.test.mjs"; done
node artifact/bridge.test.mjs
bash scripts/build.sh
node scripts/validate-artifact.mjs

echo "check: build, syntax, tests and artifact all passed"
