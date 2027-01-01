# A STEP file holds no names and no colors

| | |
| --- | --- |
| What you see | In the program that opens the file, no solid has the name of its group, and paint is missing. Each copy of a group arrives as a solid of its own. |
| Cause | Plumbline. It does not hand the colors over, and the kernel's STEP writer leaves out the names that it is given. |
| What to do instead | Send a picture of the painted model beside the file, and name the parts in the other program. |
| Test | [`tests/scenarios/files.spec.mjs`](../../../tests/scenarios/files.spec.mjs), "STEP reads back as nine closed solids, with the volume and bounds of the model" |
| Ended by | [D018-6](../../designs/D018-materials.md#work-items), for colors. Names wait for the kernel, which [D028-1](../../designs/D028-interoperability.md#work-items) asks for them. |
