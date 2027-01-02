# Testing

How Plumbline is tested, and how to add a test.
This is a living document: a change that makes a statement here untrue also changes the statement.
[D005](../designs/D005-quality-engineering.md) holds the reasons and what is still to come.

## Commands

| Command | What it does |
| --- | --- |
| `npm test` | Runs the Node tests, then the browser tests. |
| `npm run test:node` | Runs every `*.test.mjs` file under `tests/` in Node, without a browser and without the tests in [quarantine](#quarantine). For one file: `node --test tests/core/undo.test.mjs`. |
| `node tests/random/run.mjs 17` | Plays the [random edits](#random-edits) of seed 17, and shortens them when they fail. It takes a stored sequence too. |
| `npm run models:update` | Draws the models of the [model library](#the-model-library) again, and stores those that are new or got better. |
| `node tests/quarantine.mjs` | Runs the tests in quarantine, and no other. |
| `node build/coverage.mjs coverage` | Reports which code the tests ran, from what they noted in the folder `coverage`: [Coverage](#coverage). |
| `npm run test:browser` | Runs every browser test, and checks that none was lost. |
| `npm run test:engines` | Runs the browser tests in [Firefox and WebKit](#firefox-and-webkit). |
| `npm run test:defects` | Breaks a copy of the application in known ways, and demands that the tests notice each. `node tests/defects/run.mjs undo-throws` runs one. With `--whole` every browser test runs on each copy, which takes hours on one machine. |
| `npx playwright test groups` | Runs the browser tests of one file, `groups.spec.mjs`. |
| `npx playwright test -g "wheel"` | Runs the browser tests whose title matches. |
| `npx playwright show-trace <trace.zip>` | Opens the trace of a failed test. |

These flags work with `npx playwright test`, and after `npm run test:browser --`.
Name a file or a title only with `npx playwright test`: `npm run test:browser` counts the tests, and reports the others as lost.

| Flag | What it does |
| --- | --- |
| `--project=full` or `--project=small` | Runs everything at 1360 by 860, or the core set at 1024 by 700. Without it, both run. |
| `--trace off` | Records no trace, which is faster. |
| `--workers 1` | Runs one test at a time. The default is 4. |
| `--headed` | Shows the browser. |
| `--list` | Lists the tests and runs none. |
| `--shard=1/6` | Runs the first of six equal parts, as each of the six `browser` jobs on GitHub does. |

## The Node tests

They need no browser, so they are quick and say exactly what went wrong.
Test here everything that needs no page, no pointer and no browser storage.

| Files | What they test |
| --- | --- |
| `tests/core/` | The document, the units, undo and the operations of `src/app.js`. `seam.test.mjs` also lists the names that this code may take from the page, and allows none of a later section. |
| `tests/adapter.test.mjs` | The [kernel adapter](README.md#the-kernel-adapter) by itself: what an edit, a refusal, undo and a start answer |
| `tests/session.test.mjs` | The [session](README.md#state): what it does when it hears the events of the core, without the application |
| `tests/random.test.mjs` | [Random edits](#random-edits): twenty seeds, and every stored sequence |
| `tests/models.test.mjs` | The [model library](#the-model-library): no saved model got worse |
| `tests/contract.test.mjs` | The kernel behavior that Plumbline relies on, with the cases in `tests/contract/`, and that the code table of the adapter is complete. `contract.spec.mjs` runs them in the browser. |
| `tests/kernel-floor.test.mjs` | That the oldest kernel which a saved file asks for reads all of it, on the models of `tests/contract/scenarios.mjs` |
| `tests/site.test.mjs` | The files that are deployed, the headers and the two copies of the policy, how long each file may be kept, that two builds are the same, that a change renames only the files that lead to it, what is in each library file, and the license rule |
| `tests/names.test.mjs` | How a file gets its name from its content, also when two name each other |
| `tests/privacy.test.mjs` | The words of the privacy page's promise, and the links to the page |
| `tests/serve.test.mjs` | That the local server answers as the host does |
| `tests/smoke.test.mjs`, `tests/release.test.mjs` | That the smoke test and the release check find each fault, what the move of the live site pushes, and what the release workflow and the rulesets must contain. `smoke.spec.mjs` tests what the smoke test sees in the browser. |
| `tests/workflows.test.mjs` | What every workflow on GitHub must keep to, that the container for development has the same version of Node, and what the workflow Pictures saves |
| `tests/dependencies.test.mjs` | That every package, action and container image has one exact version, that the lockfile takes each package from npm's registry, and that the update bot groups its pull requests and stays within what the kernel accepts |
| `tests/reader.test.mjs` | That the strict reader opens every saved file in `tests/fixtures/`, and refuses a file with one thing wrong, with the right code and place |
| `tests/runner.test.mjs` | That the worker which tries a file also makes the display of each part before it says that the part is done |
| `tests/kernel-requests.test.mjs` | That each [kernel request](kernel-requests.md) has a case, and that its state is true for the installed kernel |
| `tests/hook.test.mjs` | That the browser tests use only the test hook |
| `tests/count.test.mjs` | That no browser test was lost: it lists them, and compares each file with `tests/scenarios/count.json`. And that the limits of the engines are those that the documents name. |
| `tests/check-code.test.mjs`, `tests/structure.test.mjs`, `tests/check-docs.test.mjs`, `tests/doc-tables.test.mjs` | That the checks of code, layers and documents find each fault put into a copy |
| `tests/defects.test.mjs` | That each [seeded defect](#seeded-defects) is still there, fits the code and names tests that exist, and that their runner tells each one that the tests do not notice |
| `tests/quarantine.test.mjs`, `tests/nightly-issue.test.mjs` | That a test in quarantine is skipped and counted, and that a failed nightly run is told in one issue |
| `tests/early-warning.test.mjs` | What the report and the issue of the [early warning](#the-early-warning) say, on made-up results, and which packages it replaces |
| `tests/coverage.test.mjs` | That the [coverage report](#coverage) finds what ran at its place in the sources, a built script included |
| `tests/review-evidence.test.mjs` | The files kept with the December 2026 review |

The tests in `tests/core/` reach the application only through `createCore()` in `tests/core/seam.mjs`, the *seam*.
It loads sections 1 to 5 and 13 of `src/app.js` without a page, with what `src/app.js` imports, and hands out plain data.
D002-5 will make it return the real core, and these tests stay as they are.

```js
test('a box pushed up by a foot holds a foot more', async () => {
    const core = await createCore();                         // a new, empty document
    await box(core, 0, 0, 4, 4, 4);                          // from helpers.mjs, in feet
    const top = faceToward(core, UP);
    await ok(core.run('push', { face: top.id, distance: FT })); // fails the test when the edit is refused
    assert.equal(ft3(core.read().definitions[0].volume).toFixed(2), '80.00');
});
```

`core.run()` answers `{ ok: true, value }` or `{ ok: false, message }`, and `core.read()`, `core.faces()` and `core.edges()` describe the model.
Lengths are in meters.

### Tests of limitations

A comment such as `// Limitation: explode-needs-closed-solids` above a test, here or in a scenario, names an entry of the [list of limitations](../limitations/README.md).
Such a test asserts what a user would rather have otherwise.
When it fails, the limit moved: correct the entry, or retire it, in the same pull request.
`npm run check:docs` compares the comments with the entries.

## The model library

`tests/models/` holds models that an architect would draw, or that once went wrong.
Each is there three times:

| Where | What |
| --- | --- |
| `models.mjs` | What it holds, and the edits that draw it, which go through the seam |
| A file with its name, such as `studio.json` | The document that the application saved after these edits |
| `records.json` | Its *record*: what the strict reader, the kernel and the drawing find in it |

The test opens each document, saves it, reads that save, and compares it with the record.
It does the same with the model drawn anew, so a change of an operation shows too.
A record may improve, and never regress.
`measure.mjs` holds the rule of each number:

| Number | Rule |
| --- | --- |
| Problems that `validate` names, faces and edges that are not drawn | May only become fewer |
| Solids and open shapes, as the kernel counts them: a solid with a flat face or a line on it is open | An open shape may become a solid. Otherwise both stay. |
| Groups and copies | Stay |
| Places: the name of each placed group or copy, and the box around it | Stay, as the bounds do. So a copy inside the whole that moved is noticed. |
| Paint: for each group and color the number of faces, their area and the middle of them | Stays. So a color that went to another face is noticed. |
| Volume of all that is placed | Stays, up to a billionth: the last digits depend on the order of a sum, far from the origin by 3 in ten billion. It may grow where an open shape became a solid. |
| Bounds | Stay, up to a ten-millionth of a meter, a tenth of the distance at which the kernel takes two points for one |
| Faces, edges, corners | May change together with an improvement. Alone, no rule can tell whether the change is good, so the test fails and a person looks at it. |

A failure names the model and each number, before and now.
A model that got better passes, and the run says so.

- `npm run models:update` stores what is new or better, and refuses the rest.
- When you looked at a refused one and it is right, name it: `npm run models:update -- --accept studio`. Say why in the commit.
- To add a model, add it to `models.mjs`, run the command, and check the numbers in `records.json` by hand: they become what every later version must reach.

These documents may be replaced.
The files in `tests/fixtures/v1/` may not, because they are what people have.

## Random edits

`tests/random/` makes sequences of 18 to 32 edits and plays them through the seam.
`generate.mjs` makes a sequence from a seed, as plain data, and never looks at the model.
A step names what it acts on by its place, for example the face at a point that looks along a direction.
So the steps that are left still mean the same when others are taken out.
A step whose thing is gone counts as refused.

| When | What is checked |
| --- | --- |
| After each step | `validate` finds nothing, and no point is there that no line reaches. The undo list holds every edit. A refused step changed neither this list nor the model. An accepted one changed the model, unless it is one that can find everything as it would make it, such as a line drawn twice. |
| After an erase and a new group, in the model and in the group | `erased.mjs` looks by place, never by id. What was to go is gone. Every other line is there, and every other face that had no such line. A face from which only shapes went that were drawn on it, each with its outline, is whole again, with its sides. Not checked where [the kernel can take a face along](../limitations/live/arched-shape-on-a-single-face.md): an arc in a face that no face of another plane meets, a face with four sides of which one is an arc, at a round recess or bay or where pieces of a circle go, and a circle that begins where another line ends, that a loose line crosses or that another circle touches. |
| After a copy of loose shapes, and a count | There are as many groups as before, and the copied faces are there. |
| At each undo and redo, also within the sequence | The model is as it was. |
| At the end | Every step is undone and made again, and the saved model opens as the same model in another document. |

Models are compared by shape, paint, names and matrices, never by id.
Undo and redo may differ in one way, which is a defect of the kernel: [a line that hangs into an opening](kernel-requests.md#undo-keeps-a-line-that-hangs-into-an-opening).
`differenceAfterUndo()` in `play.mjs` says what it leaves out for that line, and for no other.

A failure prints its seed and a command.
The command `node tests/random/run.mjs 17` leaves out steps as long as the same check fails after the same kind of step.
Then it writes what is left to a file in `tests/sequences/`, with the seed, the commit and what failed.

1. Repair the defect.
2. Run `npm run format`, and commit the file with the repair. It is played on every pull request from then on.
3. When the repair has to wait for another work item, add `"known": "D014-2"`, with the id of that item. The sequence must then fail as it did, until the repair removes the line.

A file is played from its steps, so a change to `generate.mjs` does not touch it.
The seed in it gives the whole sequence only at its commit.

## The nightly run

`.github/workflows/nightly.yml` runs every night on `main`, and by hand from the Actions page.

| Job | What it does |
| --- | --- |
| `random-edits` | Plays new seeds for ten minutes, counted up from the number of the run |
| `quarantine` | Runs the tests in quarantine |
| `defects` | Runs every browser test on each copy with a [seeded defect](#seeded-defects), shared by thirteen machines |
| `firefox`, `webkit` | Run every browser test in [that engine](#firefox-and-webkit) |
| `tell` | Tells of a failure |

It blocks nothing.
A failure is told in one issue, "The nightly run failed": `build/nightly-issue.mjs` opens it, or adds a comment while it is open.
The shortened sequences are kept with the run, as the artifact `failed-sequences`.

To add a job, give it an output `report`, which `tell()` in `build/issue.mjs` writes, and add the job to `needs` of the job `tell`.
A job that runs in parts gives one output for each part, `report_1` and so on.
A part that passed gives an empty one, so the issue can name a part that gave none.
A report over 6,000 characters is cut, and more than ten reports share 60,000 characters equally.
Only `tell` may write issues, and it runs no test.

## The early warning

`.github/workflows/early-warning.yml` runs every Monday on `main`, and by hand.
A pull request that changes it or `build/early-warning.mjs` tries it, without an issue.
It builds the kernel from the newest code of its project, which no release holds yet, and runs the contract suite and the cases of the [kernel requests](kernel-requests.md) on it.
It gates nothing.

One issue, "What the kernel's newest code would change", holds the report of the last run.
The workflow opens it when there is something to tell, and replaces its text each week.
Close it only to have a new one: the next run that finds something opens it.

- A test that fails there is no fault of today. The [upgrade runbook](../runbooks/upgrading-the-kernel.md#steps) says what each failure means, once a release brings the change.
- Of each test the first eight lines are told. Names that Plumbline uses and that are gone come first.
- Requests with the state Built upstream are expected to be answered there, and share one paragraph. So do refusal codes that changed alike.
- The test that all kernel packages have one version is left out, because the version on `main` is that of no release.
- When the kernel needs a package that is not installed here, the report names only that, and nothing was tested.
- A build that fails is a report too. The run itself fails only when it could make none.

The job `try` runs code that nobody here has read, so it gets no token and no right to write, and stores no cache.
One risk is left: code that took over the machine could still save a cache, which later runs on `main` would use.

To try it yourself, build a checkout of the kernel as the step `build` of the workflow does, then run `node build/early-warning.mjs <its folder>`.
This replaces the kernel's packages in `node_modules/`, and `npm ci` puts them back.

## Quarantine

A test that fails with no cause in the change is listed in `tests/quarantine.json`, with an issue that says what was seen:

```json
[{ "file": "tests/scenarios/view.spec.mjs", "title": "the wheel zooms toward the cursor", "issue": 123 }]
```

The gate then skips this test and no other, and the nightly run plays it.
It still counts in `count.json`.
A seeded defect that names it still runs it, because it has to notice the defect.
`npm run check:code` fails on a sixth entry, on one without an issue, and on one that does not name exactly one test.
A Node test in a `describe` goes by its title, or by the title of the `describe` and its own when another test has the same. A whole `describe` is no entry.
To run a listed browser test yourself, use `node tests/quarantine.mjs`, because the other commands skip it.

## The browser tests

They run on Playwright's test runner, in headless Chromium with software drawing, and in [Firefox and WebKit](#firefox-and-webkit).
`playwright.config.mjs` holds the settings.
`tests/scenarios/` holds one `*.spec.mjs` file per subject, and `app.mjs`, which they all use.
`stored.mjs` holds what the tests of saving share, such as how to fill the browser's storage.
Each test opens the application afresh with empty storage, so tests do not depend on each other and run side by side.
They run on `dist/`, the site as it is deployed, and each run builds it first.
`build/serve.mjs` serves it with the response headers of `_headers`, so every test runs under the content security policy.
The fixture `violations` in `app.mjs` lists what any page of a test did against it, and each contact with another site.

The **core set** is every test with the tag `@core`: one for each tool, in `tools.spec.mjs`, the colors of the view, a start with late styles, and the keyboard, the wheel, the focus, saving, opening, restoring and an update of the site.

### Firefox and WebKit

`playwright.engines.mjs` runs the same tests in the two other engines.
It is a configuration of its own, so that `npm test` needs Chromium alone.

| Project | Runs | When |
| --- | --- | --- |
| `firefox-core`, `webkit-core` | The core set | On every pull request, in the two jobs `engines` |
| `firefox`, `webkit` | Every test, among them the cases of the kernel contract in a page | Every night |

```sh
npx playwright install firefox webkit   # once
npm run test:engines -- --project=webkit-core
npx playwright test --config playwright.engines.mjs --project=firefox groups
```

- **Firefox needs a screen on Linux.** Without a window and a graphics card it has no WebGL 2, so the tests open its window. On a computer without a screen, put `xvfb-run --auto-servernum --server-args="-screen 0 4000x3000x24"` before the command, as GitHub does. The pointer of such a screen rests in its middle, and on a small one that is inside the windows. Then each window that another test opens makes the page believe that the pointer left it, and the label at the pointer goes.
- **The header Cross-Origin-Opener-Policy is left out** for these two engines. It makes them start a page in another process, and then Playwright sometimes waits for ever for the page to open. `tests/site.test.mjs` tests the header.
- **What an engine cannot do** is an entry of `tests/scenarios/engines.mjs`, by tag, file or title. The tests it names are skipped in that engine, and each entry is a row under [what is not tested in every engine](../limitations/browsers-and-devices.md#what-is-not-tested-in-every-engine). `tests/count.test.mjs` fails when the two differ, or when an entry names no test.
- **A test that sends touches** has the tag `@touch`, because Playwright can send drags and several fingers only to Chromium.
- **A double-click in Firefox waits for the work on its first press.** Playwright sends the second press there only when the page has handled the first. When that work takes more than about 380 ms, as it can on a slow machine, the two count as single clicks. A test that fails so says nothing about Plumbline: a hand does not wait.
- **A picture of the page** comes from `app.screen()`, never from `page.screenshot()`. It waits for the frame that the browser shows, and forgives the style sheet that Playwright adds to the page in WebKit for each picture.
- **A file with a hash in its name stays in the browser,** and WebKit then does not ask for it again, not even when a test stands in for it. Stand in before the first visit, or answer with `cache-control: no-store`.
- **A failure in one engine** is a defect of Plumbline, a mistake in the test, or a limit of the engine. Repair the first two for all engines. Only the third becomes an entry.

### Adding a scenario

Add a test to the file of its subject, and raise that file's number in `tests/scenarios/count.json`.

```js
test('a window cuts through a wall', async ({ app }) => {
    await app.open();                          // an empty model; '?sample' opens the sample building
    await app.box(20, 1, 9);                   // set-up, without the pointer
    await app.press('r');                      // from here on, as a user does it
    await app.click([4, 0, 3]);                // points are in feet: x, y, z
    await app.hover([6, 0, 5]);
    await app.type(`4',4'`);
    await app.press('p');
    await app.click([6, 0, 5]);
    await app.hover([6, 2, 5]);
    await app.type(`1'`);
    const m = await app.model();
    expect(m.volume, 'the opening is 16 ft³').toBeCloseTo(180 - 16, 2);
    expect(m, 'one closed solid').toMatchObject({ solids: 1, open: 0 });
});
```

- The title and the text given to `expect` say in plain words what must be true. The report shows them.
- For the core set, add `{ tag: '@core' }` after the title, and raise `core` in `count.json` too.
- Never wait a fixed time. Every action of `app` ends when the edit is made and drawn. `app.idle()` also waits for the autosave and for a point about to be remembered.
- A click, a wait for the page and an expectation that waits, such as `expect.poll`, fail after 20 seconds. So a broken application fails a test soon, and does not hang it, and a slow machine fails none.
- Plumbline takes two clicks at one place within 0.38 s for a double-click. Use `{ count: 2 }` when you mean one. Two calls of `app.click()` never make one, because the second waits.
- A typed size takes its direction from the pointer. Point where nothing else snaps, or lock an axis.
- `app.notices()` gives the notices over the viewport with their buttons, and `app.choose('Close')` clicks one. They lie over the top of the view: point below them.
- `app.parts()` reads the saved model with the kernel, in Node, for a question that `app.model()` does not answer.

### Recorded input

`tests/recordings/` holds input that depends on its timing or on its exact order, such as a second finger that lands 45 ms after the first.
Each file is one recording, and `replay()` in `tests/scenarios/recording.mjs` plays it.

```js
test('a held Ctrl copies', async ({ app }) => {
    await openForReplay(app);              // in place of app.open()
    await app.box(6, 4, 3);
    await app.press('Control+a', 'g', 'm');
    await replay(app, 'control-held-between-clicks');
    expect((await app.model()).groups).toHaveLength(2);
});
```

| Member | Holds |
| --- | --- |
| `about` | What happens, in a sentence |
| `made` | How the file was made: on which device, or by hand |
| `view` | Width and height of the view it was made in, in pixels |
| `events` | The events in order. Each has a `time` in milliseconds from the start, and a `kind`. |

| `kind` | Its other members |
| --- | --- |
| `down`, `move`, `up` | `x`, `y` from the center of the view, in pixels. With `"device": "touch"`, an `id` for the finger. Without, it is the mouse, and `button` names another than the left one. |
| `lost` | `"device": "touch"`: the system takes all fingers away |
| `wheel` | `x`, `y`, `dx`, `dy` |
| `key down`, `key up` | `key`, as the browser names it. A second `key down` without a `key up` is a repeat. |

The player stops the clock of the page and moves it on by the recorded times.
So the application sees the recorded times on any machine, and the test waits for none of them.
A recording holds positions, times and keys, and nothing else.

### What fails a run

| Rule | Where |
| --- | --- |
| An error on the page, thrown or written to the console | `app.finish()`, after every test |
| Anything that the content security policy blocked | The fixture `violations`, after every test |
| A contact with another site: a request, a socket, a link element that names one, or the start of a connection of another kind | The same, with the fixture `elsewhere`: a proxy on this computer that stands for every other site |
| A problem that the kernel's `validate` finds after any edit, undo or redo | `app.finish()` |
| A point that the pointer cannot reach on the canvas, by its coordinates | `app.at()` |
| A command line that matches no test | The runner, and `selection.mjs` when only one of several files is missing |
| A number of tests that differs from `count.json`, or a project without tests | `tests/count.test.mjs`, and `count.mjs` in a whole `npm run test:browser` |
| A test that did not run, and is neither in quarantine nor left out by its engine | `count.mjs`, only in `npm run test:browser` and `npm run test:engines` |
| A forgotten `test.only` | The configuration |
| A use of `window.plumbline` outside the test hook | `tests/hook.test.mjs` |
| A fixed wait, or an action that `app` does not have | `npm run check:code` |

A failed test is never run again by itself: a retry would hide a race.

### When a test fails

`test-results/` holds a folder for each failed test, with a screenshot of the end and a trace: every step with the page before and after it.
On GitHub, a failed run offers the same folder as an artifact, `browser-test-results-` and the number of the part, or the name of the engine, that failed.

## The test hook

`window.plumbline` has members for tests and older ones for the console.
Tests use only these, nearly always through `app.mjs`.
Points and lengths are in meters here, and every answer is a copy.

| Member | Answers |
| --- | --- |
| `ready` | A promise, fulfilled when the start is done |
| `drawn()`, `idle()` | A promise, fulfilled when no document is being opened, the queue is empty, the view drawn and the panel complete; `idle()` also waits for the autosave and the snap timer |
| `read()` | The model: `root`, `definitions` with counts, volume and bounds, `instances` with definition, name and matrix |
| `session()` | Tool, edited group, units, selection, undo and redo depth, status line; `save` is the state of saving, one of the five under [Autosave](README.md#autosave) |
| `screenOf(point)` | Where a point is on the page, and in `onCanvas` whether the pointer reaches it there |
| `run(name, args)` | The result of an operation: `line`, `arc`, `rectangle`, `push` or `paint` |
| `open(file)`, `save()`, `export(format)` | What the Open, Save and export buttons do, without a file dialog |
| `view(name)` | Nothing. Turns to a named view, or fits the model with `fit` |
| `problems()` | What `validate` found. The first call starts the checking, so users pay nothing |
| `errors()` | Uncaught errors since the page started |

`run` and `open` answer `{ ok: true, value }` or `{ ok: false, error: { message } }`.
To let a test set up something new, add a line to `RUNNABLE` in section 14 of `src/app.js` and a set-up function to `app.mjs`.

## Direct scenarios

A scenario acts by pointer and keyboard, because that is what breaks for users.
One that acts through `run` has "direct" in its title, and `app.run()` refuses to work in any other.
The set-up functions of `app.mjs`, such as `app.box()`, use `run` too: a scenario may begin with them, and checks something else.

| Direct scenario | Why |
| --- | --- |
| A refused edit records nothing | No pointer names a face that does not exist |
| The test hook answers with copies | It tests the hook itself |
| Paint is written `#rrggbb` | The interface offers no other value |
| Four scenarios in `undo-integrity.spec.mjs` | They test undo and what a push leaves behind, not how the push is made, and name the face that they push by its id |
| A refused edit is no work that a tab could lose | The refused line ends farther away than a file can hold |

## Pictures

| Kind | File | What it compares | Runs in |
| --- | --- | --- | --- |
| Colors at named points | `colors.spec.mjs` | Hue, strength and lightness at model points: faces, edges, shadows, ground, background and axes | Every run |
| Reference pictures | `reference.spec.mjs` | Eight whole pictures with those in `tests/pictures/` | CI only |

`app.colors()` reads what the user sees at model points.
The colors must hold in every browser engine, so a test compares them with a tolerance and gives its reason.

`reference.spec.mjs` gives the drawing area a fixed size, so a change of a bar's height fails no picture.
A reference picture fails when more than 0.1% of its pixels differ, each by more than about five of 256 steps of gray.
**Your machine does not compare them**, because another processor may draw a little differently.
It draws all eight, so a broken scenario still fails, prints `NOT COMPARED` for each, and keeps them in `test-results/`.

### Renewing a reference picture

References are drawn only on GitHub, and only when the look changes on purpose.

1. Push the change. A picture that is missing or differs fails one of the `browser` jobs. The artifact of that job, `browser-test-results-` and its number, holds a folder per failed picture: a name that ends in `-actual` is the new picture, `-expected` the old one, and `-diff` shows the difference in red.
2. Look at each. If the change was not meant, correct the code.
3. If it was meant, start the workflow Pictures on your branch, from the page Actions. It draws every picture again, and commits those that changed to the branch.
4. Fetch that commit, and look at each picture in it.
5. Give the reason for the new look in the commit's message (`git commit --amend`), and push. GitHub starts no checks for a commit of a workflow, so this push starts them. The pull request shows old and new.

Never commit a picture from your own machine, because another processor may draw a little differently.
To try the comparison there, set `CI=1` and put pictures of your own in the folder, and remove them afterward.

## Coverage

Each run on GitHub reports which code the tests ran: open the run, and see its summary.
The report lists each file, and until D002 makes files of them, each numbered section of `src/app.js`.
It gives the lines that ran in any test, in Node tests and in browser tests, and the functions that never ran.
A line counts only when all of it ran.

It is a report and no gate: the job `gate` does not need the job `coverage`, and there is no limit to reach.
Code that ran can still be wrong, and the [seeded defects](#seeded-defects) measure what the tests notice.

To make it on your machine, set a folder for the notes, and run what you want to know about:

```sh
export PLUMBLINE_COVERAGE=coverage
npm run test:node
npx playwright test groups
node build/coverage.mjs coverage
```

- V8 counts, in Node and in Chromium. Nothing is installed and no code is changed for it.
- Notes add up until you remove the folder, and they hold only for the code that ran: change a file, and the report refuses them.
- What a page ran is taken at the end of a scenario, and before the test opens another address or reloads.
- These stay uncounted, so a function that ran only there is listed as never run: a page that a test closes, a page in a context or browser of its own, a page that reloads itself, what a page does while it is left, such as the last autosave, and what a worker runs.
- An error while the notes are written or handed on is told in the log, and fails no test. The report then lacks what that part ran.
- A built script is reported as the sources in `src/` that its source map names.

## Seeded defects

`tests/defects/defects.mjs` lists ways to break the application that the tests once missed.
For each one, `run.mjs` makes the change in a copy, builds the site there, runs the tests named for it, and demands that an expectation of each fails.
A test that fails on the way to its expectation, for example because the page did not start, does not count.
The gate does this on every pull request, and stops the job after 8 minutes.

The nightly run plays every browser test on each copy, with `--whole`.
The log lists which other tests notice each defect.
Besides what fails the gate, it fails in these cases:

| The report says | What to do |
| --- | --- |
| `these tests hung until their time was over` | The defect made a test wait for something that never came. Let it check what it waits for, so that it fails at once and says why. |
| `these tests fail without a defect`, of the copy `unbroken` | This copy has no defect, so the test is unreliable or needs something that a copy lacks. Repair it first: it proves nothing on the other copies. |
| `Timed out waiting` | The tests of one copy took more than 30 minutes, so some never ran. On most of GitHub's computers they take 11 to 18. See which tests became slow, or raise `WHOLE` in `run.mjs` and the time of the job. |
| `this copy could not be built` | The build fails with this defect. Change what the defect writes. |
| `stopped before these were tested` | The job ended early. Its log says why. |

`--part 2/13` takes every thirteenth copy, from the second, as the second of the thirteen machines does.
With more than 26 copies, add a machine in `nightly.yml`: each has 66 minutes, for two copies.
On a computer that is busy with other work, add `--workers 2`, and `--minutes 40` for more time.

To add one, append an entry, and its `id` to the list in `tests/defects.test.mjs`, which keeps it from being lost.
`find` must occur exactly once in `file`, and each title in `caughtBy` names exactly one test.
`npm run test:node` checks both in seconds.
When a change moves that text, the defect is stale and fails both jobs: update `find` in the same pull request.
