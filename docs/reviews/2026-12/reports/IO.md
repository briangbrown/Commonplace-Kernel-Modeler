# IO: Interoperability: import and export

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

## Summary

Plumbline writes STEP, STL and a flat-pattern PDF, and reads only its own JSON. The STEP geometry is exact, but the file is one product: group names, shared definitions and paint are dropped. The STL is closed part by part, but it is hand-written ASCII with no unit, scale or tolerance choice. The PDF is a cut-and-glue pattern of one part, not a drawing. No image, drawing, mesh or CAD part can come in, and the document has no place for one. Files are opened almost unchecked: a color entry reaches the page as markup. Nothing tells the user what an export left out. Much is within reach: hidden-line views, quantities and viewport images need no new dependency, and published kernel packages read STEP, STL, DXF and IFC in plain JavaScript. The missing pieces are a format layer, validation and a reference object.

## Strengths

- **STEP geometry is exact.** The sample is 9 closed solids with 82 planar faces, in meters; a round hole is a true cylinder.
- **STL shells are closed and correctly oriented part by part**, including mirrored groups (`app.js:2643`, `app.js:2648`).
- **Exports run on the edit queue** (`app.js:2628`), so they cannot interleave with an edit; failures become a status message.
- **Definitions are separate from placements** (`app.js:83`, `app.js:101-110`), which maps directly onto formats with instancing.
- **Vector drawing code is already shipped.** The bundle exports the whole kernel namespace (`build/vendor-entry.js:2`), including `viewDrawing`, `paperPageSvg` and `paperPagesPdf`.
- **The kernel's format packages fit the security policy**: none contains WebAssembly or starts a worker itself.
- **Exports are scriptable** (`window.plumbline.exportText`).

## Findings

"Verified: partly" means the code and the kernel behavior were re-checked in Node, but a browser observation comes from the first reviewer's recorded run.

### IO-1: Text from an opened file is inserted into the page as markup

Severity: critical · Kind: bug · Verified: partly

Evidence: `app.js:118` reads the color table unchecked; `app.js:2528` puts the color in a panel row; `app.js:2498` and `app.js:2564` build and assign HTML. Running the app's own load and save code in Node showed markup in a color entry surviving both.

Detail: The text becomes page elements. The production policy (`_headers:6`) blocks script but not other markup, so a file can imitate the interface (SEC-1). Autosave stores the opened document (`app.js:2604`), so the markup should return on the next visit. Critical by the review's scale (exploitable by opening a file), with lower impact on the production site.

Recommendation: Accept only `#rrggbb` colors, build the panel with `textContent`, and add a hostile-file test. Keep the policy as a second line of defense.

### IO-2: There is no format layer: one function, text only, everything bundled up front

Severity: high · Kind: debt · Verified: yes

Evidence: `app.js:2627-2673` (three branches of one function); `app.js:2407-2411` (names, types and PDF byte conversion per command); `app.js:2460-2463` (open reads text); `index.html:122-126`; `build/site.mjs:5` (fixed list of five files).

Detail: A new export edits the core function, the command table and the toolbar; a new import has nowhere to go. Exports are strings, so binary formats have no natural path. Added the way `writeStep` was, a reader costs every visitor 278 KB (STEP), 324 KB (STL) or 438 KB (IFC) on top of 4.69 MB. A separately loaded format file would not even be deployed today.

Recommendation: Introduce a format registry with lazy loading, byte-based results and a loss report (see "Where formats should live").

### IO-3: STEP export flattens the document: one product, no names, no assembly, no colors

Severity: high · Kind: bug · Verified: yes

Evidence: `app.js:2631-2637`; kernel-step 0.2.0 `index.js:2321-2331` reads only model and matrix from each item. Re-run: two named items gave one product, two solids and neither name.

Detail: The app passes names that `writeStep` ignores, and paint never reaches it (IO-13). Each instance is a full copy: 400 more posts took the file from 97 KB to 2.64 MB and the export from 86 to 946 ms, while the JSON grew from 82 to 124 KB. Colors can be carried today through the kernel's face records (re-run: styled faces appear); named, shared parts cannot, because the public function forces a `flat` structure.

Recommendation: Carry colors, name the product after the document, and state what is lost. Ask the kernel project for body names and assemblies in `writeStep`.

### IO-4: Opened documents are not checked beyond the kernel's own load

Severity: medium · Kind: risk · Verified: yes

Evidence: `app.js:113-127`; the kernel's SAVE_AND_LOAD guide, lines 124-125, tells hosts to run `validate` on foreign documents. Re-run in Node with five damaged matrices and `version: 99`: all accepted.

Detail: A mirrored, flattened, non-finite, short or non-array matrix opens normally; STEP export of the whole document is then refused, and three of the five give `NaN` coordinates in STL. The `version` field is written but never read. Groups whose definition is missing are dropped silently, and a missing matrix is reported as "not valid JSON" (`app.js:2618-2620`). `K.validate` took 13 ms for the sample's six parts.

Recommendation: Check the envelope against a schema (16 finite numbers, non-zero determinant, known ids, color syntax, version), then run `K.validate` per part. Refuse or repair with a message.

### IO-5: One group the kernel cannot bake stops the whole STEP export

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:329-340` and `app.js:2633`. Re-run: baking a mirrored box is refused; `writeStep` with the same matrix read back as one valid body of 6 m³.

Detail: Every instance is baked into a clone first, and one refusal loses the file. The tools cannot mirror today (`app.js:2112`, `app.js:2140`), but a file or script can, and a Mirror command is likely to be wanted. The bake is unnecessary: ten placements (rigid, scaled, stretched, sheared, mirrored) passed as matrices all read back correctly. However, `writeStep` throws on non-finite matrices and silently writes a flattened one.

Recommendation: Pass `{ model, matrix }`, after checking that the matrix is finite and not flat. Export what can be exported and list the rest.

### IO-6: STL is written by the app from display triangles, not by the kernel's writer

Severity: medium · Kind: debt · Verified: yes

Evidence: `app.js:2639-2657`; `app.js:834` (display tessellation, no tolerance). Re-measured: 71 segments per circle at radii from 0.05 to 50 m.

Detail: The triangles come from the kernel, but the writer duplicates a kernel package. Facets are 0.5 mm off the curve at 0.5 m radius, 4.9 mm at 5 m and 49 mm at 50 m, with no setting. Units (millimeters) are stated only in the button's tooltip (`index.html:125`), and the ASCII file is 2.5 times the binary size. kernel-stl's `writeStl` adds 2.3 KB and offers binary, units, placement and `maxDeviation`.

Recommendation: Use `writeStl` behind the registry, with unit, scale and tolerance options.

### IO-7: STL puts every body in one shell, writes open faces silently, and cannot export a selection

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:2640-2656` (one `solid` for all placements, no closedness test). Recount on the sample file: 248 triangles, 0 open edges, 3 edges shared by more than two triangles.

Detail: Touching solids fuse: the kernel's STL reader found 9 pieces and counted only 7 as closed. A lone face exports as two triangles with four open edges and the normal "Saved" message. Printing one part requires deleting the others.

Recommendation: Export by selection or body, and warn with a count when a body is open. Offer 3MF for multi-body prints.

### IO-8: "Flat PDF" is a paper-craft pattern of one part, with fixed options and a misleading label

Severity: medium · Kind: gap · Verified: yes

Evidence: `app.js:2658-2666`; tooltip "of the selected faces, or of the whole model" (`index.html:126`); the kernel's PAPER guide, lines 314-321.

Detail: The page holds glue flaps, seam numbers and fold angles at a fitted scale (1:50 for the sample) that is not printed. With nothing selected only the root part is laid out; with two groups selected the selection is ignored and the output is byte-identical. Paper size, scale, flaps, board thickness and registration marks are kernel options the app does not pass.

Recommendation: Rename the command, expose the options, lay out every selected group and print the scale. Offer the pages as SVG and DXF for cutting machines.

### IO-9: No drawing or image output, although most of the code is shipped

Severity: medium · Kind: gap · Verified: partly

Evidence: `build/vendor-entry.js:2`; `app.js:772` (drawing buffer kept); no such command at `app.js:2405-2429`. Measured: sample views in 12 to 74 ms; four views as a 43 KB vector PDF.

Detail: Architects hand over drawings and pictures before models. Hidden-line elevations, roof plans and axonometrics work now as SVG and PDF, and as DXF for 12.8 KB more. The viewport can be captured as PNG. Limits: parallel projection only, and no section cut, dimensions, text or title block; DXF scale needs care (IO-19).

Recommendation: Make "Export view" (PNG, SVG, PDF, DXF at a stated scale) the first new export.

### IO-10: The only import is Plumbline's own JSON, and the document has no place for reference geometry

Severity: high · Kind: gap · Verified: yes

Evidence: `app.js:114`; `index.html:150` (`.json` only); no drop or paste handler in `app.js`; `app.js:1148-1158` and `app.js:869-886` (picking and snapping read kernel parts only).

Detail: No image to trace, DXF background, context mesh or manufacturer's STEP part can enter a model. Bare kernel documents and the kernel agent server's scene files are refused too. Raised from medium: the missing document entry blocks every reference import.

Recommendation: Design a "reference object" (image, linework or mesh: placed, visible, snap-to, not editable) before adding import formats.

### IO-11: Turning an imported mesh into kernel faces does not scale

Severity: medium · Kind: risk · Verified: partly

Evidence: kernel-stl 0.2.0 on synthetic terrain, in Node; recorded results and arithmetic checked, not re-run.

Detail: Small prismatic meshes convert well: a 300-triangle holed block became 6 planes and one cylinder in 41 ms. A 20,000-triangle terrain took 1.9 s as plain triangles and saved as 16.5 MB of JSON, about 825 bytes per triangle. The fitted read of it was stopped at 60 s and returned only at 107 s.

Recommendation: Keep imported meshes as display-only reference objects. Offer "convert to solid" per object, under a size limit, on a worker that can be terminated.

### IO-12: The content security policy blocks what several import libraries need

Severity: medium · Kind: risk · Verified: partly

Evidence: `_headers:6`; three.js `GLTFLoader.js:2684` and `:3392` with `ImageBitmapLoader.js:168` (embedded textures are fetched from blob URLs). Recorded browser probes: WebAssembly, blob workers and `fetch` of blob or data URLs blocked; blob images, same-origin lazy modules and workers allowed.

Detail: three's Draco, KTX2 and Rhino loaders need WebAssembly or blob workers. Textured glTF import needs `blob:` in `connect-src`. The kernel's packages need none.

Recommendation: Treat each policy change as a recorded per-format decision, and prefer plain-JavaScript readers.

### IO-13: Paint is kept outside the kernel, so no kernel writer sees it, and there are no materials

Severity: medium · Kind: debt · Verified: yes

Evidence: `app.js:76-78`, `app.js:103`, `app.js:166-182`; kernel 0.2.0 types let a face carry a color, but there is no public verb to set one.

Detail: Colors are a side table from face id to a CSS string. STEP, paper patterns and view drawings can use a kernel face color, but get none. In a re-run, colors written into the saved face records loaded, reached STEP and survived a push. There is no material name, texture or finish to map to glTF, IFC or OBJ.

Recommendation: Decide one color and material table and one function that hands it to every exporter. Ask the kernel project for a public face-color verb.

### IO-14: There is no clipboard support

Severity: medium · Kind: gap · Verified: yes

Evidence: no copy, cut or paste in the command table (`app.js:2405-2429`) and no clipboard code in `app.js`.

Detail: Geometry cannot move between two tabs or documents, and an image cannot be pasted as an underlay. No header restricts the clipboard.

Recommendation: Copy the selection as validated Plumbline JSON (IO-4). Route pasted images to the image underlay.

### IO-15: Exports ignore the document's name, unit and scale, and STEP output is not reproducible

Severity: low · Kind: gap · Verified: yes

Evidence: `app.js:2407-2411` and `app.js:2635` (constant names); kernel-step `index.js:2325` (timestamp defaults to now).

Detail: Files are always `model.step`, `model.stl` and so on. STEP is always meters and STL always millimeters at full size, though model makers need 1:50 or 1:100. Two exports of an unchanged model differ by timestamp.

Recommendation: Give the document a name and each exporter unit and scale options. Pin the timestamp in tests.

### IO-16: Export tests check only the first bytes and a minimum length

Severity: low · Kind: risk · Verified: yes

Evidence: `tests/acceptance.mjs:406-411`.

Detail: A regression that drops every group, writes open shells or loses the unit would pass.

Recommendation: Assert solid count, closedness, unit, overall size and read-back per format.

### IO-17: Exports never tell the user what was left out

Severity: medium · Kind: gap · Verified: yes

Evidence: `app.js:2635-2637` ignores the returned ledger; `app.js:2616` always says "Saved".

Detail: The same message follows a complete file and one without names, colors or loose edges. The kernel ledger alone is not enough: for a model of loose edges `writeStep` succeeded with no geometry and reported only "kept units". Raised from low: the losses reach other firms unannounced.

Recommendation: Show a short report after every export and import, built from the kernel ledger plus the app's own count of names, colors, open bodies and loose edges.

### IO-18: The kernel's format packages are experimental, and a README example does not match the code

Severity: low · Kind: risk · Verified: yes

Evidence: the kernel-stl README (lines 38 and 284) writes `unit` and `{ mesh }`; version 0.2.0 reads `units` and `{ model }`. Re-run: `{ unit: 'm' }` was silently read as millimeters.

Detail: The misspelled option gives a factor of 1,000 with no error.

Recommendation: Keep exact version pins (`package.json:14-16`) and one adapter per package. Assert overall size in a round-trip test.

### IO-19: Drawings are in paper millimeters, so a naive DXF export has the wrong size

Severity: low · Kind: risk · Verified: yes [added in verification]

Evidence: the 5.486 m wide sample, drawn with `viewDrawing` on an A3 page and written with `writeDxf`, gave a DXF 395.7 "mm" wide; with `scale: 1000` and a large page it was 5,486.4 mm.

Detail: SVG and PDF are pages, but consultants generally expect DXF at full size. The default fit also gives an arbitrary scale (about 1:13.9 here).

Recommendation: Write DXF at 1:1 by default and give SVG and PDF a named scale. Test the overall width.

### IO-20: A group holding only loose edges exports as an empty STEP file reported as saved

Severity: low · Kind: bug · Verified: partly [added in verification]

Evidence: `app.js:2632` checks the root for faces, but `app.js:2633` adds every group unchecked; `app.js:511-520` allows groups of edges. In Node, `writeStep` on a loose-edge model returned success and a 1.5 KB file with no geometry.

Detail: With no other content the "nothing to export" message never appears. The app path was read, not run.

Recommendation: Count faces per item, skip empty ones and name them in the report.

### IO-21: The file and autosave containers cannot hold imported content

Severity: medium · Kind: risk · Verified: partly [added in verification]

Evidence: `app.js:101-110` (one JSON text, no binary parts); `app.js:2600-2605` (autosave writes it whole to `localStorage`; a failure is only a console warning).

Detail: Images and meshes would have to be embedded as text. One 20,000-triangle terrain converted to kernel faces is 16.5 MB, beyond the few megabytes browsers usually allow (general knowledge, not measured). Autosave would then stop without telling the user.

Recommendation: Decide on a container with binary parts and a larger browser store before adding imports. Show autosave failure in the interface.

## Measurements

Single runs on a 4-core container, Node 22 and headless Chromium with software rendering; treat times as orders of magnitude. ✓ = repeated or recounted in verification.

| Metric | Value |
|---|---|
| Sample document | root of 33 faces, 8 groups, 5 definitions; JSON 81.5 KB |
| STEP, sample | 96,790 bytes; 9 solids; 82 planes; 0 colors ✓; 38 to 86 ms |
| STEP per extra copy of a post | about 6.4 KB and 2.1 ms; JSON about 107 bytes |
| STEP of a cylinder stretched 2x | 2 planes and one rational B-spline surface |
| STL, sample | 31,463 bytes ASCII (12,484 binary); 248 triangles ✓; under 2 ms |
| STL volume against the kernel | within one part in a million on flat solids; +0.006 % on the holed block |
| STL `maxDeviation`, holed block | 5 mm 104 triangles; 1 mm 208; 0.1 mm 620; 0.01 mm 1,916; all closed |
| Single-precision error | 3.1 mm at 100 km from the origin, 12.5 mm at 500 km; STEP exact |
| Flat-pattern PDF | 22 KB, 1 page, A3 landscape, 61 ms |
| View drawings (SVG) | 12 to 74 ms; 1.3 to 59 KB |
| GLB from display buffers | 28.6 KB, 9 ms; 10 nodes, 6 meshes (four posts share one) ✓; root matrix turns Z up to Y up ✓ |
| USDZ from display buffers | 75.7 KB, 5 ms; double-sided materials unsupported |

Cost of formats, minified (gzip), when added alone to the single bundle:

| Code | Added KB | Code | Added KB |
|---|---|---|---|
| STEP in | 278 (103) | GLTFExporter | 35 (10) |
| STL out | 2.3 (1.2) | USDZExporter | 22 (9) |
| STL in and out | 324 (121) | GLTFLoader | 44 (13) |
| DXF out | 12.8 (4.8) | OBJ and MTL loaders | 13 (4) |
| DXF in and out | 28 (11) | ColladaLoader | 43 (12) |
| IFC in | 438 (157) | FBXLoader | 48 (16) |
| | | 3MFLoader | 19 (7) |

## Opportunities

Recommended order. The first three are prerequisites. S = days, M = one to two weeks, L = several weeks, for one developer.

1. Close the open-file hole and validate documents (IO-1, IO-4). S. Every import and the clipboard reuse it.
2. Format registry, byte results, export report, document name (IO-2, IO-15, IO-17). M.
3. Decide the color and material table (IO-13). S to decide, M to carry through.
4. Repair STEP: placement by matrix, colors, units, report; file the kernel request (IO-3, IO-5, IO-20). S.
5. STL through the kernel writer, with tolerance, unit, scale and selection (IO-6, IO-7). S.
6. PNG and JPEG of the view at a chosen resolution. S.
7. Vector views as SVG, PDF and DXF at stated scales (IO-9, IO-19). M.
8. Flat pattern with options, all selected groups, SVG and DXF (IO-8). S.
9. Quantities as CSV from kernel volumes, areas and group counts. S.
10. GLB export with names and instancing. S.
11. USDZ export for phone augmented reality. S to M.
12. Clipboard copy and paste between documents (IO-14). S to M.
13. The reference object and a container for binary content (IO-10, IO-21). L. Everything below depends on it.
14. Image underlay with two-point scaling. M.
15. DXF underlay; also the practical answer to DWG. M.
16. Mesh references: GLB, OBJ, DAE, STL, 3MF, FBX through one path. M.
17. STEP import on a worker, with its report. M.
18. "Convert to solid" for small meshes and drawings. M.
19. 3MF export for multi-body, colored prints. M.
20. IFC import as context, by element selection. L.
21. Short spikes, then decisions: DWG, SKP, PDF underlay, IFC export, point clouds.

Also: accept kernel documents on open; publish the file schema; model-scale presets; floor plans by Boolean cut (untested); a corpus of real exchange files for tests.

## Questions for the owner

1. Who is the first exchange partner: 2D CAD consultants, BIM coordinators, renderers, fabricators or clients?
2. Is a GPL-3.0 dependency acceptable? One DWG reader found has that license.
3. May the security policy allow WebAssembly when a format needs it?
4. Must everything stay in the browser, with no conversion server?
5. Are imported meshes acceptable as reference-only at first: visible and snap-to, not editable?
6. Is there a line to the kernel project for STEP names and assemblies, a face-color verb and section views?
7. Is IFC export a goal? It needs building-element classes Plumbline lacks.
8. Should the model carry materials, or stay with plain colors?
9. Must SketchUp files open directly, or is exporting DAE or OBJ from SketchUp acceptable?
10. Are drawing sheets in scope, or only single views?
11. Should export units follow the display unit, or stay fixed per format with an option?
12. Is the Plumbline JSON a public, documented format, or private to the app?

## Not verified

- Acceptance of the STEP, STL, PDF, GLB and USDZ files by other software; only the kernel's readers and file structure were checked.
- Browser results in IO-1, IO-9 and IO-12 were not re-run in verification.
- Textured glTF import under the policy, end to end.
- kernel-ifc, kernel-fold and kernel-civil were not run for this report; limits are as documented.
- STEP files from other CAD systems, and STEP reading time in a browser.
- Third-party packages: only registry entries were read. Whether the SKP and DWG packages read real files, run in a browser or are maintained is unknown.
- SketchUp's export formats by edition; OBJ and FBX up-axis habits; custom clipboard formats across browsers.
- Color survival in kernel face records beyond a single push.

## Appendix A: exchange matrix

Routes: **K** = kernel package, **T** = three.js 0.181.2 module, **B** = already in the bundle or browser, **R** = registry package, not tried.

| Format | Direction | Who asks, when | Route | Lost or limiting |
|---|---|---|---|---|
| STEP | out | fabricators, late design | K, exists | names, assembly, colors today |
| STEP | in | catalog parts, any phase | K kernel-step | colors, materials; slow on complex parts |
| STL | out | 3D printing, early design | K kernel-stl | units, colors, names |
| STL | in | downloaded objects | K for solids, T for reference | unit unknown; large meshes stay reference |
| 3MF | out | multi-body prints | own writer, or R | exact surfaces |
| 3MF | in | print files | T | reference mesh |
| DXF | out | consultants, laser cutting | K kernel-dxf | no dimensions, hatches or sections; scale (IO-19) |
| DXF | in | survey, site plan, from day one | K kernel-dxf | hatches, dimensions, 3D entities; large sheets slow to draw as edges |
| DWG | both | every AutoCAD consultant | not in kernel or three; R: one GPL-3.0, one MIT | ask for DXF instead |
| IFC | in | BIM coordination, design development | K kernel-ifc | 20 entity kinds unread; 2.6 GB for a 74 MB file (documented) |
| IFC | out | BIM deliverables | no kernel route for new geometry | needs element classes |
| glTF, GLB | out | renderers, web, clients | T | exact surfaces |
| glTF, GLB | in | furniture, context | T | textures and compression hit the policy (IO-12) |
| USDZ | out | phone augmented reality | T | mirrored groups must be baked; one-sided materials |
| OBJ | both | older renderers | T | units, hierarchy, instancing; no MTL written |
| FBX | in | animation assets | T | reference mesh |
| FBX | out | some renderers | none found | offer GLB |
| Collada | in | SketchUp exports | T | loader turns the scene Y up; turn it back; no exporter exists |
| SKP | in | SketchUp migration | not in kernel or three; R: two packages first published in 2026 (MIT; MIT or Apache-2.0) claim to read it | unproven; route through DAE, OBJ or STL |
| PDF, SVG | out | clients, reviews | B | no sections or text |
| PDF | in | tracing old plans | R (`pdfjs-dist`), then image underlay | vectors become pixels |
| SVG | in | shapes to extrude | T, then kernel drawing | curves need conversion |
| PNG, JPEG | out | presentations, always | B | needs resolution and clean view |
| Image | in | plans and sketches to trace | B | needs scaling and storage (IO-21) |
| CSV | out | cost estimates | B, own code | no classes or materials |
| Point clouds | in | surveys, renovation | T for small PLY, PCD, XYZ; none for E57, LAS, LAZ | needs streaming; defer |
| Clipboard | both | between two models | B, own code | shares validation (IO-4) |

## Appendix B: kernel packages (0.2.0, all add-ons experimental)

| Package | Direction | What survives | Documented limits |
|---|---|---|---|
| kernel-step | both | exact planes, cylinders, cones; other surfaces as B-splines; face colors out; AP242, AP214; five units. In: names, placements, unit | out: one product, no names. In: colors counted, not kept; up to about 30 s per test part |
| kernel-stl | both | out: closed shells at a chosen tolerance. In: fitted planes, cylinders, cones, spheres, tori, or plain triangles | 54 of 100 test parts fitted whole, 2 refused; scans stay triangles |
| kernel-dxf | both, 2D | lines, arcs, ellipses, splines, polylines, text, layers; blocks on reading | no DWG, 3D, hatches or dimensions; one 4,076-entity sheet did not finish drawing in five minutes |
| kernel-ifc | in | IFC2X3 to IFC4X3: classes, names, exact bodies, openings, properties, materials | rewrites only the document it read; a 2,586-element clinic takes about 25 s |
| kernel-fold | both | origami crease patterns | little architectural use |
| kernel-civil | neither | evaluates road and rail alignments | not a file format |

## Appendix C: fidelity decisions to make once

| Question | Recommendation |
|---|---|
| Units on import | Show the assumed unit and resulting size before committing; always ask for STL, OBJ, PLY, SVG and images |
| Up axis | Plumbline is Z up; convert at the root for glTF and USD; offer "stand upright" on import |
| Groups and shared definitions | glTF mesh and node; 3MF object and component; DXF block; IFC type; STEP needs the kernel change. Nested files must be flattened, or groups must nest |
| Names, colors, materials | One material per paint, from the table in IO-13 |
| Curved surfaces | Exact in STEP; a tolerance in real units for meshes |
| Precision | Keep a site origin; write single-precision formats relative to it |
| Open or loose geometry | Decide per format: include, skip or refuse; always report |

## Appendix D: where formats should live

- **Registry.** One entry per format: id, label, extensions, MIME type, direction, options, lazy `load()`. Dialogs, drop, paste and scripting all read it.
- **Export contract.** Input is a read-only view: models, instances with matrix and name, materials, units, selection scope, triangles at a tolerance. Output is named byte files plus a ledger.
- **Import contract.** Bytes in; kernel bodies or reference objects, assumed unit and ledger out. The core validates and inserts them as one undoable step.
- **Workers.** Run readers in a same-origin worker, and terminate it for a hard stop.
- **Loading.** The kernel has 48 dynamic imports, so plain code splitting gives 236 files with 188 fetched at start. The better measured layout is one base file that also exports the kernel's `step-support` entry (+312 KB once), plus one file per format of 1.6 to 180 KB. How those files find the kernel and three must be decided at build time.

## Refuted in verification

No finding was refuted as a whole. These statements were removed or corrected:

- "Every kernel writer reports what it lost": `writeStep` says nothing about dropped loose edges, names or matrix problems (IO-5, IO-17).
- "Remove the bake" without conditions: `writeStep` throws on non-finite matrices and accepts flattened ones, so checks must come first (IO-5).
- The front-elevation DXF as proof of a finished route: its size was the fitted page's, not the building's (IO-19).
- IO-11 changed from "fact" to risk; IO-10 and IO-17 were raised one level.
