# A flat face stayed behind when the solid beside it moved

| | |
| --- | --- |
| What you see | Nothing any more. You pulled a face that lay between a solid and a flat face, such as the middle one of three rooms, and later moved the solid. The flat face stayed behind. |
| Cause | Kernel. Plumbline unites such a pull with the solid, and the kernel joins no flat face to a solid that it only touches. Plumbline now moves the flat face a little away and back, which joins it ([workaround 20](../../architecture/kernel-workarounds.md#workaround-20-unite-joins-no-flat-face-to-the-new-solid)). |
| What to do instead | Nothing. The flat face goes along with the solid. To move the solid alone, make it a group first. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "a flat face beside a part that is pulled next to a solid stays joined to it, and goes along when the solid moves" |
| Ended by | [ADR-0050](../../decisions/0050-a-push-keeps-the-faces-beside-it.md), which keeps the faces beside a pushed one in the model |
