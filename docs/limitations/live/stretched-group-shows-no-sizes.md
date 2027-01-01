# Inside a stretched group, sizes are not shown and some tools do not work

| | |
| --- | --- |
| What you see | Inside a group that was stretched along one axis with Scale, the panel shows no sizes, and Circle and Arc are refused. Offset, Follow Me, a push of a sloped face and a rectangle on one can come out otherwise than you gave them. A message says so. |
| Cause | Plumbline. It edits the group in the shape it had before the stretch. |
| What to do instead | Measure with Tape Measure, which is right everywhere. Draw on sloped faces with Line. Draw circles and arcs outside the group. |
| Test | [`tests/core/wrong-results.test.mjs`](../../../tests/core/wrong-results.test.mjs), "in a stretched group, a size that comes out otherwise is flagged, and one that is right is not: BUG-6" |
| Ended by | [D010-9](../../designs/D010-document-model.md#work-items) |
