# D029 Scripting API and headless runtime

| | |
| --- | --- |
| Status | Proposed |
| Area | Platform |
| Phase | 1 to 5 |
| Depends on | D002, D003, D004, D005, D006, D008, D009, D010, D011, D012, D013, D022, D027, D028, D031, D034 |
| Addresses | 2026-12 review: API-4, API-13, ARCH-17, DOCS-10, SEC-9, API-3, FEAT-18 |
| Tracking issue | [#34](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/34) |

## Summary

Programs get one documented interface to a document: commands, queries and events as plain data, with its own API version.
A script, an agent and an extension are one thing with three doors: a *caller* with a grant, limits and a Stop.
A script runs cut off from stored work and the network, in a draft beside the model, and lands as one step.
A macro is recorded as script text, and files can be checked, converted and edited without a browser.
It is experimental from Phase 1, and stable as API 1.0 in Phase 5.

## Problem

- **The only way in is a test hook.** `window.plumbline` exposes the live document and the whole kernel, with no API version (API-4, ARCH-17, SEC-9).
- **Using it breaks undo.** Undo named one rectangle and removed another (API-4).
- **It passes on the kernel's results** unchanged, and every kernel entry is experimental (API-13).
- **No reference, no promise** (DOCS-10), and nothing runs without a page (API-3, FEAT-18).

## Goals

1. One interface serves tests, scripts, the command line and agents, and names no kernel type.
2. A script written for API 1.0 runs unchanged in every later 1.x.
3. A script reaches the open document and nothing else.
4. A run never stops the user's work. It undoes in one step, and one that fails or is stopped changes nothing.
5. Node can check, describe, convert and edit a file.

## Non-goals

- The command model: [D004](D004-command-model.md). Ids and references: [D010](D010-document-model.md). The threat model and page policy: [D008](D008-security-privacy.md).
- Extensions: [D030](D030-extensions.md). Agents, and how a draft is made, kept and joined: [D031](D031-agents.md).
- Kernel access, even marked unstable as API-13 suggests: it would break at upgrades and bypass undo. A missing verb becomes a command.
- Scripts that live in documents, start by themselves, or control the camera, tools or dialogs. Imported libraries, and other languages.

## Design

### One caller, three doors

**Decision: a program never receives `Core` (D004); it receives an `Api`, a narrower view that the host makes for one caller.**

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
  actor: Id                         // the program. In the console, the person
  for?: Id                          // the person it acts for. Each of its steps carries both (D034)
  source: "script" | "agent"         // D030 adds "extension"
  may: ("edit" | "export")[]        // reading comes with every Api; the rest is refused with api.not-allowed
  work?: Id                         // the piece of work: one script run, or one turn of an agent (D031). Its steps are
                                    // one batch (D004), in a draft or in the model
}
// The host's first limits, all assumptions: 6 callers at work; for each, 2 drafts and 1 waiting call; 60 s for a call;
// a question to the user after 10,000 commands in one piece of work.
interface Api {
  versions(): Promise<{ api: string; release: string; file: number; kernel: string }>
  entries(): Promise<ApiEntry[]>                                       // what this caller may use, as data
  run(commands: Command[], options?: { label?: string; once?: string }): Promise<Result<Ran>>
                                                                       // one transaction; D031-1 adds trial?
  check(commands: Command[]): Promise<Result<void>>
  query(query: Query): Promise<Result<unknown>>
  undo(): Promise<Result<Moved>>                                       // only steps of its own piece of work
  redo(): Promise<Result<Moved>>
  write(): Promise<Result<Uint8Array>>                                 // the document as a file (D011)
  export(format: string, options?: object): Promise<Result<Uint8Array>>
  on(event: string, listener: (payload: unknown) => void): () => void  // D004's events; change gives its record alone
}
// label: the user's own text, shown in the History list as the data of one catalog message (D009).
// once: a name for the request. A second one with the same name gets the first answer, and does nothing.
// New codes, worded by D009, with D003's kinds:
//   input:        api.not-allowed, script.invalid, script.version, script.failed
//   stale:        file.changed
//   unavailable:  script.stopped, script.limit
//   notice:       api.deprecated
```

The interface has two forms.
*Messages*, such as `{ type: "push", … }` in and a `Result` out, serve the sealed frame and the agent server.
*Functions*, such as `plumbline.push({ … })`, are made from the tables for scripts, the Node package and the console.
A function returns the value, and throws a refusal with its code and data.

| Door | The user grants by | The grant ends |
| --- | --- | --- |
| Script | Starting it, after its header has shown what it asks for | With the run |
| Agent (D031) | A code, and a choice in the panel | At disconnecting, or when the document closes |
| Extension (D030) | Installing it | When it is removed, or its file changes |

- **The host says who calls,** because a connection proves nothing. A grant stays on the device, never in a document.
- **The top bar lists** each caller at work, for whom and where, with Stop, Pause and "Stop all". A stopped draft stays for review.

### Queries

**Decision: every read is a query, a row of a declaration table like a command, and runs on the core's queue, so it never sees half a transaction.**

```ts
// The members D004 left to this design. core/api also exports D011's encoder and archive module, for D012's worker.
interface Core {
  query(query: Query): Promise<Result<unknown>>
  entries(): Promise<ApiEntry[]>
  read(source: Blob | ReadableStream | string, options: Omit<ReadOptions, "geometry">): Promise<Result<Opened>>
                                                                    // D011's reader, in D008's runner; for restore
  write(options?: { stepCopy?: boolean; thumbnail?: Blob; text?: boolean; name?: string; ancestors?: Id[] }): Promise<Result<Blob>>
                                                                    // text: D011's text twin. The last two: for its manifest
  export(format: string, options?: object): Promise<Result<Blob>>   // today's three exports, then D028's table;
                                                                    // D028 adds look, import and convert
}
interface Query { type: string; [argument: string]: unknown }       // { type: "faces", definition, limit: 100 }
// A list answers at most 1,000 rows, with a mark for the next call. Measures use the document's frame when an instance
// path is given, otherwise the definition's. Other designs add rows: pointOn (D014), outline (D025), readings and
// quantities (D019).
// The internal query "stored" gives D012 what it compares a whole version with: the document record, and the saved form
// of the definition versions it names.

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
| `faces`, `edges`, `vertices` | Each one's reference, shape, size, position, neighbors |
| `measure` | Length, area, volume and bounds of what is named |
| `resolve` | What an entity reference became (D010) |
| `health` | D010's invariants and the kernel's check ([D003](D003-kernel-boundary.md)) |
| `parseValue`, `formatQuantity` | [D013](D013-units-typed-input.md)'s grammar and formatter, in the document's units |

*Internal* rows, such as `replaceDocument`, serve the client and storage. Programs cannot see or call them.

### Versions and the promise

**Decision: the API has its own semantic version, every entry has a level, and five sentences are the contract.**

1. **Stable entries stay.** Within a major version a stable entry keeps its name, arguments and meaning.
2. **They only grow.** A minor version may add entries, arguments, which are then optional, members of a value, codes and kinds of `source`. A program must accept unknown ones.
3. **Nothing goes unannounced.** A deprecated entry works until the next major version, and each use names its replacement.
4. **Experimental entries may change** in any release, and the changelog says so.
5. **Nobody is alone.** `ok` means done in this copy (D033). A version can change between two calls, because others work too. Undo is never promised to take back "the newest step".

A script names its API version, and a release refuses one for another major or a newer minor version.

The *surface* is a committed file, `api.json`, as in kernel decision 306.
CI fails when it differs from the tables, or when a stable entry changed against this promise.

API 1.0 is declared when three conditions hold, and need not wait for a stable kernel:

1. Scripts, the command line and D031's server do their work with its entries alone.
2. Every stable entry has a test and an example.
3. One release has shipped with the stable entries unchanged.

### What replaces `window.plumbline`

**Decision: `window.plumbline` becomes the function form, for the browser's console, and [D005](D005-quality-engineering.md)'s test hook moves whole to `window.plumblineTest`.**

The hook's `run`, `read`, `save` and `export` call the `Api`; its other members stand outside the promise.
Both ship, because the suite runs on the shipped files (D006-4), and any code in the page can do as much (SEC-9).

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

- **In scope:** `plumbline`, `parameters` and `console`.
- **Powers.** `may` asks for editing or exporting, and the run dialog shows it. A header without it only reads.
- **Parameters** are values, or things in the model, which start from the selection. The dialog uses the document's units, the script meters.
- **Where to draw.** `parameters.definition` names the definition open for editing, or the root.
- **Results.** What the script returns is selected, and files are offered for saving.

### Script runs

**Decision: a script runs in D008's sealed frame, one worker to a run, and changes a draft (D031) while the user goes on working.**

Tried under D008's policy in headless Chromium ([measurements](../reviews/2026-12/measurements.md)).

| A script must | Measured |
| --- | --- |
| Not reach stored work, files or other tabs | Refused, or absent |
| Not send anything, even to the application | Every way tried was refused |
| Not freeze the page, and stop on demand | In an endless loop the page paused 11 ms at most, and Stop took under 4 ms |
| Name the line of an error | Yes |
| Run offline | Only in a frame built from text, not from a file |
| Not exhaust memory | **Failed.** Every sealed frame ended, and the page too where they shared a process ([study](../reviews/2027-01-history-and-sharing/README.md)) |

- **The frame is built from held text,** with its own policy that allows no network address. The page's policy gains the two entries that D008 lists. Only our code runs in the frame's own thread: a loop there stopped the page in Firefox, WebKit and one Chromium (study).
- **Stored first.** Each step is stored as it happens, a draft's too (D012), so a closed tab costs only the run. While Not saved, the panel asks first.
- **A limit inside the engine.** QuickJS, an interpreter in WebAssembly, ended a script at 64 MB and a loop at its deadline, and the page went on (study, in a worker). It adds 213 KB, and calculates 17 to 18 times slower. It runs scripts in Node and, in a worker of its own without network, in browsers where a frame fails a row.

```mermaid
sequenceDiagram
    participant U as User
    participant P as Scripts panel
    participant F as Sealed frame
    participant D as Api and draft
    U->>P: Run
    P->>P: read the header, ask for parameters
    P->>D: open a draft on the head
    P->>F: text and parameters
    loop each call
        F->>D: command or query
        D-->>F: value or refusal
    end
    alt finished
        P->>D: keep the draft, as one step
        P-->>U: result selected
    else failed, refused or stopped
        P->>F: end the worker
        P-->>U: code, line, output and the draft
    end
    P->>P: remove the frame
```

- **One step, all or nothing.** A finished run is kept at once (D031). After an error, an unhandled refusal or Stop the model is as before, and the draft shows how far the run got.
- **On a conflict** with the user's own work the script runs again on the newest version, once. Then the user is asked, as they are after 10 s without a call.
- **Undo** treats the step of a script or an extension as its user's own: it answers their click.

### The Scripts panel and macros

**Decision: one panel ([D022](D022-interface-shell.md)) holds the device's scripts, a text field, Run, Stop, Record and the output.**

Text without a header runs, and may edit.
Scripts are kept in their own table in [D012](D012-storage.md)'s database, and travel as `.js` files.

**Decision: a macro is a script that Plumbline wrote, made from the committed commands in `Core.log()`, one call for each.**

| In the log | In the text |
| --- | --- |
| Something an earlier recorded call made | That call's variable and the place in its value: `post.sides[2]` |
| Something older, selected or picked | A parameter |
| A number | The number, or a parameter if the user ticks it |
| A step undone while recording, and not redone | Nothing |

If a shape has fewer sides than the recorded one, the run stops and names the line.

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
// The command line's exit codes: 0 done, 1 refused, 2 wrong usage, 3 a fault in Plumbline. `--json` prints one Result.
```

| Command | Does |
| --- | --- |
| `plumbline validate <file>` | Runs [D011](D011-file-format.md)'s reader and the `health` query |
| `plumbline describe <file>` | Prints the `summary` query |
| `plumbline convert <in> <out>` | Reads what Plumbline imports, writes what it exports, D011's text twin included, chosen by extension |
| `plumbline run <script> [file]` | Runs a script; `--height 2.4` sets a parameter, in meters. Writes only with `--save` or `--out`. |

- **Safe writes.** A file is written beside its target, then renamed. A target that changed meanwhile, or was never opened, needs `--force`.
- **Fenced.** `run` uses the interpreter, so a script, also one that an agent wrote, has the same powers as in the application. A program that imports the package has the user's.
- **The package** ships built JavaScript with type declarations, and pins its kernel packages.

### Reference and examples

**Decision: [D027](D027-documentation-system.md)'s generator writes the API reference, `api.json` and the type declarations.**

Examples are scripts in `docs/guide/examples/`.
CI runs each in Node and in the sealed frame, and compares counts and volumes, not ids (KC-14).

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | One `Api` per caller, named by the host | A program cannot pose as another or widen its rights. | Handing out `Core`. Growing the test hook (SEC-9). |
| 2 | In script text a refusal is thrown. Departs from D000's result convention, for functions only. | A short script should stop at the first refusal. | Results everywhere: one forgotten check edits the wrong thing. |
| 3 | JavaScript, run as a worker's own program. Narrows [ADR-0012](../decisions/0012-static-hosting-with-a-content-security-policy.md). Departs from D000's rule 3: SketchUp's scripts are Ruby (not verified here). | The browser runs it, and the page's ban on code made from text stays. | The interpreter everywhere: slower, and its worker needs a policy exception. |
| 4 | A run works in a draft, and only a finished one lands | The user goes on working, and half a script is rarely wanted. | The open model, with the user's edits held back. |
| 5 | Macros are script text | One format to edit and keep. | A recording format. Replayed gestures. |
| 6 | Scripts live on the device, never in a document | A file from someone else cannot act. | Scripts saved with the document. |
| 7 | On the command line a script runs in the interpreter | One meaning and one fence in both places. | The user's rights: Node's permission model leaves the network open (measured). |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. D029-6's storage table makes its release a `barrier` (D012). |
| Performance | A run adds 15 to 40 ms, and a call under 0.1 ms (measured). |
| Security and privacy | A script can read the whole open document but send it nowhere. |
| Accessibility | Output is announced ([D025](D025-accessibility-i18n.md)). |
| Help and documentation | Guide pages. The [glossary](../glossary.md) gains API, caller, script, macro and surface. |
| Tests | The examples, seeded breaking changes, and the table under "Script runs" in each browser. |
| Kernel | `loadKernel({ writer })`, `loadModel` and `saveModel` in Node, verified to 103,394 faces (D011); without them nothing runs headless. D003's exact queries, such as `massProperties` (600 faces, KA report) and `bounds` (measured); without one, its answer omits the value. All experimental, stable by 2027-Q2. |

## Risks

| Risk | Response |
| --- | --- |
| Not verified: the sealed frame in Firefox and Safari, or with a real core behind it, and the interpreter with real scripts. | D029-5 runs the table in each, for both engines. Where both fail, scripts stay off. |
| The promise freezes a feature in motion. | An entry becomes stable only once its design is implemented. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D029-1 | The rest of `Core`: queries, `read`, `write`, `export`, `entries`, and a level on every row | 1 | M | D003-9, D004-4, D005-10, D010-4, D011-4, D013-2 | Node tests and the client use only queries and read models, arguments and values survive JSON, and each command lists what it made in the same order twice. |
| D029-2 | The `Api`, marked experimental: callers, function form, surface file, reference page | 1 | M | D029-1, D004-9, D013-2, D027-7 | A read-only caller is refused every edit, no call can name an actor, and a seeded breaking change or kernel type fails CI. |
| D029-3 | Files in Node; `validate`, `describe`, and `convert` to the current file version and the text twin | 2 | M | D029-2, D008-7, D011-8, D011-11 | Every fixture of D011 gives its recorded outcome and exit code, and a write cut off midway leaves the earlier file byte-equal. |
| D029-4 | `window.plumbline` becomes the function form; the hook moves to `window.plumblineTest` | 2 | S | D029-2, D002-10, D005-2 | The suite uses only the moved hook, and neither object gives out a live one. |
| D029-5 | Script runs in a draft: header, parameters, sealed frame, interpreter, limits, the list of callers, Stop; behind a flag until D029-6 | 5 | L | D029-2, D008-5, D013-5, D022-4, D031-11 | Every row of the table holds in each supported browser, in the frame or the interpreter, a run of 100 commands undoes to byte-equal definitions, and a stopped one changes none. |
| D029-6 | Scripts panel, with scripts kept on the device | 5 | L | D029-5, D022-4, D012-8 | A script is written, run, stopped, kept and exported by keyboard alone. |
| D029-7 | Macros | 5 | L | D029-6 | Recorded edits from D005's core set replay on a new document with equal counts and volumes, without the undone steps. |
| D029-8 | The package and command line, with `run`, and `convert` to each format D028 then writes | 5 | L | D029-3, D029-5, D028-4, D006-5 | On a clean machine all four commands give their exit codes, and a script that fills the memory ends alone. |
| D029-9 | API 1.0: levels settled, examples, guide pages, the promise published | 5 | L | D029-7, D029-8, D031-6, D027-12 | The three conditions hold, each with its evidence in the release notes. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Where is the package published, and under which name? | npm. A file on each release. | A file on each release until API 1.0, then npm, where `plumbline-modeler` was free. Not verified: publishing without a stored secret. |
