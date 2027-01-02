# D008 Security and privacy

| | |
| --- | --- |
| Status | Proposed |
| Area | Foundations |
| Phase | 0 to 2 |
| Depends on | D001, D002, D003, D005, D006, D009, D011, D012, D034 |
| Addresses | 2026-12 review: SEC-4, IO-12, SEC-7, SEC-8, SEC-10, SEC-16, ECO-7, SEC-13, SEC-14, SEC-15, SEC-1, KC-8 |
| Tracking issue | [#13](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/13) |

## Summary

Everything that reaches Plumbline from outside is untrusted, and one table names the check for each entry point.
An outside document is first tried in a worker that the user can stop, so it cannot freeze the tab.
Text never becomes markup, and the page may contact only its own origin: the browser enforces both, and tests prove it.
Code that Plumbline did not ship will run only in a sealed frame that cannot reach stored work.
A short privacy statement says where work is kept and what leaves, and one action erases it.

## Problem

- **A file can freeze the tab.** One of about 3 KB did: loading has no limit (SEC-4).
- **The policy is loose** (SEC-7, SEC-8), and a violation at every start hides real ones (SEC-13).
- **Stored work is open to the next person** in the same browser profile, and nothing says so (SEC-10).
- **Nothing tests security** (SEC-14, SEC-15, SEC-16).

## Goals

1. No outside document freezes the page, or replaces the open one before passing.
2. The browser refuses any text that would become markup or script.
3. A full session contacts only the application's own address, or at a move its earlier one.
4. A user can read where work is kept and what leaves, and can erase it.
5. Loosening any of these fails a test.

## Non-goals

- The reader and schema: [D011](D011-file-format.md). Quarantine: [D012](D012-storage.md).
- Collecting violation reports, and defense against other software on the device.

## Design

"Measured" means measured for this design ([measurements](../reviews/2026-12/measurements.md)), in headless Chromium, on plain boxes.

### Threat model

**Decision: the main adversary is whoever can send a file or a link.**

| Entry point | Rule | Design |
| --- | --- | --- |
| Opened file, imported history, stored document, pasted fragment | The strict reader, inside the runner | D011, D012, D016, D034 |
| Imported file or picture | A reader with limits, inside the runner | D028 |
| Address bar | It names a document. It never writes, runs or contacts anything. | D012 |
| Library from an earlier address | The runner, and the rules of `/move` | D012 |
| Command from a script, agent or collaborator | Its schema, then the document's rules | D004 |
| Script or extension | The sealed frame | D029, D030 |

Only the application, its help and `/move` are served from its origin (web address): any other page there could read every stored document (SEC-10).

### Limits

**Decision: D011's starting values stand, and this table completes `ReadLimits`.**

| Limit | Value | Basis |
| --- | --- | --- |
| `bytes`, JSON text: version 1; the text twin | 128 MB; 256 MB | 128 MB took 1.0 s to read, parse and walk (measured). Building has up to 143 MB (D011), too much for version 1. 256 MB is not tried. |
| `values`; `letters`, as tables unfold | 20 million; 268 million | Building has 8.0 million (measured). At worst 1.3 GB (calculated, not run). |
| `rows`, of one table | 4 million | 100,000 box faces have 400,000 half-edges. |
| `entryBytes`, one entry after inflating | 128 MB | A definition of 100,000 faces is about 83 MB as JSON (measured), less as tables. |
| `totalBytes`, all entries | 512 MB | Room for pictures. |
| `definitions`; `entries` | 10,000; 25,000 | Two entries for each definition (D011). |
| `instances`; `objects` | 100,000 each | Five times the Building model. |
| `depth` | 32 | Kernel records nest 5 deep (measured). |
| `nameLength`; `stringLength` | 256; 65,536 characters | Kernel text has 9 at most (measured). |
| `magnitude` | 1e9 m | Numbers there are still finer than the kernel's tolerance (measured). |
| `ranges` | By kind | Positive radii, unit directions within rounding, arcs of one turn at most, no missing record. |
| `pixels`, all pictures of a document | 100 million | 400 MB of graphics memory (D028). |

- **A count is checked before memory is taken,** against the limit and the bytes left. Without that, 68 bytes became 1.3 GB ([study](../reviews/2027-01-file-formats/README.md)).
- **A release may raise a limit, never lower one.**
- **It binds commands and the writer too,** so what is made here reopens.
- **An importer counts what it produces** (KB-16). None ships without that cap.

### The runner

**Decision: the *runner* tries an outside document in a worker, which can be stopped, before the core loads it.**

```mermaid
sequenceDiagram
    participant U as User
    participant P as Page and core
    participant W as Runner's worker
    U->>P: Open a file
    P->>P: wait until the last step is stored
    P->>W: the file and the limits
    W-->>P: display parts, for the view alone (D011-10)
    loop each definition
        W->>W: read, check, load, build its display
        W-->>P: passed, with its checked records
        P->>P: load it into the candidate
    end
    W-->>P: done
    P->>P: display the candidate, then replace
    Note over U,W: Cancel, or 30 s of silence, ends the worker and changes nothing
```

```ts
// hosts/browser and hosts/node each implement it, and hand it to the core as Host.runner (D002).
interface Runner {
  run(job: RunnerJob, options: {
    signal: AbortSignal                       // Cancel
    onPicture?(picture: Picture): void        // D011: display parts, for the view alone
    onDefinition(d: { id: Id; saved: unknown; notices: Notice[] }): void   // for Geometry.load (D003)
    onProgress(p: { stage: string; done: number; total: number | null }): void
  }): Promise<Result<Opened>>                 // Opened, ReadLimits: D011. Its `saved` and `display` come back
}                                             // empty: the core fills them from what onDefinition passed
type RunnerJob = { kind: "document"; source: Blob | ReadableStream | string; limits: ReadLimits; passed?: string[]; salvage?: boolean }   // passed: D011
// D028 adds jobs that look, import, convert and export, and D032 one that merges. Each names its own result,
// and its own size limit, which is measured in a browser before the job ships.
// Refusals, kind "unavailable" (D003), worded by D009: runner.canceled, runner.silent, runner.failed, runner.unavailable.
```

- **What runs there.** All six stages of D011's reader, then building the display, where SEC-4 hung.
- **The picture.** The runner checks the counts and ranges of display parts, not whether they are true. They are only looked at, as "Opening", and a refusal brings back the open document.
- **Meanwhile** the open model can be edited.
- **Time.** Cancel shows after 1 s, and 30 s without progress ends a job.
- **Memory.** A worker that filled its memory took the whole tab down (measured). So the limits must bound it, every step is stored as it happens (D012), and D009's safe start and D012's `opening` mark stop a repeat.
- **Its own policy.** A worker obeys the policy sent with its script (measured). The runner's, `default-src 'none'; script-src 'self'`, lets a job fetch nothing.
- **No worker.** If none can start, the page asks before it reads the document. One that fails later refuses it.

Later edits can still hang, unless the core runs in a worker ([D007-5](D007-performance.md)).

### Code that Plumbline did not ship

**Decision: a script or extension runs in a worker inside a sealed frame, or in an interpreter, never in the page or as a plain worker's own program.**

A *sealed frame* is a hidden frame with `sandbox="allow-scripts"`, which the browser treats as another site (measured).

| Code in | Reads stored documents | Contacts a site | Can be stopped |
| --- | --- | --- | --- |
| The page | Yes | Own origin | No |
| A plain worker | Yes | As its policy says | Yes |
| A worker in a sealed frame | No | No | Yes |
| An interpreter (D029), in a worker of ours without network | No | No | Yes |

It exchanges only messages of the public API.
[D029](D029-scripting-headless.md) builds the frame from text the page holds.
In some browsers a script in it that looped or filled the memory stopped the page ([study](../reviews/2027-01-history-and-sharing/README.md)).
So each run also has a limit inside its own engine (D029).

### Content security policy

**Decision: only what the application needs is allowed, and an exception goes to the one response that needs it.**

```text
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self';
    object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
Cross-Origin-Opener-Policy: same-origin          (from D012-11 as the table says)
Referrer-Policy: no-referrer
Permissions-Policy: today's four, with usb, serial, hid, bluetooth and midi
```

- **A copy in `index.html`.** A `<meta>` element carries it without `frame-ancestors`, which it cannot hold (SEC-8).
- **No violation at start.** The schema library generates no code (SEC-13).

| When | Change |
| --- | --- |
| Thumbnails (D012-7) | `img-src blob:` in the page |
| Installation (D006-9) | `img-src 'self'` and `manifest-src 'self'` in the page |
| Help pages (D026-5) | `img-src 'self'` on those pages |
| An import library in WebAssembly | `'wasm-unsafe-eval'` for the runner's worker alone (measured) |
| Pictures in imported files, picture export | None (measured) |
| Scripts (D029-5) | The hash of the frame's one script, and `worker-src 'self' blob:`, in the page. `'wasm-unsafe-eval'` for the interpreter's worker alone |
| A service or a local agent | `connect-src` with its exact address |
| The move from an earlier address (D012-11) | `Cross-Origin-Opener-Policy`: `same-origin-allow-popups` in the page, `unsafe-none` on `/move` alone |

The page never gets `'unsafe-eval'` or `'unsafe-inline'`.

**What `same-origin-allow-popups` gives up.**
A window that Plumbline opens without `noopener` keeps a link to it.
Another site there could send Plumbline messages or lead its tab away, but read nothing.
So only `/move` is opened that way, and a lint pattern refuses any other case.
Shared memory between threads is ruled out too, which no design needs.
A page that opens Plumbline stays cut off (measured in three engines).

### Handing a library over

**Decision: `/move` gives a whole library to one address only, and only after a click in its own window ([ADR-0048](../decisions/0048-the-web-address-may-change.md)).**

1. It works only at an earlier address, and answers only the one in force. Both stand in the build (D006), never in a link or a message.
2. Each side checks the origin and the sender of every message, and sends its own to that origin alone.
3. No page may frame it.

### Text, never markup

**Decision: code builds the page from elements and text; a lint pattern refuses anything else from Phase 0, and the browser from Phase 1.**

No policy tested stops an injected link or inline frame (SEC-7), so the code must.
D001-1 and D008-1 remove each call that parses text as markup (SEC-1).
Trusted Types, a browser feature, then make one an error, except in one policy for the worker scripts and, with D029-5, the script frame.

### Supply chain

**Decision: what is served must be rebuilt from pinned sources and compared by hash.**

D008-1 switches all install scripts off, D006-4 compares the bundle in CI, and D006-5 on the live site.
Every kernel release is taken (KC-8, [ADR-0019](../decisions/0019-take-every-kernel-release.md)).

### Privacy

**Decision: the promise is one sentence with five facts, in `docs/guide/explanation/privacy.md` ([ADR-0014](../decisions/0014-work-stays-on-the-device.md)).**

> **Your work stays on your device unless you choose to send it.**
>
> - Plumbline has no accounts, no analytics and no tracking.
> - Your documents are kept in this browser, not encrypted. Anyone who uses this browser profile can open them.
> - "Erase this browser's data" removes them.
> - The hosting service sees requests for the application's files, never your models.
> - A feature that sends anything stays off until you turn it on, and says where it sends.

| Sent | Holds | Leaves out |
| --- | --- | --- |
| A saved file (D011) | The whole model, hidden parts included, names, thumbnail, build stamp, time of the last change, the author's name and the site's place if set, ids that tie copies together. Traces of erased faces and lines can remain. | Every earlier step, from D011-2 |
| A copy with history (D034) | The same, and every step that is kept, with the work that was erased | Nothing. A warning says so first. |
| The diagnostics file (D009) | Build, browser and languages, graphics renderer, counts, recent actions | The model, unless added |
| A `?doc=` address (D012) | An id that opens nothing elsewhere | The document |

From D012-8 the second fact adds: "So is every change, with what you erased."

**Erasing** first names the documents that exist only here and offers to save them.
It then removes everything stored, and no open tab writes any back.
What an earlier address keeps has to be erased there.
"Clear history" (D034) stores the document whole, then removes its steps, drafts and unnamed whole versions. It lists the named ones, which stay.

### Reports and fixes

**Decision: weaknesses are reported in private, and details follow the fix.**

`SECURITY.md` (D006-2) says how to report.
A kernel weakness goes to its maintainers in private (D003-3).
A test file that would reveal an unfixed weakness gets a harmless stand-in.

### Rules for later designs

**Decision: D029 to D033 apply these six.**

1. **One door.** Input from a program or a peer is a command or a document, checked by each receiver (COLLAB-14).
2. **Least power.** Reading, editing, files and each network address are separate powers, granted and taken back by the user.
3. **Text is data.** Names and notes in a document are never instructions to an agent.
4. **Named destinations.** A network address is opt-in, and enters the policy by exact host.
5. **No stored secrets.** Browser storage never holds a service's key. A shared link's code (D032) is none.
6. **One process per user** on a server (D003).

### Tests

**Decision: each rule has a test that fails when the rule is loosened.**

| Rule | Test | D005 job |
| --- | --- | --- |
| Policy, no contact | Headers equal a stored text. A violation fails any scenario, and a request to another origin any but the move's. | `node`, `browser` |
| Limits | One refusal fixture per limit and range. | `node` |
| `/move` | A window, a message or a frame of any other address gets nothing. | `browser` |
| Names | Quotes, line breaks and format codes in names leave page and exports intact. | `browser` |
| Runner | Cancel and silence each stop a job that never ends. | `browser` |
| The unforeseen | Altered fixtures open or are refused with a code, in bounded time. | Nightly |

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Try an outside document in a worker, then load it. | It can be stopped. | Range checks alone: not enough (SEC-4). |
| 2 | A plain worker for data, a sealed frame for foreign code. | In a plain worker, foreign code could read the database (measured). | A sealed frame for both: safer only in a process of its own. |
| 3 | Limits rise, never fall. | Old files always open. | Limits per device. |
| 4 | Policy exceptions per response, each recorded. Narrows [ADR-0012](../decisions/0012-static-hosting-with-a-content-security-policy.md). | The page stays closed. | One policy that grows with each feature. |
| 5 | Stored work is not encrypted; say so, and offer erasure. | A key beside the data protects nothing. A lost password loses the work. | A password per document. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | The limits. |
| Performance | The runner added 0.7 s to 50 equal definitions of 402 box faces (measured). |
| Security and privacy | This design. |
| Accessibility | Progress is announced. Cancel works by key. |
| Help and documentation | The privacy page. |
| Tests | The table above. |
| Kernel | `loadModel`, `validate` and `tessellate` in a browser worker: experimental, stable by 2027-Q2, verified in Chromium to 20,100 flat faces, 9,600 in one definition. |

## Risks

| Risk | Response |
| --- | --- |
| A slow device ends a large valid file as silent. | The message offers a longer wait. |
| Not verified: Firefox and Safari. | D005-8 runs the cases there. |
| Not verified: the hosting service can send another policy for one path. | D006-5's smoke test checks. Else the worker gets the page's. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D008-1 | The strict policy and its copy in the page, styles in a file, no install scripts, the lint pattern, the last three markup calls replaced | 0 | M | D001-1, D005-3, D011-1 | The suite passes with no policy violation, and a seeded markup call fails `static`. |
| D008-2 | Security cases in the gate: policy, no contact, refusal fixtures, names | 0 | M | D005-2, D006-4, D008-1, D011-1 | A loosened header, a seeded request to another origin and a removed limit each fail the gate. |
| D008-3 | The first runner: geometry and display tried in a worker, for Open and restore | 0 | M | D001-4, D006-4, D008-1 | A job that never ends leaves the page usable, is ended by Cancel and by silence, and changes neither model nor slot. |
| D008-4 | Privacy page, linked in the repository until D026-5, and "Erase this browser's data" for today's keys | 0 | S | D001-3, D006-3, D011-2 | With a second tab open, the origin's storage is and stays empty, and the next start is a first visit. |
| D008-5 | Trusted Types, with one policy for script names | 1 | S | D002-10, D005-8, D008-3 | A seeded markup call throws in Chromium, and the core set passes in three engines. |
| D008-6 | Nightly altered fixtures through the reader | 1 | S | D005-5, D011-4 | A seeded missing check is found and reported with its seed. |
| D008-7 | The full runner: all six stages, archives, and the same interface in Node | 2 | M | D008-3, D011-7 | A House file opens through it within D011's budget, a document past a limit is refused before it is written, and in Node a job past its memory cap ends alone. |
| D008-8 | Erasing covers the library, with its steps and whole versions | 2 | S | D008-4, D012-7 | Erasing lists the documents kept only here, then leaves no database and no key. |

## Open questions

None.
