# Measurements made while the designs were written

| | |
| --- | --- |
| Belongs to | [Application review, December 2026](README.md) |
| Commit | `1ee354c`, kernel 0.2.0 |
| Status | Frozen with the designs of December 2026 |

The review's reports hold the measurements made during the review.
This page holds the measurements made afterwards, while the designs were written, to settle a design question.
Each section names the design it was made for and states its method.
The scripts are in the [evidence folder](evidence/README.md), whose page says which ones are kept back or left out.
"The review's working folder for D010" is `evidence/designs/D010/`, and a folder for the check of a design is `evidence/designs/check-D010/`.

## D000: what a stored definition version costs next to the kernel's own undo

Method: Node 22, kernel 0.2.0, one model of 400 boxes (2,400 faces, 4,800 edges, 3,200 vertices) with a history depth of 48. Each figure is the median of five runs. One top face is pushed 0.5 m with `offset`, then `undo`, then `redo`; `tessellate(model).frame()` is called after each step. Heap is read after two forced collections.

| Step | Result |
| --- | --- |
| First full frame of the model | 205 ms |
| Frame after one push | 1.8 ms; 5 faces re-emitted |
| `undo(model)` | 2.9 ms |
| Frame after that undo | 2.3 ms; 5 faces re-emitted |
| `saveModel` | 8.4 ms |
| `JSON.stringify` of the saved form | 6.5 ms; 2.14 MB of text |
| SHA-256 of that text | 1.9 ms |
| Heap held by one saved form | 3.41 MB as an object, 2.14 MB as text |
| `loadModel` of the saved form | 68 ms |
| First frame of the loaded model | 89 ms; all 2,400 faces re-emitted |
| `model.clone()` | 42 ms; 3.66 MB of heap; first frame 122 ms |
| Reading every face, edge and vertex through queries into plain tables | 13.7 ms |

Further observations from the same run:

- A loaded model has a different model id and its own history; a step made on it does not join a history shared by other models.
- Two new models given one `MeshHistory` and grouped with `groupTop(2)` were undone together as one step.
- `MeshDocument.version`, by its declaration, is drawn anew at every `saveModel`, so it is not a content hash.

Reading: undo through kernel history costs about 5 ms including the redraw. Restoring a stored state by `loadModel` costs about 160 ms including the redraw, and yields a model with an empty history.

## D001: a result check for Follow Me, and reading "nothing changed" from a verb result

Method: Node 22, kernel 0.2.0, the application's own `followMeSolid` sliced out of `app.js` at commit 1ee354c and run without a page (the harness the review used for KA-1).
Scripts and outputs are in the review's working folder for D001: `followme-check.mjs`, `followme-check-closed.mjs`, `nochange.mjs`, each run once with `node <script>`.

### 1. Follow Me result check

Two checks were applied to every solid `followMeSolid` returned.

- Check A (volume): the solid's volume from `massProperties()` equals the profile's area times the length of the path through the profile's area centroid, within 0.1%.
- Check B (position): every corner of the profile as drawn is classified `on` by `classifyPointInBody` of the result.

Set 1 is the case set of KA-1 plus its square control: four profiles (a 0.5 by 1 rectangle, a trapezoid, an L, a unit square), on the path and 6 units beside it, three open paths, every outline start and both windings: 216 cases.
"Right" means the cross-section half-way along the first path edge matches the drawn profile on a 0.35-unit grid (the oracle of KA-1).

Set 2 is the case set of BUG-3: 210 closed L-shaped paths in whole feet with a 1 ft square profile.
"Right" means the volume matches `(2(a+b)+4w)·w²` within 0.1% (the oracle of BUG-3, which is also check A, so for this set only check B is independent).

| Set | Cases | Refused by the app today | Right | Wrong | Wrong caught by A | Wrong caught by B | Wrong passing both | Right failing either |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 open paths, four profiles | 216 | 0 | 68 | 148 | 58 | 148 | 0 | 0 |
| 2 closed L paths, square profile | 210 | 6 | 124 | 80 | 80 (by definition) | 10 | 0 | 0 |

Reading: with both checks, none of the 228 wrong solids would be accepted and none of the 192 right solids would be refused.
Neither check alone is enough: B misses 70 of the 80 wrong closed rings, and A misses 90 of the 148 turned or mirrored profiles.
Limits: profiles and paths have straight edges only; set 2 has no oracle independent of check A; a wrong solid with the right volume and all drawn corners on its surface would pass.
The counts of right and wrong results agree with the review (KA-1: 20 of 168 and 48 of 48 right; BUG-3: 80 wrong and 6 refused of 210).

### 2. An edit that changed nothing

`created`, `removed` and `became.faces` of the verb result were read after edits that leave the model as it was.

| Edit | `ok` | Created (vertices, half-edges, faces) | Removed | `became.faces` lines |
| --- | --- | --- | --- | --- |
| `draw.rectangle`, first time | true | 4, 8, 1 | 0, 0, 0 | 1 |
| The same rectangle again | true | 0, 0, 0 | 0, 0, 0 | 0 |
| `draw.line` along an existing edge | true | 0, 0, 0 | 0, 0, 0 | 0 |
| `subtract` of a box that does not overlap | true | 0, 0, 0 | 0, 0, 0 | 0 |
| `subtract` of a box that overlaps | true | 4, 12, 1 | 4, 12, 1 | 2 |
| `unite` of a box that does not overlap | true | 8, 24, 6 | 0, 0, 0 | 0 |

Each of the three no-change edits still added a step to the model's history (three `undo` calls returned `true`).
`undo` and `redo` on a new model both returned `false`.

Reading: for drawing verbs and for `subtract`, an edit that changed nothing can be recognized from an empty `created`, `removed` and `became.faces`.
Not measured: whether a transform that only moves vertices also reports all three empty; the rule must not be applied to transforms without that check.

### 3. Filled holes in one step, and ids after a repeated edit

Method: Node 22, kernel 0.2.0 as bundled in `vendor.js` at commit 1ee354c, one script (`check-D001/probe.mjs` in the review's working folder), run once.

| Case | Result |
| --- | --- |
| A 40 by 40 face with 60 filled holes: one `erase` of the 60 inner faces, then one push of the ring by 3 | Both accepted; no loose edges left; one closed solid of volume 4,620; two `undo` calls restore 61 faces |
| A 4 by 4 face pushed by 2, undone, pushed by 2 again | None of the 9 new faces and vertices has the id it had the first time; the pushed face keeps its id |
| A 10 by 10 face divided by a line, one half pushed by 3 | `bodyOf` the pushed face: `closed` is false |
| A 10 by 10 face alone, pushed by 3 | `bodyOf` the pushed face: `closed` is true |
| `subtract` that trims one end of a box, cutter flush with the box or larger | `created`, `removed` and `became.faces` all filled |

Reading: all filled holes can move in one kernel step, so a push with any number of them costs two. An operation run again gives new entities new ids.

## D002: language, layer checks, build and schema source

Method: Node 22.24.0, kernel 0.2.0 and esbuild 0.25.12 as installed in the application's `node_modules`, TypeScript 6.0.3 and 7.1.2 installed side by side, zod 4.6.7 as installed for the kernel.
Each command was run once unless a row gives a median.
Scripts and outputs are in the review's working folder for D002: `run-core.ts`, `violate.sh` (compiler), `check-structure.mjs`, `import-all.mjs`, `violate.sh` (structure check), `build.mjs`, `build2.mjs`, `build-app.mjs`, `zod-check.mjs`, `zod-speed.mjs`, `probe-order.mjs`, `kernel-speed.mjs`, `csp/run.mjs`.

### 1. Type-checking today's `app.js`

The review's configuration for ARCH-14 was reused unchanged: `checkJs`, the kernel's own declarations, three.js type declarations 0.181.0.
Commands: `tsc -p tsconfig.loose.json` and `tsc -p tsconfig.strict.json`, with each compiler.

| Compiler | Loose | Strict |
| --- | --- | --- |
| 6.0.3 | 43 errors | 836 errors |
| 7.1.2 | 45 errors | 838 errors |

Strict errors by section of `app.js`, compiler 6.0.3:

| Sections | Errors |
| --- | --- |
| 1 helpers, 2 units, 3 document, 4 transactions, 5 operations | 8, 6, 18, 27, 182: 241 together |
| 6 display, 7 camera, 8 inference | 51, 24, 30 |
| 9 tools | 371 |
| 10 input, 11 interface, 12 files, 13 sample, 14 start | 33, 47, 11, 23, 5 |

Strict errors by kind, compiler 6.0.3: 425 are parameters with no declared type, 231 are properties missing from a type the compiler inferred, 66 are values that may be null, and 114 are other kinds.

### 2. A miniature of the proposed tree

Thirteen modules in seven layers (base; kernel adapter, document, core entry; view, shell; browser host), written in TypeScript with `strict`, `erasableSyntaxOnly` and `verbatimModuleSyntax`, one compiler project per layer.
The adapter is the only module that imports the kernel, and the view the only one that imports three.js.

| Check | Command | Result |
| --- | --- | --- |
| Type check, clean tree | `tsc -b` | Exit 0 with both compilers; 1.4 s with 6.0.3, 0.27 s with 7.1.2 |
| The core in Node, no build | `node run-core.ts` | Ran without a flag or a warning. The core loaded the kernel with `loadKernel({ writer })`, drew a rectangle and answered a query. A subscriber that threw stopped neither the other subscriber nor the result. `typeof document` was `undefined`. |
| The same tree with one module in JavaScript and type comments | `tsc -b` with `allowJs` and `checkJs` | Exit 0 with both compilers; a misspelled property was reported by both |

Nine violations, each applied alone and type-checked with both compilers (`violate.sh`).
Both compilers gave the same answer in every case.

| Violation | Compiler |
| --- | --- |
| An `enum`; a constructor parameter property | Refused (not erasable) |
| A value import, and a type-only import, from a core layer to a client layer | Refused (outside the project) |
| `document` used in a core layer; `window` used in a core layer | Refused (no page types) |
| The shell imports the kernel adapter | Accepted |
| The view imports the kernel | Accepted |
| A core layer reads `Date.now()` and `Math.random()` | Accepted |

### 3. A structure check that reads the layer list

`check-structure.mjs` is 48 lines and uses only Node's built-in modules.
It reads a layer list (`layers.json`: id, title, summary, path, the layers and packages each layer may import, where it runs, and a baseline of tolerated violations) and the import specifiers in the source text of every module.
Each layer here has an `index.ts`.

| Case (`violate.sh`) | Result |
| --- | --- |
| Value import, type-only import, re-export, and on-demand import from a lower layer to a higher one | Refused, 4 of 4 |
| The shell imports the kernel adapter, as a value and as a type only | Refused, 2 of 2 |
| The kernel imported outside the adapter: as a value, as a type only, by a sub-path | Refused, 3 of 3 |
| three.js imported in a core layer; a Node built-in imported in a core layer | Refused, 2 of 2 |
| An import that goes past a layer's `index.ts` | Refused |
| An on-demand import with a computed name | Refused |
| `Date.now()` and `Math.random()` in a core layer | Refused |
| The same clock read in a page layer; an import inside a comment | Accepted, as intended |
| A violation listed in the baseline | Accepted; once the code is fixed, the stale entry is refused |

The same boundary test made on the bundler's own import graph (`build.mjs`) caught the two value imports and missed the two type-only ones, because the bundler removes type-only imports before it builds its graph.

`import-all.mjs` (14 lines) imports every module in Node with no page.
On the clean tree 12 modules loaded and none failed, including the one that imports three.js.
With one module changed to create a canvas while it loads, the run failed with `document is not defined`.

### 4. Build

esbuild with `bundle`, `format: 'esm'`, `minify`, `sourcemap`, `target: 'es2022'`.

| Build | Result |
| --- | --- |
| Today's `app.js` alone, `vendor.js` left external (`build-app.mjs`) | 151,603 bytes of source (41,354 gzip) become 87,416 (31,775 gzip); the source map is 293,830 bytes; 38 ms, median of 7 (28 to 43) |
| The miniature tree in one pass with `splitting` (`build.mjs`) | 239 script files, 4,150,916 bytes; the page entry needs 189 of them before it can start |
| The miniature tree in two stages: the kernel and the schema library first, one file each, then application code with `splitting` and those two files external (`build2.mjs`) | 6 script files; kernel 3,432,220 bytes (its map 13,811,503), schema library 457,853 (its map 1,433,456), page entry 238,102 (it holds three.js in this trial), three small chunks; 1.1 s |
| The two-stage build run twice | Every output file byte-identical |
| The two-stage build with on-demand chunks in a sub-folder and the kernel imported on demand | The chunk addressed the kernel file relative to the entry's folder, not its own, so the address was wrong. With every script in one folder the addresses were right. |

### 5. The schema library already in the bundle

All runs used zod 4.6.7 with its code generation switched off (`jitless`), which is what a page under `script-src 'self'` gets, unless a row says otherwise.

| Check | Result |
| --- | --- |
| A union of two command shapes, as strict objects (`zod-check.mjs`) | A valid command was accepted. A command with a missing field, a wrong type and an unknown key was refused with three issues, each with a path. `NaN` and `Infinity` were refused. |
| `toJSONSchema` of that union | Draft 2020-12, 831 bytes, `additionalProperties: false` on both shapes |
| Checking a table of 20,000 instances, 2.50 MB as JSON (`zod-speed.mjs`) | 44.5 ms, median of 9; 34.3 ms with code generation on; `JSON.parse` of the same text took 9 to 15 ms |
| 800 kernel verb calls in Node, ending at 1,200 faces, with the shared library's code generation off and on, the switch set before the kernel module is evaluated (`kernel-speed.mjs`, the two modes run side by side) | Off: 43.9 s, median of 5 (42.8 to 47.1), and no function was made from text. On: 44.2 s (43.6 to 47.1), and three were. No difference beyond the spread. |

When the switch must be set.
The library decides whether to generate code when an object schema is built (`node_modules/zod/v4/core/schemas.js`, the object constructor), and tests once whether the host allows it (`allowsEval` in `v4/core/util.js`).
`probe-order.mjs` counts every function made from text, in Node.
`csp/run.mjs` serves the two library files of the two-stage build with the repository's `Content-Security-Policy` header and counts `securitypolicyviolation` events in headless Chromium.
Each mode loads the kernel, calls `loadKernel`, draws a rectangle and pushes it.

| Mode | Functions made from text, in Node | Policy violations, in Chromium |
| --- | --- | --- |
| Switch never set | 1 once the kernel module is evaluated, 3 after two verbs | 1 (`script-src`, blocked `eval`, in the schema library's file): this is SEC-13 |
| Switch set after the kernel module is evaluated, before `loadKernel()` | 1, then 3: the same | 1: the same |
| Switch set before the kernel module is evaluated | 0 | 0 |

So the kernel builds its schemas while its module is evaluated, and a switch set later has no effect on them.
An earlier run of the speed comparison set the switch after the kernel module had been evaluated, so both of its modes ran with code generation on; it is replaced by the row above.

The same order in the miniature tree: a schema module in the base layer sets the switch as it loads and is the only module that imports the library, and the adapter imports the kernel on demand inside its start function, with a type-only import for the kernel's types.

| Check | Result |
| --- | --- |
| Type check with both compilers; structure check; every module imported in Node | Exit 0; 14 files, 7 layers, no violation; 13 modules imported, none failed |
| The core in Node, with a command schema built at module level and checked before the command runs | The command ran; no function was made from text |
| The two-stage build of that tree, every script in one folder, served with the repository's policy header in headless Chromium; a page script imports the built core entry and runs one command | The schema library's file loaded before the kernel's, the command ran, and there was no policy violation |

### 6. Functions over a complexity limit

Counted from the review's syntax-tree analysis of `app.js` (508 functions; complexity is decision points plus one).

| Limit | Functions over it |
| --- | --- |
| 10 | 30 |
| 12 | 17 |
| 15 | 11 |
| 20 | 7 |

The eleven over 15: `updatePanel` 80, `infer` 51, the `keydown` handler 45, `followMeSolid` 42, the export body 25, the Select tool's click 25 and box selection 23, `syncView` 20, `formatLength` 18, `edgesNear` 16, and one transaction body in the operations 16.

### 7. How today's tolerance literals are written

Command: `grep -o '[0-9.]*[0-9]e-[0-9]\+' app.js | sort | uniq -c`.
Result: 80 literals in five values, all written with a negative exponent: 31 of `1e-9`, 22 of `1e-6`, 17 of `1e-7`, 8 of `1e-12`, 2 of `2e-3`.
This is the count ARCH-21 reports, so a check that refuses a number written with a negative exponent outside one module covers every one of them.

### 8. The rendering library's math in the document and command sections

Run on `app.js`, with sections 1 to 5 at lines 6 to 768 and section 13 at lines 2,675 to 2,733.
Commands: `sed -n '6,768p' app.js | grep -o '\bV3\b' | wc -l`, the same with `\bM4\b`, the same two on the whole file, and `sed -n 'A,Bp' app.js | grep -o '\.matrix\b' | wc -l` for each group of sections.

| What | Count |
| --- | --- |
| Uses of `V3`, the module's name for three.js's `Vector3`, in sections 1 to 5 (its definition included) | 12 of 52 in the file |
| Uses of `M4`, its name for three.js's `Matrix4`, in sections 1 to 5 (its definition included) | 7 of 27 in the file, and 3 more in section 13 |
| Uses of an instance's `.matrix` in sections 1 to 3, 4 and 5, 6 and 7, 8 to 10, 11 to 14 | 6, 17, 28, 10 and 9: 70 in all |

An instance holds a live `Matrix4` in memory (`addInstance`, `deserializeDoc`) and 16 numbers in a saved file (`serializeDoc`).
So a core that exchanges only plain data has to replace the library's vectors and matrices in sections 1 to 5 and change every reader of an instance's matrix.
That is why the design gives this a work item of its own.
Not measured: whether plain-array math reproduces the library's results bit for bit.

Reading: the compiler alone holds the language rule, the direction between core and client, and the absence of page globals in the core; it does not hold the adapter rule, the rule that the client enters the core by one door, or the clock rule.
A short script that reads source text holds those.
Splitting application and library code in one pass shatters the kernel into hundreds of files; building libraries first does not.
Switching the schema library's code generation off stops the policy violation of SEC-13 only if it happens before the kernel module is evaluated, which a kernel loaded on demand guarantees.


### 9. The STEP package and the kernel in the two-stage build

Added when the design was checked.
esbuild 0.25.12 as in section 4, minified, with the schema library external (`step.mjs`).
The STEP package imports the kernel through its inner entry `step-support`, not its main entry, so making the main entry external does not remove the kernel from it.

| Build | Result |
| --- | --- |
| The STEP package alone, the kernel's main entry external | 2,500,514 bytes, of which 2,439,165 are 720 kernel files; 663 of those files are also in the kernel's own file |
| The kernel alone | 3,431,812 bytes |
| The kernel and the STEP package in one file | 3,492,421 bytes |

So the two must be built together, or the page would load most of the kernel twice.
The three.js line classes the application uses load in Node without a page (`addons.mjs`).

## D003: the open shell beside a flat face, the refusal codes Plumbline can meet, and a read model across a worker

Method: Node 22, kernel 0.2.0 as installed in the application's `node_modules`, each script run once with `node <script>` unless a row says otherwise.
Scripts and outputs are in the review's working folder for D003: `probe-bug9.mjs`, `probe-bug9c.mjs`, `probe-bug9d.mjs`, `probe-bug9e.mjs`, `probe-bug9f.mjs`, `probe-isolate.mjs`, `probe-codes.mjs`, `probe-worker.mjs`, `probe-edges.mjs`, `probe-writer.mjs`, `probe-row6.mjs`, `probe-writer2.mjs`, `probe-writer3.mjs`, `probe-writer4.mjs`, `probe-undo-patch.mjs`.
Shapes are drawn on the ground plane with `draw.rectangle` and `draw.line`, in feet. Volumes are from `massProperties()`. "Closed" is `bodyOf(face).closed`.

### 1. What the kernel does when a flat face with a neighbor in its plane is pushed

Each push is `offset(model, { mode: 'push', faceIds: [face], distance })` with nothing done first.

| Case | Result of the push | Closed | Volume |
| --- | --- | --- | --- |
| 10' square divided by a line, one half pushed 3' (BUG-9) | `ok`, no notice; the dry run also `ok`, no notice | No | 0 |
| 20' by 14' ring 6" wide whose floor is divided by a line, ring pushed 9' (BUG-9) | `ok`, no notice | No | 0 |
| 4' square drawn inside a 10' square, the inner square pushed 3' | `ok`, no notice | No | 0 |

In the first case the result has six faces: the other half, four walls and the top.
The box has no bottom face, and the other half hangs from its base edge.
`validate` reported no problem in any of the three.

Closing the base afterwards does not help.
After the first case, drawing the base outline as a closed line made one face, and the body was still not closed (volume 0), because the other half is attached to it.
A push of the other half by 5' was then refused with `cannot-build`, and the kernel also wrote the refusal to the console (KA-18).

### 2. A repair: move the neighbors out before the push

Rule tried: when the pushed face is flat, its body is open, and every face of that body lies in the pushed face's plane, then

1. copy the other faces out (`clone`, then in the copy erase the pushed face and the edges no kept face uses);
2. in the model erase the other faces, then the edges no kept face uses, and repeat while the model holds a face that is not kept;
3. push.

| Case | Faces moved out | Faces the kernel made while erasing | Push | Closed | Volume (cubic feet) |
| --- | --- | --- | --- | --- | --- |
| Ring, floor whole (the case workaround 1 handles today) | 1 | 0 | `ok` | Yes | 297.00 |
| Ring, floor divided by one line (BUG-9) | 2 | 1 | `ok` | Yes | 297.00 |
| Ring, floor divided in four by two lines | 4 | 1 | `ok` | Yes | 297.00 |
| Square divided by a line, one half pushed 3' (BUG-9) | 1 | 0 | `ok` | Yes | 150.00 |
| Inner square of the third case above, pushed 3' | 1 | 0 | `ok` | Yes | 48.00 |
| The face around that inner square, pushed 3' | 1 | 0 | `ok` | Yes | 252.00 |

After the second row, the founding brief's 4' by 4' window cut through one wall was accepted and left 289.00, the brief's own figure.
A push on an open box (five faces, not flat) is outside the rule and was left alone: it stayed open, as a sheet should.

Reading: the rule closes every case tried, including the two of BUG-9 and one the review did not list.
Limits: straight edges only, one plane, six cases; faces in the same plane that belong to a body with faces out of that plane are outside the rule.

### 3. Erasing a wire can make a face

Step 2 above needs its loop because of this.
On the ring with a divided floor, erasing the two halves left the dividing line as a wire across the hole.
Erasing that wire returned one created face: the kernel filled the hole again (247 square feet).

The application's own `isolate` (workaround 6), copied from `app.js` at commit 1ee354c and asked to keep only the ring of that model, returned a copy with two faces where one was expected.
Not verified: whether upstream intends an erase to fill a loop.

### 4. Refusal codes of the verbs Plumbline calls

`refusalCodes(verb)` was read for the thirteen verbs `app.js` commits with, and `refusalKind(code)` for each code.

| Verb | Codes |
| --- | --- |
| `draw.line` | 15 |
| `draw.rectangle` | 14 |
| `draw.circle` | 36 |
| `draw.arcTwoPoint` | 36 |
| `draw.cuboid` | 17 |
| `offset` | 35 |
| `erase` | 11 |
| `move` | 11 |
| `transformEntities` | 28 |
| `unite`, `subtract`, `intersect` | 21 each |
| `sweep` | 18 |

That is 284 pairs of verb and code and 107 different codes.
By kind: 93 `geometry`, 6 `reference`, 4 `operands`, 2 `internal`, 2 `loading`.
`REFUSAL_KINDS` lists exactly those five kinds.
`refusalCodes('line')` threw a `TypeError` (KA-18).
The main entry has 66 exports and none of them names the kernel's version.

### 5. A read model kept by a worker thread

Method: Node 22 `worker_threads` stands in for a browser worker: the same structured-clone copy between threads, and no page.
The worker loads the kernel with `loadKernel({ writer })`, builds one model, keeps one `tessellate(model)` object, and after each commit sends records only for the faces and edges the frame re-emitted.
A record is plain data.
For a face: `id`, `flat`, `normal`, `outline`, `holes` and `edgeIds` from `query.face`, the frame's `positions` and `normals`, and `faceSurface` when the face is not flat.
For an edge: its ends, curve kind, faces and `soft` from `query.edge`, the frame's `points`, and `edgeCurve` when the edge is not a line.
For each outline vertex: `position`.
The main thread holds the records in maps and picks against them without the kernel: the nearest display triangle a ray meets names the face, then the exact point is the ray against the face's own plane, or against its cylinder.
500 seeded rays leave one eye point; the kernel's `pickFace` answers the same rays in the worker.
A push of one box top by 2' was run nine times on nine boxes; figures are the median of the last five.

| | 400 boxes | 400 boxes and 20 cylinders |
| --- | --- | --- |
| Faces, edges, vertices | 2,400; 4,800; 3,200 | 2,460; 4,860; 3,240 |
| The kernel loaded and committed verbs in the worker | Yes | Yes |
| First frame | 147 ms | 273 ms |
| Building every record | 47 ms | 60 ms |
| Copying every record with `structuredClone` | 18 ms | 19 ms |
| Bytes of typed arrays in the records | 576,000 | 1,049,280 |
| An empty message there and back | 0.65 ms | 0.77 ms |
| Commit of the push, in the worker | 135.8 ms | 246.5 ms |
| Frame after the push | 1.45 ms | 14.3 ms |
| Records for what changed | 0.42 ms; 5 faces and 8 edges; 1,104 bytes | 0.52 ms; 5 faces and 8 edges; 1,104 bytes |
| The push as the main thread saw it, send to receive | 139.2 ms | 263.8 ms |
| Of which not the commit | 2.4 ms | 17.3 ms |
| Applying the changed records on the main thread | 0.03 ms | 0.03 ms |
| Rays that hit a face | 328 | 413, of them 57 on a cylinder |
| Rays where both sides named the same face, or both none | 500 of 500, before and after the pushes | 500 of 500, before and after the pushes |
| Largest gap between the two exact points, flat faces | 8.7e-15 m | 8.7e-15 m |
| The same on cylinders, point from the `faceSurface` definition | | 7.6e-13 m |
| The same on cylinders, point from the display triangles alone | | 4.2 mm |
| One pick on the main thread, every triangle tested | 0.06 to 0.09 ms | 0.17 to 0.20 ms |
| One `pickFace` in the worker | 0.96 ms | 1.3 to 1.6 ms |

The first push after the model was built was slower than the median: 348 ms and 310 ms.

Reading: the kernel runs in a worker thread, and a read model of plain records answers picks exactly on flat faces and on cylinders.
After an edit the worker sends about a kilobyte, and the cost outside the kernel's own commit is a few milliseconds on a model without curved faces.
With 20 cylinders in the model the frame after a push of a box took 14 ms, not 1.5 ms, though the same five faces were re-emitted; that is a question for D007.
Limits: a Node worker thread, not a browser worker; boxes and upright cylinders only; rays from one eye point; snapping to edges and points was not compared; previews were not sent across; no spatial index on either side.

### 6. How edge lineage arrives

Method: `probe-edges.mjs`. A 10' square is drawn, divided by a line between the midpoints of two sides, and the dividing edge is then erased. `created`, `removed` and `became.halfEdges` are read after each verb, and each id is compared with the edge ids `query.edgeIds()` gave before and after.

| Verb | What the result listed | Reading |
| --- | --- | --- |
| `draw.rectangle` | 8 created half-edges for 4 edges; 4 of the 8 are the ids that name the edges | An edge's id is the id of one of its two halves. |
| `draw.line` across the square | `became.halfEdges`: 4 `kept`, 4 `split`, 2 `made`. For each side that was cut, the line whose `from` is the id that named the edge gives one `kept` piece and one `split` piece | Following only the half whose id names the edge, and passing each result through `edgeIdOf`, gives both new edges of each cut side. |
| `erase` of the dividing edge | 10 removed half-edges, 5 of them ids that named edges; 4 `made` half-edges with an empty `from`; one face `merged` from 2 | The five edges that went are named. The two sides that healed are new edges with no source. |

Reading: the adapter can report lineage per edge from what the kernel returns, if it knows the edge ids from before the edit.
An edge healed from two pieces in line is reported as made, so a reference to either piece cannot be carried forward from the result alone.
Limits: one case, straight edges, one face.

### 7. The writer the kernel names ids after

Method: `node probe-writer.mjs <writer>`, one fresh process per value. Each run calls `loadKernel({ writer })`, draws one rectangle in a new model and prints the first face id and vertex id.

| `writer` given | Result |
| --- | --- |
| None | Ids named after a tag of `z` and seven more characters, drawn for the session: `z06qkqti_ac`, `z06qkqti_a0` |
| `ana` | `ana_ac`, `ana_a0` |
| 24 lowercase letters | Accepted; every id carries all 24 characters |
| `z1`, `BAD`, 25 lowercase letters | `loadKernel` threw a `RangeError` naming the rule |

Reading: the writer is the prefix of every entity id, so its length is paid once per id in a saved model.
An invalid writer is thrown, not refused, so the adapter must check the pattern itself.
The `KernelOptions` declaration gives the rule: a lowercase letter other than `z`, then up to 23 lowercase letters and digits, given before any saved model is loaded.
Limits: one model per run; two sessions under one writer were not run here (COLLAB-6 did).

### 8. Booleans with sheets and wires, the engine a Boolean reports, and names the main entry lacks

Method: `node probe-row6.mjs`, run once. Boxes are 4' cubes made with `draw.cuboid`; the sheet is one rectangle; the wire is one loose edge.

| Call | Result |
| --- | --- |
| `unite(box, { other: sheet })` | Refused, `exact-refused`, kind `geometry` |
| `unite(box, { other: wire })` | Refused, `unsupported-input` |
| `unite(sheet, { other: box })` | Refused, `exact-refused` |
| `unite(empty model, { other: box })` | Refused, `unsupported-input` |
| `unite(box, { other: box overlapping by half each way }, { exactOnly: true })` | `ok`, `engine: 'exact'`, `faceted: 0`, volume 112 cubic feet |
| `intersect(box, { other: box 16' away })` | Refused, `empty-result` |
| `subtract(box, { other: box 16' away })` | `ok`, `engine: 'exact'`, `faceted: 0` |
| `undo` and `redo` of a new model | `false` |

After the four refusals the receiving box still had 6 faces and 64 cubic feet.
No name among the 66 exports of the main entry contains color, attribute, tag, paint, copy, duplicate, mirror, reflect, section or slice.

Reading: a probe for "nothing copies between models" can assert these refusals, and probes for "no setter" and "no mirror or section verb" can assert the export list.
Limits: flat faces only; the fallback engine was never reached.

### 9. Repeat runs on 30 December

`probe-codes.mjs`, `probe-bug9e.mjs`, `probe-edges.mjs`, `probe-isolate.mjs` and `probe-worker.mjs` were run a second time, hours after the first.
Every count, id relation, volume and distance above came out the same.
Timings in section 5 moved with the load on the machine: the median commit of the push on the model with cylinders was 193 ms, not 246 ms, and the time outside the commit 12 ms, not 17 ms.

### 10. A writer named a second time in one process

Method: `node probe-writer3.mjs` and `node probe-writer4.mjs`, one process each (`probe-writer2.mjs` was the first, rougher run of the same question).
Each calls `loadKernel({ writer })` more than once and draws 1' squares, side by side, in one model.

| Sequence in one process | Result |
| --- | --- |
| `ana`, draw, `ana` again, draw twice | No id repeats: `ana_ac`, then `ana_ap`, then `ana_b12`. Three faces. |
| `ana`, draw at 0; `bob`, draw at 2 | The second square's ids start again under the new writer: `bob_ac`. Two faces. |
| ... then `ana` again, draw at 4 | `ok`, no notice. Nothing reported as created; the one line of `became` is `kept: ana_ac`. The model still has two faces, and its extent grew from 3' to 5': the first square's ids were issued again and its geometry was replaced by the new square. `validate` reports no problem. |
| ... then draw at 6 | A new face, `ana_ap`. Three faces. Save and load keep all three. |
| `loadKernel()` with no writer after a named one | The named writer stays in use. |

Reading: the kernel keeps one counter for the writer in use and starts it again when another writer is named.
A process that returns to an earlier writer therefore issues ids that its models already hold, and the next verb overwrites the entities that own them, with no refusal, no notice and no validation problem.
A writer that is new at every start, and never named twice in a process, avoids this.
This agrees with COLLAB-6 ("naming one writer twice in a process reissued a used id") and adds what the reissued id does.
Limits: rectangles only; one model; two writers; loading a saved model that holds the current writer's ids was not tried.

### 11. Patching display records after undo, redo, inset, erase and a Boolean

Method: `node probe-undo-patch.mjs`, run three times (the last with the erase operands corrected); 4 seconds a run.
One model of 100 boxes (600 faces) with one tessellation kept for the whole run.
A copy of the display records (per face: positions, normals, color; per edge: points, soft, end ids) is built from the first frame.
After each step the next frame is taken, records whose ids are no longer in the frame are dropped, and the records the frame lists as re-emitted are replaced.
The copy is then compared, record by record, with records built from a new tessellation of the same model.

| Step | Re-emitted faces, edges | Of those, changed in content | Copy differs from a fresh build |
| --- | --- | --- | --- |
| Push a top face 3' | 5, 8 | 5, 8 | No |
| Undo, redo, undo of that push | 5, 8 each time | 5, 8 | No |
| Inset a top face 6" | 5, 8 | 5, 8 | No |
| Undo of the inset | 1, 0 (13 records dropped) | 1, 0 | No |
| Erase a top face | 0, 0 (1 dropped) | 0, 0 | No |
| Undo of the erase | 600, 1,200 | 1, 0 | No |
| Line across a top face | 4, 5 | 4, 5 | No |
| Undo of the line | 600, 1,200 | 3, 2 | No |
| Redo of the line | 601, 1,203 | 4, 5 | No |
| Unite a box across two boxes | 601, 1,215 | 10, 22 | No |
| Undo, redo of the unite | 601 faces each time | 10 faces; 10 and 22 edges | No |
| 40 random pushes, undos and redos | More than 50 faces in 2 of the 40 | Not counted | No, in 40 of 40 |

Reading: a copy patched from what each frame re-emits stays equal to a fresh build through undo and redo, in all 55 steps.
The size of the re-emitted list does not always follow the size of the edit: a Boolean, and the undo of an erase or of a line, listed every face and edge although at most 10 faces and 22 edges had changed.
An adapter that sends only the re-emitted records that differ from its copy keeps the patch proportional to the edit.
Limits: boxes only; display records only (exact definitions and adjacency were not compared); one definition; Node, one thread; the comparison's own cost was not timed.

## D004: what the kernel's history does around a refusal, a full stack, several models and a replaced step

Method: Node 22, kernel 0.2.0 as installed in the application's `node_modules`, loaded with `loadKernel()`, one script (`probe-history.mjs` in the review's working folder for D004), run once with `node probe-history.mjs`.
A box is 4 by 4 by 4 ft, made with `draw.cuboid`. "Loaded" means a model read back with `loadModel(saveModel(model), { tolerances: 'keep' })`, which keeps 50 history steps. Volumes are from `massProperties()`, in cubic feet. "Text" is `JSON.stringify(saveModel(model).mesh)`, the comparison used for D010.

### 1. A refusal or a dry run between an undo and a redo

A push of the top by 3 ft (volume 112) was undone (volume 64). One more call was then made, and `redo` was tried.

| Call made after the undo | Its result | `redo` afterwards | Volume after `redo` |
| --- | --- | --- | --- |
| Push of an unknown face id | refused, `unknown-face` | `true` | 112 |
| Push 100 ft past the opposite face | refused, `too-far` | `true` | 112 |
| Dry run of a valid push | `ok` | `true` | 112 |

The three rows gave the same results on a new model and on a loaded one.

### 2. A refusal or a dry run on a full history

| Sequence on a loaded box | `undo` calls that then returned `true` | Volume after them |
| --- | --- | --- |
| 50 pushes of 0.1 ft, then a refused push (`too-far`), a refused push (`unknown-face`) and a dry run | 50 | 64, the loaded state |
| 53 pushes of 0.1 ft | 50 | 68.8, three pushes above the loaded state |

### 3. Several models

| Sequence | Result |
| --- | --- |
| Two loaded boxes A and B. A push on A succeeds, a push on B is refused, then `undo(A)` | `undo(A)` is `true`; A has volume 64 and the face ids it started with; B is unchanged and `undo(B)` is `false` |
| A push on A is undone, then a push on B succeeds, then `redo(A)` | `true`; A has the pushed volume, 96 |
| The same with two new models that share one `MeshHistory`: a push on C is undone, a push on D succeeds, then `redo(C)` | `false`; C stays at 64 |

### 4. A replaced step after a later refusal

On a loaded box: a push of 3 ft (volume 112) is undone; a first verb of the replacement succeeds (`draw.line` across the top: 7 faces); a second verb is refused (`unknown-face`); the first verb is taken back with `undo` (6 faces, volume 64); then `redo` is tried.

| `redo` returned | Model after it |
| --- | --- |
| `true` | 7 faces, volume 64: the replacement's first verb again, not the replaced push |

### 5. A transaction across two definitions, taken back call by call

Two loaded boxes A and B. Calls in order: a line across A's top, a push of half of A's top, a push of B's top, then a push of B's top that is refused (`too-far`).
The three accepted calls were then taken back in reverse order with `undo` on the model each had changed.

| `undo` results | A's text equals the text before | B's text equals the text before |
| --- | --- | --- |
| `true`, `true`, `true` | yes | yes |

### 6. Sixty steps on a loaded model, and a form saved before them

A loaded box was saved with `saveModel`, then pushed 60 times by 0.1 ft.

| Way back | Result |
| --- | --- |
| `undo` until it returns `false` | 50 steps; volume 80, not 64; the text differs from the start |
| `loadModel` of the form saved before the first push | `ok`; the text equals the start; `undo` on the loaded model returns `false` |

### 7. Booleans, one with a round solid, taken back and made again

Script `boolean.mjs` in the working folder of this design's check, run once with `node boolean.mjs`.
Two loaded 2 m boxes A and B, and a second solid: a 2 m box or a cylinder of radius 0.4 m, overlapping A.
Calls in order: a push on B; `unite`, `subtract` or `intersect` on A; an inset of A's top; then a push on B with an unknown face id, which is refused.
The accepted calls were taken back in reverse order, the texts compared, and A's calls then made again with `redo`.

| Second solid | Verbs | Every `undo` | A's and B's text equal the text before | A's text after each `redo` |
| --- | --- | --- | --- | --- |
| Box | all three | `true` | yes | equal to the text after that call |
| Cylinder | all three | `true` | yes | equal to the text after that call |

With the cylinder and `intersect`, the inset was refused too (`inset-not-flat`), so only the Boolean was taken back on A.

Reading: a refused verb and a dry run leave both sides of a model's history as they were, on a full stack too, so a step that was undone can be put back exactly after a refusal that committed nothing.
Once any verb has committed after an undo, `redo` no longer reaches the undone step, even after that verb is itself undone.
Each model's history is its own: taking back calls model by model restored byte-equal content, and a redo on one model survives a commit on another, which one shared history does not allow.
Past the 50 steps of a loaded model only a saved form reaches the earlier state, and the model loaded from it has no history.
Limits: sections 1 to 6 use single boxes of 6 to 8 flat faces; section 7 uses two small solids and one cylinder; one run per case, not in a browser.

## D005: picture stability, and a lint and format trial

Method: Node 22.24.0, Playwright 1.63.0 with its Chromium build as installed on the review machine, WebGL on SwiftShader (`--use-gl=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`), window 1360 by 860, device scale factor 1, the application at commit 1ee354c served from the repository root with its `_headers`.
Scripts are in the review's working folder for D005: `pictures.mjs`, and `lint/` (`biome.json`, `no-markup.grit`, `sample.ts`, `t.test.ts`).
Each command was run once.

### 1. Are pictures of the viewport repeatable on software rendering?

Command: `node pictures.mjs`.
Three separate browser launches each opened `?sample`, waited for `plumbline.idle()`, and took the `#view` element (1,032 by 789 pixels) in the starting view, in the front view, and again in the starting view, then the whole page.

| Comparison | Result |
| --- | --- |
| Starting view, launch 1 against launches 2 and 3 | 0 of 814,248 pixels differ; the PNG files are byte-identical |
| Front view, launch 1 against launches 2 and 3 | 0 of 814,248 pixels differ; byte-identical |
| Starting view against the same view after going to the front view and back, one launch | 0 pixels differ |
| Whole page, three launches | Byte-identical |
| Uncaught page errors | 0 in each launch |

The renderer is created with antialiasing and soft shadow maps (`app.js`, section 6), so both were on.
Not measured: another browser build, another processor, a hosted CI runner, Firefox, WebKit, a real graphics card.

Reading: with one browser build on one machine the software renderer is deterministic, so a reference picture can be compared with a very small tolerance, provided references are made where they are compared.

### 2. A lint and format tool that reads TypeScript without the compiler

Tool: `@biomejs/biome` 2.6.12 (MIT OR Apache-2.0, no dependencies, one native binary per platform), installed in the working folder.
Configuration: recommended rules, cognitive complexity limited to 15, line width 120, four spaces.
Commands: `biome lint src/app.js --max-diagnostics=5000 --reporter=json`, `biome lint src/acceptance.mjs`, `biome lint src/sample.ts`, `biome format --write src/app.js`, `node --check src/app.js`, `node --test t.test.ts`.

| Check | Result |
| --- | --- |
| Lint of today's `app.js`, recommended rules | 3 errors (assignment inside an expression), 16 warnings (7 optional chain, 5 global `isFinite`, 2 `const`, 1 unused variable, 1 unused parameter), 20 notes (string concatenation) |
| Functions of `app.js` over cognitive complexity 15 | 24. The review's count of 11 of 508 used decision points plus one, a different measure |
| Lint of `tests/acceptance.mjs` | 0 errors, 9 warnings, 11 notes |
| Lint of a TypeScript module in erasable syntax (`sample.ts`) | Parsed with no compiler installed; the seeded unused variable and loose equality were reported |
| A custom rule written as a pattern file (`no-markup.grit`): no assignment to `innerHTML` | Reported the seeded assignment in `sample.ts` and all 4 assignments in `app.js` (`grep -c "innerHTML *="` gives 4) |
| Format of `app.js` at width 120 | 36 ms; 2,784 lines become 4,536; the result parses (`node --check`) and formatting it again changes nothing |
| Lines over 120 characters | 211 before formatting, 26 after; each of the 26 holds a string or a template, which the formatter does not break |
| A typed test file run as written (`node --test t.test.ts`, no flag, no build) | 1 pass, 0 fail on Node 22.24.0 |

Not measured: the tool on a hosted CI runner; its rules against a full TypeScript tree; another linter.

Reading: one tool lints and formats both today's JavaScript and erasable TypeScript without reading types, and can hold a project rule of our own. Its complexity measure is not the one the review counted with, so the number of functions over the limit differs.

### 3. Can the suite read a STEP export back?

Command: `node step.mjs` (in the review's working folder `check-D005`), run once, Node 22.24.0, kernel and STEP package 0.2.0.
The page opened `?sample` in headless Chromium and exported STEP with today's `exportText('step')`; the text was then read in Node with `readStep`.

| Check | Result |
| --- | --- |
| Result of `readStep` | `ok`, one body record with one placement |
| Solids, counted with `query(model).bodies()` on that record | 9, all closed; the text also holds 9 solids |
| Total volume | 888.536 cubic feet, equal to the sum over the application's root and eight groups |

Reading: `readStep` returns the whole file as one body record, so a check must count solids with the kernel's `bodies()` query, not by the length of the result's `bodies` list.
Limits: one model, planar faces only.

## D007: comparing re-emitted records, a two-level index at the reference sizes, and the kernel's display-record leak

Method: Node 22, kernel 0.2.0 as installed in the application's `node_modules`, on the review machine (4 cores).
Scripts are in the review's working folder for D007: `compare.mjs`, `index.mjs` and `leak.mjs`.
A box is one `draw.cuboid` call on a rectangle base. Every model holds plain boxes only.

### 1. What the adapter's comparison costs

Command: `node compare.mjs`, run once.
One model of 400 boxes (2,400 faces, 4,800 edges), one tessellation kept for the whole run, and a copy of each face's `positions` and `normals` and each edge's `points`.
A top face is erased and the erase undone, nine times; the frame after each undo is compared with the copy, element by element, for every record the frame lists as re-emitted.
Then nine pushes of 1', each frame compared the same way.

| Step | Result |
| --- | --- |
| Building the 400 boxes | 9.6 s |
| Frame after the undo of an erase | 71.5 ms (median of 9; least 59.7); 2,400 faces and 4,800 edges re-emitted |
| Comparing those 7,200 records (576,000 bytes of typed arrays) with the copy | 2.8 ms (median of 9; least 2.4); none differed |
| Frame after a push | 1.3 ms; 5 faces and 8 edges re-emitted |
| Comparing those 13 records | 1.1 ms, nearly all of it building two lookup maps over the whole frame, which an adapter that keeps its maps does not repeat |

Reading: when a frame re-emits everything, the comparison adds about 4% to the frame it follows.
The cost that matters after an undo is the kernel's frame, not the comparison.
Limits: boxes only; display arrays only (exact definitions and adjacency were not compared); one definition; Node.

### 2. A two-level bounding-volume hierarchy at the reference sizes

Commands: `node index.mjs 8 400 2000 100 house` and `node index.mjs 250 67 20000 60 building`, each run once.
Triangles and vertices are synthetic plain boxes in definition coordinates (12 triangles and 8 vertices a box), not a kernel frame.
Each definition gets one tree over its triangles and one over its vertices (median split, leaves of at most 8).
One tree holds the bounds of every instance (leaves of at most 4); instances are translations on a grid, one definition's width plus 2 m apart.
A pick walks the instance tree, moves the ray into each candidate's definition and walks that definition's triangle tree.
A snap query collects the vertices inside a cone about the ray, 12 pixels wide for an 860-pixel, 45-degree view, the same way.
Each answer is compared with a loop over every triangle, or every vertex, of every instance. Rays leave one eye point 30 m up.
Times are medians per ray; build times are medians of 7.

| | House, large definitions | Building |
| --- | --- | --- |
| Definitions × faces, instances | 8 × 2,400, 2,000 | 250 × 402, 20,000 |
| Placed triangles | 9,600,000 | 16,080,000 |
| Building one definition's triangle tree | 8.3 ms | 1.3 ms |
| Building one definition's vertex tree | 4.3 ms | 0.9 ms |
| Building the instance tree | 2.9 ms | 41.4 ms |
| Bytes of both trees of one definition | 228,480 (95 per face) | 32,880 (82 per face) |
| Bytes of the instance tree | 73,472 | 1,067,072 |
| Pick, every triangle tested | 106.8 ms | 199.2 ms |
| Pick through the trees | 0.021 ms (largest 0.094) | 0.024 ms (largest 0.098) |
| Rays where both named the same instance at the same distance, or both nothing | 100 of 100 | 60 of 60 |
| Vertices in the cone, every vertex tested | 17.2 ms | 28.6 ms |
| Vertices in the cone, through the trees | 0.11 ms (largest 0.63) | 0.10 ms (largest 0.22) |
| Rays where both returned the same vertices | 100 of 100 | 60 of 60 |
| Vertices in the cone, mean | 965 | 636 |

Reading: a tree per definition, shared by its instances, and one tree over instances answer a pick or a snap query in about 0.1 ms at both reference sizes, where a full scan takes 17 to 200 ms.
A change to one definition rebuilds only its trees: 13 ms at 2,400 faces.
Rebuilding the instance tree at the Building size takes 41 ms, so a moved instance must update the tree in place, with a rebuild left to idle time.
Limits: synthetic boxes; translations only (no rotated, scaled or nested instances); every definition has the same content; edges were not indexed; no occlusion tests; Node, not a browser.

### 3. Does a public call release the kernel's old display records (PERF-16)?

Command: `node --expose-gc leak.mjs keep`, then `none`, then `renew`, each run once.
One model of 100 boxes (600 faces) with a history of 48 steps.
A top face is pushed 3" up or down, 500 times; the first 100 fill the history, then heap in use is read after two forced collections at every 100 edits.
`keep` holds one `tessellate(model)` object and takes a frame after each edit, as the application does.
`none` takes no frame at all.
`renew` makes a new `tessellate(model)` object every 25 edits and takes a frame after each edit.

| Variant | Heap growth per edit, in four blocks of 100 edits |
| --- | --- |
| `keep` | 34.6, 38.3, 36.0, 27.6 KB |
| `none` | 3.4, 4.3, −5.7, 0.1 KB |
| `renew` | 34.6, 38.4, 28.4, 33.2 KB |

Reading: the growth appears only when frames are taken, and a new tessellation object does not release it.
No public call was found that does; the remedy has to come from the kernel.
Limits: one model size; pushes only; Node; cloning or reloading the model was not tried, because either discards the kernel's undo history.

## D008: the strict policy with Trusted Types, where outside data and foreign code can run, and what the limits cost

Method: headless Chromium 159.0.8154.112 driven by Playwright, and Node 22, on the review machine (4 cores), kernel 0.2.0.
Pages were served from `127.0.0.1`, each response with the policy named in the row.
Scripts are in the review's working folder for D008: `build-site.mjs`, `make-models.mjs`, `run.mjs`, `house.mjs`, `mag2.mjs`, `nodelimit.mjs`, `framemem.mjs` and the pages under `site/`.
Every model holds plain boxes only.

### 1. The strict policy on the application

Commands: `node build-site.mjs`, then `node run.mjs A`.
The script copies the application at commit 1ee354c, moves its styles to a file, removes the two style attributes, replaces the four `innerHTML` assignments, and bundles the kernel after a module that switches the schema library's code generation off.
The policy is `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'`, sent with `Cross-Origin-Opener-Policy: same-origin` and `Referrer-Policy: no-referrer`.
The page starts with the sample, draws one rectangle by mouse and exports STEP, STL and PDF.

| Policy | Start, drawing, three exports | Policy violations by the application | `innerHTML` with a string | `new Worker` with a string; through the named policy |
| --- | --- | --- | --- | --- |
| Strict | All work | 0 | Accepted | Runs; runs |
| Strict, with `require-trusted-types-for 'script'; trusted-types plumbline` | All work | 0 | Refused | Refused; runs |
| Strict, with `trusted-types 'none'` | All work | 0 | Refused | Refused; refused |

### 2. A worker's policy is its own response's

Command: `node run.mjs D`. A module worker reports what it may do.

| Page policy | Worker's response policy | WebAssembly in the page | In the worker: WebAssembly, code from text, own site, another site, IndexedDB |
| --- | --- | --- | --- |
| Strict | The same | Refused | Refused, refused, allowed, refused, allowed |
| Strict | None | Refused | Allowed, allowed, allowed, allowed, allowed |
| Strict, in a `<meta>` element only | None | Refused | Allowed, allowed, allowed, allowed, allowed |
| Strict | `default-src 'none'; script-src 'self'` | Refused | Refused, refused, refused, refused, allowed |
| Strict | The same with `'wasm-unsafe-eval'` | Refused | Allowed, refused, refused, refused, allowed |

Reading: a policy in the page does not reach a worker. An exception can be given to one worker alone. No policy keeps a same-origin worker from the origin's database.

### 3. A trial of a document in a worker

Commands: `node make-models.mjs`, `node run.mjs B` (each figure is the median of three, start of seven), `node house.mjs` (median of five).

| Step | Result |
| --- | --- |
| From `new Worker` until the kernel is ready in it | 219 ms (196 to 306) |
| One definition of 2,400 faces: parse, `loadModel`, `validate`, first frame | 9, 125, 193, 187 ms; 0.52 s in all |
| One definition of 9,600 faces: the same | 39, 412, 683, 534 ms; 1.67 s in all |
| A job that never ends: longest gap on the page's main thread in 1 s | 12 to 21 ms, five runs |
| `terminate()` on that job | Returns at once; a new worker was ready 0.26 to 0.44 s later |
| 50 definitions of 402 faces (House faces, no instances), read, validated and tessellated in the page | 1.21 s |
| The same tried in a new worker, each definition loaded and tessellated by the page as soon as it passed | 1.87 s |
| The same with the worker started beforehand | 1.64 s |

### 4. Memory

Commands: `node run.mjs C`, `node nodelimit.mjs`, `node framemem.mjs`.

| Case | Result |
| --- | --- |
| A same-origin worker that keeps allocating JavaScript objects | The whole page was lost after about 2 s |
| The same inside a sandboxed frame, browser as Playwright starts it | The whole page was lost |
| The same inside a sandboxed frame, with the browser's site isolation switched on (`--site-per-process`) | The page was still running after 12 s |
| A Node worker thread with `resourceLimits: { maxOldGenerationSizeMb: 512 }` | Ended with `ERR_WORKER_OUT_OF_MEMORY`; the process went on |
| 85 MB and 128 MB of kernel records as JSON, in a worker: read, parse, walk | 115, 316, 266 ms with 5,965,289 values; 139, 403, 422 ms with 9,005,513 values; the page survived |

### 5. Foreign code in a sandboxed frame

Command: `node run.mjs E`. The frame is `sandbox="allow-scripts"`, its own response policy is `default-src 'none'; script-src 'self' 'unsafe-eval' blob:; worker-src blob:; frame-ancestors 'self'`, and it runs text as code in a worker it creates. The page adds `frame-src 'self'` to the strict policy.

| Check | Result |
| --- | --- |
| Frame ready | 17 ms |
| IndexedDB | Refused (`SecurityError`) |
| Cache storage | Absent |
| Requests to the application's site and to another site; a script imported from another site | Refused; none arrived |
| Origin | `null` |
| The page reading the frame's document | Refused |
| Endless loop: longest gap on the page's main thread in 1.5 s; stopping it; running again | 11 ms; stopped on request; ran |

### 6. Distance from the origin

Command: `node mag2.mjs`. One box of about 4 by 3 by 2.5 m with coordinates that need every digit, at growing distances: drawn, saved, loaded, validated, and a line drawn across its top.

| Distance, m | Relative volume error | Load, `validate`, line |
| --- | --- | --- |
| 0 | 4e-16 | All succeed |
| 1e6 | 3e-11 | All succeed |
| 1e9 | 5e-9 | All succeed |

At 1e9 m two neighboring numbers are 1.2e-7 m apart, finer than the kernel's linear tolerance of 1e-6 m (`KERNEL_TOLERANCES`); at 1e10 m they are not.

Limits: Chromium only, headless; Firefox and Safari were not run; plain boxes; no instances, hashing or archive in section 3; the host's handling of headers per path was not checked.

### 7. Pictures under the strict policy

Command: `node images.mjs`, on an empty page with the policy of section 1.

| Check | Result |
| --- | --- |
| `createImageBitmap` of a PNG held as a `Blob` | Decoded |
| The same PNG in an image element, from a blob address | Refused |
| The same PNG downloaded through a link to a blob address | Downloaded |

Reading: decoding pictures from bytes and downloading them need no `img-src`. Showing one in an image element does.


### 8. Arc angles and directions in saved records

Command: `node angles.mjs` (in the working folder of the check of D008), run once in Node 22 on kernel 0.2.0.
Circles with three normals and three two-point arcs are drawn; two of the circles are split by three lines and the arcs by one; the circles' faces are then rotated five times by 1.3 radians.
The saved records are searched for arcs.

| Check | Result |
| --- | --- |
| Start angle | 0 to 2π |
| Sweep angle | At most one turn either way; exactly 2π for a whole circle |
| Length of normals and reference axes | 1, within the last digits a number holds |

Limits: flat shapes only; cylinders, cones and shapes joined by Booleans were not searched.

## D009: a test for a solid that passes through itself

Machine and method: the review's 4-core Linux container, Node 22, kernel 0.2.0.
Script: `cross.mjs`, run once with `node cross.mjs`.

The test takes the faces touched by a move, and for every edge and face of the same body where one of the two is touched, no corner is shared and the bounding boxes overlap, calls the kernel's query `intersectEdgeFace(edge, face)`.
A crossing is a point flagged `inside`, not `tangent`, and more than 1e-6 m from both ends of the edge.

The shape is KC-1's: two posts on one base, with an arm on the first that stops 2 m short of the second, 66 m³.
The arm's end face was moved toward the second post with `transformEntities` and `bend: 'fold'`.

| Move | Kernel | `validate` problems | Volume, m³ | Crossings found |
| --- | --- | --- | --- | --- |
| None | | | 66.0 | 0 |
| 1 m, stops short | Commits | 0 | 67.0 | 0 |
| 2 m, touches the post | Commits | 0 | 68.0 | 0 |
| 2.5 m, ends inside the post | Commits | 0 | 68.5 (true value 68) | 4 |
| 4 m, through the post | Commits | 0 | 70.0 (true value 69) | 8 |
| 4 m with `offset`, mode `push` | Commits | | 69.0 | 0 |

Cost of one test after moving the arm 4 m, five faces touched, median of 9 runs, with every bounding box rebuilt each time; `validate` on the same model for comparison, one run.

| Posts | Faces | Test, ms | `validate`, ms |
| --- | --- | --- | --- |
| 20 | 111 | 4.8 | 3.7 |
| 80 | 411 | 6.3 | 10.9 |
| 320 | 1,611 | 75.7 | 58.4 |

Reading: a public kernel query finds KC-1's crossing and tells it from a touch.
Limits: one shape, flat faces and straight edges only, one body; an edge that passes exactly through another face's edge or corner was not tried; not run in a browser.

## D010: what the kernel reports about ids, what a writer name costs, and which stretches it applies

Method: Node 22, kernel 0.2.0 as installed in the application's `node_modules`, loaded with `loadKernel({ writer: 'probe' })` unless a row says otherwise, each script run with `node <script>`, once unless a section says otherwise.
Scripts are in the review's working folder for D010: `lineage.mjs`, `probe2.mjs` to `probe8.mjs`, `bake.mjs` and `writer-size.mjs` (run once per writer, as `node writer-size.mjs <writer>`, one fresh process each). The window there was cut by `subtract`. An outline pushed through a wall does lose its own four corner ids, and new ids stand at the same points: see D019, "The corners of a window outline".
A box is a rectangle drawn with `draw.rectangle` and pushed with `offset`. Volumes are from `massProperties()`.

### 1. Ids and lineage across common edits

`created`, `removed` and `became` of each verb result were read, and the vertex ids before and after were compared.

| Edit | Created (vertices, half-edges, faces) | Removed | `became.faces` | `became.halfEdges` | Vertices that kept their id | `became` as JSON |
| --- | --- | --- | --- | --- | --- | --- |
| Push the top of a 4 by 3 by 2 box by 1 | 0, 0, 0 | 0, 0, 0 | 5 `kept` | 16 `kept` | 8 of 8 | 1,237 bytes |
| Divide that top with a line between the midpoints of two sides | 2, 6, 1 | 0, 0, 0 | 1 `kept`, 1 `split` | 4 `kept`, 4 `split`, 2 `made` | 8 of 8 | 717 bytes |
| Move one half of the top up by 0.5 (`transformEntities`, `bend: 'fold'`) | 0, 0, 0 | 0, 0, 0 | 5 `kept` | 16 lines | 10 of 10 | 1,251 bytes |
| Erase the dividing edge of a divided top | 0, 0, 0 | 2, 6, 1 | 1 `merged`, from itself and the other half | 4 `merged`, 2 `removed` | 8 of 10 | 507 bytes |
| `subtract` a box through a 6 by 0.3 by 3 wall (a window) | 8, 24, 4 | 0, 0, 0 | 4 `made`, each with `fromOther` | 24 lines | 8 of 8 | 2,085 bytes |
| `unite` two overlapping 2 by 2 by 2 boxes made in different models | 10, 30, 4 | 2, 6, 0 | 2 `merged`, each with `fromOther` | 14 lines | 6 of 8 | 1,271 bytes |
| `unite` a box with a moved clone of itself, so that all six face ids are shared | 4 faces | not read | 2 `merged`, 4 `made`; all six lines carry `fromOther` | not read | 6 of 8 | not read |
| Push one top in a model of 400 boxes (2,400 faces) | 0, 0, 0 | 0, 0, 0 | 5 `kept` | 16 `kept` | not read | 1,277 bytes |
| Stretch every face of that model by 2 along Y (`transformEntities`) | 0, 0, 0 | 0, 0, 0 | 2,380 `kept` | 9,440 lines | not read | 721,395 bytes |

Further observations from the same runs:

- In the window case all six faces of the wall kept their ids, and none had a line, although two of them gained a hole.
- In the union of two models with different ids, the four faces brought from the other model kept the ids they had there and had no line: they appear only in `created.faces`.
- In the union with a clone, where every id clashed, the four faces brought over received new ids, each with a `made` line whose `from` and `fromOther` name the other model's face. The two `merged` lines list the shared id twice in `from` and once in `fromOther`.
- After three `undo` calls the box had exactly the vertex ids it started with.
- A stretch of one whole box kept every face, edge and vertex id, with 5 `kept` face lines.
- A further script (`probe8.mjs`) checked by position what a lost vertex id means. After an erase of a dividing edge (2 ids lost), a union of two boxes offset by 1 along every axis (1 lost), the same union with a moved clone (1 lost) and a window cut (none lost), no point of a lost id was still a vertex under another id, and no vertex that kept its id had moved.

Reading: the lineage of a local edit is 0.5 to 2.1 kB as JSON, and the one case tried in the 2,400-face model was no larger. A transform of everything is the exception: its `kept` lines name every face.
A vertex kept its id in every edit in which the vertex itself survived.
Limits: flat faces and straight edges only, one case per row, no curved faces, no Follow Me.

### 2. Undo and redo restore the same content

`JSON.stringify(saveModel(model).mesh)` was compared before an edit, after it, after `undo(model)` and after `redo(model)`.
Four edits were tried on a 4 by 3 by 2 box: a push of the top, a dividing line, a `subtract` of a box, and a stretch of every face along the diagonal of X and Y.
Each was run on a new model and on a model loaded from a save.

| Cases | Text after `undo` equals text before the edit | Text after `redo` equals text after the edit |
| --- | --- | --- |
| 8 | 8 of 8 | 8 of 8 |

Reading: within one session, kernel undo and redo return a model to byte-equal saved content, ids included.
Limits: single edits on one small box; not checked across a reload, where the kernel keeps no history.

### 3. What the length of the writer costs

Model: 400 boxes (2,400 faces). Size is the length of `JSON.stringify(saveModel(model))`; gzip at level 9 and brotli at quality 5 are Node's `zlib`.

| Writer given to `loadKernel` | Characters before the `_` of each id | JSON bytes | gzip | brotli |
| --- | --- | --- | --- | --- |
| None: the kernel's own tag | 8 | 2,889,766 | 250,596 | 167,062 |
| `a` | 1 | 2,284,966 | 243,273 | 166,982 |
| 8 characters | 8 | 2,889,766 | 250,641 | 168,372 |
| 12 characters | 12 | 3,235,366 | 254,379 | 172,811 |
| 16 characters | 16 | 3,580,966 | 255,734 | 174,830 |

Reading: each character of the writer adds 86,400 bytes to this model, 36 bytes per face.
Against the kernel's own 8-character tag, a 12-character writer costs 12.0% uncompressed, 1.5% after gzip and 3.4% after brotli.

### 4. Applying a scale, a stretch, a shear or a mirror to a whole model

Call: `transformEntities(model, { entityIds: every face and every loose edge, matrix }, { bend: 'fold', imprint: false })`, then `validate(model)` and the volume.
Six shapes: a box; a cylinder made by pushing a circle; a wall with a window cut by `subtract`; a rectangle with an inset ring; a sheet with a separate loose edge; a box with a round hole cut by `subtract`.
Five maps: a uniform scale of 2; a stretch of 2 along Y; a stretch along the diagonal of X and Y, which is a symmetric matrix not aligned with the axes; a shear of X by Y; a mirror in X.

| Map | Accepted | Result where accepted |
| --- | --- | --- |
| Uniform scale of 2 | 6 of 6 | Volume ratio 8 on the four closed shapes; `validate` reported nothing |
| Stretch of 2 along Y | 5 of 6 | Volume ratio 2; `validate` reported nothing. The cylinder was refused with `no-change` |
| Diagonal stretch | 6 of 6 | Volume ratio 2; `validate` reported nothing |
| Shear of X by Y | 5 of 6 | Volume ratio 1; `validate` reported nothing. The cylinder was refused with `no-change` |
| Mirror in X | 0 of 6 | Refused with `reflects` |

The cylinder's two vertices are at (1, 0, 0) and (1, 0, 3), on the plane Y = 0, which both refused maps leave where it is.
Two controls were run on that cylinder.

| Control | Result |
| --- | --- |
| Turn the cylinder a quarter about Z with `move`, so that its vertices leave that plane, then stretch by 2 along Y | Accepted; volume ratio 2; `validate` reported nothing |
| Apply each refused map together with a shift of 5 along Y in one `transformEntities` call, then shift back by 5 with `move` | Both accepted; volume ratios 2 and 1; `validate` reported nothing; every face, edge and vertex id kept; the vertices are where the map alone would leave them |

On the 400-box model (2,400 faces), the stretch of 2 along Y took 2.6 s and 2.4 s in two runs, and the uniform scale of 2 took 1.7 s in one.
Undoing the stretch took 0.26 s.

In all 22 accepted cases of the first table nothing was created or removed, and the sets of face, edge and vertex ids were the same before and after.

Reading: the kernel applies a uniform scale or a stretch to a whole model, keeps every id, and never mirrors.
A map that moves no vertex is refused as `no-change` even when curved faces would change; adding a shift and taking it back with `move` applies it in two steps.
Limits: six small shapes, at most 10 faces each; the shift route on one cylinder only; no nested or painted models.

### 5. The form of an entity id, and ids in two runs

With the writer `abcdefghijkl`, a rectangle pushed into a box had ids of the form `abcdefghijkl_a0`: the writer, an underscore and a counter.
Vertices, edges and faces draw from one counter: the box's 26 ids were 26 different strings, and no id shows which kind it names.
Two runs of one script in fresh processes, both under the writer `probe`, gave the first model built exactly the same face, edge and vertex ids.

Reading: under a writer that a test supplies, a model built from nothing has the same ids in every run.
Limits: one small model; not checked after loading a save made under the same writer.
The COLLAB report found that naming one writer twice in a process drew a used id again (COLLAB-6).

### 6. A color left behind when two faces merge

Script: `stale.mjs`, run once with `node stale.mjs`.
A 4 by 3 by 2 box had its top divided by a line, and the dividing edge was then erased.

| Observation | Result |
| --- | --- |
| The half that disappeared | Listed in `removed.faces`; `kindOf` answers `null` |
| Lines in `became.faces` | One `merged` line, on the half that stayed, with both ids in `from`; no `removed` line for the other half |
| The body of today's `Tx.followColors`, copied into the script and run on that result with the lost half painted | The color of the lost half stays in the map; the half that stayed also takes it |

Reading: today's code keeps, and saves, a color for a face that no longer exists.
Limits: one case; the function was run outside the application.

### 7. An edit in a stretched copy

Added on 1 January 2027, with kernel 0.2.1 in Node 22.24, for [ADR-0043](../../decisions/0043-a-stretched-copy-is-edited-as-it-looks.md).
Script: `stretched-edit.mjs`, one run for each part, as `node stretched-edit.mjs <part>`.
The definition is stretched with the call of section 4, edited, and stretched back by the inverse matrix.

**There and back, no edit** (`there`).
Six shapes: a box; a house with a gable; a cylinder; a cylinder whose two vertices lie on the stretch's fixed plane; a box with a round hole; a wall with an arched door.
Five stretches: 2 along X; 1.5 along Z; 0.5, 1.25 and 3 along X, Y and Z; 10 along Z; 2 along a diagonal of X and Y.

| | Result in all 30 cases |
| --- | --- |
| Accepted both ways | 30 of 30. Kernel 0.2.0 had refused the second cylinder (section 4). |
| Stretched | Volume as calculated, within 3 parts in 10<sup>15</sup>; every id kept |
| Back | The same curves, with circles and arcs of the same radius; corners within 1e-15 m; `validate` reported nothing |

Kernel 0.2.2 gave the same 30 results.

**With an edit between** (`edits`).
Four of the shapes, three of the stretches, and these edits: push a slope by 0.3, press a round recess into an upright side, inset a face by 0.1.
All 27 were accepted. The recess was round in the stretched copy in all 12 cases. After the way back the counts were the same, the volume fitted within 1.5 parts in 10<sup>15</sup>, and `validate` reported nothing.

**Two copies with different stretches, edited in turn** (`turns`).
After 100 pushes the corners of the box were within 1.1e-15 m of where they began, and each push had changed the volume in its copy as it should.

**Undo and comparison** (`undo`).
Undoing the three kernel steps gave a byte-equal save. The kernel's `diff` named the same faces for a push made in the stretched copy as for the same push without a stretch.

**Corners that the edit does not touch** (`untouched`).
20 boxes out to 84 m from the origin, 188 corners:

| Stretch | Corners that changed | By at most | Faces that `diff` names, of 128 |
| --- | --- | --- | --- |
| 2 along X; 1.5 along Z; 10 along Z | 0 | 0 | 0 |
| 0.5, 1.25 and 3 along X, Y and Z | 78 | 1.8e-15 m | 71 |
| 2 along a diagonal | 144 | 1.5e-14 m | 124 |
| 1.3 along X | 75 | 1.4e-14 m | 80 |

**Time** (`time`), each way, three runs:

| Faces | One way | `clone` |
| --- | --- | --- |
| 6 | 3 to 14 ms | 2 ms |
| 96 | 13 to 43 ms | 3 ms |
| 240 | 45 to 69 ms | 9 ms |
| 600 | 121 to 180 ms | 32 ms |
| 2,400 | 3.1 to 3.6 s | 129 ms |

Reading: an edit in a stretched copy gives the result that the user sees, and undoes exactly.
It can change other corners in their last digits, so a comparison of two such versions needs a tolerance.
Limits: small shapes; the times were taken while other programs ran; not run in a browser; no nested objects.

### 8. What the ids of records cost in a saved document

Added on 1 January 2027, in Node 22.24, for [ADR-0044](../../decisions/0044-ids-are-a-session-name-and-a-count.md).
Script: `id-size.mjs`, run once.
It makes a document record of 1,000 definitions and 20,000 placements, as JSON, and deflates it.

| Ids | JSON | Deflated |
| --- | --- | --- |
| 20 random characters | 4.30 MB | 0.88 MB |
| Session name and count, one session | 4.00 MB | 0.38 MB |
| The same, 20 sessions | 3.96 MB | 0.42 MB |
| The same, 400 sessions | 3.94 MB | 0.43 MB |

Reading: random ids are more than half of a compressed record.
Limits: invented placements with quarter turns; ids only, no names, tags or other data.

### 9. Which of two merged faces keeps its id

Added on 1 January 2027, with kernel 0.2.1 in Node 22.24, for [ADR-0045](../../decisions/0045-the-largest-face-decides.md).
Script: `merged-faces.mjs`, run once.
The top of a 4 by 3 by 2 box was divided by a line at three places, and the line was erased.

| Line at | The two faces | The one that stays |
| --- | --- | --- |
| 0.5 | 1.5 and 10.5 m² | The smaller |
| 2 | 6 and 6 m² | The first |
| 3.5 | 10.5 and 1.5 m² | The larger |

Each time `became.faces` had one `merged` line with both ids, the one that stays first.
When two boxes were joined with `unite`, four such lines named the face of the other solid also in `fromOther`.

Reading: the id that stays says nothing about size, so the rule must look at the sizes.

## D011: the kernel's saved form without its stamps, and what an archive costs at the reference models

Method: Node 22.24, kernel 0.2.0 as installed in the application's `node_modules`, loaded with `loadKernel({ writer: 'probe' })`, on the review machine (4 cores).
Scripts are in the review's working folder for D011: `probe-kernel.mjs`, `measure.mjs`, `platform.mjs`, `twice.mjs`, `today-reader.mjs`, `blob.mjs`, `erased.mjs` and `erased2.mjs`.
A box is one `draw.cuboid` call on a rectangle base. Every model holds plain boxes only: flat faces, straight edges.

### 1. The saved form when only the records are kept

Command: `node probe-kernel.mjs`, run once. The model is two boxes.
"Records" means the `mesh` member of what `saveModel` returns. "Rebuilt wrapper" means `{ format, formatVersion, mesh }` and nothing else.

| Check | Result |
| --- | --- |
| Members of a save of a new model | `format`, `formatVersion`, `tolerances`, `mesh`, `version` |
| Members of the records | `vertices`, `halfEdges`, `faces`, `carriers`, `carrierOfFace`, `carrierOfHalfEdge` |
| Two saves of one unchanged model | The record text is equal; the `version` stamps differ |
| `loadModel` of a rebuilt wrapper, with `tolerances: 'keep'` | Loads; `validate` finds 0 problems; a save of the loaded model has the same record text |
| One more box drawn on a model loaded from a rebuilt wrapper, then saved | No `since` member |
| The same on a model loaded from the full save | `since` is present with 1 edit, and is 10.8% of the save |
| `loadModel` of the bare records | Loads |
| A rebuilt wrapper with `formatVersion` set to `2099-01-01` | Refused with `newer-format` |
| A rebuilt wrapper with `formatVersion` set to `2020-01-01` | Loads |
| An unknown member added to the records and to one face record | Loads; neither is written back; the re-saved record text equals the original |
| Shape of the records | 5 levels deep, and 6 as an archive entry that wraps them (section 2); longest string 9 characters; 24 distinct key names |
| `undo` after one more box | The record text equals the text before the box |
| Key order of the records as written | Not sorted |
| Records with every object's keys sorted, loaded through a rebuilt wrapper and saved again | Loads; the saved record text equals the original |

Reading: the records alone are a complete, loadable form, and the wrapper's format date is what lets the kernel refuse a newer format, so it must travel with them.
A model loaded without the kernel's save stamp writes no edit record afterwards.
The kernel does not keep what it does not know, so preserving unknown data cannot be promised inside its records.
Key order does not matter to the loader.
Limits: flat faces only; one small model; kernel 0.2.0 only.

### 2. Writing and reading an archive at the reference sizes

Command: `node --expose-gc measure.mjs <definitions> <boxes per definition> <instances> <label>`, each run once, one after another:
`measure.mjs 50 67 2000 house`, `measure.mjs 250 67 20000 building`, `measure.mjs 1 400 0 single2400`, `measure.mjs 8 400 2000 house8x2400`.

The script builds one definition, loads it once per definition (every definition holds the same boxes), and writes a ZIP archive with a writer of about 25 lines in the script: a stored `mimetype` entry, then `manifest.json`, `document.json` and one deflated entry per definition.
Each definition entry is `{ kernelFormat, mesh, faces, edges }` written as JSON with sorted keys and no whitespace ("canonical").
The document record holds the instances, each with three 20-character ids and a 16-number matrix.
Compression is the platform's `CompressionStream('deflate-raw')`, hashing is `crypto.subtle.digest('SHA-256')`, and CRC-32 is a table loop in JavaScript, as a page would have to compute it.
Reading lists the archive, then for each entry inflates, checks CRC-32 and SHA-256, parses, walks every value (depth, count, finite numbers, string length) and, for a definition, calls `loadModel` on a rebuilt wrapper and then `validate`.
Times are milliseconds for the whole document. Display is not included.

| | House, small definitions | House, large definitions | Building | One definition |
| --- | --- | --- | --- | --- |
| Definitions × faces | 50 × 402 | 8 × 2,400 | 250 × 402 | 1 × 2,400 |
| Faces, instances | 20,100, 2,000 | 19,200, 2,000 | 100,500, 20,000 | 2,400, 0 |
| Canonical definition bytes | 16,375,000 (815 per face) | 15,940,056 (830) | 81,875,000 (815) | 1,992,507 (830) |
| The same, deflated | 2,041,500 (12.5%) | 1,869,304 (11.7%) | 10,207,500 (12.5%) | 233,663 (11.7%) |
| Document record, raw and deflated | 337,674 and 52,383 | 332,970 and 48,082 | 3,366,781 and 626,237 | 339 and 221 |
| Manifest | 12,832 | 2,340 | 62,833 | 580 |
| Archive | 2,106,042 | 1,919,881 | 10,891,806 | 234,754 |
| **Write, total** | **743** | **671** | **3,872** | **128** |
| `saveModel` | 85 | 82 | 441 | 12 |
| Canonical JSON (plain `JSON.stringify` for comparison) | 230 (43) | 223 (40) | 1,273 (236) | 31 (5) |
| SHA-256 | 30 | 18 | 160 | 3 |
| CRC-32 | 46 | 45 | 228 | 7 |
| Deflate | 276 | 234 | 1,279 | 67 |
| Document record: canonical JSON and deflate | 13 | 16 | 119 | 1 |
| **Read, total** | **981** | **912** | **4,252** | **201** |
| Inflate | 127 | 78 | 537 | 12 |
| CRC-32 | 46 | 45 | 233 | 7 |
| SHA-256 | 27 | 18 | 119 | 3 |
| `JSON.parse` | 83 | 49 | 340 | 6 |
| Walk of every value | 86 | 107 | 423 | 11 |
| `loadModel` | 228 | 251 | 992 | 65 |
| `validate` | 381 | 360 | 1,600 | 93 |
| Heap held after the read | 39 MB | 44 MB | 191 MB | 9 MB |

Per definition of 402 faces, medians: `saveModel` 1.6, canonical JSON 4.4 to 5.0, SHA-256 0.5, CRC-32 0.9, deflate 4.6 to 4.7; reading: inflate 1.7 to 2.0, parse 1.3 to 1.5, walk 1.2 to 1.3, `loadModel` 3.6 to 4.1, `validate` 6.2 to 6.6.
`validate` found no problem in any run.
`unzip -t` and Python's `zipfile.testzip()` accepted an archive written by the script (`tiny.plumbline`, 3 definitions), and the bytes at offsets 30 and 38 read `mimetype` and `application/vnd.plumbline+zip`.

Reading: on plain boxes an archive is about 98 to 108 bytes per face, an eighth of the canonical text.
Writing everything takes about 0.7 s at the House size and 3.9 s at the Building size; reading up to validated geometry takes about 1.0 s and 4.3 s.
The kernel's `loadModel` and `validate` are 61 to 79% of a read.
Sorting keys makes canonical JSON five to six times the cost of a plain `JSON.stringify`.
Cost per face is about the same in definitions of 402 and of 2,400 faces.
Limits: plain boxes only; every definition has the same content; one run each; Node, not a browser; no display; no document objects or assets; definitions above 2,400 faces were not tried.

A save after an edit to one definition was not run as such.
Summed from the parts above, it is one definition's encoding (`saveModel`, canonical JSON, SHA-256, CRC-32 and deflate: 11.9 ms at the House size, 12.7 ms at the Building size), the whole document record again (13.2 and 118.7 ms) and the assembly of the archive from cached entries (2.8 and 20.4 ms): about 28 ms at the House size and about 152 ms at the Building size.
At the Building size the document record, which holds 20,000 instances, is four fifths of that.

### 3. What the platform offers without a library

Command: `node platform.mjs`, run once: headless Chromium 159 on a page served from `127.0.0.1`.

| Check | Result |
| --- | --- |
| `CompressionStream` and `DecompressionStream` with `deflate-raw`, `gzip`, `deflate` | Available |
| The same with `brotli`, `zstd` | Not available |
| `crypto.subtle.digest` | Available (the page is a secure context) |
| 5,866,681 bytes of record-like JSON through `deflate-raw` | 59 ms to 716,933 bytes; inflated in 8 ms; round trip equal |
| SHA-256 of the same bytes | 6 ms |

Node 22.24 offers the same three formats (`node -e "new CompressionStream('deflate-raw')"`).
`node twice.mjs`: two Node processes deflated one input to identical bytes.

Reading: an archive with deflated entries and SHA-256 hashes needs no third-party package in Chromium or Node.
Limits: Firefox and Safari were not run; whether two browsers deflate to the same bytes was not checked.

### 4. Today's reader on the proposed version 1 form, and on an archive

Command: `node today-reader.mjs`, run once: the application at the reviewed commit in headless Chromium 159, started with `?sample`.
The script takes `plumbline.serialize()`, replaces each part's kernel save by `{ format, formatVersion, mesh }`, adds top-level `requires` and `generator` objects, and passes the text to `plumbline.openText`.
It then passes the bytes of an archive written in section 2 (`tiny.plumbline`) to `openText` as text.

| Check | Result |
| --- | --- |
| The proposed version 1 form, 80,962 bytes | Opened ("Opened."); 33 faces, 96 edges, 64 vertices, 174.375 ft³, 8 groups and 0 problems before and after; no page error |
| An archive | Not opened; the model is unchanged; the status line says "That file is not valid JSON." |

Reading: builds deployed today open a version 1 file that leaves out the kernel's stamp and edit record and carries the two optional stamps, and they refuse an archive without half-reading it.
Limits: one document; Chromium only.

### 5. The same platform features outside a page

Command: `node blob.mjs`, run once in Node 22.24, with no import.

| Check | Result |
| --- | --- |
| `CompressionStream`, `DecompressionStream`, `crypto.subtle.digest`, `TextEncoder` | Present as globals |
| `structuredClone` of a `Blob` | The copy has the same size and bytes |
| `Blob.slice` | Returns the named part without reading the rest |

Reading: an archive codec that uses only these runs in a page, in a worker and in Node without a host service, and a `Blob` may cross the core's entry as an argument.
Limits: Node and Chromium only; a worker was not run.

### 6. What stays in the records after geometry is erased

Commands: `node erased.mjs` and `node erased2.mjs`, each run once in Node 22.24 on kernel 0.2.0.
A box is saved and loaded again, once from the full save and once from a rebuilt wrapper.
On the loaded model a free line is drawn between two points with coordinates used nowhere else, and erased.
Then a rectangle is drawn on a plane of its own, and its face and its four edges are erased.
The saved text is searched for the coordinates.

| Check | Loaded from the full save | Loaded from a rebuilt wrapper |
| --- | --- | --- |
| The erased line's coordinates in the records | Absent | Absent |
| The erased line's coordinates anywhere in a full save | Present, in `since` | Absent: there is no `since` |
| The erased rectangle's plane in the records | Present | Present |
| Surface records before and after | 6 and 11 | 6 and 11 |

The five added records are marked `ghost`: one plane, and one line for each erased edge, each line with a corner point of the rectangle.
No face or edge uses them. The model has its 6 faces and 12 edges again.

Reading: a file that keeps only the records no longer shows an erased line.
It still shows where an erased face was: its plane and the lines of its edges stay as unused surface records, as DATA-6 reported.
Limits: one small model; flat faces; kernel 0.2.0 only.

## D012: what the browser's storage gives a document library, and where an autosave's time goes

Method: headless Chromium 159.0.8154.112 driven by Playwright on the review machine (4 cores), on a page served from `127.0.0.1` (a secure context), with no content security policy.
Scripts are in the review's working folder for D012: `make-forms.mjs`, `probe.mjs`, `probe-record.mjs` and the page under `site/`.
`node make-forms.mjs` builds one definition of 67 boxes (402 faces) and one of 400 boxes (2,400 faces) in Node with kernel 0.2.0 and writes each as `{ kernelFormat, mesh, faces, edges }`, the archive entry of D011: 327,500 and 2,001,131 bytes of JSON.
Every model holds plain boxes only.
Times are milliseconds, medians of 7 runs, and the main probe was run twice with results within 20% of each other.
"Canonical" is JSON with sorted keys and no whitespace. "Deflate" is `CompressionStream('deflate-raw')`.
"Stall" is the longest gap seen by a message-channel ticker on the main thread while the step was pending.

### 1. What the platform offers

Command: `node probe.mjs`.

| Check | Result |
| --- | --- |
| `indexedDB`, `navigator.locks`, `BroadcastChannel`, `navigator.storage.estimate`, `persist` and `getDirectory`, `showSaveFilePicker`, `showOpenFilePicker`, `DataTransferItem.getAsFileSystemHandle`, `CompressionStream` | Present in the page |
| `indexedDB`, `navigator.locks`, `CompressionStream`, `crypto.subtle`, `navigator.storage.estimate` | Present in a module worker |
| `navigator.storage.estimate()` | Quota 10,737 MB |
| `navigator.storage.persist()` | Not granted (headless profile, no user gesture) |
| A transaction that puts an entry and a head row and is then aborted | Neither row exists afterwards |
| A write transaction that reads the head row, finds another head than the expected one and aborts | Not completed; the head is unchanged |
| A `FileSystemFileHandle` (from the origin private file system) put in a database row, read back, and written through `createWritable` | Same entry (`isSameEntry`), 1,234 bytes written, `queryPermission` answers `granted` |
| `getAll` over 203 library rows, 200 of them with a 20 kB picture | 8.7 ms |
| A lock held by one page, asked for by a second page with `ifAvailable` | Refused (`null`) |
| The same lock, awaited by the second page, after the first page is closed | Granted 6 ms after the close |
| A database write of 240 kB started in the page's `pagehide` and `visibilitychange` handlers, then navigation to `about:blank` | Neither write was stored |
| The same, then the page closed | Both writes were stored |
| The same, then the page closed with `runBeforeUnload` | Only the `pagehide` write was stored |

### 2. One definition version, in the page and in a worker

Command: `node probe.mjs`. One autosave is: canonical JSON of the entry, deflate, SHA-256, then one database transaction that puts the entry (as a `Blob`), a version row with a one-entry manifest and the library row.

| Step | 402 faces | 2,400 faces |
| --- | --- | --- |
| Canonical bytes, and deflated | 327,500 and 40,830 | 2,001,131 and 233,667 |
| Canonical JSON, in the page | 3.3 | 19.8 |
| Deflate, in the page: time, and stall of the main thread | 3.4 and 3.2 | 17.7 and 17.5 |
| SHA-256, in the page | 0.5 | 2.2 |
| The database transaction, default durability | 1.2 | 2.3 |
| The same with `durability: "strict"` | 0.9 | 1.5 |
| `structuredClone` of the entry | 2.1 | 12.8 |
| `postMessage` of the entry to a worker: time of the call on the main thread | 0.9 | 5.4 |
| From that call until the worker reports the transaction complete | 11.1 | 58.5 |
| Stall of the main thread during that time | 0.2 | 0.6 |
| In the worker: canonical JSON, deflate, SHA-256, transaction | 3.4, 3.3, 0.6, 1.0 | 27.7, 23.3, 2.1, 2.8 |
| The entry read back from the database | Byte-equal | Byte-equal |

### 3. The document record

Command: `node probe-record.mjs`. The record is a D010 document with no definition content and 2,000 or 20,000 instances, each with three random 20-character ids and a 16-number matrix. It is posted to the worker, which encodes it and stores it as in section 2.

| Step | 2,000 instances | 20,000 instances |
| --- | --- | --- |
| Canonical bytes, and deflated | 374,998 and 111,845 | 3,788,331 and 1,137,522 |
| `postMessage` of the record: time of the call on the main thread | 1.8 | 23 |
| From that call until the worker reports the transaction complete | 21.3 | 218 |
| Stall of the main thread during that time | 0.5 | 3.0 |
| In the worker: canonical JSON, deflate, transaction | 11.2, 10.6, 2.5 | 87.2, 75.4, 3.9 |

Reading: the page's database, locks and file handles give what a document library needs, in the page and in a worker.
A transaction is all or nothing, so a head row can never point at entries that were not stored.
Compression through the platform's stream stalls the thread that asks for it for its whole duration, so encoding in the page costs about 10 ms per autosave at 402 faces and 40 ms at 2,400.
In a worker the page pays only for handing over the data: about 1 ms and 5 ms for a definition, and 2 ms and 23 ms for the document record at the two reference sizes.
A write started while the page is leaving is not reliable, so autosave cannot wait for that moment.
Limits: Chromium only, headless, software profile, a fast local disk; plain boxes; the picker dialogs were not opened; the quota was not filled; the handle came from the origin private file system, not from a picker; random ids compress worse than the ids of D011's measurement, so the record is larger here.

## D013: one grammar for typed values, compared with today's parser

Method: Node 22, a prototype of the proposed parser and length formatter written for this design (`grammar.mjs`, about 130 lines), run once with `node test.mjs`.
Today's `parseLength` was read out of `app.js` at commit 1ee354c and run beside it.
Both scripts are in the review's working folder for D013.
The prototype is not product code, and it was not run in a browser.

### 1. The input table

84 texts, each with the tool's accepted kinds, a unit and a number format, and the value or refusal code expected.
They include every form in the tables of UX-5 and BUG-13, the rows of A11Y-2 and FEAT-13, and the examples of the design.
All 84 gave the expected answer.

### 2. Does any length accepted today change its size?

Every text of one to five pieces was built from 16 pieces: `5`, `12`, `.5`, `1/2`, `1`, a space, `'`, `"`, `-`, `/`, `m`, `ft`, `in`, `mm`, `,` and `.`.
Each was read by both parsers in feet and inches, meters and millimeters, with the point as decimal mark.

| Texts read | Accepted by both | Of those, a different size | Newly accepted | Accepted today, now refused |
| --- | --- | --- | --- | --- |
| 3,355,440 | 40,384 | 0 | 50,662 | 8,405 |

The 8,405 are of three kinds: over 10 km (1,828), a fraction without an inch or foot mark in a metric unit (4,360), and malformed text such as `5'"` or `5.5 1/2` (2,217).
Texts for two sizes were covered by the table only.

### 3. Can one text have two readings for one tool?

8,136,150 readings of texts of one to five pieces, over five sets of accepted kinds (length, count and point; angle and count; factor and length; pair; length and point) and both number formats.
No text was accepted as two kinds of one set.

### 4. Does printed text read back?

2,000 pseudo-random lengths from about 1 mm to 1 km, negative ones included, in each of six units, seven precisions and two number formats: 168,000 in all.
Every printed length was read back, and printed again to the same text.
126,264 of them carried the mark for a rounded value.

### 5. Cost and locale data

One reading of `12'-6 1/2"` took about 2 microseconds.
In Node, `Intl.NumberFormat` gave a comma as decimal mark for `de`, `fr`, `fr-CA`, `es-ES`, `pt-BR`, `sv` and `en-ZA`, and a point for `en-US`, `en-GB`, `de-CH`, `es-MX` and `ja`.
`Intl.Locale(...).maximize().region` gave `US` for the bare tag `en`.
Neighboring single-precision numbers are 0.98 mm apart between 8,192 and 16,384, which is where the 10 km limit comes from.

Note after checking: the design also refuses `,10` for two sizes where the comma is the decimal mark, because it could mean 0.10 or a second size of 10.
The prototype still accepted it as the second size; no other row is affected.

## D014: which points are hidden, distances along the view, and the cost of guides

Method: Node 22, kernel 0.2.0 as installed in the application's `node_modules`, one script run once with `node probe.mjs`.
The script is in the review's working folder for D014.

### 1. Which corners of a thin wall are hidden

A wall 5 m long and 3 m high was drawn with `draw.rectangle` and pushed with `offset`.
For each thickness and distance, 2,000 seeded eye points were placed around its middle at that distance.
A corner of a box is hidden exactly when none of its three faces is turned toward the eye, which gives the true answer.
Eye points almost in the plane of one of those faces (sine below 0.0001) were left out.
Each rule then judged the ray from the eye to the corner with the kernel's `pickFace`:

- today's rule: visible unless the first face met is nearer than the corner by 2 mm or 0.2% of the distance, whichever is larger;
- the new rule: the same with 0.01 mm and one millionth of the distance;
- the new rule, also counting a corner as visible when the first face met is one it lies on.

| Wall | Eye at | Corners judged | Hidden | Wrong, today | Wrong, new | Wrong, new with face identity |
| --- | --- | --- | --- | --- | --- | --- |
| 152.4 mm (6") | 5 m | 16,000 | 3,536 | 0 | 0 | 0 |
| 152.4 mm | 20 m | 15,996 | 2,311 | 0 | 0 | 0 |
| 152.4 mm | 61 m | 15,996 | 2,132 | 0 | 0 | 0 |
| 152.4 mm | 90 m | 16,000 | 2,048 | 236 | 0 | 0 |
| 152.4 mm | 151 m | 16,000 | 2,049 | 1,121 | 0 | 0 |
| 152.4 mm | 1,000 m | 15,996 | 2,007 | 1,898 | 0 | 0 |
| 1 mm | 1 m | 16,000 | 8,000 | 4,416 | 0 | 0 |
| 1 mm | 5 m | 15,992 | 3,552 | 3,345 | 0 | 0 |
| 1 mm | 20 m | 15,996 | 2,306 | 2,266 | 0 | 0 |
| 1 mm | 100 m | 16,000 | 2,065 | 2,061 | 0 | 0 |

Reading: with exact hit points the small tolerance alone is enough, and face identity adds nothing on flat faces.
Not covered: curved faces, points hidden by another group, and hits taken from display triangles.

### 2. Distance along a line that is almost in the view direction

The scene of BUG-23: a block 1' high, the camera 25' above the ground looking straight down, field of view 35°, a viewport 820 px high.
The point on a vertical line nearest the pointer's ray was computed with the formula of `lineNearRay`, for a pointer moved outward or inward from the line's start.
"Angle" is between the line and the pointer's ray.

| Line starts at | Angle at the start | Pointer moved | Angle | Distance along the line |
| --- | --- | --- | --- | --- |
| The middle of the view | 0° | 1 px | under 0.1° | 24.0' |
| 4', 4' from the middle | 13.3° | 60 px outward | 15.7° | 3.9' |
| The same | 13.3° | 60 px inward | 10.7° | -5.8' |
| The same | 13.3° | 200 px inward | 4.7° | -45.1' |
| 12' from the middle | 26.6° | 60 px outward | 28.6° | 2.0' |

At an angle *a* one pixel moves the point 1/sin(*a*) times as far as on a line seen square at the same distance: 11.5 times at 5°, 5.8 at 10°, 3.9 at 15°, 2.9 at 20°, 2.0 at 30°.

### 3. Testing guides one by one

1,000 random lines were tested against 200 random pointer rays in plain JavaScript.
Median 0.14 ms a ray, worst 5.2 ms (the first runs, before the code was compiled).

### 4. Exact points on surfaces and curves the read model does not translate

Method: Node 22, kernel 0.2.0, one script (`exact.mjs`) run once.
A dome of radius 2 m was made with `revolve` from a quarter arc, and a ring (3 m and 0.5 m) from a disc.
On each curved face 60 seeded points were taken from the display triangles (`faceTriangles`) and given to `projectToFace`.
The error is the distance from the true sphere or torus.

| Shape | Faces | Points | Display triangles off by | After `projectToFace` |
| --- | --- | --- | --- | --- |
| Dome (`sphere`) | 4 | 240 | up to 2.5 mm | 1.1e-15 m |
| Ring (`torus`) | 16 | 960 | up to 5.3 mm | 2.3e-15 m |

On one cubic Bezier edge (`draw.curve`) the parameter was refined with `edgePointAt` by golden-section search, 40 steps, for 200 seeded points on the curve.
The refined point was at most 4.8e-10 m from the true one.
The declaration of `pickEdge` says that an edge is met "within the edge's own render deviation", so its point is not exact.

### 5. Turning a whole definition

Method: Node 22, kernel 0.2.0, one script run once per size.
Separate boxes were drawn and pushed in one model, then every face was turned by -30° about Z and shifted by (5, 6, 0), on a clone for each verb.

| Faces | Verb | Time | Face ids kept | Largest corner error | `validate` |
| --- | --- | --- | --- | --- | --- |
| 600 | `move` | 102 ms | 600 | 7.9e-15 m | nothing |
| 600 | `transformEntities` (`bend: 'fold'`, `imprint: false`) | 168 ms | 600 | 7.9e-15 m | nothing |
| 2,400 | `move` | 330 ms | 2,400 | 1.6e-14 m | nothing |
| 2,400 | `transformEntities` (the same options) | 1,940 ms | 2,400 | 1.6e-14 m | nothing |

Reading: a rigid turn of a whole definition needs only `move`, which takes any rotation and translation.

## D015: Follow Me rebuilt, and the kernel verbs behind the new tools

Method: Node 22, kernel 0.2.0 as installed in the application's `node_modules`, loaded with `loadKernel({ writer: 'probe' })`, one run each.
Scripts are in the review's working folder for D015, each run with `node <script>`.
Unless a row says otherwise, "exact" means that the volume from `massProperties()` equals the calculated one within one part in a million, that every body is closed, and that `validate(model)` reports no problems.

### 1. Follow Me on straight paths

`lib.mjs` holds the rebuilt method (`follow`) and a judge that shares no code with it (`judge`).
The judge calculates the wanted solid from the drawn profile and the path, then checks the volume, that there is one closed body, that the profile's section lies where it should on every run of the path, and the number of faces.

The method:

1. The profile is redrawn alone in an empty model, and its outline is read there: the mean of its vertices, its first edge and its normal.
2. Path points in the middle of a straight run are dropped, and the path is turned round if the profile's normal runs against it.
3. A profile more than 1 degree off square to the path is refused.
4. The path is moved to the profile's mean, with its corners moved to match. A run that vanishes or is too short for the profile's corners is refused.
5. The profile is carried to the start of an open path and swept once.
6. A closed path is started inside its longest clear run. One sweep goes all the way round and stops short of its start, a straight piece fills the rest, and the two are united.
7. Each sweep is made in a turned position, where the kernel's own placement rule gives the drawn position, and the result is turned back.
8. The path is drawn clear of the profile. If it starts on the profile's outline, the kernel divides that outline: in `dbg3.mjs` the long sweep of an L-shaped profile had 37 faces instead of 32, and an incorrect volume, 34.2 instead of 33.8933.

| Script | Cases | Result |
| --- | --- | --- |
| `open.mjs` | 4 open paths; rectangle, trapezoid, L and square profiles; rolled 0 and 20 degrees; on and off the path; at its start and in the middle of a run; level, upright and two tilted positions; every first corner and both directions of drawing | 4,608 of 4,608 right |
| `closed.mjs` with `square`, `small`, `L`, `trap` | The 210 L-shaped outlines of BUG-3, 8 to 16 by 6 to 12 ft, each with a 1 ft square, a 6 in square, an L and a trapezoid profile standing on the first edge; first corner and direction of drawing vary from case to case | 840 of 840 right |
| `closed.mjs` with `gable`, `triangle`, `hexagon` | Level, upright and tilted; L and trapezoid profiles; inside and outside; two places; every first corner and both directions | 720 of 720 right |
| `closed.mjs` with `notch` | The same, where the profile stands in or beside a notch 2 m wide | 120 of 240 right, 120 refused, none wrong |
| `notch.mjs` | Profiles 0.6 to 2.1 m wide at a 2 m notch | Made while two widths fit into the notch, refused from the width at which its two sides would touch |
| `tight.mjs` | A 1 m profile inside loops 1.5 and 2.5 m wide; a profile 3 degrees off square | Refused, right, refused |

No accepted case had an extra or a missing face.
`time.mjs`, a rectangular path of four runs in an empty model, 17 runs after 3 to warm up: 101 ms for the closed path (slowest 111 ms), 59 ms for the open one (slowest 87 ms).

### 2. Follow Me on arcs

| Script | Case | Result |
| --- | --- | --- |
| `curves.mjs` | A straight run, a quarter circle and a second straight run: straight pieces by the method above, the arc by `revolve` of the profile where it stands, pieces united. L and trapezoid profiles, left and right turns, three positions, every first corner and both directions | 120 of 120 exact, one closed body, no facets |
| `curves.mjs` | A full circle by `revolve` through 360 degrees | Exact |
| `verbs.mjs` | An upright half circle by `revolve` | Exact. The kernel's `sweep` gives a wrong volume there (KA-19) |
| `tight.mjs` | `sweep` along a line and an arc that meet at a corner | Answers `ok`, without a notice, with volume 0.887 where 1.222 is expected and no curved face |

### 3. Verbs behind new tools

| Verb | Tried | Result |
| --- | --- | --- |
| `revolve` | A face through 90 and 360 degrees; a face with an edge on the axis | Exact |
| `revolve` | A face that crosses the axis, 180 degrees | Answers `ok`, without a notice, with two closed bodies that overlap in space |
| `fillet` | One edge of a box, a second edge, an edge that meets a round, an inside corner, a corner of a flat face | Exact. Too large a radius is refused, and the refusal names the largest |
| `offset`, chain | Three connected lines; a line and an arc; edges of a solid | A strip face, which pushed to a closed wall of 8.4 m³ |
| `offset`, chain | One straight line alone | Refused, `not-a-chain` |
| `offset`, wall | A sheet; an open box; two sheets at a right angle; a closed box | Exact: 1.4, 3.784, 2.04 and 4.848 m³ |
| `offset`, push | Farther than the solid is deep | Refused, `too-far`, with the depth in `stops`. Other pushes name no stops |
| `draw.arc` | Start, a point on the way, end | One arc |
| `draw.line` | Three pieces drawn along one edge of a box | The edge is divided: 14 edges, 10 vertices, closed |
| `draw.points` | Two points on an edge of a box | Loose points; the edge is not divided |
| `transformEntities` | A mirroring matrix | Refused, `reflects` |
| `subtract` | Two cutters in turn; round and slanted cylinders with `exactOnly` | Exact, no facets, the cutters unchanged |
| `subtract` and `intersect` | The same pair | The two parts together have the volume of the whole |
| `draw.line` | A line drawn upward from an edge of a face that stands alone | The face's normal turns over under the same id, and nothing in the change report says so |
| `reconcile` | An open sheet, wires and arcs brought into another model | Arrives with its ids. A second copy conflicts, and content that touches the model stays separate from it. 167 to 359 ms with 2,400 faces |

### 4. Taking a group apart

`ungroup.mjs`: a 2 m cube, or the contents named, united with `unite(model, { other }, { exactOnly: true })`.

| Tried | Answer | The model afterward |
| --- | --- | --- |
| Cube into empty model | Refused, `exact-refused` | 0 faces, 0 edges, closed none, no volume, problems 0 |
| Cube into model with one loose line | Refused, `exact-refused` | 0 faces, 1 edge, closed false, no volume, problems 0 |
| Cube into model with a loose sheet | Refused, `exact-refused` | 1 faces, 4 edges, closed false, no volume, problems 0 |
| Cube into model with a box | Accepted | 12 faces, 24 edges, closed true/true, 9.0000 m³, problems 0 |
| Cube into model with a box and a loose line | Accepted | 12 faces, 25 edges, closed true/false/true, 9.0000 m³, problems 0 |
| Cube into model with a box that touches | Accepted | 6 faces, 12 edges, closed true, 12.0000 m³, problems 0 |
| Cube into model with a box that overlaps | Accepted | 10 faces, 24 edges, closed true, 24.0000 m³, problems 0 |
| Cube with a loose line in the group | Accepted | 12 faces, 25 edges, closed true/true/false, 9.0000 m³, problems 0 |
| Cube drawn again beside a loose line | Accepted | 6 faces, 13 edges, closed false/true, 8.0000 m³, problems 0 |
| Cube into model with a box and a loose sheet | Accepted | 13 faces, 28 edges, closed true/true/false, 9.0000 m³, problems 0 |
| A group of one line into model with a cube | Refused, `exact-refused` | 6 faces, 12 edges, closed true, 8.0000 m³, problems 0 |
| A group of one sheet into model with a cube | Refused, `exact-refused` | 6 faces, 12 edges, closed true, 8.0000 m³, problems 0 |
| Cube over a loose line, model with a box | Accepted | 12 faces, 25 edges, closed true/false/true, 9.0000 m³, problems 0 |
| Cube through a loose sheet, model with a box | Accepted | 17 faces, 36 edges, closed true/false, 9.0000 m³, problems 0 |

`model-operand.mjs`: the loose geometry of one model as an operand. A wall is 5 by 0.3 by 3 m.

| Tried | Answer | Afterward |
| --- | --- | --- |
| Subtract a window block from two walls | Accepted | 16 faces, closed true/true, 8.700 m³, problems 0 |
| Subtract a block that misses, from two walls | Accepted | 12 faces, closed true/true, 9.000 m³, problems 0 |
| Unite a block with two walls | Accepted | 20 faces, closed true/true, 14.700 m³, problems 0 |
| Subtract a window block from two walls, a loose sheet and a line | Accepted | 17 faces, closed true/true/false/false, 8.700 m³, problems 0 |
| Subtract a block that misses, from two walls, a loose sheet and a line | Accepted | 13 faces, closed true/true/false/false, 9.000 m³, problems 0 |
| Unite a block with two walls, a loose sheet and a line | Accepted | 21 faces, closed true/true/false/false, 14.700 m³, problems 0 |

`sheet.mjs`, made while the design was checked, with `{ exactOnly: true }`.

| Tried | Answer | Afterward |
| --- | --- | --- |
| Unite a cube and a loose sheet with a model that holds a box | Accepted | 13 faces, closed true/true/false, 9.000 m³, problems 0 |
| The same with a loose line as well | Accepted | 13 faces, closed true/true/false/false, 9.000 m³, problems 0 |
| Two blocks that stand apart united, then subtracted from a 4 by 4 by 2 m block | Accepted | 14 faces, closed true, 28.000 m³, problems 0 |
| The same two blocks intersected with that block | Accepted | 12 faces, closed true/true, 4.000 m³, problems 0 |

## D016: copying loose geometry inside one model, and cutting, filling and recutting an opening

Method: Node 22, kernel 0.2.0 as installed in the application's `node_modules`, loaded with `loadKernel({ writer: 'probe' })`.
Scripts are in the review's working folder for D016: `copy.mjs`, `copy2.mjs`, `opening.mjs` and `opening2.mjs`, each run with `node <script>`; every figure is from one run.
The wall is a 20 by 0.3 by 3 m box, drawn as a rectangle and pushed, unless a row says otherwise.
"Closed" is `bodies().every((b) => b.closed)`, "problems" the count from `validate(model)`, and volumes are from `massProperties()`.
Every result listed as accepted had no problems.

### 1. Drawing an outline again where the copy lands

The corners of a face's `outline` were read through queries, shifted, and drawn into the same model with `draw.line({ points, closed: true })`; arcs with `draw.arcTwoPoint`; circles with `draw.circle`.

| Copied | Result |
| --- | --- |
| A 1 by 1 m window outline on a wall face, copied 7 times along it | Each call made one face; 6 faces became 14, still one closed solid of 18 m³. All 8 outlines were then pushed through with `offset`: 8 of 8 accepted, 38 faces, 15.6 m³ as expected |
| An outline of three lines and an arc, once | One face made |
| The same arched outline drawn at 3 places and pushed through | 3 of 3 accepted, one closed solid of 18 faces |
| A circle on the wall, with `hostFaceId` | One face made, the solid stays closed |
| The same circle without `hostFaceId` | Two faces in a separate open sheet: the wall was not divided |
| A window frame: a face with a hole, outer outline first, then the hole | One face per outline, closed |
| Two loose faces that share an edge, copied into empty space | Two faces in one sheet |
| All six faces of a 4 by 3 by 3 m box, copied 10 m away | Six faces, a second closed solid, 72 m³ in all |
| A pocket 0.1 m deep (five faces), copied 3 m along the wall | Six new faces, closed, but the volume did not change: the copy closed a cell and did not cut the wall |

### 2. Copying a whole closed solid with `unite`

The model was cloned, the clone shifted with `move`, and united with `unite(model, { other }, { exactOnly: true })`. The solid is a 4 by 3 by 3 m box.

| Where the copy lands | Result | Faces of the original that kept their id |
| --- | --- | --- |
| 10 m away | Two closed solids, 72 m³ | 6 of 6 |
| Overlapping by 2 by 2 by 3 m | One closed solid, 60 m³ | 6 of 6 |
| Touching, face to face | One closed solid, 72 m³ | 5 of 6 |
| 10 m away, with an open sheet elsewhere in the model | Two closed solids and the sheet | 7 of 7 |

`unite` with a flat sheet as the other operand, lying on the wall or in space, was refused with `exact-refused`.

### 3. What one copied outline costs in a larger model

Eight window outlines were drawn on the wall in a model that also holds other boxes. Then one more box was united.

| Faces in the model | One outline, median and worst of 8 | `unite` of one separate box | `clone()` |
| --- | --- | --- | --- |
| 20 | 39 and 65 ms | 47 ms | 1 ms |
| 620 | 63 and 119 ms | 434 ms | 17 ms |
| 2,420 | 100 and 117 ms | 530 ms | 50 ms |

A model loaded from a save, given 60 outlines, undid 50 of them.

### 4. Cutting, filling and recutting

Route A cuts with a separate solid: `subtract(wall, { other: cutter }, { exactOnly: true })`. The piece removed is `intersect` of a clone of the wall with the cutter, and `unite` puts it back.
Route B needs no cutter: the outline is drawn on the wall face and pushed through; to fill, a solid is built from the same outline and the wall's present thickness, united, and any seam between coplanar faces erased.

| Case | Route | After the cut | After the fill |
| --- | --- | --- | --- |
| Square window | A | 10 faces, 17.7 m³ | 6 faces, 18 m³; all six wall faces kept their id |
| Round window | A | 7 faces, 17.764 m³ | 6 faces, 18 m³, after erasing two seam edges; all six wall faces kept their id |
| Square window, then cut again 4 m along | B | 10 faces, 17.7 m³ | 6 faces, 18 m³; the second cut gave 10 faces, 17.7 m³ |
| Door 1 by 2.1 m standing on the floor edge | B | 10 faces, 17.37 m³ | 6 faces, 18 m³ |
| Window, then the wall's back face pushed out by 0.2 m | B | 10 faces, 29.5 m³ | 6 faces, 30 m³, with a piece 0.5 m deep |
| A five-sided outline that is not symmetric, and its mirror image | B | 16 faces, 17.46 m³ | Not tried |

A cutter that misses the wall gives `ok` with nothing created and no notice.
Two overlapping cuts were accepted by `subtract`: 14 faces, closed.

Many cuts in one wall by route A, on a wall of `2n + 2` m:

| Cuts | One by one | Cutters joined first, then one cut |
| --- | --- | --- |
| 8 | 406 ms | 88 and 184 ms |
| 20 | 1,022 ms | 253 and 358 ms |
| 50 | 3,509 ms | 1,149 and 974 ms |

Reading: an outline or a whole solid can be copied and stay loose with public verbs, one kernel step per outline.
A cut and its fill return a flat wall to its six faces and its volume, also after the wall changed thickness, and the outline route works for a mirrored outline without a mirror verb.
A recess is not copied by copying its faces.
Limits: Node only; one straight wall with flat faces; no paint, no curved wall, no wall that meets another; one run of each script, so times are indicative.

## D017: a section cut from plain records, the kernel's own cut, and a filled look while the plane moves

Method: Node 22 and headless Chromium with software rendering (SwiftShader), kernel 0.2.0 and three.js 0.181.2 as the application ships them, on the review machine (4 cores).
Scripts: `slice.mjs` (the cut), `shapes.mjs`, `agree.mjs`, `more.mjs`, `scale.mjs` and `moving.mjs` in the review's working folder for D017.

The cut works on plain records in the shape of D003's read model: a face's edges, normal, body and display triangles, and an edge's display points.
On a flat face it finds where the face's edges pass through the plane, sorts those points along the line and joins them in pairs.
On a curved face it follows the plane through the display triangles, whose corners are joined once per face, and moves both ends onto the crossings of the face's edges.
The pieces are chained into closed outlines, one set per solid, with the solid on the left.
A point within 1e-6 m of the plane counts as on it, and is kept.
The kernel's cut subtracts, from a clone, a box of 120 by 120 by 60 m that covers the removed side. The areas of the faces in the plane are then added up.

### 1. Agreement with the kernel

`node agree.mjs`: seven shapes and six planes (three level, two upright, one tilted); 31 pairs meet.

| Shape | Faces | Difference in area from the kernel's cut |
| --- | --- | --- |
| The sample's walls with their six openings | 33 | At most 2e-15 of the area |
| The sample's gable roof | 7 | At most 5e-16 |
| Slab with a round hole | 7 | At most 0.05% |
| Cylinder | 3 | 0.13%; 0.58% in one upright plane |
| Ring, truncated cone | 16 each | 0.05% to 0.14% |
| Torus | 16 | 0.25% to 0.37% |

No outline stayed open. The kernel answered from its exact engine in all 31.
On the torus, triangle corners and edge points lay up to 2.3 mm apart, so the ends are joined within 5 mm. On the other shapes they met.

`node more.mjs`: 2,000 random planes through five of the shapes (400 each) left no outline open and gave no negative area.
A plane on the bottom face of a box with the box on its removed side gives that face as the cut (4 m² of 4). A plane on the top face, with the box on its kept side, gives none.
A box with one side erased gives open lines and no closed outline.

### 2. Time

`node scale.mjs`: eight definitions of 99 faces (12 boxes and 9 cylinders), built by the kernel and placed as 200 definitions, turned at random about Z. Medians of 9 runs, in Node, cutting and triangulating together.
"Shared": copies for which the plane is the same in the definition's own frame are cut once.

| Case | Placements crossed | No cut shared | Shared |
| --- | --- | --- | --- |
| House, plan of one of four levels | 500 | 357 ms | 42 ms (50 cuts) |
| House, every placement crossed | 2,000 | 1,322 ms | 180 ms (200 cuts) |
| House, upright plane through the middle | 43 | 8 ms | 11 ms |
| Building, plan of one of eight levels | 2,500 | 1,631 ms | Not representative: only 25 different cuts |
| One definition of 2,400 faces, all 400 boxes cut | 1 | 6 ms | |

| The kernel's cut, with `exactOnly`, level plane | Time |
| --- | --- |
| One box (median of 12) | 26 ms |
| 99 faces, 21 solids | 414 ms |
| 600 faces, 100 solids | 1.7 s |
| 2,400 faces, 400 solids | 16.6 s |

At the House plan's 500 crossed placements the kernel's cut would take about 21 s with 50 different cuts and 3.5 minutes with none shared (calculated).

### 3. A filled look without computing the cut

`node moving.mjs`: the sample building in a page, with the plane as a clipping plane. Two pictures of each view are compared: back faces drawn flat in the fill color, and the computed fill.
Three planes (level at 1.2 m, upright at y = 1.8 m, skewed), twelve views each from the removed side, 1,000 by 640 px, edges off.

| Plane | Cut area | Computing and building the fill in the page | Fill pixels that differ |
| --- | --- | --- | --- |
| Level, 1.2 m | 1.574 m² | 2.6 ms | 0.32% |
| Upright, y = 1.8 m | 8.364 m² | 0.9 ms | 1.68% |
| Skewed | 5.231 m² | 7.0 ms | 1.54% |

8.364 m² is the sum of the three areas in the FEAT report's section of the same plane.

Limits: Node and software rendering only; two overlapping solids, a real graphics processor, nested placements and shapes with spline surfaces were not tried.

### 4. Shapes drawn on a cut surface, and loose lines (added when the design was checked)

`node inside.mjs` and `node inside2.mjs` in the review's working folder for the check of D017: a box of 4 by 3 by 3 m, with shapes drawn in the plane y = 1 through its inside, in the same model.

| Drawn as loose geometry | The box after drawing | After pushing the new face by 0.5 m |
| --- | --- | --- |
| Rectangle wholly inside | Closed | Closed, with a second solid inside it |
| Rectangle standing on the bottom face | Closed | Closed |
| Rectangle half outside | Closed | One body, open |
| Rectangle over the whole cut | Closed, with a dividing face | Volume 40 m³ in place of 36 |
| Line whose ends lie inside two faces | Closed | |
| Line whose ends lie on two edges, or on two corners | All six faces kept, but `bodies()` reports it open | |

A loose line that only touches a corner of a box from outside also makes `bodies()` report the box open.

| Model given to `subtract` with `exactOnly` | Answer |
| --- | --- |
| A closed box and an open box | Cut |
| A closed box and an upright sheet | Cut |
| A closed box and a loose line apart from it | `exact-refused` |
| The same after erasing the line from the clone | Cut |

`viewDrawing` accepts a model that holds one loose line alone.

At the Building plan's 2,500 crossed placements the kernel's cut would take up to 17 minutes with no cut shared (calculated: 2,500 times 0.414 s).

## D018: which faces have a source to take paint from, and handing colors to the STEP writer

Method: Node 22, kernel and kernel-step 0.2.0 as installed in the application's `node_modules`, loaded with `loadKernel({ writer: 'abcdefghijkl' })`.
Script: `probe.mjs` in the review's working folder for D018, run once with `node probe.mjs`.

### 1. Sources reported for new faces

`became.faces` was read from each verb's result. A `made` line has an empty `from`.

| Edit | Faces | What the lines say |
| --- | --- | --- |
| A lone 4 by 3 m rectangle pushed 2 m with `offset({ mode: 'push' })` | 6 | The rectangle keeps its id. The five new faces are `made`, with no source |
| The top of that box pushed 1 m further | 6 | All `kept` |
| A 1 by 1 m outline drawn on one wall | 7 | The wall is `kept`; the outline's face is `split` from it |
| That outline pushed 0.5 m inward | 11 | The four new side faces are `made`, with no source |
| A 1 by 1 m square swept along two runs of 4 m with `sweep` | 10 | The profile is `removed`. All ten faces are `made`, with no source |

Reading: a rule that carries paint only from a reported source leaves these new faces without any.

### 2. Colors written into a copy of the saved records

A model was saved with `saveModel`, `color` was set on each entry of `mesh.faces` in the copy, `{ format, formatVersion, mesh }` was loaded with `loadModel`, and the loaded model was given to `writeStep`.

| Model | Result |
| --- | --- |
| One box | 6 `STYLED_ITEM` lines in the STEP text, and no line that states transparency. The faces of the original model still had no color |
| 400 boxes, 2,400 faces, five runs | Save and copy 21.6 to 27.1 ms, load 36.2 to 67.0 ms, `writeStep` 52 to 85 ms, 2,400 faces colored |

### 3. The same colors in the other kernel outputs

A second script, `probe.mjs` and `pdf.mjs` in the checking folder for D018, run once each with `node`.

| Case | Result |
| --- | --- |
| A red and a blue copy of one box, given to one `writeStep` call with two matrices | 12 `STYLED_ITEM` lines, one red and one blue color |
| A cylinder of 3 faces, colored the same way | 3 `STYLED_ITEM` lines |
| One red box given to `paperModel`, then `paperPdf` | 6 red fills in the PDF text; none for the uncolored box |
| Two boxes given to `viewDrawing` with `faceColors` | Style `diagrammatic`: one red and one blue fill. Style `technical`: no face color |

Limits: one cylinder, otherwise flat faces; Node only; no file was opened in another program.

## D019: where a dimension's points go after an edit, and what areas and volumes cost

Method: Node 22, kernel 0.2.0 as installed in the application's `node_modules`, loaded with `loadKernel({ writer })`.
Scripts: `anchors.mjs`, `window.mjs` and `quantities.mjs` in the review's working folder for D019, each run with `node <script>`.
Lengths are in meters.
A box is a rectangle drawn with `draw.rectangle` and pushed with `offset`.

### 1. Points on one box, and on one cylinder, after an edit

A 4 by 3 by 2 box. Corners were named by vertex id, a place on an edge by `edgePointAt(id, t)`, a face by its id and `projectToFace`.

| Edit | Asked | Result |
| --- | --- | --- |
| End wall pushed 1 | Distance between the two corner ids | 5, from 4 |
| `undo`, then `redo` | The same | 4, then 5 |
| End wall pushed 1 | Middle of the lengthened edge at t = 0.5 | (2.5, 0, 0), the new middle |
| Top pushed 1 | The point (1, 1, 2) of the top, dropped on the face with the same id | (1, 1, 3) |
| End face moved 0.5 with `transformEntities` | Distance between the corner ids | 4.5, from 4 |
| One corner moved 0.5 | The same | 5, from 4.5 |
| A union with a box that covers one corner | The same | The covered corner's id is gone; a corner outside the union keeps its id |
| A disc pushed 2, then its round wall pushed 0.5 | `edgeCurve` of the drawn rim | Same id, radius 1.5, same center |
| A line drawn across the front wall from the middle of its lower edge | The lower edge's id | It still names an edge, now the first half only, of length 2.5 from 5. The second half is reported as `split` from it |

Reading: an id that is still there does not mean that a place given as a fraction of it is still the place meant.

### 2. The corners of a window outline

A 1 by 1 outline on the 5 by 3 front wall of a box 3 deep.

| Push of the outline | Ids at the four corners |
| --- | --- |
| 0.5 deep, a recess | Unchanged |
| 3 deep, through the wall | All four old ids are gone. A new id stands at each of the same four points |
| Through, then the sill pushed up 0.2 | The new corner id moves to height 1.2 |

Reading: D010's measurement found no id lost when a window was cut by `subtract`. An outline that is pushed through the wall loses its own four corner ids.

### 3. Volumes and areas

| Case | Result |
| --- | --- |
| `massProperties()` of a 2 m cube and a loose 1 by 1 face | Volume 8, area 25, `closed` false; per shell 8 and `null` |
| A 4 m cube with a closed 2 m hollow inside | Volume 56: shells of 64 and -8. `bodies()` lists two closed bodies |
| Flat faces of a box and a cylinder in a sheared and stretched copy: `face.area` times the length of the cofactor matrix applied to the normal, against a clone stretched by `transformEntities` | Equal within 9e-16 of the value |
| The round wall of a cylinder in a copy stretched to twice its width, from `faceTriangles` moved by the matrix, against the stretched clone | 0.03% low at the default and at a deviation of 1 mm (142 triangles), 0.003% at 0.1 mm (446 triangles) |

Times are the median of seven runs.

| Work | Time |
| --- | --- |
| 400 boxes, 2,400 flat faces, in one model: `massProperties()` | 32 and 35 ms in two runs |
| The same, the area of every face from `face(id).area` | 13 to 14 ms |
| Volume and every face's area together | 37 and 38 ms |
| 67 boxes, 402 faces: volume and every face's area | 5 ms |
| Areas by material over 2,000 instances of 50 definitions with 6 materials each, from kept sums | 0.4 and 0.6 ms |

Limits: flat faces, but for the cylinder; one machine; no browser; no definition with many curved faces, where each needs a `massProperties` call of its own.

### 4. Points on a face that moves sideways or shrinks, and the center of a divided circle

Command: `node places.mjs` (in the review's working folder `check-D019`), run once, kernel 0.2.0.
The point is asked for with `projectToFace` on the kept face id, then tested with `classifyPointOnFace`.

| Edit | Result |
| --- | --- |
| A 4 by 3 by 2 box moved 10 sideways with `transformEntities`, point (1, 1, 2) of its top | The nearest point is still (1, 1, 2), now outside the face |
| The same box shortened from 4 to 1, point (3, 1, 2) of its top | (3, 1, 2), outside the face |
| A circle divided by a line across its middle | Both halves are arcs with the circle's center and radius; one keeps the old id |

Reading: `projectToFace` answers for the whole surface, not for the face inside its outline, so a point must be carried by the move or brought back onto the face.

## D020: depth in both projections, models far from the origin, and the sun's position

Method: Node 22 and headless Chromium with software rendering (SwiftShader), kernel 0.2.0 and three.js 0.181.2 as the application ships them.
Scripts: `depth.mjs`, `depth2.mjs`, `far.mjs`, `move.mjs` and `sun.mjs` in the review's working folder for D020.

### 1. Thin slabs and the depth range

`node depth.mjs` drew three slabs of 20 by 20 m, 10, 20 and 50 mm thick, each a white top over a blue underside, from above at a slant, in a 1,200 by 800 view cropped to the slabs.
A blue pixel is a wrong one. About 0.3% is the floor: the slabs have no side faces, so a sliver of the underside shows along one edge.

| Distance | Perspective, near plane 0.05 m (today) | Perspective, near plane at half the distance to the slabs | Parallel, range of 3 km around the slabs |
| --- | --- | --- | --- |
| 170 m | 21.5% | 0.29% | 0.27% |
| 300 m | 37.0% | 0.27% | 0.27% |
| 1,000 m | 47.9% | 0.28% | 0.27% |
| 6,200 m | 77.0% | 0.27% | 0.27% |

| Also tried | Result |
| --- | --- |
| Perspective with a near plane of 0.1 m, at 30, 60 and 100 m | 0.28%, 0.29%, 0.28% |
| Parallel with a range of 10.1 km | 0.27% |
| Perspective, near plane 0.05 m, `reversedDepthBuffer`, at the four distances | 0.27% to 0.29%. The extension `EXT_clip_control` was present |
| A 4 px line of the wide-line material under an orthographic camera | 4 px thick |

Limits: software rendering only. A real graphics processor may store depth in another way, which matters most for the reversed buffer.

### 2. A wall far from the origin

`node far.mjs` built a wall of 6 by 0.2 by 3 m at distance D east and north, drew a 1 m window on it and pushed it through, then subtracted a cylinder of 0.4 m radius.

| D | Window and round hole | Error in volume, m³ | Largest error of a displayed corner | Single-precision step at D |
| --- | --- | --- | --- | --- |
| 0 | Both made | 7e-15 | 0 mm | |
| 1 km | Both made | 5e-13 | 0.01 mm | 0.06 mm |
| 10 km | Both made | 8e-12 | 0.2 mm | 1.0 mm |
| 100 km | Both made | 8e-11 | 3.1 mm | 7.8 mm |
| 1,000 km | Both made | 5e-10 | 12.5 mm | 62.5 mm |
| 5,200 km | Both made | 4e-9 | Not meaningful: the two long sides fell on one coordinate (FEAT-16) | 500 mm |

Reading: the kernel is not the limit. Display is.

### 3. Moving a whole model back

The same script moved separate boxes in one model by 50 km and back with `transformEntities`, five times.

| Faces in the one model | Time per move | Face ids | Volume | Problems reported by `validate` |
| --- | --- | --- | --- | --- |
| 600 | 99 to 151 ms | All kept | Unchanged | 0 |
| 2,400 | 2.7 to 3.0 s | All kept | Unchanged | 0 |

### 4. The sun's position

`node sun.mjs <path to astronomy.js>` compared a function of about 15 lines (mean longitude, mean anomaly, equation of the center, sidereal time; no refraction) with `astronomy-engine` 2.1.19 (MIT), without refraction.

| Measure | Result |
| --- | --- |
| 100,000 random places and times from 1950 to 2100 | Largest angle between the two directions: 0.015° |
| Time per call | 0.0002 ms |
| Clock time to universal time through `Intl.DateTimeFormat` in Node, for Paris in June and December, New York and Kolkata in June, and Paris in the skipped hour of 29 March 2026 | All five as expected; the skipped hour gave the following hour |
| The public-domain table `zone1970.tab` (release of 2025), as name, latitude and longitude | 312 rows, 10.3 kB as JSON, 3.6 kB with brotli |

### 5. Checked again in review: `move`, and a near plane held by the ground

`node move.mjs` moved the boxes of section 3 by 50 km and back, five times, with the verb `move`, which moves a whole model.

| Faces in the one model | Time per move | Face and edge ids | Volume | Problems reported by `validate` |
| --- | --- | --- | --- | --- |
| 600 | 47 to 67 ms | All kept | Unchanged | 0 |
| 2,400 | 171 to 254 ms | All kept | Unchanged | 0 |
| 600, moved by 5,200 km | 30 to 36 ms | All kept | Unchanged | 0 |
| A wall with a round hole, moved once | Not timed | All kept | Within 1e-14 m³ | 0 |

`move` is therefore about 15 times faster than `transformEntities` at 2,400 faces.

`node depth2.mjs` repeated section 1 with the near plane at half of the nearer of two distances: from the eye to the slabs, and from the eye down to the ground.

| Distance | 170 m | 300 m | 1,000 m | 6,200 m |
| --- | --- | --- | --- | --- |
| Wrong pixels | 0.29% | 0.27% | 0.28% | 0.27% |

Reading: the ground's distance can be part of the rule without bringing the flicker back.
Without it, a person standing 100 m from a model would lose the ground in front of them.

## D021: hidden-line drawings of large models, outlines, true size, and text in a PDF

Machine and method: the review's 4-core Linux container, shared with other work, Node 22, kernel and `kernel-dxf` 0.2.0 as published.
Scripts are in the review's working folder for D021: `draw.mjs`, `facts.mjs`, `soft.mjs`, `mirror.mjs`, `outline.mjs` and `pdf.mjs`.
Each case was run once; read the times as orders of magnitude.

### 1. Time and memory of `viewDrawing`

Command: `node --max-old-space-size=8000 draw.mjs <view> <most bodies> <bodies>`; the last case with 11,000.
One model of five separate boxes (30 faces) was placed on a grid, 20 or more to a row, four rows deep, with each further row above the last, and drawn at 1:100 on an A1 page in the style `technical` without widened line ends.

| Placed faces | Front | Top | At an angle | Lines, at an angle |
| --- | --- | --- | --- | --- |
| 600 | 0.13 s | 0.07 s | 0.22 s | 900 |
| 2,400 | 0.18 s | 0.12 s | 0.82 s | 3,160 |
| 6,000 | 0.35 s | 0.27 s | 2.5 s | 6,428 |
| 12,000 | 0.70 s | 0.43 s | 5.4 s | 10,950 |
| 24,000 | 1.6 s | Not run | 12.3 s | 18,757 |
| 60,000 | 4.3 s, 0.46 GB | 2.8 s | 37 s, 3.0 GB | 40,477 |
| 201,000 | 23 s, 1.3 GB | 10 s, 1.1 GB | 170 s, 7.2 GB | 116,162 |

Memory is the process's resident size when the call and both writers had returned.
At 201,000 placed faces the front view was 2.0 MB as SVG or PDF.
Limits: plain boxes; no curved faces; Node only.

### 2. The same view at full size and at 1:100

Command: `node facts.mjs`.
Two boxes and a cylinder were drawn with `scale: 10` on A3, and with `scale: 1000` and `deviation: 5` on a page 100 times as large, from the front, from the top and at an angle.
Line counts by layer and curve were equal, and every line of the first lay within 0.001 mm of one of the second after dividing by 100.
Front view: 130 by 50 mm, and 13,000 by 5,000 mm.
`writeDxf` of the full-size drawing read back in millimeters with 12 lines (front), and 8 lines and 1 ellipse (top: the circle).

### 3. What the kernel's writers do with text

One page with the text `Élévation sud “A” 1:100 Ωж` and the title `Maison Lévêque`:

| Writer | Result |
| --- | --- |
| `paperPagesPdf` | `?l?vation sud ?A? 1:100 ??`, title `Maison L?v?que`; the font is named, not embedded |
| `paperPageSvg` | The text as given |
| `writeDxf` | Accepted; the ledger names no lost character |

A view's lines carry `layer`, `points` and sometimes `curve`: no edge, body or face.

### 4. Finding outlines

Command: `node soft.mjs`, `node mirror.mjs`, `node outline.mjs`.
A model was saved, `isSoft` was set on every half-edge of the copy, and the copy was loaded and drawn.
The drawing then held only the layer `silhouette`: the lines beyond which the surface turns away.

| Case | Lines drawn | Of these on an outline | Partly |
| --- | --- | --- | --- |
| Box and cylinder, front | 8 | 8 | 0 |
| The same, top | 5 | 5 | 0 |
| The same, at an angle | 13 | 9 | 1: the cylinder's upper rim |

The three others are the box's inner edges.
A box with a recess behind a post was drawn with both weights and looked right by eye.
A mirrored and a stretched cylinder gave the same counts as a plain one, for all lines and for outlines.

| 12,000 placed faces | Front | At an angle |
| --- | --- | --- |
| All lines, white faces with gray steps | 0.74 s | 5.7 s |
| All lines, no fills | 0.59 s | 4.5 s |
| Outlines, no fills | 1.2 s | 5.4 s |
| Outlines, with gray steps | 3.5 s | 35 s |

Reading: the second drawing costs about as much as the first, if it is made without fills.

### 5. A PDF writer of our own

Command: `node pdf.mjs`.
A script of 5.2 KB with no package wrote one page with two windows that cut off their lines, and two texts in French, Greek, Czech and Russian, with an embedded font cut down to the letters used: 31 KB of 411 KB before compression.
The file was 16 KB. `pdftotext` returned both texts as written, and `pdffonts` reported an embedded subset with a Unicode map.
Limits: one font from the machine; one reader.

### 6. An approximate flat-pattern piece

A twisted face made with `skin` gave a piece with `exact: false`, method `strips` and strain 0.0010 (0.1%).
Its page held only the piece's number and "Page 1 of 1": no scale and no mark.
In the same run `paperModel` laid out the 15 faces of section 2 as three parts on two A3 pages at 1:50, whose text also gave no scale.

### 7. The largest cases with less memory (added in the check of this design)

Command: `node --max-old-space-size=<MB> draw.mjs <view> 99999 <bodies>`, the script of section 1; one run each, on the same machine under load.

| Case | Heap held to 700 MB | Heap held to 1,500 MB |
| --- | --- | --- |
| 24,000 placed faces, at an angle | 15 s, 0.75 GB | 14 s, 0.9 GB |
| 39,000, at an angle | Out of memory | 25 s, 1.3 GB |
| 60,000, at an angle | Out of memory | 53 s, 1.6 GB |
| 201,000, front | Out of memory | 28 s, 1.2 GB |

Memory is the process's resident size.
Reading: much of the memory in section 1 was not needed, only not yet released.
Limits: Node only, not a browser's worker.

Command: `node coarse.mjs`.
A cylinder crossed by a box was drawn at full size and at an angle, with a deviation of 0.05, 0.5 and 5 mm.
The number of lines was the same, but the longest curve that is no arc had 408, 103 and 72 points: how smooth such a curve is depends on the deviation it is drawn with.

Command: `node torus.mjs`.
A circle face was revolved into a ring of 16 faces, all joined smoothly.
`viewDrawing` drew the seams between them as lines.
With every edge of a copy marked soft, as in section 4, only the outline was left.
All of its flat-pattern pieces came back with `exact: false` and method `gore`, with a strain of 0.0003 to 0.0004, so Revolve can already give approximate pieces.

### 8. Notes added to the kernel's flat-pattern pages (added on 1 January 2027)

Command: `node notes.mjs`, with kernel 0.2.1 as published.
`paperModel` laid out a box of 4 by 3 by 2.5 m on one A4 page at 1:100.
Its pages are plain data: `index`, `width`, `height`, `lines`, `texts`, `fills` and `regions`.
Two texts were added to the page before the kernel's own writers printed it.

| Added text | In the PDF of `paperPdf` | In the SVG of `paperPageSvg` |
| --- | --- | --- |
| `Scale 1:100. Piece 3 is approximate, stretched 0.1%` | As written | As written |
| `Élévation, Łódź` | `?l?vation, ??d?` | As written |

Reading: a scale and a mark for approximate pieces can be added without a PDF module of our own. Names with other letters need one.
Limits: one box, one page; the PDF was read as text, not printed.

## D022: one panel built three ways, today's bars at four window sizes, and changing a circle's radius

Machine: the review's 4-core Linux container. Headless Chromium 159.0.8154.112 driven by Playwright; Node 22.24; kernel 0.2.0.
Scripts are in the review's working folder for D022.

### 1. One panel built three ways

Command: `node run.mjs`, run twice.
Each version draws the same panel: a text field, six rows of facts, and a list of 2,000 buttons, the House model's instances.
"Own helper" is 26 lines of plain functions over the browser's elements: make an element, set its properties, keep a list by key.
The others use lit-html 3.3.3 and Preact 11.3.0, called through `h`, with no JSX.
Each was bundled and minified with esbuild 0.28.2, and the size covers helper or library plus panel.
Times are milliseconds with layout, medians of 9 runs; where the two runs differ, both are given.

| | Own helper | lit-html | Preact |
| --- | --- | --- | --- |
| Bytes, minified, and after gzip | 1,245 and 770 | 9,984 and 4,408 | 11,432 and 5,002 |
| First drawing of the panel | 15.4, 15.5 | 19.4, 20.4 | 16.0, 16.5 |
| Another row selected | 1.0, 1.0 | 0.6, 0.7 | 1.2, 1.3 |
| Focus stays on a row while rows before it are removed | Yes | Yes | Yes |
| Focus, half-typed text and caret stay while the panel updates | Yes | Yes | Yes |
| Runs under a policy with `script-src 'self'` and `style-src 'self'` only | Yes | Yes | Yes |
| Runs with `require-trusted-types-for 'script'` and `trusted-types 'none'` added | Yes | No: it creates a policy as it loads, which is refused | Yes |

`class X extends HTMLElement {}` evaluated in Node 22: "HTMLElement is not defined".

Reading: all three keep focus and are fast enough, so neither speed nor focus decides.
Limits: one small panel, no nested or conditional parts beyond a list, Chromium only.

### 2. What the platform offers for overlays and focus

Command: `node run.mjs`, the same runs.

| Check | Result |
| --- | --- |
| `<dialog>` with `showModal`, `popover`, `inert`, container queries, CSS anchor positioning, `requestIdleCallback` | Present |
| `event.detail` of a click made by pointer, Enter, Space | 1, 0, 0 |
| Focus on opening a modal dialog from a focused button with Enter | Moves inside |
| Focus after Escape | Returns to the button |
| A `popover` opened from a focused button, focus moved to its item, then Escape | Closed; focus returns to the button |

Limits: headless Chromium only.

### 3. Today's bars at four window sizes

Command: `node bars.mjs`, run once: the application at the reviewed commit, started with `?sample`.
680 by 430 is a 1360 by 860 window at 200 percent zoom, and 320 by 256 a 1280 by 1024 window at 400 percent.

| Window | Viewport | Top bar needs, has | Tool palette needs, has (height) | Push/Pull hint needs, has |
| --- | --- | --- | --- | --- |
| 1360 × 860 | 1032 × 788 | fits | fits | 1,060, 1,110 (no message shown) |
| 1024 × 700 | 696 × 628 | 1,236, 1,024 | fits | 1,060, 774 |
| 680 × 430 | 588 × 358 | 1,236, 680 | 408, 358 | 1,060, 440 |
| 320 × 256 | 228 × 184 | 1,236, 320 | 408, 184 | 1,060, 80 |

The hint font averages 5.81 px a character, measured on a 104-character sentence of the Push/Pull hint.
So 80 characters need about 465 px and 200 characters about 1,160 px.

### 4. Changing the radius of a circle with public verbs

Command: `node radius.mjs`, run once in Node. Radius 1 is changed to 1.5; `validate` found no problem in any result.

| Case | Verb | Result |
| --- | --- | --- |
| A free disc | `transformEntities` on its face, scaled in its plane about the center | Radius 1.5, area 7.0686, as expected |
| A disc drawn on a flat face | The same | Radius 1.5; the total area is unchanged at 24 |
| A cylinder | `offset`, mode `push`, on its round wall by 0.5 | Both rims 1.5, volume 14.1372, as expected |
| A round hole through a slab | `offset`, mode `push`, on its wall by -0.5 | Both rims 1.5, volume 16.9314, as expected |
| One rim of a cylinder | `transformEntities` on the rim | Accepted, but the solid becomes a cone |

Limits: one round shape per model. Arcs, circles that bound two curved walls, and larger models were not tried.

## D023: how often a finger that lands a little off still takes the intended point

Machine: the review's 4-core Linux container. Headless Chromium driven by Playwright; Node 22.24; kernel 0.2.0.
Script `reach.mjs`, in the review's working folder for D023.
No touch screen, trackpad or pen was available: this is geometry, not a trial with people.

### 1. Snap reach and screen size

Command: `node reach.mjs`.
The sample building was shown alone in the window, Iso view, fitted, at three window sizes.
The targets are its endpoints and midpoints that the application's own `infer` offers when the pointer is exactly on them.
For each target, 200 taps were drawn at random, spread evenly over a disc of 16 px around it (assumption: a finger's error).
Each tap then takes a point by today's rule: within reach, endpoints before midpoints, then the nearest.
"Enlarged" repeats this with all distances on screen three times larger, as after zooming in.
Each cell gives the intended point, another point, no point, in percent.

| Window | Targets | Reach 11 px (today) | Reach 16 px | Reach 22 px | Reach 33 px | Reach 22 px, enlarged 3 times |
| --- | --- | --- | --- | --- | --- | --- |
| 1360 × 860 | 27 | 45, 9, 46 | 90, 10, 0 | 88, 12, 0 | 75, 25, 0 | 100, 0, 0 |
| 820 × 1180, a tablet | 32 | 45, 7, 48 | 91, 9, 0 | 89, 11, 0 | 75, 25, 0 | 100, 0, 0 |
| 390 × 844, a phone | 33 | 37, 34, 29 | 60, 40, 0 | 51, 49, 0 | 42, 58, 0 | 92, 8, 0 |

Share of targets with another target closer than 22 px: 37%, 31% and 79%.
With an error of 8 px instead of 16, a reach of 22 px took the intended point in 98%, 98% and 53% of taps.

Reading: today's reach misses about half of such taps. Twice the reach nearly doubles the right ones on a tablet; three times the reach takes the wrong point more often. On a phone no reach is enough, so the user must see the point before it is taken, or zoom in.
Limits: one small model, one view, an assumed error, no snaps other than endpoints and midpoints.

### 2. What browsers report for a pinch on a trackpad

Read, not measured.

- Chromium's source (`components/input/touchpad_pinch_event_queue.cc`, main branch) turns a pinch into a wheel event marked as Ctrl, with a delta of 100 times the natural logarithm of the scale. A page gets the scale back as `exp(-delta / 100)`.
- Today's `wheel` handler uses `exp(delta * 0.0016)`, so a pinch zooms 6.25 times less, in the exponent, than the fingers spread.
- The browser compatibility data of MDN (`@mdn/browser-compat-data` 8.1.14): `gesturestart` and `gesturechange`, which carry a scale, exist only in Safari and are not standard. `inputmode` and `touch-action: none` exist in every browser of owner decision 6. The `contextmenu` event and the file picker interface are missing in Safari on iOS.
- MDN on `UIEvent.detail`: `mousedown` and `click` carry the click count; other events, pointer events among them, carry zero.
- three.js 0.181.2, `OrbitControls`: by default one finger rotates, two zoom and pan. It tells a pinch from Ctrl with a wheel by watching the Control key.

## D024: lighting, contour lines, two-tone highlights and axis colors

Method: the published packages of the reviewed commit (kernel 0.2.0, three.js 0.181.2), in headless Chromium with software rendering, and Node 22 for the calculations.
The scripts are in the review's working folder for D024.
Contrast is the ratio of WCAG 2.
Color distance is the distance in CIE Lab (1976) after the simulation of Machado and others (2009) at full severity, the method of finding A11Y-9; it reproduces that finding's 23.7 and 20.9 for today's red and green.

### 1. Three lights

Commands: `node light2.mjs` calculates, and `node proto.mjs` renders a white box and reads its pixels; `node light.mjs` calculates the trial of VIS-1.
Light values are shares of full white, before three.js multiplies by pi.
The gray levels read from the rendered box equal the calculated ones.

| Lights | Top | South | East | North | West | Adjacent walls, lowest | Brightest face in any direction |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fill 0.54 from above and 0.24 from below, sun 0.45 from (-0.3, -0.75, 1), back light 0.11 from (1, 0, 0) | 242 | 211 | 188 | 168 | 187 | 1.23:1, north and west | 0.96, not clipped |
| The trial of VIS-1: fill 0.68 and 0.49, sun 0.40, no back light | 255 | 229 | 202 | 202 | 221 | 1.00:1, east and north | 1.07, clipped |

With the first set, the sun was also stepped through the sky every 5 degrees of height and 15 degrees of direction, the back light turning with it.
The brightest face in any direction never went above 1.000, so nothing clips.

### 2. Contour lines

A line is drawn as a contour when the third corners of the two triangles beside it lie on the same side of it on screen.
Command: `node proto.mjs`, run three times, with a box and a cylinder.

- One draw call drew every edge and outline of the model; the test needs no second pass.
- Across the cylinder's middle, dark lines were found only at its two sides, not at its seam: in perspective, in parallel projection, and under a mirrored and a stretched matrix.

Command: `node adj2.mjs`: does each drawn segment share its two end points with a triangle on each side?

| Model | Faces | Segments | Without two triangles, points rounded to 0.001 mm | Rounded to 0.1 mm |
| --- | --- | --- | --- | --- |
| Cylinder | 3 | 143 | 24, all curved | 0 |
| Cylinder, and a slab with a round hole | 10 | 298 | 80, all curved | 0 |
| Sample building, root and five groups | 6 to 33 | 12 to 96 | 0 | 0 |

Command: `node cost.mjs`: finding the two triangles for every edge of a synthetic definition of 2,400 flat faces (4,800 triangles) took 11 ms the first time and 4 ms as the median of nine runs.

### 3. Two-tone marks

Command: `node tokens.mjs` and a check of the hover pair.
For a mark made of two colors whose contrast with each other is C, the better of the two always has at least the square root of C against any third color.

| Mark | Colors | C | Lowest found over 5,832 surface colors |
| --- | --- | --- | --- |
| Selected | `#0b3ba8` and white | 9.52 | 3.09 |
| In progress | `#6a1b9a` and white | 9.39 | 3.06 |
| Danger | `#8f1010` and white | 9.34 | 3.06 |
| Hover | `#ffae6b` and `#1c1c21` | 9.31 | 3.05, by the square root |

### 4. Axis colors

| Set, red, green, blue | On the ground color | Red and green: normal, protan, deutan | Lowest of all pairs, protan and deutan | Green and blue, tritan |
| --- | --- | --- | --- | --- |
| Today, `#d92d20`, `#2e9e44`, `#2b6fdb` | 3.6, 2.6, 3.5 (VIS-15) | 116, 24, 21 | 21 | Not computed |
| Light, `#e0230f`, `#007f68`, `#2f6bb0` on `#dcdfd6` | 3.5, 3.7, 4.0 | 117, 37, 58 | 37 | 12 |
| Dark, `#ff4d3d`, `#7ff0c4`, `#4f9bff` on `#2b2c28` | 4.3, 10.2, 5.0 | 118, 44, 51 | 44 | 26 |

Limits: software rendering in one engine, one shape at a time, no real display. Instanced definitions, clipping, large models and frame times were not tried.

## D025: descriptions of faces and edges, plural rules, regional dates, forced colors

Method: the application at the reviewed commit, with its production headers, in headless Chromium with software rendering; Node 22 for the language functions.
The scripts are in the review's working folder for D025. Each ran once; none measures time.

### 1. Which facts tell the parts of a model apart

Command: `node labels2.mjs`.
For every face of the sample building: the direction it faces, the size of the box around its corners, and the middle of that box, rounded to a millimeter.
A face counts as told apart when no other face of the same definition has the same facts.

| Definition | Faces | By direction | Direction and size | Direction, size and middle |
| --- | --- | --- | --- | --- |
| Root | 33 | 0 | 14 | 33 |
| Roof | 7 | 5 | 5 | 7 |
| Floor, porch deck, post, porch roof | 6 each | 6 each | 6 each | 6 each |

Edges, by direction and length: 0 of 159 in the six definitions. With the middle added: 159 of 159.
The sample has no curved face, and nothing larger was tried.

### 2. Plural forms

Command: `node intl.mjs`, with `Intl.PluralRules` for en, de, fr, es, it, pt, nl, sv, pl, cs, ru, uk, tr, el, he, ar, hi, ja, zh and ko.

- The 20 languages have 1 to 6 plural categories, all of them keys of `Intl.LDMLPluralRule`.
- For whole numbers from 0 to 2,000, Arabic uses six, Polish, Czech, Russian, Ukrainian and Hebrew three, Japanese, Chinese and Korean one, and the other eleven two.
- French, Spanish, Italian, Portuguese and Czech list a further category, `many`, that no whole number up to 2,000 uses, and Polish, Russian and Ukrainian list `other`, which none uses either.

### 3. Dates by region

Same command: `Intl.DateTimeFormat` for 3 December 2026, 14:05.

| Locale | Month as a word | Digits only |
| --- | --- | --- |
| en-US | Dec 3, 2026, 2:05 PM | 12/3/26 |
| en-GB, en-DE, en-FR | 3 Dec 2026, 14:05 | 03/12/2026 |
| en-JP | Dec 3, 2026, 14:05 | 2026/12/03 |

A browser set to German commonly lists `de-DE` and then `en-US`.
Taking the first listed locale in the shown language gives `en-US`; taking the shown language with the region of the first listed locale gives `en-DE`.

### 4. Forced colors

Command: `node labels2.mjs`, second part, and `node labels.mjs`, last part, with Chromium's emulation.

- Two pictures of the 3D view without a change were identical. With forced colors on, 1,032 of 814,248 pixels differed, all in the top row of the picture. The drawn view itself did not change.
- With `background: SelectedItem` on the active tool and `forced-color-adjust: none` on the swatches, the active tool read `rgb(25, 103, 210)` against a transparent inactive one, and the swatches kept their own colors.

### Limits

Chromium only, emulated. No real screen reader, keyboard layout or high-contrast theme was used.

## D026: the walk-through's steps on today's sample, help keys, and the size of help pages

Machine: the review's 4-core Linux container. Headless Chromium driven by Playwright, software rendering; Node 22; kernel 0.2.0; the application at the reviewed commit, served with its response headers.
Scripts are in the review's working folder for D026.

### 1. Six steps of the walk-through, by real pointer and keyboard

Command: `node tour.mjs`, run once, started with `?sample`, window 1360 by 860.
The script did what each step tells the user to do and read the state after it. No page error occurred.

| Step | Input | What changed |
| --- | --- | --- |
| Turn the view | Right drag of 90 px | The camera's yaw went from 2.18 to 1.595 rad |
| Draw | `R`, two clicks on the ground, 6' by 6' beside the house | One more undo step; one open face added |
| Push | `P`, a click on the face, a click 60 px higher | One more undo step; a second closed solid |
| Exact size | `4'`, Enter | No new undo step: the push was replaced. Total volume 174.375 to 318.375 ft³, so the box holds 144 ft³, which is 6 × 6 × 4 |
| Enter a post | Space, a double-click on a porch post | The edit context became one of the four posts, which share a definition |
| Undo | Escape twice, `Ctrl+Z` | The box was a flat face again; one redo step |

Limits: one run, one window size, Chromium only, no person involved.

### 2. The keys `?` and F1

Command: the same script, with a listener on `keydown`.
Shift and the slash key arrived as `?`, and F1 as `F1`; both events could be canceled. A plain `/` still starts a typed value.
Limits: headless Chromium shows nothing of what a browser does with F1 itself.

### 3. Markdown to pages

Command: `node build.mjs`, run once, with `marked` 18.4.5 over the 74 Markdown files of this documentation set as drafted.

| Measure | Result |
| --- | --- |
| Time for all 74 files | 246 ms |
| Markdown in, HTML out | 1,466 kB, 1,836 kB |
| HTML after gzip | 602 kB, 8.1 kB a page on average |
| Raw HTML in a seeded text | All four pieces were reported as tokens of their own, so a build can refuse them |

Pictures of the sample at 1360 by 860: 129 kB for the whole window and 62 kB for the view alone, as PNG.

Registry data read for the choice of converter, on 31 December 2026:

| Package | Version | License | Newest release | Direct dependencies |
| --- | --- | --- | --- | --- |
| marked | 18.4.5 | MIT | 2026-12-29 | 0 |
| markdown-it | 15.3.0 | MIT | 2026-12-30 | 6 |
| micromark | 4.0.3 | MIT | 2026-09-26 | 18 |
| commonmark | 0.31.2 | BSD-2-Clause | 2024-09-19 | 3 |

Limits: the user guide does not exist yet, so its real sizes are unknown.

## D028: format readers in a worker that may fetch nothing, a PDF page as a picture, and what a STEP file of the House model costs

Machine and method: the review's 4-core Linux container, shared with other work, Node 22.24, headless Chromium driven by Playwright.
Scripts are in the review's working folder for D028: `mkpdf.mjs`, `pdfworker.js`, `readworker.js`, `run.mjs` and `stepsize.mjs`.
Each case was run once or twice; read the times as orders of magnitude.

### 1. Readers in a browser worker

Command: `node run.mjs`.
A local server sent the worker's script with `default-src 'none'; script-src 'self'`, and the page posted each file's bytes to it.
One script held the kernel with its STEP, STL, DXF and IFC packages, all 0.2.0: 3.97 MB minified, 1.02 MB in brotli.

| File | Result | Time in the worker |
| --- | --- | --- |
| Worker start, kernel loaded | Ready | 0.18 s |
| STEP assembly from the kernel's test files, 137 KB | 5 bodies, 18 placements | 0.31 s |
| DXF of 50,000 lines, 3.4 MB, made for this test | 50,000 entities | 0.19 s |
| DXF outline from the KB report | 5 entities | 2 ms |
| IFC file from the kernel's test files, 4.7 KB | Wall, window, column and slab; wall volume 1.98 m³ | 0.15 to 0.18 s |
| Binary STL from the KB report, `fit: false` | 1 body, 52.24 m³ | 0.05 to 0.06 s |

No policy violation and no failed request was reported.

### 2. A PDF page

The same page and policy, with `pdfjs-dist` 6.5.438 (Apache-2.0) bundled into one worker script: 1.66 MB minified, 0.42 MB in brotli.
Options: no code made from text, no WebAssembly, no font faces, a canvas factory on `OffscreenCanvas`.
The test file is one A1 page with 20,000 hairlines and 300 texts in a standard font that the file does not embed.

| Longer side | Picture | Read and draw | PNG |
| --- | --- | --- | --- |
| 4,096 px | 4,096 by 2,893 | 0.24 s | 5.2 MB in 0.1 s |
| 8,192 px | 8,192 by 5,787 | 0.25 to 0.30 s | 13.9 MB in 0.4 s |

The package reported that its standard font files were not provided; it expects to fetch them, and the worker may fetch nothing.
The page is given in points (2,384 by 1,684), so its paper size is known.
Limits: one made-up file; no scan, no embedded font, no JBIG2 or JPEG 2000 picture; Chromium only.

### 3. What a worker and Node lack

`typeof DOMParser` is `undefined` in the worker and in Node 22, and `typeof FileReader` is `undefined` in Node.
In three.js 0.181.2, `ColladaLoader.js` and `3MFLoader.js` call `new DOMParser()`, and `GLTFExporter.js` calls `new FileReader()`.

### 4. Kernel writers at the size of the House model

Command: `node --max-old-space-size=8000 stepsize.mjs <placements>`, once each, in Node.
One model of 16 separate boxes (96 faces) was given to `writeStep`, then to `writeStl`, once per placement, with a translation as its matrix.

| Placements | Placed faces | STEP | STL, binary | Heap used after both |
| --- | --- | --- | --- | --- |
| 20 | 1,920 | 1.8 MB, 0.07 s | 0.2 MB, 0.1 s | 52 MB |
| 200 | 19,200 | 19.4 MB, 0.4 s | 1.9 MB, 0.3 s | 217 MB |
| 2,000 | 192,000 | 205.8 MB, 5.7 s | 19.2 MB, 2.3 s | 1,887 MB |

Reading: STEP output grows with placed faces, about 1 KB of text and 10 KB of memory for each, because every placement is written in full.
Limits: plain boxes, one definition, no colors, Node only.

### 5. `writeStep` alone, added while the design was checked

Script: `t.mjs` in the working folder of the check; command `node --expose-gc --max-old-space-size=8000 t.mjs mem <placements>`, once each, in Node.
The same kind of model (16 boxes, 96 faces), written by `writeStep` only, so the memory is the STEP writer's own.

| Placements | Placed faces | STEP | Heap used when it returned | Process memory |
| --- | --- | --- | --- | --- |
| 1,000 | 96,000 | 101.6 MB, 3.5 s | 0.93 GB | 1.03 GB |
| 2,000 | 192,000 | 205.8 MB, 8.0 s | 1.66 GB | 1.81 GB |

A mirrored and a stretched box, each passed with its matrix, read back as one closed body.
`writeStl` accepted both, and wrote a lone open face as two triangles without saying that it is open.

## D029: whether script text can run in the browser cut off from stored work and the network, and what Node offers a script

Machine and method: the review's 4-core Linux container, shared with other work, Node 22.24, headless Chromium 159 driven by Playwright.
One local server sends the response headers under test, and a second one on another port stands for "another origin" and lists what reaches it.
The application and the kernel take no part, except in the last section: the page answers each call of the script with the arguments it received.
All commands were run with `NODE_OPTIONS` empty.

**The question.** The page's policy forbids making code from text, and a worker of the application's own origin can open every stored document.
The trial gives each run a hidden frame with `sandbox="allow-scripts"`, which has an origin of its own, and inside it one worker whose program is the script's text, started from a `blob:` address.
Nothing is evaluated from a string, and the script holds one message port.

### 1. Two ways to make the frame

`node d008.mjs` runs both under the exact policy of D008, with Trusted Types required, one named policy allowed, `X-Frame-Options: DENY` and `Cross-Origin-Opener-Policy: same-origin`.
A service worker holds every file of the page. "Offline" is after the server is closed and the page is reloaded.

| The frame is | The page's policy changes to | Online | Offline |
| --- | --- | --- | --- |
| A file with headers of its own | `frame-src 'self'` | Ran | **Did not run** |
| Text the page holds (`srcdoc`) | The hash of the frame's one inline script in `script-src`, and `worker-src 'self' blob:`; `frame-src 'none'` stays | Ran | Ran |
| Text the page holds | Nothing | Did not run | Did not run |

The first way also failed offline with the frame's files sent as `immutable` (`node offline.mjs cached`): a sandboxed frame's requests do not pass through the page's service worker.

`node tt-none.mjs`: when Trusted Types are required and no named policy is allowed, the page can neither set a frame's text nor start a worker.
Registering a service worker needs a named policy too.

### 2. What a script reached

`node probe.mjs` (first way), `node probe2.mjs` and `probe4.mjs` (second way) ran on a plain local address, and `node secure.mjs` (second way, D008's policy with Trusted Types) on an `https` address, as in production.
Not every script tries every route; a route tried by more than one gave the same answer each time.

| Tried from the script | Result |
| --- | --- |
| `self.origin` | `null`: an origin of its own |
| `new Function` | `EvalError`, as in the page |
| `import()` of a module made from its own text | Refused |
| `indexedDB.open` | `SecurityError` |
| `caches`, `localStorage`, `navigator.storage.getDirectory`, `navigator.locks`, `webkitRequestFileSystem` | Absent, or refused |
| `window`, `parent`, `document` | Absent |
| `fetch` to its own and to another origin, `fetch` with `keepalive`, `XMLHttpRequest`, `WebSocket`, `WebSocketStream`, `EventSource`, `importScripts`, `import()` of an address | Refused by the policy |
| `WebTransport`, `RTCPeerConnection`, `navigator.sendBeacon` | Absent |
| Moving to another address by `self.location` | Nothing happens |
| A further worker started by the script | Without Trusted Types it starts, and its `fetch` is refused. With them it cannot start. |
| Requests that arrived at either server during these | None |

### 3. Cost and stopping

Ranges over five rounds of `probe.mjs` and six of the second way.

| Measure | A file | Held text |
| --- | --- | --- |
| Start a run, answer, remove the frame, total | 21 to 45 ms | 15 to 40 ms |
| One call and its answer, mean of 2,000 in a row | 0.03 to 0.08 ms | 0.04 to 0.08 ms |
| `while (true) {}`: longest gap between the page's 5 ms timer ticks | 8 to 14 ms | 8 to 11 ms |
| Removing the frame while that loop runs | 0.5 to 6.3 ms | 0.7 to 3.7 ms |
| A syntax error on line 3 | Reported with line 3, column 11 | The same |
| An error thrown on line 2 | Its stack names line 2 | The same |
| A script that allocates without end, V8 heap lowered to 300 MB with `--js-flags` | The whole tab crashed | The whole tab crashed |

### 4. Node

`node facts.mjs`:

| Question | Result |
| --- | --- |
| Stop a worker thread in an endless loop | 2 to 12 ms |
| A worker thread with `maxOldGenerationSizeMb: 64` that allocates without end | Ended with `ERR_WORKER_OUT_OF_MEMORY` after 103 ms; the process went on |
| `node --permission`: reading a file outside the allowed paths | Refused |
| `node --permission`: an HTTP request | Sent and answered: the permission model does not cover the network |
| A `.ts` file of our own, run as written | Runs |
| A `.ts` file inside `node_modules` | Refused with `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` |
| `structuredClone` of a `Blob` | Works |

A flag `--max-old-space-size` in `NODE_OPTIONS` overrides a worker thread's own limit: with it set to 8 GB, the 64 MB limit did not hold.

On the package registry, in December 2026, the names `plumbline` and `plumbline-cli` were taken by other projects, and `plumbline-modeler` was free.

### 5. The kernel's `bounds` query on curved solids

Its declaration promises "curved edges' bulge included" and does not mention faces that bulge past their edges.
`node bounds.mjs` turned two profiles about the z axis with kernel 0.2.0.

| Solid | Faces | `bounds()` | True box |
| --- | --- | --- | --- |
| Half dome, radius 2 m | 8 | (−2, −2, 0) to (2, 2, 2) | The same |
| Barrel, 1 m at its ends and 1.5 m at its middle | 16 | (−1.5, −1.5, 0) to (1.5, 1.5, 2) | The same |

### Reading and limits

Under a strict policy, script text can run in Chromium out of reach of stored documents and the network, offline too, and can be stopped at once.
No browser setting was found that limits its memory.
Not run: Firefox, Safari, a real core behind the calls.
Times are therefore the cost of the boundary alone, and a frame's process placement can differ in a full browser.

## D031: the agent protocol, the line to an open tab, the size of answers, and trying a change

Method: Node 22.24.0 and headless Chromium 159.0.8154.112 driven by Playwright, on the review machine (4 cores).
Packages from the public registry in December 2026, installed without their install scripts: `@modelcontextprotocol/server` 2.6.0 and `@commonplace-technologies/kernel-mcp` 0.2.0.
The scripts are in the review's working folder for D031.

### 1. The protocol package

Commands: `node versions.mjs`, then `node client.mjs`, which sends lines by hand to a small server (`server.mjs`) with two tools listed from plain JSON Schemas.

| Question | `@modelcontextprotocol/server` 2.6.0 | The kernel's layer 0.2.0 (`protocol.ts`, read, not run) |
| --- | --- | --- |
| Revisions it speaks | 2024-10-07, 2024-11-05, 2025-03-26, 2025-06-18 and 2025-11-25 by the older opening, 2026-07-28 by the newer | 2024-11-05, 2025-03-26, 2025-06-18, 2025-11-25 |
| A tool listed from a JSON Schema | Listed unchanged | Needs a schema object of the library it uses |
| A call with a field the schema does not list | Refused before the tool runs: "data must NOT have additional properties" | The field is dropped silently (KB-7) |
| A cancel message | The running tool is told | Accepted, no effect (KB-10) |

One server answered both openings.
Registry facts: license Apache-2.0, Node 20 or later, needs `zod` 4, `@opentelemetry/api` 1.9 and its own `core` package.

### 2. The line between an open tab and a local program

Commands: `node tab.mjs` (page over HTTP) and `node tab-https.mjs` (page over HTTPS with a certificate made for the test).
The page carries the policy D008 proposes, with `connect-src 'self'`.
A worker's own response carries `connect-src http://127.0.0.1:<port>`.
The local program is Node's own HTTP server: one streaming answer carries the questions, and each answer comes back as a `POST`.
It checks the page's origin and a code.
"Counts as public" means Chromium's `--ip-address-space-overrides` flag, which makes it treat the page as if it came from the internet.

| Question | Result, the same over HTTP and HTTPS |
| --- | --- |
| The page itself contacts the local address | Refused by its policy |
| The worker contacts it | Works |
| The worker contacts a third address | Refused |
| A wrong code | Refused by the program (403) |
| Another site's page, with the right code | Refused by the program |
| The page counts as public, no permission given | Refused by the browser. In the full browser the permission went from "prompt" to "denied", so it asked, and the headless browser said no. |
| The page counts as public, permission given | Works |
| The program closes the line | The page is told |

Median of 15 questions, page over HTTPS: an answer of 1 KB took 2.4 to 2.6 ms, 100 KB 4.4 to 4.8 ms, 1 MB 20.9 to 21.5 ms. Over HTTP: 1.4 to 1.7, 2.8 to 3.0 and 14.9 to 15.1 ms.

### 3. Bytes per face in an answer

Command: `node sizes.mjs`, on the 64 faces of the sample building.

| Form | Bytes a face, mean | Faces in 16 KB |
| --- | --- | --- |
| D029's row as JSON: reference, direction, size, middle, neighbors, each neighbor a full reference with 20-character ids | 758 | 21 |
| One line of text with short names: `f1 Face, facing -Y, 4.877 m by 2.438 m, middle at …; beside f4 f9 …` | 105 | 156 |

### 4. Bytes per tool

Command: `node tools.mjs`, on ten tools drafted for this design with schema and advice (push, box, rectangle, transform, paint, erase, make component, outline, measure, health).
They take 381 to 1,575 bytes as JSON, 732 on average. Forty at that average take 28.6 KB.

### 5. Trying a change: on the live model and taken back, or on a copy

Command: `node trial.mjs`, with kernel 0.2.0 on boxes, all through public calls.

| Case | Run on the live model, then `undo` | Run on `Model.clone()` | Run on a saved and loaded copy |
| --- | --- | --- | --- |
| A push of 3 m was undone and waits for Redo; a trial push of 1 m runs; then Redo | Redo makes the trial's push: 2 m³ | Redo makes the first push: 4 m³, as it should | As the clone |
| A loaded box with a full history of 50 pushes; a trial of 3 pushes; then undo everything | 47 steps left, and the box ends 0.3 m too high | 50 steps left, and the box ends as loaded | Not run |

On the clone, the push gave the same volume and the same face ids as the real push that followed, at all three sizes.

| Faces | `clone` | Save and load | The push | The push on a fresh clone |
| --- | --- | --- | --- | --- |
| 60 | 1.1 ms | 2.1 ms | 8.2 ms | 12.0 ms |
| 600 | 6.8 ms | 15.7 ms | 45.9 ms | 71.4 ms |
| 2,400 | 27.5 ms | 61.9 ms | 133.9 ms | 253.4 ms |

Medians of 7. A trial of a push at 2,400 faces therefore takes about 281 ms, against 134 ms for the push.

### Limits

Not run: Firefox, Safari, a browser with a visible window, the deployed host, a real core behind the calls, and any agent program.
The ten tools are drafts, so their size is a guide for the limit and not a result.
Trials were run with one verb, on flat boxes.

## D032: merging two people's changes, and what a share link reveals

Method: Node 22 and headless Chromium 159.0.8154.112 driven by Playwright, on the review machine (4 cores), kernel 0.2.0.
Every merge used public kernel calls, on the stored form of D011: the kernel's records and its format date, without its edit list, save stamp or tolerances.
Both sides were made in one process, so their new ids never collide.
"In sequence" means one person's edits, then the other's, on one model.
Scripts are in the review's working folder for D032: `lib.mjs`, `lib-exchange.mjs`, `define.mjs` and the scripts named below.

### 1. `reconcile` on fifteen hand-made pairs

Command: `node merge.mjs`.
Models of 6 to 18 flat faces, one with a round recess.
"Edits run again" is the kernel's default and needs the edit list.
"Record by record" is the stored form.

| Two people's changes | Edits run again | Record by record | Then a pick for the whole region: mine, theirs |
| --- | --- | --- | --- |
| Two solids, one pushed each | Settled | Settled | |
| Each adds a separate box | Settled | Settled | |
| Top pushed; bottom pushed | Settled | Settled | |
| Top pushed; side pushed, with shared corners | Settled | Conflict | Both settle |
| Window in the front; round recess in the side | Settled | Settled | |
| Line across the top; window in the front | Settled | Settled | |
| Two windows in one wall, apart | Settled | Conflict | Neither settles (`invalid`) |
| Two windows in one wall, overlapping | Conflict | Conflict | Neither settles (`invalid`) |
| One face pushed 1 m and 0.5 m | Settled at 1.5 m | Conflict | Both settle |
| One face pushed 1 m by both | Settled at 2 m | Settled at 1 m | |
| Solid erased; its top pushed | Conflict | Conflict | Erasing settles; the other gives no model and names no conflict |
| Top lowered; line across it | Settled | Conflict | Mine does not settle, theirs does |
| Two lines across one top, apart | Settled | Conflict | Neither settles |
| Two lines across one top, crossing | Settled | Conflict | Neither settles |
| Solid moved; its top pushed | Settled | Conflict | Both settle |

Reading: running edits again adds two pushes of one face together and applies one identical push twice.
Record by record, 6 of 15 settled. In all 6 the volume was the wanted one, swapping the two sides gave equal records, and no id was new.
Of the 9 conflicts, a pick settles 3 either way, 2 one way and 4 not at all.

### 2. Random pairs, one edit a side: can a settled merge be wrong?

Command: `node random.mjs 250 <seed>` for seeds 7, 11 and 23.
Four solids, 30 flat faces.
Each side makes one push, window, line or box. 701 of 750 pairs could be drawn.

| Record merge | A face changed on both sides | No face changed on both sides |
| --- | --- | --- |
| Settled, equal in volume and area to the edits in sequence | 37 | 621 |
| Settled, but not equal | 4 | 2 |
| Conflict | 34 | 3 |

Reading: a settled merge can be wrong. In the four, one side pushed a face and the other drew a window in it: the window's corners stayed behind, 0.05 to 0.41 m off the face.
In the other two, solids or recesses from the two sides ran into each other.
`node known.mjs` rebuilds both kinds: `validate` reports no problem, a test of each corner against its face finds the first (0.5 m), and D009's crossing test finds the second (6 crossings).

`node shared.mjs`: with three solids of one height, two of them pushed by different people, `reconcile` reports a conflict on a surface record's `alias`, a field the kernel works out from the geometry. With two solids it does not.

### 3. Whole solids taken from one side

Command: `node random2.mjs 120 <seed>` for seeds 5 and 17.
Five flat solids, two edits a side. A solid is followed by the face ids it shares with the base.
It is taken from the other side by erasing it from this side's model, erasing everything else from the other's, and joining the two with `unite` and `exactOnly`.

Result: 476 of 480 answers held the expected volume, no problem and no new id. The kernel refused the other 4 (`exact-refused`). None was wrong.

### 4. The rule of this design

Command: `node random4.mjs 90 <seed> checks` for seeds 3, 41, 99 and 7.
Six solids, 39 faces, one with a round recess and one a cylinder. Two edits a side. 274 of 360 pairs could be drawn.
The rule: a solid changed by one side is taken whole from it. A solid changed by both goes through `reconcile` alone, and the answer counts only when the kernel settles it, `validate` finds nothing, every corner lies on its face's surface within 1e-6 m, and no face passes through another. Anything else is a question.

| Outcome | Pairs |
| --- | --- |
| No question, equal in volume and area to the edits in sequence, no new id | 241, of which 74 merged one solid record by record |
| No question, not equal | 0 |
| A question | 33 |

In all 33, both "mine" and "theirs" gave exactly the chosen solids, with their ids.
A third answer, "combined", was tried on 32: this side's solid, minus what the other side removed, plus what it added, by exact Booleans. 25 had the volume of the edits in sequence, 7 another, and none was refused.
With the two sides swapped (`node swap.mjs 90 <seed>` for seeds 3, 99 and 7), 212 of 213 pairs gave the same ids, volume, area and counts, and 208 of them equal records. In the last one the kernel refused to join the solids one way round.

An earlier rule, a question whenever a face changed on both sides, asked 43 times in 202 pairs and was not safer (`node random3.mjs`).

### 5. Time

Commands: `node define-size2.mjs <400|1600|wall>`, `node size2.mjs <400|1600>` (medians of three after one warm-up); `node combine.mjs`, `node combine-one.mjs` (one run each).

| Case | 2,400 faces | 9,600 faces | One wall of 1,002 faces |
| --- | --- | --- | --- |
| The rule: two solids, one pushed by each | 0.9 s | 6.6 s | |
| The rule: one solid changed by both, no question | 1.5 s | 12.0 s | 3.0 s |
| The rule: one face changed by both, answered | 1.7 s | 15.4 s | |
| `reconcile` alone, on the whole definition | 0.24 s | 1.1 s | |
| `diff` alone | 0.02 s | 0.1 s | |
| "Combined", one more recess from each side | | | 27 s (1.6 to 1.8 s at 102 faces) |

The 2,400 and 9,600 faces are plain boxes in one definition.

### 6. A sealed copy behind a link

Command: `node share.mjs`: a page, a second server as the service, and a worker whose own response names the service's address.

| Question | Result |
| --- | --- |
| Does any request hold the part of the link after `#`? | No. The page can read it. |
| Can the page contact the service under `connect-src 'self'`? | No, refused. |
| Can the worker contact the service? Another address? The application's own? | Yes. No. No. |
| Sealing 2.1 MB with AES-GCM, and opening it | 2 to 3 ms each |
| Sealing 10.9 MB, and opening it | 10 to 13 ms each |
| A copy with one changed byte | Refused |
| A message between two tabs and its answer (`BroadcastChannel`) | 1 ms |

### Limits

Small shapes, mostly flat. No edit was made on a curved face itself. Not tried: painted faces, three people, long separate histories, open sheets.
Not measured: the merge in a browser, a real service, Firefox and Safari.

## D033: several people at once, undo by merge, and a relay that compares one number

Method: Node 22, kernel 0.2.0 as installed in the application's `node_modules`, on the review machine (4 cores).
Merges use D032's rule in the prototype written for it (`define.mjs`, with its four checks): a solid changed by one side is taken whole, a solid changed by both goes through `reconcile` alone, and anything that fails a check is a question.
The model is D032's: six solids, 39 faces, one with a round recess and one a cylinder, all in one definition.
An edit is a push, a window, a line or a separate box, drawn at random from a seed.
States are exchanged in D011's stored form, without the kernel's edit list.
"In sequence" means the same edits made one after the other on one model. Two states are equal when volume and area agree within 1e-5.
All sides were made in one process, so their new ids never collide.
Scripts are in the review's working folder for D033: `edits.mjs`, `three.mjs`, `undo.mjs`, `odd.mjs` and `relay.mjs`.

### 1. Three to five people edit at the same moment

Commands: `node three.mjs 90 <seed> 3` for seeds 3 and 41; `node three.mjs 60 11 5`; `node three.mjs 90 <seed> 3 2` for seeds 5 and 17; `node three.mjs 60 29 3 1`.
In each round every person makes one edit from the same state.
A relay takes them in order. Each later person merges with what was accepted before and passes on the result as state.
A question is answered with the accepted version for now, so that person's change is held.

| People, and where they edit | Rounds that could be drawn | Nobody asked | One or two changes held |
| --- | --- | --- | --- |
| 3, on six solids | 143 | 122 | 21 |
| 5, on six solids | 41 | 25 | 16 |
| 3, on two of the solids | 168 | 117 | 51 |
| 3, on one solid | 49 | 11 | 38 |
| All | 401 | 275 | 126 |

In 400 of the 401 rounds the shared state equaled the accepted edits made in sequence.
In the other, two people had drawn boxes that overlap (`node odd.mjs`). The merge made their union, a closed solid. In sequence, the second box left an open body that reached below the ground. The volumes were equal, the areas 0.07 m² apart.
No shared state had a problem that `validate` reports.
A merge took 67 to 90 ms (medians of the six runs), 520 ms at most.

### 2. Undo by merge

Commands: `node undo.mjs 90 <seed> 1` for seeds 3 and 41; `node undo.mjs 90 7 2`; `node undo.mjs 90 <seed> 1 2` for seeds 5 and 17; `node undo.mjs 90 23 2 2`.
Ana makes one edit. Bob then makes one or two on what he sees, in the same definition.
Ana's edit is taken out by a merge: the common version is the state after her step, one side is the state before it, the other is the newest state. A question means that the undo is refused.
The wanted result is Bob's edits alone, on the state before Ana's.

| Bob's edits | Trials that could be drawn | Taken out, equal to Bob's edits alone | Taken out, nothing to compare with | Refused |
| --- | --- | --- | --- | --- |
| 1, on six solids | 155 | 139 | 1 | 15 |
| 2, on six solids | 72 | 58 | 1 | 13 |
| 1, on two of the solids | 175 | 152 | 0 | 23 |
| 2, on two of the solids | 74 | 48 | 0 | 26 |
| All | 476 | 397 | 2 | 77 |

None of the results that could be compared was wrong. Two could not be compared, because Bob's edits could not be made, or not soundly, without Ana's.
In 73 of the 397 the solid had been changed by both and was merged record by record.
In 29 of the 77 refusals the same was true, as when Bob pushes the face she had drawn.
An undo took 41 to 104 ms (medians of the six runs), 480 ms at most.

Reading: D004's rule alone, which takes back a step only while it is the newest change to its definition, would refuse all 476.

### 3. A relay that accepts a commit only if it was made on the newest one

Command: `node relay.mjs`, a simulation without a kernel or a network.
People commit at random moments. A refused commit is sent again after the news has arrived and been applied.
"First come" means that whoever arrives first is accepted (`race` in the script). "Place kept" means that the relay keeps the next place for the first person it refused, for 2 s at most (`turn` in the script).

| Case | Rule | Most tries for one commit | Median wait until accepted | Longest wait |
| --- | --- | --- | --- | --- |
| Five people, a commit each 5 s, 0.1 s round trip, 0.1 s to apply news, 2 hours | First come | 5 | 0.1 s | 0.9 s |
| The same | Place kept | 2 | 0.1 s | 0.7 s |
| One person with a 0.3 s round trip and a merge of 1.5 s, beside an agent that commits ten times a second, 30 minutes: that person | First come | 117 | 759 s | 1,422 s |
| The same: that person | Place kept | 2 | 2.1 s | 7.8 s |
| The same: the agent | Place kept | 2 | 0.03 s | 7.6 s |

With five people, 7 to 11% of the commits were sent twice or more.

### 4. Id positions

`MeshEdit.firstId` in the kernel's declarations records the first id an edit drew.
No public function in the declarations of 0.2.0 takes one, so COLLAB-6 holds.

### Limits

One small model, mostly flat, one or two edits a person, Node only.
Not tried: edits on curved or painted faces, open sheets, instances and other records, a real network, browsers, long separate work by three people.

## Kernel workaround register: probes for rows 9 and 10

Method: Node 22, kernel 0.2.0 as installed, one script, each case run once on a 1 by 1 by 1 box.

| Call | Result |
| --- | --- |
| `unite(new Model(), { other: box })` | refused, `unsupported-input` |
| `move(box, matrix scaled 2 along X)` | refused, `not-rigid` |
| `move(box, matrix mirrored along X)` | refused, `not-rigid` |
| `transformEntities(box, all faces, scaled 2 along X, { bend: 'fold', imprint: false })` | accepted, volume 2.0 |

The same script also saw rows 1, 4 and 5 (open ring and refused cut with a floor, closed ring and accepted cut without; four corner edges after inset; `ok` with no face at a corner contact) and row 8 (a clone undid 50 of 60 steps, a new model with a 400-step history undid 60 of 60).

## D024: a backdrop for three projections

Method: SketchUp's web viewer, opened on 1 January 2027 with the owner's permission, with one of its public models (a box and a figure, nothing below the ground), and about 50 pictures of it.
Then the application at commit `9204d8d`, and a trial made from it with `ground.patch`, both built and opened with the sample building in headless Chromium with software rendering. The view was 649 pixels high.
In the trial one triangle covers the view and takes each pixel's color from its direction of sight. It is drawn first, and the shadow on the ground next, so the model covers both. The axes are cut to the view before they are drawn, with a direction as their far end, and the projection has no far plane.
Scripts: `ground-horizon.mjs`, `ground-views.mjs` and `ground-depth.mjs`, beside the patch in the evidence folder of D024.

### 1. What SketchUp's viewer shows

| | Perspective | Two-point perspective | Parallel projection |
| --- | --- | --- | --- |
| Ground and sky | The horizon at eye level, also with the eye below the ground. One tone of ground, and a sky that darkens upward | The same. The horizon moves with the picture | One tone: ground when looking down, sky when looking up, also by half a degree. In a level view they meet at height zero |
| The model below or behind the ground | Never hidden | Never hidden | Never hidden |
| Axes | To their vanishing points, dotted on the negative side, hidden by the model only | The same | Out of the view |
| Standard views | Turn the camera and keep the projection | Return to perspective | Turn the camera and keep the projection |
| Iso | 19.5° down, from the nearest of eight corners, four of them below the ground | Returns to perspective | The green axis at 30.0°, so 35.3° down |

- **Iso's tilt** was read from the row of the horizon at a field of view of 90° and of 100°: 19.46° and 19.47°. That is the direction (1, 1, -0.5).
- **Two-point** makes the eye level where it stands. From above, the model then leaves the picture. Pan moves the picture, zoom keeps the projection, and orbiting returns to perspective.
- **Shadows** have switches for faces, ground and edges, and sliders for time, date, light and dark. The shadow on the ground shows only from above.
- **Field of view** is a slider from 1° to 120°, and starts at 35°.

Left out of the design: the sliders for light and dark, because tokens set the tones, shadows of loose edges, and fog.

### 2. Where the ground ends

`node ground-horizon.mjs` looked straight ahead from 85 m beside the origin, so the true horizon is the middle, 324.5.

| Height of the eye | Edge of the ground today | In the trial |
| --- | --- | --- |
| 2 m under the ground | No ground | Row 325 |
| 1.7 m | Row 330 | Row 325 |
| 30 m | Row 415 | Row 325 |
| 300 m and 3,000 m | Not in the picture, because the ground ends below it | Row 325 |

### 3. The trial in each projection

`node ground-views.mjs` draws a cellar beside the house with the application's own tools, and makes 16 pictures.

| View | Seen |
| --- | --- |
| The cellar, in all three projections | In full view, with its own colors. No stripes where a floor lies on the ground |
| 1 km and 5 km away | Ground and axes to every edge of the picture. Today a disc's edge crosses it at 1 km, and at 4.9 km the far plane cuts everything but two short pieces of axes |
| Front, in parallel | Sky and ground meet at height zero. Half a degree down, all is ground |
| Two-point, tilts of 20° and 30° | Upright lines upright, and the model in its place |
| Two-point, tilts of 45° and 60° | The model looks stretched, and at 60° it leaves the picture |

### 4. Without a far plane

`node ground-depth.mjs` repeated section 1 of D020 with its rule for the near plane.

| Distance | Far plane just behind the slabs | No far plane |
| --- | --- | --- |
| 170 m | 0.29% | 0.29% |
| 300 m | 0.27% | 0.27% |
| 1,000 m | 0.28% | 0.28% |
| 6,200 m | 0.27% | 0.27% |

Limits: one model in the viewer and one in the trial, one computer, software rendering only. Speed was not measured.

## D012: bringing a library from one web address to another

Method: made on 2 January 2027 for the rule that the address may change ([ADR-0048](../../decisions/0048-the-web-address-may-change.md)).
Two small servers on one computer stand for the earlier and the new address, `127.0.0.1` and `localhost` on two ports: two origins, and to a browser two sites.
Headless Chromium 159.0.8154.112, Firefox 155.0 and WebKit 26.6 ran the trial, driven by Playwright on a shared computer with four cores.
The earlier address holds 12 documents of 1.4 MB of random bytes in IndexedDB, 16.8 MB together.

A button at the new address opens the page `/move` of the earlier address in a window.
That page asks, and after a click it reads its own database and hands over one document at a time by `postMessage`.
The new address stores each in a strict transaction and confirms it, and then the next one comes.
Both pages check the origin and the sender of every message.
Script: `move.mjs` in the evidence folder of D012.

### 1. One click, in three engines

The application was sent with `Cross-Origin-Opener-Policy: same-origin-allow-popups`, and `/move` with `unsafe-none`.
The time runs from the click at the new address to the last document stored, in several runs, and a script clicked at once in the window.

| Engine | Documents that arrived with equal hashes | Time |
| --- | --- | --- |
| Chromium | 12 of 12 | 0.20 to 0.38 s |
| Firefox | 12 of 12 | 0.62 to 1.05 s |
| WebKit | 12 of 12 | 0.26 to 0.60 s |

WebKit refused to store a `Blob` in a private window.
It stored the same documents as bytes, and in a profile that is kept it stored both.

### 2. What the header decides

| The application is sent with | `/move` is sent with | The window is linked to the page that opened it | Arrived |
| --- | --- | --- | --- |
| `same-origin-allow-popups` | `unsafe-none` | Yes | 12 of 12 |
| `same-origin-allow-popups` | `same-origin` | No | None |
| `same-origin`, as today | `unsafe-none` | No | None |

All three engines agreed.

### 3. A page of another site that opens the application

Here the page at the earlier address, sent with `unsafe-none`, opened the application in a window.

| The application is sent with | It is linked to the page that opened it |
| --- | --- |
| `same-origin-allow-popups` | No, in all three engines |
| `unsafe-none` | Yes, in all three engines |

So `same-origin-allow-popups` still cuts the application off from a page that opens it.
It gives up the same cut toward windows that the application itself opens without `noopener`.

Limits: random bytes in place of models, and none of the checks that a file passes, which take far longer than the move.
Not tried: a history, a library of hundreds of megabytes, a window that the browser blocks or that is closed half way, a full quota, two real addresses, an installed application, Safari itself, and a tablet.
