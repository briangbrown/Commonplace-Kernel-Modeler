# KA: Kernel survey A: verbs, queries and what the app leaves unused

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

Terms: "0.2.0" is the installed kernel; "HEAD" is its source repository at `dccf108` (version 0.2.1-pre.0), read but never built or run. "Script" means a Node 22 script run against 0.2.0. Kernel documents are named by file.

## Summary

The kernel is a pure-JavaScript, exact, verb-based modeler with typed refusals, dry runs, incremental frames, lineage and a three-way merge. Plumbline uses 22 of its 66 exports, 19 of 35 queries and 2 of 7 offset modes. All eight workarounds in the brief are still needed at 0.2.0, and HEAD exports the same names. Two are incomplete in the app: Follow Me turns, mirrors or shifts most profiles that are not square, and paint is lost from the second operand of a Boolean. The kernel stores face color but offers no public way to set it. Edits and previews take a tenth of a second or more on models of a few thousand faces, on the calling thread. One kernel verb, `sweep`, can report success with badly wrong geometry on upright arcs. The API is experimental until 2027-Q2, so the product needs one adapter between itself and the kernel.

## Strengths

- **Only the public surface is used.** `build/vendor-entry.js:2-4` imports the main entry, `./math` and `kernel-step`; nothing comes from the internal `./step-support` entry.
- **Previews are the commit's own code path.** Push and inset previews are dry runs (app.js:1803, 1870); transforms use `planTransform` (app.js:1442).
- **A refused edit leaves nothing behind.** One queue (app.js:131-138) and one transaction wrapper take back earlier steps (app.js:187-192, 225-227); a refused verb changes nothing itself (REFUSALS.md).
- **Lineage is the right mechanism for host attributes.** `followColors` reads `became.faces` (app.js:164-178), the route the kernel intends for color, labels or schedule data.
- **Each group is its own kernel model** (app.js:76-83), which keeps edits inside a group cheap (KA-3).
- **Exact version pins** for both kernel packages in `package.json`.
- **No WebAssembly, workers, network calls or dynamic imports** in the installed kernel or in `vendor.js` (file search), so `script-src 'self'` can stay.
- **Curves stay exact.** A circle is one closed edge with an arc definition, so center snaps and radii need no fitting (app.js:881, 2531).

## Findings

### KA-1: Follow Me turns, mirrors or shifts profiles that are not square

Severity: high · Kind: bug · Verified: yes

Evidence: app.js:647-648, 680-713. The app's own `followMeSolid`, run in Node on 168 cases (three non-square profiles, every outline start and winding, three paths, on and beside the path), put the profile where it was drawn in 20; 72 results were mirror images. A square profile meeting the path at its corner was right in 48 of 48. The first reviewer saw the same in the browser (0 of 6 cases right). Both acceptance tests use square profiles (tests/acceptance.mjs:218, 613).

Detail: `sweep` puts the mean of the outline's vertices on the path, lays the outline's first edge along the path frame's horizontal axis, and maps the face normal onto the path direction, so the result depends on the first edge and on which way the normal points. The app corrects position only. It also takes the mean from the original part, where the path can add a vertex to the outline, while the sweep runs on a clone without it: a 6 inch **square** profile touching an upright path at mid-edge landed 0.05 ft off, with volume 5.45 instead of 5.50. Mouldings, gutters and handrails are not square.

Recommendation: Take the mean from the isolated clone, and turn profile **and** path together into a frame where the profile's first edge is level and its normal runs along the path, sweep, then turn the result back; in tests this gave the drawn result on straight and bent paths, while pre-turning the profile alone never did (closed paths not tried). Ask upstream to expose the internal `placed` option, and add acceptance checks with an L-shaped profile that compare position, not volume.

### KA-2: The whole kernel API is experimental until 2027-Q2 and the app calls it directly

Severity: high · Kind: risk · Verified: yes

Evidence: index.md ("Everything in 0.2 is experimental: names and signatures can change between releases"); 440 declarations are marked "stable-by target: 2027-Q2"; MIGRATING_0.2.md lists breaking changes from 0.1. app.js has 57 references to `K.` and about 90 query calls, spread over operations, tools, display and files.

Detail: HEAD has the same 66 exports by name, but 180 source modules that 0.2.0 lacks. Refusal codes are part of the API and also change between releases (decision 300). Every tool written against the kernel directly adds to the cost of the next upgrade.

Recommendation: Put one module between Plumbline and the kernel that owns every kernel call, workaround and refusal mapping. Back it with an upgrade suite that says, per kernel release, which workarounds are still needed.

### KA-3: Edits and previews block the calling thread for a tenth of a second or more on models of a few thousand faces

Severity: high · Kind: risk · Verified: partly (Node, synthetic boxes; not measured in a browser)

Evidence: Measurements, "Cost by model size". HOW_IT_WORKS.md says "The kernel is not fast": about 0.1 s for a Boolean of two simple solids, a second or more for crossing cylinders. Decision 300 calls validation "the dominant linear-time pass of an edit".

Detail: A push cost about 45 ms at 600 faces and 135 ms at 2,400 for the same local edit. It then levelled off, because models of 12,500 vertices or more are checked only where the edit wrote. A dry run cost about twice the commit, so a live preview at 2,400 faces runs near 4 per second. The first edit after opening a file is much slower: 0.8 s at 4,800 faces.

Recommendation: Set a face budget per kernel model, keep groups as separate models, and decide on a worker (KA-13) before promising large models. Replace these numbers with the performance review's browser numbers.

### KA-4: Paint is lost from the second operand of every Boolean and from exploded groups

Severity: medium · Kind: bug · Verified: yes

Evidence: app.js:164-178 (reads `b.from` only), 549, 566. The app's `followColors` run against real kernel results: a painted receiver keeps 5 of 6 colors in an overlapping union, subtract or intersect; a painted second operand keeps 0 in all four cases tried. The first reviewer saw 0 of 6 in the browser for Explode and Union.

Detail: The kernel reports faces from the other model in `fromOther`, or keeps their ids with no lineage line when ids do not clash. `followColors` consults only the receiving part's color map, so the loss is silent. Follow Me also makes its result with an empty color map (app.js:575), so a painted profile loses its paint.

Recommendation: Pass the other part's color map into the carry, and read `fromOther` and kept ids. In the long term replace the parallel map (KA-5).

### KA-5: The kernel stores and carries face color but offers no public verb to set it

Severity: medium · Kind: gap · Verified: yes

Evidence: `FaceRecord.color` and `.tags` in the query types; `FaceAttributes.color` in the frame types. Scripts: a color written into a saved document is loaded, queried, drawn, saved again, carried through split, push, union, subtract, clone and undo, and written to STEP. The only setter is internal (`HalfEdgeMesh.setFaceColor`).

Detail: Workaround 7 exists only for want of a setter; the kernel's own carrying is better, because it handles both Boolean operands. The same gap holds for tags and the hidden flag. The internal setter must not be used: it bypasses history, and an undo then redo dropped the color.

Recommendation: Ask upstream for one public attribute verb (color, then tags and hidden). Design the material model so that the kernel's color string can become its per-face store later.

### KA-6: All eight workarounds are still needed at 0.2.0, and none is removed at HEAD

Severity: medium · Kind: fact · Verified: partly (0.2.0 run; HEAD read only)

Evidence: Appendix D, one row per workaround.

Detail: Workarounds 4 and 5 are stated kernel design, so they are permanent. Workarounds 2, 3, 6, 7 and 8 stand in for missing public options. Workaround 1 may be affected by offset work present only at HEAD. Two are incomplete in the app (KA-1, KA-4).

Recommendation: Keep each workaround in the adapter with a test that fails when the kernel no longer needs it. Send the missing options upstream as one list.

### KA-7: Refusals are shown as one sentence; notices, codes, stops and `canRun` are unused

Severity: medium · Kind: debt · Verified: yes

Evidence: app.js:155, 292, 1805 and 1872 read `error.message` only; nothing in app.js reads `notices`, `error.code`, `kind`, `stops` or `violations`, or calls `canRun`. A push too far returned `stops: [-3]`; a sweep round a closed wire committed with a `selfCrossing.cut` notice.

Detail: The kernel's sentences are good and showing them is right. What is lost: warnings on edits that committed never reach the user, including "this step was not checked" and "this solid crosses itself"; `stops` could let Push/Pull stop at the far face; `kind` separates a user's problem from a kernel fault. `canRun` checks operands and references only: it answered yes to a push that would remove the solid.

Recommendation: Define one result type in the adapter with message, code, kind, stops and notices, and show warnings after successful edits. Log refusals of kind `internal` with their `cause`.

### KA-8: Frames are incremental, but the app rebuilds every part after every edit

Severity: medium · Kind: debt · Verified: yes (code path; browser cost not measured here)

Evidence: app.js:1027-1032 (`syncView` calls `buildGeo` for the root and every instance's part), 833-866 (copies every face; never reads `reemittedFaces`, `reemittedEdges` or `spliced`). After one push in a 600-face model the next frame re-emitted 5 faces and 8 edges and reused 595 records, in 1.4 ms.

Detail: Each `frame()` names what changed since the last. The app discards that and copies all parts, including untouched ones. Dry-run and plan frames are whole frames by design.

Recommendation: Rebuild only parts whose model changed, then patch buffers from the re-emitted ids.

### KA-9: Picking scans every face, and there is no public spatial index

Severity: medium · Kind: risk · Verified: yes

Evidence: app.js:1148-1159 (`q.pickFace` once per placement), called for the cursor (1171, 1267, 1418) and for the hidden-behind-a-face test (1230). Kernel source comment on picking: "Both scan every face or edge: a host with a large model keeps its own spatial index". Script: 0.10, 0.31, 0.76 and 1.29 ms per pick at 300, 600, 2,400 and 4,800 faces.

Detail: One pick is cheap at these sizes, but cost is multiplied by placements and by occlusion tests on every pointer move. There is no vertex pick, candidate list or visibility filter. Frames carry kernel ids, so the host can pick against its own buffers.

Recommendation: Build picking and snapping on a host-side index made from frames, and use the kernel's exact queries only on the few candidates that survive.

### KA-10: Many expected features must be built above the kernel

Severity: medium · Kind: gap · Verified: yes

Evidence: index.md, "Where the kernel stops"; the list of 66 exports; the verbs folder at HEAD; scripts (`move` refuses a mirror with `not-rigid`, `transformEntities` with `reflects`). Appendix B.

Detail: There is no verb or query for guides, dimensions, text, section cuts, mirror, face reversal, nested instances, layers, hide and show, softening edges, textures, or copying sheets and wires between models. Several have partial support to build on.

Recommendation: Treat each as a host feature with its own design that names the kernel reads it relies on. Do not wait for the kernel.

### KA-11: Useful modeling verbs are unused

Severity: medium · Kind: opportunity · Verified: partly (those listed were run; limits come from decision records)

Evidence: Run on 0.2.0: `revolve` of a face (closed solid) and of an arc wire (a dome of 4 patches); `loft` of a square to a smaller square (volume 46.667); `fillet` of two box edges meeting at a corner; `offset` mode `wall` (sheet to slab, 7.2) and `chain` (open L); `sweep` round a mitred corner and along a level line plus arc.

Detail: Curved Follow Me paths are refused by the app (app.js:600), not by the kernel, though upright arcs need care (KA-19). Limits by decision: no general blends (125), loft refuses profiles it cannot pair (027), revolve refuses Bezier curves above cubic.

Recommendation: Use Appendix A as the source list for tool designs. Each design should name the verb, its refusal codes and its notices.

### KA-12: Drawing output, import and fabrication capabilities are unused

Severity: medium · Kind: opportunity · Verified: partly (`viewDrawing` and `writeStep` run; `readStep` and fabrication declared only)

Evidence: `viewDrawing` of a box with a recess gave 24 lines in 9 ms and an 8 KB SVG page. `readStep` declares progress, a cancel signal, streaming bodies and a worker option. `./fabrication` has 28 exports. The app's paper export passes only A3 landscape (app.js:2664).

Detail: Hidden-line plans and elevations are one call per view and accept placed models, which fits groups directly.

Recommendation: Design vector drawings on `viewDrawing` and STEP import on `readStep` in a worker. Fabrication is a scope question for the owner.

### KA-13: The kernel is single-threaded, looks worker-capable, and a Model cannot be posted between threads

Severity: medium · Kind: fact · Verified: partly (no worker was run)

Evidence: PORTABILITY.md (no WebAssembly; one thread). LOADING.md (`loadKernel()` from the main entry fetches nothing). `structuredClone(model)` gives an empty object that `query` cannot use; a frame clones in 4 to 7 ms at 600 faces. SECURITY.md lists process-wide state: tolerances, gate settings, caches, id counter.

Detail: No page-only global was found in the package. A model reaches another thread only as a saved document; frames are typed arrays and can be copied. Copy frames, never transfer them, because later frames reuse the records.

Recommendation: If a worker is adopted, keep the models in it, make verbs messages, and hold frames and a read cache on the main thread. Decide before more tools call `query` directly.

### KA-14: Versioning and merge primitives exist and work on small cases

Severity: medium · Kind: opportunity · Verified: yes (12-face models only)

Evidence: `reconcile` merged two copies edited on different solids with 0 conflicts in about 30 ms. With both copies pushing the same face it applied both edits, unless `rerun: false`, which gave 5 conflicts in 1 region and merged after a pick. `loadKernel({ writer })` names ids per writer; the app passes none (app.js:2746).

Detail: This is document-level merge of one kernel model, not live co-editing; Plumbline's instances, definitions, names and colors need their own merge. Saves of a loaded and edited model carry a `since` section with lineage and an edit list: 10% of the file after 10 edits, 27% after 200, in a 150-face model.

Recommendation: Base versioning on `version`, `since`, `diff` and `reconcile`, and choose deliberately whether two edits to one face compose or conflict. Decide whether shared files should carry the edit list.

### KA-15: The kernel keeps 400 undo steps per new model while the app can reach 48

Severity: low · Kind: debt · Verified: yes

Evidence: app.js:74 (`maxStackSize: 400`), 145 and 204 (cap 48). Heap per retained step: 107 KiB at 600 faces, 154 to 167 KiB at 2,400; with a 5-step stack, 7 KiB per edit.

Detail: Steps beyond the app's list cannot be undone but stay in memory, up to tens of megabytes. Clones and loaded models get the default 50.

Recommendation: Set the kernel stack from the same constant as the app's undo cap.

### KA-16: STEP export drops group names, and export code repeats what the writers do

Severity: medium · Kind: bug · Verified: yes

Evidence: app.js:2631-2637 passes `{ model, name }` per item, but `PlacedModel` has only `model` and `matrix`; a file written that way holds neither name and a single product with two solids. `writeStep` accepted a placed model with a matrix. The returned `ledger` is never read. STL is written from display triangles (app.js:2639-2656).

Detail: A consultant opening the file sees one unnamed set of solids. Baking each instance costs a clone and an edit, and can be refused (`reflects`) where placing would not be. The kernel's STL package writes placed models within a chord tolerance (declared, not run).

Recommendation: Pass placements, report the ledger, and stop passing names that are ignored. Ask upstream for names per body, and evaluate `kernel-stl` for STL.

### KA-17: No host-controlled level of detail, and frames are single precision

Severity: low · Kind: fact · Verified: yes

Evidence: A circle was 72 or 73 points at radius 0.01, 1 and 100 and at `linear` from 1e-6 to 1e-3. `q.edgePolyline` and `q.faceTriangles` take a `maxDeviation` (11 points at 0.05). Frame positions are `Float32Array`.

Detail: Display density is the kernel's choice per curve. Single precision matters once files with survey coordinates are imported.

Recommendation: Keep group geometry near its own origin and place it by matrix. Use the per-entity queries where a stated tolerance is needed.

### KA-18: Small API behaviors the adapter must guard

Severity: low · Kind: fact · Verified: yes

Evidence: Scripts. `refusalCodes('line')` throws a `TypeError`; the accepted name is `'draw.line'`. An option placed among the operands gives `invalid-operands`. `canRun` returns a promise. `offset` refusals also write `console.warn`. `intersect` of solids that do not overlap is refused, while `subtract` of one is `ok`. `unite` into an empty model is refused.

Detail: None is a defect; each can surprise a naive caller.

Recommendation: Encode these in the adapter's tests.

### KA-19: `sweep` reports success with wrong geometry on upright arcs [added in verification]

Severity: medium · Kind: risk · Verified: yes

Evidence: A 0.4 square swept along a semicircular arch of radius 2 standing in a vertical plane returned `ok`, no notices and no `validate` problems, with volume 0.0157 instead of 1.0053, in all 16 combinations of direction, winding and outline start. Arcs whose tangent stays at least 1 degree off vertical were exact. A post followed by an arch gave 0.4511 instead of 1.4853, with warnings.

Detail: The default frame uses world Z as "up" and switches where the path is vertical. Turning the setup so the arc lies level, sweeping, and turning back gave the exact volume. The app is not affected today because it refuses curved paths, but arches are an obvious next feature.

Recommendation: Before enabling curved paths, always sweep with the path's plane level, and check the result's volume against area times path length. Report the case upstream.

## Measurements

Node 22 on a 4-core container, kernel 0.2.0, single runs unless stated.

**Cost by model size** (separate boxes; one top face pushed per step):

| Faces in the model | Push, steady | First push after load | Dry run of a push | `pickFace` |
|---|---|---|---|---|
| 300 | 30 to 53 ms | 175 ms, with warm-up | 35 to 74 ms | 0.10 ms |
| 600 | 38 to 49 ms | 88 ms | 59 to 124 ms | 0.31 ms |
| 2,400 | 129 to 168 ms | 234 ms | 233 to 341 ms | 0.76 ms |
| 4,800 | 125 to 139 ms, after three slower | 792 ms | 359 to 646 ms | 1.29 ms |
| 9,600 (copied records) | about 62 ms | 1.5 s | not measured | not measured |
| 24,000 (copied records) | about 200 ms | 7.5 to 9.7 s | not measured | not measured |

The last two rows used documents made by duplicating records and dropping surface carriers, which the first edit may have to rebuild; treat their first-push times as an upper bound.

| Metric | Value |
|---|---|
| Public exports, 0.2.0 and HEAD | 66 and 66, same names; `draw` has 10 members |
| `loadKernel()` | 6 to 7 ms |
| Dry run on one box: line, circle, erase, fillet, subtract | 45, 55, 6, 36, 129 ms |
| Undo per step at 600 and 2,400 faces | 10 to 13 ms; 34 to 43 ms |
| Heap per face | about 5.5 KB |
| Frame after one push, 600 faces | 1.4 ms, 5 faces re-emitted |
| 600 faces: `saveModel`; parse plus `loadModel` | 5 to 8 ms; 28 to 39 ms |
| Saved size | 916 bytes per flat face |
| 600 faces: `clone`; `validate`; `massProperties` | 17 to 20 ms; 37 to 42 ms; 47 to 49 ms |

## Opportunities

Size in brackets: S, M, L.

- **Kernel adapter with a workaround register and upgrade suite (M).** Precondition for KA-2 and KA-13.
- **Dry-run previews for every tool (M).** Draw, erase, Boolean, sweep, fillet and revolve can preview as Push/Pull does; throttle on large models.
- **`canRun` to explain a tool before use (S).** Operand and reference checks only.
- **Push to the stop (S).** Use `stops` to offer "through to the back face".
- **Follow Me on curves, and a Revolve tool (M).** After KA-1 and KA-19.
- **Wall, slab and shell thickness from `offset` mode `wall` (M).**
- **Edge offset from `offset` mode `chain` (S).**
- **Rounds on straight edges from `fillet` (S).**
- **Loft and patch for roofs and canopies (M).**
- **Vector plans and elevations from `viewDrawing` (L).** Sections need a host cut first.
- **STEP import in a worker (M).** The first place to prove worker plumbing.
- **Kernel-side color (S, once a verb exists).** Fixes KA-4 and colors STEP and paper output.
- **Exact inference (M).** Intersections, tangents and perpendiculars from `intersectEdges`, `projectToFace`, `edgeCurve` and `tangentPlane`.
- **Hide and show through `frame({ visibility })` (S).** Picking must filter the same ids.
- **Named versions, visual diff and merge (L).**
- **Paper and fold features (M to L).** Scaled parts with flaps, nets, folded plates.
- **Agent tools (M).** The kernel publishes a tool server (37 tools) that can run in a web page's worker; its fit with Plumbline documents was not studied.
- **Incremental display (M).** KA-8.

## Questions for the owner

1. Can requests go to the kernel's maintainers? The list: attribute verb, placed and closed-path `sweep`, copy between models, shared history for clones, names in STEP, a pick index.
2. Until then, may the app use the kernel's internal entry for a placed sweep (it works at 0.2.0), or must it stay on the public surface?
3. What model size must stay interactive, per group and per document?
4. Follow each kernel release promptly, or pin and upgrade on a schedule?
5. Turn-based merge of saved versions, or live co-editing?
6. When two people push the same face, apply both edits or raise a conflict?
7. Are paper models, folding and fabrication checks in scope?
8. Is one color per face enough, or are textured materials and schedules required?

## Not verified

- Timings in a browser, and any run inside a Web Worker.
- Whether HEAD changes workaround 1; the kernel was not built at HEAD.
- The browser runs behind KA-1 and KA-4 were not repeated; the same app code was run in Node instead.
- Verbs declared but not run: `skin`, `patch`, `imprint`, `merge`, `develop`, `regrain`, `markCrease`, all fold and net verbs, offset modes `move`, `group` and `ladder`, `draw.points`, `ellipse`, `arc`, `arcCenterRadius` and `curve`, and `./fabrication`.
- `readStep`, and the STL, DXF, IFC, FOLD, civil and agent packages (declarations or guides read at most).
- The size at which a step commits unchecked (`postcondition-skipped`): not seen up to 24,000 faces.
- The known issue of a lone face showing its back after a line is drawn from its edge: two simple cases did not reproduce it.
- Behavior in other browser engines.

## Appendix A: Capability matrix

Verb form: `verb(model, operands, options?)`, resolving to `ok`, `value`, `error`, `notices`, `created`, `removed`, `became`. Every verb accepts `{ dryRun: true }` by contract (DRY_RUN.md); **bold** names were dry-run here. "Used" gives app.js lines.

**Drawing, creation and modification**

| Name | What it does; key parameters | Used | Limits |
|---|---|---|---|
| **`draw.line`** | Edges through `points`, `closed`; a closed flat loop makes a face; crossings split | 366, 378, 711 | Contact at one corner makes no face |
| **`draw.rectangle`** | Four `corners`, or origin, axis, width, depth | 389 | |
| **`draw.circle`** | Exact circle and disc; `center`, `radius`, `normal`, `hostFaceId` | 399 | 26 own codes |
| `draw.arcTwoPoint` | Arc by `start`, `end`, `bulge` | 405 | |
| `draw.arc`, `arcCenterRadius`, `ellipse`, `curve`, `points` | Three-point arc; center arc; ellipse; cubic Bezier; loose points | no | |
| `draw.cuboid` | Box or sector prism; `base`, `height` | sample, 2690 | |
| `sweep` | `profileFaceId` along `pathEdgeIds`; `orientation` follow or keep | 712 | Re-places the profile (KA-1); open paths; upright arcs (KA-19); consumes the path |
| `revolve` | Face or open wire about `axis`, `degrees` | no | Curved profiles do not unfold |
| `loft` | `sourceFaceId` to `targetFaceIds`, optional rails | no | No holes; refuses unpaired profiles |
| `skin`, `patch` | Ruled face between two edges; four-edge or 16-control patch | no | Not run |
| **`offset` `push`** | One face by `distance`; `shear`; `sides` | 432; preview 1803 | `too-far` gives `stops` |
| **`offset` `inset`** | Mitred frame inside a flat straight-edged face | 440; preview 1870 | Adds corner edges by design |
| `offset` `move`, `wall`, `chain`, `group`, `ladder` | Move faces in place; thicken; parallel chain; move loose edges or vertices | no | `wall` and `chain` run |
| **`fillet`** | Round one straight edge or a 2D corner; `radius` | no | No general blends |
| `imprint`, `merge` | Cut two faces where they cross; join triangle pairs | no | Not run |

**Booleans, transforms, erase**

| Name | What it does; key parameters | Used | Limits |
|---|---|---|---|
| `unite`, **`subtract`**, `intersect` | Boolean with `other`, which is never changed | 549, 566, 746, 760 | Closed solids only; clashing ids are renamed |
| **`move`** | Rigid `matrix` on the whole model | 335, 710 | No scale or mirror |
| **`transformEntities`** | Affine map of `entityIds`; neighbors follow; `bend` twist, flat or fold | 338, 479 (always fold) | No mirror |
| `planTransform` | Synchronous plan with a preview model | 1442 | Whole frame each time |
| **`erase`** | Removes entities and dependents | 299, 303, 323, 325, 376, 448, 500 | Dissolves vertices on straight runs |

**Sheet, fold, paper**

| Name | What it does | Used |
|---|---|---|
| `develop`, `regrain`, `markCrease` | Developable face from rulings; change ruling direction; mountain or valley intent | no |
| `fold`, `foldCurvedCrease`, `foldLayers`, `layOutNet`, `foldUpNet` | Rigid folding; curved crease; layered folds; nets out and up | no |
| `checkFlatFold`, `foldMechanism`, `unfold` | Folding advice and equations; unfold to hinged pieces | no |
| `paperModel` | Numbered parts at real scale; `paper`, `scale`, `flaps`, `colors` | 2664, A3 only |
| `paperPdf`, `paperPagesPdf`, `paperPageSvg` | Page writers | `paperPdf`, 2666 |
| `viewDrawing`, `viewStyles` | Hidden-line view of placed models; four styles | no |

**Queries** (`query(model)`, 35 public methods)

| Used by the app | Not used |
|---|---|
| `counts`, `faceIds`, `edgeIds`, `vertexIds`, `kindOf`, `edgeIdOf`, `face`, `edge`, `position`, `bodies`, `bodyOf`, `pickFace`, `edgePointAt`, `edgeLength`, `edgeCurve`, `tangentPlane`, `classifyPointOnFace`, `massProperties`, `develop` | `vertex`, `bounds`, `vertexRing`, `neighborsOfFace`, `pickEdge`, `edgePolyline`, `faceTriangles`, `faceDomain`, `facePointAt`, `faceNormalAt`, `projectToFace`, `faceSurface`, `intersectEdges`, `intersectEdgeFace`, `classifyPointInBody` (tests only), `unfold` |

**Display, history, files, checks, math**

| Name | What it does | Used |
|---|---|---|
| `tessellate(model).frame(options)` | Triangles and polylines with ids; names what changed | 834, 1444 |
| Other tessellation members | Selection geometry, curvature, isocurves, markers | no |
| `./three` entry | Frame to three.js geometry | no |
| `Model`, `clone()`, `MeshHistory`, `undo`, `redo` | Appendix C | 74, 189, 194 |
| `saveModel`, `loadModel` | Plain JSON with ids; load never throws on a document, and does not prove validity | 103, 116 |
| `diff`, `reconcile` | Changes between saves; three-way merge | no |
| `loadKernel({ writer })` | Start-up; ids named per writer | 2746, no options |
| `writeStep`; `readStep`, `serveStepReads` | STEP out; STEP in, optionally on a worker | 2635; no |
| `validate` | Problems against the kernel's rules | 764, 2778 |
| `isMeshClosed`, `computeEulerPoincareCounts`, `computeSignedVolume` | Direct checks | no |
| `canRun`, `refusalCodes`, `refusalKind`, `REFUSAL_KINDS` | Refusal helpers | no |
| `toleranceContext`, `KERNEL_TOLERANCES`, `configureTolerances`, `scaleFor` and related | Size-relative tolerances; process-wide | no |
| `./math` | Vectors, matrices, boxes, planes, rays | bundled as `KMatrix4`, never imported by app.js |
| `./core`, `./fabrication` | Lazy-loading entry; stock, cut plans, bend checks | no |

## Appendix B: What the kernel does not offer

| Need | Kernel status | What exists to build on |
|---|---|---|
| Guides, snapping | The host's, by statement | Exact queries |
| Dimensions, text, labels | None | A `texts` field on drawing pages |
| Section cuts | No public cut or section | `subtract` with a large box; `intersectEdgeFace` |
| Mirror | Refused (`not-rigid`, `reflects`) | A mirrored instance matrix can be drawn, not baked |
| Reverse a face | No verb; the kernel orients faces itself | Closed solids are oriented outward |
| Groups, nested instances, layers | The host's | Writers and `viewDrawing` accept placed models |
| Copy between models | No verb; `unite` brings in closed solids only | `clone()` and erase; save and load |
| Set color, tags, hidden | Stored and read; no setter (KA-5) | `frame({ visibility })` |
| Textures | None | `faceDomain`, `facePointAt` for a parameterization |
| Soften edges | `soft` is read, set only by the kernel | A host set of edge ids |
| Level of detail | None (KA-17) | `maxDeviation` per entity |
| General blends; repair of bad geometry | Out of scope by statement | `fillet`; `validate` |
| Closed or placed sweeps | Not public | Present internally |
| Live co-editing | None | `reconcile` |

## Appendix C: Refusals, frames and history

**Refusals.** A refused verb resolves with `ok: false` and `error`: `code` (stable), `message` (for the user), `kind`, and where relevant `violations`, `stops`, `touchingFaceIds`, `cause`.

| Kind | Meaning | Decided by `canRun` |
|---|---|---|
| `operands` | The call's shape | yes |
| `reference` | An id names nothing, or the wrong thing | yes |
| `geometry` | Well formed, but no answer | no |
| `loading` | A part is not loaded | no |
| `internal` | Kernel fault (`threw`, `postcondition-refused`) | no |

Any verb may return `invalid-operands`, `postcondition-refused`, `read-only-context`, `not-committed`, `load-failed`, `loading`, `cannot-build`, `zero-distance`, `unsupported-geometry`, `threw`. Each verb's own codes are in REFUSALS.md and at run time through `refusalCodes(verb)`.

**Notices** are `{ level: status | warning | error, code, message }` on every result. Seen or documented: `selfCrossing.cut`, `selfCrossing.crossing`, `sweep.not-developable`, `revolve.not-developable`, `transform.not-developable`, `postcondition-skipped`.

**Frames.**
- Options: `curvature`, `faceDebug`, `linear`, `visibility`.
- Face record: `face` (id, color, kind), `triangleVertexCount`, `positions` and `normals` (`Float32Array`), `cornerSlots`, `cornerIds`. There is no curved flag; use `q.face(id).flat`.
- Edge record: `id`, `startId`, `endId`, `soft`, `crease`, `curved`, `points` (`Float64Array`).
- Records are frozen and reused by identity. `reemittedFaces` and `reemittedEdges` are id lists. Partial tessellation exists only per entity, through queries.

**History.**
- Each committed verb is one step; the default depth is 50. Steps under the top keep only a delta.
- `new Model({ history })` lets models share a stack; `undo` then takes back the newest step, whichever model it changed.
- `clone()` keeps ids and starts an empty history; `loadModel` gives a history of its own. Neither accepts a history.
- `groupTop(count, name)` joins steps into one; `recentSteps(n)` gives names for an undo menu.

## Appendix D: The eight workarounds

| # | Workaround | At 0.2.0 (run) | At HEAD (read) |
|---|---|---|---|
| 1 | Walls beside a floor stay open | Needed: the pushed ring is an open body and a window cut is refused (`cannot-build`); without the inner face it closes at 216.00 and the cut gives 210.00. The dry run gives no warning | Unclear: new modules retry a push without open sheets beside it |
| 2 | `sweep` moves the profile | Needed; it also turns and mirrors it (KA-1) | Public verb unchanged; an internal placed variant exists |
| 3 | `sweep` refuses closed paths | Needed: `path-not-open-chain` | Still required open |
| 4 | Inset adds corner edges | Needed: 4 edges from old corners to new | By design |
| 5 | Corner contact makes no face | Needed: `ok` with 0 faces | By design ("Ruled, not a defect") |
| 6 | Nothing copies between models | Needed for sheets, wires, partial selections and empty receivers | No copy verb |
| 7 | No verb sets face color | Needed for setting only | Setter still internal |
| 8 | Clones and loaded models have separate histories | Needed; a clone keeps 50 steps whatever the source kept | Unchanged |

## Refuted in verification

No finding was removed. These claims in the first draft did not hold and were corrected:

- "Rolls by multiples of 90 degrees" (KA-1): asymmetric profiles are also mirrored, and an oblique first edge gives other angles.
- "A square profile hides both errors" (KA-1): it hides the turn, not the shift.
- "Pre-turn and pre-shift the profile by the inverse" (KA-1): `sweep` re-derives the profile's axes, so this has no effect on the turn.
- "Four times the faces gave four times the time", with about 0.7 s per push at 10,000 faces (KA-3): cost levels off; about 0.06 s was measured at 9,600 faces, though the first edit after loading is slow.
- "The kernel sweeps arcs and flat curves exactly" (KA-11): not on arcs that pass through vertical (KA-19).
- "`refusalCodes` throws for draw verbs" (KA-18): it works with their full names, such as `draw.line`.
- The agent tool server lists 37 tools, not 36.
