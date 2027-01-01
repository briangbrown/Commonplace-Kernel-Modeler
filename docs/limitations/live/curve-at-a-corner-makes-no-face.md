# An outline closed with an arc makes no face at the corner of a solid

| | |
| --- | --- |
| What you see | When an outline with an arc in it touches a solid at one corner only, its lines are drawn but no face appears, and no message says why. The panel counts the solid as open until those lines are erased. |
| Cause | Kernel. It makes no face there, and Plumbline notices this only for a rectangle, a circle and an outline of straight lines: see [workaround 5](../../architecture/kernel-workarounds.md#workaround-5-a-closed-outline-that-touches-a-solid-at-one-corner-makes-no-face-and-no-notice-says-so). |
| What to do instead | Draw the outline away from the solid, make it a group with G, and move the group to the corner. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "an outline closed with an arc makes a face on its own, and none at the corner of a box" |
| Ended by | [D015-5](../../designs/D015-modeling-tools.md#work-items) |
