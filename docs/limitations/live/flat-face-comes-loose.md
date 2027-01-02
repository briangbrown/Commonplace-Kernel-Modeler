# A flat face can stay behind when the solid beside it moves

| | |
| --- | --- |
| What you see | You pull a face that lies between a solid and a flat face, such as the middle one of three rooms. The flat face stays at the edge of the solid, but is no longer joined to it. When you then move the solid, the flat face stays behind. |
| Cause | Kernel. Plumbline unites such a pull with the solid, and no verb of the kernel joins a flat face to a solid that it only touches. |
| What to do instead | Pull the flat face too, which joins it. Or select it together with the solid before you move them. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "a flat face beside a part that is pulled next to a solid stays behind when the solid moves, until it is pulled too" |
| Ended by | Nothing is planned yet. |
