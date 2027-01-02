# ADR-0018 One adapter holds every kernel call and exchanges only plain data

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-31 |
| Source | [D003](../designs/D003-kernel-boundary.md) decisions 1, 2, 3 and 6 and open question 1, accepted by the owner's answer "Build all of it" of 31 December 2026 |

## Context

The kernel makes all geometry ([ADR-0002](0002-the-kernel-makes-all-geometry.md)), and its whole interface is experimental until 2027-Q2 (KA-2).
Release 0.2.0 moved or removed 121 of its 598 exports (KC-2).
`app.js` calls it in 10 of its 14 sections (ARCH-6), reads only the message of a refusal, and drops which engine computed a Boolean (KA-7, KC-4).

## Decision

- **D1.** One part of the code, the *adapter*, imports the kernel packages, holds every kernel call and owns every kernel model.
- **D2.** It exchanges only plain data. No kernel model, type or exception leaves it.
- **D3.** Each kernel refusal and notice becomes a Plumbline code with its values as data. Several kernel codes may share one, and a test proves the table complete.
- **D4.** A Boolean reports which engine computed it, and a caller can refuse facets. A curved wall becomes facets only on request. Until that request can be made, facets come with a notice.
- **D5.** The adapter uses documented kernel entries only: no internal name and no deep import.

## Consequences

- A change in the kernel stops in one folder, and the core could run in a worker. A trial must prove that first (D003-5).
- No other code can use a kernel function until the adapter offers it.
- The code table must be kept: the 13 verbs in use refuse with 107 different codes, and a new one fails the upgrade until it is mapped.
- Kernel functions that would help but are internal stay out of reach, so some workarounds stay.

## Rejected alternatives

- **Kernel types above the adapter.** A kernel break would then spread.
- **One Plumbline code for each kernel code.** Kernel codes churn: 60 of 384 pairs of verb and code went in one release, and 88 came.
- **Dropping the engine, as today.** A round wall could become facets unannounced.
- **Internal entries.** The internal color setter broke undo (KA-5).

## In the code

- The core of the adapter, in `src/core/kernel/`: the kernel models by the id of their definition, the code table, and the results of an edit, its undo and its redo. Most of D1 and D2 is not yet built: `src/app.js` still calls verbs and queries on a model that it gets from the adapter (D003-7 to D003-9, Phase 1).
- D3 is built in part. The code table is there, and a verb that runs on a definition through `Tx.k` answers a refusal with its code. Verbs on a clone or a new model (Follow Me, parts of Explode and the Booleans, a shape drawn in its own group, a solid that a push makes apart) still give only a sentence, no refusal has the values of its operands, and notices are not passed on: not yet built (D003-7). `tests/contract.test.mjs` proves the table complete. Since kernel 0.2.1 it covers 14 verbs, with the same number of codes.
- Facets on request: not yet built (D015-6, Phase 3).
- `src/packages.ts` holds the kernel imports of the application, and `src/hosts/browser/runner-worker.js` that of the worker.
- The check that will hold D1, with the other layers ([ADR-0025](0025-layers-and-a-core-of-plain-data.md)): not yet built (D002-2).
