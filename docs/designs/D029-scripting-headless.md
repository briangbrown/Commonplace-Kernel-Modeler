# D029 Scripting API and headless runtime

| | |
| --- | --- |
| Status | Proposed |
| Area | Platform |
| Phase | 1 to 5 |
| Depends on | D002, D003, D004, D005, D006, D008, D009, D010, D011, D012, D013, D022, D027, D028 |
| Addresses | 2026-12 review: API-4, API-13, ARCH-17, DOCS-10, SEC-9, API-3, FEAT-18 |
| Tracking issue | [#34](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/34) |

## Summary

Programs get one documented interface to a document: commands, queries and events as plain data, with its own API version.
The tests, scripts, a command-line tool and agents use it.
A script runs cut off from stored work and the network, can be stopped, and undoes as one step.
A macro is recorded as script text, and files can be checked, converted and edited without a browser.
The interface is experimental from Phase 1, and stable as API 1.0 in Phase 5.

## Problem

- **The only way in is a test hook.** `window.plumbline` exposes 29 members, the live document and the whole kernel among them, with no API version (API-4, ARCH-17, SEC-9).
- **Using it breaks undo.** After one rectangle through `ops` and one through the kernel, undo named the first and removed the second (API-4).
- **It passes on a third party's interface.** `rectangle` and `circle` return kernel results unchanged, and every kernel entry is experimental (API-13).
- **Nothing programmable has a reference or a promise** (DOCS-10).
- **Nothing runs without a page,** so there is no automation (API-3, FEAT-18).

## Goals

1. One interface serves tests, scripts, the command line and agents, and names no kernel or rendering type.
2. A script written for API 1.0 runs unchanged in every later 1.x.
3. A script in the application reaches the open document and nothing else.
4. A run undoes in one step, and one that fails or is stopped changes nothing.
5. Node can check, describe, convert and edit a document file.

## Non-goals

- The command model: [D004](D004-command-model.md). Ids and references: [D010](D010-document-model.md). The threat model and page policy: [D008](D008-security-privacy.md).
- Third-party packages: [D030](D030-extensions.md). Agent tools, transport and approval: [D031](D031-agents.md).
- Kernel access for programs, even marked unstable as API-13 suggests: it would break at kernel upgrades and bypass undo. A missing verb becomes a command.
- Scripts that live in documents or start by themselves.
- Script control of the camera, tools or dialogs, imported libraries, and languages other than JavaScript.

## Design

### What stays the same

`Core` (D004) remains the only way to change a document, and tools keep calling it.

### One interface, made for each caller

**Decision: a program never receives `Core`; it receives an `Api`, a narrower view that the host makes for one caller.**

```mermaid
flowchart LR
    script["Script in a sealed frame (D008)"] -->|messages| api["Api, one per caller"]
    console[Browser console] --> api
    node["Node package, command line"] --> api
    agent["Agent server (D031)"] --> api
    api -->|commands, queries| core["Core (D004)"]
    core -->|change records| api
    client[Client and storage] --> core
```

```ts
// core/api. Arguments and values are copies: JSON, except a file's bytes. Meters and radians.
function createApi(core: Core, caller: Caller): Api

interface Caller {                  // set by the host; a program can neither see nor change it
  actor: Id                         // whose undo list it joins (D004); for a script, the person who started it
  source: "script" | "agent"         // D030 adds "extension"
  may: ("edit" | "export")[]        // reading comes with every Api, which the user grants by starting the caller;
                                    // the rest is refused with api.not-allowed
  batch?: Id                        // a script run: one undo step, sent with a restorePoint (D004);
                                    // undo and redo are refused during it. For an agent the host sets a new
                                    // one at each turn (D031)
}
interface Api {
  versions(): Promise<{ api: string; release: string; file: number; kernel: string }>
  entries(): Promise<ApiEntry[]>                                       // what this caller may use, as data
  run(commands: Command[], options?: { label?: string }): Promise<Result<Ran>>   // one transaction; D031-1 adds trial?
  check(commands: Command[]): Promise<Result<void>>
  query(query: Query): Promise<Result<unknown>>
  undo(): Promise<Result<Moved>>
  redo(): Promise<Result<Moved>>
  write(): Promise<Result<Uint8Array>>                                 // the document as a file (D011)
  export(format: string, options?: object): Promise<Result<Uint8Array>>
  on(event: string, listener: (payload: unknown) => void): () => void  // D004's events; change gives its record alone
}
// label: the user's own text, shown in the undo list as the data of one catalog message (D009).
// New codes, worded by D009, with D003's kinds:
//   input:        api.not-allowed, script.invalid, script.version, script.failed
//   stale:        file.changed
//   unavailable:  script.stopped, script.limit
//   notice:       api.deprecated
```

The interface has two forms.
*Messages*, such as `{ type: "push", … }` in and a `Result` out, serve the sealed frame, the agent server and other languages.
*Functions*, such as `plumbline.push({ … })`, one per command and query, are made from the tables for scripts, macros, the Node package and the console.
A function returns the value, and throws a refusal with its code and data.

### Queries

**Decision: every read is a query: a row of a declaration table, like a command, run on the core's queue, so it never sees half a transaction.**

```ts
// The members D004 left to this design. core/api also exports D011's encoder and archive module, for D012's worker.
interface Core {
  query(query: Query): Promise<Result<unknown>>
  entries(): Promise<ApiEntry[]>
  read(source: Blob | string, options: { limits: ReadLimits; salvage?: boolean }): Promise<Result<Opened>>
                                                                    // D011's reader, in D008's runner; for restore
  write(options?: { stepCopy?: boolean; thumbnail?: Blob }): Promise<Result<Blob>>
  export(format: string, options?: object): Promise<Result<Blob>>   // today's three exports, then D028's table;
                                                                    // D028 adds look, import and convert
}
interface Query { type: string; [argument: string]: unknown }       // { type: "faces", definition, limit: 100 }
// The internal query "stored" gives D012 the document record and the saved form of the definition versions it names.

// One per row of the command, query, event and format tables. D004's rows gain the last three members.
// An event row is one member of D004's CoreEvents: `args` is empty and `value` describes its payload.
interface ApiEntry {
  kind: "command" | "query" | "event" | "format"
  id: string                                // unique across commands and queries
  title: string; summary: string
  args: JsonSchema; value: JsonSchema
  level: "stable" | "experimental" | "internal"
  since: string                             // the API version that added it
  deprecated?: { since: string; use: string }
  // D031-1 adds agent?: whether the row is a tool for agents, and its advice.
}
```

| Query | Answers |
| --- | --- |
| `summary` | Name, settings, counts, bounds, volume, open bodies |
| `definitions`, `instances`, `objects` | D010's records, filtered by name, kind, type or parent |
| `faces`, `edges`, `vertices` | Each entity of a definition: reference, shape, size, position, neighbors |
| `measure` | Length, area, volume and bounds of what is named |
| `resolve` | What an entity reference became (D010) |
| `health` | D010's invariants and the kernel's check ([D003](D003-kernel-boundary.md)) |
| `parseValue`, `formatQuantity` | [D013](D013-units-typed-input.md)'s grammar and formatter, in the document's units |

- A list answers at most 1,000 rows, with a mark for the next call.
- Measures use the document's frame when an instance path is given, otherwise the definition's.
- *Internal* rows serve the client and storage; programs cannot see or call them. `replaceDocument` is one: its argument holds the kernel's stored form.
- Other designs add rows: `pointOn` ([D014](D014-inference-guides.md)), `outline` ([D025](D025-accessibility-i18n.md)), `readings` and `quantities` ([D019](D019-annotations-quantities.md)).

### Versions and the promise

**Decision: the API has its own semantic version, every entry has a level, and five sentences are the contract.**

1. **Stable entries stay.** Within a major version a stable entry keeps its name, arguments and meaning.
2. **They only grow.** A minor version may add entries, optional arguments, members of a value, codes and kinds of `source`: a program must accept unknown ones.
3. **Nothing goes unannounced.** A deprecated entry works until the next major version, and each use gives a notice naming its replacement.
4. **Experimental entries may change** in any release, and the changelog says so.
5. **`ok` means done in this copy.** A later `remote` change may replace it (D033).

A better command is added beside the old one.
A script names its API version, and a release refuses one for another major or a newer minor version.

The *surface* is a committed file, `api.json`, as in kernel decision 306.
CI fails when it differs from the tables, or when a stable entry changed against this promise.

API 1.0 is declared when three conditions hold:

1. Scripts, the command line and D031's server do their work with its entries alone.
2. Every stable entry has a test and an example.
3. One release has shipped with the stable entries unchanged.

It need not wait for a stable kernel: no kernel type crosses it, and an entry stays experimental while its kernel verbs are.

### What replaces `window.plumbline`

**Decision: `window.plumbline` becomes the function form, for the browser's console, and [D005](D005-quality-engineering.md)'s test hook moves whole to `window.plumblineTest`.**

The hook's `run`, `read`, `save` and `export` call the `Api`; its other members stand outside the promise.
Both ship in production, because the suite runs on the shipped files (D006-4).
That exposes nothing new: any code in the page can do as much (SEC-9).

### Script text

**Decision: a script is JavaScript text: a header that is read without running it, then statements that may use `await`.**

```js
/* plumbline
{ "api": "1.0", "title": "Post on a face", "may": ["edit"],
  "parameters": {
    "face":   { "type": "face", "title": "Face to build on" },
    "height": { "type": "length", "title": "Height", "default": 2.4 } } }
*/
const { face, height } = parameters            // argument and value names are D004-2's
const rim = await plumbline.inset({ face, distance: 0.1 })
const post = await plumbline.push({ face: rim.face, distance: height })
console.log("Volume", (await plumbline.measure({ definition: face.definition })).volume)
return { select: [post.face] }
```

- **In scope:** `plumbline`, `parameters` and `console`, on the command line too.
- **Powers.** `may` asks for editing or exporting, and the run dialog shows it. A header without it only reads.
- **Parameters** are lengths, angles, counts, numbers, texts, choices, colors, or things in the model, which start from the selection. The dialog uses the document's units, the script meters.
- **Where to draw.** A command never reads the session, so `parameters.definition` names the definition open for editing, or the root.
- **Results.** The action selects what the script returns, and offers returned files for saving.

### Script runs

**Decision: a script runs in D008's sealed frame, one worker to a run, and only the `Api` crosses.**

Tried under D008's policy in headless Chromium ([measurements](../reviews/2026-12/measurements.md)).

| A script must | Measured |
| --- | --- |
| Not reach stored work, files or other tabs | Refused, or absent |
| Not send anything, even to the application's address | Every way tried was refused |
| Not freeze the page, and stop on demand | In an endless loop the page paused 11 ms at most, and Stop took under 4 ms |
| Name the line of an error | Yes |
| Run offline | Only in a frame the page builds from text it holds, not from a file |
| Not exhaust memory | **Failed: the whole tab closed** |

- **The frame is built from held text,** with its own policy that allows no network address. The page's policy gains two entries, listed in D008: the hash of the frame's script, and workers from `blob:` addresses.
- **Memory.** A run starts only once the document is Saved, and storage pauses until it ends, showing Saving; D029-5 adds this pause to D012. A closed tab thus costs only the run. If storing fails, the panel asks first.

```mermaid
sequenceDiagram
    participant U as User
    participant P as Scripts panel
    participant F as Sealed frame
    participant C as Api and core
    U->>P: Run
    P->>P: read the header, ask for parameters
    P->>P: wait until Saved, hold further saves
    P->>F: text and parameters
    loop each call
        F->>C: command or query, all in one batch
        C-->>F: value or refusal
    end
    alt finished
        F-->>P: returned value
        P-->>U: result selected
    else failed, refused or stopped
        P->>F: end the worker
        P->>C: undo the batch
        P-->>U: code, line and output
    end
    P->>P: remove the frame, save
```

- **One undo step, all or nothing.** All calls share one `batch` with a `restorePoint` (D004), under the person who started the run. A run that is stopped, or ends in an error or an unhandled refusal, is undone; Redo shows how far it got.
- **Hands off.** During a run the page holds back other edits; the camera moves. Stop waits for a kernel call in progress.
- **Limits.** The panel asks whether to go on after 10 s without a call or 10,000 commands.

### The Scripts panel and macros

**Decision: one panel ([D022](D022-interface-shell.md)) holds the device's scripts, a plain text field, Run, Stop, Record and the output.**

It is the in-app console: text without a header runs, and may edit.
Scripts are kept in their own table in [D012](D012-storage.md)'s database, and travel as `.js` files.

**Decision: a macro is a script that Plumbline wrote, made from the committed commands in `Core.log()`, one call for each.**

| In the log | In the text |
| --- | --- |
| Something an earlier recorded call made | That call's variable and the place in its value: `post.sides[2]` |
| Something older, selected or picked | A parameter |
| A number | The number; the user ticks those that become parameters |
| A step undone while recording, and not redone | Nothing |

Each command's value lists everything it made (D004), and D029-1 tests that the order is fixed.
If a shape has fewer sides than the recorded one, the run stops, names the line and is undone.

### Files in Node and the command line

**Decision: the Node host becomes a package with a command line, and works on files, not on a library.**

```ts
// hosts/node, the package's entry
function openFile(path: string, options?: { edit?: boolean }): Promise<Result<OpenFile>>   // D011's reader, in D008's runner
function newFile(): Promise<OpenFile>
interface OpenFile {
  plumbline: Functions              // the function form
  api: Api                          // the message form
  save(path?: string, options?: { force?: boolean }): Promise<Result<void>>
  close(): Promise<void>
}
```

| Command | Does |
| --- | --- |
| `plumbline validate <file>` | Runs [D011](D011-file-format.md)'s reader and the `health` query |
| `plumbline describe <file>` | Prints the `summary` query |
| `plumbline convert <in> <out>` | Reads what Plumbline imports, writes what it exports, chosen by extension |
| `plumbline run <script> [file]` | Runs a script; `--height 2.4` sets a parameter, in meters. Writes only with `--save` or `--out`. |

- **Exit codes:** 0 done, 1 refused, 2 wrong usage, 3 a fault in Plumbline. `--json` prints one `Result`.
- **Safe writes.** A file is written beside its target, then renamed. A target that changed since it was read, or was never opened, needs `--force`.
- **Not a sandbox,** and the help text says so.
- **The package** ships built JavaScript with type declarations, because Node runs no typed files inside an installed package (measured). It pins its kernel packages.

### Reference and examples

**Decision: [D027](D027-documentation-system.md)'s generator writes the API reference, `api.json` and the type declarations.**

Examples are scripts in `docs/guide/examples/`.
CI runs each in Node and in the sealed frame, and compares counts and volumes, not ids (KC-14).

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | One `Api` per caller, named by the host | A program cannot pose as someone else or widen its rights. | Handing out `Core`. Growing the test hook (SEC-9). |
| 2 | In script text a refusal is thrown. Departs from D000's result convention, for functions only. | A ten-line script should stop at the first refusal. | Results everywhere: one forgotten check, and the next call edits the wrong thing. |
| 3 | JavaScript, run as a worker's own program. Narrows [ADR-0012](../decisions/0012-static-hosting-with-a-content-security-policy.md). Departs from D000's rule 3: SketchUp's scripts are Ruby (not verified here). | The browser runs it, and the page's ban on code made from text stays (measured). | A WebAssembly engine, the fallback: it could limit memory (not verified), but needs a policy exception and 0.5 MB (ECO report). |
| 4 | A failed or stopped run is undone whole | Half a script is rarely wanted. | Keeping the partial work. |
| 5 | Macros are script text | One format to document, edit and keep. | A recording format. Replayed gestures. |
| 6 | Scripts live on the device, never in a document | A file from someone else cannot act. | Scripts saved with the document. |
| 7 | On the command line a script has the user's rights | It is the user's program, and Node's permission model leaves the network open (measured). | Claiming a sandbox. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. D029-6's storage table makes its release a `barrier` (D012). |
| Performance | 15 to 40 ms a run and under 0.1 ms a call, beside the commands (measured). |
| Security and privacy | A script in the application can read the whole open document but send it nowhere. |
| Accessibility | The panel works by keyboard, and output is announced ([D025](D025-accessibility-i18n.md)). |
| Help and documentation | Guide pages on scripts, macros and the command line. The [glossary](../glossary.md) gains API, caller, script, macro and surface. |
| Tests | The examples, seeded breaking changes, and the table under "Script runs" in each browser. |
| Kernel | `loadKernel({ writer })`, `loadModel` and `saveModel` in Node, verified to 100,500 flat faces (D011); without them nothing runs headless. D003's exact queries, `massProperties` among them (600 faces, KA report), and `bounds` (a dome and a barrel, measured); without one, its answer omits the value. All experimental, stable by 2027-Q2. |

## Risks

| Risk | Response |
| --- | --- |
| Not verified: the sealed frame in Firefox and Safari, or with a real core behind it. | D029-5 runs the table in each. Where a row fails, scripts stay off there, or run in the fallback engine. |
| The promise freezes a feature in motion. | An entry becomes stable only once its design is implemented. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D029-1 | The rest of `Core`: queries, `read`, `write`, `export`, `entries`, and a level on every row | 1 | M | D003-9, D004-4, D005-10, D010-4, D011-4, D013-2 | Node tests and the client use only queries and read models, arguments and values survive JSON, and each command lists what it made in the same order twice. |
| D029-2 | The `Api`, marked experimental: callers, function form, surface file, reference page | 1 | M | D029-1, D004-9, D013-2, D027-7 | A read-only caller is refused every edit, no call can name an actor, and a seeded breaking change or kernel type fails CI. |
| D029-3 | Files in Node; `validate`, `describe`, and `convert` to the current file version | 2 | M | D029-2, D008-7, D011-8 | Every fixture of D011 gives its recorded outcome and exit code, and a write cut off midway leaves the earlier file byte-equal. |
| D029-4 | `window.plumbline` becomes the function form; the hook moves to `window.plumblineTest` | 2 | S | D029-2, D002-10, D005-2 | The suite uses only the moved hook, and neither object gives out a live one. |
| D029-5 | Script runs: header, parameters, sealed frame with its policy change, storage pause, limits, Stop; behind a flag until D029-6 | 5 | L | D029-2, D004-10, D008-5, D012-5, D013-5 | Every row of the table but the last holds in each supported browser, and a run of 100 commands that finishes, fails or is stopped undoes to byte-equal definitions. |
| D029-6 | Scripts panel, with scripts kept on the device | 5 | L | D029-5, D022-4, D012-8 | A script is written, run, stopped, kept and exported by keyboard alone. |
| D029-7 | Macros | 5 | L | D029-6 | Recorded edits from D005's core set replay on a new document with equal counts and volumes, without any step undone while recording. |
| D029-8 | The package and command line, with `run`, and `convert` to each format D028 then writes | 5 | L | D029-3, D029-5, D028-4, D006-5 | On a clean machine all four commands give their exit codes, and a typed program compiles against the package. |
| D029-9 | API 1.0: levels settled, examples, guide pages, the promise published | 5 | L | D029-7, D029-8, D031-6, D027-12 | The three conditions hold, each with its evidence in the release notes. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Where is the package published, and under which name? | npm. A file on each release. | A file on each release until API 1.0, then npm. `plumbline` is taken there; `plumbline-modeler` was free. Not verified: publishing without a stored secret. |
