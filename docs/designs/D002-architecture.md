# D002 Code architecture: modules, layering, language and build

| | |
| --- | --- |
| Status | Accepted |
| Area | Foundations |
| Phase | 1 |
| Depends on | Phase 0 work of D001, D003, D005 and D006 |
| Addresses | 2026-12 review: ARCH-4, ARCH-5, ARCH-14, ARCH-16, ARCH-18, ARCH-19, ARCH-21, ARCH-22, API-3, DOCS-15, COLLAB-4, ECO-6, ARCH-17, API-4, OPS-8, OPS-9 |
| Tracking issue | [#7](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/7) |

## Summary

Plumbline's one 2,784-line module becomes typed modules in layers, checked in CI against one list.
The core runs without a page, and the client reaches it only through plain data and promises.
The language becomes TypeScript limited to erasable syntax, and the build bundles application code with source maps.
Eleven steps make the move, and each ships and changes structure only.

## Problem

In `app.js`, 96% of the references between its 14 sections point to an earlier section (ARCH report), but nothing enforces that.

- **It cannot load without a page**: importing it creates the renderer and attaches 24 listeners (ARCH-4, API-3).
- **The document layer calls the interface** (ARCH-5), and twelve operations aim at the user's open group (COLLAB-4).
- **State has no owner**: `state` is written at 25 sites, and one pair of refresh calls is repeated in six places (ARCH-16).
- **Nothing is typed or named**: over 830 strict type errors (ARCH-14), comments on 30% of declarations (DOCS-15), 80 unnamed tolerance literals (ARCH-21).
- **The build ships source as written** (ARCH-19), five functions hold most of the branching (ARCH-18), and leftovers mislead (ARCH-22).

## Goals

1. The core runs in Node with no page (OPS-8), proven at every merge.
2. CI refuses an import the layer list does not allow.
3. Every module passes a strict type check, and each boundary shape is declared once.
4. Every piece of state has one owner, and no view is refreshed by hand.
5. `app.js` is gone, and no step changed behavior.

## Non-goals

- The contents of the layers: [D003](D003-kernel-boundary.md), [D004](D004-command-model.md), [D015](D015-modeling-tools.md), [D022](D022-interface-shell.md) and [D029](D029-scripting-headless.md).
- How tests run, and which linter and formatter: [D005](D005-quality-engineering.md).
- File names, hashes, deployment, flags and admitting a dependency: [D006](D006-release-delivery.md).
- What loads on demand, size budgets, the kernel's `/core` entry (PERF-12) and the worker decision: [D007](D007-performance.md).

## Design

### What stays the same

**Decision: Plumbline remains static files with no interface framework, and no step changes what a user sees.**
The second rule of [ADR-0005](../decisions/0005-plain-javascript-modules-no-interface-framework.md) stands until D022's spike.

### Layers

**Decision: one package, with one `src/` tree in four groups, described by a layer list kept as data.**

| Layer | Folder | Holds | Packages it may import |
| --- | --- | --- | --- |
| Base | `base/` | Results, ids, math, units, tolerances, store, schemas, host interface | The schema library |
| Kernel adapter | `core/kernel/` | D003 | The kernel and its format packages |
| Document model | `core/document/` | D010 | None |
| Formats | `core/formats/` | D011, D028 | None |
| Commands | `core/commands/` | D004 | None |
| Public API | `core/api/` | D004, D029 | None |
| Session | `client/session/` | The client's stores | None |
| View | `client/view/` | D007, D020, D024 | three.js |
| Tools and inference | `client/tools/` | D014, D015, D023 | three.js |
| Shell | `client/shell/` | D022, D026 | None |
| Browser host | `hosts/browser/` | Start, stop, storage (D012), test hook | From D028-3, a PDF library |
| Node host | `hosts/node/` | Test start-up, later D029's command line | Node's built-in modules; from D031-3, the agent protocol's package |

Base and core import no three.js: a placement is 16 numbers.

```ts
// src/layers.json: one entry per layer, lowest first.
// The compiler project of each layer and the architecture page (D027-8) are generated from it.
interface Layer {
  id: string          // "core.kernel"; never changes
  title: string       // "Kernel adapter"
  summary: string     // one sentence
  design: string      // "D003"
  path: string        // "src/core/kernel"
  imports: string[]   // ids of earlier layers it may import; client and hosts list no core layer but core.api
  packages: string[]  // third-party packages it may import
  runsIn: "anywhere" | "page" | "node"
  strict: boolean     // false only while the layer is being moved
  starts?: string[]   // scripts that the browser starts itself: they act as they load, and nothing imports them
  free?: string       // only for what is still in app.js: the work item that ends the exemption from all rules
}
// The baseline, in the same file: violations still tolerated.
// One entry for a file and a rule. `count` keeps a second violation from hiding behind the first; removedBy: a work item.
interface BaselineEntry { file: string; rule: string; count: number; removedBy: string }
```

### Rules and what holds each

**Decision: each rule is held by the compiler, by our own structure check, or by a named test.**

| # | Rule | Held by |
| --- | --- | --- |
| 1 | A layer imports only the earlier layers and the packages its entry allows, through each layer's `index.ts`. | Structure check |
| 2 | Base and core run anywhere: they use no page or Node feature, and take time and ids from the host. | Compiler, structure check |
| 3 | Importing a module only declares; `start()` starts things and `stop()` undoes them. | Node imports every module; a browser test starts, stops and starts again |
| 4 | State lives in objects made by a factory, never in a module. | A Node test runs two cores side by side |
| 5 | Commands, queries and events cross `core/api` as plain data that survives `structuredClone`, a deep copy. Every command and query returns a promise. | Tests copy every argument, result and event |

Measured for this design ([measurements](../reviews/2026-12/measurements.md)) in a trial tree: the compiler alone accepted three of nine seeded violations, and a 48-line structure check refused fourteen of fourteen.

Rules apply from the first step, and the baseline lists what today's code still breaks.
The check fails on an unlisted violation and on a stale entry, so the list only shrinks.

### Language

**Decision: TypeScript, limited to syntax that can be erased (owner decision 3), on the current compiler line, 7.x.**

Erasable means that deleting the type annotations leaves the JavaScript that runs.
The compiler only checks: the bundler removes types for the page, and Node runs the sources as written, so a test needs no build (measured).
Lint rules that read types still need the 6.0 line (ECO-6), so D005 does without them.

The owner chose TypeScript on 1 January 2027 ([ADR-0024](../decisions/0024-typescript-sources-and-a-two-stage-build.md)).

### The core boundary and the host

**Decision: the core has one entry, and takes everything else it needs from a `Host` object.**

```ts
// base/host.ts: declared in base, implemented by each host, which also wires the layers together.
interface Host {
  clock: { now(): number }   // milliseconds since 1970, for stamps; never for logic
  ids: { next(): string }    // never reused: the writer's name and a count (D010). A test may supply its own
  writer: string             // the session's name: new and random at each start, never one this process has used (D003)
  flags: Readonly<Record<string, boolean>>   // resolved by the host from D006's flag table
  images?: ImageService      // decoding and encoding pictures (D018, D028)
  runner?: Runner            // the separate worker that reads and converts files from outside (D008-7)
}
// A host that lacks an optional service omits it, and a command that needs it is refused with a code.
// Storage is not here: it is a host service that subscribes to the core's events (D012).

// core/api/index.ts
function createCore(host: Host): Promise<Core>   // the members of Core: D004, D029
// A host may run the core in a worker behind the same interface (D007 decides).
// Kernel state is process-wide (D003): cores in one process share the kernel, so rule 4 covers our state, not the kernel's.
```

### State and stores

**Decision: every piece of state has one owner, and a view hears of a change by subscribing to a store, never by being called.**

| Kind | Today (ARCH report, Appendix A) | Owner | Changed by |
| --- | --- | --- | --- |
| Document | `doc` with the units, each part's model and colors | Core document model (D010) | Commands |
| History and queue | `history`, `chain`, `previewToken`, kernel history | Core (D004) | The executor |
| Session | The rest of `state`, `selection`, `cam`, snap memory, `pointer`, tool fields | Session store; what only one module uses stays in it | Actions and tools |
| Device preference | `plumbline.prefs`; the theme, read back from the page | Preference store | Settings |
| Derived | Display buffers, `placements`, overlays, status line, panel, autosave copy | Rebuilt, never read back | Subscribers |

```ts
// base/store.ts
interface Store<T> {
  get(): T                       // never changed in place; frozen in tests
  set(next: T): void             // replaces the value, then notifies
  subscribe(listener: (next: T, previous: T) => void): () => void   // returns "unsubscribe"
}
// Listeners run in order, after the change is complete.
// One that throws is reported (D009) and the others still run.
// A listener does not set the store that is calling it.
// A view marks what changed and draws on the next frame, so it never reads half an update.
```

The client has three stores: the session store, the preference store and the *document mirror*.
The mirror is a read-only copy of the document's definition records, instances, document objects and settings, kept beside each definition's read model (D003).
It follows each change record (D004), or each interim event until D004 lands.

```mermaid
flowchart LR
    tools[Tools and actions] -->|commands| core[Core]
    core -->|results| tools
    tools -->|set| session[Session store]
    core -->|change records| mirror[Document mirror]
    core -->|change records| session
    core -->|change records| storage[Storage in the host]
    mirror --> view[View]
    mirror --> panels[Panels]
    session --> view
    session --> panels
    prefs[Preference store] --> view
    prefs --> panels
```

Storage subscribes in the host, so a failing panel cannot cancel a save (ARCH-5).
After each change record the session store drops what was removed and follows what each selected entity became.

### Schemas

**Decision: each command, query, result, event, file and message is declared once, as a schema written in TypeScript with zod, the schema library the kernel already brings into the bundle.**

Each schema gives the static type, a run-time check and the published JSON Schema.

```ts
// base/schema: what the designs write as Schema<T>, made with zod.
interface Schema<T> {
  check(value: unknown): Result<T>   // the result shape of D003; a refusal names each problem and its path
  json(): JsonSchema                 // published by D011 for files, and by D029 for programs
}
type JsonSchema = Record<string, unknown>
```

The check refuses unknown keys, except where a file schema must preserve them (D000 rule 9, [D011](D011-file-format.md)).
Only `base/schema` imports the library, and it switches code generation off as it loads, the one exception to rule 3.
The library's own file holds that switch, so it comes first even where the kernel loads first.
The adapter loads the kernel on demand.

The order matters: the kernel builds its schemas as it loads, so a later switch does nothing.
Set first, it ended the policy violation of SEC-13 in a trial page ([D008](D008-security-privacy.md)), and kernel verbs were as fast (measured).
Today's bundle already holds the library, so D011-1 can use it in Phase 0.

### Build

**Decision: the build has two stages: first one file per library, then the application code from `src/`, split at on-demand imports.**

| The build emits | From | Note |
| --- | --- | --- |
| Page entry and on-demand chunks | `hosts/browser` | Minified; D007 decides what is split off |
| Library files | The kernel with its format packages; three.js; the schema library | Unchanged until that library changes |
| Source maps | Every script | The kernel's is 13.8 MB: D006 decides which are deployed |
| Build record | The bundler's inputs for each output | For D006's notices and D007's size budget |

The STEP package shares one file with the kernel, because built apart it holds a second copy of 2.4 MB of it (measured).
D002-1 removes the committed `vendor.js` and its drift check (D006's open question 1).
New dependencies, under D006's admission rule: three.js's type declarations for development, and the schema library.
The compiler arrives with D005-3.

### Conventions

- **Results, not exceptions.** An expected failure is returned (D004), and a `throw` is a bug.
- **Named tolerances.** `base/tolerances` gives each a name, a unit and a basis, and a Node test compares them with `KERNEL_TOLERANCES`. The structure check refuses a number with a negative exponent elsewhere: all 80 of today's literals have that form (measured).
- **Named colors.** Scene colors move to one table in the view, which [D024](D024-visual-design-rendering.md) turns into tokens.
- **Headers and names.** Each module opens with its responsibility and its invariants, and code uses the [glossary](../glossary.md)'s words. No id of ours holds a colon (D030).
- **Limits.** 120 characters a line and complexity 15 a function, held by D005's formatter and linter. D005's linter flags 24 of today's functions (measured for D005): each is split after its move, in its own change, or excepted by name.

### Migration

**Decision: rules first, then moves, and the core leaves `app.js` before the client.**

Until its last section moves, `app.js` is one layer that may import anything.

- **Before the moves**, sections 4 and 5 stop calling the page: they emit two interim events and return results, and display, panel and autosave subscribe. This replaces D001-7's guard. D004 replaces the events with change records.
- **Operations stop touching the session** (COLLAB-4): each takes its group and targets as arguments and returns what it made, and the session updates the selection.
- **The action table**: today's 24 `commands` move to `client/shell` as `actions`, each with a title and a summary (full table: D022).
- **`window.plumbline`** becomes a test hook: one module of the browser host that returns copies (ARCH-17, API-4). D005 names its members, and D029 replaces it.
- **What remains** in the baseline after D002-11 is for D003, D004 and D029-1 to remove: kernel reads outside the adapter, operations that take live objects, and the client's calls to the adapter.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | TypeScript, erasable syntax only, compiler 7.x. Replaces the first rule of ADR-0005. | Shapes are checked where they are written, and Node runs the sources unbuilt. | JavaScript with type comments: wordier, and it is bundled anyway. Full TypeScript: tests need a compile step. |
| 2 | One package; layers listed as data and held by our own check; a baseline that only shrinks | One product, one release. The check holds what the compiler lets through. | A package per layer. Compiler projects alone. A lint plugin. Rules only at the end. |
| 3 | Plain data and promises at one entry; no three.js in the core | One core serves page, worker, Node and tests. | Calls on live objects: no worker, no safe copies. |
| 4 | A small store in `base` | No dependency, and any interface library can bind to it (D022). | A state library. Untyped page events. |
| 5 | Schemas in TypeScript, with the library already shipped | One source, and nothing new is shipped. | JSON Schema by hand: the usual validator generates code, which the policy forbids (ECO-7). Types as the source: they vanish at run time, so each check would have to be generated. |
| 6 | A two-stage build with today's bundler. Replaces the third rule of ADR-0005. | One pass split a trial tree into 239 files, two stages into six (measured), and a new release need not download the kernel again. | One bundle. Another bundler now: D007 may trial one. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. D011 publishes its schema from this source. |
| Performance | Minified, today's `app.js` shrinks from 151,603 to 87,416 bytes (measured). |
| Security and privacy | No code is generated at run time. A new package needs an edit to the layer list. The test hook returns copies. |
| Accessibility | None. |
| Help and documentation | `AGENTS.md` gains the rules, and D027 generates the architecture page from the layer list. |
| Tests | The structure check and the tests named under Rules join D005's required checks. |
| Kernel | `loadKernel` outside a page: experimental, stable by 2027-Q2; verified to 2,460 faces in Node (D003), and to 2,400 in a worker of three browser engines (D003-5); without it the core stays in the page. Type declarations: mostly experimental (kernel decision 306); without them the adapter declares its own. `KERNEL_TOLERANCES`: experimental, same date; without it the named values stand alone. Its zod dependency: if it ends, Plumbline ships its own copy. |

## Risks

| Risk | Response |
| --- | --- |
| A move breaks behavior no test covers. | D005 hardens the suite first, and moving and rewriting are separate changes. |
| The move stalls halfway, or typing the tools costs more than expected. | Each baseline entry names its removing work item. A layer may keep `strict` off until the last step. |
| Not verified: build and checks on the real application; browsers other than Chromium. | D002-1 and D002-2 run the suite on the built files. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D002-1 | The `src/` tree and the two-stage build with source maps, after one formatting-only commit (OPS-9) | 1 | M | D001, D005, D006-4 | The suite passes on the built files, two builds are byte-identical, and no built file is committed. |
| D002-2 | Layer list, structure check and baseline | 1 | S | D002-1 | CI fails on each seeded violation and on a stale baseline entry. |
| D002-3 | The core stops calling the page: interim events, results, targets as arguments | 1 | M | D001, D005 | Sections 1 to 5 use no name from a later section and no session state, and a throwing subscriber leaves the edit committed and the autosave scheduled. |
| D002-4 | Sections 1 to 3 become `base`, `core/document` and `core/formats`, strictly typed | 1 | M | D002-2, D002-3, D003-1 | D005's save-and-load tests pass against them in Node. |
| D002-5 | Sections 4, 5 and 13 become `core/commands` behind `core/api`; `base/schema`; the Node host | 1 | M | D002-4 | In Node, editing one core's document leaves a second core's unchanged, the founding brief's five volumes are reproduced, and no function is made from text. |
| D002-6 | Plain-array math in `base` replaces three.js in base and core; an instance's matrix becomes 16 numbers (D010) | 1 | L | D002-5 | No base or core module imports three.js, and the Node tests and the suite pass. |
| D002-7 | The three client stores | 1 | M | D002-5 | A test changes the selection and sees overlay and panel update, and no code calls a refresh by hand. |
| D002-8 | Sections 6 and 7 become `client/view` | 1 | M | D002-7 | The modules import in Node, and `stop()` releases the renderer and every listener that `start()` made. |
| D002-9 | Sections 8 to 10 become `client/tools` | 1 | L | D002-8 | Each tool is one module, and the suite passes. |
| D002-10 | Sections 11, 12 and 14 become `client/shell` and `hosts/browser`, with the action table (D022's ids) and the test hook | 1 | M | D002-9 | `app.js` is gone, the action table loads in Node, a page started twice holds one set of listeners, and the hook returns only copies. |
| D002-11 | Conventions held by checks: tolerances, colors, headers, limits, every layer strict | 1 | L | D002-6, D002-10 | No tolerance literal stands outside `base/tolerances`, every module has a header, no layer has `strict` off, and ARCH-22's leftovers are gone. |

## Open questions

The owner accepted the recommendation on 1 January 2027.

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Does anyone use `window.plumbline` from the console? | Nobody. Someone does. | Assume nobody: the README does not mention it. |

## Changes after acceptance

| Date | Change | Agreed |
| --- | --- | --- |
| 2027-01-01 | The switch for code generation is in the library's own file. As a module of its own it ran too late: the kernel's file loads, and builds its schemas, before the first line of the application runs. | A correction found while building D002-1. |
| 2027-01-01 | D002-1 comes in four pull requests, because merging makes one commit of each: what the work needs first, the format, the tree with the build, and TypeScript. The maps of the libraries stay in the folder of the first stage, as D006 says. | A correction found while building D002-1. |
| 2027-01-01 | The entry of a layer may also have `starts` and `free`, and one of the baseline has a `count`. The page's first script and the runner's worker have to act as they load, so they are named and nothing may import them, and rule 3 holds for every module that is imported. | A correction found while building D002-2. |
| 2027-01-01 | The structure check also refuses files that load themselves through others, a script whose name ends in anything but `.js` or `.ts`, and, as a module loads, a method of an imported schema: `z.optional(Id)` instead of `Id.optional()`. | A correction found while building D002-2. |
| 2027-01-01 | The open question is marked as answered. "Language" says that the owner chose TypeScript, where it said what would follow from the other choice. | The owner answered "Yes, go straight on", which accepts the recommendation, and "Yes, TypeScript". |
| 2027-01-01 | The row about the kernel says that it was also verified in a worker, in three browser engines. | Measured in the trial of D003-5. |
| 2027-01-01 | The session, not the calling action, updates the selection. Until D004 replaces them, rule 5 is broken in two ways. This item adds two functions, `fits` of `replaceDocument`, because no listener can refuse a document, and `edited` of `removeIfEmpty`, which answers on the queue, to those that `push`, `transform` and `arrayCopies` already take. And the interim events carry the live transaction and live instances. The units are in `doc`. | Corrections found while building D002-3. |
| 2027-01-01 | The comments on `ids` and `writer` say that an id is the session's name and a count. | Follows from [ADR-0044](../decisions/0044-ids-are-a-session-name-and-a-count.md), accepted by the owner. |
