# Kernel workaround register

Code in `app.js` that exists only because of how the geometry kernel behaves.
Living document, true for kernel 0.2.0 and commit `1ee354c`.

Numbers 1 to 8 are the ones used in code comments.
The review ran all eight against 0.2.0 and found each still needed (KA-6; KA, Appendix D).
Numbers 9 and 10 have no mark in the code; they answer refusals the review recorded (KA-18, KA-10), confirmed for this register ([measurements](../reviews/2026-12/measurements.md)).
The last column names the row's *probe*: the case of the kernel contract suite that fails when the kernel no longer behaves this way.
The probes are in `tests/contract/probes.mjs`.

| # | What the kernel does | What Plumbline does | Where | Evidence at 0.2.0 | Findings | Probe |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Pushing a ring whose hole is filled by another flat face leaves an open shell, and later cuts are refused. | Moves the inner face into its own group first. | `ops.push`; `buildSample` erases the inner face instead | Still needed: a window cut is refused (`cannot-build`). | BUG-9: misses a divided floor. BUG-24: many filled holes empty the undo list. | `register row 1` |
| 2 | `sweep` centers the profile on the path, at the mean of its corners. | Shifts the path to that mean first. | `followMeSolid` | Still needed. `sweep` also turns and mirrors the profile. | KA-1: profiles that are not square come out wrong. BUG-16. | `register row 2` |
| 3 | `sweep` refuses closed paths. | Drops points on straight runs, splits the loop, sweeps two halves, unites them. | `followMeSolid`, `dropCollinear` | Still needed: `path-not-open-chain`. | BUG-3: wrong solid when a split is near a corner. | `register row 3` |
| 4 | Inset adds edges from old corners to new ones. | Erases them after the commit, and hides them in the preview. | `ops.inset`, `tools.offset.move`, `buildSample` | Still needed. By design. | ARCH-13: written three times. | `register row 4` |
| 5 | A closed outline touching a solid at one corner succeeds without a face. | Takes the outline back and draws the shape in its own group. | `drawShape`, `ops.closeChainAsGroup`, `tools.line.place` | Still needed: success with no face and no notice. By design. | BUG-17: outlines closed with arcs are missed. ARCH-13. | `register row 5` |
| 6 | No verb copies geometry between models. | Clones the model, erases the rest, then erases the selection from the original. | `isolate`, `groupFrom`, `eraseLoose`, `followMeSolid` | Still needed for sheets, wires and part of a model. | API-18: clones keep their ids. | `register row 6` |
| 7 | No public verb sets a face's color. | Keeps a map from face id to color and follows `became.faces`. | `Part`, `Tx.followColors`, `Tx.setColors`, `groupFrom`, `ops.makeUnique`, `ops.explode`, `ops.boolean` | Still needed for setting only: the kernel carries a color (KA-5). | ARCH-8, BUG-19, KA-4: paint is lost in Booleans, Explode and Follow Me. | `register row 7` |
| 8 | Clones and loaded models have separate histories, of 50 steps. | Keeps its own undo list, at most 48 transactions and 48 kernel steps per model. | `history`, `UNDO_CAP`, `Tx`, `trimHistory` | Still needed. | ARCH-10, ARCH-23, BUG-5, BUG-24. | `register row 8` |
| 9 | `unite` refuses an empty model. | Explode into an empty root replaces the root's model instead. | `ops.explode` | Still needed: `unsupported-input`. | KA-18. | `register row 9` |
| 10 | `move` accepts only rotation and translation. | Applies other matrices with `transformEntities` on every face and loose edge. | `bake` | Still needed: `not-rigid`. `transformEntities` still refuses mirroring. | BUG-21, IO-5: a mirrored group cannot be exported or combined. | `register row 10` |

One known behavior has no workaround.
A lone flat face can show its back after a line is drawn from its edge, and no verb reverses a face.

## Upstream changes to watch

[Kernel requests](kernel-requests.md) lists what Plumbline asks of the kernel's project, with a runnable case and the state of each request.
On the kernel's `main` branch at `b2b1c86` of 31 December 2026, not yet released, these rows change:

- **1:** a push still leaves the solid open, but the later window cut succeeds. The kernel's guide there says to call `offset` with the mode `wall` instead.
- **2, 3:** `sweep` has an option that keeps the profile where it is drawn, and takes a closed path.
- **4:** the inset has an option, `miters: false`, that leaves out the corner edges.
- **5:** a `point-touch` warning could replace the detection (KC-6).
- **6, 7:** new functions `extract` and `insert` copy between models, and `annotate` sets a color.
- **8:** `clone` and `loadModel` take a history.
- **9:** `unite` still refuses an empty model, and `insert` fills one.

The probes run on that commit fail for rows 1, 3, 5 and 6, as they should.
Those of rows 2, 4, 7, 8 and 9 still pass, because they do not use the new options and functions.
The cases of the kernel requests notice rows 2, 7 and 8. Nothing notices row 4 or 9, so read this list at the next upgrade.

## How this register is kept

- A change to a workaround changes its row in the same pull request. A new one takes the next free number, which marks it in the code.
- Every row has a probe, and a row without one fails the suite. A new row brings its probe in the same pull request.
- Every kernel upgrade runs the probes with `node --test tests/contract.test.mjs`. For one row, add `--test-name-pattern='register row 5:'`.
- A probe that fails means that the kernel changed. If the workaround is no longer needed, remove it and mark its row Retired. If the kernel only behaves differently, correct the row and the probe. [D003](../designs/D003-kernel-boundary.md#workarounds-and-probes) has the rule.
