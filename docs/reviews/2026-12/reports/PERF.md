# PERF: Performance baseline (measured)

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

## Summary

Small models are fast: warm edits take 2 to 33 ms (Follow Me 78 ms), and an idle window uses almost no CPU. Cost then grows with model size, because most work touches the whole model. The live push/pull preview hurts first: 148 ms per update with 200 boxes (1,200 faces) in one model, 556 ms with 1,000. Snapping passes one 60 Hz frame at 300 to 350 boxes; most of that is a repeated page-size read, and caching it made snapping about four times faster with identical results. Shared group definitions avoid nearly all edit and file cost.

Two results concern lost work, not speed. Autosave stops silently at about 900 boxes, and visiting `?empty` or `?sample` replaces the autosaved model. Memory also grows with every edit, through a leak in the kernel's display code.

## Strengths

- **Idle costs almost nothing.** No frames, no `requestAnimationFrame` requests and about 1 ms of main-thread work in 5 s, in four scenarios of 5 runs each. Rendering is on demand (`app.js:1083`).
- **Shared definitions scale very well.** With 1,000 instances of one group, a push takes 11 ms, the file is 81 KB and opening takes 18 ms. The same 6,000 faces in the root model take 245 ms, 5.6 MB and 426 ms.
- **Editing inside a group stays cheap.** The kernel part of a push is about 5 ms however many other groups exist.
- **Tessellation after a push is incremental.** It takes 2.9 ms at 6,000 faces, against 193 ms for a full pass.
- **Superseded previews are skipped** (`app.js:140-143`), so they cannot pile up in the edit queue.
- **Kernel safety checks stayed on at every size tested.** From 12,500 vertices the kernel checks only what an edit touched.
- **Repeat visits start quickly.** An empty model is ready in 86 ms when files are revalidated, against 280 ms on a first visit.

## Findings

"Verified: yes" means the behavior was reproduced again or proved from source. "Partly" means the code and the recorded raw results were checked, but the timing was not repeated.

### PERF-1: Autosave stops silently at about 900 boxes, and a reload restores an older model
Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:2601-2605` catches the quota error and only calls `console.warn`. Reproduced twice in Chromium with the committed app: the longest value stored was 5,242,859 characters, 896 one-box groups fit and 897 did not.

Detail: A model saved at 876 groups then grew to 917, with no status message, title change or dialog. After a reload the app showed 876 groups and "Restored your last model.", so 41 were lost. By size per box, the root model would reach the limit at about 934 boxes (calculated). Each failing attempt still blocks the page for about 38 ms.

Recommendation: Tell the user as soon as an autosave fails, and say on restore how old the copy is. Move autosave to storage without this limit.

### PERF-2: Visiting `?empty` or `?sample` replaces the autosaved model without any edit
Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:2761` turns autosave on after start; `app.js:2607-2609` save on `pagehide`, `beforeunload` and when the tab is hidden. Reproduced in 4 of 4 runs per URL with the committed app.

Detail: A saved 18-face model survived while the `?empty` page was open, but leaving that page overwrote it. The next normal visit showed an empty model as "Restored your last model."; `?sample` left the sample building instead. Any shared link with these parameters triggers it. The same path destroys an autosave the app cannot read: it shows the sample with no message, then saves the sample over the original on leaving (`app.js:2753-2761`, reproduced).

Recommendation: Do not write an autosave until the document has been edited in this page. Keep earlier autosaves as recoverable versions.

### PERF-3: Every push/pull preview re-runs the full edit on a copy and re-tessellates the whole part
Severity: high · Kind: debt · Verified: yes

Evidence: `app.js:1799-1807` runs `K.offset(..., { dryRun: true })` per move and rebuilds the display buffers in `showPreviewFrame` (`app.js:1001`). The kernel's dry run clones the mesh and tessellates the clone from nothing (`core/verbs/DryRun.js:15,41`). 7 repeats per size; re-run at 200 and 1,000 boxes on a busier machine, with consistent results.

Detail: One preview costs 18, 54, 148 and 556 ms at 10, 50, 200 and 1,000 boxes, so at most about 7 updates a second at 200 boxes and fewer than 2 at 1,000. At 1,000 boxes the dry run alone (398 ms) costs more than twice the kernel time of the real push (170 ms). The work blocks the main thread (longest task 543 ms) and cannot be abandoned once started. The move preview (`app.js:1440-1444`) is cheaper but also linear: 49 ms at 200 boxes, 226 ms at 1,000.

Recommendation: Treat preview as its own design problem: compare an approximate app-side preview checked by the kernel when the pointer rests, a cheaper kernel dry run, and a worker. Measure each against this baseline.

### PERF-4: Snapping examines every point and edge on every pointer move, and mostly re-reads the view size
Severity: high · Kind: debt · Verified: yes

Evidence: `infer` (`app.js:1265`) and `edgesNear` (`app.js:1235`) call `project` (`app.js:1127`) for every candidate; it calls `viewSize` (`app.js:1121`, reads `clientWidth` and `clientHeight`) and `camBasis` (`app.js:1104`). Profile of 150 real moves over 1,000 groups: `viewSize` 61% of active time, `camBasis` 9%. The caching experiment was re-run with the same outcome.

Detail: The Line tool averages 9 to 11 ms per real mouse move at 200 boxes and 45 to 53 ms at 1,000, in all three layouts; by interpolation it passes 16 ms at 300 to 350 boxes. Caching the view size cut the median call from 32 to 7.7 ms (root model) and from 40 to 10 ms (separate groups). Caching the camera direction too gave 3.6 and 5.8 ms. Both variants returned the same snap as the committed code at all 35 points compared.

Recommendation: Make those two small changes first. The cost stays linear, so add a screen-space or spatial index when target model sizes need it.

### PERF-5: Kernel edit time grows with the whole part, so one large ungrouped model is the slowest way to work
Severity: medium · Kind: fact · Verified: partly

Evidence: scaling series (7 pushes per size), a run adding 2,000 boxes one by one, and a CPU profile. The threshold is a constant in the kernel (`core/commands/MeshPostconditionGate.js:7,58-59`: 100 ms budget at 0.008 ms per vertex).

Detail: The kernel part of a push takes 11, 31, 69 and 170 ms at 10, 50, 200 and 1,000 boxes in the root model, but about 5 ms inside a group. At 1,000 boxes full-model validation is 40% of a push's active time. Adding a box costs 8 ms at first and 149 ms near 1,450 boxes, then about 20 ms once the model passes 12,500 vertices and checks become local. Pushes did not show that drop (158 ms at 2,000 boxes).

Recommendation: Encourage grouping in the product. Ask the kernel project whether the local check can start at a smaller size.

### PERF-6: Every commit rebuilds the display of every part, even when no geometry changed
Severity: medium · Kind: debt · Verified: partly

Evidence: `syncView` calls `buildGeo` for all parts (`app.js:1030-1032`). `worldSnap` caches by the geometry's serial number (`app.js:910-912`), so each rebuild also discards all snap data.

Detail: Moving one of 1,000 separate groups made 1,001 `buildGeo` calls and took 28 ms, against 3.8 ms for 1,000 instances of one definition. The first snap after a commit then took about 100 ms at 1,000 boxes in every layout (one sample each), two to three times a normal snap. That lands as a hitch on the first mouse move after each edit.

Recommendation: Rebuild only the parts a transaction touched. `Tx.steps` already records the models (`app.js:156`), though color changes and part replacement need tracking too.

### PERF-7: Display buffers of groups that leave the document are never released
Severity: medium · Kind: bug · Verified: yes

Evidence: `syncView` disposes only the old geometry of parts still in the document (`app.js:1030-1044`). The group test was repeated with identical counts; the New and Open test was checked from its recorded results.

Detail: Making and deleting a group left two geometries behind each time: 3 grew to 123 in 60 cycles, while the undo list spans only 12 of them. Sixty cycles of New and Open on a 200-group file raised geometries from 403 to 24,403 and the graphics process from 213 to 1,039 MB. Growth continued at about 14 MB per cycle after undo reached its 48-step cap, so undo does not explain it. On a real GPU this would be expected in video memory (not verified).

Recommendation: Dispose a part's geometry when it leaves the document; it is rebuilt from the model if undo brings it back.

### PERF-8: The info panel recomputes whole-model volume before each edit is shown
Severity: medium · Kind: debt · Verified: partly

Evidence: with nothing selected, `updatePanel` calls `q.bodies()` and `q.massProperties()` (`app.js:2552-2557`); `syncView` calls it on every commit, undo and redo (`app.js:1053`), before the frame is drawn.

Detail: At 1,000 boxes in the root model the panel takes 65 of the 75 ms spent refreshing the view after a push, 49 ms of it on mass properties. In a profile of alternating undo and redo, mass properties are 57% of active time.

Recommendation: Draw the edit first, then compute volume when the app is idle.

### PERF-9: Each placed group costs four draw calls, with no culling or instancing
Severity: medium · Kind: debt · Verified: partly

Evidence: `makePlacement` (`app.js:889-897`) creates front, back and edge objects with `frustumCulled = false`. WebGL calls were counted directly. three.js draws the shadow map on every frame by default, and resets its counters after that pass, which is why `renderer.info` reports 3,003 calls and not 4,003.

Detail: 1,000 placed groups make 4,003 draw calls per frame, whether or not they share a definition; the root model makes 7 for the same triangles. The fourth call per group is its shadow, redrawn on every camera move. JavaScript time in `render()` is 12 ms (shared) to 28 ms (separate) per orbit frame. This is the one measure where groups are worse than a single model.

Recommendation: Confirm on real GPUs before designing. Then consider culling, instancing for shared definitions, and redrawing shadows only when geometry changes.

### PERF-10: The file format costs about 5.6 KB per box and grows with editing history
Severity: medium · Kind: debt · Verified: partly

Evidence: `serializeDoc` (`app.js:101-111`); sizes from the scaling series; three save-and-restore sessions of 100 edits each on the sample building.

Detail: 1,000 separate boxes make 5.6 to 5.9 MB of JSON, which gzip reduces to 0.56 to 0.63 MB. Once a model has been reloaded, the kernel also stores a record of each later edit. In the sample this added 28 KB after 300 edits that left the shape unchanged, on a 47 KB mesh, and it carries over between sessions. Compressed, the same growth is under 1 KB.

Recommendation: Compress saved files and autosaves. Decide whether edit records should be trimmed on save.

### PERF-11: The first visit spends two thirds of its start-up building the sample
Severity: medium · Kind: opportunity · Verified: partly

Evidence: `start()` at `app.js:2742-2764`; time marks in 7 fresh browsers, traces in 3 to 5, and the committed app in 9.

Detail: From local files the sample is ready at 902 ms and an empty model at 280 ms. `buildSample` takes about 615 ms, of which about 107 ms is compiling code on first use. The bundle takes about 140 ms to parse, off the main thread, and 57 ms to run; `loadKernel` takes about 1 ms. On slower links the download dominates: with brotli, an empty start takes 3.0 s at 4 Mbit/s and 6.6 s at 1.6 Mbit/s.

Recommendation: Ship the sample as a saved file, or show the interface before it is built. Confirm that the host serves `vendor.js` compressed.

### PERF-12: The bundle holds the whole kernel, and named exports alone would not shrink it much
Severity: low · Kind: opportunity · Verified: yes

Evidence: esbuild metafile, reproduced exactly. `build/vendor-entry.js` exports the whole kernel and three.js namespaces from the kernel's main entry. Two trial builds were made outside the repository.

Detail: `vendor.js` is 4.69 MB: kernel 73.2%, three.js 15.7%, zod 9.8%, kernel-step 1.2%. Exporting only the names `app.js` uses gave 4.40 MB (1.08 MB brotli, 6% less), nearly all of it from three.js. Code splitting on the current entry left 4.72 MB to load up front, because that entry imports every part statically. The kernel's loading guide describes a lighter `/core` entry with on-demand parts, 0.28 MB against 2.64 MB up front under Rollup or Vite, and says esbuild gains little from it (not measured here).

Recommendation: If start-up on slow links matters, trial the `/core` entry with a bundler that honors its side-effect list. Load STEP and PDF export on demand in the same step.

### PERF-13: Undo keeps whole documents, and the kernel keeps more history than the app can use
Severity: low · Kind: debt · Verified: partly

Evidence: 48-step cap at `app.js:145`; kernel history of 400 at `app.js:74`. A Node test pushed one face 550 times on a 60-box model with each cap.

Detail: With a history of 400, memory grew by about 30 to 38 KB per edit until step 400; with 48, by about 1 to 8 KB after the first 50. Models read from a file get the kernel's default of 50, so this applies only to parts made in the session. New and Open keep the entire previous document: opening the 1,000-box root file three times raised the heap from 53 to 155 MB. Forty-eight such steps would exceed 1 GB (extrapolated).

Recommendation: Match the two limits, and cap undo by memory as well as by count.

### PERF-14: Undoing several steps in a row is slower than the edits were
Severity: medium · Kind: fact · Verified: yes

Evidence: committed app, 1,000 boxes in the root model: 8 pushes, 8 undos, 8 redos, then alternating. The pattern repeated in a second run.

Detail: Undoing and redoing a single step takes about 70 ms. After the first of several consecutive undos, each step takes 230 to 370 ms, against 165 to 200 ms for a warm push. Tessellation falls back to a full pass: at 200 boxes it rises from about 1 ms to between 23 and 55 ms. Holding Ctrl+Z on a large model will stutter.

Recommendation: Raise it with the kernel project. In the app, consider refreshing the view once for a run of quick undos.

### PERF-15: The first use of each operation is much slower than later uses
Severity: low · Kind: fact · Verified: yes

Evidence: 5 fresh browsers, first against later iterations; repeated with the same pattern.

Detail: Cutting a window takes 110 ms the first time and 33 ms afterwards; Follow Me takes 176 ms, then 78 ms. The first push after opening a 1,000-box file took 670 to 690 ms, then about 165 to 235 ms. Compiling code on first use is a likely cause; the split was not measured for these operations.

Recommendation: Judge responsiveness on first use as well as on warm averages.

### PERF-16: Every edit leaks memory through a chain of old display records in the kernel [added in verification]
Severity: medium · Kind: bug · Verified: yes

Evidence: kernel 0.2.0, `core/half-edge/HostPatch.js:527` stores the previous fill in `fill.changed.from` and never clears it, so each fill keeps all earlier ones alive. A heap snapshot showed that chain, and clearing the link in a scratch copy cut growth from 72 to 10 KB per edit. The line is unchanged in upstream source at `dccf108`.

Detail: In the committed app with 1,000 boxes in the root model, the JavaScript heap grew by 122 to 130 KB per push after the undo list was full. At 200 boxes growth was 31 to 42 KB per edit and had not slowed after 500 edits. In Node it continued at the same rate past 1,000 edits. A thousand edits on the larger model would add roughly 125 MB until the page is reloaded.

Recommendation: Report it to the kernel project with this test. Until it is fixed, include a long-session memory check in the performance budgets.

## Measurements

**Conditions.** 4-core Linux container, headless Chromium, 1360 x 860 view, browser at raised scheduling priority, load average about 1 to 4.5. Values are minimum / median. WebGL is software-rendered, so first-frame time, frame counts during drags and graphics-process memory do not predict real hardware; kernel, snapping, view-rebuild, save and load times are CPU work and are unaffected. Unless marked "as committed", timings come from the committed `app.js` with timers appended when served.

**Repeatability.** The 1,000-box runs were repeated in full; most medians agreed within about 20%. Less stable medians were slower in the repeat: snapping with a rubber line (33 to 52 ms, root), root autosave (39 to 60 ms) and `render()` with shared groups (12 to 24 ms). The first run is reported. Verification re-runs shared the machine with other work and gave slower medians; no minimum was more than about 12% below those reported.

### Payload

| File | Raw bytes | gzip -6 | brotli -11 |
| --- | --- | --- | --- |
| index.html | 11,261 | 3,495 | 2,937 |
| app.js | 151,603 | 41,523 | 35,401 |
| vendor.js | 4,691,598 | 1,486,831 | 1,149,789 |

At brotli level 5, `vendor.js` is 1,339,077 bytes.

| Part of vendor.js | Bytes | Share |
| --- | --- | --- |
| kernel | 3,433,114 | 73.2% |
| three | 735,662 | 15.7% |
| zod | 461,395 | 9.8% |
| kernel-step | 54,884 | 1.2% |
| earcut | 6,221 | 0.1% |

Largest modules: `three.core.js` 370 KB, `three.module.js` 350 KB, kernel-step `index.js` 55 KB, zod `schemas.js` 38 KB, kernel `Imprint.js` 32 KB. Largest kernel folder: `core/half-edge`, 1.77 MB.

### Cold start, ms from navigation (new browser each run, local files)

| Milestone | `?sample` | `?empty` | Method |
| --- | --- | --- | --- |
| vendor.js evaluated | 227 / 234 | 237 / 244 | marks, n=7 |
| Kernel loaded | 268 / 280 | 283 / 293 | marks, n=7 |
| `buildSample` duration | 583 / 615 | none | marks, n=7 |
| First `syncView` duration | 23 / 29 | 2.5 / 2.8 | marks, n=7 |
| Ready | 881 / 902 | 262 / 280 | as committed, n=9 |
| First frame finished | 982 / 1,007 | 302 / 320 | as committed, n=9 |
| Ready, second visit (304 responses) | 694 / 710 | 71 / 86 | as committed, n=5 |

| Ready, `?empty`, emulated network (n=5; last cell n=3) | brotli | gzip | uncompressed |
| --- | --- | --- | --- |
| 20 Mbit/s, 20 ms | 825 / 844 | 920 / 941 | 2,225 / 2,250 |
| 4 Mbit/s, 100 ms | 2,912 / 2,971 | 3,591 / 3,741 | 10,282 / 10,341 |
| 1.6 Mbit/s, 150 ms | 6,588 / 6,611 | 8,314 / 8,328 | 24,986 / 25,037 |

### Operations on a small model, ms (5 browsers; warm n=25, first use n=5)

"Rest" is the total minus `syncView`: kernel verbs plus transaction work.

| Operation | First use | Warm total | Warm `syncView` | Warm rest |
| --- | --- | --- | --- | --- |
| Rectangle on ground | 47.9 / 48.3 | 3.0 / 3.5 | 0.4 / 0.6 | 2.4 / 2.9 |
| Inset | 30.8 / 31.4 | 4.2 / 5.2 | 0.4 / 0.7 | 3.5 / 4.6 |
| Push ring up | 40.0 / 41.2 | 8.3 / 9.8 | 1.2 / 1.4 | 7.1 / 8.4 |
| Push, cutting a window | 108.3 / 110.3 | 25.1 / 32.9 | 1.3 / 1.7 | 23.6 / 31.3 |
| Circle | 22.0 / 22.9 | 3.8 / 4.9 | 1.0 / 1.4 | 2.6 / 3.4 |
| Boolean subtract | 50.7 / 52.1 | 20.7 / 25.4 | 1.2 / 1.4 | 19.5 / 24.0 |
| Follow Me, closed path | 166.7 / 175.7 | 67.5 / 78.2 | 1.8 / 2.5 | 65.4 / 76.1 |
| Undo a push | 5.0 / 5.2 | 1.4 / 2.0 | 0.9 / 1.2 | 0.5 / 0.8 |
| Redo a push | 5.2 / 5.3 | 2.0 / 2.7 | 1.1 / 1.5 | 0.8 / 1.1 |

### Scaling, N one-meter boxes

Repeats: edits 7, snap calls 105, tessellation and save 5, open 3, `render()` 8. The edit is a push of one top face, inside one group in the grouped layouts. Build time was measured once.

**(a) All in the root model**

| Metric | N=10 | N=50 | N=200 | N=1,000 |
| --- | --- | --- | --- | --- |
| Build, ms | 77 | 355 | 2,159 | 44,936 |
| Full tessellation, ms | 4.3 / 5.7 | 9.6 / 12.9 | 32.6 / 42.5 | 163 / 193 |
| Push, total ms | 10.2 / 14.2 | 32.3 / 39.8 | 61.2 / 88.5 | 210 / 245 |
| of which kernel | 7.6 / 10.6 | 25.3 / 31.1 | 48.3 / 69.0 | 113 / 170 |
| of which `syncView` | 1.9 / 2.8 | 6.7 / 8.5 | 12.7 / 16.4 | 66 / 75 |
| Undo (8 in a row), ms | 6.3 / 7.8 | 17.5 / 22.7 | 59.3 / 64.4 | 290 / 360 |
| Snap call, ms | 0.3 / 0.4 | 1.6 / 2.0 | 6.3 / 7.5 | 31.0 / 37.2 |
| Line tool, real move, mean ms | 0.8 | 3.0 | 9.4 | 46.9 |
| Face pick, ms | 0.02 / 0.03 | 0.08 / 0.08 | 0.31 / 0.34 | 1.5 / 1.5 |
| `serialize()`, ms | 0.2 / 0.5 | 0.7 / 1.0 | 2.4 / 4.2 | 12.7 / 19.0 |
| Autosave, ms | 0.5 / 0.8 | 1.8 / 1.9 | 9.1 / 9.8 | 37.4 / 38.6 (fails) |
| JSON characters | 54,289 | 273,763 | 1,115,838 | 5,609,162 |
| JSON gzip, bytes | 6,268 | 29,868 | 115,778 | 564,341 |
| Open, ms | 6.6 / 10.3 | 22.4 / 26.8 | 65.9 / 83.0 | 335 / 426 |
| Draw calls per frame | 7 | 7 | 7 | 7 |
| Geometry buffers, bytes | 22,316 | 85,676 | 323,276 | 1,590,476 |
| JS heap, MB (empty app: 7.6) | 11.6 | 14.3 | 20.5 | 52.7 |

**(b) N instances of one group definition**

| Metric | N=10 | N=50 | N=200 | N=1,000 |
| --- | --- | --- | --- | --- |
| Push, total ms | 9.6 / 11.3 | 6.7 / 8.0 | 7.3 / 9.4 | 9.9 / 11.0 |
| of which `syncView` | 2.1 / 2.4 | 1.5 / 2.0 | 1.9 / 2.4 | 3.5 / 4.0 |
| Snap call, ms | 0.3 / 0.8 | 1.7 / 2.4 | 7.1 / 8.0 | 33.0 / 36.5 |
| Face pick, ms | 0.04 / 0.09 | 0.09 / 0.10 | 0.34 / 0.35 | 1.8 / 1.8 |
| Autosave, ms | 0.0 / 0.1 | 0.1 / 0.2 | 0.1 / 0.3 | 0.7 / 0.8 |
| JSON characters / gzip bytes | 6,623 / 1,044 | 9,571 / 1,255 | 20,848 / 1,913 | 81,473 / 5,420 |
| Open, ms | 3.0 / 4.5 | 3.7 / 5.6 | 5.8 / 6.4 | 14.4 / 18.3 |
| Scene objects / draw calls | 58 / 43 | 218 / 203 | 818 / 803 | 4,018 / 4,003 |
| `render()` JavaScript, ms | 0.9 / 1.1 | 1.4 / 1.6 | 2.6 / 3.5 | 10.3 / 11.6 |
| Geometry buffers, bytes | 8,256 | 8,256 | 8,256 | 8,256 |
| JS heap, MB | 9.7 | 10.0 | 11.0 | 15.9 |

**(c) N separate group definitions**

| Metric | N=10 | N=50 | N=200 | N=1,000 |
| --- | --- | --- | --- | --- |
| Build, ms | 64 | 148 | 283 | 1,073 |
| Push, total ms | 8.1 / 9.4 | 8.1 / 12.6 | 9.3 / 13.4 | 31.0 / 39.2 |
| of which `syncView` | 2.0 / 2.8 | 2.7 / 4.9 | 6.0 / 8.2 | 26.6 / 34.8 |
| Move one group, ms | 0.5 / 0.7 | 1.2 / 1.9 | 4.3 / 6.1 | 23.9 / 28.1 |
| Snap call, ms | 0.5 / 0.8 | 1.9 / 2.6 | 7.0 / 7.7 | 35.1 / 44.6 |
| Face pick, ms | 0.06 / 0.07 | 0.13 / 0.15 | 0.42 / 0.43 | 2.4 / 3.0 |
| `serialize()`, ms | 0.3 / 0.6 | 1.2 / 1.9 | 4.1 / 6.0 | 25.5 / 29.2 |
| Autosave, ms | 0.7 / 0.8 | 2.4 / 2.8 | 9.4 / 9.9 | 38.1 / 45.4 (fails) |
| JSON characters | 56,797 | 286,259 | 1,164,837 | 5,851,863 |
| JSON gzip, bytes | 6,701 | 32,191 | 127,754 | 634,886 |
| Open, ms | 10.4 / 10.4 | 24.9 / 35.9 | 91.1 / 92.9 | 461 / 466 |
| Scene objects / draw calls | 58 / 43 | 218 / 203 | 818 / 803 | 4,018 / 4,003 |
| `render()` JavaScript, ms | 1.0 / 1.4 | 1.6 / 2.0 | 3.8 / 5.0 | 18.5 / 28.4 |
| Geometry buffers, bytes | 24,276 | 95,476 | 362,476 | 1,786,476 |
| JS heap, MB | 11.5 | 14.7 | 24.7 | 73.9 |

### Previews in the root model, ms (n=7)

| Preview | N=10 | N=50 | N=200 | N=1,000 |
| --- | --- | --- | --- | --- |
| Push/pull, total | 15.6 / 18.0 | 39.2 / 54.4 | 127 / 148 | 460 / 556 |
| of which dry run | 11.6 / 15.1 | 31.5 / 40.3 | 96 / 114 | 314 / 398 |
| of which reading the frame | 2.4 / 2.9 | 7.1 / 9.8 | 28 / 32 | 141 / 149 |
| Move, total | 3.4 / 4.8 | 12.3 / 17.0 | 41.5 / 49.3 | 216 / 226 |

### Snapping experiment, ms per call (n=140)

| Model | As committed | View size cached | Camera direction cached too |
| --- | --- | --- | --- |
| Root, 200 boxes | 6.2 / 7.1 | 1.4 / 2.0 | 0.6 / 0.8 |
| Root, 1,000 boxes | 29.4 / 32.1 | 7.0 / 7.7 | 3.3 / 3.6 |
| 1,000 separate groups | 33.9 / 40.1 | 8.8 / 10.0 | 4.6 / 5.8 |

### Memory per edit

| Edited part | Growth per push | Note |
| --- | --- | --- |
| One box in a group | 48 to 56 KB heap, 2 KB buffers | undo not yet full |
| Root, 200 boxes | 236 KB, then 31 to 42 KB | first 50 edits, then after |
| Root, 1,000 boxes | 154 KB heap, 38 KB buffers | undo not yet full; mostly PERF-16 |
| Root, 1,000 boxes | 122 to 130 KB heap | undo full |

### Where CPU time goes (DevTools profiler, share of active time)

| Action | Main costs |
| --- | --- |
| 150 pointer moves, 1,000 groups | `viewSize` 61%, `camBasis` 9%, `worldSnap` 7%, `pickFaceAlongRay` 5% |
| Six pushes, root 1,000 | validation 40%, mass properties 17% |
| Push drag, 40 moves, root 1,000 | kernel 81% in all: validation 29%, tessellation 23%; garbage collection 11% |
| Alternating undo and redo, root 1,000 | mass properties 57% |

## Opportunities

- **Automatic performance budgets (M).** Turn these tests into a small benchmark. Counts such as `buildGeo` calls per edit are steadier than timings.
- **Kernel in a worker (XL).** It would keep the page responsive during previews and edits, but changes how the app reads geometry; measure copying costs first.
- **Per-part change tracking (M).** One mechanism would support partial view rebuilds, partial snap caches and incremental saving.
- **Storage beyond `localStorage` (M).** It removes the size limit and allows several recoverable versions.
- **Guidance towards groups (S).** Copies of one group are far cheaper in every measure except draw calls.

## Questions for the owner

1. What model size must feel smooth: a house, or a large building with thousands of objects? Today roughly 200 separate boxes work, with push/pull previews already slow.
2. Which computers and connections should be the reference for performance targets?
3. Should first-time visitors see the sample building, though it adds about 0.6 s on this machine?
4. Should a saved file keep the kernel's record of past edits, or only the current shape?

## Not verified

- Frame rate, GPU memory and shadow cost on a real GPU; Firefox and Safari; autosave limits in other browsers.
- Which compression and caching the host applies to `vendor.js`; the site is not reachable from the test machine.
- Slower laptops, tablets and phones. Expect larger times.
- Curved or irregular models; every scaling model used plain boxes. The largest built was 2,000 boxes.
- Preview behavior under a real mouse. The test's pointer events came one at a time or from the page's own thread, so they could not build a backlog.

## Refuted in verification

No finding was removed. These claims inside findings were corrected:

- **PERF-12:** the draft blamed whole-namespace exports for the bundle size. A trial build with named exports was only 6% smaller.
- **PERF-13:** the draft blamed kernel history for growth past the undo cap at 200 boxes. That model came from a file and keeps only 50 steps; the cause is PERF-16, which also inflated the draft's cost per undo step.
- **PERF-14:** raised from low to medium, because its delay is larger than that of PERF-8.
- **PERF-4:** the size at which snapping exceeds one frame is 300 to 350 boxes across layouts, not 350.
- **Previews:** the claim that the queue was seen to stay empty was dropped, because the test could not have filled it.
