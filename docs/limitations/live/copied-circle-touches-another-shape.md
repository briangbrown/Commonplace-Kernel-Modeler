# A circle cannot be copied to where it just touches another shape

| | |
| --- | --- |
| What you see | Copy or move a circle on a wall so that it touches another circle or a line at a single point, for example with a distance of exactly its diameter. Plumbline refuses, and says that the kernel could not divide the face. A circle that Scale made an ellipse is copied, but lies on the wall twice. |
| Cause | Kernel. It adds the circle and leaves the wall under it whole, so a push would cut no opening. It has no function that draws an ellipse. |
| What to do instead | Leave a small gap between the two, or let them overlap. In the open, where no face lies under them, circles may touch. Delete the copy of an ellipse once, and push what is left. |
| Test | [`tests/core/loose-copies.test.mjs`](../../../tests/core/loose-copies.test.mjs), "a circle that would touch another one on a wall is refused, and one beside it in the open is not" |
| Ended by | Nothing is planned yet. |
