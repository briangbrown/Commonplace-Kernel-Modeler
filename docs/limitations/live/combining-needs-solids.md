# Union, Subtract and Intersect need a solid in both groups

| | |
| --- | --- |
| What you see | The command is refused when one of the two groups is only an open shape, such as a flat face or a box without its top. The message says to move a group slightly, which does not help. |
| Cause | Kernel. It combines solids, and an open shape has no inside. |
| What to do instead | Close the open shape first. Double-click its group, then push its flat face into a solid, or draw the face that is missing. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "Union, Subtract and Intersect refuse a group that is only an open shape, until it is closed" |
| Ended by | Nothing planned, because an open shape encloses nothing to combine. |
