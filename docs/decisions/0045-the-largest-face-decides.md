# ADR-0045 Where faces merge, the largest decides what the new one carries

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | Owner's answer of 1 January 2027; [D010](../designs/D010-document-model.md), "Attributes and document objects" |

## Context

Paint and other data on faces and edges follow edits through Plumbline's tables ([ADR-0033](0033-attribute-tables-and-one-object-envelope.md)).
When faces merge, the kernel names them all and keeps the id of the first.
Under ADR-0033 the first face with a value then decided.
So a large white wall could turn red, because the line around a small red piece was deleted.
The owner answered the proposal to let the largest decide: "The paint and short id recommendations seem reasonable."

## Decision

- **D1.** A face or edge that several became takes each carried value from the largest of them: by area for faces, by length for edges, as they were before the edit.
- **D2.** If the largest has no value, the new one has none.
- **D3.** Of equal sizes, the one the kernel names first decides.
- **D4.** In a Boolean the same holds across both solids.
- **D5.** A face or edge with one source takes that one's value.

This record supersedes D3 of ADR-0033.

## Consequences

- What covers most of a surface stays as it is.
- The data of a small piece is lost when it merges. Undo brings it back.
- The core needs the sizes from before the edit, which the read model has.
- Data that an extension puts on a face follows the same rule.

## Rejected alternatives

- **The first source with a value.** The result depended on the order in which faces were made.
- **Asking the user.** One question for each deleted line.

## In the code

- Not yet built: D010-8, Phase 2. Until then `Tx.followColors` in `src/app.js` gives the new face the color of its source.
