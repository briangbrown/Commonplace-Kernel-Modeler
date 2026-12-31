# DATA: Document model, file format, persistence and versioning

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

## Summary

The document is a root part plus a flat list of group definitions and placed instances. Each part is a kernel model saved as exact JSON, with paint in a separate map keyed by face id. The kernel's format is sound and upstream promises to keep reading it.

The application's own layer is fragile. All work sits in one browser-storage slot of about 5.2 million characters, rewritten whenever the page is hidden. A stale tab, a `?sample` link, a full store or a build that cannot read the slot can each lose the model without a visible message. The file's version stamp is never read, unknown fields are dropped, there are no migrations, and a file's paint text reaches the page as markup. The model cannot express nesting, tags, materials or scenes. Load and save speed is adequate at every size tested.

## Strengths

- **It does what the brief asked.** Save and open JSON, guarded autosave and an undoable New are all present (`app.js:101-127`, `584-590`, `2604`).
- **Geometry is stored exactly.** Ids and record order survive save, load and clone, and a load followed by a save writes the same mesh (re-run).
- **Upstream commits to old files.** A load reads the current and every earlier format version, and refuses a newer one whole with a sentence the app shows (kernel decision 301; re-run).
- **Loads keep the kernel's tolerances** (`app.js:116`), so a file cannot change process-wide settings.
- **Shared definitions work.** The sample's four posts are one 5,662-byte definition plus four 105-byte instance records.
- **Autosave is frequent and cheap.** It runs 300 ms after an edit and on page hide (`app.js:2606-2609`), and a failed write leaves the earlier value in place.
- **The kernel already has useful parts.** These are per-face `color` and `tags` in its records, `diff`, three-way `reconcile`, and named writers.

## Findings

### DATA-1: A stale tab, a `?sample` or `?empty` link, or New overwrites the only saved copy
Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:2599-2609` (one key; writes on `pagehide`, `beforeunload` and `visibilitychange` without checking for a change), `2749` and `2761` (autosave is on even with `?sample` or `?empty`), `2406`. Reproduced in Chromium, and again in a Node simulation that runs the app's own start, open and autosave code against a stand-in store.

Detail: Tab 1 held a volume of 30, and tab 2 restored it, grew it to 60 and saved. Hiding the untouched tab 1 then wrote 30 back, and the next visit said "Restored your last model." Visiting with `?empty` or `?sample` and leaving, with no edit, replaced a stored model too. After New and a reload the old model is gone.

Recommendation: Write only when this tab's document has changed, detect a newer write from another tab, and give `?sample` and `?empty` a separate document. Keep rolling snapshots so that any overwrite can be reversed.

### DATA-2: Autosave stops silently when storage is full or unavailable
Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:2604` (the `catch` only calls `console.warn`). Behavior at the limit was reproduced in Chromium and in the Node simulation; the limit was measured in Chromium only.

Detail: The tested Chromium accepts 5,242,859 characters under the autosave key, a budget shared by the whole origin. That is about 3,800 to 5,600 faces. With the store full, a push changed the model on screen, the status line stayed empty, and the next visit restored the older model as "your last model".

Recommendation: Show a persistent "not saved" state with a one-click way to save a file. Move autosave to a store without this ceiling, and compress it.

### DATA-3: An autosave this build cannot read is replaced by the sample building
Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:2750-2756` (any load failure is logged, then the sample is built), `2761`. Reproduced in Chromium and in the Node simulation.

Detail: A stored model stamped with a later kernel format date produced the sample building and an empty status line. Leaving the page then overwrote the stored model. A rollback after a kernel upgrade, an old cached build or one damaged record is enough.

Recommendation: Never overwrite a stored document that failed to load. Quarantine it, say what happened in the page, and offer the raw data as a download.

### DATA-4: Text from a file is written into the page as markup
Severity: critical · Kind: bug · Verified: partly

Evidence: `app.js:118` (paint values are accepted unchecked), `2528`, `2498` and `2564` (the paint value is inserted through `innerHTML`); `_headers:6`. The code path was re-verified; the browser outcomes are from the first reviewer's run only.

Detail: A paint value should be a color, but any text is accepted and is inserted as HTML. The deployed content security policy blocks script but not other markup, so a file can imitate the interface (SEC-1). The value is also autosaved.

Recommendation: Check every loaded value against a schema (a paint value must parse as a color). Build panel rows from text nodes, never from markup that contains data.

### DATA-5: The version stamp is written and never read; there is no schema, migration or fixture
Severity: high · Kind: debt · Verified: yes

Evidence: `app.js:105` (the only use of the file's `version`), `113-127`; `tests/acceptance.mjs:375-400` and `447-457` (round trips within one run, no stored file from an earlier build). Altered files were re-run through the app's own reader.

Detail: Files stamped `999`, `"banana"` or nothing all load. Unknown fields at every level are dropped, so a document marked version 2 with a `scenes` list was opened and stored again as version 1 without the list, with no edit made. App, file schema and kernel version independently, and the file records neither the app nor the kernel version that wrote it, nor its length unit.

Recommendation: Before any schema change, ship a reader that checks `version`, refuses newer files clearly and never rewrites what it did not fully read; freeze today's files as fixtures. Give the next schema a new storage key and a shape today's reader refuses (for example no top-level `root`), because deployed builds half-read anything that has one.

### DATA-6: Saved files grow with editing, not only with the model
Severity: medium · Kind: risk · Verified: yes

Evidence: `app.js:103` (stores the whole `saveModel` result), `295-315` (groups are cut from clones). Node measurements re-run with matching numbers.

Detail: A model loaded from a save records every later verb in `since.edits`, and the record carries across reloads: 400 pushes took an unchanged 6-face box from 5,480 to 41,405 bytes. Drawing and erasing 50 rectangles added 31,799 bytes more and left 200 unused surface records ("ghost carriers"), which a save and load does not shed. Groups cut from a part inherit its carriers.

Recommendation: Store the bare `mesh` payload, a form upstream documents, and keep lineage only where version history needs it. Ask upstream for a supported way to release ghost carriers before removing them.

### DATA-7: The document model cannot express structure the product will need
Severity: high · Kind: gap · Verified: yes

Evidence: `app.js:77-83` (the model), `24-32` (state outside it), `102-109` (what is saved), `513` (nesting refused), `356`, `381`, `428`, `473` and `576` (geometry spun off inside a group becomes a top-level instance), `531-535` (a name belongs to the definition).

Detail: Appendix B lists what is missing; the brief put guides, section planes and nested groups out of scope. Because there is no nesting, copying a face inside one of four shared posts makes a top-level group beside that post, and the other three get nothing. Runtime objects and persistent data are mixed: a `Part` holds a live kernel model and its display cache, so validation, undo, scripting and collaboration have no shared definition of a document. Clones keep kernel ids, so a face id is unique only within a part.

Recommendation: Define the document first as plain, versioned data in which definitions can contain instances, with tables for materials, tags, scenes and annotations. Name geometry by (definition id, entity id), and treat kernel models and view state as layers beside that data.

### DATA-8: Paint lives outside the kernel record, so some operations lose it and STEP omits it
Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:164-178` (`followColors` follows one part's map), `544-549`, `565-566`, `2633-2635`. Boolean and STEP results were re-run in Node; explode was confirmed from the code.

Detail: A union of two painted boxes left 5 faces painted and 1 bare, and exploding a painted group into a model that already holds a solid loses all its paint, with no note in either case. STEP export carries no color, while the same box with `color` on its kernel face records exports 6 styled items. The kernel's face record already has `color` and `tags`, which survive save, load, clone, undo, split, merge and Booleans, but 0.2.0 has no public verb that sets them. Kernel decision 303 offers no home for paint: it defines a fabrication schema and leaves materials to the host.

Recommendation: Model appearance as a document-level materials table that faces refer to by id, and ask upstream for a public setter. Until then, writing colors into the saved face records before load or export is a tested bridge.

### DATA-9: A loaded document is not validated
Severity: medium · Kind: gap · Verified: yes

Evidence: `app.js:113-127`, `1033-1042` (one display slot per instance id, plus `root`), `2621`, `2641`; kernel decision 301 and its SECURITY guide. Loader cases re-run in Node; display and STL effects confirmed from the code.

Detail: Upstream says a host should run `validate` on outside documents; the app never does, and a file with one corner moved loads without comment although `validate` finds 6 problems. Instances whose definition is missing vanish silently (8 in the file, 4 loaded), duplicate definition ids collapse to the last, and matrices of 3 numbers, zeros or strings are accepted. Instances with a repeated id, or one called `root`, share a display slot, so geometry disappears from the view and STL. Structural errors in valid JSON are reported as "That file is not valid JSON."

Recommendation: Load in stages (parse, schema check, load parts, `validate`) and show a report of anything skipped or repaired. Set size limits, or load off the main thread.

### DATA-10: A saved or shared file discloses edit history, including erased geometry
Severity: medium · Kind: risk · Verified: yes

Evidence: `app.js:103`, `2408`; re-run in Node by drawing and erasing a line on a reloaded model and searching the saved text.

Detail: After any reload, each save lists the verbs run since, with their operands. An erased line's coordinates were still in the file. Version stamps and the session tag inside every id also let two files be tied to one lineage. Nothing in the interface says so.

Recommendation: Exclude lineage from exported files by default. In 0.2.0, saving a clone or the bare payload already omits it.

### DATA-11: Undo history and working state do not survive a reload
Severity: medium · Kind: gap · Verified: yes

Evidence: `app.js:145-146`, `2736-2740`, `2759-2760`, `2406`; `README.md:76`. The Node simulation gave 0 undo steps after a reload.

Detail: Undo holds 48 steps in memory only, so the promise after New, "Undo brings the last one back", ends at the next reload. Camera, edit context, selection and paint color are also reset. Loaded parts also get the kernel's default history of 50 steps, not the 400 that `app.js:74` gives new ones (measured), so a single transaction of more than 50 steps on a loaded part could not be fully taken back.

Recommendation: Provide durable recovery through automatic local versions, not by persisting kernel undo stacks. Store view state beside the document.

### DATA-12: Save and Open are a fixed-name download and a file input
Severity: medium · Kind: gap · Verified: yes

Evidence: `app.js:2407-2408`, `2460-2463`, `2611-2624`; `index.html:150`; no file-picker API, drop listener, IndexedDB or `navigator.storage` use in `app.js`.

Detail: Save always downloads `model.plumbline.json` as one line and reports "Saved" at once, whether or not a file was written. The app has no document title, unsaved-changes state, save in place or recent files. Files cannot be dropped on the window. New and Open replace unsaved work without asking.

Recommendation: Introduce a document session (id, title, file handle where available, last-saved revision, dirty flag) with the download as fallback. Add drag and drop and a recent list.

### DATA-13: Local work is tied to one origin and to storage the browser may clear
Severity: medium · Kind: risk · Verified: partly

Evidence: `app.js:2599-2604` is the only persistence; no request for persistent storage. Origin scoping was measured by the first reviewer; eviction rules were not verified.

Detail: Unless the user pressed Save, autosave is the only copy, and it belongs to the exact origin that wrote it. A custom domain, a preview deployment or a local server each starts without it.

Recommendation: Treat browser storage as a cache of documents that can always be exported, and request persistence. Provide "export all" and "import all" before any change of domain.

### DATA-14: Saving the same model twice gives different bytes
Severity: low · Kind: debt · Verified: yes

Evidence: two saves of one model differ only in `version`; the sample grew from 81,482 to 82,196 bytes after one load and save (both re-run); `app.js:20`; `tests/acceptance.mjs:386-387`, `448` (the suite strips `version` and `since`).

Detail: Every save stamps every part, loaded parts gain `since`, and ids depend on session, clock and random numbers. Record and key order are stable, so content compares cleanly without the stamps.

Recommendation: Define a canonical form with fixed key order and no per-save stamps, and hash it for integrity, change detection and deduplication.

### DATA-15: Display units have three homes, and Open changes them outside undo
Severity: low · Kind: bug · Verified: yes

Evidence: `app.js:25`, `105`, `2464`, `2484-2492`, `2622`, `2752`, `584-590`.

Detail: Units live in a stored preference, the file and the autosave. Opening a file switches the display units outside the transaction, so undoing the Open restores the model but not the units, and the preference is not updated.

Recommendation: Make display units and precision a document property changed through undoable transactions, and keep only a default for new documents in preferences. State the storage unit in the file.

### DATA-16: Autosave and Save read the document outside the edit queue
Severity: low · Kind: risk · Verified: yes

Evidence: `app.js:2601-2609`, `2408` (direct calls), against `2627-2628` (exports run on the queue). In a re-run of eight verbs, a zero-delay timer never fired before the verb resolved.

Detail: Today a timer is unlikely to see a half-finished transaction, but nothing enforces that. A transaction that yields to the event loop could be saved half-done.

Recommendation: Record the latest committed revision at the end of each transaction, and let timers and page events write that.

### DATA-17: Load and save time is small; capacity, not speed, is the limit
Severity: low · Kind: fact · Verified: partly

Evidence: see Measurements. Three models were re-measured: sizes and compression matched, and timings were up to 3.5 times slower on a busier machine.

Detail: At 2.2 MB (2,400 faces) a save takes 10 to 18 ms plus 5 ms to stringify, and a load 46 to 88 ms. Main-thread saves pass 100 ms only above roughly 10 MB, twice what the store can hold. Rebuilding 400 boxes by replaying verbs took 10.7 s against under 0.1 s to load them.

Recommendation: Keep exact JSON records as the stored form and add compression and per-part writes. Compressed JSON is already smaller than the estimated binary form, so do not build a codec.

### DATA-18: What a version 1 file contains
Severity: low · Kind: fact · Verified: yes

Evidence: `app.js:101-127`; keys and sizes re-run with the app's own code on the sample building.

Detail: The schema is in Appendix A. Only definitions that have an instance are written. On load, a missing name becomes "Group" and a missing instance id is replaced.

Recommendation: Publish Appendix A as the frozen description of schema 1, and keep a reader for it as long as such files may exist.

### DATA-19: What the kernel's saved model contains and what upstream promises
Severity: low · Kind: fact · Verified: yes

Evidence: the published 0.2.0 type declarations; kernel decisions 301, 304 and 306; the SAVE_AND_LOAD guide; probes re-run in Node.

Detail: Appendix C lists the contents. The compatibility promise covers the file format more firmly than the API, which is experimental, has a stated stability target of 2027-Q2 and may change between 0.x minor releases. `formatVersion` changes only when records need a migration, so it does not say which kernel wrote a file.

Recommendation: Rely on the format promise, and record the kernel version beside each document. Open stored fixtures with every new kernel version before adopting it.

### DATA-20: One loaded value the interface cannot display stops the app at every later visit [added in verification]
Severity: high · Kind: bug · Verified: partly

Evidence: `app.js:231-234` and `1053-1054` (a display error escapes after the document was replaced), `2758` (the first display runs outside the start-up `try`), `2784`. Reproduced in the Node simulation with one altered value; the page itself was not run. Details are withheld until D001-4 ships (SEC-2).

Detail: The file loads and replaces the document, then the panel throws and the user sees no message. Leaving the page still autosaves the bad document. Every later visit restores it, fails the same way and stops at "Could not start"; only `?empty` or clearing site data helps. The trigger needs a malformed file, but any display error on a stored document would have the same effect (altering kernel records alone caused none in 733 loads).

Recommendation: Check value types on load, and include the first display in the guarded start-up. On failure, quarantine the document and start empty with an explanation, as in DATA-3.

## Measurements

Node 22 on a shared 4-core container; headless Chromium 159. Timings are medians of 3 to 9 runs unless marked single, and varied by up to 3.5 times. "Re-run" means the second reviewer repeated the measurement.

Sizes are bytes of `JSON.stringify(saveModel(model))`, and compression is a share of them. "Binary" is an uncompressed estimate; no codec was built. Times are in ms.

| Model | Faces | JSON bytes | Per face / edge / vertex | gzip | brotli q5 | Binary | Save | Stringify | Parse | Load |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 box | 6 | 5,351 | 892/446/669 | 16% | 13% | 31% | 0.07 | 0.01 | 0.01 | 1.0 |
| 100 boxes (re-run) | 600 | 556,610 | 928/464/696 | 11% | 6% | 28% | 2.1 | 1.1 | 1.0 | 14 |
| 400 boxes | 2,400 | 2,247,434 | 936/468/702 | 10% | 6% | 28% | 18 | 5 | 4 | 62 |
| Wall, 40 windows (re-run) | 166 | 227,601 | 1,371/463/694 | 11% | 8% | 30% | 0.7 | 0.5 | 0.4 | 2.8 |
| 25 cylinders (re-run) | 75 | 78,377 | 1,045/1,045/1,568 | 9% | 6% | 43% | 0.4 | 0.2 | 0.2 | 2.9 |
| Sample walls | 33 | 49,036 | 1,486/511/766 | 12% | 9% | 29% | 0.3 | 0.1 | 0.1 | 1.9 |
| Synthetic (single load) | 24,000 | 22.4 MB | | 10% | 5% | | 85 | 145 | 115 | 764 |

The synthetic model repeats the 400-box save with renamed ids. Ids take 40 to 56% of a flat-faced model's bytes, key names 32 to 38%, carrier tables 12 to 21%.

Re-run in Node:

- The sample building's file is 81,482 B: 79,558 kernel saves, 709 colors, 841 instances, 374 wrapper. It stores 64 faces, places 82, and compresses to 12.6% with gzip.
- Four separate post definitions would add 17,595 B.
- Lineage adds about 86 B per push; a rectangle drawn and erased adds 636 B.
- One box fell from 73,204 B to 5,409 B without lineage and ghosts, and still loads and edits.
- Ghost carriers are 40 of 73 carriers in the sample walls, and 5,897 B (7.2%) of the sample file.
- Pushing one face in 50 boxes changes 54 of 20,712 pretty-printed lines.

Measured once, in Chromium:

- Storage limit: 5,242,859 characters under the autosave key. That holds about 5,600 box-like, 4,100 sample-like or 3,800 opening-rich faces.
- Autosave of an 85 KB document: 1.1 ms to serialize, 0.2 ms to store.
- 4.9 MB of JSON: gzip 95 ms (to 607 KB); IndexedDB write 23 ms; origin private file system write 40 ms.
- Reported quota for larger stores: 10,737 MB, not persistent (headless profile).

## Opportunities

Sizes: S small, M medium, L large.

**(a) The next document model**

- Plain-data document schema, separate from runtime objects (M).
- Nesting: the root is a definition, and definitions hold instances (L).
- References as (definition id, entity id), and app ids free of the clock (S).
- Materials table that faces refer to by id (M).
- Tags with visibility and lock, shaped like upstream's internal tag table (M).
- Scenes, guides, section planes, dimensions and text as document objects (L).
- Metadata and settings: id, title, times, generator, units, thumbnail (S).
- Namespaced extension area, and unknown fields preserved (M). The kernel save drops unknown keys, so this must sit outside it.
- Unplaced definitions with an explicit purge (S).

**(b) A durable file format and container**

- Schema version, minimum reader version and generator record, published as JSON Schema (S).
- Migrations tested against stored fixtures (M).
- Canonical writing: bare payload, fixed key order, no stamps (M).
- Container with a manifest and one entry per part (L); gzip of today's JSON is a small first step.
- Hash per part and per file (S).
- Import and export of the kernel's scene file (S).
- Own extension and media type (S).
- Written compatibility policy, including "never rewrite what was not fully read" (S).

**(c) Storage and autosave**

- Document store on IndexedDB or the origin private file system, keyed by document id (M).
- Revision counter and dirty flag (S).
- Visible save state with reason and action (S).
- Quarantine and recovery screen for DATA-3 and DATA-20 (S).
- Rolling local snapshots with restore (M).
- One writer per document through Web Locks, with a message to other tabs (M).
- Save in place, download as fallback (M).
- Persistent-storage request and "export all" (S).

**(d) Load and save performance**

- Per-part dirty tracking and incremental writes (M).
- Compression on write (S).
- Stringify, compress, hash and parse in a worker (M); `saveModel` must stay with the model.
- Staged open using per-part entries (L).
- Size and time budgets with benchmark fixtures, run at each kernel upgrade (S).

**(e) Version history**

- Local versions as manifests of part hashes, storing unchanged parts once (M to L).
- Visual comparison using the kernel's `diff` (M).
- Merging two copies with the kernel's experimental `reconcile` (L); needs lineage kept on purpose.
- A writer name per device or agent, set before any model loads (S). Without it, two sessions started in the same hour share an id tag once in 46,656.
- An operation log beside snapshots, never instead of them (L).
- Requests to upstream (S each): a setter for face color and tags, release of ghost carriers, a cap on `since`.

## Questions for the owner

1. Should a saved or shared file carry edit history by default? It enables merging, but discloses erased work.
2. Is a document a file on disk edited in place, kept in the browser, or later on a server?
3. One document per browser, or a library with a recent list?
4. Which browsers must be supported?
5. Must every future build open every past file, and may an older build refuse a newer one?
6. Should the file stay plain JSON, or become a compressed container with its own extension?
7. What model size must work well, in faces, parts and megabytes?
8. Do display units belong to the document, the user, or both?
9. Is exchange with other hosts of the kernel a goal?
10. Wait for upstream's color and tag verbs, or bridge now and migrate later?
11. How many local versions should be kept, and for how long?
12. Is an account or cloud store planned?

## Not verified

- No browser was used in verification. The storage limit, page timings, DATA-4 outcomes and origin scoping rest on the first reviewer's runs.
- Storage limits, eviction and persistence in Firefox, Safari and private windows.
- Real file dialogs, save in place, and very large downloads given that the object URL is revoked after 2 seconds (`app.js:2615`).
- How kernel versions after 0.2.0 treat 0.2.0 files. The source at 0.2.1-pre.0 declares the same format date.
- Whether record-level `color` and `tags` survive future migrations, and whether upstream supports saves with ghost carriers removed (one test passed).
- Documents above 22 MB, thousands of small parts, and memory use while loading.
- The corner-contact, Floor and Follow Me paths inside a shared group; read in code only.

## Appendix A: Schema 1 as built

```
{
  "app": "plumbline",            checked on load, with the presence of "root"
  "version": 1,                  written, never read
  "units": "ftin" | "m" | "mm",  display units; other values are ignored
  "root":  { "mesh": <kernel save>, "colors": [[faceId, cssColor], ...] },
  "defs":  [{ "id", "name", "mesh": <kernel save>, "colors": [...] }],
  "insts": [{ "id", "defId", "matrix": [16 numbers] }]
}
```

Matrices are column-major with the translation in elements 12 to 14, in meters. The autosave (`plumbline.autosave.v1`) holds the same JSON. Preferences (`plumbline.prefs`) hold units and theme.

## Appendix B: Capability matrix

| Need | Today |
|---|---|
| Nested groups | refused (`app.js:513`) |
| Names | per definition only (`app.js:531-535`) |
| Unplaced components | dropped at save (`app.js:102`, `107`) |
| Appearance | one CSS color string per face id |
| Materials, textures, tags, visibility, lock | none |
| Scenes, saved cameras | none; camera is a module variable (`app.js:1103`) |
| Guides, section planes, dimensions, text | none |
| Per-instance attributes; document id, title, author, times | none |
| Per-document units | display setting only, outside undo (`app.js:2622`) |
| Edit context, selection, current paint | memory only (`app.js:24-32`, `265`) |
| Extension data | unknown fields are dropped (`app.js:113-127`) |

## Appendix C: The kernel's saved model (0.2.0)

- **`format`, `formatVersion`:** `commonplace-kernel-mesh`, `2026-05-06`. Older versions and a bare `mesh` payload load; newer ones are refused as `newer-format`.
- **`tolerances`:** weld (when set) and two ratios. A plain load applies them to the whole process; `'keep'` leaves the session's values.
- **`version`:** a new random stamp at every save.
- **`since`:** lineage from the first loaded save: what became of each id, and each verb with its operands. Absent on a clone.
- **`merged`:** how a `reconcile` made the model, when one did.
- **`mesh`:** vertices, half-edges, faces, carriers and two lookup tables.
- **Ids:** kept by save, load and `clone()`. A session tag plus a counter, or a writer name given to `loadKernel`.
- **Load checks:** that records join up, not that the model is valid. Unknown keys are ignored and not written back.
- **Not saved:** undo history, and anything of the host's.

## Refuted in verification

No finding was refuted. These parts of the draft were changed or removed:

- DATA-6 was lowered from high to medium: growth is slow (about 86 bytes per push) and lineage is easy to leave out. Its daily projection rested on an assumption and was removed.
- DATA-1 was widened: hiding a stale tab is enough to overwrite newer work; it does not have to be closed.
- DATA-4 now separates the re-verified code path from browser outcomes seen only in the first run.
- DATA-11 gained the history-depth difference; DATA-10 a simpler fix, tested.
