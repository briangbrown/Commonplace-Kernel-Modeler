# Joining a solid to walls was refused when it stood on their floor

| | |
| --- | --- |
| What you see | Nothing any more. Union and Explode were refused when a solid stood on the floor inside walls and touched or crossed a wall. The same went for a house and a garage that stand on one flat ground. |
| Cause | Kernel. It lets no two faces lie on each other, as the bottom of the solid and the floor below it would. Plumbline now cuts the place of the solid out of the floor first ([workaround 19](../../architecture/kernel-workarounds.md#workaround-19-unite-refuses-a-solid-that-stands-on-a-flat-face-at-a-wall)). |
| What to do instead | Nothing. Combine the solids where they stand. The floor is joined to the new solid, and a line from it across the floor divides that. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "Union and Explode join a box that stands on the floor of a room and goes through a wall" |
| Ended by | [ADR-0051](../../decisions/0051-no-automatic-groups.md), which made every floor a part of the model |
