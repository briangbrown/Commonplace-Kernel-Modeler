#!/bin/bash
# Each case applies one violation to a copy of the tree and type-checks it with both compilers.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
run() { # name, file, text-to-append
  local name=$1 file=$2 text=$3
  for v in ts6 ts7; do
    rm -rf "$HERE/../case" && mkdir "$HERE/../case" && cp -r "$HERE/src" "$HERE/types" "$HERE/tsconfig.json" "$HERE/tsconfig.options.json" "$HERE/../case/" && ln -s $PLUMBLINE/node_modules "$HERE/../case/node_modules"
    printf '%s\n' "$text" >> "$HERE/../case/$file"
    out=$(cd "$HERE/../case" && "$HERE/../$v/node_modules/.bin/tsc" -b 2>&1); code=$?
    echo "[$v] $name -> exit $code: $(echo "$out" | grep -o 'error TS[0-9]*: [^.]*' | head -2 | tr '\n' '|')"
  done
}
run "V1 enum in base"                         src/base/result.ts          'export enum Kind { A, B }'
run "V2 type-only upward import (core->client)" src/core/document/doc.ts  'import type { createView } from "../../client/view/view.ts"; export type V = typeof createView'
run "V3 value upward import (core->client)"   src/core/document/doc.ts    'import { createView } from "../../client/view/view.ts"; export const v = createView'
run "V4 DOM used in core"                     src/core/document/doc.ts    'export const el = document.querySelector("#x")'
run "V5 client reaches past the API (shell->adapter)" src/client/shell/shell.ts 'import { faceCount } from "../../core/kernel/adapter.ts"; export const f = faceCount'
run "V6 kernel imported outside the adapter"  src/client/view/view.ts     'import { Model } from "@commonplace-technologies/kernel"; export const m = new Model()'
run "V7 clock read in core"                   src/core/document/doc.ts    'export const t = Date.now() + Math.random()'
run "V8 parameter property (not erasable)"    src/base/result.ts          'export class P { constructor(public x: number) {} }'
run "V9 window used in core"                  src/core/api/index.ts       'export const w = typeof window === "undefined" ? 0 : window.innerWidth'
