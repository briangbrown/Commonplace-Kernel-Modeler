# Intersect is refused when two groups do not overlap

| | |
| --- | --- |
| What you see | A message says that the intersection is empty, and both groups stay as they are. |
| Cause | Kernel. Nothing would be left, and it does not make an empty solid. |
| What to do instead | Move one group into the other first. |
| Test | [`tests/core/rollback.test.mjs`](../../../tests/core/rollback.test.mjs), "refused at the third step: a shared group gets a definition of its own, then the kernel refuses to intersect" |
| Ended by | Nothing planned, because there is no solid to give. |
