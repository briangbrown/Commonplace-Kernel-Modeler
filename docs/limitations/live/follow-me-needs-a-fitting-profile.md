# Follow Me takes only a profile that is square to its path, fits around it and has no hole

| | |
| --- | --- |
| What you see | A profile is refused, with a message, when it is not square to the edge of the path that is nearest to it, when it stands past the end of an open path or far outside a closed one, when the solid would run into itself or touch itself, and when it has a hole, such as a pipe. |
| Cause | Plumbline. It refuses what would be a wrong solid. The kernel's sweep fails for a profile with a hole. |
| What to do instead | Draw the profile square to an edge of the path and beside it, and small enough for the corners and gaps of the path. For a pipe along an open path, follow the outline alone, then draw the hole on the end of the result and follow the same path: that cuts it out. Around a closed path, follow the outline and make the result a group with G, do the same with the hole, then use Subtract. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "Follow Me refuses a profile that is slanted, past the end of its path, too large for it, or has a hole", [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "a pipe is made by following its outline, and then its hole on the end of that", and [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "a pipe around a closed path is made of two groups with Subtract" |
| Ended by | Nothing is planned yet. |
