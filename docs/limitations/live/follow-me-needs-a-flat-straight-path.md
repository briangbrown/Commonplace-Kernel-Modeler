# Follow Me takes only flat paths of straight edges

| | |
| --- | --- |
| What you see | A path with an arc or a circle in it is refused, and so is one whose edges do not lie in one plane. A message says why. |
| Cause | Plumbline. It refuses what it cannot make reliably: on an upright arc the kernel can [give a wrong solid without saying so](../../architecture/kernel-requests.md#sweep-along-an-upright-arc). |
| What to do instead | Draw a curve as a run of short straight lines. Follow each flat part of any other path on its own. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "Follow Me refuses a path with an arc, and a path that is not flat" |
| Ended by | [D015-9](../../designs/D015-modeling-tools.md#work-items), for paths with arcs and circles. Nothing is planned yet for a path that is not flat. |
