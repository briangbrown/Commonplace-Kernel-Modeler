# ADR-0009 Face colors are kept by the application

| | |
| --- | --- |
| Status | Superseded by [ADR-0033](0033-attribute-tables-and-one-object-envelope.md) |
| Date | 2026-12-29 |
| Source | Founding brief, 29 December 2026 (held by the owner) |

## Context

Users paint faces.
Kernel 0.2.0 has no public verb that sets a face's color.
Edits split, merge and replace faces, so a color tied to a face id must follow the face through each edit.

## Decision

- **D1.** Each kernel model has a map beside it from face id to color.
- **D2.** After each verb, a new face takes the color of the painted face it came from, as reported in the kernel's `became.faces`.
- **D3.** Color changes are part of the transaction, and the map is saved in the file beside the model.

## Consequences

- Paint survives pushes, splits and undo.
- Every operation that brings in faces from another model must carry colors by hand, and several do not. Paint is lost from the second solid of a Boolean, from a group exploded into a model that has geometry, and from a Follow Me profile (ARCH-8, BUG-19, KA-4).
- Exporters do not see the colors, so STEP files have none (DATA-8).
- Color belongs to the definition, so painting one copy paints all (FEAT-21).
- The kernel can already store and carry a face color; only a public setter is missing (KA-5).

[D018](../designs/D018-materials.md) proposes to replace this rule.

## Rejected alternatives

The brief records no alternative.
The review examined this one.

- **The kernel's internal color setter.** It is not public and bypasses history, so an undo and redo lost the color (KA-5).

## In the code

- `src/app.js`: `Part.colors`, `Tx.followColors`, `Tx.setColors` and `ops.paint`; `groupFrom` and `ops.makeUnique` copy the map; `Tx.takeColors` carries the paint of an exploded group into the model; `buildGeo` draws it; `serializeDoc` and `deserializeDoc` store it.
- `tests/scenarios/`: `tools.spec.mjs` checks paint through an edit, `selecting.spec.mjs` on a face that is split, and `files.spec.mjs` after a reload.
