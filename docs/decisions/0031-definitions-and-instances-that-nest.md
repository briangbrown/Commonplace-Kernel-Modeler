# ADR-0031 A document is definitions and instances with random ids, the root is a definition, and definitions nest

| | |
| --- | --- |
| Status | Accepted, in part superseded by [ADR-0042](0042-a-group-is-placed-once.md): copied groups, [ADR-0043](0043-a-stretched-copy-is-edited-as-it-looks.md): stretched copies, and [ADR-0044](0044-ids-are-a-session-name-and-a-count.md): ids |
| Date | 2027-01-01 |
| Source | [D010](../designs/D010-document-model.md) decisions 1, 2 and 8, accepted by the owner's answer "Yes, go straight on" of 1 January 2027 |

## Context

Buildings repeat parts, and users expect a change to one copy to reach them all.
Buildings are also nested, which a flat list of groups cannot express (FEAT-3).
A document has no id, and its other ids hold clock time (COLLAB-5).
A copied kernel model keeps its entity ids, so a face id alone does not name a face (API-18).
A save drops a group definition that has no copy (ARCH-24).

## Decision

- **D1.** A definition is one kernel model with its attributes. The root, which holds ungrouped geometry, is an ordinary one that no instance places.
- **D2.** An instance is a record: the definition it is placed in, the definition it places, and a matrix. It is not part of any geometry, so grouped geometry never merges with what it touches.
- **D3.** A definition may hold instances of any other, at most 32 deep, and never of itself, directly or through others. What is made inside one stays there.
- **D4.** A *component* has a name that no other component has, and stays until the user purges it. A *group* has a name on each instance. The transaction that removes its last instance also removes its definition. No save drops a definition.
- **D5.** All instances of a component share its definition: editing one edits all. "Make unique" gives a copy its own, and so does entering a stretched one ([ADR-0034](0034-stretch-applied-on-entry.md)).
- **D6.** Double-clicking an object enters it. Edits then apply to its definition, in its own coordinates, and the rest fades.
- **D7.** Each record and version label has a random id of 20 characters (100 bits), made by its creator. At each start the kernel gets a random writer name of 12 characters, which begins every entity id. No reader takes an id apart. Ids in existing files stay valid.

This record supersedes [ADR-0006](0006-root-model-plus-groups-sharing-definitions.md).
[ADR-0036](0036-beyond-the-founding-brief.md) brings nested groups into Plumbline.

## Consequences

- An edit queued for a replaced document finds no root to change (ARCH-7).
- People and sessions need not agree on ids.
- Drawing, picking and exports must follow the nesting, and edits are checked for cycles and depth.
- Unused components stay in the file.
- Longer entity ids add 1.5% to a compressed save of 2,400 faces.
- Version 1 files cannot hold kinds or nesting, so a flag hides both until D011-8.
- A copied group becomes a component at first (D010-5). Later its copies share only until one is edited (D000). [D016](../designs/D016-objects.md), still proposed, settles how.

## Rejected alternatives

- **A reserved id for the root.** A queued edit would find the root of the next document.
- **Instances inside the geometry.** Moving one would change its parent definition (inferred).
- **Ids from a clock and a counter.** Files would hold clock time.
- **The kernel's own writer name.** Two sessions started in the same hour share it once in 46,656.
- **One level of groups.** Real projects nest.
- **Dropping unused definitions at save.** It loses work.
- **One model for all.** Touching parts would merge (inferred).

## In the code

- Not yet built: plain document (D010-1), ids (D010-2), Phase 1; kinds (D010-5), nesting (D010-6), Phase 2.
- Until then `src/app.js` follows ADR-0006: a root and a flat list `insts`, `newId` uses the clock, `ops.makeGroup` refuses nesting, and `serializeDoc` drops unused definitions.
- D7's writer is built (`newWriter`).
- D5 and D6 hold for today's groups (`ops.makeUnique`, `enterGroup`).
