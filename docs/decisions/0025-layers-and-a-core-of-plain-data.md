# ADR-0025 One package in layers that our own check holds, with a core that exchanges plain data at one entry

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | [D002](../designs/D002-architecture.md) decisions 2, 3 and 4, accepted by the owner's answer "Yes, go straight on" of 1 January 2027 |

## Context

Almost all application code is in one module, `app.js`, which cannot load without a page (API-3).
In the review, 96% of references between its sections pointed to an earlier one, but nothing enforces that (ARCH-4).
Its document code calls the interface (ARCH-5), and twelve operations act on whichever group the user has open (COLLAB-4).
Tests, scripts and agents need the modeling code without a page.

## Decision

- **D1.** Plumbline is one package. Its `src/` tree has four groups: `base`, `core` (kernel adapter, document model, formats, commands, public API), `client` (session, view, tools, shell) and `hosts` (browser, Node).
- **D2.** `src/layers.json` lists the layers, lowest first, and the earlier layers and the packages that each may import. A layer is imported only through its `index.ts`. Client and hosts import no core layer except `core/api`.
- **D3.** Our own structure check holds D2 in CI. The same file holds a *baseline*: the violations still tolerated, each with the work item that removes it. It only shrinks.
- **D4.** Base and core use no feature of the page or of Node, and never three.js. A placement is 16 numbers. Time, new ids and other services come from a `Host` object, given to `createCore`.
- **D5.** The core has one entry, `core/api`. Commands, queries and events cross it as plain data that survives `structuredClone`, a deep copy. Every command and query returns a promise.
- **D6.** Importing a module only declares things. State lives in objects that a function creates, never in a module. The one exception is the switch in `base/schema` ([ADR-0024](0024-typescript-sources-and-a-two-stage-build.md) D3).
- **D7.** Each piece of state has one owner. A view hears of a change by subscribing to a small store of our own in `base`, never by being called.

[ADR-0018](0018-one-kernel-adapter-plain-data.md) stays in force.
It rules the boundary between kernel and core, and this record that between core and users.

## Consequences

- One core can serve the page, Node and tests. A worker needs a trial first (D003-5).
- In a trial the check refused all 14 seeded violations. The compiler alone let three of nine through.
- We maintain the check, the list, the store and our own vector math. Each new import between layers goes on the list.
- The client cannot reach into a model. Code that runs on each pointer move needs the read model of [D003](../designs/D003-kernel-boundary.md).
- Cores in one process still share the kernel's state.

## Rejected alternatives

- **A package for each layer.** Plumbline is one product with one release.
- **Compiler settings alone.** They miss some violations.
- **A lint plugin, or rules only after the move.** The design gives no reasons.
- **Calls on live objects.** They allow no worker and no safe copies.
- **A state library, or untyped page events.** Our store adds no dependency, and suits any interface library.

## In the code

- `src/layers.json`, and its check `build/check-structure.mjs`.
- `src/app.js` and `src/packages.ts` are free of the rules until D002-10.
- D7: session, view, status line and autosave follow the core by `onDocument` in `src/app.js`.
- Not yet built: `core/api` and the Node host (D002-5), the core without three.js (D002-6), the stores (D002-7), and the rest of the client and the browser host (D002-8 to D002-10).
- `tests/core/seam.test.mjs` holds that the sections of `src/app.js` that become the core call no later one. Three use three.js.
- `src/core/formats/` imports no package, and `tests/reader.test.mjs` runs it in Node.
- `tests/core/seam.mjs`: a `createCore()` for tests, which cuts its code out of `src/app.js`.
