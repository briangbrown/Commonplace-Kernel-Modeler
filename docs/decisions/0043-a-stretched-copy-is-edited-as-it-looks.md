# ADR-0043 A stretched copy is edited as it looks, and only Make Unique separates a copy

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | Owner's answer of 1 January 2027; [D010](../designs/D010-document-model.md) decision 7 |

## Context

The side grips of the Scale tool stretch one copy of a component or group.
Only its matrix changes, so the geometry inside keeps its old shape.
An edit made in that geometry comes out wrong in the copy: a push on a slope is skewed, and a circle is an oval (BUG-6).
[ADR-0034](0034-stretch-applied-on-entry.md) therefore applied the stretch when the copy was entered, and first gave a shared copy its own definition.
The copy left its component, and only a notice said so.

The owner answered: "It seems like keeping it scaled while editing would be the most intuitive and not creating an independent instance unless an explicit make independent or whatever the command name would be is called."

The kernel can stretch a whole model and take the stretch back without loss.
On six shapes every id, curve and volume came back the same ([measured](../reviews/2026-12/measurements.md)).

## Decision

- **D1.** Scaling, stretching or mirroring an object changes its matrix, not its geometry.
- **D2.** Entering an object changes nothing. A stretched copy stays as it looks while it is edited.
- **D3.** A command names the copy it is made in. Its points and lengths are true in that copy.
- **D4.** The transaction stretches the definition as that copy is, makes the edit, and takes the stretch back.
- **D5.** Every copy follows, each at its own stretch. Only Make Unique separates a copy.
- **D6.** An evenly scaled or mirrored object is edited as it is, and sizes inside read at their scaled value. Explode and Booleans are refused while they would have to mirror geometry.

This record supersedes ADR-0034.

## Consequences

- A push is square, a circle is round and a size is true where the user works.
- One edit can look different in each copy. A round hole cut in a post stretched to twice its width is oval in the others.
- Entering leaves no undo step, and people can work in different copies of one component.
- Each edit in a stretched copy takes longer: under 0.1 s at 96 faces, 0.3 s at 600, and 6 to 7 s at 2,400.
- Corners that the edit does not touch can change in their last digit, by about 1e-14 m. A merge of two people's work must ignore that.
- If a kernel release stops stretching models, stretched copies cannot be edited.

## Rejected alternatives

- **An independent copy, made on entry.** It loses the link to the component unasked.
- **Opening the component at its own size.** The copy would change its shape when entered.
- **Editing in the unstretched geometry.** Some results are skewed.
- **Giving the definition the stretch, and every other copy the inverse.** Nothing moves either, but an edit would change the record of every copy.

## In the code

- Not yet built: D2 to D6 (D010-9, Phase 2). Until then `enterGroup` in `src/app.js` opens a stretched group as it is, with the errors of BUG-6 and a warning (D001-10).
- D1 holds: `ops.transform` changes the matrix of a group. No tool mirrors, and `tools.scale` takes only factors above 0.
- `bake` already applies a matrix to a copied model, for Explode, Booleans and STEP export. The kernel's refusal stops it when the matrix mirrors.
