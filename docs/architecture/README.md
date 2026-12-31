# Architecture as built

How Plumbline works today.
This is a living document: a change that makes a statement here untrue also changes the statement.

## Purpose and scope

It is for people and agents about to change the code, and it describes the code, not the plans.
The rules behind it are in the [decision records](../decisions/README.md), and the code that exists because of the kernel is in the [kernel workaround register](kernel-workarounds.md).
[Kernel requests](kernel-requests.md) lists what Plumbline asks of the kernel's project.
The code's "part", a kernel model with its colors, is close to the [glossary](../glossary.md)'s definition.

## Files

| File | Role |
| --- | --- |
| `index.html` | The page and all its styles. It loads `boot.js`. |
| `boot.js` | Loads `app.js`. When that fails, it shows a message with a Reload button in place of the drawing area. |
| `app.js` | The whole application: one module of about 2,800 lines. |
| `vendor.js`, `vendor.js.LEGAL.txt` | The bundle of the kernel, its STEP writer and three.js, and the license comments esbuild found. Built and committed. |
| `THIRD-PARTY-NOTICES.txt` | The name, version, license text and own notices of every package in the bundle. The page links to it. Built and committed. |
| `build/vendor-entry.js` | What goes into the bundle. |
| `build/vendor.mjs` | Makes the bundle and the notices. It fails, and writes nothing, when a package has no license text or a license that [D006](../designs/D006-release-delivery.md) does not allow. |
| `build/site.mjs` | Copies the deployed files into `dist/`, writes the build stamp into the page (release, commit and kernel version), and lists every served file with its hash in `dist/build.json`. |
| `build/serve.mjs` | Serves a folder to this computer only, with the headers, redirects and page for unknown addresses that the host applies. |
| `build/check-docs.mjs`, `build/doc-tables.mjs`, `build/docs-lib.mjs` | The documentation check, the generator of the tables that repeat other documents, and how both read Markdown. |
| `_headers`, `wrangler.toml` | Response headers and project settings for the host. |
| `_redirects`, `404.html`, `404.css` | Where earlier versions open, and the page for an unknown address. |
| `playwright.config.mjs`, `tests/scenarios/` | The browser tests and their settings: [Testing](testing.md). |
| `tests/defects/` | Twelve ways to break the application that the browser tests must notice, and their runner. |
| `tests/site.test.mjs`, `tests/serve.test.mjs`, `tests/hook.test.mjs`, `tests/count.test.mjs`, `tests/review-evidence.test.mjs` | Checks of `dist/`, the committed bundle and the license rule, of the local server, of how the tests use the test hook, of the number of browser tests, and of what is filed with the December 2026 review. Run in Node. |
| `tests/check-docs.test.mjs`, `tests/doc-tables.test.mjs` | Tests of the documentation check, with faults put into a copy of the documents, and of the generated tables. Run in Node. |
| `tests/contract.test.mjs`, `tests/contract/` | The kernel contract suite: the kernel behavior that `app.js` relies on, run in Node, with one probe for each entry of the [workaround register](kernel-workarounds.md). A kernel function that `app.js` uses and no case calls fails it. `tests/contract/uses.mjs` says which uses it cannot see. It is also the upgrade gate, described under [Build and deployment](#build-and-deployment). |
| `tests/kernel-requests.test.mjs`, `tests/kernel-requests/` | One runnable case for each [kernel request](kernel-requests.md). The test fails when the installed kernel closes a gap that the page calls open. |
| `tests/core/` | Node tests of the document, the units, undo and the operations. `seam.mjs` loads sections 1 to 5 and 13 of `app.js` without a page. |

## The fourteen sections of app.js

References mostly point to earlier sections; 35 of 969 point to later ones (ARCH, Appendix A).
Importing the module builds the renderer and attaches listeners, so it cannot load without a page.
Sections 1 to 5 and 13 can: the Node tests find them by the numbered banners and stand in for the four functions they call in later sections (`setStatus`, `clearPreview`, `syncView`, `activeTool`).
A section that is renamed, moved or given a new call to a later section needs a change in `tests/core/seam.mjs` too.

| Section | What it holds | Main functions |
| --- | --- | --- |
| 1 Small helpers | Constants, vectors, ids, the `state` object | `newId`, `Refusal` |
| 2 Units | Reading and writing lengths | `parseLength`, `formatLength` |
| 3 Document | The document, the edit context, the file shape | `Part`, `defOf`, `ctx`, `toLocal`, `serializeDoc`, `deserializeDoc` |
| 4 Edit queue, transactions, undo | The only write path | `enqueue`, `requestPreview`, `Tx`, `trimHistory`, `transact`, `undoAction`, `redoAction` |
| 5 Operations | The selection and the 18 document operations | `ops`, `isolate`, `groupFrom`, `drawShape`, `bake`, `followMeSolid` |
| 6 Display | Scene, buffers, overlays, redraw | `buildGeo`, `worldSnap`, `showPreviewFrame`, `clearPreview`, `syncView` |
| 7 Camera | View, rays, picking | `applyCamera`, `rayAt`, `project`, `pickWorld`, `setView` |
| 8 Inference | Snapping and its marker | `infer`, `edgesNear`, `isVisible`, `showSnap` |
| 9 Tools | 16 tool objects, status, group entry | `tools`, `setTool`, `setStatus`, `enterGroup`, `pickEntity` |
| 10 Input | Pointer, wheel, touch, keyboard | `evOf`, `pointerEnd`, `applyTyped` |
| 11 Interface | Toolbar, 24 commands, info panel, preferences | `commands`, `buildInterface`, `updatePanel` |
| 12 Files | Autosave, open, download, exports | `autosaveNow`, `openText`, `exportText` |
| 13 Sample building | The model shown on a first visit | `buildSample` |
| 14 Start | Start-up and the test hook | `replaceNow`, `start` |

## An edit, end to end

This is Push/Pull; the other modeling tools commit the same way.

1. The `pointerdown` handler makes a plain event with `evOf` and calls the active tool's `click`. The tool finds the face with `pickEntity` and stores the gesture.
2. On each `pointermove` the tool calls `infer`, draws overlays and calls `requestPreview`. The preview is a kernel dry run, drawn by `showPreviewFrame`. Only the newest waiting preview runs.
3. A second click, a drag release or a typed value calls the tool's `commit`, which calls `ops.push`.
4. `ops.push` reads the edit context with `ctx()`, before anything is queued, and calls `transact`.
5. `transact` cancels waiting previews and puts the work on the queue with `enqueue`.
6. On the queue, `Tx.k` runs each kernel verb, records which model it touched and carries face colors along. `Tx.app` runs application changes and stores their inverse.
7. If all steps succeed, the transaction joins `history.undo`, the redo list is emptied, and `trimHistory` drops the oldest transactions beyond the limits, never the newest. The status line says so when the list got shorter.
8. If a step is refused, `Tx.undo` takes back the earlier steps, the status line shows the message, and the operation resolves to `null`.
9. Either way, `clearPreview` and `syncView` run. `syncView` rebuilds the display of the root and of every placed definition, drops selected ids that no longer exist, updates the panel, and schedules an autosave 300 ms later.

Undo and redo run on the same queue: they walk a transaction's steps with the kernel's `undo` and `redo` or the stored functions, then call `syncView`.
If the kernel answers `false`, the steps already walked are walked back, `forgetHistory` clears both lists, and the status line says so.

A typed correction, `replaceLast`, takes the place of the newest transaction.
That one is undone first, and `Tx.restore` brings it back if the correction is refused or changes nothing.
A kernel step ends a model's redo for good, even if it is taken back.
So if the correction ran one before it was refused, the replaced operation runs again, and what it makes gets new ids.
For the same reason, any edit refused after a kernel step empties the redo list, and the status line says so.

The limits are 48 transactions and 48 kernel steps on one model, or 42 on a clone or a loaded model ([ADR-0023](../decisions/0023-undo-list-shorter-on-loaded-and-cloned-models.md)).

## State

All state is global to the module, and whoever changes it must call the refresh functions (ARCH-16).

| State | Holds | Changed by |
| --- | --- | --- |
| `doc` | The root part, a map of definitions, a flat list of instances | `ops` and their helpers, inside transactions; `replaceNow` at start |
| `Part` | A kernel model, its face colors, and `geo`, the display buffers | `Tx`, `ops.explode`; `syncView` for `geo` |
| `history` | Undo and redo lists of transactions | Section 4; `replaceNow` |
| `chain`, `previewToken` | The end of the queue; the newest preview or commit | Section 4 |
| `state` | Units, tool, edited group, axis locks, paint, typed text | Sections 5, 6, 9 to 12 and 14 |
| `selection` | Sets of face ids, edge ids and instances | Sections 5, 6, 9 to 11 and 14 |
| `cam` | Eye position and direction | Section 7 |
| `placements` | What is drawn, by instance id | `syncView` |
| `remembered`, `dwell` | Points kept for alignment | Section 8 |
| `pointer` | The press, camera drag and touches in progress | Section 10 |
| Fields on tools | The gesture in progress and the last operation | Each tool |
| `BUILD` | The build that the page names, or null in a development copy. `serializeDoc` puts it into each saved document. | Nothing: it is read from the page at the start |
| `localStorage` | `plumbline.autosave.v1` (the document) and `plumbline.prefs` (units, theme) | `autosaveNow`; `savePrefs` |

Selection holds bare ids: they mean something only together with the edit context (ARCH-7).

## The test hook window.plumbline

Section 14 puts two sets of members on `window.plumbline`.
The test hook has 13 members, which hand out copies only: [Testing](testing.md) lists them.
Its `problems()` sets `afterEdit`, which section 4 then calls after every transaction, undo and redo.
The older 26 are for the console, and no test uses them.
They include the live document, `state`, `history`, `ops`, `tools`, `commands` and the whole kernel as `K`, so writing through them can bypass undo (ARCH-17).
Neither set is a public interface, and neither has a version (API-4).

`?empty` starts with a blank model and `?sample` with the sample.
Otherwise `start` restores the autosave, or builds the sample when there is none or it cannot be read.

## Build and deployment

| Command | What it does |
| --- | --- |
| `npm run build` | Runs `build/vendor.mjs`: bundles `build/vendor-entry.js` into `vendor.js` with esbuild, and writes `THIRD-PARTY-NOTICES.txt` |
| `npm run build:site` | Runs the build, then `build/site.mjs` |
| `npm run serve` | Runs `npm run build:site`, then `build/serve.mjs` on `dist/`, on port 8080. With `-- .` it serves the source files |
| `npm run check:docs` | Checks the documents against the [documentation standard](../standards/documentation.md) |
| `npm run update:docs` | Runs `build/doc-tables.mjs`: rewrites the tables of the designs index, the records index, the roadmap and the coverage page |
| `npm test` | Runs every `*.test.mjs` file under `tests/` in Node (`dist/`, the license rule, the documentation check, the use of the test hook, the files of the review, the kernel contract, the kernel requests, the document and the operations), then the browser tests in headless Chromium |
| `npm run test:defects` | Runs the browser tests named for each of the twelve broken copies |
| `npm run contract:update` | Runs `tests/contract/update.mjs`: stores the names and refusal codes of the installed kernel |

`app.js` is deployed as written.
The bundle is committed, and `tests/site.test.mjs` fails when it differs from what the build makes.
The host builds each push with `npm run build:site` and serves `dist/` ([ADR-0012](../decisions/0012-static-hosting-with-a-content-security-policy.md)).
The branch `release` is the live site, `v0` is the original version, and every other branch gets a preview address ([ADR-0013](../decisions/0013-each-version-has-its-own-address.md)).
`.github/workflows/ci.yml` runs the build, the documentation check and the tests on every pull request and on `main`.
Its last job, `gate`, passes only if all the others did.
The job `node` holds the gate for kernel upgrades ([ADR-0019](../decisions/0019-take-every-kernel-release.md)), which compares three things:

- **Versions.** `package.json`, `package-lock.json`, the installed packages and `THIRD-PARTY-NOTICES.txt` name one exact version for all kernel packages. The notices stand for `vendor.js`, which the same build writes and which names no version.
- **Names.** Every export of the kernel packages, and the members Plumbline reaches through them, equal the list in `tests/contract/stored-names.mjs`. The test says of each name that went whether Plumbline uses it, and names an entry of a package that cannot be loaded.
- **Refusal codes.** The codes of each verb in use equal those in `tests/contract/stored-codes.mjs`.

`.github/rulesets/` holds the two rules that have been in force since 31 December 2026: `main.json` lets nothing into `main` without a pull request and a passed `gate`, and `v0.json` locks the branch `v0`. A changed file changes nothing by itself: the owner imports it under Settings, Rules, Rulesets.

## Where this is going

[D000 Overview](../designs/D000-overview.md) proposes the target architecture and the order of work.
[D002 Code architecture](../designs/D002-architecture.md) proposes the module structure that replaces this one.
