# ADR-0006 A document is a root model plus groups that share definitions

| | |
| --- | --- |
| Status | Superseded by [ADR-0031](0031-definitions-and-instances-that-nest.md) |
| Date | 2026-12-29 |
| Source | Founding brief, 29 December 2026 (held by the owner) |

## Context

Buildings repeat parts, such as posts and windows.
Users expect to change one copy and see all of them change.
They also expect grouped geometry not to merge with what it touches.

## Decision

- **D1.** A document is one root model and a flat list of groups.
- **D2.** A group is a placement: a matrix and a link to a definition. A definition holds a kernel model, its face colors and a name.
- **D3.** Copies share one definition, so editing one edits all. "Make unique" gives a copy its own.
- **D4.** Double-clicking a group enters it. Edits then apply to its definition, in its own coordinates, and the rest of the model fades.

## Consequences

- Repeated parts are cheap, and edits inside a small group stay fast (PERF-5).
- Groups are one level deep, and new shapes that need a group of their own land at the top level even while a group is edited (FEAT-3).
- Clones keep their ids, so a face id means nothing without its definition (API-18, ARCH-7).
- Painting one copy paints all (FEAT-21).
- A group stretched on one axis measures and draws wrongly inside (BUG-6).
- Unused definitions stay in memory (ARCH-24).

[D010](../designs/D010-document-model.md) proposes to replace this rule.

## Rejected alternatives

The brief records no alternatives.
The rule excludes these, and the reasons are inferred.

- **One model for everything.** Touching parts would merge, and copies could not follow each other.
- **Independent copies.** Each repeated part would have to be edited by hand.

## In the code

- `src/app.js`: `doc`, `Part`, `defOf` and `ctx` hold the structure; `groupFrom`, `ops.makeGroup` and `ops.makeUnique` create definitions; `enterGroup` and `exitGroup` change the context; `serializeDoc` saves it.
- `tests/scenarios/groups.spec.mjs` checks shared definitions and Make unique.
