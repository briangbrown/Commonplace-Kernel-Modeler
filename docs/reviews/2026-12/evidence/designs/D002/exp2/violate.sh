#!/bin/bash
# Each case applies one violation to a copy of the tree and runs the structure check on it.
HERE=$(cd "$(dirname "$0")" && pwd)
run() { # name, file, text-to-append
  rm -rf "$HERE/case" && mkdir "$HERE/case" && cp -r "$HERE/src" "$HERE/layers.json" "$HERE/case/"
  printf '%s\n' "$3" >> "$HERE/case/$2"
  out=$(node "$HERE/check-structure.mjs" "$HERE/case" 2>&1); code=$?
  echo "$1 -> exit $code: $(echo "$out" | head -2 | tr '\n' '|')"
}
run "S1 value import upward (core -> client)"       src/core/document/doc.ts   'import { createView } from "../../client/view/index.ts"; export const v = createView'
run "S2 type-only import upward (core -> client)"   src/core/document/doc.ts   'import type { createView } from "../../client/view/index.ts"; export type V = typeof createView'
run "S3 shell reaches the adapter (value)"          src/client/shell/shell.ts  'import { faceCount } from "../../core/kernel/index.ts"; export const f = faceCount'
run "S4 shell reaches the adapter (type only)"      src/client/shell/shell.ts  'import type { DefinitionHandle } from "../../core/kernel/index.ts"; export type H = DefinitionHandle'
run "S5 kernel imported outside the adapter (value)" src/client/view/view.ts   'import { Model } from "@commonplace-technologies/kernel"; export const m = new Model()'
run "S6 kernel imported outside the adapter (type only)" src/core/document/doc.ts 'import type { Model } from "@commonplace-technologies/kernel"; export type M = Model'
run "S7 kernel subpath outside the adapter"         src/core/api/index.ts      'import { Matrix4 } from "@commonplace-technologies/kernel/math"; export const k = Matrix4'
run "S8 three imported in the core"                 src/core/document/doc.ts   'import { Vector3 } from "three"; export const z = new Vector3()'
run "S9 import past a layer index"                  src/core/api/index.ts      'import { faces as f2 } from "../document/doc.ts"; export const g = f2'
run "S10 re-export from a forbidden layer"          src/base/result.ts         'export { createCore } from "../core/api/index.ts"'
run "S11 on-demand import of a forbidden layer"     src/core/document/doc.ts   'export const later = () => import("../../client/shell/index.ts")'
run "S12 on-demand import with a computed name"     src/client/shell/shell.ts  'export const any = (n: string) => import(n)'
run "S13 node built-in in the core"                 src/core/document/doc.ts   'import fs from "node:fs"; export const r = fs.readFileSync'
run "S14 allowed import inside a comment (no false alarm)" src/core/document/doc.ts '// import { createView } from "../../client/view/index.ts"'
run "S15 clock and randomness read in the core"       src/core/document/doc.ts   "export const t = Date.now() + Math.random()"
run "S16 the same in a page layer (allowed)"         src/client/shell/shell.ts  "export const t2 = Date.now()"
rm -rf "$HERE/case"
