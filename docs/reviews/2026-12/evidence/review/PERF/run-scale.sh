#!/bin/bash
# Runs the scaling series sequentially (one browser at a time). Output: out/scale-<variant>-<N>.json and out/scale.log
cd "$(dirname "$0")"
: > out/scale.log
for n in 10 50 200 1000; do
  for v in root inst defs; do
    echo "=== $v $n  $(date +%T)  load $(cut -d' ' -f1 /proc/loadavg)" >> out/scale.log
    timeout 1500 node scale.mjs $v $n >> out/scale.log 2>&1 || echo "[$v $n] exit code $?" >> out/scale.log
  done
done
echo "=== done $(date +%T)" >> out/scale.log
