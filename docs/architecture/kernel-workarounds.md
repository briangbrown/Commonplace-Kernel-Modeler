# Kernel workaround register

Code in `src/app.js` that exists only because of how the geometry kernel behaves.
Living document, true for kernel 0.2.2.

Each entry has a number, and a comment in the code marks the place with the same number.
Its *probe* is the case of the kernel contract suite, in `tests/contract/probes.mjs`, that fails when the kernel no longer behaves this way.
The review ran the first eight against 0.2.0 and found each needed there (KA-6; KA, Appendix D).
Entries 9 and 10 answer refusals that the review recorded (KA-18, KA-10), confirmed for this register ([measurements](../reviews/2026-12/measurements.md)).
Kernel 0.2.1 ended three of these ten, and changed the reason for four.
Entry 11 was found while Plumbline moved to that version, and entry 12 by the [random edits](testing.md#random-edits) of a night.
Kernel 0.2.2 changed none of the twelve.
Entries 13 to 15 were found while the push beside other faces was built ([ADR-0050](../decisions/0050-a-push-keeps-the-faces-beside-it.md)).
Entries 17 and 18 were found while copies of loose shapes were made to stay loose ([ADR-0051](../decisions/0051-no-automatic-groups.md)).
Entries 19 to 21 were found while Union and Explode were made to join what stands on a floor.
Entry 22 was found while copied openings were made to cut, and holds for Explode, Union and Subtract too.

Two known behaviors have no workaround.
[A face drawn alone can turn over](../limitations/live/face-alone-turns-over.md), and no verb reverses a face.
[Deleting a shape can take the wall along, if an arc or a circle is involved](../limitations/live/arched-shape-on-a-single-face.md), and no order of the lines that was tried prevents it.

## Workaround 1: A push leaves the solid open beside another flat face

| | |
| --- | --- |
| Plumbline | Uses the mode `wall` beside flat faces, and beside a solid and a flat face a solid of its own, which it unites with the model ([ADR-0050](../decisions/0050-a-push-keeps-the-faces-beside-it.md)). Looks at each result, and tries the next way when it is open. The faces in a hole of the pushed one stay there too. The sample building erases its inner face instead. |
| Kind | Gap |
| Observed at | Kernel 0.2.2. A later window cut is refused with `cannot-build`. The mode `wall` closes the solid, and is refused with `cannot-build` where a solid stands at an edge of the face. |
| Upstream | [A push beside flat faces closes the solid](kernel-requests.md#a-push-beside-flat-faces-closes-the-solid) |
| Code | `waysToPush`, `pushOneWay`, `pushApart`, `closedFaces`, `ops.push`, `buildSample` |
| Probe | `register row 1` |
| Findings | Fixed: BUG-9, BUG-24. |
| Retire when | One mode of `offset` gives a closed solid, whatever the face has at its edges. |
| Status | Live |

## Workaround 2: After a slight bend, `sweep` leaves the last end off square

| | |
| --- | --- |
| Plumbline | Moves the points of a skewed end until that is square. Takes a corner of a closed path that lies less than a micrometer beside the straight line as none, and refuses a closed path with any other such bend in words of its own. |
| Kind | Gap |
| Observed at | Kernel 0.2.2. After a bend of less than about 0.08° the last end is square to the run before it. A closed path with such a bend is refused with `path-curve-kind`. |
| Upstream | [Turn at a slight bend in a sweep](kernel-requests.md#turn-at-a-slight-bend-in-a-sweep) |
| Code | `squareEnd`, `sweptAlong`, `dropCollinear` |
| Probe | `register row 2` |
| Findings | Fixed: KA-1, BUG-16. |
| Retire when | A released `sweep` gives a square end after every bend, and takes each closed path of straight edges. |
| Status | Live |

Until kernel 0.2.1, `sweep` also centered the profile on the path and turned it, and Plumbline swept in a turned position.
Its option `position: 'keep'` ended that ([request](kernel-requests.md#sweep-a-profile-where-it-is-drawn)).

## Workaround 3: `sweep` refuses a closed path

| | |
| --- | --- |
| Plumbline | Swept nearly all the way round, closed the ring with a straight piece, and united the two. |
| Kind | Missing option |
| Observed at | Kernel 0.2.0. The refusal was `path-not-open-chain`. |
| Upstream | [Sweep along a closed path](kernel-requests.md#sweep-along-a-closed-path) |
| Code | None left |
| Probe | None left |
| Findings | Fixed: BUG-3. |
| Retire when | A released `sweep` takes a closed path. |
| Status | Retired at kernel 0.2.1 |

## Workaround 4: An inset adds edges from the old corners to the new ones

| | |
| --- | --- |
| Plumbline | Erased them after the commit, and hid them in the preview. |
| Kind | Kernel design |
| Observed at | Kernel 0.2.0 |
| Upstream | By design. The option `miters: false` leaves them out: see [Not on the list](kernel-requests.md#not-on-the-list). |
| Code | None left |
| Probe | None left |
| Findings | ARCH-13: it was written three times. |
| Retire when | A released inset can leave the edges out. |
| Status | Retired at kernel 0.2.1 |

## Workaround 5: A closed outline makes no face at the corner of a solid, or around one

| | |
| --- | --- |
| Plumbline | Takes the outline back, draws the shape in a model of its own, and puts that in beside the solid with `insert`. Around the bottom of a solid it draws the outline with two lines to each solid there, and erases those lines, so the face gets its holes. Around a round solid, or an opening without a face, it uses `insert` too. An outline whose lines and face are all there, such as a circle drawn twice, is only taken back. |
| Kind | Gap |
| Observed at | Kernel 0.2.2. The verb succeeds. At a corner it gives the notice `point-touch` for a rectangle and a closed line. For a circle, for an outline that is drawn side by side, and around a solid it gives none. With one line from the outline to the solid there is still no face, and with two there are two. |
| Upstream | At a corner by design: see [Not on the list](kernel-requests.md#not-on-the-list). [Make a face around a solid](kernel-requests.md#make-a-face-around-a-solid) |
| Code | `drawShape`, `drawBeside`, `drawAround`, `tiesTo`, `isCovered`, `boundsFace`, `ops.closeChain`, `tools.line.place` |
| Probe | `register row 5` |
| Findings | BUG-17: outlines closed with arcs are missed. ARCH-13. |
| Retire when | The kernel makes the face, or says each time that it did not. In the second case the detection goes and the rest stays. |
| Status | Live |

## Workaround 6: `extract` keeps a corner where a line ended that stays behind

| | |
| --- | --- |
| Plumbline | Clones the model, erases the rest, then erases the selection from the original. How it erases is [entry 12](#workaround-12-erase-leaves-named-lines-and-takes-things-that-nobody-named). |
| Kind | Gap |
| Observed at | Kernel 0.2.2. An erased line leaves no corner on a straight edge, and a copy made with `extract` has one. Pushed, such a face gets two walls where one belongs. Erasing the corner from the copy is no way out: on the outline of a hole, the kernel fills the hole. |
| Upstream | [Extract a face without the corners of other lines](kernel-requests.md#extract-a-face-without-the-corners-of-other-lines). `extract` itself was [another request](kernel-requests.md#copy-faces-and-edges-between-models), which is released. |
| Code | `isolate`, `groupFrom`, `eraseLoose`, `followMeSolid` |
| Probe | `register row 6` |
| Findings | API-18: clones keep their ids. |
| Retire when | A released `extract` leaves no such corner, or `erase` removes one and keeps the hole. |
| Status | Live |

## Workaround 7: The color of a face is kept outside the kernel

| | |
| --- | --- |
| Plumbline | Keeps a map from face id to color, and follows `became.faces`. |
| Kind | Not used yet |
| Observed at | Kernel 0.2.0, where no verb set a color. Since 0.2.1 `annotate` does, and the kernel carries it through its edits (KA-5). |
| Upstream | [Set the color of a face](kernel-requests.md#set-the-color-of-a-face), released. |
| Code | `Part`, `one` in the adapter, which says what became of each face, `Tx.followColors`, `Tx.takeColors`, `Tx.setColors`, `groupFrom`, `ops.makeUnique`, `ops.explode`, `ops.boolean` |
| Probe | `register row 7` |
| Findings | ARCH-8, BUG-19, KA-4: paint is lost in Booleans and Follow Me. Explode keeps it. |
| Retire when | [D018-1](../designs/D018-materials.md#work-items) moves paint onto the general rule of [ADR-0033](../decisions/0033-attribute-tables-and-one-object-envelope.md). `annotate` does not end it, because ADR-0033 keeps attributes in tables of our own. |
| Status | Live |

## Workaround 8: A clone and a loaded model have histories of their own, of 50 steps

| | |
| --- | --- |
| Plumbline | Gives a copy, an opened model and the solid of Follow Me a history of 400 steps, as a new model has. Keeps its own undo list: at most 48 transactions, and 144 kernel steps per model ([ADR-0047](../decisions/0047-undo-follows-stored-changes.md)). Reads each answer of `undo` and `redo`. Runs a replaced operation again when a refused correction has ended the kernel's redo. |
| Kind | Kernel design |
| Observed at | Kernel 0.2.2, for a clone and a loaded model that are given no history. |
| Upstream | [Give a clone or a loaded model a history](kernel-requests.md#give-a-clone-or-a-loaded-model-a-history), released. |
| Code | `createModels` and `undoable` in the adapter, `UNDO_CAP`, `history`, `Tx`, `trimHistory`, `forgetHistory` |
| Probe | `register row 8` |
| Findings | ARCH-10. Fixed: ARCH-23, BUG-5, BUG-24. |
| Retire when | [D004](../designs/D004-command-model.md) has replaced the list. |
| Status | Live |

## Workaround 9: `unite` refuses an empty model

| | |
| --- | --- |
| Plumbline | Explode into an empty root put the group's model in the root's place. Now `insert` fills the root. |
| Kind | Kernel design |
| Observed at | Kernel 0.2.0. The refusal is `unsupported-input`, and it is the same on 0.2.1. |
| Upstream | No request, because `insert` avoids it: see [Not on the list](kernel-requests.md#not-on-the-list). |
| Code | None left |
| Probe | None left |
| Findings | KA-18 |
| Retire when | `unite` takes an empty model, or a released verb fills one. |
| Status | Retired at kernel 0.2.1 |

## Workaround 10: `move` takes only turns and shifts

| | |
| --- | --- |
| Plumbline | Applies every other matrix with `transformEntities`, to all faces and loose edges. |
| Kind | Gap |
| Observed at | Kernel 0.2.2. The refusal is `not-rigid`. `transformEntities` refuses a mirror too. |
| Upstream | [Mirror geometry](kernel-requests.md#mirror-geometry) |
| Code | `bake` |
| Probe | `register row 10` |
| Findings | BUG-21, IO-5: a mirrored group cannot be exported or combined. |
| Retire when | A released verb applies any matrix to a whole model, a mirror among them. |
| Status | Live |

## Workaround 11: `erase`, a push and a move leave a point that no line reaches

| | |
| --- | --- |
| Plumbline | Erases each point that no line reaches at the end of every edit, in each model that the edit touched. Explode takes such points out of the group and the model first, and the panel leaves them out, because files of earlier versions hold some. |
| Kind | Gap |
| Observed at | Kernel 0.2.0, 0.2.1 and 0.2.2. Two faces that go through each other are erased in one call, and the corner where a side of one met the inside of the other stays. So does the corner of an open shape that a push or a move takes in, or that a drawn circle covers. Such a point counts as a body that is not closed. |
| Upstream | [Erase faces that cross without leaving a point](kernel-requests.md#erase-faces-that-cross-without-leaving-a-point), [Push without leaving a point](kernel-requests.md#push-without-leaving-a-point) |
| Code | `erasePoints`, `eraseWhole`, `transact`, `ops.explode`, `shapesOf` |
| Probe | `register row 11` |
| Findings | None: the review did not find it. |
| Retire when | A released `erase` takes such a corner with its lines, and a released push takes it with the shape. What Explode and the panel do stays, for the files. |
| Status | Live |

## Workaround 12: `erase` leaves named lines, and takes things that nobody named

| | |
| --- | --- |
| Plumbline | Erases in several calls, in an order in which no line that goes is joined to one that stays, and knows every line again by its place after each call. Curved lines go after the straight ones, and together, because [a wall can go along where some arcs of a circle go before the others](kernel-requests.md#erase-a-line-in-a-face-that-has-an-arc). It names no face that becomes one with a face that stays, and gives the one face the color of the largest of them that does not go with its whole outline, which is the face around a shape. Lines that wait for each other in a ring have no such order: they go in one call, and one of them may be left. |
| Kind | Gap |
| Observed at | Kernel 0.2.0, 0.2.1 and 0.2.2. While it erases, the kernel makes one face of two, and one line of two in a row, under the id of either. When that id was named, the other goes along, and when it was not, the named one stays. So a window that was deleted with its outline took the wall along, and a group kept lines of the shape beside it. A line where three named faces met stays too, under a new id. |
| Upstream | [Erase every line that is named](kernel-requests.md#erase-every-line-that-is-named), [Erase nothing that is not named](kernel-requests.md#erase-nothing-that-is-not-named) |
| Code | `toErase`, `takenBack`, `isPiece`, `eraseWhole`, `ops.erase`, `isolate`, `eraseLoose` |
| Probe | `register row 12` |
| Findings | None: the review did not find it. |
| Retire when | After one call of a released `erase`, everything that was named is gone, and everything else is there. What `toErase` says about a shape that is taken back stays. |
| Status | Live |

## Workaround 13: `unite` leaves a solid apart between two that touch along a line

| | |
| --- | --- |
| Plumbline | Joins the two solids with a thin pin around their line first, then unites the third with them, and cuts off what stands out of the pin. Only when the plain union left the pushed face out of a solid, or left more solids than there should be. A face of a solid that is pushed outward and leaves more solids than before goes the same way. Union and Explode refuse such a solid, [and say what to do](../limitations/live/solid-in-a-corner-is-not-joined.md). |
| Kind | Gap |
| Observed at | Kernel 0.2.1 and 0.2.2. Four rooms, two by two, each of another height: the last one fills the corner between two that touch along an upright line. `unite` and a push say `ok` without a notice, and leave it a body of its own with double walls inside. In a floor of six rooms it was lost altogether. |
| Upstream | [Unite a solid between two that touch along a line](kernel-requests.md#unite-a-solid-between-two-that-touch-along-a-line) |
| Code | `pushSolid`, `pushApart`, `pinsFor`, `touchingLines`, `pinAt`, `solidsAfter`, `isLost` |
| Probe | `register row 13` |
| Findings | None: the review did not find it. |
| Retire when | `unite` makes one body of such solids. |
| Status | Live |

## Workaround 14: A curved line stays between two faces at one height

| | |
| --- | --- |
| Plumbline | Erases such a line after a push, at the top and at the bottom, when it lies where a curved edge of the pushed face was or is, with the straight lines between the same two faces. Where `erase` would take a face along, the line stays. |
| Kind | Gap |
| Observed at | Kernel 0.2.1 and 0.2.2. `unite` joins two faces that come to lie in one plane, and takes the straight lines between them, but no circle and no arc. |
| Upstream | [Unite takes curved lines too](kernel-requests.md#unite-takes-curved-lines-too) |
| Code | `joinLevel`, `joinAcross`, `pushFace` |
| Probe | `register row 14` |
| Findings | None: the review did not find it. |
| Retire when | `unite` takes curved lines too. |
| Status | Live |

## Workaround 15: A cut down to a flat face leaves lines on it

| | |
| --- | --- |
| Plumbline | After a push, erases each straight line that divides two open faces in one plane and lies where no line was before. Draws a loose line of the user's again when the cut took a part of it. Measures what a cut takes away. When that is more than the face times the depth, it cuts the opening out with `subtract` instead. |
| Kind | Gap |
| Observed at | Kernel 0.2.1 and 0.2.2. A wall stands on a flat face, and a push cuts an opening through it, down to that face. The end of the kernel's cutter stays as three lines behind the wall, 5 % of the opening's diagonal deep, or as deep as the push goes beyond the wall. A loose line that the cutter crosses is lost there. The cutter also cuts into a solid at the back of the wall that is narrower than the opening, such as a step. |
| Upstream | [Cut through a wall without marks on the floor](kernel-requests.md#cut-through-a-wall-without-marks-on-the-floor) |
| Code | `eraseMarks`, `linesBeside`, `joinAcross`, `pushFace`, `mostTaken`, `cutApart` |
| Probe | `register row 15` |
| Findings | None: the review did not find it. |
| Retire when | Such a push leaves the flat face, and the solid behind the opening, as they were. |
| Status | Live |

## Workaround 16: `unite` leaves a solid apart when a loose line goes through it

| | |
| --- | --- |
| Plumbline | When Follow Me adds to the solid that the profile is on, takes the loose lines of the path away first, and draws them again at the end. |
| Kind | Gap |
| Observed at | Kernel 0.2.2. A post stands on a slab, and a line goes from the slab through the post to its top. `unite` says `ok` without a notice, and leaves two closed bodies that share a face. The path of a straight pipe is such a line. One that ends inside the post does no harm. |
| Upstream | [Unite a solid that a loose line goes through](kernel-requests.md#unite-a-solid-that-a-loose-line-goes-through) |
| Code | `joinSwept` |
| Probe | `register row 16` |
| Findings | None: the review did not find it. |
| Retire when | `unite` makes one body of them with the line there. |
| Status | Live |

## Workaround 17: A face that is put in or moved onto a face in its plane lies there twice

| | |
| --- | --- |
| Plumbline | Draws a flat shape again where a copy or a move brings it onto a face in its plane, and every loose line that meets something. Gives it its paint again, and compares the area of the faces that lie in it with its own, to see whether the face under it was divided. Everything else goes in with `insert`. |
| Kind | Gap |
| Observed at | Kernel 0.2.2. `insert` leaves a wall whole, with the sheet on it as a body of its own. `transformEntities` divides the wall, and leaves the sheet on that part. Both say `ok` without a notice. Drawing the outline there divides the wall, and leaves one face. |
| Upstream | [Divide the face that a face lands on](kernel-requests.md#divide-the-face-that-a-face-lands-on) |
| Code | `isDrawn`, `strokesOf`, `drawOn`, `drawPiece`, `bringIn`, `bringAlong` |
| Probe | `register row 17` |
| Findings | None: the review did not find it. |
| Retire when | `insert` and `transformEntities` divide the face that a flat shape lands on, and leave one face there. |
| Status | Live |

Drawing has three effects of its own, which `drawOn` takes back or avoids:

- The kernel chooses the front of a loose flat face by its plane, not by the order of its corners. A copy whose front would change is drawn in a copy of the model that is turned over, and turned back.
- A circle needs the face under it as `hostFaceId`. Without that, and with its normal the other way, it makes a second face.
- A new outline fills empty rings of lines beside it. Those faces are erased again.

Where a circle touches another shape at a single point of a wall, the kernel divides nothing, so the copy is refused.
Nothing that could not be drawn is put in on a face.

## Workaround 18: `erase` fills the opening of another shape in the plane

| | |
| --- | --- |
| Plumbline | Erases each face that an erase made from no other face. |
| Kind | Gap |
| Observed at | Kernel 0.2.2. A square beside a frame is erased with its lines, and a new face fills the opening of the frame. `became` calls it `made`, from nothing. So a frame that was copied with another shape lost its opening. |
| Upstream | [Erase without filling an opening](kernel-requests.md#erase-without-filling-an-opening) |
| Code | `eraseWhole` |
| Probe | `register row 18` |
| Findings | None: the review did not find it. |
| Retire when | A released `erase` makes no face in the opening of a shape that was not named. |
| Status | Live |

## Workaround 19: `unite` refuses a solid that stands on a flat face at a wall

| | |
| --- | --- |
| Plumbline | Where a solid stands on a flat face beside the other one, cuts its place out of the flat faces and the solids there first, and lets `unite` fill that place. What the other solids fill already is cut out of it. Where two flat faces would lie on each other, the one that is there stays, and gets the lines of the other. Refuses when a part of the volume or of the flat faces would be lost. |
| Kind | Gap |
| Observed at | Kernel 0.2.2. Walls stand around a floor, and a box on that floor touches or crosses a wall. `unite` refuses it with `postcondition-refused`, because two faces would lie on each other. A box that touches no wall is taken, and so is one beside a house on one ground. Then a piece of the floor stays below it, without a notice. |
| Upstream | [Unite a solid that stands on a floor at a wall](kernel-requests.md#unite-a-solid-that-stands-on-a-floor-at-a-wall) |
| Code | `uniteOnFaces`, `cutPlace`, `facesOnto`, `eraseBelow`, `divideAs`, `combined` |
| Probe | `register row 19` |
| Findings | None: the review did not find it. |
| Retire when | `unite` takes away the piece of an open face that a solid covers. |
| Status | Live |

## Workaround 20: `unite` joins no flat face to the new solid

| | |
| --- | --- |
| Plumbline | After a union or a push, moves the flat faces that end at the new solid a thousandth of a meter away and back. The kernel joins what moves to what it meets. Only faces that the edit itself brought there are moved. |
| Kind | Gap |
| Observed at | Kernel 0.2.2. The place of a box is cut out of a floor, and `unite` fills it. Around the foot of the box two lines lie in one place, one of the box and one of the floor. So a line that is drawn from the box across the floor divides nothing or is refused, and the floor stays behind when the solid moves. |
| Upstream | [Join a flat face to a solid that is united beside it](kernel-requests.md#join-a-flat-face-to-a-solid-that-is-united-beside-it) |
| Code | `joinFlat`, `liftedAndBack`, `waysToLift`, `dividedFor`, `linesToHoles`, `halved`, `doubleLines`, `ops.push` |
| Probe | `register row 20` |
| Findings | None: the review did not find it. |
| Retire when | `unite` joins the flat faces that end at the new solid, or a verb does that alone. |
| Status | Live |

Four things decide how the faces move, in `liftedAndBack`:

- It is a stretch from a plane beside the face, and no shift. After a shift the kernel makes one face of two that a line divides.
- All level faces that share a corner with them move too, so no wall has to bend, and every corner comes back to the last digit. Where a round or a sloping face is in the way, fewer corners move.
- The kernel joins nothing around a hole with corners. So two lines are drawn to the hole while the face is away, and erased afterwards.
- It joins nothing either to a line beside which another one has the same two ends, such as the arc and the straight side of a half disc. Both are divided in the middle then.

An edit takes at most 96 kernel steps for this, so that none of the steps before it goes out of Undo.
What cannot be joined that way stays as `unite` left it.

## Workaround 21: `subtract` puts a corner of a flat face in the wrong place

| | |
| --- | --- |
| Plumbline | After the cut of workaround 19, looks at each straight line of the flat faces there: it has to lie on one that was there before, or on one of the solid. If one does not, cuts again with solids that reach a millimeter through the flat face, and if that does not help, with every second of them first. |
| Kind | Gap |
| Observed at | Kernel 0.2.2. Two boxes stand on a floor at one wall, and both are cut out in one step. A corner of the floor comes to lie more than a foot beside the corner of the second box, without a notice. The same happens with one box across a line that divides the floor. An edge that is cut at more than two places in one step seems to be the cause. |
| Upstream | [Cut at the right place where an edge is cut more than twice](kernel-requests.md#cut-at-the-right-place-where-an-edge-is-cut-more-than-twice) |
| Code | `cutPlace`, `linesIn`, `isNewTo` |
| Probe | `register row 21` |
| Findings | None: the review did not find it. |
| Retire when | `subtract` puts each corner where the cutter has it. |
| Status | Live |

## Workaround 22: `unite` and `subtract` remove loose lines elsewhere in the model

| | |
| --- | --- |
| Plumbline | While solids are united or one is cut out of another, puts a small face far away into a model that has lines without a face and no open face. Intersect does not, because it keeps only what both solids have. |
| Kind | Gap |
| Observed at | Kernel 0.2.2. A wall, and a line that lies far from it or hangs on it. Cutting a box out of the wall, or uniting one with it, says `ok` without a notice, and the line is gone. With an open face anywhere in the model every line stays. |
| Upstream | [Unite without removing loose lines](kernel-requests.md#unite-without-removing-loose-lines) |
| Code | `keepLines`, `combined`, `pushApart`, `cutApart` |
| Probe | `register row 22` |
| Findings | None: the review did not find it. |
| Retire when | `unite` and `subtract` leave each line that touches neither solid. |
| Status | Live |

## Upstream changes to watch

[Kernel requests](kernel-requests.md) lists what Plumbline asks of the kernel's project, with a runnable case and the state of each request.
On the kernel's `main` branch at `1304c1c` of 2 January 2027, not yet released, three entries change:

- **1:** a window cut through the walls that a push left open is made, and no longer refused. The walls stay open, so the workaround stays, and its probe has to change.
- **2:** every bend between two lines is a corner. The last end comes out square, and a closed path with a slight bend is taken, so the workaround can go.
- **10:** a verb `mirror` reflects bodies. A stretch still needs `transformEntities`.

What 0.2.2 offers and Plumbline does not use yet:

- **5:** the notice `point-touch` could replace the detection for a rectangle and a closed line (KC-6).
- **8:** a history for `clone` and `loadModel`, which [D004-5](../designs/D004-command-model.md#work-items) can use.

The probes of entries 2, 5, 6, 7 and 8 use the new options and functions, so each fails when one of them changes.

## How this register is kept

- A change to a workaround changes its entry in the same pull request. A new one takes the next free number, which marks it in the code, and brings its probe.
- `npm run check:docs` fails when a number in the code has no live entry, when a live entry has no mark in the code, or when it names a function or a probe that does not exist.
- Kind is one of four: a *missing option* of a verb that exists, the *kernel's design*, a *gap* where no verb does it, or *not used yet*, where the kernel does it now and Plumbline has not changed to it.
- Every kernel upgrade runs the probes with `node --test tests/contract.test.mjs`. For one, add `--test-name-pattern='register row 5:'`.
- A probe that fails means that the kernel changed. If the workaround is no longer needed, remove it with its probe and set the entry's status to "Retired at kernel" and the version. If the kernel only behaves differently, correct the entry and the probe. [D003](../designs/D003-kernel-boundary.md#workarounds-and-probes) has the rule.
