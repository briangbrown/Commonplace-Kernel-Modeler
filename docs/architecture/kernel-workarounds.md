# Kernel workaround register

Code in `src/app.js` that exists only because of how the geometry kernel behaves.
Living document, true for kernel 0.2.0.

Each entry has a number, and a comment in the code marks the place with the same number.
Its *probe* is the case of the kernel contract suite, in `tests/contract/probes.mjs`, that fails when the kernel no longer behaves this way.
The review ran the first eight against 0.2.0 and found each still needed (KA-6; KA, Appendix D).
The last two answer refusals that the review recorded (KA-18, KA-10), confirmed for this register ([measurements](../reviews/2026-12/measurements.md)).

One known behavior has no workaround.
[A face drawn alone can turn over](../limitations/live/face-alone-turns-over.md), and no verb reverses a face.

## Workaround 1: A push leaves the solid open beside another flat face

| | |
| --- | --- |
| Plumbline | Moves the other faces, and the loose lines on them, into one group first when the whole body lies in one plane ([ADR-0020](../decisions/0020-push-groups-faces-in-its-plane.md)). Of any other open body, only the faces that fill a hole. The sample building erases its inner face instead. |
| Kind | Gap |
| Observed at | Kernel 0.2.0. A later window cut is refused with `cannot-build`. |
| Upstream | [A push beside flat faces closes the solid](kernel-requests.md#a-push-beside-flat-faces-closes-the-solid) |
| Code | `facesBeside`, `clearBeside`, `ops.push`, `buildSample` |
| Probe | `register row 1` |
| Findings | BUG-9: with a face out of the plane, the solid can stay open, and the user is warned. Fixed: BUG-9 in one plane, BUG-24. |
| Retire when | Such a push gives a closed solid by itself, or Plumbline pushes with a mode of `offset` that closes it. |
| Status | Live |

## Workaround 2: `sweep` centers the profile on the path and turns it

| | |
| --- | --- |
| Plumbline | Runs the path through the same point of the profile, sweeps in a turned position, where the kernel's way gives the drawn one, and turns the solid back. It draws the path clear of the profile, because a path that touches the outline adds a corner to it. It moves the points of a skewed end until that is square. |
| Kind | Missing option |
| Observed at | Kernel 0.2.0. `sweep` puts the mean of the corners on the path, and lays the first edge level. For a curved outline it takes the mean of 16 points an edge. After a bend of less than about 0.08° it leaves the last end as much off square. |
| Upstream | [Sweep a profile where it is drawn](kernel-requests.md#sweep-a-profile-where-it-is-drawn) |
| Code | `profileHold`, `sweptFrom`, `squareEnd`, `followMeSolid`, `holdsProfile` |
| Probe | `register row 2` |
| Findings | Fixed: KA-1, BUG-16. |
| Retire when | A released `sweep` can keep the profile where it is drawn. |
| Status | Live |

## Workaround 3: `sweep` refuses a closed path

| | |
| --- | --- |
| Plumbline | Drops points on straight runs. On the longest stretch that is clear of corners, one sweep starts and, all the way round, ends. A straight piece closes the ring there, and the two are united. |
| Kind | Missing option |
| Observed at | Kernel 0.2.0. The refusal is `path-not-open-chain`. |
| Upstream | [Sweep along a closed path](kernel-requests.md#sweep-along-a-closed-path) |
| Code | `followMeSolid`, `clearStretch`, `dropCollinear`, `hasSweptVolume` |
| Probe | `register row 3` |
| Findings | Fixed: BUG-3. |
| Retire when | A released `sweep` takes a closed path. |
| Status | Live |

## Workaround 4: An inset adds edges from the old corners to the new ones

| | |
| --- | --- |
| Plumbline | Erases them after the commit, and hides them in the preview. |
| Kind | Kernel design |
| Observed at | Kernel 0.2.0 |
| Upstream | By design. An option is built there and not released: see [Not on the list](kernel-requests.md#not-on-the-list). |
| Code | `ops.inset`, `tools.offset.move`, `buildSample` |
| Probe | `register row 4` |
| Findings | ARCH-13: written three times. |
| Retire when | A released inset can leave the edges out. |
| Status | Live |

## Workaround 5: A closed outline that touches a solid at one corner makes no face, and no notice says so

| | |
| --- | --- |
| Plumbline | Takes the outline back and draws the shape in a group of its own. A circle drawn over itself makes no face either: that one is only taken back. |
| Kind | Kernel design |
| Observed at | Kernel 0.2.0. The verb succeeds. |
| Upstream | By design: see [Not on the list](kernel-requests.md#not-on-the-list). |
| Code | `drawShape`, `boundsFace`, `ops.closeChainAsGroup`, `tools.line.place` |
| Probe | `register row 5` |
| Findings | BUG-17: outlines closed with arcs are missed. ARCH-13. |
| Retire when | The kernel makes the face, or says that it did not. In the second case the detection goes and the group stays. |
| Status | Live |

## Workaround 6: No verb copies geometry between models

| | |
| --- | --- |
| Plumbline | Clones the model, erases the rest, then erases the selection from the original. Each time faces and lines go in one call, because a line that goes last makes the kernel fill the hole that it crossed. Where the kernel refuses that call, the faces go first. |
| Kind | Gap |
| Observed at | Kernel 0.2.0, for sheets, wires and a part of a model. |
| Upstream | [Copy faces and edges between models](kernel-requests.md#copy-faces-and-edges-between-models) |
| Code | `isolate`, `groupFrom`, `eraseTogether`, `eraseLoose`, `followMeSolid` |
| Probe | `register row 6` |
| Findings | API-18: clones keep their ids. |
| Retire when | A released verb copies faces and edges into another model. |
| Status | Live |

## Workaround 7: No verb sets the color of a face

| | |
| --- | --- |
| Plumbline | Keeps a map from face id to color, and follows `became.faces`. |
| Kind | Gap |
| Observed at | Kernel 0.2.0. The kernel carries a color through its edits (KA-5). |
| Upstream | [Set the color of a face](kernel-requests.md#set-the-color-of-a-face) |
| Code | `Part`, `Tx.followColors`, `Tx.setColors`, `groupFrom`, `ops.makeUnique`, `ops.explode`, `ops.boolean` |
| Probe | `register row 7` |
| Findings | ARCH-8, BUG-19, KA-4: paint is lost in Booleans, Explode and Follow Me. |
| Retire when | [D018-1](../designs/D018-materials.md#work-items) moves paint onto the general rule of [ADR-0033](../decisions/0033-attribute-tables-and-one-object-envelope.md). A released verb that sets a color does not end it, because ADR-0033 keeps attributes in tables of our own. If the probe or the request's case reports such a verb, keep the code, and correct the probe and this entry. |
| Status | Live |

## Workaround 8: A clone and a loaded model have histories of their own, of 50 steps

| | |
| --- | --- |
| Plumbline | Keeps its own undo list: at most 48 transactions, and 48 kernel steps per model, or 42 on a clone or a loaded model ([ADR-0023](../decisions/0023-undo-list-shorter-on-loaded-and-cloned-models.md)), until D004-5 brings the limits of [ADR-0027](../decisions/0027-undo-by-kernel-history-then-stored-versions.md). Reads each answer of `undo` and `redo`. Runs a replaced operation again when a refused correction has ended the kernel's redo. |
| Kind | Missing option |
| Observed at | Kernel 0.2.0 |
| Upstream | [Give a clone or a loaded model a history](kernel-requests.md#give-a-clone-or-a-loaded-model-a-history) |
| Code | `history`, `UNDO_CAP`, `SHORT_CAP`, `longHistory`, `Tx`, `trimHistory`, `forgetHistory` |
| Probe | `register row 8` |
| Findings | ARCH-10. Fixed: ARCH-23, BUG-5, BUG-24. |
| Retire when | `clone` and `loadModel` take a history, and [D004](../designs/D004-command-model.md) has replaced the list. |
| Status | Live |

## Workaround 9: `unite` refuses an empty model

| | |
| --- | --- |
| Plumbline | Explode into an empty root puts the group's model in the root's place. |
| Kind | Kernel design |
| Observed at | Kernel 0.2.0. The refusal is `unsupported-input`. |
| Upstream | No request, because one line avoids it: see [Not on the list](kernel-requests.md#not-on-the-list). |
| Code | `ops.explode` |
| Probe | `register row 9` |
| Findings | KA-18 |
| Retire when | `unite` takes an empty model, or a released verb fills one. |
| Status | Live |

## Workaround 10: `move` takes only turns and shifts

| | |
| --- | --- |
| Plumbline | Applies every other matrix with `transformEntities`, to all faces and loose edges. |
| Kind | Gap |
| Observed at | Kernel 0.2.0. The refusal is `not-rigid`. `transformEntities` refuses a mirror too. |
| Upstream | [Mirror geometry](kernel-requests.md#mirror-geometry) |
| Code | `bake` |
| Probe | `register row 10` |
| Findings | BUG-21, IO-5: a mirrored group cannot be exported or combined. |
| Retire when | A released verb applies any matrix to a whole model, a mirror among them. |
| Status | Live |

## Upstream changes to watch

[Kernel requests](kernel-requests.md) lists what Plumbline asks of the kernel's project, with a runnable case and the state of each request.
On the kernel's `main` branch at `b2b1c86` of 31 December 2026, not yet released, these entries change:

- **1:** a push still leaves the solid open, but the later window cut succeeds. The kernel's guide there says to call `offset` with the mode `wall` instead.
- **2, 3:** `sweep` has an option that keeps the profile where it is drawn, and takes a closed path.
- **4:** the inset has an option, `miters: false`, that leaves out the corner edges.
- **5:** a `point-touch` warning could replace the detection (KC-6).
- **6, 7:** new functions `extract` and `insert` copy between models, and `annotate` sets a color.
- **8:** `clone` and `loadModel` take a history.
- **9:** `unite` still refuses an empty model, and `insert` fills one.

The probes run on that commit fail for entries 1, 3, 5 and 6, as they should.
Those of entries 2, 4, 7, 8 and 9 still pass, because they do not use the new options and functions.
The cases of the kernel requests notice entries 2, 7 and 8. Nothing notices entry 4 or 9, so read this list at the next upgrade.

## How this register is kept

- A change to a workaround changes its entry in the same pull request. A new one takes the next free number, which marks it in the code, and brings its probe.
- `npm run check:docs` fails when a number in the code has no live entry, when a live entry has no mark in the code, or when it names a function or a probe that does not exist.
- Kind is one of three: a *missing option* of a verb that exists, the *kernel's design*, or a *gap* where no verb does it.
- Every kernel upgrade runs the probes with `node --test tests/contract.test.mjs`. For one, add `--test-name-pattern='register row 5:'`.
- A probe that fails means that the kernel changed. If the workaround is no longer needed, remove it with its probe and set the entry's status to "Retired at kernel" and the version. If the kernel only behaves differently, correct the entry and the probe. [D003](../designs/D003-kernel-boundary.md#workarounds-and-probes) has the rule.
