#!/usr/bin/env bash
# Read-only counts cited in the DOCS review. Nothing here writes to the repository
# or launches a browser. Usage: bash checks.sh
set -u
REPO=$PLUMBLINE
KERNEL=$KERNEL_CLONE
cd "$REPO" || exit 1

echo "== repository =="
echo "tracked files: $(git ls-files | wc -l)  (markdown: $(git ls-files | grep -c '\.md$'))"
echo "README: $(wc -l < README.md) lines, $(wc -w < README.md) words, $(grep -c '!\[' README.md) images, $(grep -o '](' README.md | wc -l) markdown links"
echo "commits: $(git rev-list --count HEAD)  tags: $(git tag | wc -l)  HEAD: $(git rev-parse --short HEAD)"
echo "docs folder: $([ -d docs ] && echo present || echo absent); agent instruction files: $(git ls-files | grep -c -i -E '(^|/)AGENTS\.md$|instructions\.md$')"
echo "LICENSE/NOTICE/SECURITY/CONTRIBUTING/CHANGELOG tracked: $(git ls-files | grep -c -i -E '^(LICENSE|NOTICE|THIRD_PARTY_NOTICES|SECURITY|CONTRIBUTING|CHANGELOG)')"
echo "package.json: version $(node -p "require('./package.json').version"), license field: $(node -p "String(require('./package.json').license)"), engines: $(node -p "String(require('./package.json').engines)")"

echo; echo "== tolerance-like literals in app.js =="
grep -o -E '\b[0-9]+(\.[0-9]+)?e-[0-9]+\b' app.js | sort | uniq -c | sort -rn | awk '{printf "%s x%s  ", $2, $1; n+=$1} END{print "\ntotal: " n}'

echo; echo "== workaround marks =="
git grep -n -i 'workaround' -- ':!vendor.js' ':!package-lock.json' | cut -d: -f1,2 | tr '\n' ' '; echo
echo "in tests: $(grep -c -i workaround tests/acceptance.mjs)"

echo; echo "== kernel error fields read by app.js =="
echo "error.message: $(grep -c -E 'error\??\.message' app.js) lines ($(grep -n -E 'error\??\.message' app.js | cut -d: -f1 | tr '\n' ' '))"
echo "error.code/kind/stops/cause/violations: $(grep -c -E 'error\??\.(code|kind|stops|cause|violations)' app.js)"

echo; echo "== other message channels =="
echo "alert/confirm/prompt: $(grep -c -E '\b(alert|confirm|prompt)\(' app.js); dialog/toast/aria-live in app.js+index.html: $(cat app.js index.html | grep -c -i -E 'toast|<dialog|aria-live')"
echo "aria-/role attributes: index.html $(grep -o -E 'aria-[a-z]+=|role=' index.html | wc -l), app.js $(grep -o -E "aria-[a-z]+|setAttribute\('role'" app.js | wc -l)"
echo "platform checks in app.js: $(grep -c -i -E 'navigator\.(platform|userAgent)|isMac|macOS' app.js)"
echo "'version' in app.js: lines $(grep -n -i 'version' app.js | cut -d: -f1 | tr '\n' ' ')"

echo; echo "== spelling in tracked text (vendor.js and lock file excluded) =="
FILES=$(git ls-files | grep -v -E '^vendor\.js$|^package-lock\.json$')
for w in color colour center centre meter metre license licence gray grey defense defence behavior behaviour; do
  printf "%s:%s  " "$w" "$(cat $FILES | grep -o -i -E "\b${w}(s|ed|ing)?\b" | wc -l)"; done; echo
grep -n -i -E '\b(colour|centre|metre|licence|grey|defence|behaviour)' $FILES | cut -c1-110

echo; echo "== kernel project documentation (clone at $(git -C "$KERNEL" rev-parse --short HEAD)) =="
cd "$KERNEL" || exit 1
ADRS=$(ls docs/decisions/*.md | grep -v README.md)
echo "decision records: $(echo "$ADRS" | wc -l); titled '# ADR-NNN: ': $(grep -l -E '^# ADR-[0-9]+: ' $ADRS | wc -l); with **Status:** $(grep -l -E '^\*\*Status:\*\*' $ADRS | wc -l)"
for h in Context Decision Consequences 'In the code'; do printf "  '## %s' in %s files\n" "$h" "$(grep -l -E "^## $h" $ADRS | wc -l)"; done
echo "  mention 'superseded': $(grep -l -i 'superseded' $ADRS | wc -l); mention 'amended': $(grep -l -i 'amended' $ADRS | wc -l)"
wc -l $ADRS | grep -v total | awk '{print $1}' | sort -n | awk '{a[NR]=$1} END{print "  lines: min " a[1] ", median " a[int((NR+1)/2)] ", max " a[NR]}'
for f in $ADRS; do wc -w < "$f"; done | sort -n | awk '{a[NR]=$1} END{print "  words: min " a[1] ", median " a[int((NR+1)/2)] ", max " a[NR]}'
echo "guides in docs/kernel: $(ls docs/kernel/*.md | wc -l) files"
echo "limitations: live $(ls docs/limitations/live | wc -l), retired $(ls docs/limitations/retired | wc -l)"
for d in live retired; do for f in docs/limitations/$d/*.md; do wc -w < "$f"; done | sort -n | awk -v d=$d '{a[NR]=$1} END{print "  " d " entry words: median " a[int((NR+1)/2)] ", max " a[NR]}'; done
echo "plans: $(ls docs/plans | wc -l); lines: $(wc -l docs/plans/*.md | grep -v total | awk '{print $1}' | sort -n | tr '\n' ' '); words: $(for f in docs/plans/*.md; do wc -w < "$f"; done | sort -n | tr '\n' ' ')"
echo "top-level: CHANGELOG $(ls | grep -c -i '^CHANGELOG'), AGENTS.md $(ls | grep -c '^AGENTS'), CONTRIBUTING $(ls | grep -c '^CONTRIBUTING'), SECURITY $(ls | grep -c '^SECURITY'), THIRD_PARTY_NOTICES $(ls | grep -c '^THIRD_PARTY')"
echo "doc-check scripts (lines): $(wc -l scripts/limitations-index.mjs scripts/spelling/us-spelling.mjs scripts/kernel/mcp-reference.ts scripts/kernel/ratchets/message-literals.mjs scripts/release-changes.mjs 2>/dev/null | tr -s ' ' | tr '\n' ';')"
echo "workflows: $(ls .github/workflows | wc -l); issue forms: $(ls .github/ISSUE_TEMPLATE | tr '\n' ' ')"
