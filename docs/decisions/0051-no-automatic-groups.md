# ADR-0051 A tool makes a group only when the user asks for one

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-02 |
| Source | The owner's words of 2 January 2027, [issue #479](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/479) |

## Context

Plumbline made a group by itself in four places: for a floor inside walls, for a shape that touches a solid at one corner, for what Follow Me makes, and for a copy of loose shapes.
[ADR-0050](0050-a-push-keeps-the-faces-beside-it.md) ended a fifth, and left the floor open: "The owner has not decided about it."
The owner then set a rule for all of them: "In general groups should not be automatically created."

## Decision

D1 is the owner's rule. D2 to D6 say how each tool follows it, and the owner has not worded them.

- **D1.** Groups come from Make group, from copies of a group, and from files that hold groups. No other tool makes one.
- **D2.** Where the kernel cannot make an edit without a group, the edit is refused and says what to do.
- **D3.** A floor inside walls stays joined to them at their inner bottom edges. It is no part of the solid.
- **D4.** A copy of loose shapes stays loose.
- **D5.** A shape that touches a solid at one corner is drawn beside it, in the same model. A shape around solids gets a hole for each, as when it is drawn first.
- **D6.** Follow Me works in the model that is edited. From a face of a solid it adds to that solid, or cuts a groove into it. From a face of its own it makes a solid of its own, which stays selected.

D3 replaces D5 of ADR-0050.
D4 replaces the word "may" in D4 of [ADR-0036](0036-beyond-the-founding-brief.md).
D3 and D5 replace two rules of the [founding brief](../reviews/2026-12/founding-brief.md): the floor and the corner shape had groups of their own.

## Consequences

- A floor can be divided and pulled up at any time, without opening a group first.
- What Follow Me makes can touch loose shapes beside it. G makes it a group while it is selected.
- Files of earlier releases keep their groups, and those releases open the new files.
- The kernel refuses [a union beside a wall at the height of the floor](../limitations/retired/joining-on-a-floor-is-refused.md), because two faces would lie on each other.
- Solids on one flat ground meet that limit too, now that the ground gets a hole for each of them.
- Pulling up walls around many floors takes longer: a preview of 64 rooms about 0.4 s, where it took 0.15 s.

## Rejected alternatives

- **Keep the group of the floor.** The owner does not want it.
- **Ask each time.** It interrupts the work, and the group can be made later with one key.

## In the code

- `src/app.js`: `closedFaces` and `sheetsIn` tell a floor from a solid (D3), `drawBeside` draws the corner shape and `drawAround` the one around solids (D5), `joinSwept` and `putBeside` place what Follow Me makes (D6).
- `bringIn` puts copies of loose shapes into a model, for `ops.transform` and `ops.arrayCopies` (D4).
- `uniteOnFaces` and `joinFlat` join a solid to the floor on which it stands, for Union, Explode, Push/Pull and Follow Me (D3).
- `tests/core/no-automatic-group.test.mjs`, `tests/core/closed-part.test.mjs`, `tests/core/loose-copies.test.mjs`, `tests/core/joining.test.mjs`.
