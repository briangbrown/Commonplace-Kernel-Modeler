# D007 Performance architecture and budgets

| | |
| --- | --- |
| Status | Proposed |
| Area | Foundations |
| Phase | 1 to 3 |
| Depends on | D002, D003, D004, D005, D006, D009, D010, D011 |
| Addresses | 2026-12 review: KA-3, PERF-3, PERF-4, ARCH-12, BUG-15, COLLAB-9, KA-8, KA-9, KA-13, PERF-5, PERF-6, PERF-7, PERF-8, PERF-9, PERF-11, PERF-14, PERF-16, KA-17, KC-5, PERF-12, PERF-15, PERF-13 |
| Tracking issue | [#12](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/12) |

## Summary

Plumbline gets performance budgets, a benchmark on two reference models, and one rule: work follows what changed, not the size of the document.
The view keeps display buffers and a search index per definition, updated from each change message.
A drag shows a cheap *stand-in* (an outline or a moved copy) at pointer rate, and the kernel's exact preview when that is affordable.
The core moves to a worker, a second browser thread, if four measured criteria hold.
Counts and sizes gate merges, and times gate releases.

## Problem

- **Whole-model work per action.** `syncView` rebuilds every part's buffers after each transition, discarding all snap data (ARCH-12, PERF-6, KA-8, COLLAB-9).
- **Previews block.** A Push/Pull drag runs kernel dry runs and rebuilds the part's display each time (PERF-3, KA-3).
- **Pointer moves scan everything**: `infer`, `edgesNear` and `pickWorld` test every point, edge and face (PERF-4, KA-9).
- **Drawing ignores sharing** (PERF-9), and buffers of deleted groups are never released (BUG-15, PERF-7).
- **The kernel sets limits** that nothing states (PERF-5, PERF-14, PERF-15, PERF-16, KA-13, KA-17, KC-5).
- **A first visit** loads 4.69 MB and builds the sample (PERF-11, PERF-12).
- **CI measures nothing.**

## Goals

1. Every budget below holds at the House reference model before Phase 3 ends, except heap growth, which waits for the kernel. Building results are reported.
2. In the client, a transition costs work in proportion to the records in its patches.
3. No House case holds the main thread longer than 50 ms, the kernel's own calls aside if the core stays on the page.
4. Memory comes back when a definition or a document leaves.

## Non-goals

- Save, load and autosave timing: [D012](D012-storage.md). File size, and the open and save budgets: [D011](D011-file-format.md).
- The read model's content: [D003](D003-kernel-boundary.md). The queue, and previews per drag: [D004](D004-command-model.md).
- How previews, highlights and shadows look: [D024](D024-visual-design-rendering.md). Stand-ins for new tools: [D015](D015-modeling-tools.md).
- The format table and its loaders (IO-2): [D028](D028-interoperability.md).
- Removing unused definitions (ARCH-24): D010-5. Kernel history depth (KA-15): D004-5.
- Simplified display of distant parts, unless measurement shows a need.

## Design

### What stays the same

Drawing on demand, and the kernel's checks.

### Reference models and budgets

**Decision: two models generated from a seed define "large", and each budget is a number at the House size.**
D000 fixes their faces and instances, and a numbered *recipe* fixes the rest.

```ts
// tests/perf/recipe.ts. placedFaces: the faces of each instance's definition, summed over instances.
// A later recipe adds nesting and materials, and restarts the trend.
const RECIPE_1 = {
  house:    { faces: 20_000,  definitions: 200,   instances: 2_000,  largestDefinition: 2_400, curvedFaces: 0.1, placedFaces: 200_000 },
  building: { faces: 100_000, definitions: 1_000, instances: 20_000, largestDefinition: 2_400, curvedFaces: 0.1, placedFaces: 2_000_000 },
}
```

Assumption: a definition has 100 faces on average.

Budgets are upper limits.
Times are warm medians on CI's runner, and the longest task is the worst run's.
"Today" was measured at 6,000 faces or 1,000 groups, or as stated.

| Budget | House | Building | Today |
| --- | --- | --- | --- |
| Pointer move: pick, snaps, overlay | 4 ms | 8 ms | 47 ms (PERF-4) |
| Longest main-thread task | 50 ms | 50 ms | 543 ms (PERF-3) |
| Orbit frame, script time | 6 ms | 12 ms | 12 to 28 ms (PERF-9) |
| Draw calls a frame | 500 | 2,000 | 4,003 (PERF-9) |
| Frames a second on the reference device, at least | 60 | 30 | Not measured |
| Transition, outside the kernel's calls | 10 ms | 20 ms | 75 ms (PERF-8) |
| Commit to drawn, in a 2,400-face definition | 200 ms | 200 ms | Kernel alone 135 ms (KA-3) |
| Exact preview, from the request | 400 ms | 400 ms | 233 to 341 ms at 2,400 faces (KA report) |
| Undo or redo, each of 8 in a row | 100 ms | 200 ms | 230 to 370 ms (PERF-14) |
| Heap growth per edit, history full | 16 KB | 16 KB | 122 to 130 KB (PERF-16) |
| Heap after open and 500 edits | 250 MB | 750 MB | 53 MB before the edits (PERF report) |
| Ready, first visit, with the sample | 400 ms | None | 902 ms (PERF-11) |
| Code loaded before the first edit, compressed (brotli) | 1.25 MB | None | 1.19 MB (PERF report) |

First use of an operation may take three times its budget (PERF-15).
The House model is the supported size (KC-5).
D007-1 may correct any budget once, D011's and D012's included.

### The benchmark

**Decision: one table of cases runs in Node and in a browser; counts and sizes gate merges, and times gate releases.**

```ts
// tests/perf/cases.ts: one row per case. The table loads in Node.
interface PerfCase {
  id: string            // "house.push.local"; never renamed
  title: string
  summary: string
  model: "sample" | "house" | "building"
  runsIn: "node" | "browser"
  measure: "ms" | "count" | "bytes"
  budget: number        // at most
  gate: boolean         // checked on every pull request: counts and sizes only
  guards?: string       // a finding: "PERF-6"
}
interface PerfReport {
  build: BuildInfo      // D006
  recipe: number
  machine: string
  results: { case: string; first: number; median: number; worst: number; runs: number }[]
}
// client/view. D007-2 adds one member, stats(), to D005's test hook to read it.
interface ViewStats {
  buffers: number; bufferBytes: number            // live display buffers
  rangesWritten: number; treesBuilt: number       // since the last call
  drawCalls: number; shadowPasses: number         // in the last frame
}
```

| Where | Checks | On failure |
| --- | --- | --- |
| [D005](D005-quality-engineering.md)'s `node`, `browser` and `build` jobs | Counts at House; sizes from D002's build record | The merge is blocked. |
| Nightly run | Every case at both sizes, first use and warm | An issue is updated. A median 30% above the last ten runs is a miss. |
| [D006](D006-release-delivery.md)'s release workflow | The tagged commit's report, made then if missing | A missed House budget stops the release. |

A count over budget today is held at its present value until a work item lowers it.

### Work follows the change

**Decision: everything the view derives is keyed by definition, updated from the change message alone, and released when its definition leaves.**

```mermaid
flowchart LR
    verb[Kernel verb] --> frame[Frame]
    frame --> compare[Adapter compares<br/>with its copy]
    compare --> message[Change message<br/>with patches]
    message --> read[Read model]
    message --> mirror[Document mirror]
    read --> buffers[Display buffers<br/>per definition]
    read --> index[Spatial index<br/>per definition]
    mirror --> draws[Instanced draws]
    buffers --> draws
    message -. idle .-> derived[Volume, upkeep,<br/>checks]
```

| View state | Updated | Released |
| --- | --- | --- |
| Display buffers per definition | The ranges of the faces and edges a patch names | When the definition is removed or the document id changes |
| Spatial index per definition | Rebuilt at idle; until then, what the patch named is tested one by one | The same |

- The adapter's comparison (D003) took 2.8 ms when an undo re-emitted all 2,400 faces, beside a 71 ms frame. Measured for this design ([measurements](../reviews/2026-12/measurements.md)).
- The client drops a removed definition; the adapter keeps it for undo (BUG-15, PERF-7).
- No module outside `client/view` reads a display buffer (ARCH-12).

### Picking and snapping

**Decision: each definition has bounding-volume trees in its own coordinates, shared by its instances, and a parent's tree holds its child instances as boxes.**
A tree nests boxes in boxes, and a query skips those its ray misses.

```ts
// client/view: built from read models. The trees find candidates in the display geometry; the exact point
// comes from the read model's surface or curve: triangles alone also name another face close to a curved edge (D003-5's trial).
interface SpatialIndex {
  pick(ray: Ray, filter?: Filter): Hit | null                                   // nearest display triangle
  near(ray: Ray, pixels: number, kinds: TargetKind[], filter?: Filter): Candidate[]   // nearest the ray first, capped
  occluded(point: Vec3, eye: Vec3, filter?: Filter): boolean                    // by D014's rule: exact distances
  // D017-1 adds an optional last argument to all three, cut: CutPlane[], and `section?: Id` to Hit.
}
interface Ray { origin: Vec3; direction: Vec3 }
type TargetKind = "vertex" | "edge" | "face" | "center"                       // center: of an arc or circle
interface Hit { path: Id[]; definition: Id; face: Id; distance: number }        // path: D010's instance path
interface Candidate { path: Id[]; definition: Id; kind: TargetKind; id: Id; distance: number }
type Filter = (path: Id[], definition: Id, entity?: Id) => boolean              // hidden, locked, edit context. entity: the
                                                                                // face or edge, which D016-3 can hide alone
```

Measured for this design on synthetic boxes in Node; both paths gave the same answers:

| | House | Building |
| --- | --- | --- |
| Pick, then corner-snap query, by full scan | 107 and 17 ms | 199 and 29 ms |
| The same through the trees | 0.02 and 0.11 ms | 0.02 and 0.10 ms |
| Rebuilding one definition's trees | 13 ms (2,400 faces) | 2 ms (402 faces) |
| Rebuilding the root's tree of instances | 3 ms | 41 ms |

A moved instance updates its box in place, and the tree is rebuilt at idle.
Not verified: rotated, scaled and nested instances, snaps to edges, and a browser.

### Previews

**Decision: a drag draws a stand-in at pointer rate, and replaces it with the kernel's exact preview when one arrives.**

1. The tool draws the stand-in without the kernel: the pushed face's outline moved along its normal, or the selected geometry under the new transform.
2. The client asks `Core.preview` on every frame if the core runs in a worker or the last answer took 30 ms or less. Otherwise it asks when the pointer rests for 100 ms or a value is typed.
3. The answer is D003's `Preview`: only the faces and edges that differ, drawn over the committed ones they replace. A refusal shows then.
4. Snapping during a drag reads the committed read model, never a preview.

### Idle work

**Decision: whole-model work never runs before a frame: it waits for idle time, and the next transition cancels what has not started.**
This covers panel values such as volume (PERF-8, replacing D001-12's fix), tree rebuilds, and [D009](D009-errors-recovery.md)'s health check after a commit the kernel marks `postcondition-skipped` (KC-5).
Not verified: which engines report idle time. Elsewhere a timer stands in.

### Drawing

**Decision: one call per material draws all instances of a definition (instancing), shadows are redrawn only when their casters, the sun or a section plane change or D024 refits them, and what is out of view is skipped (culling).**
The budget allows two calls per definition: faces, both sides together, and edges.
Not verified: both sides in one call, and instanced wide edges. Failing that, culling must meet the budget, and edges are one pixel wide.

### The worker

**Decision: the browser host runs the core in a worker, behind `createCore`, only if all four criteria hold.**

| Criterion | Threshold | Evidence so far |
| --- | --- | --- |
| Need | A House case holds the main thread over 50 ms | Met: 135 ms for one commit (KA-3) |
| D003-5's Worker test | Passes in every engine D005 tests | Met ([trial](../reviews/2027-01-read-model-spike/README.md)) |
| Added time per transition | 5 ms at 2,400 flat faces | Missed: 5.3 to 157 ms |
| Added memory, and added time to ready | A quarter of the heap budget; 100 ms | Met: 14 MB. Met on a quiet machine: 51 to 84 ms |

The on-page core stays behind a flag for one release after the move.

### Memory and history

**Decision: memory has a budget, a long-session case, and a byte cap on history.**
History counts against the heap budget (PERF-13): D007-6 measures the bytes an undo step holds, then sets D004's `UNDO_STEPS` and the cap.
At the cap the oldest steps go, with D004's `history.shortened` notice.
A new tessellation object did not stop the kernel's leak (PERF-16, measured).
The growth row stops no release until upstream fixes it (D003's request).

### Start-up and size

**Decision: the sample ships as a committed file, the shell paints before the kernel loads, and only what the first edit needs loads up front.**

- The sample is a saved document, read by D011's strict reader. Ids differ per run, so it is committed to keep builds identical (D006).
- Help, the console, importers and exporters load on demand, except STEP, which stays in the kernel's file (D002).
- D007-10 trials the kernel's `/core` entry, which loads parts on demand, with a bundler that suits it, and adopts it if 1 MB, uncompressed, leaves the up-front load (PERF-12). Not verified.
- D006's smoke test checks that scripts are served compressed (PERF-11).

### Kernel limits

**Decision: Plumbline measures the costs the kernel sets, and asks upstream through D003's requests page.**

| Limit | Plumbline does | Request |
| --- | --- | --- |
| Edit time grows with the definition (PERF-5) | One notice past 2,400 faces, suggesting a group | A local check below 12,500 vertices |
| A dry run re-tessellates a copy (PERF-3) | Stand-ins | A dry run that reports only what differs |
| Undo re-tessellates the definition (PERF-14) | Its own budget row | Incremental frames after undo |
| Fixed display density, single-precision frames (KA-17) | Geometry stays near its definition's origin; exports can ask for a tolerance | A density option |

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Counts and sizes gate merges; times gate releases. | Timings varied about 20% between runs (PERF report); counts repeat exactly. | Times at every merge. |
| 2 | View state per definition, driven by the change message. | Cost follows the edit (D000 rule 6). | Rebuilding all, as today. |
| 3 | Stand-in first, exact preview when affordable. SketchUp always shows the result (not verified; departs from D000 rule 3). | A dry run costs twice its commit (KA-3). | A dry run per move, as today. Stand-ins only: wrong for cuts. |
| 4 | Trees per definition, holding child instances. | Shared by instances; rebuilt only where edited. | A screen grid, rebuilt at every camera move. |
| 5 | The core in a worker, on four criteria. | A kernel call blocks its thread (KA-13). | The page. A second kernel for previews: double memory. |
| 6 | The sample as a committed file. | Building it takes 615 ms (PERF-11). | Building it at start. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. The sample becomes a saved file. |
| Performance | This design. |
| Security and privacy | `stats()` returns counts only. The worker does not replace [D008](D008-security-privacy.md)'s isolation. |
| Accessibility | A stand-in must not rely on color alone (D024). [D025](D025-accessibility-i18n.md) announces a busy core from D004's `activity` event. |
| Help and documentation | The limitations register gains the supported size. The [glossary](../glossary.md) gains stand-in and recipe. |
| Tests | The benchmark, and index answers compared with a full scan. |
| Kernel | All experimental, stable by 2027-Q2. Frames with `reemittedFaces` and `reemittedEdges` (2,400 faces, this design): else a definition's read model is rebuilt. `dryRun` (6,000 faces, PERF report): else stand-ins. `postcondition-skipped` (never seen): else no check. `loadKernel` in a worker (2,400 faces, three engines, D003-5): else the core stays on the page. `/core` (not built here): else the main entry. |

## Risks

| Risk | Response |
| --- | --- |
| A real GPU behaves unlike PERF-9's software rendering. | A hand run on the reference device before D007-9 and each release. |
| Curves cost more: 20 cylinders raised a frame from 1.5 to 14 ms (D003). | The recipe includes them. |
| A running dry run delays the commit that follows it. | The stand-in stays until the commit is drawn. |
| Upstream does not fix the leak. | A notice suggests a reload when the estimated leak reaches a quarter of the heap budget. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D007-1 | Recipe, generator, cases, runner, first report; upstream requests | 1 | M | D002-5, D005-5, D003-3 | Both models generate from the seed, and a report marks each budget met, missed or not yet measured. |
| D007-2 | Budgets enforced: gate counts and sizes, nightly trend, `stats()` | 1 | M | D007-1, D002-1, D005-2 | One more draw call per group, and 100 KB more compressed up-front code, each fail the gate. |
| D007-3 | View state per definition, patched and released | 1 | M | D007-2, D004-4, D003-8, D002-8 | Moving one of 1,000 instances writes no display buffer, a seeded full rebuild fails the gate, and 60 cycles of deleting a group, and of New and Open, end at the starting buffer count. |
| D007-4 | Spatial index, rebuilt at idle; picking and inference read it | 2 | M | D007-3 | On both models 1,000 seeded picks and snaps equal a full scan, and the pointer cases meet budget at House. |
| D007-5 | The worker decision, and the move if all hold | 2 | L | D003-5, D004-8, D006-7, D007-2 | The criteria table has three engines' results; if all hold, the suite passes with the core in a worker. |
| D007-6 | Long-session case; history measured and capped | 2 | S | D004-10, D007-2 | `UNDO_STEPS` and the cap cite the report's heap per undo step, and a history over the cap ends with the notice. |
| D007-7 | Preview pipeline: stand-ins and exact overlays | 3 | L | D004-6, D007-3, D007-5 | A push drag in a 2,400-face definition meets goal 3, and the exact preview equals the committed display. |
| D007-8 | Idle work; the large-definition and reload notices | 3 | M | D007-4, D007-6, D009-4, D009-8 | No transition case starts a whole-model query before its frame, and each notice shows once. |
| D007-9 | Drawing: instancing, shadows on change, culling | 3 | L | D007-3, D010-6 | At House a frame in the Shaded style makes at most 500 draw calls, and an orbit redraws no shadow. |
| D007-10 | Start-up: sample file, shell first, on-demand loading, `/core` trial | 3 | M | D004-8, D011-8, D006-5, D007-2 | The sample is ready within 120 ms of an empty start, the up-front load is within budget, and an uncompressed script fails the smoke test. |
| D007-11 | Release gate and the supported size | 3 | S | D006-5, D027-5, D007-7, D007-8, D007-9, D007-10 | A commit that misses a House budget cannot be released, and the limitations register states the supported size. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Which device is the reference for frame rates? | A mid-range laptop. The owner's machine. A tablet. | One mid-range laptop with integrated graphics, named by the owner. |
| 2 | Is an outline acceptable while the exact preview is computed? | Yes. Always wait. | Yes. |
