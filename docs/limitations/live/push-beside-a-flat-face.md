# Pushing one part of a divided face that is connected to a wall or a solid leaves an open shape

| | |
| --- | --- |
| What you see | One half of a divided rectangle does not become a solid when you push it, if the rectangle is connected to a wall or to a solid, such as the building that it extends. A message says so. In a drawing that is flat as a whole, the parts beside it move into a group of their own, and the push gives a solid. |
| Cause | Kernel. It leaves out the bottom of a face that is joined to others: see [workaround 1](../../architecture/kernel-workarounds.md#workaround-1-a-push-leaves-the-solid-open-beside-another-flat-face), which covers shapes that lie in one plane. |
| What to do instead | Undo, make the face a group with G, then double-click the group and push the face there. Inside a group, where G is refused, undo, erase the faces and lines beside the face, then push it again. |
| Test | [`tests/core/wrong-results.test.mjs`](../../../tests/core/wrong-results.test.mjs), "a push beside a flat face of a shape with a wall warns, and what the warning says gives the solid: BUG-9" |
| Ended by | Nothing is planned yet here. The kernel's project is asked for [a push that closes the solid](../../architecture/kernel-requests.md#a-push-beside-flat-faces-closes-the-solid). |
