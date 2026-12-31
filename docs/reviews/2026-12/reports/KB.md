# KB: Kernel survey B: the format packages and the MCP server

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

## Summary

The kernel project's format packages are real and mostly work as described. STEP and STL go both ways and keep cylinders exact. DXF goes both ways for flat drawings. IFC is read-only, with exact solids and the building data. FOLD (origami) and civil (road alignments) are niche. All run as plain JavaScript in a browser bundle. Plumbline can gain STEP, STL, DXF and IFC import by wiring, once the document has somewhere to put the result.

Adapters must cover real gaps: a cut-off file can import as if complete, some losses are never reported, and a tiny DXF can expand without limit. Writing IFC, and most mesh and drawing formats, has no package.

The MCP server gives agents 37 tools over its own scene file. It knows nothing of Plumbline's groups, copies, colors or open tab. Its protocol class is reusable; its scene is not the right design.

## Strengths

- **Curves survive.** A box and a cylinder written to STEP came back with 8 planes, 1 true cylinder and the same volume to nine decimals. Through STL the cylinder was refitted from triangles, its volume within 0.00001%.
- **Most losses are reported as data.** Readers and writers return a `ledger` of entries (`kept`, `changed`, `lost`, `assumed`, `gained`), each with a sentence a user can read. KB-17 lists what it misses.
- **Wrong files are refused with a reason.** Empty and garbage files gave `{ ok: false, error: { code, message, kind } }` in every reader. KB-4, KB-16 and KB-18 are the exceptions.
- **No Node dependency in any library entry.** Every package bundles for a browser; only the MCP command imports Node modules.
- **Long reads can be managed.** STEP and IFC reads reported progress, delivered bodies one at a time and stopped on request in a test. The types offer the same for STL, plus workers for all three.
- **Serious testing upstream**, against public files as well as unit tests (Appendix C).
- **Imported solids are editable.** A wall read from IFC, its window already cut, was pushed 0.5 m taller and stayed valid (1.98 to 2.38 m³).

## Findings

Behavior was tested in Node 22 with the published 0.2.0 packages. File references such as `kernel-mcp/src/main.ts:84` are to the kernel project's `packages/` folder at commit dccf108 (version 0.2.1-pre.0, slightly ahead of 0.2.0). References such as IO-10 are to the other reports of this review.

### KB-1: The MCP server cannot work on the document open in the user's tab

Severity: medium · Kind: gap · Verified: yes

Evidence: `kernel-mcp/src/main.ts:84` (standard input and output; no network transport in the source). Given a Plumbline file, the server exits with "Not a scene file". None of its 37 tools opens, imports, paints, renames or groups. `_headers:6` sets `connect-src 'self'`.

Detail: An agent host starts the server as a local process on one JSON file holding named models and a unit. A Plumbline document has shared definitions, placements, colors and an active group, none of which the server can express. A browser tab cannot be started as a process, and the page's policy blocks a connection to a local one. Lowered from high: nothing in the product is broken, and API-12 rates the same gap medium.

Recommendation: Give Plumbline its own tools over its own command layer. Decide the transport between agent and tab separately (Appendix D).

### KB-2: Four import formats are within reach by wiring; the missing part is where to put the result

Severity: high · Kind: opportunity · Verified: yes

Evidence: An 18-placement STEP assembly read as 5 named bodies in 315 ms. A four-element IFC file read in 269 ms with its window opening cut. DXF outlines became faces, and one was pushed into a wall. `app.js:114` accepts only Plumbline's own JSON.

Detail: Each STEP, STL and IFC body is a kernel `Model` plus a matrix, which is what Plumbline's definitions and instances already are (`app.js:83`, `app.js:101-110`). The document has no reference object, no place for a GlobalId or a layer, and no import step in its undo list. This is the same gap as IO-10, seen from the kernel's side.

Recommendation: Design one import path (bytes to bodies, placements, names and ledger) with an adapter per package. Wire STEP and DXF first, then IFC, then STL.

### KB-3: Embedding the server over Plumbline's live models would bypass the app's undo

Severity: medium · Kind: risk · Verified: yes

Evidence: A model held by an application was given to the server's `Scene` with `adopt`, edited through a tool, then undone through the server's `undo`.

Detail: Tools edit an adopted model in place, which looks like a quick integration. But the server keeps its own undo: after `undo` the scene held a new 8 m³ model while the application still held the 12 m³ one. Neither the app's undo list, its colors nor its display would hear of an edit. `transform_model` moves geometry rather than a placement, and a copy is a separate model, so shared copies would come apart.

Recommendation: Do not run the stock tools on live document models. Agent edits must go through the same transaction as a user's.

### KB-4: A cut-off STEP, IFC, DXF or STL file can import as if it were complete

Severity: medium · Kind: risk · Verified: yes

Evidence: Sample files were cut at several points and read. The source of the shared STEP and IFC parser never requires the end marker.

| File | Cut | Result |
|---|---|---|
| IFC, 4 elements | 90% / 75% / 50% | 3 elements, no warning / refused / 1 element, no warning |
| STEP assembly, 5 bodies, 18 placements | in mid-record at 95%, 75%, 50% | refused |
| Same STEP file | between records at 97% / 90% / 85% | 16 placements / 3 bodies, 4 placements / 1 body; all `ok: true`, no warning |
| DXF, 5 entities | after the second entity / inside it | 2 entities / 1 entity, with an unclear ledger line |
| ASCII STL, two closed pieces | half | one closed body and one open |
| Binary STL | short | refused (checked by size) |

Detail: The ledger counts what arrived, not what is missing. `readIfc` also accepted a STEP file as `ok: true` with no elements. A user could place an incomplete part or building and not know.

Recommendation: Check for the end marker (`END-ISO-10303-21;`, `EOF`, `endsolid`) before calling a reader, treat an empty result as a failure, and always show a count of what arrived. Report it to the kernel project.

### KB-5: `drawDxf` is many history steps, although its documentation says one

Severity: medium · Kind: bug · Verified: yes

Evidence: `kernel-dxf/README.md:45` and `kernel-dxf/EXPECTATIONS.md:42` promise one step; `kernel-dxf/src/dxfDraw.ts:180-197` runs at least one drawing verb per entity. Four drawn entities took four undos. Sixty lines in a default model could be undone only 50 times, leaving ten behind.

Detail: Drawing a DXF straight into an open model could not be undone cleanly and could push the user's earlier steps out of the history. Plumbline's own list holds 48 steps (`app.js:145`), and API-7 describes what happens when one action exceeds that.

Recommendation: Draw into a fresh model and add it as one group in one transaction. Report the mismatch upstream.

### KB-6: Names, assemblies and colors are lost at different points

Severity: medium · Kind: gap · Verified: yes

Evidence: Two named bodies were written to STEP and neither name was in the file. Four placements of one model were written as four solids in one product and read back as one body. Colors placed on kernel face records were written to STEP, and `readStep` returned only a count of them. An IFC color was in the source document but not on the body.

Detail: `writeStep` takes a model and a matrix per body; there is no field for a body name and no assembly, so a repeated post is written in full each time. Plumbline does not keep colors on face records (IO-13), so none reach the file. `readStep` keeps part names and placements. IFC colors must be looked up in `read.document` by the application.

Recommendation: Ask the kernel project for named products and assemblies in `writeStep`, and for colors from `readStep`. Until then, tell the user what the file lacks.

### KB-7: `dryRun: true` is ignored by three MCP tools, and the edit is made

Severity: medium · Kind: bug · Verified: yes

Evidence: With `dryRun: true`, `transform_model` moved the model, `delete_model` deleted it and `set_units` changed the unit. `kernel-mcp/src/server.ts:23` tells agents "Every edit takes dryRun: true".

Detail: The three tools do not list the field, and unknown fields are dropped silently, so a misspelled field on any tool is accepted too. The longer contract document is accurate ("any edit that is one verb"); the instructions an agent actually receives, and the README, are not. The edits can be undone within the session.

Recommendation: In Plumbline's tools, refuse unknown fields and make dry run universal. Report upstream.

### KB-8: Formats architects are likely to expect have no kernel package

Severity: medium · Kind: gap · Verified: partly

Evidence: The exports of all eight packages; `kernel-ifc/EXPECTATIONS.md:11` ("It does not write IFC").

Detail: There is no IFC export, and no SKP, DWG, glTF, 3MF, USD or image support. OBJ is written only inside the MCP server and is not exported from it. The IFC source document can be written back with `toPart21()`, but without edits: after the wall was pushed taller, the re-read file still held 1.98 m³. What architects expect is a judgment, not checked with users.

Recommendation: Rank these by user need. IFC export needs its own writer, starting with extrusions, or upstream work.

### KB-9: The packages are experimental and locked to one kernel version

Severity: medium · Kind: risk · Verified: yes

Evidence: Each format package names `kernel` 0.2.0 exactly as a peer; `kernel-mcp` depends on it exactly. The type files of STEP, STL, DXF, IFC and FOLD carry only `experimental` stability tags; the civil README says names and signatures can change between releases. First npm releases date from 3 to 13 December 2026, with 0.2.0 on 28 December.

Detail: The kernel and every add-on must be upgraded together. The packages are under a month old, so signatures are likely to move.

Recommendation: Pin exact versions, wrap each package in one adapter, and make a round-trip test per format the upgrade gate.

### KB-10: The MCP server's safety model covers one local user and one folder

Severity: low · Kind: fact · Verified: yes

Evidence: `kernel-mcp/src/main.ts:26-45`; `kernel-mcp/src/tools.ts:851` and `:880`; `kernel-mcp/src/protocol.ts:285`. Exports outside the scene's folder, through a linked folder or over the scene file were all refused.

Detail: Other files inside the folder are overwritten without asking. Exports are marked read-only, by design, because they change no model; a host that auto-approves read-only tools will let them write files. There is no authentication, no limit on time, memory or model size was found, and a cancel message is accepted but does nothing. Lowered from medium: it affects Plumbline only if the model is copied.

Recommendation: Do not carry this model over to a networked or in-page agent. Plumbline needs consent, limits and visible, undoable edits.

### KB-11: Several README examples do not match the code

Severity: low · Kind: bug · Verified: yes

Evidence: `kernel-stl/README.md:38`, `:48`, `:284` and `:287` use `unit`, and line 284 uses `{ mesh }`; the code takes `units` and `{ model }`. The STEP, STL, DXF, IFC and FOLD READMEs show `read.code` or `read.message`; both are under `read.error`. `kernel-civil/README.md:29` shows `heading`; the field is `headingDegrees`.

Detail: The unit mistake is silent: `unit: 'm'` was ignored and lengths came in 1,000 times too small.

Recommendation: Write adapters from the type declarations, type-check them, and assert a known size in each round-trip test.

### KB-12: DXF carries drawings, not models

Severity: low · Kind: fact · Verified: yes

Evidence: Round trips of an outline, a flat pattern (`paperPageDxf`) and hidden-line views (`viewDrawing`); `kernel-dxf/EXPECTATIONS.md:100`.

Detail: A solid reaches DXF only as a flat pattern or a view. View drawings are in paper millimeters, so scale needs care (IO-19). On import, 3D entities, hatches and dimensions are counted and left out, and text is read but not drawn. Upstream records five large drawings (of 194) that did not finish drawing into a model within the test's time, though reading them was quick.

Recommendation: Offer plan and elevation export at 1:1. Import DXF as background linework first, and turn it into faces only on request.

### KB-13: The STL reader returns an interpretation of the mesh by default

Severity: low · Kind: fact · Verified: yes

Evidence: A wall with a round hole came back as 6 planes and 1 cylinder. A box and a cylinder (292 triangles) came back as 9 exact faces, or as 79 flat facets with `fit: false`.

Detail: By default the reader fits exact surfaces and moves corners slightly (0.0005 mm across a scene about 13 m in size); `report.moved` and `report.bodies` say so. One finely divided cylinder was reported as a cylinder but stored as a general ruled surface, so do not depend on the stored kind. Large organic meshes are slow (IO-11).

Recommendation: Label fitted imports as fitted, and offer "as triangles".

### KB-14: MCP replies and edits grow with the model

Severity: low · Kind: fact · Verified: yes

Evidence: The tool list is 42 KB of JSON (51 KB with ids listed, on a two-model scene). Listing 500 faces returned 61 KB of text. The median `make_box` rose from 11 to 25 ms between the first and last ten of 100 boxes in one model (8 to 18 ms on the re-run).

Detail: Each edit first saves every model it touches in full. The timing also includes the kernel's own growth, so it is a direction, not a rate.

Recommendation: In Plumbline's tools, summarize by group and return detail on request.

### KB-15: FOLD and civil have no near-term use in Plumbline

Severity: low · Kind: fact · Verified: yes

Evidence: A creased sheet was written, read and folded to 90 degrees. A road alignment was evaluated at a distance for position, height, grade and offset.

Detail: FOLD suits folded-plate and origami studies and refuses closed solids. Civil suits siting a building beside a road. Neither maps to a tool in the product today.

Recommendation: Leave both out. Revisit civil with a site or terrain feature.

### KB-16: A very small DXF file can expand without limit

Severity: medium · Kind: risk · Verified: yes [added in verification]

Evidence: The DXF reader (`kernel-dxf/src/dxfRead.ts`) does not bound how far a file can expand. The construction is withheld until the kernel's maintainers have been told. Files under 300 bytes produced 90,000 entities, and larger counts made `readDxf` throw a `RangeError` after 1 to 3 seconds instead of returning a refusal.

Detail: Time and memory have no practical bound. If Plumbline reads DXF on the page's main thread, opening such a file could freeze the tab. The kernel's security guide tells hosts to run untrusted reads in a worker with a time and memory limit.

Recommendation: Run every reader in a worker that can be terminated, with limits on time, file size and entity count, and catch exceptions. Ask upstream for an entity cap.

### KB-17: The ledger does not report every loss

Severity: medium · Kind: gap · Verified: yes [added in verification]

Evidence: A box with two loose lines beside it was written to STEP; the lines were left out and the ledger listed only what was kept. Body names dropped by `writeStep`, the color of a styled IFC element, and everything missing from a cut-off file (KB-4) also have no entry.

Detail: The ledger is the natural source for a "what was left out" report (IO-17). Shown alone, it would tell the user an export was complete when it was not. Loose lines are ordinary content in a Plumbline model.

Recommendation: Have each adapter compare what it sent or received with what the package reports, and add its own entries. Request the missing entries upstream.

### KB-18: Failures arrive in three different ways

Severity: low · Kind: fact · Verified: yes [added in verification]

Evidence: Bad files returned `{ ok: false, error }`. Cancelling a STEP or IFC read threw an `AbortError`. `readDxf(null)` threw a `TypeError`, and civil functions throw a `CivilRefusal` by design. The longest pause in the event loop was about 50 ms while reading a 137 KB STEP file or a 5 KB IFC file.

Detail: Code that checks only `ok` will miss a cancelled or crashed read. The pauses show that asynchronous readers still work in blocks on the calling thread.

Recommendation: Give all adapters one result type (done, refused, cancelled, crashed) and keep reads off the main thread.

## Measurements

| Metric | Value | Method |
|---|---|---|
| STEP write / read, box and cylinder | 36.5 / 53.1 ms | first call |
| STEP read, 137 KB assembly (5 bodies, 18 placements) | 315 ms; 167 ms on a second read | Node |
| STL read, 292 triangles, fitted / as triangles | 133 / 55 ms | first call / second call |
| IFC read, four elements with one opening | 269 ms; 107 ms on a second read | Node |
| DXF plan view of a small model | 56 ms | Node |
| DXF draw, 60 lines | 143 ms | Node |
| MCP server start to first reply | 793 ms (669 ms on the re-run) | command over standard input |
| MCP picture, 640 pixels | 144 ms (131 ms on the re-run) | same |
| Unpacked size: step, stl, dxf, ifc, fold, civil, mcp | 162, 447, 94, 442, 96, 25, 211 KB | npm registry |

Single runs on a shared machine: read them as orders of magnitude. Upstream reports about 5 s for a 215-element IFC file and about 25 s for 2,586 elements (not re-run).

Bundle increase over the kernel plus `writeStep`, minified for a browser with esbuild 0.25.12 (re-measured, identical):

| Added | Minified KB | Gzip KB |
|---|---|---|
| STEP reader | 279.5 | 103.8 |
| STL writer / writer and reader / everything | 2.3 / 324.4 / 442.9 | 1.1 / 121.1 / 166.5 |
| DXF | 28.2 | 10.6 |
| IFC | 439.5 | 157.3 |
| FOLD | 100.7 | 36.7 |
| Civil | 19.6 | 6.8 |
| MCP library | 53.5 | 19.4 |
| All together (they share code) | 778.0 | 283.9 |

## Opportunities

- **STEP import for catalog parts** (M). Names and placements map directly to definitions and instances.
- **DXF in and out** (M). The cheapest two-way package at 28 KB: trace a plan, send flat parts to a cutter, export elevations.
- **IFC as read-only context** (L). `readIfcDocument` lists stories and classes without building geometry, so the user can choose first; `select` then builds only those.
- **One worker for all readers** (M), with cancel, progress and hard limits.
- **Loss report panel** (S). One component shows any adapter's ledger, completed as KB-17 describes.
- **Loading on demand** (M). Every package is separable, so nothing need be added to the first load except the STL writer (2 KB).
- **Plumbline tool server** (L). Own tools on the exported `McpServer` class, over a shared command layer, serving agents, scripts and tests alike.
- **Format round-trip tests in Node** (S). They need no browser and catch upgrade breaks.
- **Upstream requests** (S). KB-4 to KB-7, KB-11, KB-16 and KB-17 are small, reproducible reports.

## Questions for the owner

1. Which matters first: receiving consultants' files (IFC, DXF), placing manufacturers' parts (STEP), or sending work out?
2. Is IFC export required? No kernel package provides it.
3. Should agents work on the open tab with the user watching, on files without a browser, or both?
4. May the content policy be relaxed to reach a local agent bridge or a model provider?
5. Is there a channel to the kernel project for the upstream requests?

## Not verified

- Worker support (`workers`, `serve…Reads`): read in the types, not run.
- Progress and cancellation for STL, DXF and FOLD.
- The format packages in a real browser. They bundle for one, and no Node import was found.
- Large real files. Upstream figures are quoted as theirs.
- Whether other CAD programs accept the STEP, STL and DXF files.
- `paperFit`, `fitSurface`, `simplifyMesh`, `largestSurfaceDistance`: listed, not run.

## Appendix A: capability matrix

| Package | Direction | Geometry | Names | Colors | Units | Assemblies, layers |
|---|---|---|---|---|---|---|
| kernel-step | read, write (AP242, AP214) | planes, cylinders, cones, spheres, tori, NURBS; solids and sheets; loose lines not written | read: per body and placement; write: one product name | read: counted, dropped; write: from kernel face records | mm, cm, m, in, ft; read converts to meters | read: bodies plus placements; write: flat |
| kernel-stl | read, write (binary, ASCII) | triangles; reader fits plane, cylinder, cone, sphere, torus | one per file | not handled | none in file; mm assumed | separate pieces become bodies |
| kernel-dxf | read (ASCII and binary, R12 on), write (AutoCAD 2000) | flat only: line, circle, arc, ellipse, spline, polyline, text | none | per layer | in file; unitless taken as mm | layers kept; blocks expanded |
| kernel-ifc | read only (IFC2X3, IFC4, IFC4X3) | extrusions, revolutions, sweeps, B-reps, meshes; openings cut | yes, with class and GlobalId | only in the source document | converts to meters | placements; story, building, site |
| kernel-fold | read, write | flat sheets with straight creases | title written; the reader returned the frame's title instead | none | in file; unitless scaled to 200 mm | fold steps |
| kernel-civil | computes only | road and rail alignments | none | none | meters | stations |
| kernel-mcp | own scene file; exports STEP, STL, OBJ, PDF, SVG | any kernel model | model names (ASCII, 64 characters) | none | mm, cm, m, in, ft | named models, no placements |

## Appendix B: signatures

| Function | Takes | Returns |
|---|---|---|
| `readStep(bytes, options?)` | `Uint8Array`; `sheets`, `signal`, `onProgress`, `onBody`, `workers` | `bodies`, `placements`, `unit`, `uncertainty`, `stats`, `validation`, `ledger` |
| `writeStep(bodies, options?)` | `[{ model, matrix? }]`; `name`, `author`, `timestamp`, `schema`, `units` | `text`, `ledger` (synchronous) |
| `readStl(bytes, options?)` | `units`, `tolerance`, `fit`, `name`, and the read controls | `bodies`, `placements`, `unit`, `tolerance`, `report`, `ledger` |
| `writeStl(bodies, options?)` | `units`, `ascii`, `maxDeviation`, `name` | `bytes`, `ledger` (synchronous) |
| `readDxf(file, options?)` | text or bytes; `signal`, `onProgress` | `drawing` (`units`, `layers`, `entities`), `version`, `ledger` |
| `drawDxf(model, drawing, options?)` | `units` for unitless files | `drawnCount`, `notDrawn`, `refusals` |
| `writeDxf(drawing)` | a flat drawing | `text`, `ledger` |
| `paperPageDxf(page, options?)` | a kernel paper page; `texts`, `layers` | a drawing |
| `readIfc(bytes, options?)` | `document`, `select` (classes, GlobalIds, places, box, own test), and the read controls | `elements` (each with `bodies`, `cuts`, `refused`), `schema`, `unit`, `stats`, `cuts`, `ledger`, `document` |
| `readIfcDocument(bytes)` | bytes | the source document, no geometry |
| `readFold(file, options?)` | text or bytes; `name`, `signal`, `onProgress` | `model`, `title`, `foldStepCount`, `vertexIds`, `stepFrames`, `ledger` |
| `writeFold(model, options?)` | `faceIds`, `units`, `title`, `creator` | `text`, `ledger` |
| `alignmentFromDesign(design)` | `horizontal`, `vertical`, `startStation` | `Alignment`: `at`, `heightAt`, `frameAt`, `stationAt`, `nearest`, `locate` and others |

`read…` functions are asynchronous. The STL package also exports `fitSurface`, `largestSurfaceDistance`, `paperFit` and `simplifyMesh`; STEP, STL and IFC export a `serve…Reads` function for the worker side.

## Appendix C: dependencies, tests and documented limits

Corpus results are upstream's own, from each package's `EXPECTATIONS.md`; they were not re-run. Test counts are declarations found in each package's source folder.

| Package | Dependencies beyond the kernel | Tests | Public files | Documented limits |
|---|---|---|---|---|
| step | earcut | 46 | 217 of 300 models from one public set exact, 40 more within 0.1% | no materials, dimensions or feature history; does not repair bad shells |
| stl | earcut | 113 | of 100 public parts: 51 fitted whole, 18 in part, 29 kept as triangles, 2 refused | freeform faces are not recovered |
| dxf | none | 27 | 190 of 194 read | no hatches, dimensions, 3D or paper space; elliptic arcs, rational and higher-degree splines not drawn |
| ifc | earcut | 204 | 103 files, 41,930 elements, 71 body items refused | no writing; 20 shape types unsupported |
| fold | earcut | 54 | 99 of 105 read | layer orders not read; curved creases written as straight pieces |
| civil | none | none in the package | none stated | vertical clothoids refused; no map projection |
| mcp | kernel-step, kernel-stl, zod | 26 | not applicable | see KB-1, KB-10 |

All require Node 20 or later when run in Node.

## Appendix D: the MCP server

**What it is.** A command, `commonplace-kernel-mcp scene.json [--read-only] [--id-enums]`, speaking JSON-RPC over standard input and output, and a library without a transport. The published server listed exactly the 37 tools in the project's `MCP_TOOLS.md`. Read-only mode offers nine.

| Question | Answer |
|---|---|
| How are models held? | One scene: models by name, one unit, 100 undo steps across all models |
| Load and save? | Loads the file named at start; `save` writes it. No tool opens another file |
| Render images? | Yes: `view`, a software-drawn PNG of 128 to 1,600 pixels |
| Describe in text? | Yes: `scene_summary`, `list_faces`, `list_edges`, `describe`, `measure`, `pick` |
| What does an edit return? | New ids, counts removed, what became of changed faces, notices; or a refusal with a code |
| Resources and prompts? | `scene://summary`, `scene://file`; one prompt, `build` |

**The tools.** Most take `model` (default `main`). "D" marks tools that accept `dryRun`.

| Group | Tools and main inputs | Returns |
|---|---|---|
| Read | `scene_summary`; `list_faces` (facing, near, limit); `list_edges` (faceId, wiresOnly); `describe` (id); `pick` (from, direction); `measure`; `view` (view or direction, models, size) | facts as text and data; `view` a PNG |
| Draw (D) | `make_box` (corner, size); `make_cylinder` (center, radius, height); `draw_line` (points); `draw_rectangle` (corners); `draw_circle` (center, radius); `draw_arc` (start, through, end); `draw_curve` (curve) | the edit reply |
| Shape (D) | `offset` (mode, ids, distance); `revolve` (profile, axis); `loft`; `sweep`; `skin`; `develop`; `fillet`; `patch`; `erase` (entityIds); `mark_crease`; `fold` | the edit reply |
| Combine and move | `unite`, `subtract`, `intersect` (other) (D); `transform_entities` (D); `transform_model` (translate, rotate, copyTo); `delete_model` | the edit reply |
| Session | `undo`, `redo`, `set_units`, `save` | history state, unit or file path |
| Export | `export_scene` (step, stl, obj; models, path); `export_paper_pattern` (pdf, svg; paper, ratio, path) | file path, plus the STEP ledger or the pattern's pieces |

**Three ways to use it with Plumbline:**

| Route | Works today? | Problem |
|---|---|---|
| Stock server, with the user moving files | Partly: its STEP exports can be passed on | No live document; groups, copies and colors lost |
| `createServer` in the page over a converted scene | Yes, in Node; the API review ran it in a page worker | A second document model and a second undo (KB-3) |
| Plumbline's own tools on the exported `McpServer` class | Yes: a custom `paint` tool ran and rejected a bad color | Tools must be written, and a transport designed |

The third is the sound direction. It reuses protocol handling, schema checks and the error form. Worth copying: ids in every edit reply, refusals as data, dry run, and a picture tool.

Reaching the tab still needs one of two things: an agent client running inside the page, or a small local bridge process that the agent host starts and the tab connects to. Either needs a change to `connect-src` and explicit user consent.

## Refuted in verification

No finding was refuted as a whole. These statements were removed or corrected:

- "A cut STEP assembly was refused": true only for cuts in the middle of a record. Cut between records, the same file imported with parts missing (KB-4).
- "Losses are reported as data", without exceptions, and that the ledger can be shown almost unchanged: several losses have no entry (KB-17).
- "Bad input is refused, not thrown", with two exceptions: some small DXF files, and a null argument, throw (KB-16, KB-18).
- The 292 triangles that became 79 faces were a box and a cylinder, not the wall with a hole (KB-13).
- Severity: KB-1 lowered from high to medium, KB-10 from medium to low.
- `set_units` ignoring dry run was judged from its schema in the draft; it has now been run and confirmed (KB-7).
