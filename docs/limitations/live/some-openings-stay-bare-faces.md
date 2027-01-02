# Some openings are copied as bare faces, and leave a hole when they are deleted

| | |
| --- | --- |
| What you see | A window or a door that was pushed through a wall cuts the wall when you copy it, and the wall closes when you delete it. Some kinds do not. Their copies lie in the wall as bare faces and cut nothing, and Delete leaves the wall open. They are an opening at the very end of a wall, so that it has no side there, one with a curved outline and a step inside, one in a curved wall, and a recess in which something stands that reaches the front of the wall. The same holds for what stands out of a wall at its very end. Two openings that meet only at a corner are copied as they should be, but one of them deleted alone leaves the wall open. |
| Cause | Plumbline. It closes the faces of an opening to a solid, which it cuts out or fills in. It can close only ends that are flat, and at the end of a wall too few faces are left. The kernel does not close an end around something that stands in it, and it cannot fill a corner between two parts of a wall that touch only along a line. |
| What to do instead | For a copy, draw the opening again at the new place and push it through. To close one, undo, or push its bottom or a side until the opening is gone. |
| Test | [`tests/core/openings.test.mjs`](../../../tests/core/openings.test.mjs), "openings of some kinds are copied and deleted as bare faces" |
| Ended by | [D016-11](../../designs/D016-objects.md#work-items) |
