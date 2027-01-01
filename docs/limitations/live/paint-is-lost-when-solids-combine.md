# Paint is lost when solids are combined

| | |
| --- | --- |
| What you see | Union, Subtract and Intersect keep the paint of the first group, and every face that comes from the second is unpainted. Explode loses the paint of the group, unless nothing is in the model outside the groups. What Follow Me makes is unpainted, even from a painted profile. |
| Cause | Plumbline. It keeps the paint itself, because the kernel cannot set a color, and follows it within one shape only: see [workaround 7](../../architecture/kernel-workarounds.md#workaround-7-no-verb-sets-the-color-of-a-face). |
| What to do instead | Combine the solids first, then paint. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "paint of the second group is lost in a union, a subtraction and an intersection", and [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "Explode and Follow Me lose the paint" |
| Ended by | [D018-1](../../designs/D018-materials.md#work-items) |
