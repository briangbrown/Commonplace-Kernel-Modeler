# Explode needs a solid in the group and in the model

| | |
| --- | --- |
| What you see | Explode is refused, with a message, when the group holds no closed solid, or when the model outside the groups holds faces or lines but no closed solid. Flat faces and lines beside a solid do not matter. |
| Cause | Plumbline. It unites the group with the model, and the kernel unites only with a model that holds a solid. |
| What to do instead | Close the shape in the group first, or double-click the group and edit it from inside. If the model holds only loose faces and lines, make them a group of their own, or erase them. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "Explode refuses a group without a solid, and any group while the model holds only loose faces or lines" |
| Ended by | [D015-6](../../designs/D015-modeling-tools.md#work-items) |
