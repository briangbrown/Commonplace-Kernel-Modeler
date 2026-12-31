# ARCH: Architecture and maintainability

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

`app.js:N` is a line of `app.js`; "s5" is section 5 of that file. "In Node" means the named lines of `app.js`, copied unchanged and run with the page stubbed.

## Summary

Plumbline is one 2,784-line module, a 190-line page and a committed 4.7 MB vendor bundle. Its layering is sounder than one file suggests: 96% of cross-section references point to earlier sections, document edits go through one transaction mechanism, and the document and operations code runs unchanged in Node with four stubs. The structure still blocks long-term work. Importing the module wires the page, the document layer calls the interface, ten of fourteen sections touch a kernel API that is wholly experimental, and nothing is typed or unit-tested. The review also found defects: the single autosave slot can destroy a saved model without any edit being made; a typed value can revert or misdirect an earlier edit; file data reaches `innerHTML`; and a refused edit can leave the undo list out of step with the model. The split into modules can follow seams that already exist.

## Strengths

- **Dependencies mostly point one way.** Of 969 references between sections, 934 (96.4%) go to an earlier section. The 35 that point upward use 10 names.
- **Document writes are concentrated.** Of 15 writes to `doc.root`, `doc.defs` and `doc.insts`, 12 are transaction steps in s5 and 3 are in start-up (`app.js:2737`).
- **Kernel mutation is confined.** The 36 committing verb calls are in s5 (24) and the sample builder (12). Tools make four direct kernel calls, all reads or dry runs.
- **One transaction mechanism with rollback** (`app.js:214–236`).
- **The core runs without a browser.** With four stubs, lines 6–768 pass 17 of 17 checks in Node, including the brief's volumes 297.00, 289.00, 278.50, 280.00 and 44.00 ft³.
- **The kernel behavior undo relies on holds in 0.2.0.** Each of 18 accepted verb calls recorded one history step; 6 refused calls recorded none; dry runs left both stacks alone.
- **The vendor build is reproducible.** A rebuild with the locked esbuild 0.25.12 is byte-identical to the committed file.
- **An end-to-end suite exists**: 99 of 99 checks in 67 s (first review).

## Findings

### ARCH-1: The single autosave slot is overwritten by whichever document is open

Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:2599–2609` (one key, also written on `pagehide`, `beforeunload` and when the tab is hidden); `app.js:2747–2761` (autosave is enabled whatever document was started). The start-up and autosave code was run in Node against a stubbed store.

Detail: Leaving a `?empty` session, or merely hiding a `?sample` tab, replaced a saved model with no edit made; the next normal load then said "Restored your last model." With two tabs, hiding the older, unedited tab overwrote the newer tab's work. A stored model that cannot be read is replaced by the sample as soon as the page is left, and the user is told nothing; a kernel upgrade that stops reading the old mesh format would do this to every returning user. When the write itself fails (storage full or off), only the console is told.

Recommendation: Fix first: never write the slot from a `?sample` or `?empty` session or after a failed restore until the user chooses, keep unreadable data under a second key, detect other tabs, and show save failures. Document identity and versions belong in the persistence design.

### ARCH-2: A typed value after a commit can revert the step or edit a different object

Severity: high · Kind: bug · Verified: yes

Evidence: `app.js:218`, `222` (the last transaction is undone and dropped, and not restored if the new one records nothing); `app.js:1835`, `1975`, `2052` (the step to replace is chosen by its label); `app.js:1397–1409` (changing group calls `cancel()`, which keeps the remembered operation). All three cases were reproduced in Node at the operations layer; the first review also saw (b) and (c) through the interface.

Detail: (a) Replacing with a target that is not in the current part removes the previous step, which cannot be redone, and reports success. (b) After moving a grouped box's top up 1' and leaving the group, typing `2'` takes the move back (80 to 64 ft³). (c) After pushing a copy's top and leaving the group, typing `2'` reverts the copy (80 to 64 ft³) and pushes the original instead (64 to 96 ft³), because the copy shares its face ids. No message appears in any case.

Recommendation: Make "replace" name one transaction object and its context, proceed only if both are still current, and restore the old step when nothing was recorded. Clear every tool's remembered operation on a context or document change.

### ARCH-3: Data read from a file is not validated, and one field reaches `innerHTML`

Severity: high · Kind: bug · Verified: partly

Evidence: `app.js:113–127` (only `app`, `root` and the kernel meshes are checked; `version` is never read); `app.js:2498`, `2528`, `2564` (the stored face color is placed in the side panel as markup); `_headers`. File handling was re-run in Node; the browser effect was observed only in the first review.

Detail: A file marked version 99, a color that is not a color, and a matrix with 3 numbers instead of 16 all opened with "Opened."; an instance whose definition is missing is dropped silently, and unknown fields are lost on the next save. Markup in a color field reaches the page (SEC-1). The rating is high rather than critical because the deployed policy blocks script; the security report should settle it.

Recommendation: Validate against a written schema (version, color format, 16 finite numbers, references) and refuse or repair with a message. Build the panel with DOM nodes and `textContent`, keeping the policy as a second defence.

### ARCH-4: The application is one module that wires the page while it is imported

Severity: high · Kind: debt · Verified: yes

Evidence: 190 module-level bindings in one scope; 67 module-level expression statements and one block, including the WebGL renderer (`app.js:772`); 24 `addEventListener` calls and no removal.

Detail: Any function can reach any of the 190 names, so the layering is a convention nothing enforces. No part can be imported without a WebGL context and this page's elements, which rules out Node unit tests, workers, servers, script or agent hosts, and tear-down. The logic itself is not the obstacle: sections 1–5 run in Node as they are.

Recommendation: Split along the existing sections into ES modules with no behavior change, and move import-time effects into functions that `start()` calls. Do it only after the Node tests in Appendix B exist.

### ARCH-5: The document layer calls the interface, and a display error can fail a committed edit

Severity: high · Kind: debt · Verified: yes

Evidence: calls upward at `app.js:223`, `229`, `232–233`, `242–246`, `254–258`, `513`, `515`; operations change `selection` (`518`, `552`, `568`, `578–579`) and `state.editInst` (`278`, `587–588`); `syncView` ends by updating the panel and scheduling the autosave (`1052–1055`).

Detail: With a redraw made to throw, the operation's promise was rejected although the edit was in the document and on the undo list; if the panel throws, the autosave is not scheduled either. An operation returns `null`, `true` or a value, and the reason for a refusal exists only as text in `#status`, which the acceptance suite has to read. A script, an agent or a second view cannot use the core without the page.

Recommendation: Give the core a small event interface ("document changed", "message" with a code) and a result object for every operation. Let display, panel and autosave subscribe separately so one failure cannot stop the others.

### ARCH-6: There is no boundary around a kernel whose whole API is experimental

Severity: high · Kind: risk · Verified: yes

Evidence: 58 references to the kernel namespace and 91 query-method calls, together in 10 of 14 sections; `.model` reached at 20 sites. All 174 tagged exports of the main declaration file are `@stability experimental` with a stable target of 2027-Q2; the kernel's ADR-306 says most of the surface "can change between minor" releases.

Detail: The exact version pin protects today's build, but each upgrade means re-reading operations, display, camera, tools, panel, files and the sample. The app also relies on behavior no code asserts: one history step per verb, verbs that never yield, clones and loaded models that keep ids and get a 50-step history, and a dated mesh format.

Recommendation: Put every kernel call behind one adapter that returns the app's own result, refusal and reference types and holds the eight workarounds. Add contract tests in Node, one per verb and workaround, run on every upgrade.

### ARCH-7: Entities are named by bare ids, and the context is read when an operation is called

Severity: high · Kind: risk · Verified: yes

Evidence: `app.js:265` (selection holds ids without their part); `const c = ctx()` runs before the queue in 12 operations (for example `app.js:364`, `411`, `457`); clones, copies and loaded models keep entity ids. Reproduced in Node.

Detail: An id identifies an entity only together with its part, yet selections, tools and operations carry the id alone; this causes ARCH-2(c). Issuing "New" and then a rectangle without waiting drew the rectangle into the discarded document, reported success and recorded an undo entry. The kernel's ADR-304 says ids differ between sessions and hosts must match entities "by what they are, not by id", so a log of operations cannot be replayed elsewhere by id.

Recommendation: Define a reference `{part, id}` and an explicit context, both resolved inside the transaction, and refuse a part that is no longer in the document. Settle this before designing scripting, agent tools or collaboration.

### ARCH-8: Paint is lost in Booleans, Explode and Follow Me

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:556–570` (the second group's colors are never read); `544–550` (Explode carries colors only into an empty model); `575` (the Follow Me part starts with no colors). The first two were reproduced in Node; Follow Me is from the code.

Detail: Uniting two painted groups left 11 faces with 6 painted, all in the first group's color. Exploding a painted box into a painted model left 12 faces with 6 painted, none in the group's color. Color is a map beside the model (workaround 7), so every path that brings faces from another model must carry it by hand.

Recommendation: Use one function for color bookkeeping in every operation that merges or copies a model, driven by the verb's `became` lines for both operands, and test it per operation.

### ARCH-9: A start-up failure leaves "Loading the kernel…" on screen for good

Severity: medium · Kind: gap · Verified: partly

Evidence: `app.js:772` (renderer created during import); `app.js:2784` (the only start-up error handler is attached at the end of the module); `index.html:158`. The code path was re-checked; the browser run without WebGL was not repeated.

Detail: Without WebGL, the module throws before its error handler exists, so the page keeps the loading text and builds no tools. If `vendor.js` fails to load, `app.js` never runs and the result is the same. The user cannot tell a slow load from a dead one.

Recommendation: Create the renderer inside `start()` under one error handler that reports to the page. Add a static fallback in `index.html` for a failed script.

### ARCH-10: Undo depth rests on unwritten kernel behavior and is not what the README says

Severity: medium · Kind: risk · Verified: yes

Evidence: `app.js:189`, `194` (the booleans from kernel undo and redo are ignored); `app.js:145`, `204` (the cap 48 written twice); `app.js:238–261` (undo and redo have no error handling); measured history depth 400 for new models, 50 for clones and loaded models.

Detail: The app assumes each recorded step is the newest in that model's own history. After every reload or Open the root has only a 50-step history, two above the cap, and a mismatch goes unnoticed (ARCH-23 shows one). Depth also depends on the tool: 40 Offsets in a row leave 24 undoable, because each records two kernel steps, while the README promises 48 steps. An exception during undo loses the transaction already taken off the list.

Recommendation: Check the booleans and stop with a clear error on a mismatch, use one named cap, and give undo and redo the same error handling as edits. Ask the kernel's maintainers for a history option on `clone` and `loadModel`.

### ARCH-11: The edit queue's rules are never exercised, and misuse succeeds silently

Severity: medium · Kind: risk · Verified: partly

Evidence: `app.js:131–143`, `214–236`. In Node no event-loop turn ran during a rectangle, a push, a dry run or a whole transaction. The first review saw the same in the browser, where 40 of 40 previews ran in each of two drags.

Detail: The brief's rules (one queue, newest preview only, no preview beside a commit) are implemented, but kernel verbs finish without yielding, so the queue is empty whenever an event arrives. The rules are therefore untested, and the page cannot respond during an edit. Reading context before queuing (ARCH-7), and history and selection outside the queue, is safe only because of this.

Recommendation: Write the queue's contract into the design and test it in Node with a kernel stub that yields. Treat moving kernel work off the main thread as a separate design that depends on it.

### ARCH-12: Display buffers are rebuilt whole on every commit and read back as model data

Severity: medium · Kind: debt · Verified: partly

Evidence: `app.js:1030–1032` (every part is rebuilt after each commit, undo and redo); `app.js:78` (the display cache is a field of the document's `Part`). Geometry is read from display buffers at `869–886`, `1151`, `1449–1453`, `1571`, `1849–1859`, `2506`, `2559` and `2641–2652` (STL export).

Detail: Redraw cost follows the document, not the edit: 1.8 ms for the sample and 31.8 ms for 400 unique cylinders in the browser (first review), and 60–93 ms for 400 unchanged parts in Node. The kernel already re-emits only changed faces (5 of 900 after one push), even through a fresh tessellation object, so the avoidable cost is visiting every part and rebuilding its buffers. Because tools, panel and STL read those buffers, the display cannot be replaced or made lazy without touching them.

Recommendation: Have each transaction report which parts changed and rebuild only those. Take measuring and export geometry from the kernel, and keep the display cache outside the document.

### ARCH-13: The eight workarounds are marked but not isolated, and two are written three times

Severity: medium · Kind: debt · Verified: yes

Evidence: workaround 4 at `app.js:441–448`, `1873–1875`, `2699–2700`; workaround 5 at `342–359`, `370–385`, `1604`; the sample builder makes 12 verb calls of its own (`2690–2719`).

Detail: The brief says to re-check each workaround on a later kernel, which today means reading operations, a tool, the display code and the sample. Workaround 5 for lines is decided by the Line tool from its own clicks, so no other caller of `ops.line` gets it. The sample bypasses `ops`; the acceptance suite checks only its result.

Recommendation: Give each workaround one function in the kernel adapter and one Node test that fails when it is no longer needed. Build the sample through operations.

### ARCH-14: There are no types and no written contracts for shared shapes

Severity: medium · Kind: gap · Verified: yes

Evidence: 54 JSDoc blocks and no `@param`, `@returns` or `@type`. Type-checking the unchanged file (TypeScript 6.0.3, kernel 0.2.0 declarations) gives 43 errors in loose mode and 836 in strict mode; both were reproduced.

Detail: The 43 are: 16 undeclared results of the edit queue, 10 DOM or scene element types, 7 argument shapes, 4 states stored on functions, 3 kernel result types, 2 `window.plumbline`, 1 `repeatable`. Appendix A lists the shapes that most need a contract.

Recommendation: Write the contracts as type declarations (JSDoc with `checkJs` needs no change to serving), clear the 43 errors, and run the check in continuous integration.

### ARCH-15: Tools follow an unwritten protocol and reach into the framework

Severity: medium · Kind: debt · Verified: yes

Evidence: 16 tool objects (`app.js:1507–2239`). The framework reads up to 18 members plus the private `press` and `drag` (`2356`); input and panel code call `tools.scale.refresh()` (`2357`, `2586`); undo labels steer control flow (`1835`, `1975`, `2052`).

Detail: What a tool must implement is spread over the pointer and key handlers, `setTool`, the render loop and undo. Adding a tool means editing the tool object, `SHORTCUTS` (`2327`), the toolbar order (`2438`) and `ICONS` (`2383`). Tools have no error handling, so an exception in a move handler repeats on each pointer move and the user sees nothing.

Recommendation: Write the tool contract, derive shortcuts, toolbar and help from one declaration, and call tools through one guard that cancels and reports on error.

### ARCH-16: Shared mutable state has no owner and no change notification

Severity: medium · Kind: debt · Verified: yes

Evidence: `state` is referenced 70 times and written at 25 sites in 7 sections; `selection` is referenced 71 times and changed in s5, s6, s9–s11 and s14. The pair `updateSelectionOverlay(); updatePanel()` is called by hand at `app.js:1527`, `1895`, `2126`, `2357`, `2422`, `2585`; state sits on functions at `866`, `973–974`, `1350`; the theme is read back from the DOM (`2484`).

Detail: Whoever changes the selection, units, context or document must remember which refresh functions to call, and each new view adds a call at every site. Nothing records which state belongs to the document, the session or a view.

Recommendation: Introduce small stores with subscriptions for document, session and selection. Classify every row of the state table (Appendix A).

### ARCH-17: `window.plumbline` exposes live internals and is the only programmatic surface

Severity: medium · Kind: debt · Verified: yes

Evidence: `app.js:2766–2783`: 29 members, including the live document, history, selection and the whole kernel namespace. The acceptance suite uses 25; it writes `state.editInst` (`tests/acceptance.mjs:581`, `585`) and calls kernel verbs on document models outside a transaction (`615`, `621–622`).

Detail: It is a test hook with no version, no stability promise and no split between reading and writing, shipped in production. Code using it can change the document without a transaction and so break undo. Because the tests depend on these internals, they cannot fully protect the module split as they stand.

Recommendation: Keep a clearly named test hook, and design a separate versioned interface on operation results. Rewrite the tests' direct writes before refactoring.

### ARCH-18: Five functions carry most of the branching, and the style is dense

Severity: medium · Kind: debt · Verified: yes

Evidence: complexity (decision points plus one) and length: `updatePanel` 80, 100 lines (`app.js:2496`); `infer` 51, 88 lines (`1265`); the `keydown` handler 45, 43 lines (`2335`); `followMeSolid` 42, 131 lines (`637`); the export body 25, 45 lines (`2628`). 211 lines exceed 120 characters; 30% of statement-starting lines hold two or more statements; 47% of local names are one letter.

Detail: The panel, snapping, shortcuts, Follow Me and export are likely to change and hardest to review. Dense lines hide control flow; `app.js:2752` does four separate things.

Recommendation: Adopt a formatter and a linter with length and complexity limits as part of the split. Break up these five functions first, behind tests.

### ARCH-19: The build ships source as written, and there is no pipeline around it

Severity: medium · Kind: debt · Verified: yes

Evidence: `package.json` (four scripts; the test script needs Playwright, which is not a dependency); `build/site.mjs` copies five files; `_headers` has no `Cache-Control`; there is no CI, lint, format or type-check configuration; `vendor.js.LEGAL.txt` names only three.js.

Detail: `app.js` is served unminified under a fixed name with no source map, and by the comment in `wrangler.toml` every push is built and served, so no check can stop a bad deploy. The bundle's size is structural: the kernel is 73% of it, and named imports save 6%. The bundle also contains the kernel (which publishes its own third-party notices), zod and earcut, none of which the legal file mentions.

Recommendation: Bundle and hash application code with source maps and matching cache headers, and run lint, types, Node tests and the acceptance suite before deploy. Have the license notices checked by someone qualified.

### ARCH-20: Errors lose their code and are handled in several ways

Severity: low · Kind: debt · Verified: yes

Evidence: `app.js:155`, `292` (only the kernel's message is kept; it also supplies a code such as `zero-distance`); `513`, `515` (failures reported without a transaction); `1443`, `1805`, `1872` (tools write refusals to the status line); `142` (preview errors are swallowed); `2621`.

Detail: Callers cannot branch on a cause, tests match English text, and messages cannot be changed or translated in one place. A file that is valid JSON but has a missing matrix is reported as "That file is not valid JSON." Uncaught errors reach only the console.

Recommendation: Carry `{code, message, source}` from the kernel to the operation result, route messages through one catalog, and report unexpected errors to the user in one place.

### ARCH-21: Tolerances and scene colors are inline literals

Severity: low · Kind: debt · Verified: yes

Evidence: 80 tolerance literals with 5 distinct values and no names; 54 color literals in `app.js`; click timing and drag thresholds are unnamed (`app.js:2275`, `2302`, `1514`).

Detail: The same number is used for lengths in meters, dot products and determinants, and none is tied to the kernel's tolerance settings. Scene colors do not follow the theme; that matches the brief, which themes only the interface chrome, but a themed scene would have no single place to change.

Recommendation: Put tolerances in one module with a name and unit each, and scene colors in one table.

### ARCH-22: Small leftovers mislead a reader

Severity: low · Kind: debt · Verified: yes

Evidence: `toWorld` is never used (`app.js:93`); `KMatrix4` is bundled and unused (`build/vendor-entry.js:3`); `maxStackSize: 400` (`74`) applies to new models only and does not deepen the user's undo; the literal 48 at `204` duplicates `UNDO_CAP`; `openText` parses its text twice (`2620`, `2622`).

Detail: None is a defect; each costs a reader time.

Recommendation: Remove or explain them once tests exist.

### ARCH-23: A refused multi-step edit can leave the undo list out of step with the model

[added in verification]

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:227` (restoring a replaced step relies on kernel redo); `app.js:145`, `189`, `226`; both cases reproduced in Node.

Detail: (a) A new kernel step clears the redo side, so when a replacement is accepted for one step and refused at the next, the replaced step cannot come back. Retyping a ring's height with a value the kernel treats as zero (0.001 mm) took the walls from 297 to 0 ft³ while the undo list still showed the push. (b) At the 48-step cap on a loaded model, a refused transaction of five steps pushed older steps out of the kernel's 50; undoing everything then ended at 64.48 ft³ instead of 64.00, because three undos did nothing. Case (b) used a constructed transaction; pushing a ring with three filled holes already takes four kernel steps.

Recommendation: Restore a replaced step from a clone or by re-running it, not by kernel redo. Trim before a transaction as well as after, and treat a `false` from undo or redo as an error.

### ARCH-24: Group definitions are never removed

[added in verification]

Severity: low · Kind: debt · Verified: yes

Evidence: `doc.defs` loses an entry only when a transaction that added it is undone (`app.js:283`) or the document is replaced (`587`); `removeInstance` (`274–280`) leaves the definition. Reproduced in Node.

Detail: After making and erasing three groups the document held no instances and three definitions; they remained after 60 further edits had pushed those steps off the undo list. Their models stay in memory until reload, and the next group was named "Group 4". Saving skips them (`107`).

Recommendation: Remove a definition when nothing in the document or the undo list refers to it, and choose unique names from definitions in use.

## Measurements

| Metric | Value | Method |
|---|---|---|
| `app.js` | 2,784 lines; 151,603 bytes; 41,108 gzip | file size, gzip -9 |
| `vendor.js` | 4,691,598 bytes; 1,476,932 gzip | same |
| `vendor.js` contents | kernel 73.2%, three.js 15.7%, zod 9.8%, kernel-step 1.2%, earcut 0.1% | bundler metafile (first review) |
| Complexity | 30 of 508 functions over 10; 7 over 20 | syntax-tree analysis, re-run |
| Browser globals | 43 references: s1 1, s4 2, s6 2, s8 3, s9 2, s10 1, s11 13, s12 13, s14 6 | same |
| Kernel exports used | 22 of 66 | text search, re-run |
| Kernel frame after one push, 900 faces | 0.8 ms kept tessellation; 1.0–1.3 ms fresh | Node, median of 15 |
| Script work per pointer event while pushing | 7.3 ms median (6 faces); 20.4 median, 69.3 max (33 faces) | browser, first review only |

## Opportunities

1. **Headless core** for fast tests, scripts, an agent server and collaboration.
2. **Operations as data**, giving macros, replay tests, agent calls and an audit trail.
3. **Kernel contract tests** as an upgrade gate that also says when a workaround can go.
4. **Stores with subscriptions**, so new panels need no changes to existing code.
5. **Per-part redraw** driven by what a transaction touched.
6. **Types by declaration first**.
7. **Kernel work in a worker**, after 1.
8. **One history across models**: the kernel supports it for new models, not yet for clones and loaded ones.
9. **Persistence as a subsystem**: named documents, versions, tab coordination, a larger store.
10. **A schema for the file format** giving validation, migrations and documentation.
11. **A tool registry** as the extension point.
12. **A delivery pipeline** with hashed files, source maps, a size budget and gated deploys.

## Questions for the owner

1. May application code have a build step (TypeScript, bundling), or must `app.js` stay directly servable?
2. Is headless use (scripts, agents, a collaboration server) a commitment?
3. Can the app ask the kernel's maintainers for changes, and how soon should it adopt a release?
4. Are nested groups planned? They change the document model, context and references.
5. What undo depth is promised, and should undo survive a reload?
6. Is the product one model per browser, or several named documents?
7. Does anyone besides the tests use `window.plumbline`?
8. Should ARCH-1, 2, 3, 9 and 23 be fixed before the larger work?
9. Which browsers and devices must be supported?
10. Who will check the license notices?

## Not verified

- Browser behavior was not repeated by the second reviewer; ARCH-3, 9, 11 and 12 say what rests on the first review.
- Caching on the deployed site, and whether an old `vendor.js` can meet a new `app.js` after a deploy.
- Whether two machines can draw the same entity id prefix, which matters for collaboration.
- Later kernel versions, real GPUs, Safari, Firefox, touch hardware, real file dialogs.
- The effect of loading with `tolerances: 'keep'` (`app.js:116`), which ignores the tolerances stored in a file.
- Whether redraw can throw on a real model; ARCH-5 used a simulated failure.

## Appendix A: As-built architecture

### Module map

The module has 190 module-level bindings. The file order is the intended layering: foundation (s1, s2), document (s3), transactions (s4), operations (s5), view (s6–s8), interaction (s9, s10), shell (s11–s14).

| # | Section | Lines | Responsibility | Key functions and data |
|---|---|---|---|---|
| 1 | Helpers | 6–33 | constants, vectors, ids, session state | `V3`, `M4` (three.js), `$`, `newId`, `Refusal`, `state` |
| 2 | Units | 34–71 | parse and format | `parseLength`, `formatLength` |
| 3 | Document | 72–128 | model, edit context, file format | `Part`, `doc`, `defOf`, `ctx`, `toLocal`, `serializeDoc`, `deserializeDoc` |
| 4 | Transactions | 129–262 | queue, undo | `enqueue`, `requestPreview`, `Tx`, `history`, `transact`, `undoAction`, `redoAction` |
| 5 | Operations | 263–768 | every document change | `selection`, `isolate`, `groupFrom`, `drawShape`, `ops` (18), `followMeSolid` |
| 6 | Display | 769–1100 | scene, buffers, overlays | `buildGeo`, `placements`, `worldSnap`, `showPreviewFrame`, `clearPreview`, `syncView` |
| 7 | Camera | 1101–1217 | camera, rays, picking | `cam`, `rayAt`, `project`, `pickWorld`, `orbitBy`, `setView` |
| 8 | Inference | 1218–1364 | snapping | `infer`, `edgesNear`, `isVisible`, `remembered`, `showSnap` |
| 9 | Tools | 1365–2240 | 16 tools, status, group entry | `tools`, `setTool`, `setStatus`, `enterGroup`, `pickEntity`, `repeatable` |
| 10 | Input | 2241–2380 | pointer, wheel, touch, keys | `pointer`, `evOf`, `SHORTCUTS`, `applyTyped` |
| 11 | Interface | 2381–2596 | toolbar, commands, panel | `commands` (24), `buildInterface`, `updatePanel` |
| 12 | Files | 2597–2674 | autosave, open, export | `autosaveNow`, `download`, `openText`, `exportText` |
| 13 | Sample | 2675–2733 | first-run model | `buildSample` |
| 14 | Start | 2734–2784 | start-up, global hook | `replaceNow`, `start`, `window.plumbline` |

### Dependencies

The 35 upward references:

| From | To | Names (count) |
|---|---|---|
| s4 | s6 | `clearPreview` (3), `syncView` (3) |
| s4 | s9 | `setStatus` (6), `activeTool` (2) |
| s5 | s9 | `setStatus` (2) |
| s6 | s9, s11, s12 | `activeTool` (1), `updatePanel` (1), `scheduleAutosave` (1) |
| s9 | s11 | `updatePanel` (3) |
| s10 | s11 | `commands` (3), `updatePanel` (1) |
| s11 | s12 | `download` (4), `exportText` (3), `openText` (1), `scheduleAutosave` (1) |

Cycles: six mutually referencing pairs (4–9, 5–9, 6–9, 6–11, 6–12, 9–11). Through them s4–s9, s11 and s12 can all reach one another. s1–s3 depend on nothing above them.

Heaviest downward links: s9–s6 (84), s9–s1 (65), s5–s3 (60), s9–s5 (49), s5–s1 (47), s9–s8 (40).

**Can the core run without a DOM or three.js?** Without a DOM, yes: s1–s5 need four names from above (`setStatus`, `clearPreview`, `syncView`, `activeTool`) and two fields of `state` (`units`, `editInst`). They need three.js only for `Vector3` and `Matrix4`, which work in Node but put a rendering library's types in the document.

### State

| State | Shape | Written by |
|---|---|---|
| `doc` (83) | `{root: Part, defs: Map<id, {id, name, part}>, insts: [{id, defId, matrix}]}` | s5; s14 |
| `Part` (77) | `{model, colors: Map<faceId, color>, geo: display buffers}` | `Tx`; `explode`; `syncView` |
| Kernel history | one per model; 400 or 50 steps | kernel verbs |
| `history` (146) | `{undo: Tx[], redo: Tx[]}`; a step is `{model}` or `{redo, undo}` | s4; s14 |
| `chain`, `previewToken` (131) | tail promise; counter | s4 |
| `state` (24) | units, tool, editInst, lockAxis, shiftAxis, paint, typing | 7 sections |
| `selection` (265) | `{faces: Set<id>, edges: Set<id>, insts: Set<instance>}` | s5, s6, s9–s11, s14 |
| `cam` (1103) | `{pos, yaw, pitch}` | s7 |
| `placements` (888), preview, overlays | scene objects keyed `'root'` or instance id | s6 |
| `remembered`, `dwell`, `infer.last` | snapping memory | s8 |
| Tool objects | `s` (gesture), `last`, `done`, `press`, `drag`, `chain`, `path` | each tool |
| `pointer` (2243) | press, camera drag, touches | s10 |
| DOM | `#status`, `#theme`, `.tool.on`, `#info` | s9, s11 |
| `localStorage` | `plumbline.autosave.v1`, `plumbline.prefs` | s12; s11 |

Shapes that most need a contract: document, part and instance; edit context; transaction step; operation result and refusal; kernel result as used; snap result; tool and its event; display buffers and placement; transform target; pick hit; file format; unit and command names.

### Data flows

**Committed edit (Push/Pull).**

1. `pointerdown` (2255) calls `tool.down` or `tool.click` (2280); `pickEntity` stores the gesture.
2. `pointermove` runs `infer`, overlays and a preview.
3. A second click or drag release (2305) calls `commit` (1824), then `ops.push` (410), which reads `ctx()`.
4. `transact` (214) increments the preview token and queues the work; `Tx.k` (152) runs the verb, records the step and carries colors.
5. On success the `Tx` joins `history.undo` and redo is cleared. On refusal it is undone, the message goes to the status line and the promise resolves to `null`.
6. Always: `clearPreview`, then `syncView`, which rebuilds buffers, placements, selection overlay, shadow and panel, schedules the autosave and requests a frame.

**Preview.** `requestPreview` (140) takes a token; the job runs only if no newer preview or commit has taken a later one. Push/Pull and Offset use a dry run's frame; Move, Rotate and Scale move drawn instances or show `planTransform`'s preview.

**Undo and redo.** `undoAction` (238) pops a `Tx`, walks its steps backwards with kernel undo or the stored inverse, puts it on `history.redo`, resets the active tool and redraws. `redoAction` mirrors it.

**Group entry.** `enterGroup` (1397) cancels the tool, sets `state.editInst`, clears the selection and redraws. `ctx()` then returns the definition's part and the instance's matrix, operations convert points with `toLocal`, and other placements are drawn faded.

**Save and open.** Save: `serializeDoc` → JSON → download. The file is `{app, version: 1, units, root: {mesh, colors}, defs: [{id, name, mesh, colors}], insts: [{id, defId, matrix}]}`. Autosave writes the same JSON 300 ms after a redraw and on page hide. Open: `openText` → `deserializeDoc` → `ops.replaceDocument`, one undoable step.

**Start.** Preferences, interface, `loadKernel`, then the autosave or the sample through `replaceNow` (not undoable), first redraw, autosave enabled.

**Typed value.** Enter passes `state.typing` to the tool's `value(text)`, which finishes the gesture or replaces the last commit.

### Kernel access

Namespace references plus query-method calls, by section: s3 5+0, s4 2+0, s5 27+38, s6 1+6, s7 0+3, s9 4+15, s11 0+18, s12 2+3, s13 15+5, s14 2+3. Editing verbs are only in s5 and s13; s9 has the dry runs and the transform plan; s12 also calls `writeStep`.

| # | Workaround | Where | Entanglement |
|---|---|---|---|
| 1 | Open walls beside a floor | `ops.push` 416–431 | inside the operation; needs 6 |
| 2 | `sweep` moves the profile | `followMeSolid` 680–704 | one 131-line function |
| 3 | `sweep` refuses closed paths | 706–747, `dropCollinear` 622 | same function |
| 4 | Inset corner edges | 441–448; 1873–1875; 2699–2700 | operation, tool, sample |
| 5 | Corner contact makes no face | 342–359; 370–385; 1604 | operations and Line tool |
| 6 | No copy between models | `isolate` 294–305 | operations only |
| 7 | No face color verb | 78, 163–183, 503–510 and carried by hand at 310, 526, 545, 561 | s3–s6; incomplete (ARCH-8) |
| 8 | Separate histories | 145, 186–208 | s4 only; see ARCH-10, ARCH-23 |

## Appendix B: Refactoring seams

Target modules, lowest layer first: (0) units, math, ids and errors from s1–s2; (1) a kernel adapter holding every kernel call and workaround; (2) document and file format from s3; (3) queue and history from s4, emitting events; (4) operations from s5, returning results; (5) session state (context, selection, units); (6) view from s6–s8; (7) tools and input from s9–s10; (8) shell from s11–s14.

Order of work, with the tests each step needs first:

1. Node tests of the core as it is: the brief's volumes, undo to the cap, save and load, refusals, and the cases in ARCH-2, 7, 8, 10 and 23. This needs no change to `app.js`.
2. Kernel contract tests: steps per verb, ids, dry runs, history depth, each workaround.
3. Fix ARCH-1, 2, 3, 9 and 23 in the single file, each with a regression test.
4. Rewrite the acceptance suite's direct writes to use operations (ARCH-17).
5. Replace the four upward calls from s4 and s5 with a host interface (ARCH-5).
6. Split into files, with a bundle, linter and type check in continuous integration (ARCH-4, 14, 19).
7. Introduce the kernel adapter (ARCH-6, 13).
8. Entity references and explicit context, then stores (ARCH-7, 16).
9. Tool contract and registry, then per-part redraw (ARCH-15, 12).

## Refuted in verification

No whole finding was refuted. These claims were removed or corrected:

- "At most two untracked steps per cloned model" as a condition for undo (ARCH-10): 48 undos succeeded after 20 untracked steps, because the kernel drops the oldest first.
- The app gets no benefit from the kernel's incremental frames (ARCH-12): a fresh tessellation also re-emitted only the changed faces.
- An unreadable autosave is lost only after the first edit (ARCH-1): leaving the page is enough.
- Storage failures handled as a strength: the user is not told of them.
- Kernel use "in eight sections" (ARCH-6): namespace and query calls together span ten.
- The sample is covered by no test (ARCH-13): the acceptance suite checks its result.
- All 16 result-type errors come from `transact` (ARCH-14): three come from the export function on the same queue.
- The unthemed scene as a fault (ARCH-21): the brief themes only the chrome.
- Browser extensions can alter the document through the global (ARCH-17): untested.
