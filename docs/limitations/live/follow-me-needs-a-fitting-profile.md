# Follow Me takes only a profile that is square to its path, fits around it and has no hole

| | |
| --- | --- |
| What you see | A profile is refused, with a message, when it is more than a degree off square to the edge of the path that is nearest to it, when it stands past the end of an open path or far outside a closed one, when the solid would run into itself or touch itself, and when it has a hole, such as a pipe. |
| Cause | Plumbline. It refuses what would be a wrong solid. The kernel's sweep fails for a profile with a hole. |
| What to do instead | Draw the profile square to an edge of the path and beside it, and small enough for the corners and gaps of the path. For a pipe, follow the outline and the hole as two solid profiles, then use Subtract. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "Follow Me refuses a profile that is slanted, past the end of its path, too large for it, or has a hole" |
| Ended by | Nothing is planned yet. |
