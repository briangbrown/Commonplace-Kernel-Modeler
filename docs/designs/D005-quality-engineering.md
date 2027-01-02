# D005 Quality engineering: tests, types, lint and CI

| | |
| --- | --- |
| Status | Accepted |
| Area | Foundations |
| Phase | 0 to 1 |
| Depends on | D001, D002, D003, D006, D010, D027 |
| Addresses | 2026-12 review: OPS-1, OPS-2, A11Y-27, DOCS-11, KC-9, OPS-3, OPS-8, OPS-9, OPS-10, OPS-11, OPS-17, SEC-6, ARCH-14, ARCH-18, IO-16 |
| Tracking issue | [#10](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/10) |

## Summary

Nothing reaches `main` without passing one required check, the *gate*, which runs on every pull request.
The acceptance suite becomes honest first: it fails on page errors, on missing checks, and on each of the twelve broken copies the review slipped past it.
Those copies stay, as a test of the tests.
Around it come Node tests, random edits, picture checks, Firefox and WebKit, a formatter, a linter and a type check.
Tests reach the application through a named test hook, so the restructuring of Phase 1 does not break them.

## Problem

- **Nothing guards `main`.** There is no workflow and no branch rule, and the site build passes with a syntax error in `app.js` (OPS-1, SEC-6).
- **The suite checks less than it runs.** It runs 85% of code lines, yet twelve copies with one behavior broken passed 99 of 99, one with a blank canvas (OPS-2, OPS-17).
- **It passes while broken.** Page errors, an empty selection and a shrunken count of checks exit 0 (OPS-3).
- **It is fragile.** It has 8 fixed waits, one window size, one browser and an undeclared test tool (OPS-10, OPS-11, DOCS-11, A11Y-27, KC-9).
- **It leans on internals.** It reads `plumbline.doc` 29 times, so moving code breaks tests.
- **Every check costs a browser.** No test runs in Node (OPS-8), and there is no formatter, linter or type check (OPS-9).

## Goals

1. `main` changes only through a pull request on which the gate passed.
2. Each seeded defect fails the suite on every pull request.
3. No test reads an internal object or waits a fixed time.
4. The core's logic is tested in Node in seconds, including random edits with undo.
5. The core set of scenarios runs in Chromium, Firefox and WebKit.

## Non-goals

- Deployment, tags, the `release` branch and the smoke test: [D006](D006-release-delivery.md).
- The contents of other designs' checks: structure ([D002](D002-architecture.md)), kernel contract ([D003](D003-kernel-boundary.md)), budgets ([D007](D007-performance.md)), hostile files ([D008](D008-security-privacy.md)), file fixtures ([D011](D011-file-format.md)), the look ([D024](D024-visual-design-rendering.md)), accessibility ([D025](D025-accessibility-i18n.md)), documents ([D027](D027-documentation-system.md)).
- Bit-identical results across engines (KC-9): collaboration exchanges state, not replays ([D033](D033-realtime-collaboration.md)).
- Tests on real devices in CI.

## Design

### What stays the same

The suite drives the real interface under the production headers, and keeps all 99 checks.

### Test layers

**Decision: six layers and two runners: Node's built-in test runner, and Playwright's for anything that needs a page.**

| Layer | Proves | Runs in | Owned by |
| --- | --- | --- | --- |
| Static | Format, lint, types, structure, documents | No runtime | D005, D002, D027 |
| Node tests | Units, documents, files, transactions, exports | Node | The owning design |
| Kernel contract | What Plumbline relies on in the kernel | Node, and a page | D003 |
| Random edits | Any edit sequence stays valid and undoes exactly | Node | D005, D010 |
| Scenarios | A task works through the real interface | Browser | The owning design |
| Pictures | The model is drawn as agreed | Browser | D005, D024 |

Node tests reach today's code through a *seam*: one function that returns the core.
In Phase 0 it loads sections 1 to 5 and 13 of `app.js` with the page stubbed, as the review did (ARCH report, Strengths).
From D002-5 it is `createCore(host)`, and the tests stay.

### An honest suite

**Decision: the suite fails whenever its result cannot be trusted.**

- It fails on a page error, a selection that matches nothing, and a count of checks that differs from the stored count (OPS-3).
- It gains a check for each row of OPS-2, rollback and file output first, and for a blank canvas (OPS-17).
- Exports are read back and compared by solid count, bounds and volume: STEP through the kernel's `readStep`, STL by parsing it (IO-16).
  The sample's STEP file reads back as nine closed solids (measured).
- Each fixed wait becomes a condition on `idle()`, which D005-1 extends to drawing, autosave and the snap timer, and a click whose target is off the canvas fails by name (OPS-11).
- Playwright becomes an exactly pinned development dependency, and Node is pinned to one version of the 22 line, which the hosting service also builds with (OPS-10, OPS-16).

### The test hook

**Decision: browser tests use only the members below, added to `window.plumbline` in Phase 0; D002-10 removes its other members.**

```ts
// Every value is a copy: no live object, no kernel, no three.js.
interface TestHook {
  ready: Promise<void>
  idle(): Promise<void>            // queue empty, view drawn, no save or snap timer pending
  drawn(): Promise<void>           // no document being opened, queue empty and view drawn; the two timers may still run
  read(): DocumentSnapshot         // per definition: counts, volume, bounds; per instance: definition, matrix, name
  session(): SessionSnapshot       // tool, edit context, selection, units, undo depth, save state, status text;
                                   // from D020-1 the camera
  screenOf(point: Vec3): { x: number; y: number; onCanvas: boolean }
  run(name: string, args: unknown): Promise<Result<unknown>>   // an operation today, a command from D004
  open(file: string | Uint8Array): Promise<Result<void>>
  save(): Promise<string | Uint8Array>                   // text until D011-8, then the archive's bytes
  export(format: string): Promise<string | Uint8Array>   // "step", "stl", "pdf" or "png"; later a row of D028's table
  view(name: string): void         // a named view, or "fit"
  stats(): ViewStats               // counts for the benchmark: added by D007-2
  problems(): string[]             // from validate and, after D010-1, its invariant checker, run after each transaction;
                                   // checking starts at the first call, so users pay nothing
  errors(): string[]               // uncaught errors since the page started
}
```

A scenario acts through pointer and keyboard.
`run` is for setup; any other use puts "direct" in the scenario's title (DOCS-11).
The suite fails a scenario that leaves any entry in `problems()` or `errors()`.

### Proving the suite catches breakage

**Decision: the review's twelve broken copies become *seeded defects*, kept as data and run on every pull request.**

```ts
interface SeededDefect {
  id: string          // "undo-throws"; never reused
  title: string       // the behavior it breaks
  finding: string     // "OPS-2"
  file: string        // the source file it changes
  find: string        // must occur exactly once, or the job fails as stale
  replace: string
  caughtBy: string[]  // the checks that must fail
}
```

The job builds a scratch copy with each defect.
A pull request runs its `caughtBy` checks, and the nightly run the whole suite.
A defect that passes, or whose text no longer matches, fails the job.
Coverage is reported per layer and never gated: 85% of lines hid all twelve.

### Random edits

**Decision: our own seeded generator builds edit sequences as plain data, in Node.**

After each step `validate` must report nothing, and a refused step must change nothing.
At the end the test undoes every step, redoes, saves and reloads, comparing counts, volumes, bounds and paint, never ids (KC-14).
Until D004-10 takes Undo from stored records, one difference is left out: a loose line that ended inside a hole ([ADR-0047](../decisions/0047-undo-follows-stored-changes.md)).
A sequence is shorter than the undo cap.
Twenty stored seeds run on every pull request, and new seeds run nightly.
A failing sequence is shrunk by removing steps, then committed.

### Pictures

**Decision: pixel properties in every engine, and reference pictures in Chromium only, made and compared on CI's software renderer.**

- **Pixel properties** need no reference: the canvas is not uniform, and named points show the face, edge, shadow and background colors.
- **Reference pictures** use one window size and scale, and fail when over 0.1% of pixels differ.
- **References are made only by a CI job.** The author commits them to `tests/pictures/` with the change of look, and the reviewer sees old and new.

Measured for this design ([measurements](../reviews/2026-12/measurements.md)): three browser launches gave byte-identical pictures of two views of the sample.
Not verified: another processor or a hosted runner.
D024 extends the first eight.

### Browsers

**Decision: three engines, in Playwright's builds, from Phase 0.**

| Engine | Every pull request | Nightly |
| --- | --- | --- |
| Chromium | Everything | Everything |
| Firefox, WebKit (from D005-8) | The core set, pixel properties | The whole suite, the contract cases in a page |

The *core set* is one scenario per tool, plus keyboard, wheel, focus, save, open and restore (A11Y-27), also run at 1024 by 700.
A failure is fixed, or becomes a limitation (D027-5) whose test is marked as expected to fail.

`tests/scenarios/contract.spec.mjs` runs the contract cases of D003-1 in a page.
Playwright's WebKit is not Safari, so the release runbook (D006-5) needs a hand check in Safari.

### Format, lint and types

**Decision: one tool, Biome, formats and lints; the compiler checks types, loosely in `app.js` and strictly in D002's layers.**

- **Formatter and linter.** Biome parses TypeScript itself, so no rule reads types (ECO-6). Line width is 120, cognitive complexity at most 15, and every enabled rule is an error.
- **Project rules** are pattern files: no fixed wait in a test, and D008-1's rule against markup built from data (a trial found all 4 cases).
- **Today's code** has 3 errors, 16 warnings and 24 functions over the limit (measured). D005-3 fixes the first two and lists the 24 as exceptions that may only shrink. D002-1 formats `app.js`.
- **Types in Phase 0.** Compiler 7.x checks `app.js` without `strict`: 45 errors today, against 838 with it (measured for D002). D005-3 clears the 45, kernel calls first, and requires zero.
- **Hand-over.** Code leaves the loose check as D002 moves it into a strict layer, `app.js` last (D002-10). The check ends once the tests and `build/` are strict (D005-10).

### CI and the rules on `main`

**Decision: one workflow whose last job, `gate`, is the only check the ruleset requires.**

```mermaid
flowchart LR
    pr[Pull request] --> static[static]
    pr --> node[node]
    pr --> build[build]
    build --> browser[browser]
    build --> engines[engines]
    build --> defects[defects]
    static --> gate{gate}
    node --> gate
    browser --> gate
    engines --> gate
    defects --> gate
    gate --> main[main]
    main --> nightly[Nightly run: reports only]
```

| Job | Runs |
| --- | --- |
| `static` | Format, lint, types; structure check (D002-2); documentation check (D027-1) |
| `node` | Node tests, stored seeds, model library; contract suite and upgrade gate (D003); file fixtures (D011) |
| `build` | `npm run build:site`, its license check (D006-1) and the checks of its output (D006-4) |
| `browser` | Scenarios and pictures in Chromium; security cases (D008); accessibility checks (D025) |
| `engines`, `defects` | Firefox and WebKit; the seeded defects |

- The suite serves the repository root until D006-4 moves it to `dist/`.
- CI builds the branch's head commit, not a merge commit, and runs again on `main`, so D006's hash proof holds.
- **Ruleset:** `main` changes only by pull request, `gate` must pass on an up-to-date branch, and nobody may force-push, delete or bypass. No reviewer is required, as there is one maintainer (OPS-1).
- **Budget:** the gate finishes within 10 minutes, and work that breaks it moves to the nightly run. The suite took 60 to 94 s in the review (OPS report). Not verified: any hosted runner.
- **Scheduled runs** add new seeds, D008's fuzzing and D007's benchmark nightly, and D003-10's early warning weekly. A failure updates an issue and blocks nothing.

### Test data

| Data | Home | Rule |
| --- | --- | --- |
| Model library | `tests/models/` | Saved documents, each with a record of counts, volume and bounds that may improve, never regress. |
| Stored sequences | `tests/sequences/` | Shrunk failures of random edits, kept for good. |
| Recorded input | `tests/recordings/` | Pointer, wheel and key events, replayed at their recorded times (D001-8). |
| File fixtures | D011 | Every file a release wrote, opened on each pull request. |
| Reference models | D007 | Generated from a seed, never committed. |

D001-2 adds the helper that opens a second tab on the same storage.

### Flaky tests

**Decision: the gate never retries a test.**

A test that fails with no cause in the change is listed in `tests/quarantine.json` with an issue, and then runs only nightly.
`static` fails on a sixth entry or an entry without an issue.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Node's runner for headless tests, Playwright's for the page | Node 22 runs typed sources as written (measured). Engines, traces and picture comparison come built in. | A runner with its own bundler. Today's script. |
| 2 | Seeded defects are required; coverage is only reported | They measure what the suite detects (OPS-2). | A coverage threshold. A mutation tool over all code. |
| 3 | One required check, `gate`; no reviewer; no bypass | A new job needs no ruleset change. | Every job listed. A required reviewer. Owner bypass. |
| 4 | Reference pictures in one engine, made by CI | Software rendering repeated exactly (measured). | A set per engine. References from a developer's machine. |
| 5 | One tool lints and formats without reading types | It parses TypeScript with no compiler (measured). | A linter whose TypeScript support needs the 6.0 compiler (ECO-6). |
| 6 | A loose type check now, strict by layer | It guards kernel calls today (OPS-9). | Strict now: 838 errors in code about to move. |
| 7 | Our own seeded generator | A failing sequence replays with no library. | A property-testing library. |
| 8 | No retries; a capped quarantine | A retry hides a race (OPS-11). | Automatic retries. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. The `node` job runs D011's fixtures. |
| Performance | None. |
| Security and privacy | The gate has a read-only token and no secret. Jobs that may write run no package. Actions are pinned by commit. |
| Accessibility | Keyboard and focus are tested in three engines. |
| Help and documentation | A testing page, `docs/architecture/testing.md`: commands, flags, the hook, direct scenarios, adding a check (DOCS-11). |
| Tests | This design. |
| Kernel | `loadKernel` in Node, `validate`, the query `massProperties` and the STEP package's `readStep`: experimental, stable by 2027-Q2. Largest cases verified: 118 random edits undone (BUG report), and nine solids read back from STEP (this design). Without `validate`, random edits compare counts and volumes only; without `readStep`, STEP checks count entities in the text. |

## Risks

| Risk | Response |
| --- | --- |
| Pictures differ between runner processors. | References are made on the runner. If they still vary, only pixel properties gate. |
| Seeded defects go stale as Phase 1 moves code. | A stale one fails, so the move's pull request updates it. |
| Phase 0's seam breaks when `app.js` changes. | It finds sections by their banners, fails loudly, and ends at D002-5. |

## Work items

D005-1 precedes every D001 fix.

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D005-1 | An honest suite that gates `main`: pinned tools, failure rules, a check per seeded defect, no fixed waits, workflow, ruleset | 0 | L | None | A clean clone passes `npm ci`, the browser install and `npm test`, a page error and each of the twelve seeded defects fail the suite, and `main` refuses a push and a pull request whose `gate` failed. |
| D005-2 | The test hook, the suite on Playwright's runner, the testing page | 0 | M | D005-1 | No test uses `window.plumbline` outside the hook, a failing scenario leaves a trace and a screenshot, and the core set passes at 1024 by 700. |
| D005-3 | Format, lint and the loose type check, required at zero | 0 | M | D005-1 | `static` passes on `main`, and fails on a seeded lint error, an unformatted new file and a seeded type error. |
| D005-4 | Node tests of today's document and operations code, behind the seam | 0 | M | D005-1 | With no browser, tests cover the ARCH report's five volumes, undo to the cap, a save-and-load round trip, generated length inputs, and rollback of an edit refused at its second and third step. |
| D005-5 | Random edits in Node, stored sequences, the nightly workflow, the quarantine list | 0 | M | D005-3, D005-4 | Twenty stored seeds pass on every pull request, a seeded rollback defect is found, shrunk and reported with its seed, and a sixth quarantined test fails `static`. |
| D005-6 | Seeded defects as a permanent job | 0 | S | D005-2, D005-5 | Each of the twelve fails the checks named for it, and a defect whose text no longer matches fails the job. |
| D005-7 | Pictures: colors at named points, then eight reference pictures made in CI | 0 | M | D005-2 | A wrong face color and a missing shadow each fail, and two CI runs of one commit agree. |
| D005-8 | Firefox and WebKit: the core set at the gate; the whole suite and the contract cases nightly | 0 | M | D005-2, D005-5, D003-1, D006-2, D027-5 | The core set runs in three engines on every pull request, each failure is fixed or a listed limitation, and D006-2's statement names all three. |
| D005-9 | Model library with records, the coverage report | 1 | M | D005-4 | A record that worsens fails `node`, and each run reports coverage by file. |
| D005-10 | Tests follow the layers: none reaches past `core/api`, and D010's checker judges every transaction | 1 | M | D002-5, D010-1, D005-5 | Node tests and random edits reach the core only through `core/api`, the checker runs after every transaction of both, and the tests and `build/` are strictly typed. |

## Open questions

The owner accepted both recommendations on 31 December 2026.

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | May the owner bypass the gate in an emergency? | No bypass. Owner bypass. | No bypass: the gate takes minutes. |
| 2 | Do Firefox and WebKit block a merge from the start? | Block, with expected-failure marks. Report only. | Block: optional reports go unread. |

## Changes after acceptance

| Date | Change | Agreed |
| --- | --- | --- |
| 2026-12-31 | The test hook gains `drawn()`. Waiting for the snap timer on every pointer step would make Plumbline remember each point the test passes, which changes what snaps next. | A correction found while building D005-1. |
| 2026-12-31 | The seeded defects, their runner and their job on every pull request come with D005-1, so that anyone can repeat its proof. D005-6 moves them to Playwright's runner and adds the nightly run of the whole suite. | A correction found while building D005-1. |
| 2026-12-31 | STL is also compared by its corners. The seeded defect `stl-ignores-placement` leaves the volume and bounds of plain boxes unchanged. | A correction found while building D005-1. |
| 2026-12-31 | The seeded defects move to Playwright's runner with D005-2, which removes the script they used. Each names the titles of the tests that must fail. D005-6 keeps the nightly run of the whole suite. | A correction found while building D005-2. |
| 2026-12-31 | The test hook's `export` also takes "png". | D021-1 adds the picture. |
| 2026-12-31 | The tests and `build/` start in the loose type check with `app.js`: made strict, they have about 1,150 errors, 85% of them parameters without a type (measured). D005-10 makes them strict, so the loose check stays until then and does not end with `app.js`. | A correction found while building D005-3. |
| 2026-12-31 | The loose check reports each of the 162 calls in `app.js` on `K`, a query or a model when its function is renamed (measured). It does not check a value that is handed over without a type, nor three.js and Node's modules, whose type declarations are not installed. | A correction found while building D005-3. |
| 2026-12-31 | Four recommended lint rules are off, for the reasons given in `biome.jsonc`. They account for 7 of the 16 warnings. The list of functions over the complexity limit has 24 in `app.js` and 6 in `build/` and `tests/`. A comment that hides a finding fails the check. | A correction found while building D005-3. |
| 2026-12-31 | A stored sequence whose repair belongs to another work item names it in `known`, and must fail as it did until then. Without that it could not be committed before its repair. | A correction found while building D005-5. |
| 2026-12-31 | After undo and redo, random edits leave out one difference: a line that hung into an opening leaves the opening's outline and counts as a wire, which also moves the last digits of the volume. The kernel does that, and a kernel request holds it. | A correction found while building D005-5. |
| 2026-12-31 | An entry in the quarantine also fails `static` when it does not name exactly one existing test. A failed test of the quarantine is told in the issue of the nightly run. | A correction found while building D005-5. |
| 2027-01-01 | D002-1 formats `app.css` too. D008-1 made that file from the styles of `index.html` and left every line as it was. | A detail settled while building D008-1. |
| 2027-01-01 | Two seeded defects join the first twelve: white back faces and lost shadows. | A correction found while building D005-7. |
| 2027-01-01 | The workflow Pictures draws the references. Somebody starts it on the branch that changes the look, and it commits the pictures that changed. GitHub starts no checks for that commit, so the author has to look at the pictures and push before the change can be merged. | The owner, 1 January 2027: "A GitHub workflow". |
| 2027-01-01 | Not only scheduled runs may write: `move` of the release (D006-5) and `save` of the workflow Pictures may too. Each such job runs no package and no test, and `tests/workflows.test.mjs` names them. | The owner's answers of 31 December 2026 and 1 January 2027. |
| 2027-01-01 | The core set also holds the colors at named points and a start whose styles arrive late. So one tag names all that Firefox and WebKit run on every pull request, and Chromium runs these at 1024 by 700 too. | A correction found while building D005-8. |
| 2027-01-01 | Firefox runs with a window on a virtual screen: without a graphics card its headless mode has no WebGL 2 (measured). | A correction found while building D005-8. |
| 2027-01-01 | A test is left out in an engine, not marked as expected to fail, in two cases: the test tool cannot send its input, which are drags and several fingers outside Chromium, or its picture belongs to one engine. `tests/scenarios/engines.mjs` lists them. Where an engine behaves differently, a test expects that, as for [a busy tab that closes](../limitations/live/busy-tab-closes-without-asking.md). This departs from the answer to open question 2, "Block, with expected-failure marks", and from D2 of [ADR-0016](../decisions/0016-four-desktop-browsers.md), which asks for a test that expects each limitation. | Found while building D005-8. The owner has not confirmed it yet. |
| 2027-01-01 | Two open points under "Browsers" are settled: the contract cases run in a page, and the whole suite has run in Firefox and WebKit. | A correction found while building D005-8. |
| 2027-01-01 | Reference pictures are compared with a color threshold of 0.02. The runner's own, 0.2, let both a missing shadow and cream instead of white faces pass (measured). The job `browser` fails when a picture is missing or differs, and its artifact shows the difference. | A correction found while building D005-7. |
| 2027-01-01 | Five seeded defects join the fifteen, for what the review could not know: an edit that is never stored, New and Open without the previous copy, a tab that writes over what something else stored, a tab that does not say that it is not saved, and an erasing that leaves the model. Each loses a user's work or breaks a promise without a word. Undo and the strict reader get none: random edits and the Node tests cover them. | A correction found while building D005-6. |
| 2027-01-01 | The scratch copy holds the built site, because eleven tests read what the build writes. The nightly run also plays the suite on a copy without a defect, as a test that fails there proves nothing elsewhere. It fails when a test hangs until its own time is over. | A correction found while building D005-6. |
| 2027-01-01 | Each model of the library is also drawn anew from its edits, and that result is held against the same record. A saved document alone would not notice an operation that got worse. The record also holds the box of each placed copy, and the paint. | A detail settled while building D005-9. |
| 2027-01-01 | A record counts as better only by fewer defects or an open shape that became a solid. A change of the numbers of faces, edges or corners alone fails, because no rule can tell whether it is good. A command accepts it for one named model. | A detail settled while building D005-9. |
| 2027-01-01 | Coverage has a job of its own, `coverage`, which joins what the jobs `node` and `browser` noted. `gate` does not need it. It tells the Node tests from the browser tests, and not each layer of the table, because the layers of one runner share its processes. | A detail settled while building D005-9. |
| 2027-01-01 | The workflow Container makes the container for development when a pull request changes what is in it, and plays the core tests there. `gate` does not need it, because nothing that is deployed comes from the container. | The owner, 1 January 2027, about a container file: "so all the dependencies are installed correctly that you have been using and will need for future development". |
| 2027-01-02 | The difference that random edits leave out after undo and redo, a loose line that ended inside a hole of a face, ends with D004-10. Before, it had no end, because undo used the kernel's history first. D034-1 makes the steps, which hold that line as it was, and D004-10 takes undo from them. Until then the tests still need the exception. Three sentences under "Browsers" that other documents repeat are gone, to stay within the word limit. | The owner answered "Yes" to changing D000, D003, D004, D005 and D010 for the new undo. [ADR-0047](../decisions/0047-undo-follows-stored-changes.md). |
