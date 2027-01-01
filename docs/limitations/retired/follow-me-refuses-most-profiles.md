# Follow Me refused most profiles that are not square

| | |
| --- | --- |
| What you see | Nothing any more. Most profiles other than an upright square were refused, and so were some closed paths, with a message. |
| Cause | Kernel. Its sweep can turn, mirror or move a profile, and takes no closed path. Plumbline works around both: see workarounds [2](../../architecture/kernel-workarounds.md#workaround-2-sweep-centers-the-profile-on-the-path-and-turns-it) and [3](../../architecture/kernel-workarounds.md#workaround-3-sweep-refuses-a-closed-path). |
| What to do instead | Nothing. Use Follow Me. What it still refuses is in [another entry](../live/follow-me-needs-a-fitting-profile.md). |
| Test | [`tests/core/wrong-results.test.mjs`](../../../tests/core/wrong-results.test.mjs), "Follow Me turns, mirrors or moves no profile: the 216 cases of KA-1" |
| Ended by | [D015-1](../../designs/D015-modeling-tools.md#work-items) |
