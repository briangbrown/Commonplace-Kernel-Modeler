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
| `index.html` | The page, a copy of the [content security policy](#content-security-policy), and the icons of the tools, in a template that `app.js` copies them from. It loads the styles and the built `dist/assets/boot.*.js`, and has the other scripts of the start loaded beside it, which makes the [start](#the-start) shorter. |
| `app.css` | All styles of the page. |
| `src/hosts/browser/boot.ts` | The first script of the page. It loads `app.js` and calls its `start`. When either fails, it shows [why](#the-start), with a Reload button, in place of the drawing area. Without `app.css` it does not load the application, and shows the message alone. WebKit can run it before the styles are there, so it waits for them. It imports nothing else, so it still runs when a file is missing. |
| `src/app.js` | The application: one module of about 7,000 lines. |
| `src/core/kernel/` | The [kernel adapter](#the-kernel-adapter): the kernel model of each definition, and Plumbline's codes for what the kernel refuses. |
| `src/base/refusal.ts` | The types of what an edit answers: a value or a refusal, and notices. |
| `src/core/formats/` | The strict reader of [D011](../designs/D011-file-format.md): every document from a file or from storage comes through `read(source, options)` in `read.js`. `version-1.js` holds the shape and rules of a file, `records.js` the limits of its numbers, and `messages.js` the words for each refusal. It uses no page and imports no package, so it runs the same in Node and in a browser. |
| `src/client/session/` | The [session](#state): the active tool, the group being edited and what is selected. It follows the core by its [events](#the-two-events-of-the-core), and uses no page. |
| `src/hosts/browser/runner.js`, `runner-worker.js` | The runner of [D008](../designs/D008-security-privacy.md#the-runner). `runner.js` starts the worker `runner-worker.js`, hands it the geometry of a document from outside, and ends it: [Documents from outside](#documents-from-outside). |
| `src/hosts/browser/update.ts` | Asks the site which build it has now: [Updates](#updates). |
| `src/packages.ts` | Everything that the application takes from npm, and `KERNEL_FLOOR`, the oldest kernel release that reads in full what this one saves. Each saved document asks for it in `requires.kernel`. |
| `src/base/schema/library.ts` | The schema library zod, with its code generation turned off, which the content security policy forbids. |
| `build/libraries.mjs`, `build/library-list.mjs` | The first stage of the [build](#from-the-sources-to-the-site): makes a file for each library, and the notices. The list says which packages are in which file. The build fails, and writes nothing, when a package has no license text or a license that [D006](../designs/D006-release-delivery.md) does not allow. |
| `build/site.mjs` | The second stage: makes the scripts of the application and the folder `dist/`, writes the build stamp into the page (release, commit and kernel version), and lists every served file with its hash in `dist/build.json`. |
| `build/names.mjs` | [Names](#names-and-caching) each script and style by its content, and finds a file by its name without the hash. |
| `build/bundle.mjs` | What both stages share: how a script is made, and how it finds the libraries. |
| `build/serve.mjs` | Serves a folder to this computer only, with the headers, redirects and page for unknown addresses that the host applies. For `npm run serve` it also builds the site, again after each edit. |
| `build/smoke.mjs` | The [smoke test](#releases): compares what an address serves with `dist/`, and starts the page in Chromium. It reads the host's rules with `build/serve.mjs`. |
| `build/release.mjs` | The [release check](#releases), and the move of the branch `release`. |
| `build/check-docs.mjs`, `build/doc-tables.mjs`, `build/docs-lib.mjs` | The documentation check, the generator of the tables that repeat other documents, and how both read Markdown. |
| `build/check-code.mjs`, `biome.jsonc`, `tsconfig.json`, `src/tsconfig.json` | The check of the code and its rules: [Format, lint and types](#format-lint-and-types). |
| `src/layers.json`, `build/check-structure.mjs` | The layers of `src/`, what each may import, and the violations still tolerated; and their check: [Layers](#layers). |
| `build/complexity.json`, `build/lint/` | The functions that are more complex than the limit, and the project's own lint rules. |
| `build/globals.d.ts` | Types for the check only: names that it cannot find by itself. |
| `.git-blame-ignore-revs` | Commits that changed only the format of the code, which GitHub leaves out when it tells who wrote a line. |
| `.devcontainer/` | The container for development, and the exact versions of its building blocks: [Working in a container](../runbooks/working-in-a-container.md). Nothing that is deployed comes from it. |
| `_headers`, `wrangler.toml` | Response headers and project settings for the host. |
| `.npmrc` | Keeps `npm ci` from running the packages' own install scripts, here, on GitHub and on the host. The build comes out the same without them. |
| `_redirects`, `404.html`, `404.css` | Where earlier versions open, and the page for an unknown address. |
| `playwright.config.mjs`, `tests/scenarios/` | The browser tests and their settings: [Testing](testing.md). |
| `tests/pictures/` | The reference pictures of the browser tests. Only CI makes them: [Pictures](testing.md#pictures). |
| `tests/defects/` | Ways to break the application that the browser tests must notice, and their runner. |
| `tests/site.test.mjs`, `tests/serve.test.mjs`, `tests/hook.test.mjs`, `tests/count.test.mjs`, `tests/privacy.test.mjs`, `tests/review-evidence.test.mjs` | Checks of `dist/`, of the build and its license rule, of the local server, of how the tests use the test hook, of the number of browser tests, of the promise on the privacy page, and of what is filed with the December 2026 review. Run in Node. |
| `tests/smoke.test.mjs`, `tests/release.test.mjs` | Tests of the smoke test, on a made-up site with one fault at a time, and of the release check and the move, on a made-up repository, and of what the release workflow and the rulesets must contain. Run in Node. |
| `tests/workflows.test.mjs` | Tests of all workflows: which job may write, that an action has one version, and that no text from outside becomes a command. Also of what the workflow Pictures saves, on a made-up repository. Run in Node. |
| `.github/dependabot.yml`, `tests/dependencies.test.mjs` | What GitHub's update bot opens pull requests for ([Adding and updating dependencies](../runbooks/updating-dependencies.md)). The test demands one exact version of each package, action and container image, npm's registry as the source of each package, the bot's groups and schedule, and that the bot stays within what the kernel accepts. Run in Node. |
| `tests/check-docs.test.mjs`, `tests/doc-tables.test.mjs` | Tests of the documentation check, with faults put into a copy of the documents, and of the generated tables. Run in Node. |
| `tests/check-code.test.mjs`, `tests/structure.test.mjs` | Tests of the check of the code, with faults put into a copy of it, and of the check of the layers, with one violation at a time in a made-up tree. Run in Node. |
| `tests/adapter.test.mjs` | Tests of the [kernel adapter](#the-kernel-adapter) without the application. Run in Node. |
| `tests/names.test.mjs`, `tests/runner.test.mjs`, `tests/defects.test.mjs` | Tests of how the build names files by their content, of the worker that tries documents, and of the seeded defects and their runner. Run in Node. |
| `tests/contract.test.mjs`, `tests/contract/` | The kernel contract suite: the kernel behavior that Plumbline relies on, run in Node on the installed packages, with one probe for each entry of the [workaround register](kernel-workarounds.md). It reads every script under `src/` that gets the kernel, or works on a model or a query of the adapter. A kernel function that one uses and no case calls fails it, and so does a script that gets the kernel in a way that it cannot read. `tests/contract/uses.mjs` says which uses it cannot see. It is also the upgrade gate, described under [Build and deployment](#build-and-deployment). |
| `tests/kernel-floor.test.mjs` | The part of the upgrade gate that guards saved files, with `floor.mjs` and `scenarios.mjs` in `tests/contract/`. Run in Node. |
| `tests/kernel-requests.test.mjs`, `tests/kernel-requests/` | One runnable case for each [kernel request](kernel-requests.md). The test fails when the installed kernel closes a gap that the page calls open. |
| `tests/core/` | Node tests of the document, the units, undo and the operations, and of the [limits](../limitations/README.md) that users meet. `seam.mjs` loads sections 1 to 5 and 13 of `app.js` without a page. |
| `tests/session.test.mjs` | Tests of what the session does when it hears the events of the core, here those of a made-up core. Run in Node. |
| `tests/models.test.mjs`, `tests/models/` | The [model library](testing.md#the-model-library): saved models, each with a record that may improve and never regress. Run in Node. |
| `build/coverage.mjs`, `tests/coverage.test.mjs` | The [coverage report](testing.md#coverage), and its test. |
| `tests/random.test.mjs`, `tests/random/`, `tests/sequences/` | [Random edits](testing.md#random-edits): sequences made from seeds and played in Node, and those that failed once. |
| `tests/quarantine.json`, `tests/quarantine.mjs`, `tests/run-node.mjs`, `tests/quarantine.test.mjs` | The list of unreliable tests, its check and its run, the run of the Node tests without them, and their test: [Quarantine](testing.md#quarantine). |
| `build/nightly-issue.mjs`, `tests/nightly-issue.test.mjs` | Tells of a failed [nightly run](testing.md#the-nightly-run) in one issue, and its test. |
| `tests/reader.test.mjs`, `tests/scenarios/reader.spec.mjs` | Checks of the strict reader, in Node and through Open and the restore at start. |
| `tests/fixtures/` | The files they read. `first-release.mjs` is the reader of the first release, which must open what is saved today. `tests/fixtures/v1/` is frozen: it holds files that a release wrote, with what each must show. Add one for a new release and for a new kernel, with the entry that `describe.mjs` prints for `manifest.json`, and one more for `reader.spec.mjs` in `tests/scenarios/count.json`. Never change one. `resaved-by-0.1.6.json` is what an older kernel made of one of them. `tests/fixtures/refused/` holds small files with one thing wrong each, and at least one for each code. A new rule of the reader needs a file there, or a case in `tests/reader.test.mjs`, which alters documents itself for the rules without a file. A new limit always needs a file, which must open when that limit is out of the way. |

## The fourteen sections of app.js

References mostly point to earlier sections: in the December 2026 review, 35 of 969 pointed to later ones (ARCH, Appendix A).
Importing the module builds the scene and attaches listeners, so it cannot load without a page.
Sections 1 to 5 and 13 can: they use no name of a later section and nothing of the session, and the Node tests find them by the numbered banners.
What the page does after an edit, it does when it hears an [event](#the-two-events-of-the-core).
A test fails when one of these sections calls a later one, or takes another name from the page than `tests/core/seam.test.mjs` lists.
A section that is renamed or moved needs a change in `tests/core/seam.mjs` too.

| Section | What it holds | Main functions |
| --- | --- | --- |
| 1 Small helpers | Constants, vectors, ids | `newId`, `Refusal` |
| 2 Units | Reading typed text, and writing lengths | `parseLength`, `parsePair`, `parseNumber`, `formatLength` |
| 3 Document | The document, the edit context, the file shape | `Part`, `emptyDocument`, `partFrom`, `defOf`, `contextIn`, `toLocal`, `isStretched`, `recordsOf`, `serializeDoc`, `readDoc` |
| 4 Edit queue, transactions, undo | The only write path | `enqueue`, `requestPreview`, `Tx`, `savedText`, `forgetRedo`, `trimHistory`, `targetsOf`, `refuseUnreadable`, `transact`, `undoAction`, `redoAction`, `onDocument`, `tell` |
| 5 Operations | The 19 document operations | `ops`, `isolate`, `groupFrom`, `drawShape`, `bake`, `solidsOf`, `closedFaces`, `pushFace`, `eraseMarks`, `previewPush`, `followMeSolid` |
| 6 Display | The session, the operations as the page asks for them, scene, buffers, overlays, redraw | `ctx`, `edit`, `show`, `refuseUnshown`, `makeRenderer`, `watchDensity`, `resize`, `buildGeo`, `worldSnap`, `updateSelectionOverlay`, `showPreviewFrame`, `clearPreview`, `syncView` |
| 7 Camera | View, rays, picking | `camBasis`, `applyCamera`, `rayAt`, `project`, `pickWorld`, `setView` |
| 8 Inference | Snapping and its marker | `infer`, `edgesNear`, `isVisible`, `showSnap` |
| 9 Tools | 16 tool objects, status, group entry | `tools`, `setTool`, `setStatus`, `placeStatus`, `resetTools`, `enterGroup`, `pickEntity` |
| 10 Input | Pointer, wheel, touch, keyboard | `evOf`, `pressOf`, `fingerDown`, `fingerUp`, `aimOf`, `withdrawPress`, `pressLost`, `typeKey`, `applyTyped` |
| 11 Interface | Toolbar, 26 commands, notice bar, info panel, preferences | `commands`, `showNotice`, `buildInterface`, `updatePanel`, `fillSlowRows`, `updateGroupList` |
| 12 Files | Autosave, erasing, open, updates, download, exports | `autosaveNow`, `readStored`, `writeStored`, `showSaving`, `readOutside`, `askToErase`, `restore`, `lookForUpdate`, `showUpdate`, `takeUpdate`, `openText`, `exportText`, `exportPicture` |
| 13 Sample building | The model shown on a first visit | `buildSample` |
| 14 Start | Start-up and the test hook | `replaceNow`, `newWriter`, `openApplication`, `start` |

## The start

`boot.ts` runs first, loads `app.js` and calls `start`, which it exports.
`index.html` names `app.js` and the three files of libraries in `<link rel="modulepreload">`, because each would otherwise wait for the one that imports it.
On a line of 10 Mbit/s with a delay of 100 ms that makes a first visit about 11 % shorter in each of the three engines: 1.8 s and not 2.0 s in Chromium.
The module does not start by itself, so one that fails at its end opens nothing, rather than half an application.
`openApplication` then reads the preferences, builds the interface, makes the renderer, loads the kernel, and opens and shows a model.
It takes away the loading text as its last step, so whatever fails before is told in the place of that text.
While the stored model is [tried](#documents-from-outside), the bars and panels are `inert`, because there is no model for them yet. Only the notice bar answers.

| State | When | How it is found |
| --- | --- | --- |
| `start.no-script` | No script runs | A hint in the loading text, which `app.css` shows after 10 seconds and `boot.ts` removes |
| `start.load-failed` | A file does not load, or the files do not fit together | The import fails |
| `start.unsupported` | The browser gives no WebGL 2 context | `makeRenderer` looks for one before three.js does |
| `start.kernel-failed` | `loadKernel` fails | `openApplication` |
| `start.failed` | Anything else | `boot.ts` |

The names are those of [D009](../designs/D009-errors-recovery.md#start-up-states-and-safe-start), which adds more states later.
`boot.ts` holds the words, and the last line of its message gives the state, the build and the error for a problem report.
It turns off every other button of the page, and section 10 handles no key while the loading text or the message is there.
Nothing is written to storage before the start is done.

## An edit, end to end

This is Push/Pull; the other modeling tools commit the same way.

1. The `pointerdown` handler makes a plain event with `pressOf` and calls the active tool's `click`. The tool finds the face with `pickEntity` and stores the gesture. On touch it waits: see [Input](#input).
2. On each `pointermove` the tool calls `infer`, draws overlays and calls `requestPreview`. The preview of Push/Pull is the whole push on a copy of the model (`previewPush`), and that of Offset a kernel dry run. `showPreviewFrame` draws both. Only the newest waiting preview runs. `updateSelectionOverlay` marks what is selected on the preview.
3. A second click, a drag release or a typed value calls the tool's `commit`, which calls `edit.push`. `edit` holds every operation, and asks for it in the group that `ctx()` gives: the one being edited.
4. `ops.push` gets that group as its first argument, `inside`, which is null for the model itself. It calls `transact` and names its targets: here one face.
5. `transact` notes the group and the number of the model, cancels waiting previews, and puts the work on the queue with `enqueue`.
6. On the queue, `targetsOf` finds the context and the targets again, or refuses the action ([below](#targets)). Then `Tx.k` runs each kernel verb through the [adapter](#the-kernel-adapter), records which part it touched and carries face colors along. `Tx.app` runs application changes and stores their inverse.
7. If all steps succeed, `refuseUnreadable` looks at the numbers of every model that the action made or changed, and of every placement. One that the strict reader would refuse, such as a corner more than 1,000,000 km away, refuses the action: what is made here must open again.
8. The transaction joins `history.undo`, the redo list is emptied, and `trimHistory` drops the oldest transactions beyond the limits, never the newest. The message says so when the list got shorter.
9. If the action is refused, `Tx.undo` takes back the earlier steps, the message goes to the status line, and the operation resolves to `null`.
10. Either way, `transact` tells the event `ended`, and the page follows in the order [below](#the-two-events-of-the-core).
11. First the session selects what the edit made, and then `show` runs `clearPreview` and `syncView` ([below](#an-error-of-the-display)). `syncView` rebuilds the display of the root and of every placed definition, drops selected ids that no longer exist, and updates the panel. The volume in the panel comes [after the frame](#rows-that-take-long).
12. The status line shows the message. If the document may have changed, `documentChanged` of section 12 notes the work and starts an autosave 300 ms later.

Undo and redo run on the same queue: they walk a transaction's steps with the adapter's `undo` and `redo` or the stored functions, and then tell `ended` too.
If the kernel cannot do one, the steps already walked are walked back, `forgetHistory` clears both lists, and the status line says so.

Every transaction has an `id` and the edit context it was made in.
A value typed after an edit names that edit by its id, and `transact` compares the two on the queue, just before the value runs.
At the key press nobody can tell: the edit may still be waiting there, and other edits behind it.
Unless the named edit is the newest step, made in the edit context in which the value was typed, the value is refused and nothing changes.

- A correction, `replaces`, takes the place of the edit and keeps its id, so that the next value finds it, whether the correction was refused or not.
- A count such as `5x`, `follows`, is a step of its own. Copied groups are placed anew: it replaces those that the named edit made, which are in `Tx.value`. Copied loose shapes may be joined with what they lie on, so they stay, and the count adds the others. A count after such a count takes its place.

Undo ends the id: redo brings the step back with a new one.

A correction first undoes the edit it replaces, and `Tx.restore` brings that back if the correction is refused or changes nothing.
A kernel step ends a model's redo for good, even if it is taken back.
So if the correction ran one before it was refused, the replaced operation runs again, and what it makes gets new ids.
For the same reason, any edit refused after a kernel step empties the redo list, and the status line says so.

A verb that draws or combines can be accepted and change nothing, such as a line over an edge that is there.
Its result names nothing that was made, removed or changed (`changedNothing`).
Then `Tx.draw` takes the kernel's step back at once, and the edit leaves no step to undo.
It empties the redo list all the same, for the reason above.

- A line, an arc, a rectangle or a circle that is there already is no refusal: the status line says so, and the Line tool goes on from its end.
- A chain of lines that ends around a face that is there is left as it is (`boundsFace`). The kernel divides the outline of a circle that is drawn again, so that is taken back.
- Union, Subtract, Intersect and Explode are refused, because a group would be gone without a trace.
- No other verb is asked. A push in an open shape that only moves corners names nothing either, and is an edit.

### The two events of the core

The document and the operations know nothing of the page.
`onDocument(event, listener)` of section 4 adds a listener, and the listeners run in the order they were added.
One that throws is reported with the browser's `reportError`, and the others still run.
So a fault in the page costs no edit, no step of undo and no autosave.

| Event | When | What it says |
| --- | --- | --- |
| `replacing` | New, Open or a redo of them is about to put another model in place of this one | The transaction, `tx` |
| `ended` | An edit, undo or redo is over, refused or not, or there was nothing to undo or redo | `label`, `tx`, whether the document may have changed, what is to be selected, the words for the user and whether they are a refusal or a warning, and the refusal as data if the [adapter](#the-kernel-adapter) gave it. The type `Ended` names every field. |

| Order | Who hears `ended` | What it does |
| --- | --- | --- |
| 1 | The session | Ends the edit of a group that is gone, goes back into the group that New or an emptied group was left from, and selects |
| 2 | Section 6 | `show` draws, unless nothing was undone or redone |
| 3 | Section 6 | `setStatus` shows the words |
| 4 | Section 12 | `documentChanged`, if the document may have changed |
| 5 | The test hook | Checks the document, once a test has asked for its problems |

`replacing` is heard by the session, which notes the edited group for the undo, and by `autosaveReplaced` of section 12.
The change records of [D004](../designs/D004-command-model.md) will replace both events.

### An emptied group

A group that holds nothing can be neither seen nor clicked.
So each time the user leaves a group, `exitGroup` calls `edit.removeIfEmpty`.
If no face and no edge is left in the group, one step removes it with its copies, and the status line says so.
`when` asks for that on the queue, so an Erase that still waits counts, and after a no there is no step and no message.

- **Undo** of that step leads back into the group, as undo of New does. The next undo then shows what was erased.
- **A group that an undo emptied** goes too when it is left. If that ends the redo of another edit, the status line says so.
- **A group that an undo or a redo empties while nobody edits it** stays in the list until somebody enters and leaves it. Removing it would be a step that the user did not ask for, and would end the redo.
- **An empty group in a file**, or in the stored model, stays until somebody enters and leaves it.

### Targets

An action can wait on the queue behind others, for example while a large file is put in place or a picture is made.
Meanwhile an undo, New, Open, a Delete or Make unique can change what it is for.
So every operation hands its targets to `transact`: `faces`, other entities of the edit context as `ids`, and instances as `insts`.
`targetsOf` checks them in one place, just before the operation's function runs.

| What changed since the action was asked for | What happens |
| --- | --- |
| New or Open, or an undo or redo of them, put another model in place | Refused |
| The group being edited, or an instance, is gone | Refused |
| One of the faces or other entities is gone | Refused, even if others are left |
| The group was given a definition of its own | The edit goes to that one |
| The user entered or left a group | Nothing: the edit belongs to the context in which it was asked for, and leaves the selection in the new one alone |

The function gets the context as its second argument, and knows nothing of the session.
What it wants selected it puts in `tx.selects`, and the session selects that after the edit is made, so a refusal leaves the selection as it was.
A test in `tests/core/targets.test.mjs` fails when an operation has no case there.
Placements are checked at the end, by the reader's own rules: `refuseUnreadable` calls `recordProblem` and `ruleProblem` of `src/core/formats/`.

### What counts as a solid

The kernel calls a body open as soon as one flat face hangs on it.
`closedFaces` takes away each face that has an edge with no second face, again and again. It also takes away each sheet that only fills an opening, such as the floor inside walls (`sheetsIn`). Each line of such a floor has two faces or more, so the kernel calls the body closed.
At a line with more than two faces, the outside of a solid comes in and goes on, so it meets the line an even number of times. A sheet ends there, and meets it once.
Under a roof the inner side of the walls meets it once too. There a flat sheet is told by the air on both of its sides (`isFlatInAir`).
A closed room is a hollow: its faces hang together, and count as a part of the solid around them (`withHollows`).
What is left is closed, and `solidsOf` lists it, one entry for each part that hangs together.
A line that hangs into an opening has one face too, on both of its sides, and takes nothing away (`hangsIn`).
The volume in the panel, `push`, Explode and the Booleans go by that. The kernel's own volumes and Booleans do so too.

### Results that would be wrong

The kernel can answer `ok` for a solid that is not what the user drew.
So these operations look at what they made ([D001](../designs/D001-stabilization.md#wrong-results-refuse-or-warn)).
A refusal takes everything back. A warning is a note of the transaction, from `tx.warn`, and the status line shows it in the color of a refusal.

| Operation | What it tests | If not |
| --- | --- | --- |
| `followMe` | The profile has no hole and is within a degree of square to the path. No two runs of it meet beside each other (`meetsItself`): the other tests cannot see that. Its corners, and three points of each edge, lie on the solid along their edge of the path, and none lies outside where it was drawn, unless a corner cuts it off there (`holdsProfile`). The volume is the profile's area times the length of the path through its centroid (`hasSweptVolume`). | Refused |
| `followMe` from a face of a solid | Adding to the solid, or cutting a groove into it, changes its volume by no more than what was swept, and adding leaves no more solids than before (`joinSwept`). The kernel names no problem. | Refused |
| `explode`, `boolean` for a union | Each solid that was given is a part of what is there afterwards (`isLost`). Beside flat faces the volume and the area of the flat faces are what both models had together (`uniteOnFaces`). | Refused |
| `push` | A push that started from a solid, or that raised walls, left the pushed face in a solid, and no more solids than it should (`isSolidAt`). One that only stretches the walls of an open shape, such as a box without its top, is left alone. | The next way of `waysToPush` is tried. After the last one, warned |

`push` has three ways ([ADR-0050](../decisions/0050-a-push-keeps-the-faces-beside-it.md)), and `waysToPush` puts the likeliest first, by what the face has at its edges.
Beside flat faces alone it is the kernel's mode `wall`, beside solids alone its mode `push`, and beside both a solid of its own, which `pushApart` unites with the model ([workaround 1](kernel-workarounds.md#workaround-1-a-push-leaves-the-solid-open-beside-another-flat-face)).
A face of a solid that is pushed outward may leave no more solids than before. If it does, a solid of its own is made in its place too (`pushSolid`).
The faces beside it stay where they are, and the preview makes the same push on a copy of the model.
Afterwards the lines go that the push left and nobody drew: curved ones between two faces at one height (`joinLevel`), and the end of a cut on a flat face (`eraseMarks`).
The pushed face keeps its color, also where it became one with another.
The faces that fill a hole of the pushed face stay too: a floor stays joined to the walls around it ([ADR-0051](../decisions/0051-no-automatic-groups.md)).

A solid that stands on a flat face, such as the floor of a room, is united in four steps (`uniteOnFaces`, for Explode, Union and Follow Me):

1. What the other solids fill already is cut out of it, and its place is cut out of them and of the flat faces ([workarounds 19](kernel-workarounds.md#workaround-19-unite-refuses-a-solid-that-stands-on-a-flat-face-at-a-wall) and [21](kernel-workarounds.md#workaround-21-subtract-puts-a-corner-of-a-flat-face-in-the-wrong-place)).
2. `unite` fills that place.
3. The flat faces that end at the new solid go a little away from their plane and back, because the kernel joins only what moves (`joinFlat`, [workaround 20](kernel-workarounds.md#workaround-20-unite-joins-no-flat-face-to-the-new-solid)). A push ends with this step too, and its preview leaves it out.
4. Lines of the second model on a flat face that both have are drawn on the one that stays.

The faces and lines that were there keep their ids, so the paint and the selection stay.

Loose shapes come into a model at a place through `bringIn`: the copies of Move and Rotate, their counts, and open faces that are moved onto something ([ADR-0051](../decisions/0051-no-automatic-groups.md)).
`piecesOf` takes them out of a model first, all solids as one piece and each open body as another.
A flat piece or a line that lands on something is drawn there again with `drawOn`, because the kernel would leave two faces on each other ([workaround 17](kernel-workarounds.md#workaround-17-a-face-that-is-put-in-or-moved-onto-a-face-in-its-plane-lies-there-twice)).
What meets nothing waits, and comes in with one step.
`isWhole` then compares areas, and what is not there as a whole is taken back: it goes in beside, or is refused where a face lies in its place.
A count that one undo could not take back is refused, and the words say how many copies fit. The steps of the first copy tell that before the others are drawn.

An opening that was pushed through a solid has only its own faces, and so has what stands out of one.
`blockOf` closes such faces to a solid, the *block*. It fills the ends (*rims*), which lie where faces of the solid go on that were not named.
A window with the sill that touches it is a block of two solids, one to cut out and one to join. They come apart where their faces go through a plane in which they end.
What closes at a face that the solid has, and that was not named, has no block: four walls of a house are no tower.
A copy cuts its block out of what it lands on, or unites them (`bringBlocks`). Blocks that do not meet go in one step.
Then the middle of each of its solids has to be air, or solid, and a face on it has to be new or larger (`cameIn`).
Where a copy runs into another opening, the faces of the whole are selected (`facesBrought`).
Delete does the opposite with the block where it is (`closeBlocks`). Then it takes the lines away that are left of the outline, and draws those again that nobody named.
Here the volume, the number of solids and the faces beside are compared with what has to come out.
In both, what does not fit is taken back, and the faces are copied or erased as they are ([known limit](../limitations/live/some-openings-stay-bare-faces.md)).

A group is *stretched* when its matrix scales its axes unequally or skews them (`isStretched`).
Its geometry is edited in the shape from before the stretch, until [D010-9](../designs/D010-document-model.md#work-items).

| Inside a stretched group | What happens |
| --- | --- |
| Panel | Shows no sizes, and says why |
| Circle, Arc | Refused: they would come out as ellipses |
| Push/Pull | Right when the face looks along an axis of the group. A sloped or curved face moves at a slant, which is flagged. |
| Offset | Right when the plane of the face is scaled evenly. Otherwise the sides differ, which is flagged. |
| Rectangle | Right, but the page computes the direction of a sloped face wrongly. A rectangle that misses the face is flagged. |
| Follow Me | The profile can change its size at a corner, which is always flagged. |
| Line, Move, Rotate, Scale, Tape Measure | Right: they work with points and matrices of the whole model |

### An error of the display

An edit is finished before it is shown, so nothing that goes wrong in `show` changes its answer.
`syncView` leaves out the definitions that it cannot draw, draws the others, and answers with the errors.
`show` hands each one to the browser's `reportError`, so `errors()` of the test hook has it, and tells `onShow.shown` whether everything was drawn.
Section 11 sets that hook to show a notice in the [notice bar](#the-state-of-saving-and-what-the-user-can-do), with the button Save a file.
The notice stays until `show` runs again without an error, after the next edit, undo or redo or when a group is entered or left.
The status line keeps what the edit itself has to say.
An STL export is refused then, because it is made from what is drawn.

**A document that comes from outside is the exception.**
Nobody who hears an event can refuse an edit, so `replaceDocument` takes a function for it, `fits`, and asks it before anything changes.
The page hands in `refuseUnshown`, which draws the document in place of the open one, a whole picture included, with `syncView({ strict: true })`, which throws the first error.
Then it puts the open one back, before anything else knows of the new one.
The parts of the open one keep their display buffers, so showing it again does not fail for the same reason, such as too little memory.
So a document that the display fails on is refused like one that the reader refuses: the model, both lists, the units, the selection, the tools and the browser's storage are as they were.

| Where it comes from | What follows when it cannot be shown |
| --- | --- |
| Open | The status line says so. |
| The stored model, at the start | The tab starts empty, in the state `unreadable`. So does every later visit, until the model can be shown or the user replaces it. |
| Restore the previous model | The copy stays, and a notice offers it as a file. |
| Load the other | This tab keeps its model, in the state `unreadable`. |

Only when it was shown does the document take its place, and `show` then uses the buffers that are built already.

### Rows that take long

To measure a volume takes longer than the rest of the panel: 50 ms in a model of 1,000 boxes.
So `updatePanel` leaves the volume, and the area of several faces, as "…", and notes in `slowRows` how to work them out.
`requestRender` calls `fillSlowRows` once the browser has shown the next frame, so the edit is seen first.
A newer panel takes the place of these notes.

### The size and the density of the view

`resize` reads the size of the view from the page. Besides it only `exportPicture` does, to refuse a view that is too small.
It gives the size to the camera, to the canvas and to `viewSize`, which picking and snapping use.
A `ResizeObserver` calls it when the size changes.
`watchDensity` calls it when the window goes to a screen of another density, because that changes no size.
The canvas has as many pixels as the screen, and at most 2 for each CSS pixel along a side.

### Documents from outside

A document can hold geometry that keeps the kernel busy for very long, and a page that waits for the kernel answers nobody.
So the page lets a worker try the geometry first ([D008](../designs/D008-security-privacy.md#the-runner)).
This holds for Open, the stored model at the start, Restore the previous model and Load the other: all go through `readOutside`.

1. `readOutside` stores the last change of the open model.
2. The reader checks everything but the geometry, in the page.
3. `tryOut` in `src/hosts/browser/runner.js` starts a worker and sends it the records of every definition.
4. The worker loads one definition after another, validates it and makes its display, as `buildGeo` does. It answers for each.
5. At each answer the page loads that definition too. It does not validate again.
6. When all have passed, the document goes on the edit queue: it is [drawn in full](#an-error-of-the-display), and takes the place of the open one.

Until step 6 nothing of the open model has changed.
None of the steps before it is on the edit queue, so the user can go on drawing, undoing and saving.
What opens then comes after those edits, as one step, and undo leads back to them.
Several documents open one after another, in the order they were asked for, on a queue of their own, `documentQueue`.
None waits behind a question about an earlier one: that is taken as answered with no.

| What happens | What the user sees |
| --- | --- |
| The trial takes a second | The notice bar says how many parts are done, with the button Cancel |
| Cancel | The worker ends. The status line says that the document was not opened. |
| No part is loaded or done for 30 seconds | The worker ends, and the bar offers to try for 5 minutes |
| The worker breaks down after it began | The status line says that checking the document failed. The page does not read it. |
| No worker can begin | The bar asks whether the page may read the document all the same. The page never does so by itself. |

The seconds are counted one by one, so the time in which a computer sleeps does not count.
At the end of the start the tab looks whether another one stored a newer model meanwhile, and says so.
A stored model that is not opened at the start leaves the tab in the state [`unreadable`](#the-state-of-saving-and-what-the-user-can-do), with an empty model.
The next visit tries it again.
Keep this model here and the question before erasing only look at the stored text (`holdsNothing`), and give the kernel nothing of it.

What this does not prevent: the reader's own checks and step 6 still run in the page, and so does every later edit.

### A lost view

A browser can take the graphics context away, for example after the graphics driver restarts.
Three.js asks for it back, and then makes everything on the graphics card again from the buffers that the page holds.
`makeRenderer` shows a notice in the meantime, and asks for a new picture when the context is back.
Edits go on, because they need no graphics card.

### The limits of the undo list

The limits are 48 transactions and 144 kernel steps on one model, three for each transaction ([ADR-0047](../decisions/0047-undo-follows-stored-changes.md) says what replaces them).
Each model that is edited has a kernel history of 400 steps, also a copy and an opened one (`createModels`).
So the steps of a transaction that is refused have room as well.

## The kernel adapter

`src/core/kernel/` is the beginning of the one place that will call the kernel ([ADR-0018](../decisions/0018-one-kernel-adapter-plain-data.md)).
`createKernel` stands for the kernel of the page, and its `geometry()` for the geometry of one document.

- **Definitions have ids.** A geometry holds the kernel model of each definition under the definition's id, and what is in no group under `root`. New, Open and the sample each make a geometry of their own, because a file that is opened again brings the ids of the open document.
- **A model goes when nothing can name it.** An edit that adds a definition notes that in its step. `Tx.forget` releases the definition when the edit was refused, when a correction took its place, and when it was undone and can no longer be redone.
- **One verb at a time.** `one` runs a verb for a named edit, and answers with the faces that came from others and the kernel's own result, or with a refusal.
- **A refusal is data.** `codes.ts` gives each kernel code a code of Plumbline, a kind and the values that go with it. A verb that `Tx.k` runs on a definition carries them in `Refusal.error`, and the event `ended` in `refusal`. The user still reads the kernel's sentence, until D009-3.
- **Not every refusal has a code yet.** A verb that runs on a clone or a new model, outside `one`, gives only its sentence: Follow Me, the clone that Explode and the Booleans place, the clone that becomes a group, loose shapes that are copied, a shape drawn beside a solid, and a solid that a push makes apart. The values of the operands, such as the distance that was asked for, are missing too. `one` answers the kernel's notices, and `Tx.k` does not pass them on. All of this comes with D003-7.
- **Undo, redo and saving** are asked for only here. `undoable` says how many steps [the undo list](#the-limits-of-the-undo-list) may hold. A model that would keep fewer cannot become a definition.
- **The writer.** At each start the page names the kernel's *writer*, 12 random characters that begin every new id. The adapter refuses one that it had before, because the kernel would give its ids again. Ids in a file stay as they are.

The operations, the previews, the display and the exports still call the kernel on `Part.model` and `Part.q`, and the reader loads models through `loadModel` of the adapter.
D003-7 to D003-9 move those calls here.

## Input

Section 10 turns events of the page into calls of the active tool.

**Mouse and pen.** A press calls the tool at once.
After a drag of more than 6 px, the release ends the step that the press began.
When the system takes a press away, or the canvas loses it, no release follows (`pressLost`).
That ends the tool's step and the selection window, and selects nothing. If the press turned the view, it ends only that.
What the press itself already did stays and can be undone, for example a painted face or the next segment of a line.
The press does not count as the first of a double-click.

**Touch.** One finger works the tool, and two or more move the camera.

- A tap calls the tool when the finger lifts.
- A drag begins after 6 px. It begins a step where the finger landed, and the lift ends it. In a step that was begun before, the drag only aims, and until then the finger changes nothing.
- A second finger withdraws the press. The step that this press began ends, and a step that was begun before is aimed as it was before the press (`aimOf`). From then on the camera has all fingers, until the last one lifts.
- A typed value that ends the step leaves the finger on the glass nothing to place.
- A finger that the system takes away, or that the canvas loses, withdraws the press too.

Select and Eraser learn of a finger when it lands, because they change nothing before it lifts, and their `cancel` takes everything back.

**Double-clicks.** `pressOf` counts the presses that one tool gets within 380 ms and 6 px, and gives the number with each click.
A drag that ends a step is no click: it goes to the tool as a first one, and the press after it is a first one again.
In Push/Pull and Offset the second click ends the step that the first one began, with the tool's last distance, or with nothing when there is none (`repeatDistance`).
How far the pointer moved between the two does not count.
When the first click ended a step, the second begins no other.
A click that found no face to begin on does not count, so a quick one after it is a first one (`beginsNothing`).
A click that named a group does count: a second one on that group enters it, and one on a face beside it begins a step (`namedGroup`).
A refused distance is not repeated: the one before it is.

In the group list a double-click opens the group of the row that got the first click (`keepDoubleClicks`).
That click selects the group, which changes the panel above the list, so the second one can fall on another row or on a color.

**Typed values.** `state.typing` is the text in the measurements box, and null when nothing is being typed.
Each tool says with `takes()` whether its step takes a value, and a digit at any other moment is refused.
After a refused digit the value is empty from the start, so that Delete cannot erase the selection under somebody who believes to be typing.

A value, also an empty one, lives from its first character until one of these:

- Enter, unless the value is refused, or Escape.
- Tab, which moves the focus.
- A key that is a shortcut and no part of the value.
- A press that works the tool, or any press outside the drawing area. On touch that is a tap or a drag of one finger.
- Undo or redo, if the value was refused.

Turning, sliding or zooming the view never ends it, with any button, the wheel or any number of fingers.
While a value lives, Delete and Backspace change only the value.

The letter right after a number decides what it is: `4p` chooses Push/Pull, and the `m` of `4m` is a unit.
After a first letter, each other letter belongs to the value, so Enter refuses `45 deg` whole.
When the step takes no value, every shortcut acts.

**What a text means.** Section 2 reads it: `parseLength` a length, `parsePair` the sizes of a rectangle, `parseNumber` an angle or a factor.
The rules are those of [D013](../designs/D013-units-typed-input.md#the-grammar), in the format with a decimal point for everybody.
Text with no meaning, or with two, throws a `Refusal` with the reason and an example, and the tool passes it on.
`applyTyped` shows the message and leaves the text in the box, marked, so that it can be corrected or cleared with Escape.
While it is marked, a preview does not replace the message.
A text that only the edit itself refuses, such as a push that the kernel cannot make, is gone from the box by then.

**Ctrl and Option** copy while they are held.
Pressed and let go, they turn copying on, and the next time off.
When the key was part of a shortcut such as Ctrl+S or typed a mark, as Option does on a Mac, or the window lost it, copying is as it was before the key went down.

**Held keys.** An arrow key, Escape, G and Ctrl+S act once, however long they are held.
Undo, redo and the keys of a value repeat.

**Buttons.** Enter and Space press the button that has the focus, and Enter opens a link (`PRESSED_BY`).
The browser presses it, and the keyboard handler only stands aside.
The button keeps the focus, and a held Enter presses it once.
Every other key does what it does elsewhere.

- After a press of the pointer the model has the focus, also when the press slid off the button. So a button that has the focus was reached by the keyboard, and after the mouse Space still chooses Select and Enter still applies a value.
- Tab ends a value that is being typed. A value typed while a button has the focus gets Enter and Space first.
- When the press takes the button away or turns it off, the model gets the focus (`focusLeft`). A row of the group list stays as long as its group does, so it keeps the focus (`updateGroupList`).

**Menus.** A menu that is opened with the pointer gives the focus back to the model when it closes, also without a choice.
A menu that was reached with Tab keeps the focus, also after a choice, because each press of an arrow key is one.

## Picking and snapping

A click takes what is first under the pointer: a face or edge of the model, or a whole group (`pickEntity`).
While a group is edited, only that group is picked, and only its own faces hide its edges, corners and other points.
What lies outside it is drawn faded. It gives snaps and never takes a click.

- `infer` answers with two faces: `front`, the first under the pointer, and `hit`, which is the one of the edited group wherever there is one. So a point on a face is one of the edited group where the two overlap, in the Tape Measure too. `planeAt` takes the plane to draw on from `hit`, and from `front` when the point lies on a faded face.
- Push/Pull ends flush with `front` when that is a parallel face, and otherwise with `hit`.
- A click beside the edited group clears the selection, and a double-click there leaves the group, also on a faded part.
- Push/Pull, Offset and Follow Me need one face, and take it from `faceForClick`. On a face in a group it names the group, and a double-click enters it. On a face outside the edited group it says so.

## State

The session is made by `createSession`, and all other state is global to the module.
Outside an edit, whoever changes either must call the refresh functions (ARCH-16), until D002-7.

| State | Holds | Changed by |
| --- | --- | --- |
| `doc` | The root part, a map of definitions, a flat list of instances, the units, and `id`, which New and Open change | `ops` and their helpers, inside transactions; `refuseUnshown`, for a moment; `replaceNow` at start; the units menu, `loadPrefs` and `restore`, for the units |
| `Part` | A definition: the geometry that holds its kernel model, its id there, its face colors, and `geo`, the display buffers | `Tx`; `syncView` for `geo` |
| `history`, `running` | Undo and redo lists of transactions; the transaction that runs now | Section 4; `replaceNow` |
| `chain`, `previewToken` | The end of the queue; the newest preview or commit | Section 4 |
| `listeners` | Who hears the events of the core | `onDocument` |
| `state`, `measure` | In the session the tool, edited group, axis locks, paint and typed text; what the measurements box shows, and whether the text in it was refused | The session, when an edit is over; sections 9 to 11 and 14 |
| `selection` | In the session, sets of face ids, edge ids and instances | The session, when an edit is over; sections 6, 9 to 11 and 14 |
| `cam` | Eye position and direction. `camBasis.last` holds the three directions that follow from it, until it turns. | Section 7 |
| `viewSize` | Width and height of the view, in CSS pixels | `resize` |
| `slowRows` | The rows of the panel that are still to be worked out | `updatePanel`, `fillSlowRows` |
| `placements` | What is drawn, by instance id | `syncView` |
| `shownIn` | The group that was edited at the last drawing | `show` |
| `remembered`, `dwell` | Points kept for alignment | Section 8 |
| `pointer` | The press and the count of presses, the camera drag, and the fingers on the glass | Section 10; `beginsNothing` |
| Fields on tools | The gesture in progress; in Push/Pull, Move and Rotate the last edit, for typed values; in Follow Me the path | Each tool; `resetTools` |
| `BUILD` | The build that the page names, or null in a development copy. `serializeDoc` puts it into each saved document. | Nothing: it is read from the page at the start |
| `saving`, `known`, `changed`, `unstored` | The state of saving in this tab; the stored model as the tab last read or wrote it; whether the document changed since; the earliest model replaced before it was stored | Section 12; `start` |
| `work`, `restored`, `news` | The models with work that is in no saved file, and the text each was stored as; the models that came from storage and were not saved as a file since; whether the notice bar still tells of the model restored at the start | Section 12; `commands.save`; `start` |
| `documentQueue`, `noAnswer` | The end of the queue of documents that are being opened; what takes the question about one away | Section 12 |
| `erased` | Whether this browser's data was erased since this tab last stored its model or loaded another tab's | `stopSaving`; `nowStored`; `loadOther` |
| `localStorage` | The three keys of [autosave](#autosave), and `plumbline.prefs` (units, theme) | `writeStored`, `removePrevious`; `savePrefs`; `emptyStorage`, and the listener of `erasing` in the other tabs |

Selection holds bare ids: they mean something only together with the edit context (ARCH-7).
So do the fields on tools, and `resetTools` makes every tool forget them when the user enters or leaves a group.
Section 9 also sets it as `onShow.left`, which `show` calls after undo, redo, New, Open, and an edit that removes the group being edited.
After any edit, `syncView` also calls `changed` of the active tool: Scale finds its grips again.
Push/Pull and Offset keep their last distance, which is only a number, for a double-click to repeat.

## The saved document

`savedText` makes every text that is saved or stored, from what `serializeDoc` collects.
In the middle of an edit it gives `null`, so only what an edit, an undo or a redo ended with is ever stored.
Save waits for its turn on the edit queue, as the exports do.
Of each kernel model it keeps the records and their format (`recordsOf`), and leaves out what else the kernel saves: a stamp that is new at each call, the edits since the model was loaded, and the tolerances, which Plumbline never sets and the reader never applies.

So the text lists no steps, and one build gives the same text for an unchanged document: at a second save, after undo and redo, and after the text was opened again.
Three things are not promised:

- **An edit and its opposite are two edits.** A push and a push back leave the same records, but the kernel can write its surface records in another order.
- **What was erased can leave a trace.** The plane of an erased face and the lines of its edges can stay among the kernel's surface records ([D011](../designs/D011-file-format.md#non-goals)).
  So can an erased line that divided or closed a face: one record with a point and the direction of the line, which stays when the file is opened and saved again.
  A text can grow by such records.
  A line that never bounded a face leaves none.
- **Opening can change a document.** The reader cuts a name longer than 256 characters and drops the paint of faces that are gone, so the next save differs once.

## Autosave

The browser keeps one model, the stored model, under `plumbline.autosave.v1`.
`autosaveNow` runs 300 ms after a change, when the page is hidden or left, and before New and Open replace the document.
It writes only when all three conditions of [D001](../designs/D001-stabilization.md) hold:

1. The tab is attached: it opened at the plain address, and restored the stored model or found none, or the user chose to keep this tab's model.
2. Its document changed since its last write.
3. Nobody else has written since.

| Key | Holds |
| --- | --- |
| `plumbline.autosave.v1` | The document as text. Every earlier build reads and writes it. |
| `plumbline.autosave.v1.meta` | `stamp`, new at each write; `savedAt`; `size` and `checksum` of the text; `previous`, which says when the previous copy was saved and what replaced it: `new`, `open`, `keep` or `restore`. |
| `plumbline.autosave.v1.previous` | The text of the model last replaced. Never an empty model. |

The key of the previous copy says whether there is one.
The record only adds when it was saved and what replaced it, and can lack both, because storage can be full, or the page can end, before the record is written.
`readStored` puts the two together in `previous`: `null` without a copy, and otherwise an object whose members can be `null`.

`readStored` gives the stored model a mark: its stamp, or its size and checksum when the record is about another text.
The first release writes the text alone, with a new kernel stamp in it each time, so that is how its writes are noticed.
`known` holds the mark this tab last read or wrote, and a write is made only while the two are equal.
In the middle of an edit nothing is written, and the timer starts again.
If the page is left at that moment, the stored model stays as it was last written: the edit in progress is lost, and any change of the last 300 ms before it.
Today the kernel finishes each edit before the browser can run a timer or leave the page, so this needs an edit that waits for something else.
A document whose text is stored already is not written again: the new mark would stop another tab from saving, although the model is the same.

A write that puts a later model in the place of an earlier one copies the earlier one first, then writes the text, then the record.
If the copy does not fit, nothing is written, and if the text does not, `writeStored` puts back the copy that was there.
`autosaveReplaced` hears the event `replacing`, before New, Open and a redo of them replace the document, and stores the last change.
If that write fails, `unstored` keeps the number of the model, and no later model is written until undo returns to it, or to an earlier one, and that is stored.
So no write takes the model that was last replaced out of storage, even if the page ends between two writes, unless the user chooses "Replace the stored model, keeping no copy".
Undo of New or Open copies nothing, because the previous copy may be all that holds the model it goes back to.
`doc.id` counts the models up in the order they came, and tells which one is later.
`doc.by` says what brought the model, and `replacedBy` decides from the two whether a write needs a copy.

### The state of saving, and what the user can do

`saving.state` says what is true of the tab, and `saving.reason` why.
`setSaving` sets both, and `showSaving` shows them in the notice bar.

| State | When | Writes | Buttons |
| --- | --- | --- | --- |
| `saved` | The tab is attached. | Yes | After a restore: Restore the previous model, Close |
| `detached` | `?sample` or `?empty` opened the tab. | Never | Save a file, Keep this model here |
| `paused` | Another tab, or an earlier build, wrote the stored model, also beside one that this tab could not open. | Never | Save a file, Keep this copy, Load the other |
| `paused` | The stored model was removed: by the user, or by another tab. Or this browser's data was erased. | Never | Save a file, Keep this model here |
| `unreadable` | The stored model could not be read or shown. The tab starts with an empty model. | Never | Download it, Restore the previous model if there is a copy, Start a new model. Once something is drawn: Save a file, Keep this model here, Download it |
| `failed` | Storage is full or off, or the write failed. | Tries again at the next change, unless `unstored` forbids it | Save a file. On full storage also Remove the previous copy, or Replace the stored model, keeping no copy, whichever makes room |

- **Keep this model here, Keep this copy and Start a new model** are one function, `keepHere`. This tab's model becomes the stored one, and the one that was stored becomes the previous copy, unless it is empty or the same model. The tab is attached from then on. If the copy does not fit, nothing is written, the button stays for another try, and Replace the stored model, keeping no copy, joins it.
- **Load the other** (`loadOther`) opens the stored model as one step and attaches the tab. It writes nothing, because a write would pause the other tab. Undo brings back this tab's model together with its state of saving, so an older model is never written over the newer one.
- **Restore the previous model** (`restorePrevious`) opens the previous copy as one step. The next write changes the two texts over, and so does the write after an undo. Beside a stored model that could not be opened, nothing is written until Keep this model here, which then changes the two over. A copy that cannot be read or shown stays where it is, and a notice offers it as a file, also after another model has taken its place in storage.
- An action that writes runs on the edit queue, and only while the state it was offered for still holds.

Leaving the page makes the browser ask first in every state except `saved`, if `unkept` finds work that is saved nowhere.
Firefox and WebKit do not wait for a page that is busy for long, and then [close it without asking](../limitations/live/busy-tab-closes-without-asking.md).
`work` keeps one entry for each model that was changed in this tab since it was last saved as a file.
The entry holds the mark of the text when the model was stored, and is compared with what storage holds at that moment, because another tab or the user can have replaced or removed it since.
The models that undo and redo lead back to count too: after New, the drawing before it is still in the tab.
New, Open, a refused edit and a change of units make no entry.
So a model that was only restored is no work, and a tab with nothing else closes without a question, even when the stored model was removed.
[Erasing](#erasing) is the exception: it makes work of every model in `restored`, because an open tab can be all that holds them then.

`showNotice` in section 11 makes the bar: it takes a key, a text and a list of buttons, and an empty text removes the notice.
The bar shares its place with the bar of an edited group, at the top of the viewport, and only the notices themselves take the pointer.

## Updates

A page goes on with the files of its own build, whatever the site has by then.
`lookForUpdate` in section 12 asks for `dist/build.json` and compares its commit with that of the page ([D006](../designs/D006-release-delivery.md#file-names-caching-and-updates)).
It asks at the end of the start, when the tab gets the focus again or Back shows it again, and when the worker that checks a document does not come.
For the focus, `PAUSE` in `update.ts` keeps at least 10 minutes between two requests.
Another commit, newer or older, puts "Update available" into the notice bar, below all other notices.
The notice takes no focus and ends no tool, and nothing but its button reloads the page.
When the site cannot be reached or answers anything else, nothing is said.
A page without a build stamp, or with the commit `unknown`, does not ask.

"Reload" calls `takeUpdate`, and so does "Reload all the same", with what the notice named as lost when it was clicked:

1. A name that is being typed is taken, and a question about a document is answered with no.
2. The status line says that the site is being asked. If it does not answer within 10 seconds, the line says that, and the page stays.
3. A name that was typed in that time is taken too. A shape that is begun, and a size typed for it, are dropped.
4. On the edit queue, so after every edit that was asked for, `reload` stores the model.
5. While a document is being opened, the status line asks to wait or to cancel it.
6. `lostByReload` finds what a reload would lose: what `unkept` finds, by the rule by which the browser asks before a tab is left, and a refused previous copy that only this tab still has. If the notice did not name all of it, the notice names it now, offers to save a file, and has "Reload all the same". It changes back once nothing would be lost.
7. Otherwise the page reloads.

"Close" takes a reload back that has not come yet.
It also ends the offer of that build in this tab, until the worker that checks a document does not come, because a reload repairs that.
A third build is offered again.

## Erasing

"Erase this browser's data" stands under the tools, apart from the commands of every day ([D008](../designs/D008-security-privacy.md#privacy)).
`askToErase` names in the notice bar what may exist only here, as `onlyHere` finds it, with a button that saves each as a file, and then asks again.
An open model that came from storage counts too, because other tabs can have replaced it there.
If the stored model or the names change before the user agrees, `eraseData` erases nothing and asks again.
Otherwise it tells the other tabs, stops saving in its own, and calls `emptyStorage`, which removes whatever it finds at this address: local and session storage, cookies, caches and databases.
A kind that fails does not keep the others, and one that the browser does not offer here is passed over.

No open tab writes anything back:

- Every tab listens on a `BroadcastChannel`, because storage that is empty already sends no event when it is cleared. So a tab that never stored anything hears of it too. Where the browser refuses the channel, it refuses storage as well, and Plumbline starts without both.
- `stopSaving` ends the timer, sets `erased` and makes the tab `paused`. A tab that a link opened stays `detached`.
- A tab that stored something before it heard removes that again. It knows its own model by the mark, and leaves one that another tab was told to keep.
- While `erased` is set, `savePrefs` stores nothing. `nowStored` ends that, once the user has chosen to keep a model in the tab, and so does Load the other, until it is undone.

## The test hook window.plumbline

Section 14 puts two sets of members on `window.plumbline`.
The test hook has 13 members, which hand out copies only: [Testing](testing.md) lists them.
From its first `problems()` on, it checks the document after every transaction, undo and redo, when it hears `ended`.
The older 26 are for the console, and no test uses them.
They include the live document, `state`, `history`, `ops`, `tools`, `commands` and the whole kernel as `K`, so writing through them can bypass undo (ARCH-17).
Neither set is a public interface, and neither has a version (API-4).

`?empty` starts with a blank model and `?sample` with the sample.
Neither tab is autosaved, until the user chooses to keep its model.
Otherwise `start` restores the stored model, or builds the sample when there is none.
A stored model that cannot be read or [shown](#an-error-of-the-display) is left as it is: the page starts with an empty model, says why, and does not autosave in that tab.
The notice bar offers that model as a file, and a way to [store new work](#the-state-of-saving-and-what-the-user-can-do) again.

## Build and deployment

| Command | What it does |
| --- | --- |
| `npm run build` | Runs the first stage, `build/libraries.mjs`. The other commands run it where they need it |
| `npm run build:site` | Runs both stages: `npm run build`, then `build/site.mjs` |
| `npm run serve` | Runs `build/serve.mjs`: builds the site and serves `dist/` on port 8080. A reload after an edit builds it again, and shows why when that fails. With `-- <folder>` it serves a folder as it is, such as the site of another build |
| `npm run check:code` | Runs `build/check-code.mjs`: checks format, lint, complexity, types, the layers and the list of tests in quarantine |
| `npm run format` | Formats the code |
| `npm run check:docs` | Checks the documents against the [documentation standard](../standards/documentation.md) |
| `npm run update:docs` | Runs `build/doc-tables.mjs`: rewrites the tables of the designs index, the records index, the roadmap, the coverage page and the list of limitations |
| `npm test` | Runs `tests/run-node.mjs`: every `*.test.mjs` file under `tests/` in Node, without the tests in quarantine (`dist/`, the license rule, the checks of code and documents, the use of the test hook, the seeded defects and their runner, the files of the review, the kernel contract, the kernel requests, the kernel of the floor, the strict reader, the document, the operations, the model library and the random edits). Then it runs the browser tests in headless Chromium, also without them |
| `npm run test:engines` | Runs the browser tests in Firefox and WebKit, with `playwright.engines.mjs` |
| `npm run test:defects` | Runs the browser tests named for each broken copy of the application |
| `npm run contract:update` | Runs `tests/contract/update.mjs`: stores the names and refusal codes of the installed kernel |
| `npm run models:update` | Runs `tests/models/library.mjs`: draws the models of the library again, and stores those that got better |

The host builds each push with `npm run build:site` and serves `dist/` ([ADR-0012](../decisions/0012-static-hosting-with-a-content-security-policy.md)).
The branch `release` is the live site, `v0` is the original version, and every other branch gets a preview address ([ADR-0013](../decisions/0013-each-version-has-its-own-address.md)).
`.github/workflows/ci.yml` runs the build, the checks of code and documents and the tests on every pull request and on `main`.
Its last job, `gate`, passes only if all the others did, but for `coverage`, which only reports.
`.github/workflows/nightly.yml` plays new random edits, the tests in quarantine, every browser test on each broken copy, and every browser test in Firefox and WebKit, every night on `main`. It blocks nothing, and [tells of a failure in one issue](testing.md#the-nightly-run).
`.github/workflows/pictures.yml` is started by hand on a branch, draws the reference pictures there, and commits those that changed to the branch.
`.github/workflows/container.yml` makes the container for development on Intel and ARM processors, and plays the core tests in it, when a pull request changes what is in it. It blocks nothing.
Only three jobs of all workflows may write, and none of them runs a package or a test: `move` of the release, `save` of the pictures, and `tell` of the nightly run.
The job `node` holds the gate for kernel upgrades ([ADR-0019](../decisions/0019-take-every-kernel-release.md)), which compares four things:

- **Versions.** `package.json`, `package-lock.json` and the installed packages, from which the site is built, name one exact version for all kernel packages. `kernel-floor`, described under "Saved files", is outside this comparison.
- **Names.** Every export of the kernel packages, and the members Plumbline reaches through them, equal the list in `tests/contract/stored-names.mjs`. The test says of each name that went whether Plumbline uses it, and names an entry of a package that cannot be loaded.
- **Refusal codes.** The codes of each verb in use equal those in `tests/contract/stored-codes.mjs`, and each has its one place in `src/core/kernel/codes.ts`.
- **Saved files.** The kernel that `KERNEL_FLOOR` names loads and saves again what the installed one saves, and every record must come back the same. The models are those of `tests/contract/scenarios.mjs`, which call every verb that Plumbline uses, and the frozen files. Today the floor is kernel 0.2.0 and the installed kernel is 0.2.2. While the floor is the older one, it is the development dependency `kernel-floor`. The gate also fails when a save of the kernel has a member that `tests/contract/floor.mjs` does not list, and when no frozen file was written with the installed kernel.

`.github/rulesets/` holds the rules of branches and tags.
Two have been in force since 31 December 2026: `main.json` lets nothing into `main` without a pull request and a passed `gate`, and `v0.json` locks the branch `v0`.
Three more have been since 1 January 2027: `release.json` lets a commit into `release` only when the check `release` passed on it, `tags.json` keeps every tag `v*` from being moved or deleted, and `versions.json` does the same for the branch of each earlier version, such as `v0.1`.
They guard against slips, not against somebody with write access: a pushed tag runs the workflow and the release check of its own commit, which that person could have changed.
A changed file changes nothing by itself: the owner imports it under Settings, Rules, Rulesets, New ruleset, Import a ruleset.

### From the sources to the site

esbuild makes the scripts in two stages ([ADR-0024](../decisions/0024-typescript-sources-and-a-two-stage-build.md)).

| Stage | Makes | From |
| --- | --- | --- |
| `build/libraries.mjs` | `zod.js`, `kernel.js` and `three.js`, and the notices in `out/THIRD-PARTY-NOTICES.txt`, all in `out/` | The packages in `node_modules/`, by `build/library-list.mjs` |
| `build/site.mjs` | The scripts `boot`, `app` and `runner-worker` in `dist/assets/`, beside copies of the files above and of the styles, and the files with a fixed name in `dist/` | `src/` |

Nothing that is built is committed, and the Node tests need no build: they import the packages themselves, through `src/packages.ts`.
Node and esbuild delete the types of a `.ts` file, and neither checks them: [`npm run check:code`](#format-lint-and-types) does.
Two builds of one commit are the same, byte for byte.

- **A script imports a library by a relative address**, which the plugin `librariesApart` writes. The sources import the package by its name. An import map would be a script inside the page, which the [policy](#content-security-policy) forbids.
- **A new package** goes into `build/library-list.mjs`. The build stops at one that is in no library file, because no notice would hold its license, and at a name that a library file lacks, the default export included. It also stops at `* as` and at `import()` of a package of which the list takes only some names. It does not notice a wrong name after `K.` or `THREE.`, but the type check does.
- **Code generation is turned off inside `zod.js`.** The kernel makes its schemas as it loads, and it loads before the first line of `app.js` runs.
- **The worker is built alone.** A file that it shared with the application would bring three.js along.
- **Each script of ours has a source map beside it**, which only developer tools load. Those of the libraries stay in `out/`: the kernel's has 14 MB.
- **A type can change the short names** in a built script, and nothing else there: esbuild picks them by how often each letter occurs in the source, types included.
- **The build records** `out/libraries.json` and `out/application.json` say what each script is made of, with how many bytes.

### Names and caching

Every script and style is in `dist/assets/`, with 12 digits of the hash of its content in its name, such as `dist/assets/app.7edc18013d37.js`.
The host lets a browser keep such a file for a year without asking.
Every other file has a fixed name, and the browser asks each time whether it changed.
So a page, old or new, asks for the files of its own build and never gets those of another: not on a reload, not on Back, and not for a part that it loads later.

- **A source names another file** with `content-hash` in the place of the hash, as `src/hosts/browser/runner.js` does with its worker, and so does the bundler. `withHashes` puts the hash there, which is as long, so nothing on the line moves and the source maps stay right.
- **The hash covers** the text of the file, its source map and every file that it leads to. A file that changes renames those that lead to it, and no other. The commit stands in `index.html` and `dist/build.json` alone, whose names stay, so a commit that changes no other file renames none.
- **A tool or a test finds a file** with `fileNamed`, which looks it up in `dist/build.json`.
- **Exactly one `Cache-Control` for each address.** The host joins the values of two rules, so the rule for `/assets/*` in `_headers` first takes the general one away, with a line that begins with `!`.
- **An answer that is no file is never kept.** The host sends its page for unknown addresses with `no-store`, and `build/serve.mjs` does the same. The smoke test asks for an unknown address below `/assets/` too.
- **An open page can lose its files.** The host may keep those of the build before for up to a week, and promises nothing. A page loads all but the worker at its start. Without the worker it asks at each Open, and it offers the [update](#updates) then.
- **While the host switches over,** it can answer with the new page where the files of that page are not there yet. Such a page says that it could not start, and Reload repairs it.

### Releases

[Releasing](../runbooks/releasing.md) is the procedure, and these are its parts.

| Workflow | Starts | Does |
| --- | --- | --- |
| `.github/workflows/preview.yml` | After each push to `main` | Builds `main`, and runs the smoke test on its preview. It is no part of `gate`, because it waits for the host. |
| `.github/workflows/release.yml` | A pushed tag such as `v0.1.0` | `release` checks it, `move` moves the branch `release` and publishes the notes, and `smoke` runs the smoke test on the live site. `move` runs in the environment `live`, in which the owner can demand an approval. |
| The same | By hand, with the tag of an earlier release | `rollback` checks the way back, then `move` and `smoke` as above. The newest tag leads forward again. |

- **The release check** reads the tag's commit: it is on `main`, comes after what is live, and has the version in `package.json`, its section in `CHANGELOG.md` and the addresses of all earlier minor releases in `_redirects`. The version is one step after the newest release. An old tag counts as a release only if it passes the same rules, so one that was refused uses up its number and nothing else. A way back must not pass a release that `CHANGELOG.md` on `main` marks `barrier`.
- **The move** first creates a branch such as `v0.1` for a minor release that is replaced, at the commit that was live. A branch that is already there must be at a release of that version. Each push names the commit that it expects to replace, so it fails when something else has moved the branch. It installs no package.
- **The smoke test** waits up to ten minutes until the address serves the expected commit. Then it compares the list of files, each file's hash, the headers and the redirects with what was built, asks for two unknown addresses, and starts the page: no error, no failed request, nothing against the security policy, and the right build stamp. The host does not switch over everywhere at once, so it compares again for up to three minutes. It names every difference that stays.

## Content security policy

The policy lets the page load scripts and styles, and fetch data, only from its own address, and blocks everything else ([D008](../designs/D008-security-privacy.md#content-security-policy)).
`_headers` sends it with every response.
`index.html` repeats it in a `<meta>` element before anything that loads, for a host that sends no headers.
`frame-ancestors` is in the header alone, because an element cannot hold it.
`tests/site.test.mjs` fails when the two differ, and when a header differs from the text it stores.
It also fails when there is server code for the host to run, because the host sends none of the headers with an answer of such code.

- **Styles stand in `app.css`.** A `<style>` element or a `style` attribute has no effect. A script may set `element.style`.
- **No picture loads**, not even one from the site: the icons are drawn in the page. Downloads need no exception.
- **The page is built from elements and text.** The policy does not stop markup that only shows a false interface, so `textElement` and `append` take the place of `innerHTML`, and `npm run check:code` refuses that and its relatives.
- **A browser test in which the page breaks the policy fails.** So does one in which it contacts another site, because the policy does not stop every way to do that: it lets a link open one.

An exception goes to the one address that needs it, and gets a decision record.

A worker obeys the policy that comes with its script, and not the page's.
So `_headers` has a rule for the address of the worker that tries documents: that worker may load scripts of the site, and fetch nothing.
The host joins the values when two rules name one header, and a browser then keeps to both policies.
The page needs no rule for workers, because `script-src 'self'` covers them.
Chromium on Linux warns that it does not know `bluetooth` in `Permissions-Policy`.
It has no Web Bluetooth there, so the warning is harmless.

## Format, lint and types

`npm run check:code` runs two tools and the check of the [layers](#layers), and fails on any finding ([D005](../designs/D005-quality-engineering.md)).

- **Format and lint.** Biome checks every script, stylesheet and JSON file by `biome.jsonc`, which gives the reason for each rule that is off and names what it leaves alone, such as the fixtures. `index.html` and `404.html` are linted and not formatted.
- **Our own rules** are pattern files in `build/lint/`. `no-fixed-wait.grit` refuses a fixed wait in a test. `no-markup.grit` refuses, everywhere but in the tests, the names through which a browser reads text as markup: every name that ends in `HTML` or `HTMLUnsafe`, such as `innerHTML`, and a few others. Its first lines say what it cannot see.
- **Complexity.** A function has a cognitive complexity of at most 15. `build/complexity.json` names the functions of today that have more, most of them in `src/app.js`. The check fails on one that is not listed, and on a listed one that is no longer over the limit. An entry may move to another file with its function, and a test holds the number of entries, so the list only shrinks.
- **Types.** The TypeScript compiler checks the JavaScript in `src/`, `build/` and `tests/` without `strict`, by the types of the kernel, of three.js (`@types/three`, with the same minor version) and of Playwright. The TypeScript files in `src/` it checks with `strict`, by `src/tsconfig.json`, and what the check without `strict` says about them does not count. Today they are `packages.ts`, `library.ts`, `refusal.ts`, `boot.ts`, `update.ts`, the kernel adapter and the session, and the code of `app.js` joins them as it moves ([D002](../designs/D002-architecture.md)). A `.ts` file may hold only what Node can run by deleting the types, so an `enum`, a `namespace` with code and a parameter that makes a property fail. In `app.js` it checks every call of a kernel function, whether on `K`, on a query or on a model. It does not check a value that is handed over without a type, such as the result that `Tx.k` returns, so a new parameter that holds a part says `@param {Part}`. Nor does it check what comes from Node, because its type declarations are not installed.
- **No comment turns a check off.** `biome-ignore`, `@ts-ignore` and their other forms fail the check themselves.

## Layers

`src/layers.json` lists the layers of [D002](../designs/D002-architecture.md#layers), lowest first, with the earlier layers and the packages that each may import.
Most are still empty: `src/app.js` and `src/packages.ts` are layers of their own, which are free of the rules until D002-10 removes them.
`build/check-structure.mjs` reads every script under `src/` with the compiler, and fails on these:

- **Imports.** An import that the list does not allow, for types too; one that does not go through the `index` of the other layer; one whose name is computed; a `/// <reference>` comment; and files that load themselves through others.
- **Files.** A script in no layer, or with another ending than `.js` or `.ts`.
- **Base and core.** A name that ECMAScript does not have, except for five that page and Node share, such as `Blob`. Also the clock, chance, and code made from text.
- **Modules.** One that does something when it is imported, or that changes its own constants or a field of an import. The scripts that the browser starts are named in the list: they may act as they load, and nothing may import them.

The *baseline* in the same file holds what is still tolerated: a file, a rule, how many violations of it, and the work item that removes them.
The check fails on an entry that is no longer true, and on one violation more than it says.

The check knows no types, so it misses, for example, a map that a function changes after it was handed over, and a live object that arrives as an argument.
Its first lines list what it cannot see.

## Where this is going

[D000 Overview](../designs/D000-overview.md) sets the target architecture and the order of work.
[D002 Code architecture](../designs/D002-architecture.md) describes the modules that will replace `app.js`, in the [layers](#layers) above.
Their rules are in the decision records: TypeScript and the build in [ADR-0024](../decisions/0024-typescript-sources-and-a-two-stage-build.md), the layers in [ADR-0025](../decisions/0025-layers-and-a-core-of-plain-data.md), and the document in [ADR-0031](../decisions/0031-definitions-and-instances-that-nest.md).
