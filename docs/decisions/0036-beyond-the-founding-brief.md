# ADR-0036 Plumbline leaves the founding brief in five places: guides, section planes, nested groups, loose copies and New

| | |
| --- | --- |
| Status | Accepted, in part superseded by [ADR-0051](0051-no-automatic-groups.md): copies of loose shapes stay loose, where D4 allowed it |
| Date | 2027-01-01 |
| Source | [D000](../designs/D000-overview.md) owner decision 8, accepted as recommended by the owner's answer "Yes, go straight on" of 1 January 2027 |

## Context

The [founding brief](../reviews/2026-12/founding-brief.md) described a first version.
It put guides, section planes and nested groups out of scope, which became [ADR-0011](0011-first-version-exclusions.md).
It also set two rules of behavior: copied loose geometry becomes a group, and New can be undone.
The review found what these five choices cost a real project:

- The inside of a building cannot be seen or worked on (FEAT-1).
- Groups are one level deep, and buildings are not (FEAT-3).
- Work that is not square to the axes is hard to set out (FEAT-4).
- A copied window outline does not divide the wall, so eight equal windows are drawn eight times (FEAT-6).
- Undo of New keeps the whole earlier document in memory (PERF-13).

## Decision

- **D1.** Guides belong to Plumbline.
- **D2.** Section planes belong to Plumbline.
- **D3.** Groups can hold groups. [ADR-0031](0031-definitions-and-instances-that-nest.md) says how they nest.
- **D4.** A copy of loose faces and edges may stay loose.
- **D5.** New may stop being an undo step, once the earlier document is kept another way. No user loses it unnoticed (D000 rule 1).
- **D6.** An accepted design settles how each one works. Until it is built, the behavior of today stays.

D1 to D3 replace D1 to D3 of ADR-0011.
Its D4 stays in force: Follow Me takes only flat paths of straight edges.
Paths with curves were not among the five.

## Consequences

- Interiors, angled wings and rows of equal windows come within reach.
- The document, its files, picking, display and undo all have to carry more. Files of version 1 cannot hold nesting, guides or section planes.
- D4 and D5 change what users of today's Plumbline know, so release notes must say so.
- Only the nesting is designed and accepted. Guides ([D014](../designs/D014-inference-guides.md)), section planes ([D017](../designs/D017-sections.md)), loose copies ([D016](../designs/D016-objects.md)) and New ([D012](../designs/D012-storage.md)) are in designs still proposed.

## Rejected alternatives

- **Keep the scope of the brief.** Real projects need all five.

## In the code

- Loose copies are built (D016-6), as [ADR-0051](0051-no-automatic-groups.md) has it: `ops.transform` keeps them loose in every case.
- The other four are not: nesting (D010-6) and New (D012-3), Phase 2; guides (D014-7), Phase 3; section planes (D017-1), Phase 4.
- Until then `src/app.js` follows the brief. `ops.makeGroup` refuses a group inside a group, and `ops.replaceDocument` makes New one undo step. No tool makes a guide or a section plane.
- `tests/core/loose-copies.test.mjs` checks the copied window outline, and `tests/scenarios/history.spec.mjs` that New can be undone.
