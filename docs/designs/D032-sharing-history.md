# D032 Sharing, comments and version history

| | |
| --- | --- |
| Status | Proposed |
| Area | Collaboration |
| Phase | 6 |
| Depends on | D003, D004, D006, D008, D009, D010, D011, D012, D016, D020, D022, D023, D024, D029, D033, D034 |
| Addresses | 2026-12 review: COLLAB-11, FEAT-18, KA-14, DATA-10 |
| Tracking issue | [#37](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/37) |

## Summary

A model can be sent as a file, as a review copy without its hidden objects, or as a link that opens in a browser.
Reviewers comment on the model, and their comments come back into the document.
Links need a small optional service, which stores copies it cannot read.
Versions in the history can be named and compared, and two copies merged.
A merge asks wherever it cannot be sure.

## Problem

- **Looking is hard.** Today a model leaves only as a file (`download` in `app.js`), and a phone hides the side panel and status line (FEAT-18).
- **Remarks have no place** in a file.
- **Two copies cannot be joined.** The kernel's `diff` and `reconcile` work on one kernel model, not on instances, names or colors (KA-14).
- **The kernel's default merge adds edits together.** Pushes of 1 m and 0.5 m on one face became 1.5 m, and two overlapping windows stayed unsettled (COLLAB-11).
- **A file says more than it shows.** It holds no history ([D011](D011-file-format.md), DATA-10), but hidden objects and unused components remain.

## Goals

1. A person with a link sees the model in a browser, on a phone too, and comments without an account.
2. The service cannot read what it stores, and an ended link opens nothing.
3. No object the sender hid is in a review copy.
4. A merge never drops a change, or adds two together, without asking.
5. Without the service everything but links works, and nothing is contacted.

## Non-goals

- Live editing ([D033](D033-realtime-collaboration.md)) and automation ([D029](D029-scripting-headless.md)).
- Steps, going back, a copy with its history: [D034](D034-history.md). Storage: [D012](D012-storage.md). Review mode: [D023](D023-touch-pen-trackpad.md).
- Accounts, mentions and notifications. Roles: D033.
- Merging documents without a document version in common. Nothing matches by id.
- Design options inside a document: an option is a copy (D034) that can be merged back.
- COLLAB-11's id map from the kernel: a merge of records needs none.

## Design

### Three ways to share

**Decision: a person sends the whole file, a review copy, or a link to a review copy, and only the link needs a service.**

| | Whole file | Review copy | Link |
| --- | --- | --- | --- |
| Holds | The whole document version (D011) | What the sender chose | A review copy, encrypted |
| Opens in | The full application | Review mode (D023) | Review mode |
| Comes back as | A merge | Comments | Comments |
| Can be ended | No | No | Yes, but a reviewer may have kept a copy |

### Review copies

**Decision: a review copy is a new document made by leaving records out, and only its comments come back.**

| Always left out | Left out unless chosen | Stays, and the dialog says so |
| --- | --- | --- |
| Hidden objects and tags ([D016](D016-objects.md)), unused components, the document version's name, the STEP copy, the old thumbnail | Properties, comments, the author's name | Hidden faces of a visible solid, surfaces of erased faces (D011), the exact model |

- Records are removed whole and geometry is never rewritten, so ids and definition versions match the original.
- Its `ext` entry `plumbline` names the document version it came from. Opening a returned copy offers to add its new comments there.
- Merging one is refused: what was left out would look erased.

### The share service

**Decision: links use one small service that stores encrypted copies it cannot read, deployed apart from the application and off until the user turns it on.**

```mermaid
sequenceDiagram
  participant S as Sender's browser
  participant V as Share service
  participant R as Reviewer's browser
  S->>S: Make a review copy, encrypt it with a new key
  S->>V: The encrypted copy and its end date
  V-->>S: A random id
  S-->>R: The link, by mail or chat, with id and key
  R->>V: The id, never the key
  V-->>R: The encrypted copy and comments
  R->>R: Open with the key, show in review mode
  R->>V: An encrypted comment
```

```ts
// A link: https://<address>/?share=<id>#<key>. The id holds 160 random bits, the key 256.
// <address> is the application's when the link is made. After a change of address the earlier one keeps serving (D006,
// ADR-0048), so the link still opens, there.
// The service sees sizes, times and network addresses, never a key, a name or a document id.
type Sealed = ReadableStream | Blob       // encrypted with AES-GCM in pieces of 1 MB, after a random nonce. Each piece
                                          // is bound to its number and to whether it is the last: none can be lost or moved
type ShareId = string                     // the 160 random bits in the link
interface ShareService {                  // tests run it in memory
  create(copy: Sealed, terms: Terms, permit: string): Promise<Result<ShareId>>
  read(id: ShareId): Promise<Result<{ copy: Sealed; comments: Sealed[]; terms: Terms }>>
  comment(id: ShareId, comment: Sealed): Promise<Result<void>>
  change(id: ShareId, code: string, to: { copy?: Sealed; terms?: Terms; drop?: number[] }): Promise<Result<void>>
  end(id: ShareId, code: string): Promise<Result<void>>
}
interface Terms { expires: number; comments: boolean; codeHash: string }   // of the sender's code
// Limits: 20 MB a copy (twice D011's budget for the Building model), 1,000 comments of 16 kB.
// share.gone is the one answer for an ended, an expired and an unknown link.
```

- **The key** follows `#`, which a browser does not send. Measured for this design ([measurements](../reviews/2026-12/measurements.md)): no request held it, encrypting 10.9 MB took 13 ms at most, and a copy with one changed byte was refused.
- **A link ends** after 30 days, or up to a year if the sender says so. The service deletes copy and comments.
- **The sender's code** ends one link, or replaces its copy, and stays in the sender's library. It is not a service's key, which [D008](D008-security-privacy.md) forbids storing.
- **A permit** from whoever runs the service lets a person create links. It is typed each session, never stored.

### Contact with the service

**Decision: one worker alone may contact the service, and only after a person presses a button.**

- The worker's response carries a policy naming the service, and the page keeps to its origin (measured in Chromium).
- If the hosting service cannot send that (not verified, D008), the page's policy gains the address.
- A followed link shows the service's address and one button, Open. Nothing is fetched before that (D008).
- The copy is sealed in pieces, so D011's picture shows while the rest arrives (not tried). It then passes the reader in D008's runner, and is stored only if the reviewer keeps it (D023).
- Reviewers may read in their own units, as session state, if question 3 of [D013](D013-units-typed-input.md) allows it.
- The Share panel lists live links, with Check for comments, Update and Stop sharing. "Erase this browser's data" names them first.

### Comments

**Decision: a comment is a document object, one record per message, anchored to an entity and a point.**

```ts
// `data` of a document object of type "comment" (D010). It has one anchor, or none for a remark on the whole model.
// Commands: addComment, resolveComment, eraseComment, and addComments for those a reviewer sent.
interface CommentData {
  text: string          // plain text, never edited: a reply corrects it
  author?: string       // as typed: it proves nothing
  time: number
  replyTo?: Id          // the first message of its thread
  resolved?: boolean    // on that first message only
  madeOn: Id            // the document version it was written on
  view?: SceneData["view"]   // D020: where its writer stood. The envelope's matrix places that camera, as in a scene.
}
```

- **In the document,** comments change by command, so they undo, merge and travel in a whole file. A Comments panel (D022) lists them.
- **From a reviewer,** they are checked and added once.
- **An anchor that cannot be followed** detaches: the comment stays at its point and says so.
- **The shared document version stays whole** (D012). When D034 removes steps, what became of each face stays, so a late comment finds its place.

### Names and compare

**Decision: D034's History list gains a view, Versions, which shows only the named versions, to compare and share.**

- **A name,** for any row of the list, makes a whole version that stays until the user removes it. Naming is no step.
- **Compare** takes two versions of the history, or one and a file. Records match by id. The steps between two versions say where to look. Faces come from the kernel's `diff`, for definitions whose hash differs.
- **The view** tells added, changed and removed parts apart by pattern and word. A list steps through them.

```ts
// Plain data, from a query (D029). Ids: added, changed, removed (D004).
interface Comparison {
  records: Record<"settings" | "definitions" | "instances" | "objects", Ids>
  faces: Record<Id, Ids>        // by definition
}
```

### Merging records

**Decision: a merge measures both sides against the newest document version they share, takes a change that one side made, and asks where the two differ.**

| One side | The other | Result, for each record and field |
| --- | --- | --- |
| Added, changed or removed it | Left it alone | That change |
| Changed it | Made the same change | The change, once |
| Changed it | Changed it differently | A question |
| Removed it | Changed it, or the definition it places | A question, with keeping it suggested |
| Pointed a copy at another definition | Changed the definition it placed | A question |

Tags merge one by one, not as one list ([D016](D016-objects.md)).
An instance's `parent` and `matrix` are one value.
Then D010's invariants apply: a component either side uses stays, a name used twice gets a number, and a placement that would close a loop is a question.

**The common version.** Two lines of one history have it where they part, and a draft has the version it began on.
A file holds no steps, but `ancestors` (D011): the ids of up to 64 versions before it that were opened, named or written to a file, newest first.
The first that the history here holds is the common version, rebuilt from its steps (D034).
With none, the person supplies the file both started from, or only compares.

For a file where both sides went on, D034's table gains "Merge".

### Merging geometry

**Decision: geometry is merged solid by solid, from its records, and nothing in the shared history is run again (COLLAB-11, KA-14).**
A person's own unsent commands may be: D033 says when.

A definition that one side changed is taken whole.
In one that both changed, each solid (a connected set of faces) is followed by the face ids it shares with the common version.

| A solid | Result |
| --- | --- |
| Changed, added or erased by one side | That side's, whole |
| Changed by both | `reconcile` on this solid alone, if its answer passes four checks |
| Failing a check, or erased by one side and changed by the other | A question |

The checks: the kernel settles it, `validate` finds nothing, each corner lies on its face, and no face passes through another ([D009](D009-errors-recovery.md)'s test, for flat faces).

| Answer | Gives |
| --- | --- |
| Mine, or Theirs | That side's solid, whole |
| Combined | Mine, less what they removed, plus what they added. Offered when the kernel can build it. |
| Both | Mine, with theirs added as a group in the same place. Always offered. |

Each answer is shown before it is chosen.

**Measured** in Node:

- Of 274 random pairs, two edits a side on six small solids, 241 merged without a question, each equal in volume and area to the edits in sequence.
- In the other 33, Mine and Theirs were exact, ids kept. Combined had the sequence's volume in 25 of 32, and took 27 s on a wall of 1,002 faces.
- A merge took 0.9 to 1.7 s at 2,400 faces in one definition, up to 15 s at 9,600. So it runs in D008's runner, with Cancel.
- In 4 of 480 trials the kernel refused to join the solids. Then the choice is by definition.
- An edit in a stretched copy moves other corners in their last digits ([ADR-0043](../decisions/0043-a-stretched-copy-is-edited-as-it-looks.md)). They should count as unmoved. Until the kernel's merge can do that, it asks: in 6 of 12 cases ([study](../reviews/2027-01-history-and-sharing/README.md)).

The result is one internal command (D029), `applyMerge`, and one step with two parents (D034).
It is computed once and passed on as state (COLLAB-11).
Files hold no lineage, so an anchor on a face the other side divided is found by its point (D010).

### A second tab

**Decision: a read-only second tab follows the writing tab.**

The writing tab names each new head on the browser's channel between tabs.
The other reads the steps it lacks from storage, and D004's `receive` puts them in place.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | In the shared history, merge records and run nothing again. | Running edits again applied one identical push twice (measured). | The kernel's default. |
| 2 | One's own unsent commands may run again, with checks (D033). | They keep their purpose. In 1,013 pairs they asked without need in 63, and the merge in 175 (study). | Always merging. |
| 3 | Check a settled merge. | Of 664 settled random merges 6 were wrong. The kernel's validator missed both kinds (measured). | Trusting it. A question whenever both sides touched a face: no safer (measured). |
| 4 | Ask by solid, with four answers. | People recognize a solid. | The kernel's picks by region, which settled 3 of 9 conflicts either way (measured). |
| 5 | The service holds encrypted copies, with the key in the link. Narrows [ADR-0003](../decisions/0003-static-files-no-server-code.md) (owner decision 2). | It cannot leak what it cannot read. | The model inside the link: the sample alone needs 12,556 characters (COLLAB report). A link to any file on the web. |
| 6 | Comments are document objects. | Undo, merge and files handle them. | A separate file. One record per thread: two replies would clash. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | The type `comment` and the mark in `ext` use D011's open places. A storage table for live links makes its release a `barrier` (D012). |
| Performance | Sharing code loads when first used. |
| Security and privacy | The privacy page gains rows for review copies and links. |
| Accessibility | Comments, differences and questions are lists that work from the keyboard. |
| Help and documentation | Guide pages, a runbook, and codes `share.*` and `merge.*`. The [glossary](../glossary.md) holds review copy, share link and common version. |
| Tests | The measured pairs join [D005](D005-quality-engineering.md)'s suites. Swapping the two sides must give the same ids and volume, or a question. |
| Kernel | `diff`, `reconcile`, `unite`, `subtract`, `erase`, `validate`, `saveModel`, `loadModel`, `bodies`, `tangentPlane`, `intersectEdgeFace`: experimental, stable by 2027-Q2. Verified: 9,600 flat faces in one definition, 1,002 in one solid. Without `reconcile`, such a solid is a question; without `diff`, read models are compared; without `unite`, the choice is by definition. Requests ([D003](D003-kernel-boundary.md)): `reconcile` settles merges with corners off their face, reports a conflict in a derived field (`alias`), has no pick for a face both sides cut, and no smallest distance that counts as a change. |

## Risks

| Risk | Response |
| --- | --- |
| A link is forwarded. | The dialog says that whoever holds it can open the copy, and the sender can end it. |
| With loose lines and faces, the trial's merge was wrong unseen in 31 of 380 pairs (study). | Until D032-9 holds with them, such a definition changed by both is a question. |
| Not tried: curved faces, painted faces, three people. | The checks turn doubt into a question. D032-9 starts with these cases. |
| The service stops. | Files work. Only unfetched comments are lost. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D032-1 | Review copies, opened in review mode | 6 | L | D011-8, D012-9, D016-3, D016-8, D023-5 | No id or text of a hidden object is in a copy, and the dialog names what stays (DATA-10). |
| D032-2 | The share service, its in-memory form and its runbook | 6 | L | D006-5 | One test file passes against both, and a second person deploys it from the runbook. |
| D032-3 | Share links, view only | 6 | L | D032-1, D032-2, D008-7, D008-8, D011-10 | A link opens on a phone, an ended one opens nothing, no request holds a key, and nothing is contacted with sharing off. |
| D032-4 | Comments in documents and review copies | 6 | L | D032-1, D010-7, D020-1, D022-4, D024-5 | A comment stays on its wall after a window is cut, and comes back from a review copy once. |
| D032-5 | Comments through links | 6 | L | D032-3, D032-4 | Two reviewers' comments each arrive once, and the sender can turn comments off. |
| D032-6 | Versions panel, names and compare | 6 | L | D003-8, D034-3, D034-4, D022-4, D024-4, D029-1 | A named document version stays when the steps around it go, and every difference between two of the House model is in the view and the list. |
| D032-7 | A second tab that follows | 6 | L | D004-4, D012-4, D034-2 | At the House size an edit shows in the second tab within two seconds, without a network request. |
| D032-8 | Merge of records: the common version, the merge screen, whole definitions as the choice | 6 | L | D032-6, D004-10, D011-8, D034-5 | Each row of the table has a test, a merge is one step, and Cancel changes nothing. |
| D032-9 | Merge of solids, with four answers; its checks registered, with a probe | 6 | XL | D032-8, D003-3, D008-7, D009-9 | Every stored random pair that merges without a question equals its edits in sequence, also with loose lines, loose faces and open bodies beside the solids, and every question can be answered. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Who runs the share service, and who may create links? | Nobody: files only. The owner, for people given a permit. Anyone with an account. | The owner, for people given a permit. Opening a link needs none. |
| 2 | May a review copy hold the exact model? | Yes, and the dialog says so. No: only D011's display parts, without exact measuring. | Yes. |
