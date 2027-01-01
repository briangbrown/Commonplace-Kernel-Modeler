# ADR-0011 The first version leaves out guides, section planes, nested groups and curved Follow Me paths

| | |
| --- | --- |
| Status | Accepted, in part superseded by [ADR-0036](0036-beyond-the-founding-brief.md): guides, section planes and groups inside groups |
| Date | 2026-12-29 |
| Source | Founding brief, 29 December 2026 (held by the owner) |

## Context

The first version was to be complete and working, built in one pass.
Each of these features adds saved data, display rules or geometry cases that the core tools do not need.

## Decision

The first version does not include:

- **D1.** guides;
- **D2.** section planes;
- **D3.** groups inside groups;
- **D4.** Follow Me along curved or non-flat paths. Flat paths of straight edges, open or closed, are supported. Any other path gets a clear message.

## Consequences

- The document model, picking and undo stay simple.
- The inside of a building cannot be seen or worked on without moving parts away (FEAT-1).
- Buildings are nested by nature, and a flat list of groups cannot express that (FEAT-3).
- Work that is not square to the axes is hard to set out (FEAT-4).
- Curved paths are refused by Plumbline, not by the kernel (KA-11). Opening them up needs care, because the kernel's `sweep` can report success with wrong geometry on upright arcs (KA-19).

Owner decision 8 covers the first three; curved paths fall to [D015](../designs/D015-modeling-tools.md).
[D000](../designs/D000-overview.md) proposes to replace this rule.

## Rejected alternatives

The brief records no alternatives.
The rule excludes these, and the reasons are inferred.

- **Include them in the first version.** Each would have delayed a working core.
- **Accept any Follow Me path.** Users would meet failures without an explanation.

## In the code

- `src/app.js`: `ops.makeGroup` refuses to group inside a group; `chainPath` refuses curved, branching and broken paths; `followMeSolid` refuses paths that are not flat. No tool or command exists for guides or sections.
- `docs/limitations/README.md` names guides, section planes and nested groups as features to come, and has an entry for Follow Me.
- `tests/core/limitations.test.mjs` checks the messages for a curved path and for one that is not flat.
