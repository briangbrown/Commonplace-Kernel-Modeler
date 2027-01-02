# A shape drawn around a round solid gets no hole for it

| | |
| --- | --- |
| What you see | Draw a rectangle on the ground around a solid with a round bottom, such as a column. The new face has no hole there, so it lies under the solid as a second face. Around a solid with straight sides it gets its hole. |
| Cause | Kernel. An outline around a solid makes no face, and the way around that needs corners: see [workaround 5](../../architecture/kernel-workarounds.md#workaround-5-a-closed-outline-makes-no-face-at-the-corner-of-a-solid-or-around-one). |
| What to do instead | Draw the rectangle first, and the circle on it. Pulling the ground up works either way. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "a rectangle around a round solid gets no hole for it, unless it is drawn first" |
| Ended by | Nothing is planned yet. |
