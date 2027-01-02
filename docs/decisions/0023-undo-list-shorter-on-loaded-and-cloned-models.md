# ADR-0023 The undo list holds at most 42 kernel steps on a loaded or cloned model

| | |
| --- | --- |
| Status | Superseded by [ADR-0027](0027-undo-by-kernel-history-then-stored-versions.md) |
| Date | 2026-12-31 |
| Source | [D001](../designs/D001-stabilization.md) decision 5, accepted by the owner's answer "Build all of it" of 31 December 2026 |

## Context

[ADR-0008](0008-application-undo-list-capped-at-48.md) lets the undo list hold 48 kernel steps on one model, because a clone or a loaded model keeps 50 in its own history (KA-15).
A refused transaction can run some kernel steps before the one that is refused.
They are taken back, but by then they have pushed the oldest steps out of the kernel's 50.
In the review, a refused transaction of five steps did this at the cap (ARCH-23).
Undoing everything then ended in a state that had never existed, because the last three undos did nothing.

## Decision

- **D1.** Before each action, the undo list holds at most 42 kernel steps on a model that was loaded or cloned.
- **D2.** For models that Plumbline creates empty, the 48 steps of ADR-0008 stay.
- **D3.** This rule holds until [D004](../designs/D004-command-model.md) replaces the undo list.

D1 replaces the limit in ADR-0008 D3 for loaded and cloned models.

## Consequences

- A refused transaction of up to 8 kernel steps on one model takes no earlier step with it. Today's operations need at most 3.
- Undo goes back 42 kernel steps, not 48, in a model that was opened or restored, and in a group made from existing geometry.
- The application has to know which models it created itself, because a model does not say how long its history is.
- An operation must not run one kernel step for each of many objects. Push/Pull therefore moves all the faces inside a ring in one step.

## Rejected alternatives

- **Keep 48.** Only two kernel steps are then left for a transaction that is refused.

## In the code

- No longer followed: since 0.1.2 clones and loaded models get a kernel history of 400 steps too (`createModels` in `src/core/kernel/models.ts`), so the shorter limit is gone.
- `tests/core/undo.test.mjs`: 48 edits in a group and in an opened model, and there a refused push and an edit refused after 8 kernel steps on a full undo list.
- `tests/contract/probes.mjs`: the probe `register row 8` holds the kernel's 50.
