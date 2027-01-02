# Deleting a shape can take the wall along, if an arc or a circle is involved

| | |
| --- | --- |
| What you see | You delete a shape that you drew on a wall, and the wall goes too, in two cases. First, the shape or the wall has three straight sides and an arc: an arched door on a wall that is a single face, a window on a single face that is arched itself, or a rectangle over the edge of a round recess or bay, which takes even a side of a solid along. An arched door on a side of a solid goes alone. Second, you delete a circle that touches another circle, that a later window touches at the point where its line begins and ends, or that you drew over a line which runs from a side of the wall and ends on the wall. |
| Cause | Kernel. It should make one face of the shape and the wall, and leaves none: see [the request](../../architecture/kernel-requests.md#erase-a-line-in-a-face-that-has-an-arc). |
| What to do instead | Undo. Then draw a short line away from the circle, or from a straight side of what has the arc, the shape or the wall. Delete the shape, and delete the line. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "a shape deleted from an arched wall takes a single face along, and leaves a solid whole"; [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "an arched shape takes the wall along, unless a line ends on a side of it"; [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "a circle that something touches or crosses takes the side of a solid along, unless a line ends on it" |
| Ended by | Nothing is planned here. The kernel's project is to be asked for [one face in both cases](../../architecture/kernel-requests.md#erase-a-line-in-a-face-that-has-an-arc). |
