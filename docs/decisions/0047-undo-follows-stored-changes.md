# ADR-0047 Undo follows stored changes, and the kernel's own undo is a checked shortcut

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-02 |
| Source | Owner's answer "Yes" of 2 January 2027 to: "May I make those changes to the accepted designs D000, D003, D004, D005 and D010?" The draft of [D034](../designs/D034-history.md) listed them, and D1 to D9 hold them. |

## Context

[ADR-0027](0027-undo-by-kernel-history-then-stored-versions.md) used the kernel's history first, and stored versions of whole definitions after that.
The kernel's history ends at a reload, and differs in one known case: after a loose line that ended inside a hole of a face.
[ADR-0046](0046-undo-goes-back-past-the-opening.md) asks for more.
A change kept as records brought back 3,917 of 3,917 versions exactly ([study](../reviews/2027-01-history-and-sharing/README.md)).

## Decision

- **D1.** One transaction ([ADR-0026](0026-transactions-taken-back-call-by-call.md)) is one *step*: plain data that holds each record that changed, before and after, and who asked for it. It is made before the next transaction runs, and never changes.
- **D2.** Undo takes back one step in every definition that it changed, by putting the earlier records back. No command runs again.
- **D3.** The kernel's undo is a shortcut. Its result counts only if its records equal the stored ones.
- **D4.** Each *actor*, a person or an agent, undoes their own newest step. Undo is refused where somebody else's later step changed the same thing. Where it changed something else, a new step takes the old one back. The step of a script or an extension counts for the person whose click it answered.
- **D5.** An edit after Undo keeps the undone steps. Redo is then empty, and the History list shows them.
- **D6.** A typed correction names the transaction it replaces. It is accepted only while undo would take back that transaction. If it is refused, the old step returns.
- **D7.** Transactions marked as one *batch* undo as one step. That is refused if another actor changed the same definition meanwhile.
- **D8.** Memory holds 48 steps. Storage keeps the rest.
- **D9.** If the kernel contradicts the stored records, they are loaded again, the history stays, and the user is told.

This record supersedes [ADR-0027](0027-undo-by-kernel-history-then-stored-versions.md).

## Consequences

- How far Undo goes no longer depends on what the kernel keeps.
- What returns has the ids that it had. So no id may be used twice ([ADR-0044](0044-ids-are-a-session-name-and-a-count.md)).
- Each edit costs a comparison of records: 4 ms at 500 faces, and 21 to 26 at 2,400.
- At 2,400 faces the kernel's undo took 62 ms, about 86 with the comparison, and loading the stored records 308.
- D034-1 comes before undo is built (D004-10), or that would be built twice.

## Rejected alternatives

- **The kernel's history first**, as before.
- **Commands run again.** A newer kernel could answer differently, and the ids would be new.
- **Whole definitions at every step.** About four times the room.
- **Inverse commands.** Geometry has no exact inverse.
- **One shared list.** One person's undo could remove another's work.

## In the code

- Not yet built: lists as data (D004-3), the step (D034-1), corrections (D004-6), actors and batches (D004-9), undo from steps (D004-10), and everything after a reload (D034-2).
- Until then `src/app.js` keeps one list of at most 48 transactions, with 144 kernel steps on one model (`UNDO_CAP`, `trimHistory`, and the adapter's `undoable`). Cloned and loaded models have a longer kernel history too (`createModels`). The newest stays.
- A fault clears that list (`forgetHistory`). A typed correction replaces its step (`replaces`, `Tx.restore`).
- Tests: `tests/core/undo.test.mjs` and `tests/core/typed-values.test.mjs`.
