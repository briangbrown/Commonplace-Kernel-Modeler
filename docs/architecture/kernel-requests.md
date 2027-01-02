# Kernel requests

What Plumbline asks of the geometry kernel's project, and what became of each request.
Living document, true for kernel 0.2.2.

Nothing here was sent by a coding agent: the owner files each report.
A security weakness is never listed here, because it goes to the kernel's project in private.

## States

| State | Meaning | The case, on the installed kernel |
| --- | --- | --- |
| Ready to file | No upstream issue is known. The report is written, at the top of the case. | Exits 1 |
| Open upstream | An upstream issue holds the request, and `main` does not meet it. | Exits 1 |
| Built upstream | `main` meets it, and no release does yet. | Exits 1 |
| Released | The kernel version that Plumbline uses meets it, so the workaround can go. | Exits 0 |
| Not asked for | The section says why. | Exits 1 |

## Requests

In the order of what Plumbline gains.
The numbers under Register are entries of the [workaround register](kernel-workarounds.md).

| Request | State | Upstream | Register | Case |
| --- | --- | --- | --- | --- |
| [A push beside flat faces closes the solid](#a-push-beside-flat-faces-closes-the-solid) | Open upstream | [1549](https://github.com/commonplace-technologies/kernel/issues/1549), part 2 | 1 | [`push-beside-flat-face`](../../tests/kernel-requests/push-beside-flat-face.mjs) |
| [Sweep a profile where it is drawn](#sweep-a-profile-where-it-is-drawn) | Released | [1550](https://github.com/commonplace-technologies/kernel/issues/1550) | 2 | [`sweep-keeps-position`](../../tests/kernel-requests/sweep-keeps-position.mjs) |
| [Sweep along a closed path](#sweep-along-a-closed-path) | Released | [1557](https://github.com/commonplace-technologies/kernel/issues/1557) | 3 | [`sweep-closed-path`](../../tests/kernel-requests/sweep-closed-path.mjs) |
| [Turn at a slight bend in a sweep](#turn-at-a-slight-bend-in-a-sweep) | Built upstream | [1791](https://github.com/commonplace-technologies/kernel/issues/1791) | 2 | [`sweep-slight-bend`](../../tests/kernel-requests/sweep-slight-bend.mjs) |
| [Sweep along an upright arc](#sweep-along-an-upright-arc) | Built upstream | [1789](https://github.com/commonplace-technologies/kernel/issues/1789) | None | [`sweep-upright-arc`](../../tests/kernel-requests/sweep-upright-arc.mjs) |
| [Copy faces and edges between models](#copy-faces-and-edges-between-models) | Released | [1555](https://github.com/commonplace-technologies/kernel/issues/1555) | 6 | [`copy-between-models`](../../tests/kernel-requests/copy-between-models.mjs) |
| [Extract a face without the corners of other lines](#extract-a-face-without-the-corners-of-other-lines) | Open upstream | [1797](https://github.com/commonplace-technologies/kernel/issues/1797) | 6 | [`extract-keeps-corner`](../../tests/kernel-requests/extract-keeps-corner.mjs) |
| [Erase faces that cross without leaving a point](#erase-faces-that-cross-without-leaving-a-point) | Built upstream | [1794](https://github.com/commonplace-technologies/kernel/issues/1794) | 11 | [`erase-leaves-point`](../../tests/kernel-requests/erase-leaves-point.mjs) |
| [Push without leaving a point](#push-without-leaving-a-point) | Ready to file | None known | 11 | [`push-leaves-point`](../../tests/kernel-requests/push-leaves-point.mjs) |
| [Erase every line that is named](#erase-every-line-that-is-named) | Ready to file | None known | 12 | [`erase-keeps-line`](../../tests/kernel-requests/erase-keeps-line.mjs) |
| [Erase nothing that is not named](#erase-nothing-that-is-not-named) | Ready to file | None known | 12 | [`erase-takes-more`](../../tests/kernel-requests/erase-takes-more.mjs) |
| [Erase a line in a face that has an arc](#erase-a-line-in-a-face-that-has-an-arc) | Ready to file | None known | None | [`erase-takes-arched-face`](../../tests/kernel-requests/erase-takes-arched-face.mjs) |
| [Unite a solid between two that touch along a line](#unite-a-solid-between-two-that-touch-along-a-line) | Ready to file | None known | 13 | [`unite-loses-solid`](../../tests/kernel-requests/unite-loses-solid.mjs) |
| [Unite takes curved lines too](#unite-takes-curved-lines-too) | Ready to file | None known | 14 | [`unite-keeps-circle`](../../tests/kernel-requests/unite-keeps-circle.mjs) |
| [Cut through a wall without marks on the floor](#cut-through-a-wall-without-marks-on-the-floor) | Ready to file | None known | 15 | [`push-marks-floor`](../../tests/kernel-requests/push-marks-floor.mjs) |
| [Unite a solid that a loose line goes through](#unite-a-solid-that-a-loose-line-goes-through) | Ready to file | None known | 16 | [`unite-with-a-line`](../../tests/kernel-requests/unite-with-a-line.mjs) |
| [Unite without removing loose lines](#unite-without-removing-loose-lines) | Ready to file | None known | 20 | [`unite-drops-lines`](../../tests/kernel-requests/unite-drops-lines.mjs) |
| [Divide the face that a face lands on](#divide-the-face-that-a-face-lands-on) | Ready to file | None known | 17 | [`face-onto-a-face`](../../tests/kernel-requests/face-onto-a-face.mjs) |
| [Erase without filling an opening](#erase-without-filling-an-opening) | Ready to file | None known | 18 | [`erase-fills-an-opening`](../../tests/kernel-requests/erase-fills-an-opening.mjs) |
| [Make a face around a solid](#make-a-face-around-a-solid) | Ready to file | None known | 5 | [`outline-around-a-solid`](../../tests/kernel-requests/outline-around-a-solid.mjs) |
| [Unite a solid that stands on a floor at a wall](#unite-a-solid-that-stands-on-a-floor-at-a-wall) | Ready to file | None known | 19 | [`unite-beside-a-floor`](../../tests/kernel-requests/unite-beside-a-floor.mjs) |
| [Join a flat face to a solid that is united beside it](#join-a-flat-face-to-a-solid-that-is-united-beside-it) | Ready to file | None known | 20 | [`unite-joins-no-face`](../../tests/kernel-requests/unite-joins-no-face.mjs) |
| [Cut at the right place where an edge is cut more than twice](#cut-at-the-right-place-where-an-edge-is-cut-more-than-twice) | Ready to file | None known | 21 | [`subtract-misplaces-corner`](../../tests/kernel-requests/subtract-misplaces-corner.mjs) |
| [Set the color of a face](#set-the-color-of-a-face) | Released | [1559](https://github.com/commonplace-technologies/kernel/issues/1559) | 7 | [`face-color`](../../tests/kernel-requests/face-color.mjs) |
| [Mirror geometry](#mirror-geometry) | Not asked for | None known | 10 | [`mirror`](../../tests/kernel-requests/mirror.mjs) |
| [Release old display records](#release-old-display-records) | Built upstream | [1792](https://github.com/commonplace-technologies/kernel/issues/1792) | None | [`display-records`](../../tests/kernel-requests/display-records.mjs) |
| [Never issue an id twice](#never-issue-an-id-twice) | Built upstream | [1796](https://github.com/commonplace-technologies/kernel/issues/1796) | None | [`writer-named-again`](../../tests/kernel-requests/writer-named-again.mjs) |
| [Give a clone or a loaded model a history](#give-a-clone-or-a-loaded-model-a-history) | Released | [1556](https://github.com/commonplace-technologies/kernel/issues/1556) | 8 | [`shared-history`](../../tests/kernel-requests/shared-history.mjs) |
| [Put changed records into an open model](#put-changed-records-into-an-open-model) | Ready to file | None known | None | [`changes-into-model`](../../tests/kernel-requests/changes-into-model.mjs) |
| [Values of a refusal as numbers](#values-of-a-refusal-as-numbers) | Built upstream | [1799](https://github.com/commonplace-technologies/kernel/issues/1799) | None | [`refusal-values`](../../tests/kernel-requests/refusal-values.mjs) |
| [A refusal writes nothing to the console](#a-refusal-writes-nothing-to-the-console) | Released | [1553](https://github.com/commonplace-technologies/kernel/issues/1553) | None | [`refusal-console`](../../tests/kernel-requests/refusal-console.mjs) |
| [Lineage for corners and healed edges](#lineage-for-corners-and-healed-edges) | Open upstream | [1800](https://github.com/commonplace-technologies/kernel/issues/1800) | None | [`lineage-gaps`](../../tests/kernel-requests/lineage-gaps.mjs) |
| [Name the face that an inset divided](#name-the-face-that-an-inset-divided) | Ready to file | None known | None | [`inset-lineage`](../../tests/kernel-requests/inset-lineage.mjs) |
| [Cut a model with a plane](#cut-a-model-with-a-plane) | Built upstream | [1699](https://github.com/commonplace-technologies/kernel/pull/1699) | None | [`section`](../../tests/kernel-requests/section.mjs) |
| [The kernel's version at run time](#the-kernels-version-at-run-time) | Built upstream | [1801](https://github.com/commonplace-technologies/kernel/issues/1801) | None | [`kernel-version`](../../tests/kernel-requests/kernel-version.mjs) |
| [A dry run in every tool of the MCP server](#a-dry-run-in-every-tool-of-the-mcp-server) | Built upstream | [1793](https://github.com/commonplace-technologies/kernel/issues/1793) | None | [`mcp-dry-run`](../../tests/kernel-requests/mcp-dry-run.mjs) |
| [A canceled call that waits is not run](#a-canceled-call-that-waits-is-not-run) | Built upstream | [1798](https://github.com/commonplace-technologies/kernel/issues/1798) | None | [`mcp-cancel`](../../tests/kernel-requests/mcp-cancel.mjs) |
| [Undo keeps a line that hangs into an opening](#undo-keeps-a-line-that-hangs-into-an-opening) | Built upstream | [1795](https://github.com/commonplace-technologies/kernel/issues/1795) | None | [`undo-hanging-line`](../../tests/kernel-requests/undo-hanging-line.mjs) |
| [Save and load as typed arrays](#save-and-load-as-typed-arrays) | Ready to file | None known | None | [`save-as-arrays`](../../tests/kernel-requests/save-as-arrays.mjs) |

Thirty-seven of the 39 cases were run on 0.2.2: the six marked Released are closed, and the other 31 are open.
The two of the MCP server were run by hand, with its release 0.2.2 on kernel 0.2.2, and are open.

All but `unite-with-a-line`, `unite-drops-lines`, `face-onto-a-face`, `erase-fills-an-opening`, `outline-around-a-solid`, `unite-beside-a-floor`, `unite-joins-no-face` and `subtract-misplaces-corner` were also run by hand on the kernel's `main` branch at `4477f27` of 2 January 2027.
Twelve of those that are open here are closed there: the eleven marked Built upstream, and the one for mirroring.

The issue numbers from 1789 on come from the owner, who filed those requests on 1 January 2027, and the others from upstream commit messages.
**Not verified:** the upstream issues themselves, which were not read here.

## What each request is for

### A push beside flat faces closes the solid

Raising walls from a plan, or one half of a divided floor, must give a solid (BUG-9).
Today the push succeeds without a notice and leaves an open body.
The kernel's answer is the mode `wall` of `offset`, and Plumbline uses it ([ADR-0050](../decisions/0050-a-push-keeps-the-faces-beside-it.md)).
It is refused where a solid stands at an edge of the face, so Plumbline makes such a solid apart and unites it with the model.
What is still asked for: one call that closes the solid whatever the face touches, and no open body without a notice.
On 0.2.2 a window cut through walls that a push left open is still refused.

### Sweep a profile where it is drawn

A molding must stay beside the edge it follows, and `sweep` centers it on the path and may turn or mirror it (KA-1).
The option `position: 'keep'` sweeps the profile where it is, and Plumbline uses it.

### Sweep along a closed path

A cornice runs around a whole roof.
`sweep` takes such a path now, and Plumbline no longer closes the ring by itself.

### Turn at a slight bend in a sweep

A side that is almost straight has a corner that `sweep` does not see.
After it, the last end of an open path is off square, and Plumbline moves its points.
A closed path is refused, so Follow Me refuses a path that it took with kernel 0.2.0 ([register row 2](kernel-workarounds.md#workaround-2-after-a-slight-bend-sweep-leaves-the-last-end-off-square)).
On `main` every bend between two lines is a corner. No release has it yet.

### Sweep along an upright arc

An arch gives `ok` and almost no volume (KA-19).
The application refuses curved paths, so nobody meets this yet.
Curved paths for Follow Me need it, or a check of the volume.
On 0.2.2 the option `position: 'keep'` gives the right volume, and the default does not.
The kernel's list of known limitations there said that a sweep with this frame follows the arc in straight pieces. It did not say that the solid collapses.
On `main` the default gives the right volume too. No release has it yet.

### Copy faces and edges between models

Grouping, repeated openings and paste all need it (FEAT-6).
`extract` and `insert` do it.

### Extract a face without the corners of other lines

A face that leaves a model with `extract` keeps a corner where another line ended on its side.
Pushed, it gets two walls where one belongs.
Plumbline still clones the model and erases the rest, which leaves no such corner ([register row 6](kernel-workarounds.md#workaround-6-extract-keeps-a-corner-where-a-line-ended-that-stays-behind)).

### Erase faces that cross without leaving a point

Erasing two faces that go through each other must leave nothing.
Today one point stays, where a side of one met the inside of the other.
Nobody sees it, but it counts as a body that is not closed, so a closed box beside it was no solid to Plumbline, and Explode refused it.
Erasing the lines one after another leaves no such point.
On `main` none stays. No release has it yet.

### Push without leaving a point

A floor can reach into the corner of a box that has lost a side.
Pushed up past the top of that box, the floor becomes a solid that takes the corner in.
Its upper end stays as a point that no line reaches, and counts as a body that is not closed.

### Erase every line that is named

One call of `erase` with every face and every line of a shape must leave nothing.
Today a line stays where three faces met, as at the foot of a wall across a room.
The answer is `ok`, and the line has another id, so the application cannot tell without looking.
Plumbline makes a group by erasing everything else from a copy, so a group held lines of the shape beside it ([register row 12](kernel-workarounds.md#workaround-12-erase-leaves-named-lines-and-takes-things-that-nobody-named)).

### Erase nothing that is not named

While `erase` works, it makes one face of two, and one line of two in a row, under the id of either.
When that id was named, the other goes along.
So a window that is erased with its outline took the wall along, and a door did not.
Of two rectangles side by side, erasing one takes the bottom line of the other.
Plumbline no longer names a face that becomes one with a face that stays, and erases lines in an order in which none is joined to one that stays.

### Erase a line in a face that has an arc

A shape that was drawn on a wall must go without the wall.
The kernel leaves no face at all, in every order of the lines that was tried, when one of the two faces has four sides of which one is an arc.
An arched door on a wall that is a single face is such a case, and so are a window on an arched wall and a rectangle over the edge of a round recess, which takes the side of a solid along.
On the plane z = 0 an arched wall stays, and so does one that is a side of a solid.
Where a circle lies over a rectangle the order counts, and Plumbline erases the arcs last and together.
A circle takes the side of a solid along too, when a rectangle that was drawn after it touches it where its line begins and ends, when it was drawn over a line that runs from a side of this face and ends on it, or when another circle touches it.
Whether these have one cause is not known.
Plumbline does nothing against the rest, so it is a [known limit](../limitations/live/arched-shape-on-a-single-face.md).

### Unite a solid between two that touch along a line

Rooms of a plan are pulled up one after another, to different heights.
Above a low room, its two higher neighbors touch only along an upright line, and the next solid fills the corner between them.
`unite` then leaves it a body of its own, with double walls inside, or loses it, and answers `ok`.
Plumbline joins the two with a thin pin first ([register row 13](kernel-workarounds.md#workaround-13-unite-leaves-a-solid-apart-between-two-that-touch-along-a-line)).

### Unite takes curved lines too

`unite` makes one face of two that come to lie in one plane, and takes the straight lines between them away.
A circle or an arc stays, so a round room and the floor around it, pulled to one height, kept a circle between them.
Plumbline erases it ([register row 14](kernel-workarounds.md#workaround-14-a-curved-line-stays-between-two-faces-at-one-height)).

### Cut through a wall without marks on the floor

A door is pushed through a wall that stands on a floor.
The floor behind the wall keeps the end of the kernel's cutter as three lines, which divide it, and a later push of it misses that strip or is refused.
The same end cuts into a step behind the wall that is narrower than the door, and takes more away than the door holds.
Plumbline erases these lines after every push, and makes a cut that took too much in another way ([register row 15](kernel-workarounds.md#workaround-15-a-cut-down-to-a-flat-face-leaves-lines-on-it)).

### Unite a solid that a loose line goes through

A pipe starts on a wall, and the line that Follow Me takes as its path goes through the middle of it.
`unite` then answers `ok`, and leaves the pipe a body of its own.
Plumbline takes the line away first, and draws it again ([register row 16](kernel-workarounds.md#workaround-16-unite-leaves-a-solid-apart-when-a-loose-line-goes-through-it)).

### Unite without removing loose lines

Someone draws a line in the open for later, and then explodes a group into the model, or copies a window along a wall.
The union or the cut takes the line away, wherever it is, without a notice.
Plumbline puts a small face far away into the model meanwhile ([register row 22](kernel-workarounds.md#workaround-22-unite-and-subtract-remove-loose-lines-elsewhere-in-the-model)), which takes two more steps.

### Divide the face that a face lands on

A window outline is copied along a wall, pasted on it or moved to it.
`insert` and `transformEntities` leave it lying on the wall as a second face, so a push of it cuts no opening.
Plumbline draws the outline again at that place ([register row 17](kernel-workarounds.md#workaround-17-a-face-that-is-put-in-or-moved-onto-a-face-in-its-plane-lies-there-twice)).
That takes a step for each copy and each curve, and cannot bring a curve that no verb draws, such as an ellipse.

### Erase without filling an opening

A floor has an opening for a stair, and something else on the floor is deleted, grouped or copied.
When `erase` takes the lines of that, it also makes a face in the opening.
Plumbline erases such a face again ([register row 18](kernel-workarounds.md#workaround-18-erase-fills-the-opening-of-another-shape-in-the-plane)), which takes one more step.

### Make a face around a solid

A garden is drawn around a house that stands already.
`draw` makes no face for it, though it makes one with a hole when the garden is drawn first.
Plumbline ties the outline to the house with two lines and erases them, which takes seconds with many houses and cannot be done at a round one ([register row 5](kernel-workarounds.md#workaround-5-a-closed-outline-makes-no-face-at-the-corner-of-a-solid-or-around-one)).

### Unite a solid that stands on a floor at a wall

Walls stand around a floor, and a solid on that floor touches or crosses a wall.
`unite` refuses it, because the bottom of the solid would lie on the floor.
Plumbline cuts the place of the solid out of the floor and the walls first ([register row 19](kernel-workarounds.md#workaround-19-unite-refuses-a-solid-that-stands-on-a-flat-face-at-a-wall)), which takes most of the time of Explode in a large plan.
`unite` could take away the piece of the open face that the solid covers, as it does with two faces of solids.

### Join a flat face to a solid that is united beside it

A box is exploded onto the floor of a room, or the middle one of three rooms is pulled up beside a flat one.
`unite` leaves the edge of the flat face and that of the solid as two edges in one place.
So a line from the solid across the flat face divides nothing, and the face stays behind when the solid moves.
Plumbline moves the face a little away and back, which joins it ([register row 20](kernel-workarounds.md#workaround-20-unite-joins-no-flat-face-to-the-new-solid)).

### Cut at the right place where an edge is cut more than twice

Two columns stand on a floor at one wall, and their places are cut out of the floor in one step.
`subtract` puts one corner of the floor beside the second column, more than a foot off in a room of 21 feet, and answers `ok`.
Plumbline compares every line of the floor after such a cut, and cuts again in another way ([register row 21](kernel-workarounds.md#workaround-21-subtract-puts-a-corner-of-a-flat-face-in-the-wrong-place)).

### Set the color of a face

The kernel carries a color through every edit (KA-5), and `annotate` sets it, with tags.
Plumbline keeps its own map all the same, until D018 replaces it ([register row 7](kernel-workarounds.md#workaround-7-the-color-of-a-face-is-kept-outside-the-kernel)).

### Mirror geometry

Left- and right-hand doors are daily work (FEAT-10).
Plumbline has no mirror, and [D015](../designs/D015-modeling-tools.md) waits for this verb before a solid can be mirrored in place.
There is nothing to ask for: `main` at `e18df2a` of 1 January 2027 has a verb `mirror`, which no release has yet.

### Release old display records

After a push, each frame keeps the one before it, so a long session uses more and more memory (PERF-16).
No public call releases them, so Plumbline does nothing.
[D007](../designs/D007-performance.md) will suggest a reload.
On `main` an older frame goes once a newer one is drawn. No release has it yet.

### Never issue an id twice

Returning to an earlier writer replaces existing faces without a word (COLLAB-6).
Plumbline names a new writer at each start, and [D003](../designs/D003-kernel-boundary.md)'s adapter refuses a repeated one.
On `main` a writer that is named again goes on counting. No release has it yet.

### Give a clone or a loaded model a history

After every reload the undo depth fell from 400 kernel steps to 50 (ARCH-10).
`clone` and `loadModel` take a history now, and Plumbline gives both one of 400 steps.

### Put changed records into an open model

[D034](../designs/D034-history.md) keeps every edit as the records it changed, so that undo reaches past a saved file.
To go back, Plumbline must load the whole definition anew, and the kernel fills every face with triangles again.
With 2,400 faces that took about 250 ms in a trial, against 59 ms by the kernel's own undo.
[D033](../designs/D033-realtime-collaboration.md) needs the same for the edits of other people.

### Values of a refusal as numbers

A message must show feet and inches, not raw meters (BUG-22).
Plumbline shows the kernel's sentence as it is.
On `main` the refusal of an inset holds its limit as a number, as that of a push does. No release has it yet.

### A refusal writes nothing to the console

A preview runs at every pointer move, so one drag past a limit filled the console (KA-18).
A refused `offset` writes nothing there now.

### Lineage for corners and healed edges

Dimensions and notes will follow edges and corners.
[D010](../designs/D010-document-model.md) resolves both by id alone, so a healed edge loses what was attached to it.

### Name the face that an inset divided

A note or a comment on a face must stay with it when somebody offsets the outline.
A line across a face names the face it divided, and an inset names none.
Plumbline carries the color over by itself, because it knows which face it offset.
Two saved versions that are compared or merged ([D032](../designs/D032-sharing-history.md)) do not say that.

### Cut a model with a plane

Plans and sections need exact outlines (KA-10).
[D017](../designs/D017-sections.md) computes them on screen and subtracts a large box for drawings.
On `main` at `3365e05` of 1 January 2027 a verb `section` gives these outlines, with exact curves and areas. No release has it yet.

### The kernel's version at run time

Saved files and problem reports should name it.
Plumbline's build reads it from the package, so the page and every saved file name it already.
On `main` the kernel exports it as `KERNEL_VERSION`. No release has it yet.

### A dry run in every tool of the MCP server

Three tools ignore `dryRun` and make the edit (KB-7).
Plumbline does not use the server, and [D031](../designs/D031-agents.md) makes a dry run work for every command of its own.
On `main` every edit of the server takes `dryRun`. No release has it yet.

### A canceled call that waits is not run

The server reads a cancel only after the calls sent before it (KB-10).
The kernel's documentation says that a running call is not stopped. It does not mention a waiting one.
On `main` a canceled call that waits is dropped. No release has it yet.

### Undo keeps a line that hangs into an opening

A rectangle that is drawn partly over a window leaves two sides in the open air, and one of them is part of the window's outline.
After any later edit, undo takes that side out of the outline and counts it as a wire.
The shape, the counts and the volume stay the same, so nobody sees it.
The [random edits](testing.md#random-edits) found it, and leave this difference out after undo and redo.
On `main` the outline stays. No release has it yet.

### Save and load as typed arrays

Large buildings must open and save fast, and [D011](../designs/D011-file-format.md) stores tables of numbers instead of text.
The kernel takes and gives one plain object for each corner, half-edge and face, so Plumbline makes millions of them on both ways.
A trial patch of the kernel loaded 103,394 faces in 0.84 s instead of 2.7 s, and saved them in 0.30 s instead of 1.2 s.

## Not on the list

| Register row | Why there is no request |
| --- | --- |
| 4, corner edges of an inset | By design. The option `miters: false` leaves them out ([1558](https://github.com/commonplace-technologies/kernel/issues/1558)). |
| 5, an outline touching a corner | By design, and on the kernel's list of limitations. Some verbs give the warning `point-touch` ([1551](https://github.com/commonplace-technologies/kernel/issues/1551)). |
| 9, uniting into an empty model | `insert` fills an empty model. |

[D007](../designs/D007-performance.md) and [D009](../designs/D009-errors-recovery.md) name further requests, which their work items D007-1 and D009-9 add with their evidence.

## How to file a request

1. Search the upstream issues for it.
2. Open the form that the case's comment names, "Bug report" or "Feature request", and copy each part of the comment to the field with the same label.
3. For a bug, copy the code below the comment to "Smallest input that shows it", and state the kernel version and `node --version`. For a feature, add the code to the first field.
4. Change the row here to Open upstream, with the link.

## How this page is kept

- `node --test tests/kernel-requests.test.mjs` runs every case, and `node tests/kernel-requests/mirror.mjs` runs one.
- The test fails when a kernel release closes a gap. The upgrade's pull request then changes the row to Released and retires the workaround.
- It also fails when a row has no case, a case has no row, or a row lacks what its state needs.
- The two MCP cases need `@commonplace-technologies/kernel-mcp`, which is not installed here, so the test skips them. They were run by hand, and will run by themselves once D031 adds the package.
- A new request brings its case and its row in the same pull request. A case uses only the public entries of the kernel's packages, and starts from the smallest input that shows the gap.
