# Painting one copy of a group paints them all

| | |
| --- | --- |
| What you see | Click one of several copies with the Paint tool, and all of them change color. |
| Cause | Plumbline. Copies share one shape, and the paint is kept with the shape. |
| What to do instead | Select the copy and press Make unique before you paint it. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "painting a copy paints the original too, until the copy is made unique" |
| Ended by | [D018-3](../../designs/D018-materials.md#work-items) |
