# The title inside a PDF keeps only plain English letters

| | |
| --- | --- |
| What you see | The title inside the file, which a PDF reader may show above the page, reads "K?che" for a group called "Küche". The drawing is right, and has no name on it. |
| Cause | Kernel. Its PDF writer puts a question mark in the place of nearly every other letter. |
| What to do instead | Give the file a name that says what it holds. |
| Test | [`tests/scenarios/security.spec.mjs`](../../../tests/scenarios/security.spec.mjs), "every export is whole and holds the whole model, whatever its groups are called" |
| Ended by | [D021-3](../../designs/D021-drawings-output.md#work-items) |
