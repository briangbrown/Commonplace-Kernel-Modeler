# ADR-0002 The kernel makes all geometry

| | |
| --- | --- |
| Status | Accepted, in part superseded by [ADR-0028](0028-messages-travel-as-codes.md): the text that the user sees when an edit is refused |
| Date | 2026-12-29 |
| Source | Founding brief, 29 December 2026 (held by the owner) |

## Context

Plumbline must produce exact, valid solids.
Writing a solid modeler is a product of its own.
The kernel offers editing verbs that either succeed or refuse and leave the model unchanged.

## Decision

- **D1.** Every face, edge and solid is made and edited by verbs of `@commonplace-technologies/kernel`. Plumbline never builds or edits a solid itself.
- **D2.** three.js only draws what the kernel tessellates.
- **D3.** A refused edit changes nothing, and the user sees the kernel's message.
- **D4.** Where the kernel falls short, Plumbline combines the kernel's own verbs. Each case is in the [workaround register](../architecture/kernel-workarounds.md).

## Consequences

- Geometry is exact, and a refused edit is harmless.
- The whole kernel interface is experimental until 2027-Q2 (KA-2), and ten of the 14 sections of `app.js` call it directly (ARCH-6).
- Edits and previews are as fast as the kernel allows, and they block the page (KA-3, PERF-3).
- A feature without a verb, such as mirror or a section cut, must be built above the kernel (KA-10).
- The kernel can accept a wrong result: its check misses a solid that passes through itself (KC-1).

## Rejected alternatives

The brief records no alternatives.
The rule excludes these, and the reasons are inferred.

- **Geometry code of our own.** It would repeat the kernel's work and its risks.
- **Editing display meshes.** Triangles lose exact curves and closed solids.

## In the code

- `package.json`: both kernel packages pinned to exactly 0.2.1.
- `src/packages.ts`: the only kernel imports, but for the worker `src/hosts/browser/runner-worker.js`, which loads a document to try it.
- `src/app.js`: `Tx.k` and `must` run verbs and turn refusals into messages; `ops` and `buildSample` hold the editing calls; `buildGeo` draws kernel frames.
- `tests/scenarios/`: the scenarios compare volumes, and the kernel's `validate` runs after every edit of each.
