# ADR-0050 A push leaves the faces beside it in place, and joins solids

| | |
| --- | --- |
| Status | Accepted, in part superseded by [ADR-0051](0051-no-automatic-groups.md): the group of a floor inside a ring |
| Date | 2027-01-02 |
| Source | The owner's words of 2 January 2027, [issue #454](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/454); [D003](../designs/D003-kernel-boundary.md#workarounds-and-probes) |

## Context

A person divides a rectangle with a line and pulls one half up.
Under [ADR-0020](0020-push-groups-faces-in-its-plane.md) the other half moved into a group first, because the kernel's push makes no bottom beside another face.
The two halves could then never become one solid.
The owner wants to pull the second half too, and get "two connected boxes with the interior that is touching removed".
The approval reads: "Make the push pull change as I described. Use the other push pull more. When things go to the same height remove the edge."
One word was then corrected: "Other push pull mode."
That is the mode `wall` of the kernel's `offset`, which makes the bottom.

## Decision

- **D1.** A push moves no face beside the pushed one. Those faces stay in place, at the edge of the new solid.
- **D2.** What the face touches decides how the push is made: with no solid the kernel's mode `wall`, with only solids its mode `push`, and with both a solid of its own, which is then united with the model. If one way gives no solid, the next is tried.
- **D3.** Walls that end up between two solids go, and so does the line between two faces at one height.
- **D4.** A solid with flat faces or lines on it counts as a solid: for its volume, and for Explode, Union, Subtract and Intersect.
- **D5.** A floor inside a ring still moves into a group of its own, as before. The owner has not decided about it.

This record supersedes ADR-0020.

## Consequences

- A plan of rooms is pulled up room by room, in any order, and stays one solid.
- Where faces merge, the new one takes the color of the face that was pushed last. If that face has no paint, the color of the other one stays. [ADR-0045](0045-the-largest-face-decides.md) changes that when it is built.
- A push beside other faces takes several kernel calls, and the kernel needs longer for `wall` and `unite` than for `push` in a large shape.
- After a push beside both a solid and a flat face, the flat face [is not joined to the solid](../limitations/retired/flat-face-comes-loose.md) until it is pulled too, because no verb of the kernel joins the two.
- Three more workarounds have to be kept: for solids that touch along a line, for curved lines at one height, and for the lines that a cut leaves on a flat face.

## Rejected alternatives

- **The group of ADR-0020.** "I don't like how a group is created", says the owner.
- **Drawing the neighbors again after the push.** It fails for two by two rooms, rings and circles.
- **Always making the solid apart.** `unite` refuses a model that holds no solid, and the pushed face would get a new id each time.

## In the code

- `src/app.js`: `waysToPush` orders the ways, `pushOneWay` tries them, `pushSolid` pushes a face of a solid, `pushApart` makes the solid of its own, `joinLevel` erases curved lines, and `eraseMarks` the lines of a cut. `pushFace` is the whole push, for the edit and for its preview.
- `src/app.js`: `closedFaces` and `solidsOf` find the solids of a shape (D4). D5 is gone with ADR-0051.
- `tests/core/push-beside.test.mjs`, `tests/core/closed-part.test.mjs`.
