# D008 Security and privacy

| | |
| --- | --- |
| Status | Proposed |
| Area | Foundations |
| Phase | 0 to 2 |
| Depends on | D001, D002, D003, D005, D006, D009, D011, D012 |
| Addresses | 2026-12 review: SEC-4, IO-12, SEC-7, SEC-8, SEC-10, SEC-16, ECO-7, SEC-13, SEC-14, SEC-15, SEC-1, KC-8 |
| Tracking issue | [#13](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/13) |

## Summary

Everything that reaches Plumbline from outside is untrusted, and one table names the check for each entry point.
An outside document is first tried in a worker that the user can stop, so a bad file cannot freeze the tab.
Text never becomes markup, and the page may contact only its own origin: the browser enforces both, and tests prove it.
Code that Plumbline did not ship will run only in a sealed frame that cannot reach stored work.
A short privacy statement says where work is kept and what leaves, and one action erases it.

## Problem

- **A file can freeze the tab.** One of about 3 KB did: loading has no limit (SEC-4).
- **The policy is loose.** It allows inline styles (SEC-7), and exists only where `_headers` is sent (SEC-8). A harmless violation at every start would hide a real one (SEC-13).
- **Stored work is open to the next person** in the same browser profile, and nothing says so or clears it (SEC-10).
- **Nothing tests security.** The page contacts no other site (SEC-14) and exports carry no injected text (SEC-15), but no test proves it or tries a hostile file (SEC-16).
- **Later features need exceptions.** The policy blocks WebAssembly and blob addresses, which some import libraries use (IO-12, ECO-7).

## Goals

1. No outside document freezes the page, or replaces the open one before passing.
2. The browser refuses any text that would become markup or script.
3. A full session contacts no address but the application's own.
4. A user can read where work is kept and what leaves, and can erase it.
5. Loosening any of these fails a test.

## Non-goals

- The reader and schema: [D011](D011-file-format.md). Quarantine: [D012](D012-storage.md).
- Extensions: [D030](D030-extensions.md). Agents: [D031](D031-agents.md). Roles: [D033](D033-realtime-collaboration.md).
- Collecting violation reports: it needs a service.
- Defense against other software on the device or browser add-ons.

## Design

"Measured" means measured for this design ([measurements](../reviews/2026-12/measurements.md)), in headless Chromium, on plain boxes.

### Threat model

**Decision: the main adversary is whoever can send a file or a link.**

Plumbline protects the user's work, its confidentiality, and the origin (web address) that stores it.

| Entry point | Rule | Design |
| --- | --- | --- |
| Opened file, stored document, pasted fragment | The strict reader, inside the runner | D011, D012, D016 |
| Imported file or picture | A reader with limits, inside the runner | D028 |
| Address bar | It names a document. It never writes, runs or contacts anything. | D012 |
| Command from a script, agent or collaborator | Its schema, then the document's rules | D004 |
| Script or extension | The sealed frame | D029, D030 |

Only the application and its help are served from that origin: any other page there could read every stored document (SEC-10).

### Limits

**Decision: D011's starting values stand, and this table completes `ReadLimits`.**

| Limit | Value | Basis |
| --- | --- | --- |
| `bytes`, JSON text, summed after inflating | 128 MB | A Building document is 85 MB (D011). 128 MB took 1.0 s to read, parse and walk (measured). |
| `values` | 10 million | 128 MB of kernel records hold 9.0 million (measured). |
| `entryBytes`, one entry after inflating | 128 MB | One definition of 100,000 faces is about 83 MB (D011). |
| `totalBytes`, all entries | 512 MB | Room for pictures. |
| `definitions`; `entries` | 10,000; 20,000 | The Building model has 1,000 definitions (D007). |
| `instances`; `objects` | 100,000 each | Five times the Building model. |
| `depth` | 32 | Kernel records nest 5 deep (D011). |
| `nameLength`; `stringLength` | 256; 65,536 characters | Kernel text has 9 at most (D011). |
| `magnitude` | 1e9 m | Numbers there are still finer than the kernel's tolerance (measured). |
| `ranges` (new) | By kind | Positive radii, unit directions within rounding, arcs of one turn at most, no missing record. |
| `pixels`, all pictures of a document (new) | 100 million | 400 MB of graphics memory (D028). |

- **A release may raise a limit, never lower one.** D011 promises that old files open.
- **It binds commands and the writer too,** so what is made here reopens: `magnitude` and `ranges` from D011-1, the rest from D008-7.
- **An importer counts what it produces.** A very small file can expand without limit (KB-16), so none ships without that cap.

Earlier files keep `ranges` (measured).

### The runner

**Decision: the *runner* tries an outside document in a worker, which can be stopped, before the core loads it.**

```mermaid
sequenceDiagram
    participant U as User
    participant P as Page and core
    participant W as Runner's worker
    U->>P: Open a file
    P->>P: store pending changes
    P->>W: the file and the limits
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
    onDefinition(d: { id: Id; saved: unknown; notices: Notice[] }): void   // for Geometry.load (D003)
    onProgress(p: { stage: string; done: number; total: number | null }): void
  }): Promise<Result<Opened>>                 // Opened, ReadLimits: D011. Its `saved` and `display` come back
}                                             // empty: the core fills them from what onDefinition passed
type RunnerJob = { kind: "document"; source: Blob | string; limits: ReadLimits; salvage?: boolean }
// D028 adds jobs that look, import, convert and export, and D032 one that merges. Each names its own result,
// and its own size limit, which is measured in a browser before the job ships.
// Refusals, kind "unavailable" (D003), worded by D009: runner.canceled, runner.silent, runner.failed, runner.unavailable.
```

- **What runs there.** All six stages of D011's reader, then building the display, the step SEC-4 hung in. The page repeats only the kernel's load and the display. In Phase 0, only stage 6 and the display.
- **Meanwhile** the open model can be edited. The document opens as one undoable step.
- **Time.** Cancel shows after 1 s, and 30 s without progress ends a job; one definition of 9,600 faces took 1.7 s. A job that never ended stalled the page for 21 ms at most (measured).
- **Cost.** Reading and drawing the House model's faces took 1.9 s, against 1.2 s without (measured, no archive).
- **Memory.** A worker that filled its memory took the whole tab down (measured), and no browser cap was found. So the limits must bound it, pending changes are stored first, and D009's safe start and D012's `opening` mark stop a repeat. In Node a cap ends only the worker (measured).
- **Its own policy.** A worker obeys the policy sent with its script, not the page's (measured). The runner's, `default-src 'none'; script-src 'self'`, lets a job fetch nothing.
- **No worker.** If none can start, the page asks before it reads the document. One that fails later refuses it.

Later edits can still hang, unless the core runs in a worker ([D007-5](D007-performance.md)).

### Code that Plumbline did not ship

**Decision: a script or extension runs in a worker inside a sealed frame, never in the page or a plain worker.**

A *sealed frame* is a hidden frame with `sandbox="allow-scripts"`, which the browser treats as another site (measured).

| Code in | Reads stored documents | Contacts a site | Can be stopped |
| --- | --- | --- | --- |
| The page | Yes | Own origin | No |
| A plain worker | Yes | As its policy says | Yes |
| A worker in a sealed frame | No | No | Yes |

It exchanges only messages of the public API.
[D029](D029-scripting-headless.md) builds the frame from text the page holds, because one served as a file did not load offline, and stores the document first, because a script can still fill the memory (measured). D030 extends it (API-14).

### Content security policy

**Decision: everything is blocked but what the application needs, and an exception goes to the one response that needs it.**

```text
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self';
    object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
Cross-Origin-Opener-Policy: same-origin
Referrer-Policy: no-referrer
Permissions-Policy: today's four, with usb, serial, hid, bluetooth and midi
```

A trial copy with its styles in a file ran without a violation (measured).

- **A copy in `index.html`.** A `<meta>` element carries the same policy without `frame-ancestors`, which it cannot hold (SEC-8). [D006-4](D006-release-delivery.md)'s local server sends the real headers, which workers need too.
- **No violation at start.** D011-1's module, imported before the kernel, switches the schema library's code generation off (SEC-13). From D002-5 `base/schema` does so.

| When | Change |
| --- | --- |
| Thumbnails (D012-7) | `img-src blob:` in the page |
| Installation (D006-9) | `img-src 'self'` and `manifest-src 'self'` in the page |
| Help pages (D026-5) | `img-src 'self'` on those pages |
| An import library in WebAssembly | `'wasm-unsafe-eval'` for the runner's worker alone (measured) |
| Pictures inside imported files, picture export | None: `Host.images` decodes bytes, and downloads need no exception (measured) |
| Scripts (D029-5) | The hash of the frame's one script, and `worker-src 'self' blob:`, in the page |
| A service or a local agent | `connect-src` with its exact address |

Each change gets a decision record, and D028 prefers plain JavaScript (IO-12, ECO-7).
The page never gets `'unsafe-eval'` or `'unsafe-inline'`.

### Text, never markup

**Decision: code builds the page from elements and text; a lint pattern refuses anything else from Phase 0, and the browser from Phase 1.**

No policy tested stops an injected link or inline frame (SEC-7), so the code must.
D001-1 repairs the one place where document data reaches `innerHTML`.
D008-1 replaces the three others, which hold constants, and forbids every call that parses text as markup (SEC-1).
Trusted Types, a browser feature, then make such a call an error, except through one named policy for the application's worker scripts, the service worker's included, and, with D029-5, its script frame.
A trial copy ran with them on (measured).

### Supply chain

**Decision: what is served must be rebuilt from pinned sources and compared by hash.**

The 4.5 MB bundle rebuilds byte for byte with every package's install script switched off (SEC report).
So D008-1 switches them off, D006-4 compares the bundle in CI, and D006-5 on the live site.
Every kernel release is taken (KC-8, [ADR-0019](../decisions/0019-take-every-kernel-release.md)).

### Privacy

**Decision: the promise is one sentence with five facts, in `docs/guide/explanation/privacy.md`, linked from the application ([ADR-0014](../decisions/0014-work-stays-on-the-device.md)).**

> **Your work stays on your device unless you choose to send it.**
>
> - Plumbline has no accounts, no analytics and no tracking.
> - Your documents are kept in this browser, not encrypted. Anyone who uses this browser profile can open them.
> - "Erase this browser's data" removes them.
> - The hosting service sees requests for the application's files, never your models.
> - A feature that sends anything stays off until you turn it on, and says where it sends.

It lists what a user can send.

| Sent | Holds | Leaves out |
| --- | --- | --- |
| A saved file (D011) | The whole model, hidden parts included, names, thumbnail, build stamp, time of the last change, the author's name and the site's place if set, ids that tie copies together. Traces of erased faces and lines can remain. | Edit history, from D011-2 |
| The diagnostics file (D009) | Build, browser and languages, graphics renderer, counts, recent actions | The model, unless the user adds it |
| A `?doc=` address (D012) | An id that opens nothing elsewhere | The document |

**Erasing** first names the documents that exist only here and offers to save them.
It then removes everything stored, the offline copy included, and no open tab writes any of it back.

### Reports and fixes

**Decision: weaknesses are reported in private, and details follow the fix.**

`SECURITY.md` (D006-2) says how to report and what is covered.
A kernel weakness goes to its maintainers in private (D003-3).
A test file that would reveal an unfixed weakness is replaced by a harmless stand-in.

### Rules for later designs

**Decision: D029 to D033 apply these six.**

1. **One door.** Input from a program or a peer is a command or a document, checked by each receiver (COLLAB-14).
2. **Least power.** Reading, editing, files and each network address are separate powers that the user grants and takes back.
3. **Text is data.** Names and notes in a document are never instructions to an agent.
4. **Named destinations.** A network address is opt-in, and enters the policy by exact host.
5. **No stored secrets.** Browser storage never holds a service's key; a code for one shared link (D032) is not one.
6. **One process per user** on a server, because kernel state is shared in a process (D003).

### Tests

**Decision: each rule has a test that fails when the rule is loosened.**

| Rule | Test | D005 job |
| --- | --- | --- |
| Policy, no contact | Headers equal a stored text. A violation or a request to another origin fails any scenario. | `node`, `browser` |
| Limits | One refusal fixture per limit and range. | `node` |
| Names | Quotes, line breaks and format codes in names leave page and exports intact. | `browser` |
| Runner | Cancel and silence each stop a job that never ends. | `browser` |
| The unforeseen | Randomly altered fixtures open or are refused with a code, in bounded time. | Nightly |

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Try an outside document in a worker, then load it. | It can be stopped, and the page stays usable. | Range checks alone: not enough (SEC-4). |
| 2 | A plain worker for data, a sealed frame for foreign code. | In a plain worker, foreign code could read the database (measured). | A sealed frame for both: it did not contain a memory failure (measured). |
| 3 | Limits rise, never fall. | Old files always open. | Limits per device. |
| 4 | Policy exceptions per response, each recorded. Narrows [ADR-0012](../decisions/0012-static-hosting-with-a-content-security-policy.md). | The page stays closed. | One policy that grows with each feature. |
| 5 | Stored work is not encrypted; say so, and offer erasure. | A key beside the data protects nothing, and a lost password loses the work. | A password per document. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None beyond the limits. |
| Performance | See Cost. |
| Security and privacy | This design. |
| Accessibility | Progress is announced, and Cancel works from the keyboard. |
| Help and documentation | The privacy page. The [glossary](../glossary.md) gains runner and sealed frame. |
| Tests | The table above. |
| Kernel | `loadModel`, `validate` and `tessellate` in a browser worker: experimental, stable by 2027-Q2, verified here in Chromium to 9,600 flat faces in one definition and 20,100 in 50. Without them the page reads the document. |

## Risks

| Risk | Response |
| --- | --- |
| A slow device ends a large valid file as silent. | The message offers a longer wait. |
| Not verified: Firefox and Safari. | D005-8 runs the cases there. |
| Not verified: the hosting service can send another policy for one path. | D006-5's smoke test checks. If not, the worker gets the page's policy. |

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
| D008-8 | Erasing covers the library, kept versions and offline copy | 2 | S | D006-9, D008-4, D012-11 | Erasing lists the documents kept only here, then leaves no database, key or cache. |

## Open questions

Settled as recommended on 31 December 2026, when the owner approved Phase 0 (D006-2).

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Who answers security reports, and is a response time promised? | The owner, no promise. A stated time. | The owner, no promise. |
