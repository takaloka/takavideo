set -e
python compile.py
python -c "import pathlib; print(pathlib.Path('editor.html').read_text().split('<script>')[-1].split('</script>')[0])" > /tmp/check.js
node --check /tmp/check.js
bash scripts/build.sh
node scripts/validate-artifact.mjs
