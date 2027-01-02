# ADR-0008 The application keeps its own undo list, capped at 48 steps

| | |
| --- | --- |
| Status | Superseded by [ADR-0027](0027-undo-by-kernel-history-then-stored-versions.md) |
| Date | 2026-12-29 |
| Source | Founding brief, 29 December 2026 (held by the owner) |

## Context

Each group definition is a kernel model of its own.
At kernel 0.2.0, clones and loaded models have separate histories, so no kernel history covers the whole document.
A clone or a loaded model keeps 50 steps.
Changes such as moving a group or painting a face are not kernel steps at all.

## Decision

- **D1.** Plumbline keeps its own undo and redo lists of transactions. Each transaction records which model each kernel step touched.
- **D2.** The undo list holds at most 48 transactions, which stays inside the kernel's 50.
- **D3.** Older transactions are also dropped when the list holds more than 48 kernel steps on one model.

## Consequences

- One undo takes back one user action, across models. "New" and "Open" can be undone.
- 48 is a maximum: an offset costs two kernel steps, so 40 offsets left 24 undoable (UX-15).
- One action with more than 48 kernel steps on one model empties the list (BUG-24, API-7).
- Undo ignores the kernel's answer, so a mismatch goes unnoticed (ARCH-10, ARCH-23).
- Undo is lost on reload (DATA-11), and "New" and "Open" keep the whole previous document in memory (PERF-13).

[D004](../designs/D004-command-model.md) proposes to replace this rule.

## Rejected alternatives

The brief gives the reason for the first.
The second is inferred.

- **The kernel's history alone.** Clones and loaded models do not share one.
- **An unlimited list.** It would outrun the kernel's own history.

## In the code

- `src/app.js`: `history`, `UNDO_CAP`, `Tx.undo`, `Tx.redo`, `trimHistory`, `undoAction` and `redoAction`. `createModels` in `src/core/kernel/models.ts` gives each model that is edited a kernel history of 400 steps, and `undoable` allows 144 of them, not 48 as in D3.
- Since D001-5, `trimHistory` keeps the newest transaction whatever it costs, and a `false` from the kernel's `undo` or `redo` clears both lists (`forgetHistory`).
- `tests/core/undo.test.mjs` walks through full undo lists, and checks that the newest transaction stays.
- `tests/scenarios/history.spec.mjs` checks the cap and 48 undos, and `undo-integrity.spec.mjs` beside it what refusals leave behind.
