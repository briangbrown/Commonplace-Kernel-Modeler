# D033 Real-time collaboration

| | |
| --- | --- |
| Status | Proposed |
| Area | Collaboration |
| Phase | 6 |
| Depends on | D003, D004, D007, D008, D010, D011, D012, D023, D032, D034 |
| Addresses | 2026-12 review: COLLAB-6, COLLAB-7, COLLAB-8, COLLAB-10, COLLAB-13, COLLAB-14, COLLAB-15, COLLAB-17, COLLAB-3 |
| Tracking issue | [#38](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/38) |

## Summary

This direction design lets several people, and their agents, edit one document at once.
They exchange the steps of [D034](D034-history.md), in one order, through a *relay* that cannot read them.
No CRDT holds the model: a solid needs somebody who can say "ask first".
Whoever was slower loads the newest version, and their waiting commands run again.
It may come last ([ADR-0040](../decisions/0040-editing-together-is-a-goal.md)), so six rules bind earlier designs now; two wait.

## Problem

- `app.js` never uses the network, and the security policy allows only Plumbline's address (COLLAB-15).
- Undoing Ana's push removes Bob's (COLLAB-3).
- One edit gives new faces different ids on two computers (COLLAB-6, COLLAB-7).
- Nothing checks what arrives from others (COLLAB-14), or that all run the same kernel and tolerances (COLLAB-13, COLLAB-17).

## Goals

1. Up to five people edit one document, and end with equal hashes.
2. Every change is in everyone's copy, or shown to its author as not shared.
3. Undo takes back only a person's own step, or says why not.
4. The relay can read no name or geometry, and losing it stops only the sharing.

## Non-goals

- Links, comments and the merge: [D032](D032-sharing-history.md).
- Drafts on one computer: [D031](D031-agents.md).

## Design

### One order, and no CRDT for the model

**Decision: people exchange steps that carry state, in one order. No CRDT holds the model, but three ideas of CRDTs are used.**

A CRDT (conflict-free replicated data type) merges by itself, so it must accept every change.
That suits text. But two people can put two groups into each other, or move and cut one wall.
Of 25 pairs of such edits, each of three CRDT libraries got 4 right. In the rest it lost work unseen, broke a rule of D010 or was wrong.
One order alone did no better. With D032's merge it was right, or asked, in 23 ([study](../reviews/2027-01-history-and-sharing/README.md)).

- **Used:** whoever creates something gives it its id. Tags merge one by one, and the place in a list is a text between its neighbors. A deletion wins only over what its maker had seen.
- **Perhaps later:** a CRDT for a comment that two people type.
- **No stack to build on.** DeltaDB is closed and made for text. Automerge's, which carried our steps, is not ready.

```mermaid
sequenceDiagram
    participant A as Ana's browser
    participant R as Relay
    participant B as Bob's browser
    A->>R: step, made on 41
    R-->>A: accepted as 42
    B->>R: step, made on 41
    R-->>B: refused, here is 42, the next place is yours
    B->>B: load 42, run Bob's commands again
    B->>R: step, made on 42
    R-->>B: accepted as 43
    R-->>A: step 43
```

- **What is sent** is the step, sealed (encrypted) as D032 seals a copy, with the hash of the version it was made on. Sharing starts with a whole copy, because older steps hold erased work.
- **The relay takes only steps made on the newest version,** which their browser checked whole.
- **The next place is kept** for a refused browser for a few seconds. Else a slow person beside a fast agent waited up to 24 minutes (simulated, [measurements](../reviews/2026-12/measurements.md)).

### When somebody was faster

**Decision: my few unsent commands run again on the newest version, on a second core that nobody sees. D032 merges long work, files and other releases.**

A command run again keeps its purpose: a window stays in the wall that the other person moved.
In 1,013 random pairs it asked without need in 63, and the merge in 175.
Without these checks 158 were wrong unseen:

1. What I move, erase or join was not changed by others.
2. What I draw on a face follows that face, and its ends follow the corners they were snapped to.
3. A face that others divided is a question, unless the command takes all its pieces.
4. Afterwards every face of the others is there, no solid is open, and my commands made as many faces and edges as before.

### A question

**Decision: the shared document never waits for an answer.**

1. A name, a tag, a place or a setting goes to the later writer, with a notice to the other. A solid, or a deletion against a change, is a question.
2. What was accepted first stands for now, and the person's other work is shared.
3. Their own result waits as a second line in their history, marked not shared. Their answer is a new step.

### Undo

**Decision: each person undoes their own steps. Beneath other people's steps, Undo makes a new one.**

Where D004 refuses, D032's merge does it, unless that raises a question.

### The relay and its links

**Decision: the relay and D032's share service are one deployment, and each person gets a link of their own.**

- **It runs no core.** It keeps a sealed copy and the steps since.
- **Roles.** Viewers follow ([D023](D023-touch-pen-trackpad.md)), commenters comment, editors send steps.
- **Checks.** Each browser checks a step like a file ([D008](D008-security-privacy.md)), and stops at one that fails. The link, never an id, says who sent it.
- **Releases.** A browser edits only if it meets the document's `requires` stamps (D011) and would not raise them (COLLAB-13).
- **Presence** (name, camera, open group and selection) is sealed, never stored, and locks nothing.

### What commands and model must keep now

**Decision: only what is stored or promised must be right before the full design.**
Rules 3 and 4, decision 2 and "Undo" change accepted designs, and wait for question 2.

| # | Rule | Kept by |
| --- | --- | --- |
| 1 | A step names who made it, for whom, and its versions, and keeps its commands and what they returned. | D004-3, D034 |
| 2 | A command names its targets by reference, with version and copy, and never reads the session. | D004-2, D010-4 |
| 3 | A drawing command may name the face it lies on, and the corner each point was snapped to. | D004-5 |
| 4 | A divided face answers with all its pieces. | D010-4 |
| 5 | Ids begin with a random name, new for each loaded kernel (COLLAB-6). | D010-2, D002-5 |
| 6 | Instances are records apart from geometry, and a transaction is atomic across definitions (COLLAB-10). | D010-1, D004-3 |
| 7 | No code assumes one newest version. No file holds access rights or a relay's numbers. | D010-3, D011-6 |
| 8 | To a program, `ok` means done in this copy. | [D029](D029-scripting-headless.md) |

### When the full design starts

**Decision: after links and merging (D032), once someone will keep the service running and D032-9's merges hold on curved and painted faces.**

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Steps that carry state, in one order. | Every copy loads what one browser made, and somebody can ask. | A CRDT. One log that every computer runs: 156 s for a wall that loads in under 50 ms (COLLAB-8). |
| 2 | Unsent commands run again, with checks. | They keep the purpose, and ask less. | Always merging. |
| 3 | The relay compares one version number. | It needs nothing else, and sees no id. | Comparing definition versions. |
| 4 | Presence, not locks. | Most operations can change more than the open definition. | One writer for each definition (COLLAB-10). |
| 5 | Nobody waits for another's answer. | It stops one person. | Stopping everyone. |
| 6 | One optional service for links and live editing (COLLAB-15). Narrows [ADR-0003](../decisions/0003-static-files-no-server-code.md) (owner decision 2). | One address to trust and run. | Accounts. Another product's service. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. |
| Performance | Loading a changed definition took 84 ms at 500 faces, 308 at 2,400. Running again took 0.2 to 0.5 s at 1,100 (study). |
| Security and privacy | The service sees sizes, times and network addresses. Everyone invited gets a whole copy. |
| Accessibility | People have names, not only colors. |
| Help and documentation | Codes `live.*` join [D009](D009-errors-recovery.md)'s catalog, and relay the [glossary](../glossary.md). |
| Tests | The study's pairs, and random edits through a relay that drops connections. |
| Kernel | `saveModel`, `loadModel`, `loadKernel({ writer })` and D032's merge calls: experimental, stable by 2027-Q2. Requested through D003: what a face became in an offset. |

## Risks

| Risk | Response |
| --- | --- |
| People are asked too often. | D033-1. |
| The service ends, or somebody spoils the model. | Each library keeps the document and its history (D012). |
| Not verified: two cores in a browser, receiving, a real network, tablets, curved faces. | D031 tries the first, D033-1 the rest. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D033-1 | The full design, with a trial against a relay in memory and one hour of two people | 6 | L | D007-5, D032-5, D032-7, D032-9 | The owner has accepted it, and in three browser engines five clients that lose connections end with equal hashes. The two are asked at most five times (assumption). |
| D033-2 | The relay: one person edits, others follow and comment | 6 | XL | D033-1, D032-3 | An edit at the House size shows on a phone within two seconds, and nothing the relay stores can be read without the key. |
| D033-3 | Several editors: commands run again, merging, questions, undo | 6 | XL | D033-2, D034-3 | Five clients making random edits for an hour lose no change, end with equal hashes, and never undo another person's work. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | How many may edit at once? | Two. Five. More. | Five. Any number may follow. |
| 2 | May unsent commands run again, and rules 3 and 4 and "Undo" change D004, D005 and D010? | Yes. No: always merge. | Yes. |
