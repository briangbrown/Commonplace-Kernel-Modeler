# Undo goes back 48 steps at most

| | |
| --- | --- |
| What you see | In most groups, and in a model that was opened or restored, Undo goes back 42 steps. Some edits, such as a push that first moves other faces into a group, count as two. The status line says when an edit made the list shorter. |
| Cause | Plumbline. It keeps a list of its own, because the kernel keeps too few steps of some models: see [workaround 8](../../architecture/kernel-workarounds.md#workaround-8-a-clone-and-a-loaded-model-have-histories-of-their-own-of-50-steps). |
| What to do instead | Save a file before a long change that you may want to take back. |
| Test | [`tests/core/undo.test.mjs`](../../../tests/core/undo.test.mjs), "sixty pushes of a new model leave 48 steps, and each undoes and redoes exactly", and [`tests/core/undo.test.mjs`](../../../tests/core/undo.test.mjs), "inside a group, which has a shorter history in the kernel, 42 steps are left", and [`tests/core/undo.test.mjs`](../../../tests/core/undo.test.mjs), "a model that was opened keeps 42 steps too" |
| Ended by | [D004-5](../../designs/D004-command-model.md#work-items) counts what you do instead of the steps of the kernel. |
