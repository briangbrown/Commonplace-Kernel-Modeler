# Explode works only with closed solids

| | |
| --- | --- |
| What you see | Explode is refused, with a message, when the group holds an open shape, or when a loose face or line lies in the model outside the groups. |
| Cause | Plumbline. It unites the solids of the group with those of the model, and takes nothing else. |
| What to do instead | Make the loose faces and lines a group of their own, or erase them. To change an open group, double-click it and edit it from inside. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "Explode refuses an open group, and a closed one beside a loose face or line" |
| Ended by | [D015-6](../../designs/D015-modeling-tools.md#work-items) |
