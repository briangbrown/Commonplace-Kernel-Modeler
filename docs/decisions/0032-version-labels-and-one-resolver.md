# ADR-0032 A definition version is named by a label that undo brings back, and one resolver follows faces and edges between versions

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | [D010](../designs/D010-document-model.md) decisions 3 and 4 and open question 2, accepted by the owner's answer "Yes, go straight on" of 1 January 2027 |

## Context

Edits split, merge and remove faces, so an id read before an edit can name nothing after it.
A copy keeps its ids: one `push` changed a box or its copy, whichever was open (API-18).
The kernel reports *lineage*: what each face and edge became.
Kernel undo and redo gave back the same bytes in 8 of 8 cases.

## Decision

- **D1.** Each commit that changes the geometry of a definition, or the attributes of its faces and edges, gives it a new random label. Undo and redo return to the labels they restore. Commands that run again ([ADR-0027](0027-undo-by-kernel-history-then-stored-versions.md) D2 and D5) give a new label, because their results have new ids. Equal labels mean equal content.
- **D2.** Stored bytes and a hash are made only when something needs them: storage, sharing or a long batch.
- **D3.** A document version has a label too. It names the label of each definition, and the instances, document objects and settings. It names its author only if the user has set a display name. Moving an instance changes the document version and no definition version.
- **D4.** Nothing names a face, edge or vertex by a bare id. An *entity reference* gives the definition, kind, id and definition version it was read at, and the path of instances where placement matters.
- **D5.** Without a version, a reference means the entity that has this id now. A stored one, or one from an agent or another session, must have a version.
- **D6.** One function, the *resolver*, carries a reference to the current version. It answers the entity or its successors, such as both pieces of a split face, or refuses it as stale, with the reason.
- **D7.** Each commit stores the lineage as one step for each changed definition. Steps are read in both directions, so a reference survives an undo. Memory keeps the last 256 steps of each definition, and every step that undo can reach.

## Consequences

- "Did this change?" is answered without a save.
- Different labels do not prove different content.
- A reference older than the kept steps is refused, even if its face is still there. We assume that 256 are enough.
- A vertex and a joined edge have no lineage and are followed by id alone. On flat shapes, a vertex kept its id unless the edit removed it (measured).
- Selections and commands must hold references. The lineage of a local edit takes 0.5 to 2.1 kB.
- Not verified: curved faces, Follow Me, and the cost above 2,400 faces. D010-3 tests these first.

## Rejected alternatives

- **A content hash as the name.** Saving and hashing 2,400 faces takes about 17 ms at each commit.
- **A counter.** Two people would both advance it.
- **Bare ids with the open group.** This is how the wrong copy was changed.
- **Matching by shape.** The design gives no reason of its own.

## In the code

- Not yet built, Phase 1: labels and lineage steps (D010-3), references and the resolver (D010-4), commands that take them (D004-2).
- Until then, `src/app.js` names entities by bare ids (`selection`) in the open group (`state.editInst`), and nothing names a version. No older record covers this. `targetsOf` refuses an edit whose target is gone, and looks for no successor (`tests/core/targets.test.mjs`).
- `tests/contract/behavior.mjs` checks the kernel's lineage for a push, a split, a merge and a Boolean.
