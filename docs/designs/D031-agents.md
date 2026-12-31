# D031 Agent integration

| | |
| --- | --- |
| Status | Proposed |
| Area | Platform |
| Phase | 2 to 5 |
| Depends on | D002, D003, D004, D005, D006, D008, D009, D010, D012, D013, D020, D021, D022, D024, D025, D026, D027, D029 |
| Addresses | 2026-12 review: API-12, DOCS-16, KB-1, KB-3, KB-7, KB-10, KB-14, KC-12 |
| Tracking issue | [#36](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/36) |

## Summary

An *agent* is a program that works for a person from plain requests, such as an AI assistant the user already runs.
Plumbline gives it one small local server, which works on files or, once the user connects it, on the document open in a tab.
Its tools are made from the tables behind D029's API, so an agent has the commands, checks and refusals of a script, and nothing below them.
It only reads until the user allows more, each request is one undo step, and one button stops it.
Plumbline sends nothing, and a built-in assistant waits for its own decision.

## Problem

- **No way in.** An agent finds no list of calls, no description of the model beyond counts, and no way to try an edit (API-12). Given a Plumbline file, the kernel's own agent server stops with "Not a scene file" (KB-1).
- **The open document is out of reach.** A tab cannot be started as a program, and the page's policy blocks every other address (KB-1).
- **The quick route is unsafe.** Run on live models, the kernel's server undid an edit, back to 8 m³, while the application still held 12 m³ (KB-3).
- **Its habits are poor models.** Three tools ignore `dryRun: true` and make the edit (KB-7). Files are overwritten unasked, a cancel does nothing (KB-10), and 500 faces take 61 KB to list (KB-14).
- **Nothing to read.** No page or list says what may be called, or what a refusal means (DOCS-16).

The kernel's principle does fit: "The agent gets the verbs, nothing below them" (KC-12).

## Goals

1. An agent can open, read, see, change, check and save a document.
2. A user always sees a connected agent, and stops it or takes back a request with one click.
3. Nothing changes without a grant, and the user knows beforehand what may leave the device.
4. The merge gate ([D005](D005-quality-engineering.md)) proves this without a language model.

## Non-goals

- **An assistant inside Plumbline.** It gets its own design once connected agents show what people ask for, the owner has decided who pays for the model service, and no key is kept in the browser ([D008](D008-security-privacy.md); owner decisions 2 and 13).
- A server that other computers can reach.
- The API: [D029](D029-scripting-headless.md). Instructions for agents that work on this repository: [D027](D027-documentation-system.md).
- Protection from an agent that already controls the browser: it acts as the user.

## Design

### What stays the same

The site stays static files, and `Core` stays the only way to change a document ([D004](D004-command-model.md)).
"Measured" below means measured for this design ([measurements](../reviews/2026-12/measurements.md)).

### One server, two ways to a document

**Decision: the user's agent program starts one local server, `plumbline agent <folder>`, and the server reaches every document through an `Api` (D029).**

An *agent program* is the application in which a person talks to an agent.
It calls servers through an open standard, the Model Context Protocol (MCP).
Here a *tool* is one such call, not a modeling tool.

```mermaid
flowchart LR
    program[Agent program] -->|MCP| server["Agent server: tools"]
    server --> fileApi["Api on a file"]
    fileApi --> nodeCore["Core in Node"]
    server -->|"local address, after a code"| link["Link worker in the tab"]
    link --> tabApi["Api on the open document"]
    tabApi --> tabCore["Core in the tab"]
    user[User] -->|requests| program
    user -->|"grant, Stop, Undo"| tabApi
```

| | A file, from Phase 2 | The open document, from Phase 5 |
| --- | --- | --- |
| Reached by | `openFile` or `newFile` (D029), in a worker thread | The tab's `Api`, over a local address |
| Changes | In memory until the agent saves | Live, and stored as always ([D012](D012-storage.md)) |
| Allowed by | The start command: `--may edit,export`. Otherwise reading only | The user, in the Agent panel |
| Reach | The folder named at the start | That document. Opening another ends the connection |

- **Saving** refuses when the file changed meanwhile, keeps the earlier file beside the new one, and overwrites nothing else (KB-10).
- **Limits.** Each session has a process of its own, because kernel state is shared in one ([D003](D003-kernel-boundary.md)). It takes one document and one call at a time. A call on a file ends after 60 s or at 2 GB, and the file reopens as of the last finished turn. In a tab, D004 bounds each call.

### What the user allows

**Decision: a connected agent holds one of three grants, for one connection, and the first offered is Look.**

| Grant | The agent can | The user gets |
| --- | --- | --- |
| Look | Read, take pictures, try changes | Its name and Stop in the top bar ([D022](D022-interface-shell.md)) |
| Suggest | Change, but a turn counts only when kept | The result, marked as not done yet ([D024](D024-visual-design-rendering.md)), with Keep and Discard in D009's notice bar |
| Edit | Change the document at once | Each change as it happens, and one step in History |

Exporting is a separate tick.

- **The page** checks every call itself.
- **A proposal** is a turn on hold. As in a script run (D029-5), storage pauses and the user's edits wait, while the camera moves. A closed tab loses only the proposal.
- **The user goes first.** An agent's change waits while the user drags, types a value or runs a script, for 30 s at most.
- **One Undo.** In the page, Undo takes back the newest step, the user's or the agent's.
- **Stop**, like a cancel, lets a kernel call finish. It closes the turn, returns to Look, and offers Undo, or Keep and Discard for a proposal.

### Turns and trials

**Decision: the changes for one request form one *turn*, and a turn is one undo step.**

- **It starts** with `begin` and a title, or with the first change, which then names it. The top bar and History show it.
- **It ends** with `finish`, when the user changes something or presses Undo or Stop, or after two minutes without a call.
- **It is** a batch with a restore point, under the agent's own actor, with source `agent` (D004), so Undo takes it back whole (KB-3).
- **Inside it** the agent's `undo` takes back its newest change.

**Decision: every change can be tried first, on copies of the definitions it touches.**

With `trial: true` the core runs the commands on the copies, reports the change or the refusal, and drops them.
It works for every command (KB-7) and needs no grant.

```ts
// Two additions to D004, passed on by D029's Api.
interface TransactionRequest { trial?: boolean }   // run on copies, report, drop them: no step, no change event, no ids answered
undo(actor: Id, batch?: Id)                        // with an open batch: only its newest transaction. D029 still refuses it in a script
```

### Connecting an open tab

**Decision: the user types a one-time code from the agent into the Agent panel, and one worker, allowed one local address, makes the connection.**

```mermaid
sequenceDiagram
    participant U as User
    participant A as Agent program
    participant S as Agent server
    participant P as Plumbline tab
    U->>A: "Work in my open model"
    A->>S: connect
    S-->>A: a code
    A-->>U: shows the code
    U->>P: code and grant, in the Agent panel
    P->>S: link worker, with the code
    S->>P: calls, as D029's messages
    P-->>S: answers
    U->>P: Stop or Disconnect, at any time
```

- **The server** listens on this computer only, at one fixed address, from `connect` until the connection ends. It answers one tab, at Plumbline's own web address, with the right code. Five wrong codes or five minutes end the wait.
- **The page** keeps to its own origin; only the link worker's response names the local address (D008).
- **The browser asks too.** In Chromium, from an HTTPS page, the worker reached that address and no other. A page that counted as public first needed the user's permission (measured).
- **Not verified:** Firefox, Safari, and whether the hosting service can send one file its own policy. Where a browser refuses, the panel says so. If it cannot, the page's policy gains the address, as in [D032](D032-sharing-history.md).
- **Two releases can meet,** so the tab sends its own entries and sentences, and only another major API version is refused.

### What leaves the device

**Decision: Plumbline sends nothing; what an agent reads goes to its program, and the panel says so before connecting.**

> This program can read the whole document, hidden parts included. It may send it to the service it uses. Plumbline cannot see or limit that.

It cannot read other documents, kept versions or preferences.

### Text in a document is data

**Decision: names, notes and properties reach an agent only as quoted data, and safety never depends on the agent respecting that.**

They are cut to length, cleaned of control characters, and never part of a tool's description.
An agent can still be misled; the grant, the visible turn and Undo protect the user.
No tool reads a web address, runs a program or leaves the folder.

### Tools from the tables

**Decision: the tool list is made from `Api.entries()`, and limited to 40 tools and 30 KB.**

| Tools | What they do |
| --- | --- |
| Up to 28 rows marked as tools | One command or query each, such as `push` or `measure` |
| `commands`, `run` | All other rows: explained by the first, run by the second, several as one transaction |
| `open`, `create`, `connect`, `save`, `export`, `picture`, `focus`, `begin`, `finish`, `undo` | The session. `focus` tells what the user has selected |

```ts
// One more optional member of a command or query row (D004, D029), carried by ApiEntry.
// The row's schema also marks each entity reference, length and angle, for the tool layer to translate.
agent?: { tool: boolean; advice: string }      // advice: when to use it, what to check before and after

// core/api: what a host gives the tool layer. One for files, in hosts/node; one for the tab, in hosts/browser.
interface AgentHost {
  api: Api                                                 // source "agent"; its calls join the open turn
  begin(title: string): Promise<Result<void>>              // names the turn
  finish(): Promise<Result<void>>                          // ends it; under Suggest, asks the user to keep it
  picture(from: string | object, width: number): Promise<Result<Uint8Array>>   // PNG, at most 1,024 px a side. from: a named
                                                           // view, such as "top", or D020's camera as plain data
  focus?(): Promise<Result<object>>                        // in a tab: selection, edit context and camera, as plain data
}
// New codes, worded by D009:
//   input:        agent.unknown-name
//   unavailable:  agent.not-connected, agent.user-busy, agent.stopped, agent.limit
```

- **Size.** Ten drafted tools took 732 bytes on average (measured), so 40 fit. The kernel's 37 take 42 KB (KB-14).
- **Honest.** Only queries are marked read-only, because an agent program may run such tools unasked (KB-10). An unknown field is refused (KB-7).

**Decision: MCP is spoken by the standard's own package, `@modelcontextprotocol/server`, major version 2, in `hosts/node`.**

It speaks six editions of the standard, from 2024 to 2026.
It refused unknown fields and passed a cancel on (measured).
The kernel's layer does neither, lacks the newest edition, and is tied to one kernel version.
[D006](D006-release-delivery.md)'s admission rules apply (ECO-5), and D002's layer list gains the package.

### Answers an agent can use

**Decision: an answer is short lines of text, at most 16 KB, with a *short name* for each thing and a mark for the rest.**

```text
outline {}
  f7 Face, facing up, 6.000 m by 4.000 m, middle at 3.000 m, 2.000 m, 0.000 m, "Oak"
push { "face": "f7", "distance": "1'", "trial": true }
  Would add 7.315 m³ and change 5 faces. Nothing was changed.
push { "face": "f7", "distance": "1'" }
  Refused, stale (reference.stale): the user split f7 into f12 and f13.
```

- **Short names.** `f7` stands for a full entity reference with the definition version it was read at. [D010](D010-document-model.md)'s resolver carries it forward or refuses it as stale.
- **Detail on request.** `outline` ([D025](D025-accessibility-i18n.md)) opens one row at a time (KB-14). A face takes 105 bytes as a line, 758 with full references (measured).
- **After a change** the answer lists what was made, changed and removed, any notices, and the user's own changes since the last call.
- **Refusals** give code, kind, sentence and data ([D009](D009-errors-recovery.md)). The kind tells a mistake from a fault in Plumbline (DOCS-16).
- **Units.** Numbers are meters. A length sent as text needs its unit ([D013](D013-units-typed-input.md)).
- **Pictures** never move the user's view ([D021](D021-drawings-output.md)). For files, a small software renderer draws them, because D021's line drawings are slow at an angle.

### What an agent reads first

**Decision: one guide page tells an agent how to work, the server sends the same text, and two lists are served with the application.**

The lists, `commands.json` and `messages.json` in `help/reference/` ([D026](D026-help-onboarding.md)), hold every command and query with schema and advice, and every code with kind and sentence.
D031-4 copies them there until D026's help build does.
A second page, for people, covers set-up, grants and privacy.

### Tests

**Decision: stored conversations, lists of calls with expected answers, run against a file and a tab without a language model.**

They cover the refusals above, names that read like instructions, paths outside the folder, long answers and cancel.
How well agents model is tried by hand: ten tasks with two agent programs, in the release runbook (D006-5).

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | An agent server on the user's computer | An agent must see results to correct itself. | Do nothing: agents write scripts that people run. |
| 2 | The standard's own package | It keeps up with the standard. | The kernel's layer. One of our own. |
| 3 | Generated tools, limited in number | A long list costs every conversation. | Every row a tool: the list grows with each design. A single `run`: a lookup before every call. |
| 4 | A trial runs on copies | It answers what the edit will do, and touches nothing. | Running and taking back: Redo repeated the trial, and a full undo history lost its oldest steps (measured). A dry run in each command (KB-7). `check` alone: a pass can still fail (KA-7). |
| 5 | A proposal in place | The user keeps exactly what was shown. | A copy in the server, run again when kept: it may be refused. |
| 6 | A code and a link worker. Narrows [ADR-0012](../decisions/0012-static-hosting-with-a-content-security-policy.md). | The page stays closed. | A network relay: the model would leave the device. A browser extension. Serving the application locally: another origin, without the user's documents (DATA-13). |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. |
| Performance | At 2,400 faces a push took 134 ms, and its trial 281 ms (measured). |
| Security and privacy | D008's policy table already has a row for the address. Its privacy page gains one. |
| Accessibility | Connecting, a waiting proposal and the end of a turn are announced (D025). |
| Help and documentation | Two pages, two lists. The [glossary](../glossary.md) gains agent, agent program, turn, trial, grant, proposal and short name. |
| Tests | "Tests". Only connection scenarios may contact the local address. |
| Kernel | `Model.clone` for trials: experimental, stable by 2027-Q2. Largest case: 2,400 flat faces (measured). Without it, a trial loads the saved form. KB-7 and the ignored cancel join D003-3's requests page. |

## Risks

| Risk | Response |
| --- | --- |
| Text in a document, or elsewhere, misleads an agent. | The rules under "Text in a document is data". |
| A browser stops allowing local addresses. | Files need none, and each release tries the connection. |
| Another program on the computer poses as the server. | Outside D008's defense: it can already read the user's files. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D031-1 | `agent` on the rows, `trial`, and undo inside an open batch | 2 | M | D004-10, D029-2 | In Node a trial of every command reports what the real run then does, and changes no saved byte, Undo or Redo. |
| D031-2 | Tool layer: list, short names, units, turns, stored conversations | 2 | M | D031-1, D009-3 | The list keeps its limit, and the stored conversations pass on a document in memory. |
| D031-3 | Experimental server on files | 2 | M | D031-2, D029-3 | An agent program changes and saves the sample, and Plumbline opens the result. Without `--may edit` no byte changes. |
| D031-4 | Both pages and both lists | 2 | S | D031-3, D027-7 | The site serves both lists, and a check finds the page and the server's text equal. |
| D031-5 | `outline` as the first tool, and pictures of files | 3 | M | D031-3, D020-1, D025-8 | A stored conversation finds, paints and pictures one post of the sample by its description alone. |
| D031-6 | The server in D029's package, no longer experimental. D029-9 waits for this item. | 5 | L | D031-4, D031-5, D029-8 | A call that never ends is stopped, the file reopens, and two agent programs complete the ten tasks. |
| D031-7 | Connecting a tab, to look only: code, link worker, Agent panel, pictures, `focus`, Stop | 5 | L | D031-6, D006-5, D008-5, D022-4 | A wrong code, another site and a second tab are refused, no call changes the document, and each supported browser connects or says why not. |
| D031-8 | Suggest and Edit in a tab, with one Undo and the user going first | 5 | L | D031-7, D024-5, D029-5 | Discard restores the document's bytes, Undo takes the newest step whoever made it, and an agent's change waits for a drag and a script. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | May an agent save over the file it opened? | Yes, keeping the earlier file beside it. Only under a new name. | The first: people expect one file. |
| 2 | Does a connected agent see hidden parts? | Yes, marked as hidden. No. | Yes: otherwise it builds into what it cannot see. |
