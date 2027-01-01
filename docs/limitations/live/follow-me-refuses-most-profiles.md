# Follow Me refuses most profiles that are not square

| | |
| --- | --- |
| What you see | Most profiles other than an upright square are refused, and so are some closed paths, with a message. A profile more than a degree off square to its path is always refused. |
| Cause | Kernel. Its sweep can turn, mirror or move a profile, and takes no closed path: see workarounds [2](../../architecture/kernel-workarounds.md#workaround-2-sweep-centers-the-profile-on-the-path-at-the-mean-of-its-corners) and [3](../../architecture/kernel-workarounds.md#workaround-3-sweep-refuses-a-closed-path). Plumbline refuses a solid that came out wrong. |
| What to do instead | On a straight path, push the profile with Push/Pull. Around corners, use an upright square, or draw the profile at another edge of the path. |
| Test | [`tests/core/wrong-results.test.mjs`](../../../tests/core/wrong-results.test.mjs), "Follow Me turns, mirrors or moves no profile: the 216 cases of KA-1" |
| Ended by | [D015-1](../../designs/D015-modeling-tools.md#work-items) |
