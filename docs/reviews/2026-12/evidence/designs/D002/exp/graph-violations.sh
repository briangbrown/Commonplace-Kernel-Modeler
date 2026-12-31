#!/bin/bash
# The two violations the compiler accepts (V5, V6): does the build-graph check catch them?
HERE=$(cd "$(dirname "$0")" && pwd)
for c in "V5 shell reaches the adapter|src/client/shell/shell.ts|import { faceCount } from \"../../core/kernel/adapter.ts\"; console.log(faceCount)" "V6 view imports the kernel|src/client/view/view.ts|import { Model } from \"@commonplace-technologies/kernel\"; console.log(new Model())"; do
  IFS='|' read -r name file text <<< "$c"
  rm -rf "$HERE/../case" && mkdir "$HERE/../case" && cp -r "$HERE/src" "$HERE/types" "$HERE/build.mjs" "$HERE/../case/" && ln -s $PLUMBLINE/node_modules "$HERE/../case/node_modules"
  printf '%s\n' "$text" >> "$HERE/../case/$file"
  echo "$name -> $(cd "$HERE/../case" && node build.mjs 2>&1 | grep 'boundary problems' -A3 | tr '\n' ' ')"
done
