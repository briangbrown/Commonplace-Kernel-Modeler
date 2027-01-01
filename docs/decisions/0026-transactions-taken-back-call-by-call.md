# ADR-0026 An edit is a transaction on one queue, taken back call by call if refused, and every change gives one event

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | [D004](../designs/D004-command-model.md) decisions 2 and 5, with the queue rules they rest on, accepted by the owner's answer "Yes, go straight on" of 1 January 2027 |

## Context

Kernel calls are asynchronous, and one user action can need several.
Edits that overlap or stop halfway would leave a wrong document.
Each definition is a kernel model, and a loaded one cannot share a history with others (measured).
Today a transaction holds functions, so it cannot be logged or sent (COLLAB-2), and no event says what an edit changed (API-8).

## Decision

- **D1.** One queue runs one job at a time: a transaction, an undo, a redo, a restore, a preview or a read, such as for saving. A *restore* puts an opened document in place, with an empty history. Changes run in the order issued.
- **D2.** One user action is one transaction of one or more commands: plain data that names its targets. All take effect, or none. Targets are looked up when the job runs, and a missing one is refused.
- **D3.** Changes to records, such as names, placements and colors, go to a draft. Accepted kernel calls go to a journal. After a refusal or an error, the draft is dropped and the calls are taken back one by one, newest first.
- **D4.** A transaction makes at most 48 kernel steps on one definition, because a loaded one keeps 50. Longer work is a batch: several transactions that succeed or fail separately ([ADR-0027](0027-undo-by-kernel-history-then-stored-versions.md) D6).
- **D5.** Each commit, undo, redo, restore and remote change (from another tab or person) gives one `change` event, which names its origin and what changed. A subscriber that fails changes no result. The only others are `history` (an undo or redo list changed), `notice` (a message that is no caller's result) and `activity` (the queue turned busy or idle).
- **D6.** A preview runs only when no change waits, and only the newest of each drag. The commit of another person or agent does not cancel it.

This record supersedes [ADR-0007](0007-one-edit-queue-with-transactions.md).

## Consequences

- Display, storage and scripts follow one record, without rereading the whole document.
- A long kernel call delays everything behind it, saving included.
- Taking back relies on the kernel's history. Across definitions it was measured only on small solids.
- A call that was taken back still ends the kernel's redo on that definition, and can push out its oldest steps.
- An edit of more than 48 kernel steps on one definition is refused. Today it is accepted.
- If a transaction of a batch is refused, the earlier ones stay until the batch is undone.

## Rejected alternatives

- **One kernel history for all definitions.** Loaded models cannot join it, and a commit on one definition cleared another's redo (measured).
- **One event for each kind of change.** One record can drive every subscriber.
- **Kernel calls run as events arrive** (reason inferred). Edits and previews could overlap.

## In the code

- Not yet built: the queue rules and D6 (D004-1), commands (D004-2), draft and journal (D004-3), events (D004-4), the limit (D004-5), remote changes (D032-7).
- Until then `src/app.js` follows ADR-0007: `enqueue`, `requestPreview`, `Tx`, `transact`, `undoAction` and `redoAction`. All 18 functions of `ops` commit through `transact`, which D004-8 removes.
- It already has one queue, takes back refused edits, and looks up targets when the edit runs (`targetsOf`).
- But `Tx.app` stores functions, and any commit cancels every preview. Autosave reads outside the queue, and `savedText` gives it nothing during an edit.
- Tests: `tests/core/rollback.test.mjs` and `tests/core/targets.test.mjs`.
