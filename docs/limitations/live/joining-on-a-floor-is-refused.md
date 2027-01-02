# Joining a solid to walls is refused when it stands on their floor

| | |
| --- | --- |
| What you see | Union and Explode are refused when a solid stands on the floor inside walls, at the same height, and touches or crosses a wall. The message says what to do, and the model stays as it was. The same goes for a house and a garage that stand on one flat ground. |
| Cause | Kernel. The bottom of the solid and the floor below it would lie on each other, which the kernel does not allow. It is in the [kernel requests](../../architecture/kernel-requests.md#unite-a-solid-that-stands-on-a-floor-at-a-wall). |
| What to do instead | Erase the floor or that part of it, combine the solids, and draw the floor again. Or let the solid reach a little below the floor. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "Union refuses a box that stands on the floor of a room and goes through a wall, until the floor is out of the way" |
| Ended by | Nothing is planned yet. |
