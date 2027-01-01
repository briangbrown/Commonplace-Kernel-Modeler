# Pushing a face beside another flat face leaves an open shape

| | |
| --- | --- |
| What you see | A face that shares an edge with another flat face, such as one half of a divided rectangle, does not become a solid when you push it. A message says so. |
| Cause | Kernel. It leaves out the bottom and the walls below the faces beside it: see [workaround 1](../../architecture/kernel-workarounds.md#workaround-1-a-push-of-a-ring-leaves-its-walls-open-when-a-flat-face-fills-the-hole), which covers one case. |
| What to do instead | Undo, make the face a group with G, then double-click the group and push the face there. |
| Test | [`tests/core/wrong-results.test.mjs`](../../../tests/core/wrong-results.test.mjs), "a push beside a flat face warns, and what the warning says gives the solid: BUG-9" |
| Ended by | [D003-4](../../designs/D003-kernel-boundary.md#work-items) |
