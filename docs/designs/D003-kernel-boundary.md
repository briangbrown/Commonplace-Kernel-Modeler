# D003 Kernel boundary: adapter, contract tests and upgrades

| | |
| --- | --- |
| Status | Accepted |
| Area | Foundations |
| Phase | 0 to 1 |
| Depends on | Phase 0: D001, D005. Phase 1: D002, D010, D027. |
| Addresses | 2026-12 review: ARCH-6, ARCH-13, BUG-9, OPS-4, KA-2, KA-6, KA-7, KA-10, KA-18, KC-2, KC-4, KC-6, KC-7, KC-8, KC-13, ECO-2, ARCH-10, ARCH-20, BUG-22, COLLAB-6, DOCS-6, DOCS-8, FEAT-10, KA-5, KA-13, PERF-16, SEC-4 |
| Tracking issue | [#8](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/8) |

## Summary

One module, the adapter, holds every kernel call and exchanges only plain data with the rest of Plumbline.
A contract suite in Node tests each kernel behavior Plumbline relies on, with one *probe* (test) per workaround.
Every kernel upgrade passes that suite, with early warning from the kernel's `main` branch ([ADR-0049](../decisions/0049-no-copy-of-the-kernel-source.md)).
A spike (a short trial) proves the read model before tools depend on it.
Push/Pull beside a flat face gives a closed solid.

## Problem

- **No boundary.** `app.js` makes 57 references to the kernel namespace and about 90 query calls (KA-2), in 10 of its 14 sections (ARCH-6). Its exports are experimental, and 0.2.0 moved or removed 121 of 598 (KC-2).
- **No test guards an upgrade.** Seven releases reached npm in December 2026, and a removed function fails only when used (OPS-4).
- **Workarounds are scattered.** Two are written three times, and nothing says when one can go (ARCH-13, KA-6, KC-6).
- **Results are discarded.** Only `error.message` is read. Codes, notices and which engine computed a Boolean are dropped (KA-7, KC-4).
- **An open shell.** Pushing half of a divided face leaves a body of volume 0, unexplained (BUG-9).
- **One maintainer** (ECO-2, KC-7), with security fixes only in the newest release (KC-8).

## Goals

1. Only the adapter imports a kernel package, and no kernel type appears outside it.
2. Every kernel behavior Plumbline relies on has a test that fails when the kernel changes it.
3. Every refusal and notice reaches its caller as a Plumbline code with its values as data.
4. A kernel upgrade is one pull request whose checks name what broke.
5. Pointer-rate code reads only the read model.

## Non-goals

- Display scheduling, the pick and snap index, budgets and the worker decision: [D007](D007-performance.md).
- Entity references and ids: [D010](D010-document-model.md). What a file stores, and its fixtures: [D011](D011-file-format.md).
- Message text and model health: [D009](D009-errors-recovery.md). Transactions and undo across definitions: [D004](D004-command-model.md).
- Format packages ([D028](D028-interoperability.md)) and drawing output ([D021](D021-drawings-output.md)). Their wrappers of kernel code live in the adapter's folder.
- The repair of Follow Me: D015-1 in [D015](D015-modeling-tools.md).
- A fork of the kernel.

## Design

### What stays the same

The kernel makes all geometry, pinned exactly and reached through its documented entries.

### The adapter

**Decision: one folder, `core/kernel/` in the tree of [D002](D002-architecture.md), holds every kernel import, owns every kernel model, and exchanges only plain data.**

```mermaid
flowchart LR
  client["Client: view, tools, panels"]
  commands["Commands and queries (D004)"]
  adapter["Kernel adapter: edits, workarounds, code table, read model"]
  kernel["Kernel packages, pinned exactly"]
  suite["Contract suite: behaviors, probes, codes"]
  commands -->|"definition ids, operands"| adapter
  adapter -->|"results, codes, lineage"| commands
  adapter -->|"read model patches"| client
  adapter -->|"verbs, queries, frames"| kernel
  suite -->|"runs against"| kernel
  suite -->|"checks the code table of"| adapter
```

| Rule | Detail |
| --- | --- |
| Nothing of the kernel leaves | No model, frame, type or exception. A throw becomes a `fault` refusal. |
| Definitions are named by id | The adapter keeps each model: a model cannot be posted between threads (KA-13). |
| A call is atomic | If one of its verbs is refused, the others are taken back. `undo` takes back one call. |
| Documented entries only | No `./step-support`, no `@internal` name, no deep import: the internal color setter bypasses history (KA-5). |

```ts
// One per document: New, Open and the reader each make their own, because a saved file that is opened again
// brings the ids the open document has. All share the kernel, which is loaded once with the host's writer.
// Every argument and result is plain data.
interface Geometry {
  // kernel: read from the kernel package's package.json at build time, as D006's BuildInfo does,
  // because no export names the kernel's version. meshFormat: MESH_FORMAT_VERSION.
  // writer: checked against the kernel's form before loadKernel, which throws on a bad one.
  stamps(): { kernel: string; meshFormat: string; writer: string | null }   // null before the start

  // Definitions: the adapter owns each kernel model, named by the definition's id.
  create(def: Id): void
  load(def: Id, saved: unknown, options?: { checked?: boolean }): Result<void>
                                                  // the kernel's tolerances kept; problems come back as notices.
                                                  // checked: D008's runner has validated these records already
  save(def: Id): unknown                          // the kernel's saved form, for D011
  copy(from: Id, to: Id): void                    // the same content and entity ids under a second id. The model is cloned
                                                  // when either is first edited, and `from` keeps its history
  release(def: Id): void
  health(def: Id): { problems: { message: string; kind?: EntityRef["kind"]; id?: Id }[]; openBodies: Id[] }
                                                  // for D009; open as `bodies` in the read model tells it

  // Edits: (def, operands, mode) => Promise<Result<Edit>>
  // mode: "commit" | "preview" (a dry run of the call's main verb) | "check" (canRun)
  // A preview resolves to a Preview instead of an Edit: display geometry only, because
  // a dry run returns a frame and keeps no model to query. The client draws it and discards it.
  // pushFace takes several calls, so its preview makes them all on a clone, and discards that.
  // A passed check is advice: canRun tests operands only, and said yes to a push
  // that would remove the solid (KA-7).
  //   drawLine, drawRectangle, drawCircle, drawArc, drawBox   draw.*                                   workaround 5
  //   pushFace                                                offset, extract, erase, unite, subtract,
  //                                                           insert, draw.*                           workarounds 1, 13, 14, 15
  //   insetFace                                               offset
  //   sweepProfile                                            sweep                                    workaround 2
  //   transform, applyMatrix                                  transformEntities, planTransform, move   workaround 10
  //   erase, extract                                          erase, clone                             workaround 6
  //   bringIn (from D016-6)                                   draw.*, insert, transformEntities, erase workaround 17
  //   combine (facets: "allow" | "refuse")                    unite, subtract, intersect, insert
  //     "refuse" passes the kernel's exactOnly, so the faceting engine never answers.
  //     Phase 1 keeps today's "allow", and the result names the engine that answered.
  // Workaround 7: face colors follow Edit.lineage until paint moves to D010's attributes (D018).

  // undo and redo each take back or replay one call, and are refused with D004's history.unreachable
  // when the kernel has no step for it (ARCH-10). D010 walks its recorded lineage backwards, so neither returns any.
  undo(def: Id): Result<void>
  redo(def: Id): Result<void>
  undoable(def: Id): number                       // workaround 8: how many kernel steps of it the undo list may hold, so that
                                                  // those of a refused edit fit beside them

  // Steps (D004; from D034-1). The adapter keeps the saved form that each definition had at the last call of `changed`
  // or `put`. Of a definition that `restore` loads, it is at first what was loaded. One that a command creates, loads or takes
  // over starts from nothing. Both calls work from that form, and then keep the new one.
  // For a definition that leaves the document the core asks for the change to nothing, so both changes hold every record.
  // Where another definition has the same label before and after the step, as for a fresh copy, the change is empty: the
  // records are found under the other.
  // A RecordChange here holds the kernel's own tables. The core adds the attributes of faces and edges.
  changed(def: Id): RecordChange                  // what the kernel would save now that differs from that form. No tables: nothing
  put(def: Id, change: RecordChange, side: "before" | "after"): Result<void>
                                                  // loads that form with this side of the change put in. A fault, with nothing
                                                  // changed, when the form does not hold the change's other side. After an
                                                  // `undo` that gave other records, the core first puts back what `changed`
                                                  // found, then the step

  // Plain records, never called at pointer rate. The first set is the 19 of 35 kernel queries
  // in use today, with classifyPointInBody and faceSurface. A design adds a query, an edit or another function by naming it
  // in its Kernel row. One the adapter computes itself also gets a register row and a probe.
  query(def: Id): ExactQueries
  readModel(def: Id): ReadModel
  onPatch(listener: (patch: ReadModelPatch) => void): void
}
```

- **Writer.** The host supplies a new writer at each start, in D010's form. The adapter refuses a writer this process has used before: returning to one reissued its ids, and the next draw returned `ok` and replaced an existing face (measured, COLLAB-6).
- **Steps.** `changed` gives the kernel's part of a step, and shows whether an `undo` gave the stored records ([ADR-0047](../decisions/0047-undo-follows-stored-changes.md)). `put` loads a definition as it was before or after a step, as no verb puts records into an open model.

### Results, refusals and notices

**Decision: one table maps every kernel code to a Plumbline code, sometimes several to one, and a test proves it complete.**

```ts
// D000's result shape, which D004 owns. This design fixes what comes from the kernel.
type Result<T> =
  | { ok: true; value: T; notices: Notice[] }
  | { ok: false; error: Refusal; notices: Notice[] }

interface Refusal {
  code: string                    // a Plumbline code, such as "geometry.too-far". Chosen by the adapter function and
                                  // the kernel's code: `offset` answers "too-far" for a push and for an inset
  // From the kernel's kinds, in order: operands, reference, geometry, loading, internal. The table gives 22 codes
  // another one. 18 of them are wrong calls, most of which the kernel puts down to the geometry.
  kind: "input" | "stale" | "geometry" | "unavailable" | "fault"
  // Kernel values and the call's operands, in meters and radians: { distance: 0.9144, stops: [-0.6] }.
  // The kernel states some angles in degrees, and the adapter converts them. It states some values only in its
  // sentence, such as the largest inset. The adapter reads them there, a contract case holds each such sentence,
  // and a value it cannot read is left out.
  data: Record<string, unknown>
  // For diagnostics only. A "fault" is reported with its cause (KA-7).
  kernel?: { verb: string; code: string; message: string; cause?: string }
}
interface Notice { code: string; level: "info" | "warning" | "error"
                   data: Record<string, unknown>; kernel?: { verb: string; code: string; message: string } }

interface Edit { lineage: Lineage[] }             // plus what the operation made and, for a Boolean, its engine
interface Lineage {                               // one per definition the call changed
  definition: Id
  created: EntityIds; removed: EntityIds
  became: { faces: Became[]; edges: Became[]; bodies: Became[] }
}
interface EntityIds { faces: Id[]; edges: Id[]; vertices: Id[] }
interface Preview {                               // what the commit would draw, where it differs from the current display
  definition: Id; removed: EntityIds
  faces: { id: Id; positions: Float32Array; normals: Float32Array }[]
  edges: { id: Id; points: Float64Array }[]
}
interface Became { id: Id; kind: "kept" | "split" | "merged" | "made" | "removed"; from: Id[]; fromOther?: Id[] }
```

Measured ([measurements](../reviews/2026-12/measurements.md)): the 14 verbs in use refuse with 107 codes, in 295 pairs. The table makes 41 of them.

- **Complete.** A test compares the table with the kernel's `refusalCodes(verb)`, so a new code fails the upgrade until it is mapped. At run time an unmapped code becomes `geometry.unlisted`, with the kernel's kind and sentence.
- **Values** are in meters and radians, never formatted text (BUG-22).
- **Sentences.** Until D009 words a code, the interface shows `kernel.message`.
- **Notices** map the same way, without a test, because the kernel lists none. A Boolean answered in facets gives a warning (KC-4).
- **Lineage** names faces, and from D010-3 edges, not half-edges. Vertices have none, and an edge healed from two pieces arrives as made, with no source (measured). D010 states the fallback.

### The read model and its spike

**Decision: the read model holds exact definitions in Plumbline's own shapes beside the display mesh, and is patched from what each kernel frame re-emits.**

```ts
interface ReadModel {               // one per definition, in its own coordinates; survives a structured clone
  definition: Id
  version: string                   // the definition version it shows (D010)
  faces: Map<Id, FaceRead>
  edges: Map<Id, EdgeRead>
  vertices: Map<Id, { position: Vec3; edges: Id[] }>
  bodies: Map<Id, { closed: boolean; faces: Id[] }>
  // closed: every face edge joins two faces, or a face with itself at a seam, which the kernel names once.
  // The adapter works this out, with a register row and a probe,
  // because the kernel's own answer turns to "open" once a loose line touches a corner (measured for D017).
}
interface FaceRead {
  body: Id; outline: Id[]; holes: Id[][]; edges: Id[]   // outline and holes are vertex ids, in loop order
  surface: { kind: "plane"; origin: Vec3; normal: Vec3 }
         | { kind: "cylinder" | "cone" /* axis, radius, angle */ }
         // Not translated yet (sphere, torus, ruled, spline): picks and snaps use the display mesh
         // and are marked approximate.
         // Approximate is any pick or snap whose ray, up to what it hits, passes a sampled surface or edge within the
         // error of its display, about a thousandth of its size. What it hits can be an exact face: beside the edge
         // where two cylinders meet, 2 to 7 of 1,000 rays named another face.
         | { kind: "sampled" }
  positions: Float32Array; normals: Float32Array        // display triangles. The normals also say
         // which way a curved face looks: `tangentPlane` can look into the solid after a Boolean (D003-8 adds a probe)
}
interface EdgeRead {
  start: Id | null; end: Id; faces: Id[]; wire: boolean; soft: boolean   // start: null on a dangling edge. soft: the kernel's own mark
  curve: { kind: "line" } | { kind: "arc" | "ellipse" /* center, axes, angles */ } | { kind: "sampled"; middle: Vec3 }
  points: Float64Array                                   // display polyline
}
// Sent with the change record of the same transition; the record itself still carries no state.
// Read again after a frame: what it lists, the edges of listed or removed faces, the ends of listed or removed edges,
// faces whose body changed, and all bodies. Only the first who asks gets that list, so the adapter alone takes frames.
// A number has changed when it moved by over 1e-12 m: an unchanged circle can come back with other last digits.
// Applied in order: `from` must equal the version of the copy it patches.
interface ReadModelPatch {
  definition: Id; from: string; to: string
  faces: { set: [Id, FaceRead][]; remove: Id[] }        // edges, vertices and bodies likewise
}
```

A *frame* is the kernel's display output: triangles and lines by entity id, and a list of those it drew again.
After each commit, undo or redo the adapter takes a frame, reads the records on and around that list again, and sends those that differ from its copy as one patch per definition.

**Decision: the first Phase 1 work item is a spike that must pass four tests before tools move onto the read model.**

| Test | Pass |
| --- | --- |
| Coverage | Each kernel read on pointer move today (`infer`, `pickWorld`, tool `move` handlers) comes from the read model, or is listed as a core query. |
| Agreement | On boxes, cylinders, cones, arcs and faces with holes, 1,000 seeded rays name the face `pickFace` names, and snaps match the kernel's points within 1e-9 m. |
| Patching | After 200 random edits with undo and redo, the patched copy equals one built afresh, and patches hold only changed records. |
| Worker | The core commits, undoes, previews and patches in a browser worker, in each engine [D005](D005-quality-engineering.md) tests. |

The [spike](../reviews/2027-01-read-model-spike/README.md) of 1 January 2027 passed. Costs: 2,400 flat faces, Chromium.

| Result | Cost | What failed, and the fallback |
| --- | --- | --- |
| Coverage: passed | A pick: 0.4 ms | 3 of 11 functions make previews: core queries. |
| Agreement: passed | Exact surfaces and edges, not triangles | Up to 5% of rays beside sampled geometry named another face: marked approximate, a press asks the core. |
| Patching: passed | 5.3 ms; 66 ms when undo lists every face | Reading only listed records: those around them also. |
| Worker: passed in three engines | First read model: 106 ms, 47 ms to arrive, 5 MB. A patch: 0.3 ms | None. D007 decides the move. |

### Workarounds and probes

**Decision: each workaround is one adapter function with one probe, and a failing probe blocks the upgrade until the workaround is retired or its entry corrected.**

The interface above names the function for each live row of the [register](../architecture/kernel-workarounds.md).
A probe asserts the kernel behavior its row describes, so it fails once the workaround is no longer needed.
The upgrade then removes the workaround and retires its row, or corrects both if the kernel only misbehaves differently.

**Decision: a push leaves the faces beside it in place, and joins solids (BUG-9, [ADR-0050](../decisions/0050-a-push-keeps-the-faces-beside-it.md)).**
Beside a flat face, the mode `push` of `offset` gives an open body without a notice (measured).
So what the face touches decides: no solid, the mode `wall`; only solids, `push`; both, a solid of its own, united with the model.
When one gives no solid, the next is tried, and D001-10 warns when none does.
A solid with flat faces on it counts as closed.
A floor inside a ring stays too, joined to the walls ([ADR-0051](../decisions/0051-no-automatic-groups.md)).

### The contract suite

**Decision: one Node suite, required on every pull request, states what Plumbline relies on.**
Its cases are plain functions, so D005-8 also runs them in a page.

| Part | Asserts |
| --- | --- |
| Surface | Every kernel name Plumbline imports exists, and the export list equals a stored list. |
| Behavior | One history step per verb, ids kept by `clone` and load, and the mesh format's date (ARCH-6). A refused verb or a dry run changes nothing. The lineage cases D010 relies on. |
| Guards | The cases of KA-18, an invalid writer, and a writer named twice. |
| Probes and codes | One probe per register row, and the stored pairs of verb and code. |

Results are compared by counts, volume and code, never by ids, which differ per session (KC-14).

### Pins and upgrades

**Decision: Plumbline takes every upstream release, one pull request each, and by default ships no more than one kernel release behind.**
All kernel packages share one exact version, because each add-on requires exactly its kernel (KC-13).

1. Confirm every package in use is published at the new version.
2. Read the release notes and the declaration diff of the names Plumbline imports.
3. Bump them all in a pull request that changes nothing else, shipped as its own release.
4. Run the contract suite: fix the adapter, settle failing probes, map new codes.
5. Run D011's file fixtures, the acceptance suite and D007's benchmark.
6. If saved files change, mark the release a `barrier` to rollback ([D006](D006-release-delivery.md)): an older kernel drops newer records silently (KC-3).

- **Early warning.** A weekly job builds the kernel from upstream `main`, not the preview, which held none of the 0.2.0 removals (KC-2), and runs the suite on it. It updates one issue and gates nothing. The build takes minutes.
- **No copy of the source** is kept: it is read where it is published ([ADR-0049](../decisions/0049-no-copy-of-the-kernel-source.md)).

### Upstream requests

**Decision: gaps are reported upstream from one list, each with a runnable case, and security gaps through the kernel's private channel.**
The list is `docs/architecture/kernel-requests.md`, to which other designs add.

| Request | Evidence |
| --- | --- |
| A push beside other faces closes the solid | BUG-9 |
| `sweep` keeps the drawn profile; closed paths; upright arcs | KA-1, KA-19 |
| Copy faces and edges between models | FEAT-6 |
| A verb that sets face attributes | KA-5 |
| A history option on `clone` and `loadModel` | ARCH-10 |
| A mirror verb; a section verb | FEAT-10, KA-10 |
| Lineage for vertices and healed edges | Measured, D010 |
| A writer named again does not reissue ids | Measured |
| Refusal values as data; no console output | BUG-22, KA-18 |
| The kernel's version at run time | Measured |
| The loader gap, reported privately | SEC-4 |
| Display records kept after every edit | PERF-16 |

### Built above the kernel

**Decision: what the kernel lacks is built above it, by the design that owns the feature (KA-10).**
These are guides ([D014](D014-inference-guides.md)), mirror, face reversal and soft edges (D015), nesting, tags and hiding ([D016](D016-objects.md)), section cuts ([D017](D017-sections.md)), textures ([D018](D018-materials.md)), and dimensions and text ([D019](D019-annotations-quantities.md)).

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | One adapter that owns the models and exchanges only plain data | A kernel break stops in one folder, and the core can run in a worker. | Kernel types above the adapter. |
| 2 | Several kernel codes may share a Plumbline code; a test proves the table complete | Codes churn: 60 of 384 pairs went and 88 came in one release (KC report, Measurements). | One code per kernel code. |
| 3 | A Boolean reports its engine, and refusing facets is an operand | A round wall must not become facets unannounced (KC-4). | Dropping the engine, as today. |
| 4 | A failing probe blocks the upgrade | Workarounds are removed, not fossilized (KC-6). | Report only. |
| 5 | Take every upstream release | Security fixes reach only the newest (KC-8). | Monthly. Only when needed. |
| 6 | Documented entries only | The internal setter broke undo (KA-5). | The internal placed sweep (KA report, question 2). |
| 7 | A push leaves the faces beside it in place and joins solids ([ADR-0050](../decisions/0050-a-push-keeps-the-faces-beside-it.md)). | The owner's words. It gives a closed solid (measured). | Group them. Warn only (D001-10). Refuse the push. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. D011 places the stamps and the kernel's saved form. |
| Performance | The spike measures read-model memory for D007. |
| Security and privacy | The loader gap is reported privately, and [D008](D008-security-privacy.md) isolates loading. Kernel state is process-wide, so a server gives each user a process ([D031](D031-agents.md)). |
| Accessibility | Codes with data can be translated ([D025](D025-accessibility-i18n.md)). |
| Help and documentation | The requests page. D003-9 rewrites [D027](D027-documentation-system.md)'s upgrade runbook. |
| Tests | The contract suite, and read-model equality under random edits. |
| Kernel | All experimental, stable by 2027-Q2: `loadKernel({ writer })`, `Model` and its `clone`, `MeshHistory`, the 14 verbs in use with `dryRun` and `exactOnly`, `planTransform`, `canRun`, `refusalCodes`, `undo`, `redo`, `query`, `tessellate().frame()` with its re-emitted ids, `saveModel`, `loadModel`, `validate`. Largest case verified, by this design: 2,460 faces, in Node. Without re-emitted ids, the adapter rebuilds the whole read model. Without another, Plumbline stays on the pinned kernel. |

## Risks

| Risk | Response |
| --- | --- |
| Upstream breaks its API again. | Only the adapter changes, and early warning shows it first. |
| Upstream stops (KC-7). | The published packages remain. D011 keeps a STEP copy. |
| A security fix comes only with a break. | It is taken with the break, by the upgrade runbook ([ADR-0049](../decisions/0049-no-copy-of-the-kernel-source.md)). |
| The spike fails in an engine, or a read fails its test. | The core stays on the page, and the failed read stays a core query. |
| Upstream does not answer requests. | Workarounds stay, with their probes. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D003-1 | Kernel contract suite in Node, with a probe for each of the ten register rows | 0 | M | None | It passes on kernel 0.2.0 and covers every kernel export `app.js` uses. |
| D003-2 | Upgrade gate in CI: the suite, lockstep versions, stored export list | 0 | S | D003-1, D005-1 | Bumping one kernel package alone, or dropping a name Plumbline uses, fails CI. |
| D003-3 | Upstream requests page; first reports filed | 0 | S | D003-1 | Each request names a runnable case and an upstream reference, or why it is not filed. |
| D003-4 | Push/Pull beside faces in its plane gives a closed solid | 0 | M | D003-1, D001-10 | The six measured cases end closed with their measured volumes, and BUG-9's window cut succeeds. |
| D003-5 | Spike: the read model, and the core in a worker | 1 | M | D003-1, D005-8 | This design records each test's result, its costs, and the fallback for any that failed. |
| D003-6 | Adapter core: definitions by id, results, code table, writer, stamps | 1 | M | D002-2, D003-1 | `undo` and `redo` are called only in the adapter, and the code table equals `refusalCodes`. |
| D003-7 | Workarounds 1 to 10 as one function each | 1 | M | D003-6 | No verb is called outside the adapter, and each register row names its function. |
| D003-8 | Read model built and patched; display, picking and inference read it | 1 | L | D003-5, D003-6, D002-7, D010-3 | The Patching and Agreement tests pass in CI, and no code outside the adapter calls a kernel query. |
| D003-9 | STEP and flat-pattern output wrapped, kernel imports closed, upgrade runbook rewritten | 1 | M | D003-7, D003-8, D027-6 | D002's structure check finds kernel imports only in `core/kernel/`, and one upgrade, real or rehearsed, has followed the runbook. |
| D003-10 | Early-warning run | 1 | M | D003-1, D005-1 | The job has run the suite on upstream `main` and reported. |

## Open questions

The owner accepted both recommendations on 31 December 2026.

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | May a Boolean fall back to facets on a curved wall? | Silently. With a notice. Only on request. | Only on request, in D015's Boolean variants. With a notice until then. |
| 2 | Is moving a push's neighboring faces into a group acceptable? (ADR-0050 and ADR-0051 changed it.) | Group them. Refuse the push. Warn only. | Group them, with a notice. |

## Changes after acceptance

| Date | Change | Agreed |
| --- | --- | --- |
| 2026-12-31 | Both open questions are marked as answered. "Upstream requests" says that a channel to the maintainers exists, where it was an assumption. One sentence lost three words, to stay within the word limit. | The owner answered "Build all of it", which accepts the recommendations, and said that the channel exists (owner decision 5). |
| 2027-01-01 | The moved faces and their lines are erased in one kernel call, or one after the other where the kernel refuses that. The second way refills more holes, and the new face can take the place of the pushed one. Their loose lines go along, because one that stays keeps the solid open (measured for D003-4). | Corrections found while building D003-4. |
| 2027-01-01 | "The read model and its spike" holds the results of D003-5. They correct what is read again after an edit, the rule for a closed body at a seam, when a pick is approximate, when a number counts as changed, and the record of a sampled curve, which gains its middle. The review replaces the earlier measurements in Node. | Corrections found by the spike that this design asks for. |
| 2027-01-01 | Kernel 0.2.1 ends rows 3, 4 and 9 of the register, so the interface no longer names them, and `insert` joins it. Rows 6 and 7 no longer describe a missing verb, so the sentence about their probes is gone. | Corrections found in the upgrade to kernel 0.2.1. |
| 2027-01-01 | The interface gains `copy`, which Make Unique and a copied group use. The kernel model is cloned only when one of the two definitions is edited. | Follows from [ADR-0042](../decisions/0042-a-group-is-placed-once.md), the owner's "yes change D010 and D016 as you suggest". |
| 2027-01-02 | The interface gains `changed` and `put`: the records that an edit changed, and putting a change into a definition. Before, `Geometry` saved and loaded whole definitions only. | The owner answered "Yes" to changing D000, D003, D004, D005 and D010 for the new undo. [ADR-0047](../decisions/0047-undo-follows-stored-changes.md). |
| 2027-01-02 | No copy of the kernel's source is kept. Before, a mirror held it at each pinned tag, and a fix could be built from it. Changes the Summary, "Pins and upgrades", two risks and D003-10. The early warning stays, and runs the suite on what it builds. | The owner answered "Why do you need a copy? You should have access to the full source history in the repo." [ADR-0049](../decisions/0049-no-copy-of-the-kernel-source.md). |
| 2027-01-02 | A push no longer moves the faces beside it into a group. They stay in place, and solids are joined, in the way that gives a closed solid. The interface names the calls and workarounds of `pushFace`, and its preview on a clone. | The owner's words on [issue #454](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/454): "Make the push pull change as I described." [ADR-0050](../decisions/0050-a-push-keeps-the-faces-beside-it.md) quotes them in full. |
| 2027-01-02 | The counts are those of kernels 0.2.1 and 0.2.2. New are the 22 codes of another kind, `geometry.unlisted`, the kernel's words in a notice, the limits of notices and `undoable`, and lineage of faces first. | Corrections found while building D003-6. |
| 2027-01-02 | A floor inside a ring no longer moves into a group of its own. | The owner's words on [issue #479](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/479): "In general groups should not be automatically created." [ADR-0051](../decisions/0051-no-automatic-groups.md). |
| 2027-01-02 | The interface names `bringIn` and its workaround 17 where it named `copyOutlines`. It puts in, draws or moves in every loose shape, and not outlines alone. | The owner's words on [issue #479](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/479), above. |
| 2027-01-02 | The packages were built from source, three times, in 3 to 5 minutes on four busy cores. Before: "Not verified". | A correction of fact. |
