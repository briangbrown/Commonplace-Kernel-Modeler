#!/usr/bin/env bash
# Fetch the full npm packument for every name in a TSV (group<TAB>name), one request at a time with a pause.
# usage: fetch.sh <candidates.tsv> <outdir> <statusfile>
set -u
LIST="$1"; OUT="$2"; STATUS="$3"
: > "$STATUS"
while IFS=$'\t' read -r group name; do
  [ -z "$name" ] && continue
  safe="${name//\//__}"
  enc="${name//\//%2F}"
  code=$(curl -sS --compressed --max-time 120 -o "$OUT/$safe.json" -w '%{http_code}\t%{size_download}\t%{time_total}' "https://registry.npmjs.org/$enc" 2>>"$OUT/_curl_errors.log")
  printf '%s\t%s\t%s\t%s\n' "$group" "$name" "$safe" "$code" >> "$STATUS"
  sleep 0.35
done < "$LIST"
