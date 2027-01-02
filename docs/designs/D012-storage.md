# D012 Storage: documents and autosave

| | |
| --- | --- |
| Status | Proposed |
| Area | Data |
| Phase | 2 |
| Depends on | D001, D002, D003, D004, D006, D007, D008, D009, D010, D011, D034 |
| Addresses | 2026-12 review: UX-2, COLLAB-20, DATA-11, DATA-12, DATA-13, DATA-16, DATA-17, ARCH-1, BUG-1, BUG-7, COLLAB-1, DATA-1, DATA-2, DATA-3, DATA-20, PERF-1, PERF-2, SEC-2, SEC-3, UX-1, IO-21, PERF-10, COLLAB-8 |
| Tracking issue | [#17](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/17) |

## Summary

The single autosave slot becomes a library of documents in the browser's database.
Every change is stored as it happens, as the step of [D034](D034-history.md), whole or not at all.
From time to time the document is stored whole, and checked against its steps.
Each document has a name, a visible save state and one writing tab.
New and Open switch documents, and Save can write a linked file in place.
A document that cannot be read is quarantined.
Every document can be exported, or brought to a new web address.

## Problem

- **One slot.** `autosaveNow` writes the whole document under one `localStorage` key that holds 5,242,859 characters (DATA-2): one model and one previous copy (ARCH-1), without images (IO-21).
- **No identity.** There is no document name or save state, and `download` reports "Saved" when a download starts (UX-2, DATA-12).
- **Replacing.** New and Open swap the one document's contents (COLLAB-20).
- **Reload** resets the camera (DATA-11).
- **Borrowed ground.** Stored work belongs to one origin (web address), and the browser may clear it (DATA-13).

## Goals

1. At the House reference model a change is stored within 100 ms, or the save state says why not.
2. No link, tab, action or failed read replaces stored work unless the user chooses.
3. The user always sees the document's name and whether the last change is stored.
4. What is stored can be rebuilt exactly, and a flaw shows while the model is still open.
5. After a change of address every document can follow, with its history and equal hashes.

## Non-goals

- What a step holds, undo, the History list and its limits: [D034](D034-history.md).
- The file format, the encoding, the reader and salvage: [D011](D011-file-format.md).
- Reader limits, isolation, and what unencrypted storage discloses (SEC-10): [D008](D008-security-privacy.md).
- Naming versions, compare, merge and share links: [D032](D032-sharing-history.md).

## Design

### Documents in a tab

**Decision: a tab holds one document, the address names it, and no address parameter ever writes.**

| The user | What happens |
| --- | --- |
| Opens the plain address | The document opened last, or the library if another tab holds it. At first, the sample. |
| Follows `?doc=<id>` | That document, or a message that it is not in this browser. |
| Follows `?sample` or `?empty`, or chooses New or a template | A new, unlisted document. Nothing stored is touched (SEC-3). |
| Chooses Open, or drops a Plumbline file | The file passes D011's reader and a first display, then joins the library. |
| Makes the first change | An unlisted document gets its library row, and the address becomes `?doc=<id>`. |

New and Open store any pending change, then call `Core.restore` (D004).
The earlier document stays in the library, with its id and history (COLLAB-20).
A template opens as a copy with a new id.

### What storage holds

**Decision: storage keeps every step of a document (D034), and beside them some versions whole, as the entries of D011's archive.**
Whole versions that share an unchanged definition share its row (COLLAB-8), and a row that neither they nor a step names is deleted.
To open a document, the worker takes the whole version nearest to the head, applies the steps between, and hands D011's reader an archive (D000 rule 9).

### Autosave

**Decision: every step is stored as it happens, in one transaction, from a worker.**

```mermaid
sequenceDiagram
    participant C as Core
    participant S as Storage service
    participant W as Storage worker
    participant D as Database
    C->>S: change record with its step
    S->>S: state Saving
    S->>W: the step, as plain data
    W->>W: encode, compress (D011)
    W->>D: one transaction: check the head, add the step, move the head
    D-->>S: committed to disk, or refused with a code
    S->>S: state Saved or Not saved
```

1. **In order, each on its own.** Undo and Redo mostly move the head only.
2. **Nothing is read.** The core hands each step over, so storage never meets half a transaction (DATA-16).
3. **Whole or not at all.** In 24 trials Chromium was stopped while writing, and no confirmed step was lost ([study](../reviews/2027-01-history-and-sharing/README.md)).
4. **Never at the last moment.** A write started as the page navigated away was not stored (measured). Leaving, New and Open ask first while a step is not stored.
5. **After a refusal** nothing later is sent. The steps wait in order, and go again once there is room.

### Whole versions

**Decision: a version is stored whole only after it was rebuilt from the steps and compared.**

One is made when a document is opened, at a save to a file, after 200 steps of one definition, before a newer kernel writes its first step, and when the tab goes to the background.
Of unnamed ones less than 200 steps apart only the newest stays.

The worker rebuilds each definition that changed since the last one, and compares it with what the kernel saves.
If they differ, the kernel's records are stored, the steps stay, and a notice offers an error report (D009).
The display part of each definition is stored with it (D011), so a document shows at once.

### One writer per document

**Decision: a tab edits a document only while it holds that document's lock.**
It is a Web Lock: one tab holds it, and it ends with that tab.
A second tab shows the document read-only, with "Make a copy" and "Edit here".
"Edit here" makes the first tab stop its drafts, store its pending steps and turn read-only.

Every write checks that the head is the one this tab last wrote, and is otherwise refused as `storage.elsewhere` (COLLAB-1).

### Save state

**Decision: four states replace D001's five, shown beside the document's name; [D022](D022-interface-shell.md) places them.**

| State | Shown when | Actions |
| --- | --- | --- |
| Saved | The last step is on disk. An unchanged new document shows none. | None |
| Saving | A write is pending or running | None |
| Read-only | Another tab holds the lock, or a write was refused as `storage.elsewhere` | Edit here. Make a copy, with any change not stored. |
| Not saved, with the reason | `storage.full`, `storage.off` or `storage.newer` | Save a file. Free space. |

The tab title carries the name, and a mark while not Saved.
A linked file adds "File up to date" or "File behind".

### Files

**Decision: the library copy is the working copy, and a file is written when the user saves.**

- **Save, with a linked file,** writes to that file, and says so once confirmed.
- **Save, with no link,** opens a file picker. Without pickers it downloads `<name>.plumbline` and says "Downloaded a copy", since it cannot see whether it was kept (UX-2).

[D034](D034-history.md)'s table decides about a file whose id the library holds.
Where both went on, the user chooses: "Keep both" (the default: the file opens under a new id), "Open the one kept here", or "Use the file", which becomes a step that Undo takes back.

### Quota, removal and quarantine

**Decision: storage never frees room by removing a document or a named version, and never opens a document that failed.**

- **Room.** The library shows each document's size and the quota. With its first row, storage asks the browser not to clear it, and shows the answer.
- **Early.** Once less than a tenth of the quota is free, D034's limits remove old steps, first in documents opened longest ago that no tab holds.
- **Two releases.** Asked by a newer release, a page stores what waits, closes its database and shows Not saved. Otherwise an old tab keeps the newer release out (measured), so the first release with a library must do this.
- **Only here.** A document never saved to a file is tagged "Only in this browser" (DATA-13).
- **Remove** moves a document to "Recently removed" for 30 days. "Free space" empties that list.
- **Quarantine.** A document is quarantined when the reader refuses its head as damaged or invalid (DATA-3), or its first display fails (SEC-2, DATA-20). It is then never opened by itself, written or shortened. Its actions: download as stored, go back to an earlier step, salvage (D011), remove. A head refused as newer only stays closed.
- **An open that hangs.** The tab with the lock sets an `opening` marker and clears it at the first frame. One left behind makes the next open ask first. A second in a row quarantines it.

### Leaving an origin

**Decision: after a change of address, one button at the new one brings every document over, with its history ([ADR-0048](../decisions/0048-the-web-address-may-change.md)). "Export all" and "Import all" stay as the second way.**

1. The button opens the page `/move` of the earlier address in a window.
2. `/move` says how many documents go, with their erased work, and where to. Nothing goes before a click there.
3. The new address names the versions it has. `/move` hands over the rest one by one, each as "Export all" writes it, with its name and template mark.
4. Each is checked like a file (D008's limits, D011's reader, the id rule), stored whole, and confirmed before the next comes. What is refused is listed with the reason.

Nothing is removed at the earlier address, whose library names the new one.
If the window closes half way, what arrived is whole, and another try brings the rest.
The move needs the same browser, and the earlier address online (D006).
Without checks or histories, 12 files of random bytes took 0.2 to 1.1 s ([measurements](../reviews/2026-12/measurements.md#d012-bringing-a-library-from-one-web-address-to-another)).
[D008](D008-security-privacy.md) says whom `/move` answers.

"Export all" writes one archive with a `.plumbline` file for each document, and "Import all" checks each in the same way.
D034-6 adds histories to both ways, and no address changes before that (D006-10).
Preferences and extensions stay behind, and scripts come along.

D012-8 migrates D001's keys: the slot and the previous copy become documents, and unreadable text a quarantined row.
The keys stay until D012-12, in case it fails.

### Budgets

**Decision: each budget is at least twice what was measured, held by [D007](D007-performance.md)'s release gate.**
Measured in headless Chromium, the last row in Node ([study](../reviews/2027-01-history-and-sharing/README.md)):

| | A definition of 500 faces | of 2,400 faces |
| --- | --- | --- |
| The page makes a step, for each edit | 4 ms; budget 10 ms | 21 to 26 ms; budget 55 ms |
| From then to stored (a sum) | 2 ms; budget 90 ms | 3 ms; budget 45 ms |
| The worker rebuilds 200 steps | 48 ms; budget 200 ms | 0.3 s; budget 1 s |

### Tables and calls

**Decision: one service of the host, with six tables.**

```ts
// hosts/browser/storage: subscribes to Core.on("change"); not a member of Host (D002).
// IndexedDB database "plumbline", six tables.

interface LibraryRow {                // table "documents", by id: all that the library screen reads
  id: Id                              // the document id of D010
  name: string
  state: "ready" | "quarantined" | "removed"
  template: boolean                   // D016-10 adds a mark for components
  head: Id                            // the document version on screen; never removed
  ahead: Id                           // the end of the line that Redo follows (D034). It stays when somebody else adds a step
  begins?: { version: Id; why: "room" | "cleared" }   // where the history begins, once earlier steps are gone
  lines?: Record<Id, Line>            // drafts, by the turn or run that works in each (D031, D029)
  modified: number; opened: number    // host clock, for display and limits only
  bytes: number                       // what its rows occupy
  thumbnail?: Blob | Uint8Array       // PNG, 256 pixels at most, made by the view
  file?: FileLink
  session?: unknown                   // camera and edit context, from the session store (D002); never in a file
}
interface Line { head: Id; base: Id; actor: Id; for: Id; title: string; state: "working" | "stopped" | "waiting" | "conflict" }
interface FileLink {
  name: string
  handle?: FileSystemFileHandle       // absent where the browser has no file pickers
  saved: Id | null                    // the document version last written to, or read from, the file
  modified?: number; size?: number    // of the file then: one changed since is never overwritten unasked
}
interface StepRow {                   // table "steps", by [document, version]: written once, never changed
  document: Id; version: Id; parents: Id[]; transaction: Id   // transaction: what `undoes` and `replaces` of later rows name
  place: number                       // one more at each step stored: the order of the History list, since clocks can jump
  time: number; actor: Id; for?: Id; source: HistoryEntry["source"]; label: Label; batch?: Id   // what the list shows,
  undoes?: Id[]; replaces?: Id        // with the steps that it took back, or whose place it took (D004)
  requires: Manifest["requires"]      // D011: a release that has less leaves the document closed
  step: Uint8Array                    // the whole step, in D011's encoding
}
interface WholeRow {                  // table "versions", by [document, version]: a document version stored whole
  document: Id
  version: Id
  why: "opened" | "file" | "spacing" | "kernel" | "background" | "cleared" | "migrated"   // D021-7 and D032-6 add values
  name?: string                       // given by the user (D032-6), by Issue (D021-7) or when the version is shared (D032-1): the version then stays until the user removes it
  lineage?: LineageStep[]             // what became of faces and edges in the steps that were removed before it (D010)
  manifest: Manifest                  // D011: its stamps, never lowered, and the hash of the document record
}
interface MarkRow {                   // table "marks", by [document, time]: lines between the rows of the History list
  document: Id; time: number
  version: Id
  what: "opened" | "saved"            // The tab keeps the time of its opening in session storage. A start that finds it
                                      // there and gets the lock is a reload, and makes no mark
}
interface EntryRow {                  // table "entries", by [document, path]: written once, never changed
  document: Id
  path: string                        // as in the archive; a document record is "document/<document version>"
  sha256?: string                     // absent for a display part, which has no hash of its own (D011)
  data: Blob | Uint8Array             // the bytes as they stand in the archive; unknown roles are kept too. WebKit stores
                                      // no Blob in a private window (measured): then bytes, and so for the thumbnail
  zip: { crc32: number; deflated: boolean }   // what the archive states about them
}
// Table "device": the database schema number, the user's id (D034), the `opening` markers (see Quarantine),
// and the hashes of contents that passed every check here, with the kernel release that made it (D011).
// D029-6 adds a table for scripts, D030-2 one for extensions and D032-3 one for share links, each in a `barrier` release.
// After a change of address (ADR-0048) scripts come along, with "Export all" too. The codes that change or end a live link
// come along only through `/move`, because they are secret. Extensions stay behind, and ask for their rights anew.

interface DocumentStorage {
  list(): Promise<LibraryRow[]>
  add(row: LibraryRow, archive: Blob, why: WholeRow["why"]): Promise<Result<void>>   // a document's row and first version,
                                                           // before its first step: New, Open, import, migration
  read(id: Id, version?: Id): Promise<Result<Blob>>        // an archive made from rows, for D011's reader
  write(step: HistoryEntry, expectHead: Id, row: Partial<LibraryRow>, line?: Id, assets?: Part[]): Promise<Result<void>>
                                                           // the head becomes its version. `line`: a draft's head instead.
                                                           // `assets`: pictures that the step brings. Each goes only with
                                                           // the last step or whole version that names it
  move(id: Id, head: Id, ahead: Id, expectHead: Id): Promise<Result<void>>   // Undo, Redo and the list, without a new step
  keep(id: Id, version: Id, why: WholeRow["why"], more: { document?: Document; records?: Record<Id, unknown>;
       display?: ReadModel[]; name?: string }): Promise<Result<{ equal: boolean }>>
                                                           // stores it whole. `document` and `records`: what the core holds and
                                                           // the kernel saves now, for each definition changed since the last
                                                           // whole version, to compare. An older version has none, nor the
                                                           // first after a kernel update: the steps alone make it.
                                                           // `display`: from D011-10, for the display parts
  forget(id: Id, steps: Id[], begins?: LibraryRow["begins"]): Promise<Result<void>>   // D034's limits and "Clear history": with
                                                           // the marks, drafts and unnamed whole versions among them
  mark(id: Id, version: Id, what: MarkRow["what"]): Promise<Result<void>>
  rows(id: Id, before: Id | null, count: number): Promise<Omit<StepRow, "step">[]>   // for the History list
  history(id: Id): VersionSource                           // for Core.attach, called again at each restore (D004, D034): steps
                                                           // and definition versions of this document, also those that wait
                                                           // to be stored
  passed(release: string, add?: string[]): Promise<Set<string>>   // hashes of contents that passed every check here with this
                                                           // kernel release, for D011's reader (D012-3)
  update(id: Id, row: Partial<LibraryRow>): Promise<Result<void>>
  duplicate(id: Id, version?: Id): Promise<Result<Id>>     // a new document id (D010)
  remove(id: Id, now?: boolean): Promise<Result<void>>
  usage(): Promise<{ used: number; quota: number; protected: boolean }>
  flush(): Promise<void>                                   // before an update reloads the page (D006)
}
// Refusal codes, kind "unavailable" (D003), worded by D009:
//   storage.full        the browser refused the write for lack of room
//   storage.off         the browser offers no database here
//   storage.elsewhere   another tab holds the document, or moved its head. After "Edit here" a tab reads the stored head
//                       again before its first edit. It takes the lock from a tab that is silent for 5 s (assumed)
//   storage.newer       the database was written by a newer release, or a newer release asked for it: nothing is written
// Implementations: IndexedDB in the browser; memory in tests and where the browser offers no database.
// The command line works on files, not on a library (D029).
// Assumption: the storage worker reaches D011's encoder and archive module through core/api.
```

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | The library lives in IndexedDB. | One transaction covers a whole write, and it holds bytes and file handles (measured). | The origin private file system: no transaction across files. `localStorage`: 5 MB. |
| 2 | Whole versions are rows of D011's archive entries, and steps use the same encoding. | One codec, one compatibility promise. | An archive for each document version. |
| 3 | Each step is stored as it happens. | Nothing waits, and Undo outlives the page (D034). | A version 300 ms after the last change: 6.2 kB in place of 1.2, edits joined, and the Building's whole record of 0.5 to 0.9 MB each time. |
| 4 | One writing tab per document: a lock and a guarded head. | No interleaved writes. | D001's stamp alone. |
| 5 | From D012-3, New and Open switch documents and stop being undo steps (owner decision 8). | A document keeps its identity (COLLAB-20). | Replacing contents in place. |
| 6 | A file is written on Save only. | Each write replaces the whole file. | The file as working copy. |
| 7 | A whole version is compared with its steps before it is stored. | A flaw shows while the model is open. | Trusting the steps. |
| 8 | Room is made early, by D034's limits. | Deleting frees no room at once. | A retry after `storage.full`. |
| 9 | Camera and edit context are remembered in the library row. | A reload keeps the view (DATA-11). | Resetting it, as today. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. A change to the database schema is a `barrier` release (D006). |
| Performance | The budgets above. |
| Security and privacy | Storage is unencrypted (SEC-10). |
| Accessibility | A change of save state is announced, never shown by color alone ([D025](D025-accessibility-i18n.md)). |
| Help and documentation | A "Where your work is kept" page (D027-12). |
| Tests | The memory implementation runs every rule in Node. A browser test holds an old tab beside a newer release. |
| Kernel | `saveModel` and `loadModel`, through D003's `Geometry`: experimental, stable by 2027-Q2, verified to 103,394 faces by D011. Without them nothing is stored. |

## Risks

| Risk | Response |
| --- | --- |
| The browser clears storage. Not verified: its rules in Firefox, Safari and private windows. | The protection request, the tag and "Export all". |
| Not verified: file dialogs, a picked handle after a restart, a full quota, a power cut, steps outside Chromium, and a move of real libraries. | D012-5, D012-9 and D012-11 test them in each supported browser (D006-2). |

## Work items

D012-1 to D012-7, and D034-2 to D034-4, ship behind the flag `library` (D006-7), which D012-8 turns on in a `barrier` release.

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D012-1 | Storage service: tables, guarded write, assembly, memory implementation | 2 | M | D011-7, D002-10, D006-7 | A write stopped before its commit leaves the earlier head readable, and a stored document passes D011's reader. |
| D012-2 | Steps stored as they happen, and whole versions compared with them | 2 | M | D012-1, D004-10, D034-1, D007-1, D011-5, D029-1 | A browser stopped while writing loses no confirmed step, every random session rebuilt from its steps equals the kernel's records, and the House budgets hold. |
| D012-3 | Documents in a tab: New, Open and links | 2 | M | D012-2, D004-8, D010-2 | The routes of BUG-1, DATA-1, PERF-2, UX-1 and SEC-3 leave every stored document byte-equal, and Undo stays within a document. |
| D012-4 | One writer per document | 2 | M | D012-3 | A second tab cannot write, takes over on request, and a stale head is refused (COLLAB-1). |
| D012-5 | Save states, document name, quota, `storage` codes | 2 | M | D012-2, D009-4 | Under a small quota the state reads Not saved with both actions (BUG-7), then Saved once room is freed. |
| D012-6 | Quarantine and the `opening` marker | 2 | S | D012-3, D009-6 | The files of SEC-2 and DATA-20, stored as heads, are quarantined at the next start, and one interrupted open only asks. |
| D012-7 | Library screen: list, thumbnails, rename, duplicate, remove, templates | 2 | M | D012-4, D012-5 | Every row action works from the keyboard, and a removed document comes back. |
| D012-8 | Switch-over: D001's keys migrated, the flag on | 2 | S | D008-7, D008-8, D012-6, D012-7, D018-2, D034-4 | D001's slot and previous copy open as documents, and 1,000 boxes autosave (PERF-1). |
| D012-9 | Files: save in place, download, drop, `ancestors`, the id rule | 2 | M | D012-8, D011-8 | A download never reads "Saved", and a file whose document went on here too opens as "Keep both". |
| D012-10 | The camera and the open group, remembered with the document | 2 | S | D012-8 | A reload keeps both, and no file holds them. |
| D012-11 | Export all, import all, and the move from an earlier address | 2 | M | D012-9 | In three engines, under D008's headers, a library moves to another origin with equal hashes, a second try brings the rest after the window closed half way, and an export imports there. |
| D012-12 | D001's three keys and autosave code removed | 2 | S | D012-8, D006-5 | A start removes all three keys, and nothing reads them. |

## Open questions

None.
