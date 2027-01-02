# D031 Agent integration

| | |
| --- | --- |
| Status | Proposed |
| Area | Platform |
| Phase | 2 to 5 |
| Depends on | D002, D003, D004, D005, D006, D007, D008, D009, D010, D012, D013, D020, D021, D022, D024, D025, D026, D029, D032, D034 |
| Addresses | 2026-12 review: API-12, DOCS-16, KB-1, KB-3, KB-7, KB-10, KB-14, KC-12 |
| Tracking issue | [#36](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/36) |

## Summary

An *agent* is a program that works for a person from plain requests, such as an AI assistant.
Plumbline gives it a small local server, which works on files or, once the user connects it, on the document open in a tab.
Its tools are made from the tables behind D029's API, so an agent has the commands and checks of a script, and nothing below them (KC-12).
It works in a *draft* beside the model, so several agents can work while the user goes on.
It only reads until the user allows more, and Plumbline sends nothing.

## Problem

- **No way in.** An agent finds no list of calls or description of the model, and cannot try an edit (API-12). The kernel's own agent server cannot read a Plumbline file, and nothing reaches the open document (KB-1).
- **The quick route is unsafe.** On live models the kernel's server undid an edit, and the application did not notice (KB-3).
- **Its habits are poor models.** Three tools ignore `dryRun: true` (KB-7), files are overwritten unasked, a cancel does nothing (KB-10), and 500 faces take 61 KB to list (KB-14).
- **Nothing to read.** No page says what a refusal means (DOCS-16).

## Goals

1. An agent can open, read, see, change, check and save a document.
2. Several agents work on one document, and the user never waits for them.
3. The user sees who works, and stops it or takes its work back with one click.
4. Nothing changes without a grant, and the user knows what may leave the device.
5. The merge gate ([D005](D005-quality-engineering.md)) proves this without a language model.

## Non-goals

- **An assistant inside Plumbline.** It waits for its own design, and for the owner's decision on who pays ([D008](D008-security-privacy.md) keeps keys out of the browser).
- **WebMCP,** by which a page offers tools to the browser's own agent: a later trial behind a flag, looking only.
- A server that other computers can reach, and protection from an agent that controls the browser.
- The API, callers and their limits: [D029](D029-scripting-headless.md).

## Design

### One server, two ways to a document

**Decision: the user's agent program starts one local server, `plumbline agent <folder>`, and the server reaches every document through an `Api` (D029).**

An *agent program*, in which a person talks to an agent, calls servers through the Model Context Protocol (MCP), an open standard.
Here a *tool* is one such call.

```mermaid
flowchart LR
    one[Agent program] -->|MCP| server["Agent server: tools"]
    two[Another agent program] -->|MCP| later["Its agent server"]
    server --> fileCore["Api and core in Node,<br/>on a file"]
    later --> server
    server -->|"one local address,<br/>a code for each agent"| link["Link worker in the tab"]
    link --> api["One Api for each turn"]
    api --> draft["Draft: a second core"]
    api -->|"small, watched"| core["Core of the open model"]
    draft -->|"Keep: one step"| core
    user[User] -->|"grant, Stop, Take back"| api
```

| | A file, from Phase 2 | The open document, from Phase 5 |
| --- | --- | --- |
| Changes | In memory until the agent saves | In a draft, and stored as always ([D012](D012-storage.md)) |
| Allowed by | The start command, for its folder: `--may edit,export`. Otherwise reading only | The user, in the Agent panel |

Saving refuses when the file changed meanwhile, keeps the earlier file beside the new one, and overwrites nothing else (KB-10).
Each opened file is a copy in a process of its own, which ends a call after 60 s or at 2 GB.

### Handles

**Decision: an agent's work is named by a *handle*, never by the connection it came through.**

The standard has no sessions any more ([study](../reviews/2027-01-history-and-sharing/README.md)).
`open`, `create` and `connect` return a handle for a document, and `begin` one for a *turn*, the changes for one request.
Every later call names one, and short names, such as `f7`, belong to their document's handle.
A change also carries a name of its own (`once`, D029): sent twice, it does its work once.

### Drafts

**Decision: in a tab, a turn works in a draft: a second core on the same stored versions, with a head of its own in the document's history ([D034](D034-history.md)).**

```mermaid
flowchart LR
    begin["begin: a draft<br/>on the head"] --> work["Agent works,<br/>user goes on"] --> finish["finish"]
    finish --> same{"Did both change<br/>one thing?"}
    same -- no --> keep["Keep: one step,<br/>by the agent, for the user"]
    same -- yes --> merge{"Does D032's<br/>merge settle it?"}
    merge -- yes --> keep
    merge -- "no, twice at most" --> repair["The agent gets<br/>the facts"] --> work
    merge -- "no, a third time" --> ask["The user chooses"]
```

- **Cheap.** In 400 pairs of edits two cores on one kernel gave the same bits as each alone, and a copy of 200 definitions took 51 MB (study). A draft loads only what it needs.
- **Stored** step by step, like the model (D012), so a draft outlives a reload.
- **Shown on request** in place of the model, under a bar that names it.
- **Kept,** it is one step with the agent as `actor` and the user as `for`. What only one side changed since the draft began is taken whole, with its ids, and D010's checks run.
- **A conflict** tells the agent what others changed, in a draft on the newest version. The user may choose either side, or keep the draft as a copy. Until D032-8 and D032-9 are built, whatever both changed is a conflict.
- **Discarded,** its steps are set aside (D034).

### The open model itself

**Decision: with the grant Edit, one small request may change the open model directly, while the user watches.**

It needs a visible tab, and ends after ten changes (assumption) or two minutes without a call.
A change waits while the user drags or types, for 30 s at most.
The turn is a batch (D004).

### Undo and Stop

**Decision: the user's Undo takes back only the user's own steps. Each turn has its own "Take back", in the Agent panel and in the History list.**

- **Take back** works as D034's Undo beneath other people's steps, and is refused where somebody changed the same thing since. Of three agents' turns in the open model, a simulation refused 2 to 99%, by how often the root was edited (study).
- **Stop** ends one agent or all, once its kernel call is done. Pause holds the next call (D029). A stopped draft stays for review.

### What the user allows

**Decision: each connected agent holds one of three grants, until it disconnects, and the first offered is Look.**

| Grant | The agent can | The user gets |
| --- | --- | --- |
| Look | Read, take pictures, try changes | Its name and Stop in the top bar ([D022](D022-interface-shell.md)) |
| Suggest | Change a draft | Keep and Discard in D009's notice bar |
| Edit | Keep its own drafts, and change the model directly | Each as it lands, with "Take back" |

Exporting is a separate tick.
The page checks every call, and asks for grants itself.

### Trials

**Decision: every change can be tried first, on copies of the definitions it touches.**

A trial reports the change or the refusal, drops the copies (KB-7), and needs no grant.

```ts
// Three additions to D004. D029's Api passes on the first two. The third is for the host, from D031-10:
// keepDraft(actor: Id, draft: Id): Promise<Result<Moved>>   // the draft of an agent or a script becomes one step with two parents,
//                                                            // the head and the draft's last version (D034)
interface TransactionRequest { trial?: boolean }   // run on copies, report, drop them: no step, no change event, no ids answered
undo(actor: Id, past?: boolean, batch?: Id)        // with an open batch: only its newest transaction. The batch stays open:
                                                   // D004 refuses its later transactions as history.overtaken only after an undo without `batch`
```

### Connecting open tabs

**Decision: the user types the agent's one-time code into the Agent panel, and one worker, allowed one local address, connects.**

- **One address, many agents.** The first server takes the one fixed address and becomes the *bridge*. Later ones join it, and one takes over when it ends. Each agent has its own code and grant, for the document of one tab.
- **The bridge** listens on this computer only. It checks the code, Plumbline's web address and the `Host` header, against sites that pose as local. Five wrong codes or five minutes end the wait.
- **The page** keeps to its own origin; only the link worker's response names the local address (D008). In Chromium it reached that address and no other, and a page that counted as public first needed the user's permission ([measured](../reviews/2026-12/measurements.md)).
- **Not verified:** Firefox, Safari, and whether the hosting service can send one file its own policy. If it cannot, the page's policy gains the address.

### What leaves the device

**Decision: Plumbline sends nothing; what an agent reads goes to its program, and the panel says so before connecting.**

> This program can read the whole document, hidden parts included. It may send it to the service it uses. Plumbline cannot see or limit that.

It cannot read other documents, earlier steps, others' drafts or preferences.

### Text in a document is data

**Decision: names, notes and properties reach an agent only as quoted data, and safety never depends on the agent respecting that.**

They are cut to length, cleaned, and never part of a tool's description.
No tool reads a web address, runs a program or leaves the folder, and grant, draft and "Take back" hold a misled agent.

### Tools from the tables

**Decision: the tool list is made from `Api.entries()`, and limited to 40 tools and 30 KB.**

| Tools | What they do |
| --- | --- |
| Up to 28 rows marked as tools | One command or query each, such as `push` or `measure` |
| `commands`, `run` | All other rows: explained by the first, run by the second, several as one transaction |
| `open`, `create`, `connect`, `save`, `export`, `picture`, `focus`, `begin`, `finish`, `undo` | The work. `focus` tells what the user has selected |

```ts
// One more optional member of a command or query row (D004, D029), carried by ApiEntry.
// The row's schema also marks each entity reference, length and angle, for the tool layer to translate. Numbers are
// meters, and a length sent as text needs its unit (D013).
agent?: { tool: boolean; advice: string }      // advice: when to use it, what to check before and after

// Two releases can meet: the tab sends its own entries and sentences, and only another major API version is refused.

// core/api: what a host gives the tool layer for one document. One for files, in hosts/node; one for the tab, in hosts/browser.
interface AgentHost {
  api(turn?: Id): Api                                      // source "agent", `work` the turn (D029). Without one: reading only
  begin(title: string, direct?: boolean): Promise<Result<Id>>   // the turn's handle. A draft, unless `direct` is allowed
  finish(turn: Id): Promise<Result<Finished>>              // joins and keeps it. Asked again, it tells how things stand
  undo(turn: Id): Promise<Result<Moved>>                   // its newest change; once it is finished, the whole turn
  picture(from: string | object, width: number, turn?: Id): Promise<Result<Uint8Array>>   // PNG, at most 1,024 px a side.
                                                           // from: a named view, such as "top", or D020's camera
  focus?(): Promise<Result<object>>                        // in a tab: selection, edit context and camera, as plain data
}
interface Finished {
  state: "kept" | "waiting" | "discarded" | "conflict"     // waiting: the user has not answered yet
  changed?: { definition: Id; actor: Id; label: Label }[]  // in a conflict: what others did to the same things
}
// New codes, worded by D009:
//   input:        agent.unknown-name, agent.unknown-handle
//   unavailable:  agent.not-connected, agent.user-busy, agent.stopped, agent.limit
```

Only queries are marked read-only, because an agent program may run such tools unasked (KB-10).

**Decision: MCP is spoken by the standard's own package, `@modelcontextprotocol/server`, major version 2, in `hosts/node`.**

It refused unknown fields (KB-7) and passed a cancel on (measured).
[D006](D006-release-delivery.md)'s admission rules apply (ECO-5).

### Answers an agent can use

**Decision: an answer is short lines of text, at most 16 KB, with a *short name* for each thing and a mark for the rest.**

```text
outline { "in": "doc4" }
  f7 Face, facing up, 6.000 m by 4.000 m, middle at 3.000 m, 2.000 m, 0.000 m, "Oak"
push { "in": "turn9", "face": "f7", "distance": "1'", "trial": true }
  Would add 7.315 m³ and change 5 faces. Nothing was changed.
push { "in": "turn9", "once": "a1", "face": "f7", "distance": "1'" }
  Refused, stale (reference.stale): the user split f7 into f12 and f13.
```

- **Short names.** `f7` stands for an entity reference with its definition version. [D010](D010-document-model.md)'s resolver carries it forward or refuses it as stale.
- **Detail on request.** `outline` ([D025](D025-accessibility-i18n.md)) opens one row at a time.
- **After a change** the answer lists what was made, changed and removed, and what others changed since the last call.
- **Refusals** give code, kind, sentence and data ([D009](D009-errors-recovery.md), DOCS-16).
- **Pictures** never move the user's view. For files, a small software renderer draws them: D021's line drawings are slow at an angle.

### What an agent reads first

**Decision: one guide page tells an agent how to work, the server sends the same text, and two lists are served with the application.**

`commands.json` and `messages.json` in `help/reference/` ([D026](D026-help-onboarding.md)) hold every command, query and code.
A second page, for people, covers set-up, grants and privacy.

### Tests

**Decision: stored conversations, lists of calls with expected answers, run against a file and a tab without a language model.**

They cover refusals, two agents at once, names that read like instructions, foreign paths, and cancel.
At each release two agent programs try ten tasks, started by hand (D006-5).

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | An agent server on the user's computer | An agent must see results. | Agents write scripts that people run. |
| 2 | The standard's own package | It keeps up with the standard. | The kernel's layer, which ignores a cancel. |
| 3 | Generated tools, limited in number | A long list costs every conversation. | Every row a tool. Only `run`: a lookup before every call. |
| 4 | A trial runs on copies | It touches nothing. | Running and taking back: Redo repeated the trial (measured). A dry run in each command (KB-7). `check` alone: a pass can still fail (KA-7). |
| 5 | Work happens in a draft | The user goes on, beside several agents. | A proposal in the open model, for which the user waits. |
| 6 | A conflict goes to the agent first | The user is asked less. | Asking the user each time. |
| 7 | A code and a link worker. Narrows [ADR-0012](../decisions/0012-static-hosting-with-a-content-security-policy.md). | The page stays closed. | A network relay: the model would leave the device. A browser extension. Serving the application locally: another origin, without the user's documents. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. |
| Performance | At 2,400 faces a push took 134 ms, its trial 281 ms (measured). |
| Security and privacy | D008's privacy page gains a row. |
| Accessibility | Connecting, a waiting draft and a finished turn are announced. |
| Help and documentation | The [glossary](../glossary.md) gains agent, handle, turn, trial, grant, draft, bridge and short name. |
| Tests | Only connection scenarios may contact the local address. |
| Kernel | `Model.clone` for trials, `loadModel` for drafts: experimental, stable by 2027-Q2, verified to 2,400 flat faces (measured). Without `clone`, a trial loads the saved form. |

## Risks

| Risk | Response |
| --- | --- |
| Not verified: two cores in a browser. In the page, a draft's kernel calls would stop the drawing. | D031-9 tries it, once D007-5 has settled where the core runs. |
| A browser stops allowing local addresses. | Files need none, and each release tries it. |
| Another program on the computer poses as the server. | It can already read the user's files. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D031-1 | `agent` on the rows, `trial`, and undo inside an open batch | 2 | M | D004-10, D029-2 | In Node a trial of every command reports what the real run then does, and changes no saved byte, Undo or Redo. |
| D031-2 | Tool layer: list, handles, short names, units, turns, stored conversations | 2 | M | D031-1, D009-3 | The list keeps its limit, and the stored conversations, one with a call sent twice, pass in memory. |
| D031-3 | Experimental server on files | 2 | M | D031-2, D029-3 | An agent program changes the sample, and Plumbline opens the result. Without `--may edit` no byte changes, and two conversations in one server never mix. |
| D031-4 | Both pages and both lists | 2 | S | D031-3, D027-7 | The site serves both lists, and a check finds the page and the server's text equal. |
| D031-5 | `outline` as the first tool, and pictures of files | 3 | M | D031-3, D020-1, D025-8 | A stored conversation finds, paints and pictures one post of the sample by its description alone. |
| D031-9 | A second core beside the open model, tried in three browser engines | 5 | M | D007-5, D034-1 | At the House size both end as each would alone, and the frame times decide where a draft runs. |
| D031-10 | Drafts: stored, shown, kept, discarded | 5 | M | D031-9, D022-4, D024-5, D034-3 | Keep is one step, also after an Undo beneath the draft, Discard leaves the model's bytes, and a reload brings a draft back. |
| D031-11 | Conflicts: what the agent is told, and what the user may choose | 5 | M | D031-10 | What both changed never lands unasked, and either side, or a copy, can be chosen. |
| D031-6 | The server in D029's package, no longer experimental | 5 | L | D031-4, D031-5, D029-8 | A call that never ends is stopped, and two agent programs complete the ten tasks. |
| D031-7 | Connecting tabs, to look only: code, bridge, link worker, Agent panel, pictures, `focus`, Stop | 5 | L | D031-6, D006-5, D008-5, D022-4 | A wrong code, another site and a false `Host` are refused, two agent programs look at once, and each supported browser connects or says why not. |
| D031-8 | Suggest and Edit in a tab: drafts, the direct way, "Take back" | 5 | L | D031-7, D031-11 | While two agents and the user change the House model, Undo takes only the user's steps, "Take back" one turn, Discard leaves the model's bytes, and a conflict reaches the agent first. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | May an agent save over the file it opened? | Yes, keeping the earlier file. Only under a new name. | Yes: people expect one file. |
| 2 | Does a connected agent see hidden parts? | Yes, marked as hidden. No. | Yes, or it builds into what it cannot see. |
| 3 | Should agents in the open model come earlier than planned? | No, after the API. Yes, right after Phase 3. | Yes: drafts also try out what D033 needs. D031-7 would then follow D031-5. |
