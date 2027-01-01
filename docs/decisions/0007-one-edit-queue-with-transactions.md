# ADR-0007 Every edit is a transaction on one queue

| | |
| --- | --- |
| Status | Superseded by [ADR-0026](0026-transactions-taken-back-call-by-call.md) |
| Date | 2026-12-29 |
| Source | Founding brief, 29 December 2026 (held by the owner) |

## Context

Kernel verbs are asynchronous, and one user action may need several of them.
Overlapping edits, or an action that stops halfway, would leave a document nobody asked for.
Previews call the same verbs while the pointer moves.

## Decision

- **D1.** Every edit runs on one asynchronous queue, one at a time.
- **D2.** Each user action is one transaction. It may hold several kernel steps and application changes, which undo and redo together.
- **D3.** If any step is refused, the steps before it are undone and the message is shown.
- **D4.** Of the waiting previews, only the newest runs, and never beside a commit.

## Consequences

- All tools share one way to change a document, and edits cannot interleave.
- A transaction stores functions, not data, so it cannot be replayed, saved or sent (COLLAB-2).
- The target is read before the edit is queued, so an edit issued right after New can land in the discarded document (ARCH-7).
- When a typed correction is refused partway, the corrected edit can be lost (BUG-5, ARCH-23).
- Kernel verbs finish without yielding, so the queue's rules are never really exercised (ARCH-11).
- The display is updated inside the queue, so a display error can fail a committed edit (ARCH-5).
- Autosave and Save read the document outside the queue (DATA-16).

## Rejected alternatives

The brief records no alternatives.
The rule excludes these, and the reasons are inferred.

- **Run verbs as events arrive.** Edits and previews could overlap.
- **One undo step per kernel verb.** Undo would stop at states the user never saw.

## In the code

- `src/app.js`: `enqueue`, `requestPreview`, `Tx`, `transact`, `undoAction` and `redoAction`. All 18 functions of `ops` commit through `transact`.
- Since D001-7, an error of the display no longer fails an edit ([ADR-0029](0029-drawing-never-undoes-an-edit.md)).
- `tests/scenarios/history.spec.mjs` undoes and redoes every step, and checks that a refused edit records nothing.
