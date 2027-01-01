# ADR-0029 A failure to draw never undoes an edit, and a start that failed is followed by a safe one

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | [D009](../designs/D009-errors-recovery.md) decisions 4 and 5, accepted by the owner's answer "Yes, go straight on" of 1 January 2027 |

## Context

Drawing can fail while the document itself is right.
In the review, an edit whose redraw failed was reported as failed, although it was kept and on the undo list (ARCH-5, API-20).
An opened file that could not be shown was stored when the user left the page, and then stopped every later start (SEC-2, DATA-20).
An error handler cannot catch a start that hangs or crashes the tab.

## Decision

- **D1.** When the view cannot draw a change, the edit, undo or redo stands and counts as done. Saving continues.
- **D2.** The view then rebuilds once what changed. Only if that fails too is the user told, with Undo, "Save a file" and Reload.
- **D3.** Opening a document is the exception. It is displayed before it replaces the open one, and a failure refuses it.
- **D4.** Each way a start can fail has a named state, which offers an action where one can help. No state writes or removes the stored model.
- **D5.** Before it restores the stored model, Plumbline writes a marker into the tab's session storage, and removes it when it is ready. If a start finds the marker, it opens nothing until the user chooses: try again, start without the stored model, or download it.

## Consequences

- A fault in drawing costs no work.
- A stored model that stops a start stops it once: the next start in that tab asks first.
- The document can hold an edit that the user cannot see until the view is repaired.
- The marker belongs to one tab, so a new tab tries the stored model again without asking. [D012](../designs/D012-storage.md) adds a mark for all tabs (D012-6).
- A reload in the middle of a start looks like a crash, so the user is asked then too.
- Every way to fail needs its own state and a test.

## Rejected alternatives

- **Roll the edit back.** A fault in drawing must not cost work.
- **A marker that all tabs share.** Another tab that is just starting would look like a failed start. D012 can add one because it has a lock.

## In the code

- D1: the view hears of an edit when it is over, and `tell` in `src/app.js` reports what a listener throws and goes on with the next. `show` and `syncView` leave out what cannot be drawn and report the error. `tests/core/targets.test.mjs` and `tests/scenarios/targets.spec.mjs` hold this.
- D2: not yet built (D009-7, Phase 1). Until then the first failure shows a notice that offers "Save a file" and advises a reload. It goes when a later drawing succeeds.
- D3: `refuseUnshown` in `src/app.js` displays a document before it replaces the open one, also one that the browser keeps. `replaceDocument` gets it as `fits`. `tests/scenarios/not-shown.spec.mjs` holds this.
- D4: `src/hosts/browser/boot.ts` shows `start.load-failed`, `start.unsupported`, `start.kernel-failed` and `start.failed`, and the page itself has the hint of `start.no-script`. `tests/scenarios/start.spec.mjs` and `build.spec.mjs` check them. `start.interrupted`: not yet built (D009-6).
- D5: not yet built (D009-6). Until then every visit to the plain address tries the stored model again, and starts empty beside one that cannot be shown. The address with `?empty` starts without it and leaves it in place.
