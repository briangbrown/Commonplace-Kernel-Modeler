# D033 Real-time collaboration

| | |
| --- | --- |
| Status | Proposed |
| Area | Collaboration |
| Phase | 6 |
| Depends on | D003, D004, D007, D008, D010, D011, D012, D023, D032 |
| Addresses | 2026-12 review: COLLAB-6, COLLAB-7, COLLAB-8, COLLAB-10, COLLAB-13, COLLAB-14, COLLAB-15, COLLAB-17, COLLAB-3 |
| Tracking issue | [#38](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/38) |

## Summary

This direction design settles how several people will edit one document at once.
Each change travels as a *commit*: the state it produced, never an edit to run again.
A *relay*, a service that cannot read what it passes on, puts commits in one order.
A change that needs an answer makes only its author wait.
The full design waits until links and merging ([D032](D032-sharing-history.md)) are in use, but seven rules bind earlier designs now.

## Problem

- `app.js` never uses the network, and the security policy allows only Plumbline's own address (COLLAB-15).
- Today undoing Ana's push removes Bob's (COLLAB-3). [D004](D004-command-model.md) will refuse that undo instead.
- One edit run on two computers may give new faces different ids, or round differently (COLLAB-6, COLLAB-7).
- Nothing checks what arrives from someone else (COLLAB-14), or that both run the same kernel and tolerances (COLLAB-13, COLLAB-17).

## Goals

1. Up to five people edit one document, and end with equal definition hashes.
2. Every change is in everyone's copy, or shown to its author as not shared.
3. Undo takes back only a person's own step, or says why not.
4. The relay can read no name or geometry, and losing it stops only the sharing.

## Non-goals

- Links, comments and the merge: D032.
- Replay, where every computer runs every edit, until one log gives equal hashes in three browser engines and Node (COLLAB-7).
- A worker for each script or agent (COLLAB-17): each is an actor in its user's tab (D004).

## Design

### The approach

**Decision: people exchange commits that carry state, in one order, each made on the newest document version.**

```mermaid
sequenceDiagram
    participant A as Ana's browser
    participant R as Relay
    participant B as Bob's browser
    A->>A: Ana edits and sees it at once
    B->>B: Bob edits and sees it at once
    A->>R: commit, made on 41
    R-->>A: accepted as 42
    B->>R: commit, made on 41
    R-->>B: refused, here is 42, the next place is yours
    B->>B: load 42 and merge Bob's change (D032)
    B->>R: commit, made on 42
    R-->>B: accepted as 43
    R-->>A: commit 43
```

```ts
// Sealed (encrypted) as D032 seals a copy. The relay sees its size, time and sender's link, and the number it was
// made on.
interface Commit {
  version: Document["version"]        // D010: its parent is the document version it was made on
  parentHash: string                  // of that version's document record (D011): a missing or reordered commit shows
  requires: Manifest["requires"]      // D011: the schema and kernel release needed to read it
  changes: ChangeRecord[]             // D004: who, what, and what each entity became. Several, if more was
                                      // edited while the last was on its way
  records: ChangeMessage["records"]   // D004: the new value of each changed record
  parts: Part[]                       // D011: each changed definition, whole, and each new picture. Hashes
                                      // are checked on arrival
}
```

- **One number.** The relay compares only the number a commit was made on. So one browser has checked each shared document version whole, by [D010](D010-document-model.md)'s rules.
- **Merging** (D032) has work only where both changed the same solid or record. The rest is taken in.
- **The next place is kept** for a refused browser for a few seconds. In a simulation ([measurements](../reviews/2026-12/measurements.md)), a person with slow merges beside a fast agent waited up to 24 minutes without this, and 8 s with it.

### A change that needs an answer

**Decision: the shared document never waits for an answer.**

1. What was accepted first stands. Each question is answered "Theirs" for now, and the person's other work is shared.
2. Their own result becomes a *held change*: a marked document version in their library ([D012](D012-storage.md)), shown as not shared.
3. Their answer, one of D032's four, is a new commit. Anyone whose change it replaces is told.

Measured for this design in Node: in each of 401 rounds, three to five people edited one small model at once.
In 275 nobody was asked. With three people in one solid, 38 of 49 held a change.
In 400 rounds the shared model equaled the accepted edits in sequence. In the other only the merge gave a closed solid.

### What today's rules become

**Decision: undo may fall back on a merge, and the other rules hold.**

- **Undo** that D004 refuses is done by D032's merge, as a new commit, unless that raises a question.
- **`remote`** (D004) marks another person's commit. It joins no undo list here. Loading it empties the kernel's history there, so undo needs stored definition versions.
- **One tab still writes** (D012). Other tabs follow it (D032-7), and "Saved" gains a count of unshared changes.

Measured: of 476 steps D004 would refuse, the merge took back 399. All 397 that could be compared were right.

### The relay and its links

**Decision: the relay and D032's share service are one deployment, and each person gets a link of their own.**

- **It never runs the core.** Browsers merge and check. It keeps a sealed copy and the commits since, so joining needs no replay (COLLAB-8). Only D032's worker contacts it.
- **Roles.** Viewers follow in review mode ([D023](D023-touch-pen-trackpad.md)), commenters also send D032's comments, editors send commits, and the owner ends links. The relay knows each link's role and refuses the rest.
- **Checks.** Each browser checks a commit as it checks a file ([D008](D008-security-privacy.md), [D011](D011-file-format.md)), and stops, saying so, at one that fails. D032's corner check gives a notice, because `validate` missed a corner off its face (COLLAB-14). The link, never an entity's id, says who sent it.
- **Releases.** A browser edits only if it meets the document's `requires` stamps and would not raise them (COLLAB-13).
- **Presence** (name, camera, open group and selection) is sealed, never stored, and locks nothing.

### What must stay open now

**Decision: only what is stored or promised must be right before the full design.**

| # | Rule | Kept by |
| --- | --- | --- |
| 1 | Change records and undo steps name their actor, and the definition versions before and after. | D004-3, D004-4 |
| 2 | A command names what it acts on by reference, and never reads the session. | D004-2, D010-4 |
| 3 | Ids are random, and each start has a new kernel writer (COLLAB-6). | D010-2, D003-6 |
| 4 | Instances are records apart from geometry, and a transaction is atomic across definitions (COLLAB-10). | D010-1, D004-3 |
| 5 | One definition version can be hashed, stored and loaded alone, with its lineage. | D011-5, D012-2 |
| 6 | Only the setting `kernel.tolerances` changes the kernel's tolerances (COLLAB-17). | [D003-6](D003-kernel-boundary.md), D010-1 |
| 7 | To a program, `ok` means done in this copy. A later `remote` change may replace it. | [D029](D029-scripting-headless.md)'s fifth promise |

### When the full design starts

**Decision: it starts when all four hold, and Phase 6 can end without it.**

1. Links and merging are in use, and the owner finds them not enough (owner decision 12).
2. People had to edit at once on three recorded occasions.
3. D032-9's merges also hold on curved and painted faces.
4. Someone will keep the service running.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Commits carry state, in one order. | Every copy loads what one browser made, so engines need not agree (COLLAB-7). | Replay: 156 s for a wall that loads in under 50 ms (COLLAB-8). A replicated data type, which merges by itself: one of two geometry changes was lost unnoticed (COLLAB report). |
| 2 | The relay compares one number. | It needs nothing else. | Comparing definition versions: fewer commits sent twice, but the relay sees ids. |
| 3 | Presence, not locks. | 14 of 18 operations can change more than the open definition. | One writer per definition (COLLAB-10). |
| 4 | Nobody waits for another's answer. | One question stops one person. | Stopping everyone. |
| 5 | Undo by merge where D004 refuses. | Little is undone otherwise. | One undo list for all (COLLAB-3). |
| 6 | One optional service for links and live editing (COLLAB-15). Narrows [ADR-0003](../decisions/0003-static-files-no-server-code.md) (owner decision 2). | One address to trust and run. | A relay of its own. Accounts. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None: commits use D011's entries. |
| Performance | Showing 1,002 received faces takes 63 to 118 ms (COLLAB report), so a worker should run the core ([D007-5](D007-performance.md)). |
| Security and privacy | The service gets sealed changes, and sees sizes, times and network addresses. Everyone invited gets a whole copy, hidden objects too. The privacy page says so. |
| Accessibility | People are told apart by name, not color alone. |
| Help and documentation | Codes `live.*` join [D009](D009-errors-recovery.md)'s catalog, and commit, relay and held change the [glossary](../glossary.md). |
| Tests | Clients in Node make random edits through a relay in memory that drops connections. |
| Kernel | All experimental, stable by 2027-Q2. `saveModel` and `loadModel`, verified to 100,500 flat faces (D011): without them nothing is exchanged. `loadKernel({ writer })`, verified at 2,400 (D010): without it, the kernel's own tag. D032's merge calls, as listed there. Request for D003's page: an edit at a given id position, for replay only (COLLAB-6). |

## Risks

| Risk | Response |
| --- | --- |
| The kernel's merge is wrong (6 of 664) or slow (15 s at 9,600 faces) (D032). | D032's four checks turn doubt into a question. A merge that outlasts its place becomes a held change. |
| The service ends, or an invited person spoils the model. | Each library keeps the document and its history (D012). |
| Not verified: a browser, a real network. | D033-1 tries the first, D033-2 the second. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D033-1 | The full design, with a trial against a relay in memory | 6 | L | D007-5, D032-5, D032-7, D032-9 | The owner has accepted it, and in its trial, in three browser engines, five clients that lose connections end with equal hashes. |
| D033-2 | The relay: one person edits, others follow and comment | 6 | XL | D033-1, D032-3 | An edit at the House size shows on a phone within two seconds, and nothing the relay stores can be read without the key. |
| D033-3 | Several editors: merging, held changes, undo | 6 | XL | D033-2, D004-10 | Five clients making random edits for an hour lose no change, end with equal hashes, and never undo another person's work. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | How many may edit at once? | Two. Five. More. | Five. Any number may follow. |
