# A face drawn alone can turn over

| | |
| --- | --- |
| What you see | When you draw a line up from an edge or a corner of a flat face that belongs to no solid, the face can turn over. It then shows its back, which is blue-gray. |
| Cause | Kernel. It turns the face, and has no way to turn it back. |
| What to do instead | Go on working: only the side that you see has changed, not the shape, and a solid shows only the fronts of its faces. Erase the line before you push the face into a solid, because a line that stays in the wall can keep the solid open. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "a line up from the edge of a lone face turns the face over, and it still pushes into a solid once the line is erased" |
| Ended by | [D015-11](../../designs/D015-modeling-tools.md#work-items) |
