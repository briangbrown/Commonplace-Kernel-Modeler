# D034 History: undo past saving and opening

| | |
| --- | --- |
| Status | Proposed |
| Area | Data |
| Phase | 1 to 2 |
| Depends on | D002, D003, D004, D007, D008, D009, D010, D011, D012, D022 |
| Addresses | 2026-12 review: DATA-11, UX-15, COLLAB-3 |
| Tracking issue | [#455](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/455) |

## Summary

Undo reaches back past a reload, a save, an update of Plumbline and the moment a file was opened, until a document's history fills 500 MB.
Every change is kept as a *step*, which is plain data: what changed, before and after, and who asked for it.
A step is stored the moment it happens and never changes.
The same steps serve the History list, named versions, an agent's draft and, later, people who work together.
A saved file holds no earlier step, because erased work would travel with it.

## Problem

- **Undo ends early.** It holds 48 actions at most, in memory. A reload, an opened file and an update each empty it (DATA-11).
- **The kernel cannot help.** A loaded model starts with an empty history, and the kernel's own history cannot be saved ([measurements](../reviews/2026-12/measurements.md)).
- **Redo is fragile.** One edit after Undo destroys what was undone.

## Goals

1. Undo and Redo reach every step that the document's history holds, across a reload, a save, an opening and an update.
2. Going back gives the earlier document exactly: every number, id and order, so its label and its hashes return.
3. At the House model a step is stored within 100 ms, and Undo takes at most 100 ms in a definition of 500 faces.
4. A step is removed only at a limit that the user can see, or because they chose it.
5. A saved file reveals no earlier step.

## Non-goals

- Undo of what is not in the document: camera, selection, open group, preferences and panels.
- Storing the steps: [D012](D012-storage.md).
- Compare and merge: [D032](D032-sharing-history.md). Several people at once: [D033](D033-realtime-collaboration.md).

## Design

### A step

**Decision: a step holds each record that changed, before and after. Undo puts records back, and never runs a command again.**

[D004](D004-command-model.md) holds its type, `HistoryEntry`, and [D003](D003-kernel-boundary.md) the two calls that make and load a change.
Beside the change, a step keeps the time, who made it and for whom, the commands and what they returned, and the document versions before and after.

- **Made inside the job.** The core compares the records before and after a transaction before the next one runs, so two quick edits stay two steps. It takes 4 ms at 500 faces, and 21 to 26 at 2,400 (headless Chromium).
- **Exact.** 3,917 versions from 14 generated sessions on small models were rebuilt backward and forward, equal in every number, id and order. So were models with curves, and parts read from STEP files ([study](../reviews/2027-01-history-and-sharing/README.md)).
- **Small.** A step costs what it changes, not what the model holds: 1.2 to 1.8 kB.
- **No id is used twice.** An erased face can come back. So each loaded kernel gets a new name at each start (D010), and all cores on it share its count. With one name used twice, 530 of 773 new ids had been used before.
- **Who.** The user is one random id for each browser, kept by D012. An imported history's former user becomes this one.

### Undo and Redo

**Decision: the steps form a line with a *head*. The stored change is the truth, and the kernel's own undo is a shortcut whose result is checked.**

```mermaid
flowchart LR
    opened["Opened<br/>Monday 9:14"] --> draw["Draw<br/>Rectangle"] --> push["Push/Pull"] --> cut["Cut<br/>window"]
    cut --> head["Paint<br/>HEAD"] -. "Redo" .-> move["Move<br/>end of the line"]
    push --> scale["Scale"] --> offset["Offset<br/>set aside, 14:32"]
```

- **Undo** takes back the user's newest step behind the head: it puts the earlier records back, loads the definitions that changed, and moves the head. A script's or an extension's step counts as the user's, because it answers their click. An agent's work has its own "Take back" ([D031](D031-agents.md)).
- **Redo** walks toward the end of the line.
- **The shortcut.** At 2,400 faces the kernel's undo takes 62 ms, about 86 with the comparison (a sum), and loading the stored records 308. Its result counts only if its records equal the stored ones. After a loose line that ended inside a hole of a face they did not.
- **Steps of others,** people or agents. Undo refuses where a later step of theirs changed the same thing: the same definition, or the same record outside geometry, such as a name. Where it changed something else, a new step takes the old one back (`undoes`), and the next Undo passes over both. Redo puts it back in the same way, also when their step came after an Undo.
- **Going far back** starts at the nearest version that is also stored whole (D012). 200 steps away takes about 0.1 s at 500 faces and 0.6 s at 2,400 (one definition, a sum).

D004 holds the calls: `undo`, `redo`, `goTo` for a row of the History list, and `restore`, which takes a place in a history.

### The stop where the model was opened

**Decision: a reload stops nothing. Where the user opened the document, Undo stops once, says so, and goes on at the next press.**

It says: "This is the model as you opened it today at 9:14. Press Undo again to go further back."
A held key never passes the stop, so nobody walks into last week's work without noticing.
For that, `undo` answers `history.opening` and changes nothing, unless `past` says that the key was pressed again.
The user opens a document by choosing it in the library, by a file or a link, or in a new tab.
A tab that loads again, by hand, after a crash or for an update, does not count.
Undo stops only where the document was last opened. Earlier times are lines in the History list.

### Steps that are set aside

**Decision: an edit after Undo keeps the undone steps. They stand in the History list, and Redo is empty.**

The list shows "Set aside: 10 steps, 14:32" where the line parted, with "Go back to it" and "Open as a copy".
Undo and Redo only ever follow one line.
A step that a typed value replaced is not listed.

### The History list

**Decision: every step is one row with its time, its name and who made it, and a click goes there.**

- A batch is one row. Openings, saves and named versions divide the list.
- "Go back to it" moves the head, and Redo leads back. "Open as a copy" makes a new document that begins there.
- Changes of units, scenes, tags and names are steps too.
- Phase 2 shows the list on a screen of its own. From Phase 3 it is also a panel ([D022](D022-interface-shell.md)).

### Files

**Decision: Save writes no earlier step. A file that is opened finds its history here by document, version and hash, never by its name or place.**

| The opened file | What happens |
| --- | --- |
| Its version is known here, and its hashes match | The document opens with its history. An older version is offered as a place to go back to. |
| Its version is known, but a hash differs | It was altered, and opens as a new document. |
| It was made from the version on screen here, which its `ancestors` name (D011) | The document takes over the file's version. The other person's work is one step, "Changes from the file". |
| Both sides went on, or its versions are no longer known here | The user chooses, as D012 lists. D032 later adds "Merge". |
| Nothing of it is known here | Its history begins today. |

No file ever removes a step.
Traces of erased faces can remain in any file (D011).

**A copy with history** is an action of its own, which warns first: "Anyone who opens this copy can step back through 412 changes since 3 March, including things you erased."
It writes D012's export archive for this one document, so no release can pass the steps on unseen:

```text
<name>.plumbline               the document as it is now
history/<document id>/start    the version where its history begins, as a .plumbline file
history/<document id>/steps    who exported them, then each step in order with its `requires`, in D011's tables
```

A history that comes in is checked like a file, within D008's limits: each step against its schema, and the line rebuilt from start to end, with equal hashes.
If that fails, the document comes without it, and a notice says so.

### Limits

**Decision: every step is kept until a document's history takes 500 MB, or the browser runs short of room.**

Steps and whole versions count, without the newest whole one.
At an assumed 1,000 steps on 250 days, a year's steps take 300 to 450 MB in small models. Large models need more (not measured).
Packing 50 old steps together would save half or more, and can follow.

1. The oldest steps go first, up to the next whole version, and with them what was set aside there. That version keeps what became of each face and edge.
2. Named versions stay, and so does everything from this session, and each draft that waits for an answer.
3. Room is made early: in Chromium the room of deleted steps was not back after 30 seconds.
4. An update removes nothing. Where a new kernel release saves another form, the first step of each definition holds that change too.
5. The list shows where it begins, and why.

Steps hold erased work, so "Clear history" works at any time. It stores the document whole, then removes its steps, drafts and other whole versions, in memory too. Named ones stay, and it lists them.

### One history for everything

**Decision: one chain of steps serves every feature that looks back or works beside.**

| Need | How |
| --- | --- |
| A named version, an issue of drawings | A whole version with a mark ([D032](D032-sharing-history.md), [D021](D021-drawings-output.md)). |
| An agent's or a script's draft | A line with a head of its own. Keeping it (`keepDraft`, which D031 adds to the core) is one step with two parents, the head and the draft's last version. Its own steps are then set aside. |
| Several people | A step is what one browser sends to the others (D033). |

### What accepted designs say now

**Decision: D000, D003, D004, D005 and D010 follow this design since [ADR-0047](../decisions/0047-undo-follows-stored-changes.md).**

- D004 holds the step, its calls, and undo beneath other people's steps.
- D010 says when a version's label returns, and that no code assumes one newest version.
- D034-1 builds the step, and comes before D004-10, which takes undo from it. In the other order undo would be built twice.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Keep what changed, as records. | Exact, small, and independent of kernel versions. | Commands run again: a new kernel could answer otherwise. Whole definitions at each step: 6.2 kB in place of 1.2. |
| 2 | The stored change is the truth. | The kernel's undo differs in a known case, and ends at a reload. | The kernel's history first, as D004 had it. |
| 3 | One visible stop where the model was opened. | Undo should survive, and a held key must not reach last week. | A hard end, as most programs have. No sign at all, as Vim does. |
| 4 | Undone steps are kept. | One key pressed by reflex must not destroy work. | Dropping them, as today. |
| 5 | No history in a saved file. | Word and PDF files have given erased work away. | History in every file, or as a setting that stays with the file. |
| 6 | Limits by size and room, shown in the list. | Months of work fit, by an estimate. | No limit: the browser would then decide. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | Only the export archive's `history/` entries. Stored steps use D011's encoding. |
| Performance | Measured in headless Chromium. Memory holds the last saved form of each definition in work: 9 MB at 2,400 faces. |
| Security and privacy | Steps hold erased work, unencrypted, on the user's device (SEC-10). "Clear history" and D008's erasing remove them. |
| Accessibility | The stop is announced. Every row of the list works from the keyboard. |
| Help and documentation | The guide explains all of this. |
| Tests | Each random session of D005 is walked back to its start and forward again. Browsers are stopped while writing. |
| Kernel | `saveModel`, `loadModel`, `undo`: experimental, stable by 2027-Q2, tried to 2,400 faces. Requested through D003: putting changed records into an open model, which took 36 ms in a trial, in place of 308. |

## Risks

| Risk | Response |
| --- | --- |
| A flaw in one step breaks every older one. | Each whole version is first rebuilt and compared (D012), so a flaw shows while the model is open. |
| A kernel release changes its records. | The next step holds the change, as above. Records of four earlier releases came back equal ([study](../reviews/2027-01-history-and-sharing/README.md)). |
| Not verified: real sessions, Firefox, Safari, tablets, a power cut, a full disk, and whether people understand the stop, which no other product was found to have. | D034-2 and D012-2 test the browsers. The limits are numbers, and can change. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D034-1 | The step: both calls of `Geometry`, and the change made inside the job | 1 | M | D004-3, D003-7 | Random sessions, rebuilt backward and forward in Node, equal the records that the kernel saved. |
| D034-2 | Undo and Redo from stored steps, with the stop where the model was opened | 2 | M | D034-1, D012-3, D012-4, D004-10 | After 300 edits and a reload, also where the kernel now saves another form, Undo walks to the first version and Redo forward again with equal hashes, and a held key stops once. |
| D034-3 | The History screen: going back, steps set aside, "Open as a copy", "Clear history" | 2 | M | D034-2, D012-7 | Ten undone steps are found and restored after a new edit, all by keyboard. After "Clear history" no row holds a step. |
| D034-4 | Limits: what goes first, and room made early | 2 | S | D034-3, D012-5 | Under a small quota the oldest steps go, this session's stay, and the list says where it begins. |
| D034-5 | Files that come back | 2 | S | D034-2, D012-9 | Each row of the table has a test, and none removes a step. |
| D034-6 | A copy with history, and histories in "Export all" and in the move to a new address | 2 | M | D034-5, D012-11 | A document exported or moved with its history opens elsewhere, and Undo reaches its first step there. |

## Open questions

The owner accepted all three recommendations on 2 January 2027 ([ADR-0046](../decisions/0046-undo-goes-back-past-the-opening.md)).

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | May Undo go back past the moment the model was opened? | After one stop. Only from the History list. | After one stop. |
| 2 | How much history may the browser keep? | 500 MB a document. Less. No limit. | 500 MB, then the oldest goes first. |
| 3 | May a document leave the browser with its history? | Never. As a separate copy, with a warning. In every file. | As a separate copy. |
