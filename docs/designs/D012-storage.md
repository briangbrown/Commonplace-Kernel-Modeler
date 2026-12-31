# D012 Storage: documents, autosave and local history

| | |
| --- | --- |
| Status | Proposed |
| Area | Data |
| Phase | 2 |
| Depends on | D001, D002, D003, D004, D006, D007, D008, D009, D010, D011 |
| Addresses | 2026-12 review: UX-2, COLLAB-20, DATA-11, DATA-12, DATA-13, DATA-16, DATA-17, ARCH-1, BUG-1, BUG-7, COLLAB-1, DATA-1, DATA-2, DATA-3, DATA-20, PERF-1, PERF-2, SEC-2, SEC-3, UX-1, IO-21, PERF-10, COLLAB-8 |
| Tracking issue | [#17](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/17) |

## Summary

The single autosave slot becomes a library of documents in the browser's database.
After each change, storage writes only the definition versions that changed, whole or not at all.
Each document has a name, a visible save state, one writing tab, and kept document versions to return to.
New and Open create or switch documents, and Save writes a linked file in place where the browser allows.
A document that cannot be read is set aside, and everything can be exported.

## Problem

- **One slot.** `autosaveNow` writes the whole document under one `localStorage` key that holds 5,242,859 characters (DATA-2). D001 guards it, but it stays one model and one previous copy (ARCH-1), without images (IO-21).
- **No identity.** There is no document name or save state, and `download` reports "Saved" when a download starts (UX-2, DATA-12).
- **Replacing.** New and Open swap the one document's contents through `ops.replaceDocument` (COLLAB-20).
- **Reload.** `start` begins with an empty undo list and a reset camera (DATA-11).
- **Unqueued.** `autosaveNow` reads the document outside the edit queue (DATA-16).
- **Borrowed ground.** Stored work belongs to one origin (web address), and the browser may clear it (DATA-13).

## Goals

1. At the House reference model a committed change is stored within one second, or the save state says why not.
2. No link, tab, action or failed read replaces a stored document version unless the user chooses.
3. The user always sees the document's name and whether the last change is stored.
4. A user can return to any kept document version, and undo that return.
5. Every document can leave the browser and arrive at another origin with equal hashes.

## Non-goals

- The file format, the reader and salvage: [D011](D011-file-format.md).
- Reader limits, isolation, and what unencrypted storage discloses (SEC-10): [D008](D008-security-privacy.md).
- Naming versions, compare, merge and share links: [D032](D032-sharing-history.md).
- Where the indicator and screens sit: [D022](D022-interface-shell.md). Message text: [D009](D009-errors-recovery.md).
- A binary codec: room, not speed, is the limit (DATA-17).

## Design

### Documents in a tab

**Decision: a tab holds one document, the address names it, and no address parameter ever writes.**

| The user | What happens |
| --- | --- |
| Opens the plain address | The document opened last, or the library if another tab holds it. At first, the sample. |
| Follows `?doc=<id>` | That document, or a message that it is not in this browser. |
| Follows `?sample` or `?empty` | A new, unlisted document. Nothing stored is touched (SEC-3). |
| Chooses New, or a template | A new, unlisted document. |
| Chooses Open, or drops a Plumbline file | The file passes D011's reader and a first display, then joins the library. |
| Makes the first change | An unlisted document gets its library row, and the address becomes `?doc=<id>`. |

New and Open store any pending change, then call `Core.restore` (D004).
The earlier document stays in the library, with its id and kept versions (COLLAB-20).
A template is a library document that opens as a copy with a new id.

### What storage holds

**Decision: storage keeps the entries of D011's archive, one row each, and a kept document version is a manifest, the list of its entries.**
Document versions that share an unchanged definition share its row (COLLAB-8), and a row that no kept version lists is deleted.
A file is assembled from rows without encoding again, and so is the archive that D011's reader checks at every open (D000 rule 9).

```ts
// hosts/browser/storage: subscribes to Core.on("change"); not a member of Host (D002).
// IndexedDB database "plumbline", four tables.

interface LibraryRow {                // table "documents", by id: all that the library screen reads
  id: Id                              // the document id of D010
  name: string
  state: "ready" | "quarantined" | "removed"
  template: boolean                   // D016-10 adds a mark for components
  head: Id                            // the document version last written; never thinned
  modified: number; opened: number    // host clock, for display and thinning only
  bytes: number                       // what its rows occupy
  thumbnail?: Blob                    // PNG, 256 pixels at most, made by the view
  file?: FileLink
  session?: unknown                   // camera and edit context, from the session store (D002); never in a file
}
interface FileLink {
  name: string
  handle?: FileSystemFileHandle       // absent where the browser has no file pickers
  saved: Id | null                    // the document version last written to, or read from, the file
  modified?: number; size?: number    // of the file then: one changed since is never overwritten unasked
}
interface VersionRow {                // table "versions", by [document, version.id]: one kept document version
  document: Id
  version: Document["version"]        // D010: id, parents, time, author?, name?
  keep: "recent" | "hour" | "day" | "marked"
  why: "edit" | "file" | "before-restore" | "before-replace" | "migrated"   // D021-7 and D032-6 add values
  label?: Label                       // of its newest transaction (D004), shown on the restore screen
  manifest: Manifest                  // D011: its stamps, never lowered, and every entry by path and SHA-256
}
interface EntryRow {                  // table "entries", by [document, path]: written once, never changed
  document: Id
  path: string                        // as in the archive; a document record is "document/<document version>.json"
  sha256: string
  data: Blob                          // the bytes as they stand in the archive; unknown roles are kept too
  zip: { crc32: number; deflated: boolean }   // what the archive states about them
  lineage?: LineageStep[]             // with a definition version: the steps since the one stored before it (D010).
                                      // A thinned version's steps pass to the next kept one. Never in a file
}
// Table "device": the database schema number, and the "opening" marks (see Quarantine).
// D029-6 adds a table for scripts, D030-2 one for extensions and D032-3 one for share links, each in a `barrier` release.

interface DocumentStorage {
  list(): Promise<LibraryRow[]>
  read(id: Id, version?: Id): Promise<Result<Blob>>        // an archive assembled from rows, for D011's reader
  write(change: { document: Id; expectHead: Id | null; version: VersionRow; entries: EntryRow[];
                  row: Partial<LibraryRow> }): Promise<Result<void>>   // one transaction
  versions(id: Id): Promise<VersionRow[]>
  update(id: Id, row: Partial<LibraryRow>): Promise<Result<void>>
  duplicate(id: Id, version?: Id): Promise<Result<Id>>     // a new document id (D010)
  remove(id: Id, now?: boolean): Promise<Result<void>>
  usage(): Promise<{ used: number; quota: number; protected: boolean }>
  definitions: VersionSource                               // for Core.attach (D004): kept definition versions by label, hash checked
  flush(): Promise<void>                                   // before an update reloads the page (D006)
}
// Refusal codes, kind "unavailable" (D003), worded by D009:
//   storage.full        the browser refused the write for lack of room
//   storage.off         the browser offers no database here
//   storage.elsewhere   another tab holds the document, or moved its head
//   storage.newer       the database was written by a newer release: nothing is read or written
// Implementations: IndexedDB in the browser; memory in tests and where the browser offers no database.
// Later calls: a pause while a script runs (D029-5), and a mark and name for a version (D032-6).
// The command line works on files, not on a library (D029).
```

Assumption: the storage worker reaches D011's encoder and archive module through `core/api`, and the module assembles archives from compressed entries.

### Autosave

**Decision: storage writes 300 ms after the newest change record: only what is missing, in one transaction, from a worker.**

```mermaid
sequenceDiagram
    participant C as Core
    participant S as Storage service
    participant W as Storage worker
    participant D as Database
    C->>S: change record
    S->>S: state Saving, wait 300 ms
    S->>C: the internal query "stored" (D029), run on the queue
    C-->>S: document record, and each definition version not yet stored
    S->>W: plain data
    W->>W: canonical form, hash, deflate (D011)
    W->>D: one transaction: check the head, add rows, move the head
    D-->>S: committed, or refused with a code
    S->>S: state Saved or Not saved
```

1. **One write at a time,** of the newest committed document version. Rapid commits delay it by 700 ms at most and are kept as one.
2. **Read on the queue,** as a job of its own (D004), never half a transaction (DATA-16).
3. **Only what is missing.** Equal labels mean equal content (D010), so an undo to a stored label only moves the head.
4. **Whole or not at all.** An aborted transaction left no row (measured).
5. **Compressed, in a worker** (PERF-10). At 2,400 faces compression stalled the page for 17.5 ms, and handing the data to a worker for 5.4 ms (measured).
6. **Never at the last moment.** A write started as the page navigated away was not stored (measured). Leaving, New and Open ask first while a change is not stored.

### One writer per document

**Decision: a tab edits a document only while it holds that document's lock.**
It is a Web Lock, a browser lock one tab at a time can hold, freed 6 ms after its tab closed (measured).
A second tab shows the document read-only, with "Make a copy" and "Edit here".
"Edit here" makes the first tab store its pending change and turn read-only.

Every write also checks that the head is the one this tab last wrote, and is otherwise refused as `storage.elsewhere` (COLLAB-1).

### Save state

**Decision: four states replace D001's five, shown beside the document's name; D022 places them.**

| State | Shown when | Actions |
| --- | --- | --- |
| Saved | The head is the open document version. An unchanged new document shows none. | None |
| Saving | A write is pending or running | None |
| Read-only | Another tab holds the lock, or a write was refused as `storage.elsewhere` | Edit here. Make a copy, with any change not stored. |
| Not saved, with the reason | `storage.full` after one retry, `storage.off` or `storage.newer` | Save a file. Free space. |

The tab title carries the name, and a mark while not Saved.
A linked file adds "File up to date" or "File behind".

### Files

**Decision: the library copy is the working copy, and a file is written when the user saves.**

- **Save, with a linked file,** writes to that file, and says so once the write is confirmed.
- **Save, with no link,** opens a file picker. Without pickers it downloads `<name>.plumbline` and says "Downloaded a copy", since a page cannot see whether it was kept (UX-2).

An opened file may carry an id the library already holds:

| The file's document version | What happens |
| --- | --- |
| Is the library's head | The library document opens, linked to the file. |
| Has the library's head among its `ancestors` (D010) | It becomes the head. The earlier head stays kept. |
| Anything else | The user chooses: "Keep both" (the default: the file opens under a new id), "Open the one kept here", or "Use the file" (the head is marked first). |

### Local history

**Decision: every autosave is a kept document version, thinned by age.**

| Kept | How many |
| --- | --- |
| Recent | The newest 48 |
| Hourly: the last of each hour with edits | 24 |
| Daily: the last of each day with edits | 30 |
| Marked: at a file save or open, before a restore or replacement, migrated, issued (D021), later named (D032) | All, until the user removes one |

The restore screen lists kept versions by time, each with its newest edit.
"Restore" marks the head, then runs D004's `replaceDocument`, so Undo takes it back.
"Open as a copy" makes a new document.

Storage is D004's version source: undo past kernel depth can load a kept definition version.
The undo list ends at a reload, as today: a loaded kernel model has an empty history ([measurements](../reviews/2026-12/measurements.md)).

### Quota, removal and quarantine

**Decision: storage never frees room by removing a document or a marked version, and never opens a document that failed.**

- **Room.** The library shows each document's size and the quota. With the first library row, storage asks the browser not to clear it, and shows the answer.
- **Full.** On `storage.full`, storage drops this document's unmarked versions from before this session and retries once.
- **Only here.** A document never saved to a file is tagged "Only in this browser" (DATA-13).
- **Remove** moves a document to "Recently removed" for 30 days. "Free space" empties that list.
- **Quarantine.** A document is quarantined when the reader refuses its head as damaged or invalid (DATA-3), or its first display fails (SEC-2, DATA-20). It is then never opened by itself, written or thinned. Its actions: download as stored, try an earlier kept version, salvage (D011), remove. A head refused as newer only stays closed.
- **An open that hangs.** The tab with the lock sets an `opening` mark and clears it at the first frame. A mark left behind makes the next open ask first, since the user may only have closed the tab. A second in a row quarantines the document. This extends [D009](D009-errors-recovery.md)'s safe start, whose marker ends with the tab.

### Leaving an origin

**Decision: no code moves documents between origins; the user exports all, then imports all.**
"Export all" writes one archive holding a `.plumbline` file per document, and "Import all" passes each file through D011's reader, under the id rule.
Earlier versions stay behind: a file holds one document version (D011).
After a move, the old origin's library still offers "Export all" and shows the new address (D006).

D012-8 also migrates D001's keys: the slot and the previous copy become documents, and unreadable text a quarantined row.
The keys stay, unread, until D012-12, in case it fails.

### Budgets

**Decision: each budget is two to three times what was measured, held by [D007](D007-performance.md)'s release gate at the reference models.**
Measured for this design ([measurements](../reviews/2026-12/measurements.md)) in headless Chromium, on plain boxes, with one definition of 402 faces changed, summed from parts with D011's time for the kernel's save:

| | House | Building |
| --- | --- | --- |
| Main thread, per autosave | 4 ms; budget 10 ms | 26 ms; budget 60 ms |
| From the write's start to stored | 35 ms; budget 100 ms | 230 ms; budget 600 ms |

At the Building size the document record is nine tenths of each, and D007's benchmark decides whether to split its instance table.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | The library lives in IndexedDB. | One transaction covers a whole write, and it holds bytes and file handles (measured). | The origin private file system: no transaction across files. `localStorage`: 5 MB. |
| 2 | Rows are D011's archive entries. | One codec, one compatibility promise. | An archive per document version: 2.1 MB each at the House size (D011). |
| 3 | Autosave follows change records, from a worker. | At House size the page pays 4 ms, not about 30. | Today's timer over the whole document. Writing as the page hides. |
| 4 | One writing tab per document: a lock and a guarded head. | No interleaved writes. | D001's stamp alone. |
| 5 | From D012-3, New and Open switch documents and stop being undo steps (owner decision 8). | A document keeps its identity (COLLAB-20). | Replacing contents in place. |
| 6 | A file is written on Save, not at every autosave. | Each write replaces the whole file. | The file as working copy. |
| 7 | The undo list is not kept across a reload. | Kernel history cannot be saved, and kept versions reach further back (DATA-11). | Storing every step. |
| 8 | History is thinned: 48 recent, 24 hourly, 30 daily, all marked. | Each costs what changed plus a document record: 0.1 MB at House size, 1.1 MB at Building size (measured). | Everything. One previous copy (D001). |
| 9 | Camera and edit context are remembered in the library row. | A reload keeps the view (DATA-11). | Resetting it, as today. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. A change to the database schema is a `barrier` release (D006). |
| Performance | The budgets above. |
| Security and privacy | Storage is unencrypted (SEC-10). Every open passes the reader inside D008's runner. |
| Accessibility | A change of save state is announced, never shown by color alone ([D025](D025-accessibility-i18n.md)). |
| Help and documentation | A "Where your work is kept" page (D027-12). The [glossary](../glossary.md) gains library, head, kept version and quarantine. |
| Tests | The memory implementation runs every rule in Node. Browser tests cover two tabs, a page closed mid-write and a small quota. |
| Kernel | `saveModel` and `loadModel`, through D003's `Geometry`: experimental, stable by 2027-Q2, verified to 100,500 flat faces by D011. Without them nothing is stored. |

## Risks

| Risk | Response |
| --- | --- |
| The browser clears storage. Not verified: its rules in Firefox, Safari and private windows. | The protection request, the tag and "Export all". |
| Not verified: file dialogs, a picked handle after a restart, a full quota, any browser but Chromium. | D012-5 and D012-9 test them in each supported browser (D006-2). |
| An older build, still open or cached, meets a newer database. | It refuses with `storage.newer` and changes nothing. |

## Work items

D012-1 to D012-7 ship behind the flag `library` (D006-7), which D012-8 turns on in a `barrier` release.

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D012-1 | Storage service: tables, guarded write, assembly, memory implementation | 2 | M | D011-7, D002-10, D006-7 | A write stopped before its commit leaves the earlier head readable, and a stored document passes D011's reader. |
| D012-2 | Autosave from change records in the storage worker, with thinning | 2 | M | D012-1, D004-4, D007-1, D011-5 | An edit to one definition stores one definition entry, an undo to a stored label stores none, a thinned version's lineage steps pass to the next, and the House budgets hold. |
| D012-3 | Documents in a tab: New, Open and links | 2 | M | D012-2, D004-8, D010-2 | The routes of BUG-1, DATA-1, PERF-2, UX-1 and SEC-3 leave every stored document byte-equal, and Undo stays within a document. |
| D012-4 | One writer per document | 2 | M | D012-3 | A second tab cannot write, takes over on request, and a write with a stale head is refused (COLLAB-1). |
| D012-5 | Save states, document name, quota, `storage` codes | 2 | M | D012-2, D009-4 | Under a small quota the state reads Not saved with both actions (BUG-7), then Saved once room is freed. |
| D012-6 | Quarantine and the `opening` mark | 2 | S | D012-3, D009-6 | The files of SEC-2 and DATA-20, stored as heads, are quarantined at the next start, and one interrupted open only asks. |
| D012-7 | Library screen: list, thumbnails, rename, duplicate, remove, templates | 2 | M | D012-4, D012-5 | Every row action works from the keyboard, and a removed document comes back. |
| D012-8 | Switch-over: D001's keys migrated, the flag on | 2 | S | D006-10, D008-7, D012-6, D012-7, D018-2 | D001's slot and previous copy open as documents, and 1,000 boxes autosave (PERF-1). |
| D012-9 | Files: save in place, download, drop, `ancestors`, the id rule | 2 | M | D012-8, D011-8 | A download never reads "Saved", and each row of the id rule has a test. |
| D012-10 | Local history: restore screen, version source, session state | 2 | M | D012-8, D004-10 | A kept version restores, Undo returns, and a reload keeps the camera. |
| D012-11 | Export all, import all, the moved-origin notice | 2 | M | D012-9 | A library exported at one origin imports at another with equal definition hashes. |
| D012-12 | D001's three keys and autosave code removed | 2 | S | D012-8, D006-5 | A start removes all three keys, and nothing reads them. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Should Undo reach back past a reload? | No: use the restore screen. Yes: storage keeps the undo list. | No in Phase 2. Decide again after use. |
