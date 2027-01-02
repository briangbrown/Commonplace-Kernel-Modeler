# ADR-0033 Attributes live in Plumbline's own tables, and one envelope holds the position of every document object

| | |
| --- | --- |
| Status | Accepted, in part superseded by [ADR-0045](0045-the-largest-face-decides.md): merged faces |
| Date | 2027-01-01 |
| Source | [D010](../designs/D010-document-model.md) decisions 5 and 6, accepted by the owner's answer "Yes, go straight on" of 1 January 2027 |

## Context

Edits split, merge and replace faces that users painted.
Kernel 0.2.0 stores a face color and carries it through edits, but no public verb sets one (KA-5).
Plumbline keeps the colors in a map that every change replaces whole (COLLAB-16).
It loses paint in Booleans, Explode and Follow Me (ARCH-8).
Other features, such as tags and guides, need a place in the document (FEAT-8).

## Decision

- **D1.** Data about a face, edge, definition, instance or document object lives in Plumbline's tables, by id. The kernel's record holds geometry and ids only.
- **D2.** Each key is declared once, in one table in the code: what it may sit on, its values, its owner, and whether it is carried through edits.
- **D3.** If a face or edge has no value for a carried key after an edit, it takes the value of the first face or edge it came from that has one. In a Boolean, that can be in either solid.
- **D4.** An attribute change is part of its transaction, is undone with it, and travels in the file. Changing one face's entry gives a new definition version ([ADR-0032](0032-version-labels-and-one-resolver.md)).
- **D5.** The first key is `paint`, a color on a face. It belongs to the definition, so painting one copy paints all that share it. Until D018-1 puts it under D3, it follows a face as [ADR-0009](0009-face-colors-kept-by-the-application.md) D2 says.
- **D6.** Every document object, such as a tag, guide or section plane, has the same *envelope*: id, type, name, parent, matrix, anchors and attributes. Its positions are only in the matrix and the anchors. A feature's design fixes only its `data`.
- **D7.** An *anchor* is a point, with a reference to the entity it is attached to. Each commit moves it to the successor at its point, or to an entity created there. An object's type may set another rule. If there is no such entity, it keeps its point without the reference, and the change record names it.
- **D8.** Unknown types, keys and members of `data` are kept and written back.

This record supersedes ADR-0009.

## Consequences

- The core can move any object with its geometry, without knowing its type.
- Plumbline repeats work that the kernel does for its color.
- Exporters see attributes only when they are handed over.
- Only one value survives when faces with different values become one.
- The envelope is fixed before most of its features are designed. A mistake costs a migration of files.
- [D018](../designs/D018-materials.md), still proposed, would replace `paint` with named materials.

## Rejected alternatives

- **The kernel's own face record.** Its color setter is internal and bypasses history: an undo and redo lost the color (KA-5).
- **A map replaced whole.** If two people paint one definition, one person's paint is lost.
- **A table for each feature.** Each would change the file format.
- **Fixing every feature's data now.** Most are not designed yet.

## In the code

- Until these items are built, `src/app.js` follows ADR-0009: `Part.colors` maps face ids to colors. `Tx.followColors` gives a new face its source's color, from the edited model only.
- `tests/core/undo.test.mjs` checks paint through a split, undo and redo, and `tests/core/limitations.test.mjs` the losses.
- Not yet built: colors as the key `paint` (D010-1, Phase 1); objects and anchors (D010-7), the table of keys and the carry rule (D010-8), and, if D018 is accepted, `paint` on that rule (D018-1), all Phase 2.
