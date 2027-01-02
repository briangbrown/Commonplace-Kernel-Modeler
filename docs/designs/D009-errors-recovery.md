# D009 Errors, messages and recovery

| | |
| --- | --- |
| Status | Accepted |
| Area | Foundations |
| Phase | 1 |
| Depends on | D001, D002, D003, D004, D005, D006, D010, D011, D013 |
| Addresses | 2026-12 review: ARCH-20, UX-8, VIS-7, OPS-13, DOCS-2, DOCS-8, DOCS-18, KC-1, BUG-22, KA-7, KC-4, KC-5, A11Y-14, A11Y-16, ARCH-9, ARCH-5, SEC-2, DATA-20, BUG-9 |
| Tracking issue | [#14](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/14) |

## Summary

Every message Plumbline shows gets a stable code, typed parameters and text in one catalog, and lengths appear in the document's units.
Messages reach the user through three surfaces, so none is cut off, stale or hidden.
Unexpected errors end in one place, start-up has named failure states and a safe start, and a display failure cannot undo an edit.
Model health reports what the kernel's check misses, such as a solid that passes through itself.
A diagnostics file lets a user report a problem, and nothing is ever sent automatically.

## Problem

- **Text is the only identity.** Messages are literals at 72 sites (DOCS-8). `Tx.k` keeps the kernel's sentence and drops its code, kind and notices (ARCH-20), so tests match English.
- **One line carries everything.** The status line is cut at 46% of the width, hidden below 760 px, and not cleared by a tool change. Kernel sentences give meters without a unit (UX-8).
- **Wrong cause.** `openText` reports every error that is not a refusal as "not valid JSON" (DOCS-18).
- **Silence.** A failed autosave, an unreadable autosave and a start without WebGL 2 say nothing (DOCS-2). An unexpected error in a preview reaches only the console, and nothing listens for uncaught errors (OPS-13).
- **A blank view.** After a lost graphics context nothing asks for a frame (VIS-7).
- **A check with a gap.** A Move committed a solid that passes through itself, and `validate` reported nothing (KC-1).

## Goals

1. No message is a literal outside the catalog, and every code the core can produce has a row.
2. Every refusal the user can act on says what to do, with lengths in the document's units.
3. No message is cut off, stale, or hidden at a supported width.
4. Every failure of start-up, display or code reaches the user with an action, and a failed start never changes the stored document.
5. A user can save a diagnostics file with no document content by default, and nothing is sent.

## Non-goals

- The codes themselves, and the shapes that carry them: [D003](D003-kernel-boundary.md), [D004](D004-command-model.md), [D011](D011-file-format.md).
- Save states and quarantine of stored documents: [D012](D012-storage.md). History: [D034](D034-history.md).
- Translation and announcements: [D025](D025-accessibility-i18n.md). Help behind a message: [D026](D026-help-onboarding.md). Layout and styling: [D022](D022-interface-shell.md), [D024](D024-visual-design-rendering.md).
- What a command checks about its own result: [D015](D015-modeling-tools.md). Loss reports of exports: [D028](D028-interoperability.md).
- Rolling an edit back when its display fails (BUG report, Opportunities): see decision 4.

## Design

### What stays the same

A refusal changes nothing.
Sentences the review judged good stay, and so do D001-3's save states.

### The message catalog

**Decision: the core sends only a code and data; one catalog in `base/messages` turns them into text at the moment they are shown.**

```mermaid
flowchart LR
    kernel["Kernel refusal or notice"] --> adapter["Adapter code table (D003)"]
    adapter --> result["Result: code and data (D004)"]
    core["Executor and reader codes"] --> result
    result --> action["The action that asked"]
    events["Core notice event"] --> presenter["Presenter"]
    client["Client conditions: start, view, save"] --> presenter
    action --> presenter
    presenter --> catalog["Catalog: text in the document's units"]
    catalog --> status["Status line"]
    catalog --> bar["Notice bar"]
    catalog --> dialog["Dialog"]
    presenter --> log["Diagnostic log"]
```

```ts
// base/messages: loads in Node. One row per message.
interface MessageDeclaration {
  id: string                 // the code: "geometry.too-far". Never renamed, never reused. A retired row stays, marked.
  title: string              // for the reference page
  summary: string            // one sentence: when it appears
  role: "refusal" | "notice" | "label" | "state"   // label: an undo entry (D004). state: a lasting condition.
  kind?: Refusal["kind"]     // refusals only (D003)
  level: "info" | "warning" | "error"              // D003's Notice levels
  params: Record<string, ParamType>                // must match the data its producer sends
  help?: string              // a help topic (D026)
  since: string              // the release that added it (D006)
  retired?: string
}
type ParamType = "length" | "area" | "volume" | "angle" | "count" | "name" | "text" | { oneOf: string[] }
  | "key"       // an action's id, shown as the key it has now, or as its menu path without one (D026)
  | "message"   // the code of another text, shown in its place (D025)

// The catalog's texts. English is typed against the table, so a row without text fails the build.
interface MessageText {
  what: Text                 // what happened: at most 80 characters in English
  next?: Text                // what to do: at most 120. Required for every refusal that is not a fault.
  variants?: Record<string, Partial<MessageText>>  // chosen by a oneOf parameter, such as a stale reference's reason
}
type Text = string | Partial<Record<Intl.LDMLPluralRule, string>>   // one string, or one per plural form of a count

interface Message { code: string; data?: Record<string, unknown> }  // what Refusal, Notice and Label already carry
interface FormatContext { locale: string; settings: Pick<Settings, "units.length" | "units.precision">   // D010
                          numbers: NumberFormat }                                                        // D013
function format(message: Message, context: FormatContext): Formatted
interface Formatted { code: string; level: MessageDeclaration["level"]; what: string; next?: string; help?: string }
```

| Parameter type | The data carries | Shown as |
| --- | --- | --- |
| `length`, `area`, `volume`, `angle` | Meters, m², m³ or radians | The document's units and precision, by [D013](D013-units-typed-input.md)'s formatter (BUG-22) |
| `count` | An integer | A number; it chooses the plural form |
| `name`, `text` | Text from a document or file | Quoted, cut at 40 characters; left out of the diagnostic log |
| `oneOf` | One of a declared list | A variant of the text |

| Today | Code and data | Text |
| --- | --- | --- |
| "Frame inset of 1.524 would make the face cross itself. The most this face allows is about 1.2192." | `geometry.inset-too-deep`, `{ distance: 1.524, limit: 1.2192 }` | "An offset of 5' would make the face cross itself. Use 4' or less." |

The kernel's codes are in `src/core/kernel/codes.ts`.
`stops`, a list of distances, is for scripts: a text uses `limit`, the nearest.
D011's reader codes give a damaged file, a newer file and a foreign file a message each (DOCS-18).

- **Fallback.** Text is looked up in this order: the user's language (D025), English, the kernel's own sentence, then a general sentence for the refusal's kind. After D009-3 the last two serve only a code the kernel adds outside its published list.
- **Complete.** A Node test fails when a code that D003's table, D004's executor and labels, or D011's reader can produce has no row.
- **No literals.** Every function that shows a message accepts only a code, by type, and a lint pattern rejects a refusal built from free text.
- **Compatibility.** Codes and parameter names only grow. Text may change in any release.
- **Scope.** Phase 1 holds every message. D025 moves the remaining interface text into the same catalog.
- **Fixed here.** A Boolean answered in facets: "The result has flat facets where a curved face was expected. Undo to keep the curve." (KC-4). A stale reference: "A later edit changed that face. Pick it again."

### Where messages appear

**Decision: one module in `client/shell`, the presenter, sends every message to one of three surfaces, and none leaves on a timer alone.**

| Message | Surface | Stays until |
| --- | --- | --- |
| The result of the user's own action | Status line | The next action starts |
| A warning on a committed edit, such as facets | Notice bar, with Undo | Dismissed, or the next commit |
| A lasting condition: a failed save, a lost view | Notice bar, with its actions | The condition ends |
| A fault | Notice bar, with "Save a file" and "Report a problem" | Dismissed |
| A choice that cannot wait | Dialog | Chosen |

- **Never stale.** A shown message records the action that caused it, and the next action clears the status line (UX-8).
- **Never cut.** Surfaces wrap, and a test holds the length limits above.
- **Never hidden.** No layout may hide a surface. D022 places them; until then they are the status line and D001's notice bar.
- **Only an action shows its result.** A script or agent receives the same code and data. A core `notice` event is always shown.
- **The code** is shown on request.

### Unexpected errors and the diagnostic log

**Decision: every error nobody expected ends in one place: an entry in the diagnostic log and one fault notice.**

The browser host installs `error` and `unhandledrejection` listeners first.
The same path takes a `fault` refusal, a store listener that throws (D002), D004's `subscriber.failed` notice and a preview that throws.
A repeat raises a count instead of a second notice.

The *diagnostic log* holds the 200 newest action ids, message codes, state changes and faults, in memory only.
`TestHook.errors()` returns its faults (D005).

### Start-up states and safe start

**Decision: start-up runs in fixed stages, each with a named failure state, and no state writes or removes a stored document.**

```mermaid
flowchart TD
    page["index.html: static text"] --> boot["Boot loader (D006-4)"]
    boot -- a script fails --> s1["start.load-failed"]
    boot --> feat{"Required features?"}
    feat -- no --> s2["start.unsupported"]
    feat -- yes --> kern["Load the kernel"]
    kern -- fails --> s3["start.kernel-failed"]
    kern --> mark{"Did the last start finish?"}
    mark -- no --> ask["Dialog: start.interrupted"]
    mark -- yes --> restore["Restore and first display"]
    ask -- try again --> restore
    ask -- start without it --> empty["Empty and detached (D001)"]
    restore -- fails --> unread["Empty, with the Unreadable notice (D001)"]
    restore --> ready["Ready"]
    empty --> ready
    unread --> ready
```

| State | Shown when | Offers |
| --- | --- | --- |
| `start.no-script` | No script runs: static text, as in D001 | Nothing |
| `start.load-failed` | A script fails to load or run | Reload, and later D006-9's recovery action |
| `start.unsupported` | WebGL 2 or another required feature is missing | The supported browsers (D006) |
| `start.kernel-failed` | The kernel does not load | Reload |
| `start.interrupted` | The last start in this tab did not finish | Try again. Start without the stored model. Download it. |
| `start.failed` | Anything else thrown during start | Reload |

- **Failure screen.** It shows the state's text and code, the build stamp and "Copy details". The build copies the `start.*` rows into the page and the boot loader, so the text is declared once.
- **Safe start.** Before restoring, the host writes a marker in the tab's session storage, and removes it at Ready. A marker found at start means the last start hung or crashed, which D001-4's error handler cannot catch. Nothing opens until the user chooses.
- **Lost view.** While the graphics context is lost, `view.context-lost` shows and tools ignore the pointer. On return the view redraws (D001-4). If it does not return, `view.failed` offers "Save a file" and Reload.

### A display failure after a commit

**Decision: when the view fails on a change message, the commit stands, the view rebuilds once, and only then is the user told.**

The view rebuilds the changed definitions from the read model (D003).
If that also fails, `view.failed` shows with Undo, "Save a file" and Reload.
Storage is a separate subscriber, so saving continues (ARCH-5).
Open is the exception: a document is displayed before it replaces the open one, and a failure refuses it (D001-4, D011).

### Model health

**Decision: `validate` is a structural check run where its cost fits, and three further signals cover what it misses.**

Measured for D011 ([study](../reviews/2027-01-file-formats/README.md)), in Chromium: `validate` of a whole document took 1.6 s at House size and 7.5 s at Building size, so no commit runs it.

| Signal | Source | Checked | On a finding |
| --- | --- | --- | --- |
| Structure problems | `Geometry.health`, from `validate` | On open (D011), before each export, after a fault, on request | A warning with a count. |
| Open body | The read model's `closed` flag | At each commit | A warning when an edit other than Erase opens a closed body. Replaces D001-10's (BUG-9). |
| Unchecked commit | The kernel notice `postcondition-skipped` | At each commit | A warning, and `Geometry.health` at idle (D007, KC-5). |
| Self-crossing | A new adapter query, flat faces only | After `transform`, before its transaction commits | The refusal `geometry.self-crossing` |

**Decision: until the kernel checks it, the adapter refuses a transform that pushes flat faces of one body through each other (KC-1).**

- **The test.** For each face the transform moved or reshaped, the kernel's query `intersectEdgeFace` finds an edge that passes through a face, either way round. A touch is allowed, and so are two bodies that overlap.
- **Measured for this design** ([measurements](../reviews/2026-12/measurements.md)): on KC-1's shape it found both moves that cross and passed the two that stop short or touch. Untuned, it took 76 ms at 1,611 faces.
- **Not verified:** other shapes, and an edge that meets a face exactly at its border. Curved faces are skipped. If D009-9 finds the test unreliable, it ships as a warning and a listed limitation.
- **The text:** "Moving this face would push the solid through itself. Use Push/Pull to join the parts, or move it less."
- **Upstream.** The request "report faces of one body that pass through each other" joins [D003](D003-kernel-boundary.md)'s requests.

### The diagnostics file

**Decision: "Report a problem" saves a readable local file that the user sends by their own means.**

```ts
interface Diagnostics {
  format: "plumbline-diagnostics"; schema: 1
  build: BuildInfo; channel: string                  // D006
  environment: {
    userAgent: string; languages: string[]
    viewport: [number, number, number]               // width, height, pixel ratio
    renderer: string | null                          // the graphics renderer, where the browser reports it
    storage: { used: number; quota: number } | null
  }
  document: { definitions: number; instances: number; faces: number; edges: number
              openBodies: number; problems: number; units: string }   // counts only: no names, no coordinates
  log: DiagnosticEntry[]                             // the diagnostic log, newest last
  model?: unknown                                    // the document as Save writes it, only if the user ticks the box
}
interface DiagnosticEntry {
  at: number                                         // milliseconds since start, from the host's clock
  kind: "action" | "message" | "fault" | "state"
  code: string                                       // an action id, a message code or a state
  data?: Record<string, number | string>             // numbers and declared choices only
  error?: { name: string; message: string; stack?: string; kernel?: Refusal["kernel"] }   // document text blanked out
}
```

The dialog shows the text before it is saved.
D009-10 adds the file to the bug form of D006-2.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Codes and data travel, and are never renamed; text is made where it is shown, from one catalog. | Text can be reviewed, translated and shown in the user's units. | Sentences made in the core, as today. |
| 2 | A small text format of our own over the browser's `Intl`. | One language needs no library (D006's dependency rule). | A message-format library. |
| 3 | Status line for the last action, notice bar for conditions, dialogs only for choices; no timer. | A message leaves when it stops being true. | One line for all. Notices that fade. |
| 4 | A display failure never undoes a commit. | A drawing fault must not cost work (API-20). | Rolling the edit back. |
| 5 | Safe start by a marker in the tab's session storage. | It breaks a crash loop on the second try. | A stored key, which another starting tab would trip. D012 adds one under its lock. |
| 6 | A transform that pushes a solid through itself is refused. SketchUp allows it (D000 rule 3; not verified). | Volume and exports would be wrong, and Push/Pull joins the parts (KC-1). | Warn only. Wait for the kernel. |
| 7 | No automatic reporting. | Owner decision 2. | An error-reporting service. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. Plumbline never reads a diagnostics file. |
| Performance | `validate` stays out of commits. The crossing test must fit [D007](D007-performance.md)'s commit budget. |
| Security and privacy | Message text reaches the page as text, never markup. Diagnostics hold no names unless the model is included. |
| Accessibility | D025 maps each level to an announcement. No message relies on color, hover or a timer. |
| Help and documentation | D027-7 generates the Messages reference. The [glossary](../glossary.md) gains notice, fault, diagnostic log and safe start. |
| Tests | The completeness test, the length limits, a scenario per start-up state, and assertions on codes, not English (ARCH-20). |
| Kernel | All experimental, stable by 2027-Q2: a refusal's `code`, `kind` and `message`, verb `notices`, `refusalCodes`, `validate`, `intersectEdgeFace`. Largest cases verified: `validate` on 103,394 faces in browsers (D011), `intersectEdgeFace` in a body of 1,611 flat faces in Node (this design). Without `validate`, health shows open bodies only. Without `intersectEdgeFace`, crossings go unreported. |

## Risks

| Risk | Response |
| --- | --- |
| The crossing test refuses a valid edit. | It runs on D005's stored random sequences first. |
| Not verified: start-up states, context loss and the renderer name outside headless Chromium. | D005's browser coverage. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D009-1 | Catalog in `base/messages`: table, text, formatter. D001's and D008-3's strings and the operations' refusals and notes move to it. | 1 | M | D002-4, D013-2, D001, D008-3 | The table loads in Node, a refusal's length reads in the document's units, and no `new Refusal` or `tx.note` holds a literal. |
| D009-2 | The 39 `setStatus` calls take codes and follow the rules; the lint pattern | 1 | M | D009-1 | `setStatus` accepts no string, and each case of UX-8's table says what to do. |
| D009-3 | Every code of D003, D004, D008 and D011 worded; the completeness test | 1 | M | D009-1, D003-6, D004-2, D011-1 | The test finds a row for every code, and each damaged file of DOCS-18 shows its own message. |
| D009-4 | The presenter: routing, clearing, wrapping, core notices shown | 1 | M | D009-2, D004-4, D002-10 | "Too far" is gone after a tool change, and the longest text is readable in full at 600 px without hover. |
| D009-5 | Diagnostic log and the one path for unexpected errors | 1 | S | D009-4, D005-2 | A throwing listener, a rejected promise and a throwing preview each add one entry and one fault notice. |
| D009-6 | Start-up states, failure screen, safe start. Replaces D001's start messages. | 1 | M | D009-1, D006-4, D001-4, D002-10 | A start without WebGL 2, with a kernel that fails to load, or after one cut off in restore reaches its state and leaves the stored model unchanged. |
| D009-7 | Display containment and the lost-view states | 1 | M | D009-4, D003-8, D002-8 | With the view made to throw, the commit stands, storage still writes, and the view rebuilds or shows `view.failed`. |
| D009-8 | Model health: its three notices, and the check before export and on request | 1 | M | D009-4, D003-8 | A push that opens a closed body warns once, erasing a face does not, and a document with problems opens editable and warns on export. |
| D009-9 | Self-crossing check after a transform, with its register row, probe and upstream request | 1 | M | D009-3, D004-6, D003-8, D003-3, D027-5 | KC-1's move is refused, a move that only touches another face commits, and the request names a runnable case. |
| D009-10 | Diagnostics file and "Report a problem" | 1 | S | D009-5, D009-8, D006-2, D006-3 | The file matches its schema and holds no name from the document unless the box is ticked, and a test sees no network request. |

## Open questions

The owner accepted the recommendation on 1 January 2027.

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | When a move would push a solid through itself, refuse or warn? | Refuse. Warn and commit. | Refuse. |

## Changes after acceptance

| Date | Change | Agreed |
| --- | --- | --- |
| 2027-01-01 | The open question is marked as answered. | The owner answered "Yes, go straight on", which accepts the recommendation. |
| 2027-01-02 | Where the kernel's codes are, and what `stops` is for. | Found while building D003-6. |
| 2027-01-02 | The non-goal on storage names D034 for history, where it named D012. | A correction of a link. |
| 2027-01-02 | `validate` of a whole document takes 1.6 and 7.5 s, where 0.4 and 1.6 s stood. Those came from equal boxes, for which the kernel's caches answered. | A correction found while D011 was measured with different definitions. No rule changed. |
