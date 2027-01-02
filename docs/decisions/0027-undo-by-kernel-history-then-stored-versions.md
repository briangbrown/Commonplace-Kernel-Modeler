# ADR-0027 Undo takes back an actor's own newest step, by kernel history, then stored versions, or ends visibly

| | |
| --- | --- |
| Status | Superseded by [ADR-0047](0047-undo-follows-stored-changes.md) |
| Date | 2027-01-01 |
| Source | [D004](../designs/D004-command-model.md) decisions 3, 4 and 6 and open questions 1 and 2, accepted by the owner's answer "Yes, go straight on" of 1 January 2027 |

## Context

Each definition is a kernel model with its own history. A cloned or loaded one keeps only 50 steps.
Today's list also counts kernel steps, so it holds 24 Offsets (UX-15).
Everyone shares it (COLLAB-3).
At 2,400 faces, the kernel's undo took about 5 ms and a stored version about 160 ms, each with the redraw (measured).

## Decision

- **D1.** Plumbline keeps its own undo and redo lists, as plain data. One undo takes back one transaction ([ADR-0026](0026-transactions-taken-back-call-by-call.md)) on every definition it changed.
- **D2.** Undo and redo use the kernel's history while it holds the step, then stored versions of the definitions. If neither can, the step and all older ones leave the list, with a notice. If the kernel has lost a redo, its commands run again.
- **D3.** A list holds at most 48 actions in Phase 1. It counts actions, not kernel steps, and a batch as one. It is shorter where D2 ends it. A new definition gets a kernel history of 144 steps, because a command may make at most 3, unless it copies loose geometry.
- **D4.** Each *actor*, a person or an agent, has lists of their own. Undo takes back their newest step, and is refused once another actor has changed the same things since. A commit clears its actor's redo list, and in other lists only the steps it touches.
- **D5.** A typed correction names the transaction it replaces. It is accepted only while undo would take back that transaction. If its commands are refused, the kernel's redo brings the old step back. If one of its kernel calls had succeeded, the old commands run again instead.
- **D6.** Transactions marked as one *batch* undo as one step. One that outruns the kernel's history must store its definitions first.
- **D7.** Each answer of the kernel is read. If one contradicts a list, all are cleared and the user is told.

This record supersedes [ADR-0008](0008-application-undo-list-capped-at-48.md) and [ADR-0023](0023-undo-list-shorter-on-loaded-and-cloned-models.md).

## Consequences

- 48 Offsets can be undone in a new model, but only 25 in an opened model or in a group made from existing geometry.
- A refused edit can push steps out of a full history of 50. The list then gets shorter, with a notice.
- Only batches have stored versions until D012-10.
- What ran again has new ids, and a notice says so.
- New and Open can be undone, so the earlier model stays in memory (PERF-13). A reload ends undo (DATA-11).

## Rejected alternatives

- **A stored version at every commit.** 8 ms and 2 to 3 MB at 2,400 faces.
- **Inverse commands.** Geometry has no exact inverse.
- **The kernel's history alone.** Moving a group is no kernel step.
- **An unlimited list** (inferred). It would outrun the kernel's history.
- **One shared list.** One person's undo could remove another's work.
- **A clone before each correction.** It takes 42 ms.

## In the code

- Not yet built: lists as data (D004-3), the kernel path and D3 (D004-5), D5 (D004-6), D4 and D6 (D004-9), stored versions (D004-10).
- Until then `src/app.js` keeps one list of at most 48 transactions, with 144 kernel steps on one model (`UNDO_CAP`, `trimHistory`, and the adapter's `undoable`). Cloned and loaded models have a longer kernel history (`createModels`). The newest stays.
- D7 is built (`forgetHistory`). An older form of D5 is, too (`replaces`, `Tx.restore`).
- Tests: `tests/core/undo.test.mjs` and `tests/core/typed-values.test.mjs`.
