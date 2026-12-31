# COLLAB: Real-time collaboration readiness

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

"Kernel" is `@commonplace-technologies/kernel` 0.2.0 as installed. A "part" is the root model or one group definition; the "envelope" is the definition and instance lists around the parts. Ana and Bob are two writers. KA, API and DATA numbers point to companion reports.

## Summary

Plumbline is a single-user program: no networking, no document identity, and one autosave slot that two tabs overwrite. The kernel is close to ready: verbs take plain data, a refused verb changes nothing, geometry was bit-identical across processes, and a public three-way merge works. The application is the obstacle: operations are closures over live objects, undo is one shared list, and per-user state decides where edits go. Recommended order: commands as data with document identity and versions; then asynchronous collaboration (history, sharing, comments, merge); then presence with server-ordered commits that carry state and rebase through the kernel's merge. Replaying operations on every client should wait for kernel guarantees that do not exist today. The core stays offline throughout.

## Strengths

- **Verbs are data:** 51 to 150 bytes of JSON each. A model loaded from a save records later edits itself as `{ verb, params, firstId }` in `since.edits`.
- **Refusal is clean.** Seven different refusals left the save unchanged and drew no ids; so did dry runs, `canRun`, `planTransform`, clone, save, load and tessellate.
- **Geometry is deterministic on one engine.** The same verbs in separate processes give one hash once ids are renamed. Two independent edits in either order give the same position bits; ids and record order differ.
- **`loadKernel({ writer })`** gives each session its own id prefix.
- **`reconcile(base, mine, yours)`** merged six of eight two-person cases without conflict, works across processes, and works as a rebase.
- **An `editGuard` on `MeshHistory`** refused a draw and a push dry run with `read-only-context`.
- **One queue and all-or-nothing actions** (`app.js:131-138`, `:225-227`) suit remote commits.
- **Parts are separate kernel models** that can be saved, sent or merged alone. Every save names its version and ancestor; a merge names both parents.

## Findings

### COLLAB-1: Two tabs overwrite each other's autosaved model
Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:2599-2609` (one key, written on commit, page hide, unload and whenever the tab is hidden, without checking for changes); `:2749-2761` (`?sample` and `?empty` skip reading the key but still enable writing). The app's own save code, run for three simulated tabs over one store, replaced edited work with an untouched tab's old copy, then with an `?empty` tab's blank document. DATA-1 reproduced this in a browser.

Detail: Storage holds the copy of whichever tab wrote last, not the newest work. Following such a link and leaving replaces the stored model.

Recommendation: Write only when this tab's document changed, and warn when another tab has saved. Then give each document its own id and record.

### COLLAB-2: Operations are closures, and a transaction records nothing that can be sent or replayed
Severity: high · Kind: debt · Verified: yes

Evidence: `app.js:152-161` (a kernel step stores only `{ model }`, an app step two closures). Of 18 operations (`:363-590`), 8 take only ids, points and numbers; 7 take live instances (`transform`, `erase`, `paint`, `makeUnique`, `rename`, `explode`, `boolean`); `arrayCopies` takes a function, `makeGroup` reads the selection, `replaceDocument` takes a live document. New ids are drawn while applying (`:270`, `:282`). See API-2.

Detail: A finished transaction does not say which verb ran, with what parameters, on which definition, or by whom. It cannot be sent, stored, rerun or checked by a server.

Recommendation: Define a command as a plain value and one function that applies it and returns a change record, used by tools, tests, scripts and peers. Record the primitive steps each command expanded to (Appendix B).

### COLLAB-3: Undo is one list, and it takes back the model's last step whoever made it
Severity: high · Kind: debt · Verified: yes

Evidence: `app.js:146`, `:186-195`, `:218`; `:177`, `:182` (paint swaps the whole color map). The app's own operations, run in Node: from volume 8, Ana pushes the top (12), Bob pushes a side (15), and undoing Ana's transaction gives 12, so Bob's edit is gone. Undoing Ana's paint also removed Bob's. See API-6.

Detail: The kernel offers only last-in-first-out undo per model. A model received by loading starts with an empty history, so older entries for that part cannot be undone at all.

Recommendation: Make undo per user and express it as a new commit: restore the parent version, or remove the edit by merge and say plainly when that fails. Store color changes per face.

### COLLAB-4: Per-user state is global, decides where an edit goes, and is changed inside the write path
Severity: high · Kind: debt · Verified: yes

Evidence: `app.js:24-32`, `:265`, `:1103` (tool, open group, axis locks, paint, typed text, selection, camera); `:86-90` (`ctx()` picks the target from the open group; 12 operations call it); writes inside transactions at `:278`, `:518`, `:552`, `:568`, `:578-579`, `:587`. Units are saved in the file (`:104`) and applied on open (`:2622`, `:2752`).

Detail: Another person's operation applied through these functions would be aimed by the local user's open group and could clear the local selection. The last person to save would set everyone's units.

Recommendation: Move per-user state into a session object that no document operation touches, and put the target definition in every command. `syncView` already shows the pattern (`:1028`, `:1046-1049`).

### COLLAB-5: The document has no identity, revision or author, and its ids are not safe to share
Severity: high · Kind: gap · Verified: yes

Evidence: `app.js:101-110` (no document id, revision, author or time; unused definitions dropped); `:20` (ids from the clock, a per-tab counter and one of 1,296 random values); `:309`, `:526` (clones keep the source's entity ids). Kernel `model.id` differs between a model, its loaded copy and its clone.

Detail: Two copies of a file cannot be recognized as one document or ordered. An entity id is unique only within one definition. Dropping unused definitions loses work when one person deletes the last instance of a group another is editing.

Recommendation: Add a document id, revisions with parents, author and time, a reserved root id, and envelope ids from the platform's random source. Address entities as (definition id, version, entity id).

### COLLAB-6: Entity ids are not reproducible between replicas with the public API
Severity: medium · Kind: risk · Verified: yes

Evidence: `app.js:2746` (no writer given). One id counter per process serves all models, and undo does not return ids. A replica that loaded a snapshot and replayed two operations matched the origin, unless the origin had undone an edit first: then the second operation was refused with `unknown-face`. It converged when each operation started at its recorded `firstId`, through an internal function that is not exported.

Detail: Operations name earlier results by id, so the first mismatch becomes a refusal on one replica. Naming one writer twice in a process reissued a used id. This rules out approach A today but not sending state, hence medium.

Recommendation: Give every session a unique writer name before the kernel loads and never change it. Ask the maintainers for a public way to run an edit at a given id position before building on replay.

### COLLAB-7: Replay needs one total order, one kernel build and identical arithmetic in every engine
Severity: medium · Kind: risk · Verified: partly (no cross-engine run)

Evidence: Two orders of independent edits gave different ids. Kernel decision 304 says results can differ where platforms round differently. The kernel's portability guide lists `Math.pow` and `**` (about 60 sites) as not covered. Installed 0.2.0 has 50 lines calling the engine's `Math.hypot`, including the weld tolerance in `Arrangement2D.js:45`.

Detail: Independent edits commute in geometry but not in naming. The portability guide says some tie-breaks compare id strings, while decision 304 says nothing depends on how ids sort; assume ids matter until that is settled.

Recommendation: Treat replay as an optimization behind a hash per commit and a resynchronise path. Adopt it only after one log replays identically in three browser engines and Node.

### COLLAB-8: A long log is far slower to replay than its snapshot is to load
Severity: medium · Kind: fact · Verified: yes (1,002-face builds not repeated)

Evidence: Replay took 0.05 s for 17 boxes, 1.7 s for 167 boxes, 2.8 to 3.0 s for a 102-face wall and 156 s for a 1,002-face wall. Save, stringify, parse and load took about 4 ms at 102 faces and 33 to 46 ms at 1,002.

Detail: Replay was roughly 15 to 3,800 times slower, worst for many cuts in one body, so joining must start from a snapshot. For one received push the gap is only 1.5 to 4 times, because a loaded model also needs its first display frame (Measurements); cheap verbs gain nothing.

Recommendation: Store a snapshot per definition version whatever the approach, and keep any operation tail short. Choose state over replay for its convergence, not for speed.

### COLLAB-9: Every commit costs work proportional to the whole document
Severity: medium · Kind: debt · Verified: yes (browser cost not measured)

Evidence: `app.js:1030-1032` (every part's display buffers are rebuilt after every commit); `:1054`, `:2604` (every part is saved again, as one string). Saving takes about 1 ms at 102 faces and 6 to 11 ms at 1,002. See KA-8.

Detail: With several people, every edit by anyone triggers this on every client. The kernel caches an unchanged part's frame, so the waste is in the app's buffer building and whole-document saves.

Recommendation: Have each command report which definitions changed; rebuild, save and send only those.

### COLLAB-10: A definition is a natural lock, but the root holds most of the model and most operations cross parts
Severity: medium · Kind: fact · Verified: yes

Evidence: In the sample building the root holds 33 of 64 faces and 39,281 of 67,812 bytes. 14 of 18 operations can change the instance list or a part other than the open one; only `line`, `arc`, `inset` and `rename` cannot. Groups inside groups are refused (`app.js:513`).

Detail: One writer per group maps onto opening and closing a group. It does not help in the root, which holds walls, openings and every group placement. Actions that span parts must commit as one.

Recommendation: Separate the instance list from the root's geometry, and make commits atomic across every part they touch.

### COLLAB-11: Merging composes edits, sometimes cannot be settled, and depends on who merges
Severity: medium · Kind: fact · Verified: yes

Evidence: Both people pushing one face (+1 and +0.5) merged silently to +1.5. Overlapping windows conflicted, and picking either side left an `invalid` conflict, although the edits succeed in sequence. Erase against push gave 8 conflicts, settled by picking a side. Ana merging Bob and Bob merging Ana gave the same volume and counts with different ids.

Detail: Composed edits can produce a state neither person saw. Ids depend on the merging process and `renamed` is empty when edits are rerun, so a merge must be computed once and sent as state. The edit record names the oldest save in a chain of loads, so `since` must be removed when an agreed base is loaded.

Recommendation: Use `diff` to detect commits that touched the same faces and ask before composing; always offer "keep both". Ask the maintainers for an id map on the rerun path.

### COLLAB-12: Saves are never byte-identical and carry a growing edit record
Severity: medium · Kind: debt · Verified: yes

Evidence: Two saves of an unchanged model differ in `version`; every step also stamps a random `operationId`, and replicas can order carrier tables differently. After 16 edits to a 102-face wall the record was 7% of the save; one more recess and a rigid move of the whole model made it 24%. After a Boolean `edits` disappears; a clone has no record. See DATA-6, DATA-10, DATA-14.

Detail: Equality cannot be decided from saved bytes. The record shows past edits to anyone given the file, yet stops silently, so it is neither private nor a history.

Recommendation: Define a canonical serialization and hash per definition. Keep the edit record between sync points, where rebase needs it, and strip it from archives and exports.

### COLLAB-13: The design rests on experimental kernel API, and participants need compatible builds
Severity: medium · Kind: risk · Verified: yes

Evidence: `saveModel`, `loadModel`, `diff`, `reconcile`, `canRun`, `validate`, `undo` and `loadKernel` are tagged experimental until 2027-Q2; `MeshHistory` (`app.js:74`), which takes the `editGuard`, is tagged internal. A newer save is refused with `newer-format`. `_headers` sets no cache policy. See KA-2.

Detail: Clients loaded at different times can hold different bundles. Stored logs would depend on the kernel that wrote them; snapshots only on a versioned format.

Recommendation: Stamp documents, sessions and commits with kernel and command-set versions, and refuse to co-edit on a mismatch. Put kernel calls behind one adapter.

### COLLAB-14: Nothing checks what arrives from another replica
Severity: medium · Kind: risk · Verified: yes

Evidence: `app.js:113-127` does not check matrices or colors and never calls `validate`. A save with a vertex moved off its face loaded and `validate` found no problem; an absurd coordinate loaded and only `validate` caught it. `canRun` throws for an unknown verb. `undo` still ran on a guarded model.

Detail: Peers, share links and merged files are input written by someone else. API-1 covers unsafe handling of color values, which would also arrive from peers.

Recommendation: Put one validating gateway in front of outside commands and states: allow-listed types, schemas, limits, validation and a planarity check. Enforce roles on the service too, and disable undo in view-only mode.

### COLLAB-15: There is no transport or back end, and only the site's own origin may be contacted
Severity: medium · Kind: gap · Verified: yes

Evidence: `app.js`, `index.html` and `build/` contain no network, tab-to-tab, IndexedDB or service worker call. `_headers` sets `connect-src 'self'`. The brief says "It must run as static files with no server code".

Detail: Live editing needs a relay that orders messages; durable sharing needs shared storage. Both contradict the brief unless collaboration is an optional layer.

Recommendation: Adopt the principle that the local document is the truth and sync is an optional transport behind one interface.

### COLLAB-16: Face colors are kept beside the geometry, keyed by face id and replaced as a whole
Severity: medium · Kind: debt · Verified: partly (no merge with colors was run)

Evidence: `app.js:77-80`, `:103`, `:164-183`. A merge that reruns edits gives the other person's faces new ids and reports no map. See KA-4, KA-5.

Detail: In a last-writer-wins store, two people painting one part would lose one person's paint. After a geometry merge, colors on renamed faces would be orphaned.

Recommendation: Version color with its definition, change it per face, and carry it across merges with an id map.

### COLLAB-17: Tolerances and the writer name belong to the process, not the document
Severity: low · Kind: fact · Verified: yes

Evidence: The kernel's save guide says "The tolerances are the program's, not the model's". The app loads with `tolerances: 'keep'` (`app.js:116`), but a merge puts the saved tolerances in force.

Detail: Nothing goes wrong today, because every file carries the defaults. One tab cannot act as two participants, such as a person and a script.

Recommendation: Put tolerances in the document and the session handshake. Give scripted participants their own worker.

### COLLAB-18: An operation does not check that its target group still exists when it runs [added in verification]
Severity: medium · Kind: bug · Verified: yes

Evidence: `ctx()` is read before queuing (for example `app.js:411`) and never re-checked; `removeInstance` ignores an unknown instance (`:276`). With the app's own operations in Node, a push queued behind the erasure of its group reported success and added an undo entry; exploding an already erased group still united its solid into the root (volume 15 to 16).

Detail: One user must queue two actions close together to see this. With two people it becomes ordinary: edits vanish, or deleted geometry returns.

Recommendation: Resolve targets by id when the command runs, and refuse clearly when the target is gone.

### COLLAB-19: Any commit cancels the local preview and clears the local redo list [added in verification]
Severity: medium · Kind: debt · Verified: yes

Evidence: `app.js:215`, `:222`, `:232`, `:1050`. In Node, an unrelated later commit stopped a waiting preview and emptied the redo list.

Detail: Remote commits sent through `transact` would interrupt anyone mid-drag and remove their ability to redo.

Recommendation: Separate applying a commit from finishing a local action. Recompute a preview against the new state, and keep redo per user.

### COLLAB-20: New and Open replace the contents of the current document [added in verification]
Severity: medium · Kind: gap · Verified: yes (from code)

Evidence: `app.js:584-590`, `:2406`, `:2618-2623`: both are undoable steps that swap the root, definitions and instances in place.

Detail: There is no notion of switching documents. In a shared session, one person's New would replace everyone's model.

Recommendation: Make New and Open switch documents, each with its own id, history and storage.

## Measurements

Node 22, 4 cores, no browser. Sizes are JSON bytes and `gzip -9`; times are medians of 3 to 5 runs after a warm-up. Ranges span both reviewers' runs on a shared machine (load 1.2 to 4.4), so read times as upper bounds. "Boxes" are separate solids; "wall" is one body with many recesses.

| Size | Value |
|---|---|
| Saved definition, 10 to 12 faces | 9 to 11 KB; 1.4 to 1.6 KB gzip |
| Saved definition, 102 faces | 77 to 115 KB; 9 to 15 KB gzip |
| Saved definition, 1,002 faces | 764 to 1,165 KB; 85 to 133 KB gzip |
| One operation | 51 to 150 B; 140 to 164 B with illustrative headers |
| Illustrative cursor, presence, lock | 61, 230, 54 B |
| Records changed by one commit, 102 / 1,002 faces | 0.8 to 3.4 / 0.5 to 30 KB gzip |
| Sample building | 67,812 B (9,417 gzip); envelope 1,561 B; as link text 12,556 characters |

| Time | 10 to 12 faces | 102 faces | 1,002 faces |
|---|---|---|---|
| One verb | 1.5 to 18 ms | 7 to 64 ms | 30 to 650 ms |
| Push dry run | 16 to 17 ms | 24 to 47 ms | 180 to 282 ms |
| `loadModel` | 1 ms | 2 to 4 ms | 21 to 29 ms |
| `validate` | 1 ms | 5 to 7 ms | 33 to 97 ms |
| Merge, two separate recesses | not run | 229 to 584 ms | 1.1 to 2.1 s |
| `diff` | not run | 1.4 to 2.1 ms | 20 to 29 ms |

| Applying a peer's push | Replay: verb + updated frame | Receive state: load + first frame |
|---|---|---|
| 102 faces, wall / boxes | 74 + 4 / 32 + 1 ms | 8 + 14 / 5 + 16 ms |
| 1,002 faces, wall / boxes | 227 + 21 / 98 + 2 ms | 39 + 79 / 23 + 40 ms |

Replicated map probe (yjs 13.6.33, 28.7 KB gzip): envelope edits cost 37 to 113 B; each new geometry value costs its full size; 51 writes of 115 KB kept with history take 5.9 MB. Of two concurrent geometry replacements one is lost without notice.

## Opportunities

- **Two tabs as first replicas:** same commit messages as a relay, no server, testable with two pages.
- **The command log as a feature:** history panel, macros, scripts, agents, fixtures that replay in Node.
- **Version history storing only changed definitions:** a post edit stores 4.8 KB, not 67.8 KB.
- **Compare and merge two files** with `diff` and `reconcile`, "keep both" as fallback.
- **View-only mode** enforced through `editGuard`.
- **Comments anchored to (definition, entity, point).**
- **Presence and follow mode:** the camera is five numbers.
- **Per-user undo by merge:** worked for an independent later edit, reported conflicts for a dependent one.
- **A canonical hash per commit:** 11 to 18 ms at 1,002 faces.
- **Kernel in a worker** (KA-13).
- **Requests to the kernel's maintainers:** id positions, a merge id map, `canRun` refusing unknown verbs, a face color setter, a planarity check.

## Questions for the owner

1. Is simultaneous editing required, or would sharing, commenting, versioning and merging cover the first years?
2. Is "no server code" a rule for the core only? Who would operate and pay for an optional service?
3. Will users have accounts, or only links that grant access?
4. May the product store documents, and must the service be unable to read them?
5. Can the kernel's maintainers be asked for additions and an earlier stability commitment?
6. Should undo in a shared document be per person, and sometimes refused?
7. Are display units a property of the document or of each person?
8. Is "keep both and let a person decide" acceptable when a merge cannot be settled?
9. What team and model sizes should the design target? Rebase takes 1 to 2 s at 1,000 faces.
10. May viewers see other people's cursors and cameras?
11. Will groups inside groups be supported?
12. Should scripts and agents be participants with their own identity and permissions?

## Not verified

- Identical results across browser engines and processors; any timing in a browser.
- "Model unchanged" when the kernel's write-time check refuses; that refusal could not be triggered.
- Merges with three or more parties, long divergence, or painted faces; whether the kernel's own face color survives a merge.
- `editGuard` beyond a draw and a push dry run.
- Everything about outside services, browser storage quotas, link length limits, tab-to-tab channels, sockets under `connect-src 'self'`, and network behavior.

## Appendix A: Approaches compared

Sizes are rough, for one experienced developer: M one to two weeks, L several weeks, XL months.

| | A. Ordered log, replay everywhere | B. Replicated type, opaque geometry | C. Locks and presence | D. Asynchronous first |
|---|---|---|---|---|
| Exchanged | Primitive steps | Library updates; whole geometry values | Presence, locks, snapshot on release | Files or versions, comments |
| Application needs | Appendix B; optimistic apply, rollback, rerun | Envelope as map edits; lock or compare step for geometry | Ids, revisions, session state split out | Identity, history, compare view, envelope merge, conflict interface |
| Kernel needs | Public id positions; one build; equal arithmetic | Save, load, `editGuard` | Save, load, `editGuard` | `diff`, `reconcile`, `version`, `since` |
| Format and identity | Snapshot plus tail; version stamps; hash; id position per step | Unique ids as map keys | Revision per definition; user and session ids | Document id, revisions with parents, authors |
| Back end | Ordering service, storage | Relay or signalled peers, storage | Relay with lock table, storage | None for files; write-once storage for links |
| Offline | Edits rerun; refused ones need a branch | Envelope merges, geometry does not | No lock, so edits fork | Native |
| Failure modes | Silent divergence; slow devices fall behind; logs tied to a kernel version | Geometry lost without notice; no conditional commit across keys | Root lock blocks most work; abandoned locks need leases | Some merges need a person |
| Size | XL | L | M after prerequisites | L |

Bandwidth does not decide: every size above is small at the rate people edit. Convergence does: replay needs guarantees the application cannot supply, and sent state does not.

**Ranking**

1. **D, first.** It needs no always-on service, keeps the core offline, and the other approaches need everything it needs.
2. **C extended to commits that carry state ("C+").** A client applies its command at once and sends the steps, the versions of every part read or written, and the resulting state with a hash. A coordinator accepts the commit if those versions are still the heads; otherwise the client rebases with `reconcile(base, accepted head, mine)` and resends. Others load the state. Locks become visible occupancy. Costs: merge time, remapping the rebasing user's ids, and some conflicts for a person.
3. **A.** Keep it possible, since the recorded steps are the same; adopt it only behind a hash check.
4. **B as the foundation: not recommended.** It is weakest on geometry, where the value lies.

| Stage | Contents | Service |
|---|---|---|
| 0 | Commands as data; identity and revisions; session state split out; canonical hash; record per definition version; writer names; safe tabs | none |
| 1 (D) | Version history; view-only and share links; comments; compare and merge | none, or storage for links |
| 2 (C) | Presence; follow mode; one writer per group with leases; each commit sent as state | ordering relay, storage |
| 3 (C+) | Conditional commits; rebase; per-user undo; root shared without a long lock | same |
| 4 (A, optional) | Replay as a verifier first | same |

- **Presence** is never stored and never passes through the write path. A selection is valid only for the definition version it was made on. For edits in progress send the tool's inputs: recomputing a preview takes 16 to 282 ms.
- **Permissions:** owner, editor, commenter and viewer suffice. The service must refuse commits by role; client checks are only a courtesy.
- **Reconnection:** if the head is still the local base, send the local commits; otherwise merge once and send the result. Keep an unsettled local version as a named copy; never discard unsent work.
- **History:** a revision is the envelope plus each definition's version id. Restoring adds a revision; a branch is a second head.

## Appendix B: Requirements on commands, format and identity

**Commands**

1. A plain value: id, actor, target definition, and arguments that are ids, points, numbers, strings or matrices. It reads no selection, open group or units.
2. It expands to primitive steps: kernel `{ definition, verb, params, firstId }` and envelope steps. Rebase and replay use the steps, because operations contain decisions (`app.js:346-359`, `:416-431`, `:441-448`) that another app version may take differently.
3. The issuer chooses new envelope ids; targets are resolved when the command runs.
4. Applying returns a change record: parts with old and new versions, `became` lines, instances changed.
5. A commit is one user action, atomic across parts, carrying `base` versions, `steps`, and per part a result version, hash and state (delta or snapshot).
6. Undo is per user, is itself a commit, and can be refused.

**File format**

1. Document id; revision id with parents, author and time.
2. Definitions keyed by permanent id, root included, each with version, parent version and hash; none dropped merely because unused.
3. Canonical form: `version`, `operationId` and the edit record excluded, tables in id order.
4. One stored record per definition version; single-file JSON stays for exchange.
5. Kernel, save-format and command-set versions recorded, with a rule for older files.
6. Per-user data kept out; colors versioned per face; room for anchored comments.

**Identity**

1. A user identity (at first a name and color) and a session id.
2. A unique writer name per session: a letter from `a` to `y`, then up to 23 lowercase letters or digits.
3. Envelope, commit and revision ids from the platform's random source.
4. Id maps between versions, from `became`, or from `firstId` after a merge (10 of 10 ids mapped in the one case tried).

## Refuted in verification

No finding was refuted outright. These claims were corrected:

- **COLLAB-6 rated high:** lowered to medium; it blocks only the replay approach.
- **COLLAB-8, "50 to 3,800 times slower":** the 17-box build gives about 15.
- **COLLAB-8, "a received result costs about 22 ms at 1,000 faces":** this omitted the first display frame; the full cost was 63 to 118 ms, so receiving cost no longer decides the ranking.
- **COLLAB-9, "re-tessellates the walls too":** the kernel returns cached frames for unchanged parts.
- **COLLAB-10, "12 of 18 operations":** `erase` and `arrayCopies` also change the instance list, so 14.
- **"Operations already tolerate entities that vanished":** true for faces and edges only (COLLAB-18).
