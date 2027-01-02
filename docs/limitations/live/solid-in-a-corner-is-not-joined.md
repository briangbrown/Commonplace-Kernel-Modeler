# Union and Explode do not join a solid that fills the corner between two others

| | |
| --- | --- |
| What you see | Two solids touch only along an upright line, as two squares of a chessboard do. You explode a third one into the corner between them, or unite it with them. That is refused with a message, and nothing is changed. |
| Cause | Kernel. Its union leaves such a solid apart without saying so. It is in the [kernel requests](../../architecture/kernel-requests.md#unite-a-solid-between-two-that-touch-along-a-line). |
| What to do instead | Draw the solid there and pull it up with Push/Pull, which joins it. |
| Test | [`tests/core/joining.test.mjs`](../../../tests/core/joining.test.mjs), "Explode and Union refuse a solid in the corner between two that touch only along a line, and Push/Pull joins it" |
| Ended by | Nothing is planned yet. |
