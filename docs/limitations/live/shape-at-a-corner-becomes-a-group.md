# A shape that touches a solid only at a corner becomes a group

| | |
| --- | --- |
| What you see | A rectangle, a circle or an outline of straight lines that touches a solid at one corner only is drawn in a group of its own, and the status line says so. |
| Cause | Kernel. It makes no face there, so Plumbline draws the shape apart: see [workaround 5](../../architecture/kernel-workarounds.md#workaround-5-a-closed-outline-that-touches-a-solid-at-one-corner-makes-no-face-and-no-notice-says-so). |
| What to do instead | Double-click the group to go on with the shape, for example to push it up. |
| Test | [`tests/scenarios/solids.spec.mjs`](../../../tests/scenarios/solids.spec.mjs), "rectangle touching a box at one corner" |
| Ended by | Nothing planned, because the kernel behaves this way by design. |
