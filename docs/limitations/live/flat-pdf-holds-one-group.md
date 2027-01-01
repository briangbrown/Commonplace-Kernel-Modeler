# Flat PDF holds one group, or only what is in no group

| | |
| --- | --- |
| What you see | With nothing selected, or with several groups selected, the pattern shows what is in no group, and no group. In a model that is all groups it shows the first one. While you edit a group, it shows only that group. The status line says only that the file was saved. |
| Cause | Plumbline. It lays out the faces of one part of the model. |
| What to do instead | Select one group, press Flat PDF, and do the same for each other group. |
| Test | [`tests/scenarios/files.spec.mjs`](../../../tests/scenarios/files.spec.mjs), "the flat pattern holds the one selected group, or else what is in no group, or else the first group" |
| Ended by | [D021-11](../../designs/D021-drawings-output.md#work-items) |
