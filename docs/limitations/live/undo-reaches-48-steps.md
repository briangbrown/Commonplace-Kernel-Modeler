# Undo goes back 48 steps at most

| | |
| --- | --- |
| What you see | Undo goes back 48 edits, in a new model, in an opened one and inside a group. Edits that take the kernel very many steps could make the list shorter. The status line would say so. |
| Cause | Plumbline. It keeps a list of its own, and drops the oldest edit before the kernel could forget it: see [workaround 8](../../architecture/kernel-workarounds.md#workaround-8-a-clone-and-a-loaded-model-have-histories-of-their-own-of-50-steps). |
| What to do instead | Save a file before a long change that you may want to take back. |
| Test | [`tests/core/undo.test.mjs`](../../../tests/core/undo.test.mjs), "sixty pushes of a new model leave 48 steps, and each undoes and redoes exactly", and [`tests/core/undo.test.mjs`](../../../tests/core/undo.test.mjs), "an edit of more steps than the kernel has room for makes the list shorter, and says so" |
| Ended by | [D034-2](../../designs/D034-history.md#work-items) keeps every edit in the browser, so that Undo reaches them all, up to a limit of room. |
