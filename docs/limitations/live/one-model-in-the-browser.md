# The browser keeps only one model

| | |
| --- | --- |
| What you see | New and Open put another model in the place of the one that the browser keeps. When two tabs are open, the first to save a change keeps its work, and the other says that it is no longer saved. |
| Cause | Plumbline. It has one place for a model in the storage of the browser. |
| What to do instead | Save every model that you want to keep as a file, and work in one tab. |
| Test | [`tests/scenarios/saving.spec.mjs`](../../../tests/scenarios/saving.spec.mjs), "New keeps the model it replaces as the previous copy, with the last change before it", and [`tests/scenarios/saving.spec.mjs`](../../../tests/scenarios/saving.spec.mjs), "when two tabs edit, the first to save keeps its work, and the other says that it is not saved" |
| Ended by | [D012-7](../../designs/D012-storage.md#work-items) makes a list of your models, and [D012-8](../../designs/D012-storage.md#work-items) switches to it. |
