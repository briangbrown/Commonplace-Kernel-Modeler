# Copied faces and lines become a group

| | |
| --- | --- |
| What you see | A copy of faces or lines, made with Ctrl or Option in Move or Rotate, is a group of its own, and the status line says so. A copied window outline therefore does not divide the wall it lands on, and pushing it cuts no opening. |
| Cause | Kernel. It has no way to copy geometry: see [workaround 6](../../architecture/kernel-workarounds.md#workaround-6-no-verb-copies-geometry-between-models). |
| What to do instead | Draw each outline on the wall itself. |
| Test | [`tests/core/limitations.test.mjs`](../../../tests/core/limitations.test.mjs), "a copied window outline is a group of its own, and pushing it leaves the wall whole" |
| Ended by | [D016-6](../../designs/D016-objects.md#work-items) |
