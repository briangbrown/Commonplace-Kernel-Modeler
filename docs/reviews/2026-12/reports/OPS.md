# OPS: Testing, delivery and repository hygiene

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

## Summary

Plumbline has one good end-to-end suite and a simple, reproducible build, and nothing connects them: there is no continuous integration (CI), `main` is unprotected, and a push to `main` goes to production untested. The suite is repeatable and executes 85% of the application's code lines, but it checks far less than it executes. Twelve copies of the application, each with one behavior deliberately broken, all passed. One threw an uncaught error on every undo; another never drew the model. The kernel released seven stable versions in 25 days, calls every function Plumbline uses "experimental", and has already removed its central class once; no test guards an upgrade. There is no version identity, release record, rollback plan, license or diagnostic path. Most of this is small work and should precede any large refactor, because it makes a refactor safe.

## Strengths

- **The suite drives the real interface.** Checks use mouse and keyboard events at projected model points and compare volumes to two decimals (`tests/acceptance.mjs:59-90`, `146`).
- **It is repeatable, even under load.** Three in-place runs passed 99 of 99, two of them on a busy machine.
- **Its groups are independent.** Each of the eleven groups passes alone with `--only`. Only checks inside a group depend on order.
- **It applies the production security headers**, parsed from `_headers` (`tests/acceptance.mjs:18-21`), so a content security policy break shows before deployment.
- **The build is reproducible.** Two clean rebuilds gave the committed `vendor.js`, byte for byte.
- **Small attack surface.** Delivery stores no secret; three runtime packages are exactly pinned; `npm audit` reports 0 vulnerabilities.
- **Some GitHub protections are on:** secret scanning, push protection, Dependabot security updates and private vulnerability reporting.

## Findings

### OPS-1: Nothing stands between a push and production

Severity: high · Kind: gap · Verified: yes

Evidence: No `.github` folder is tracked. Read-only GitHub calls: branch protection for `main` answers 404 "Branch not protected"; rulesets are empty; the heads of both merged pull requests have 0 check runs, and pull request 2 has 0 reviews. In a scratch copy with a syntax error added to `app.js`, `npm run build:site` still exited 0.

Detail: The only automatic check is whether the site build succeeds, and that build bundles `vendor.js` and copies files; it never parses `app.js`, so a file that cannot start would deploy. The suite runs only when someone remembers.

Recommendation: Add a workflow that runs on every pull request and on `main`, and a ruleset that requires it. With one maintainer, require the checks but not a second reviewer.

### OPS-2: The suite runs most of the code but misses obvious breakage

Severity: high · Kind: gap · Verified: yes

Evidence: Coverage: 1,880 of 2,212 code lines (85.0%). Eleven copies of the application, each with one behavior broken, passed 99 of 99 with exit code 0; four of them (undo error, rollback, saving, STEP) were re-run in verification with the same result. Two control copies, aimed at behavior the suite claims to check, were caught with 7 and 2 failures.

| Broken behavior | Why it was missed (lines of the test file) |
|---|---|
| An uncaught error on every undo | Page errors do not affect the result (OPS-3) |
| A refused action no longer rolls back its earlier steps | The refusals tested fail at the first step |
| Save and every export button do nothing | Exports are read through `plumbline.exportText`; no download is checked |
| STEP contains only the root model (1 solid instead of 9) | Only the header and a minimum length are checked (`:409`) |
| STL ignores part of each group's placement | Same (`:410`) |
| Paint is lost on one half when a painted face is split | The paint check never splits a face (`:489-494`) |
| The Delete key does nothing | Never pressed |
| Units and theme are forgotten on reload | Never checked |
| Negative lengths become positive | No negative input (`:113-117`) |
| Rotation no longer snaps to 15° | The angle is typed (`:529`) |
| Mouse orbit and pan do nothing | Only touch camera movement is tested (`:649-663`) |

Detail: Missed rollback is the serious one. In the broken copy, a push refused after the floor had moved to its own group (forced with an invalid distance) left 1 face and 1 stray group and no undo step; the real application rolled back correctly. The broken behaviors were chosen from coverage gaps, so this shows blind spots, not a general detection rate.

Recommendation: Add a check for each row, rollback and file output first, and validate exports by reading them back (solid count, bounding box, volume). Keep the broken copies as a small scheduled test of the tests.

### OPS-3: Uncaught page errors do not fail the suite

Severity: medium · Kind: bug · Verified: yes

Evidence: `tests/acceptance.mjs:34-36` collects page and console errors, `:690` prints them, `:691` sets the exit code from failed checks only. The copy that throws on every undo printed the error and exited 0. `--only 99` matches no group, reports "0 of 0 checks passed" and exits 0.

Detail: A script would call that run green. When a group throws, its remaining checks are not counted, so the total shrinks (98 instead of 99 in one run). If the application fails to start, the suite does exit 1, but with a stack trace and no summary. Screenshots are saved only with `--shots`.

Recommendation: Fail on any unexpected page error, on an empty selection, and on a check count that differs from the expected one. Save a screenshot and trace for each failure.

### OPS-4: The kernel changes fast, promises little, and no test guards an upgrade

Severity: high · Kind: risk · Verified: yes

Evidence: npm publish dates, all December 2026: 0.1.1 (3rd), 0.1.2 (7th), 0.1.3 (8th), 0.1.4 (11th), 0.1.5 (13th), 0.1.6 (18th), 0.2.0 (28th), plus one preview of 0.2.0. Kernel decision 306: "most of its surface is experimental and can change between minor releases". In the kernel's recorded API surface, 1 of the 290 names on its public and experimental entries is `public`; all 22 names Plumbline uses are `experimental`, and 440 type declarations name 2027-Q2 as their stability target. The migration guide shows that 0.2.0 removed the mesh class.

Detail: The stated rhythm is a weekly Friday release of all eight packages at one version; in practice gaps ran from 1 to 10 days. Renames were marked in 0.1 releases first, but the new `Model` class arrived only in 0.2.0, with no overlap; security fixes go only into the latest release, so staying on 0.2.0 is not safe either. The migration guide relies on type checking to report removed names, which Plumbline lacks: the bundle exposes the kernel as one namespace, so a removed function is `undefined` when used rather than an error at load. All eight workarounds are still needed at 0.2.0 (KA-6), and nothing would report when one is not.

Recommendation: Add a Node contract suite with one test per kernel function Plumbline relies on, and one per workaround that fails when the kernel closes the gap. Run it on every upgrade, run it nightly against the preview tag as a report only, and upgrade on a fixed rhythm.

### OPS-5: No release identity and no safe way back

Severity: medium · Kind: gap · Verified: yes

Evidence: No tags and no GitHub releases. `package.json` says 1.0.0; nothing in the interface or a saved file states an application or kernel version. A saved file carries `version: 1` (`app.js:105`) that `deserializeDoc` never reads (`app.js:113-127`). Rollback was simulated by giving the autosave a kernel format version this build does not know.

Detail: A bug report cannot be tied to a build. In the simulation the application showed the sample building with an empty status line, and leaving the page overwrote the user's model (DATA-3, critical), so a rollback past a format change destroys work. Each deployment has its own address, but autosave belongs to an origin, so an older address is no fallback for users.

Recommendation: Stamp version, commit and kernel version into the build, an About panel and saved files; tag releases and keep a changelog. Write a one-page rollback procedure, and fix DATA-3 before the first format change.

### OPS-6: What is tested is not what is deployed

Severity: medium · Kind: risk · Verified: yes

Evidence: The test server serves the repository root (`tests/acceptance.mjs:12`, `22-26`). Production serves `dist/`, assembled from five fixed names (`build/site.mjs:5`). Nothing requests a deployed page.

Detail: Once `app.js` is split, a new file missing from that list would pass every check and return 404 in production. The suite uses the committed `vendor.js` while the deployment rebuilds its own; they match today, but nothing enforces it. The test server's header parser ignores path rules and merges all headers into one set (`:20-21`), so the first per-path rule, such as a cache header, would be tested wrongly.

Recommendation: Build first, then test `dist/`, and derive the file list from the build. After each deployment run a short smoke test: page loads, no errors, sample appears, headers correct.

### OPS-7: Fixed file names make updates fragile, and a mismatch hangs the application

Severity: medium · Kind: risk · Verified: partly (the hang yes; how often production could trigger it no)

Evidence: `index.html:188` loads `./app.js`, which imports `./vendor.js` (`app.js:4`). `_headers` sets no `Cache-Control`. With a `vendor.js` lacking one imported name, the page stayed on "Loading the kernel…" with no message.

Detail: Nothing ties one `app.js` to its matching `vendor.js`. If a cache holds one old and one new file, the module fails before any application code runs, so the handler at `app.js:2784` cannot help. An open tab also has no way to learn that a new version exists. `vendor.js` is 4,692 kB, or 1,477 kB with gzip, so long-lived caching is worth having.

Recommendation: Put a content hash in script names, cache those files permanently and always revalidate `index.html`. Add a small separate boot script that shows a readable message when the main module fails, and an "update available" prompt that saves first.

### OPS-8: No unit tests, and the code cannot be loaded without a page

Severity: medium · Kind: gap · Verified: yes

Evidence: `tests/` holds one file. `app.js` touches `window` and the document at top level and calls `start()` on import (`app.js:2607-2609`, `2784`).

Detail: Every check costs a browser. The logic that most needs fast, exhaustive tests, in order:

| Order | Logic | What to test |
|---|---|---|
| 1 | Transactions and undo (`app.js:149-262`) | Rollback after the second or third step; trimming; replace-and-refuse (`:227`), which is never run today and has a known bug (ARCH-23) |
| 2 | Serialization (`app.js:101-127`) | Round trips, damaged input, unknown versions, stored files from every past release |
| 3 | Kernel workarounds (OPS-4) | Including the Follow Me branch for a profile midway on an open path (`:754-761`), never run |
| 4 | Units (`app.js:37-68`) | Negatives, fractions, rounding across a foot, parse-format round trips |
| 5 | Exports (`app.js:2627-2671`) | Mirrored and scaled groups, empty models |
| 6 | Inference ranking (`app.js:1218-1363`) | As a pure function of candidates |

Recommendation: Extract units, transactions and serialization first and test them with Node's built-in runner. Use generated inputs for units, and random edit sequences checked with `validate` for transactions.

### OPS-9: No lint, formatter or type check, though a type check is within reach

Severity: medium · Kind: debt · Verified: yes

Evidence: `package.json` has no such tool or configuration. In a scratch trial, TypeScript 5.9 checking the JavaScript in non-strict mode reported 43 errors. ESLint's recommended rules reported 1 (`toWorld` unused, `app.js:93`), plus 7 functions above complexity 20, 53 lines over 160 characters and 202 lines with more than two statements.

Detail: Without any annotations the type check already notices some upgrade breakage: renaming `K.unite` added 3 errors and renaming one operand of `sweep` added 1. It is partial: renaming the query `massProperties` added none, because the values it is called on are untyped. The dense formatting will make review diffs hard to read.

Recommendation: Require zero lint errors now; fix or annotate the 43 type errors, kernel boundary first, then require zero. Run a formatter once, in its own commit, when the file is split.

### OPS-10: The test tool is an undeclared dependency

Severity: medium · Kind: debt · Verified: yes

Evidence: `tests/acceptance.mjs:10-11` requires `playwright`; `package.json` does not list it. It resolves on the review machine only through the `NODE_PATH` variable; without that, the run fails with "Cannot find module 'playwright'". The README says so.

Detail: `npm install` then `npm test` fails on a fresh clone. The Playwright and Chromium versions are whatever a machine has (1.63.0 here; 1.66.1 is current), so two people can get different results.

Recommendation: Add an exactly pinned development dependency and cache its browser in CI.

### OPS-11: Checks depend on window size and fixed delays, and cover one browser

Severity: medium · Kind: debt · Verified: yes

Evidence: The window is fixed at 1360 × 860 (`:32`). A parametrized copy passed at 1280 × 720 and 1920 × 1080 but failed 6 checks in groups 4 and 5 at 1024 × 700. There are 8 fixed waits of 30 to 450 ms (`:59`, `76`, `269`, `392`, `429`, `435`, `661`, `667`). Only Chromium is launched (`:31`).

Detail: The small-window failures come from the tests: they aim at model points that lie outside the canvas. In group 4 one wheel step leaves the origin 10 px off the left edge. In group 5 the target sits at x = 750 on a canvas 696 px wide, under the side panel; even at the standard size it is only 12 px inside. The 450 ms and 330 ms waits guard timers of 300 and 260 ms, so both could fail on a slow runner, though none did here.

Recommendation: Make the click helper bring its target into view, or fail with a clear message, and replace waits with conditions such as an "autosave written" signal. Run a short core set in Firefox and WebKit and at a small window.

### OPS-12: No license, and required notices may be missing from the site

Severity: medium · Kind: gap · Verified: yes (facts only; not legal advice)

Evidence: GitHub reports no license on a public repository, and `package.json` has no `license` field. The deployed `vendor.js.LEGAL.txt` names three.js only. The kernel package ships its own `LICENSE` and `THIRD_PARTY_NOTICES.md`; neither is copied to the site.

Bundled, by size: kernel 3,433 kB (Apache-2.0), three.js 736 kB (MIT), zod 461 kB (MIT), kernel-step 55 kB (Apache-2.0), earcut 6 kB (ISC).

Detail: Without a license, others have no stated permission to use or contribute to the code. See also DOCS-12.

Recommendation: The owner picks a license. Generate a notices file from the bundled packages at build time, ship it, and fail the build when a package has no recognized license.

### OPS-13: When something fails for a user, nobody can find out

Severity: medium · Kind: gap · Verified: yes

Evidence: Unexpected errors go to the console (`app.js:136`, `228`, `2668`, `2753`, `2756`, `2784`). Edit, export and start-up errors also show a one-line message in the page; preview errors and a failed autosave (`:2604`) do not. There is no `error` or `unhandledrejection` listener.

Detail: There is no error history, no version and no way to send a report, and architects are unlikely to open a developer console. The content policy's `connect-src 'self'` stops scripts from sending data to another origin by ordinary requests. It does not cover every route, such as opening a link.

Recommendation: Keep recent errors and action names in memory and add "Report a problem", which builds a readable local file: versions, browser, graphics renderer, model counts, recent errors, and the model only if the user ticks a box. Send nothing automatically; treat counting crashes as a separate, opt-in decision.

### OPS-14: The committed bundle duplicates the build

Severity: low · Kind: debt · Verified: yes

Evidence: Committed and rebuilt `vendor.js` have the same SHA-256 (`8dfb3908…c4b14769`). The file has been committed once, in `acd3dc9`.

Detail: Committing lets a clone run with no tools, but each upgrade is a 4.7 MB unreadable change in which a tampered file looks like a real one, and adds roughly 1.5 MB compressed to history. Building only keeps history small and makes the lock file the source of truth, but needs `npm ci` to run and the registry at deployment. Doing both, as today, lets the two differ silently, and production uses the rebuilt one.

Recommendation: Build only, once CI exists; until then, have CI rebuild and fail on a different hash. This departs from the brief's committed bundle but keeps its purpose: static files with no server code.

### OPS-15: Dependency updates have no owner or routine

Severity: low · Kind: gap · Verified: yes

Evidence: `esbuild` is `^0.25.0`, locked at 0.25.12; latest is 0.28.2. `three` is 0.181.2 (November 2025); latest is 0.188.0 (December 2026). The kernel accepts three.js from 0.181.2 up to but not including 0.189.0. No update configuration is tracked.

Detail: The caret allows only 0.25 patch releases and `npm ci` obeys the lock file, so the range itself is a small risk; the gap is that nobody is told about updates. `kernel-step` requires the kernel at its exact version, so the two must move together. A trial bundle with three.js 0.188.0 and esbuild 0.28.2 passed 99 of 99 checks with no application change, but that suite does not look at the picture (OPS-17).

Recommendation: Pin esbuild exactly and configure automated update pull requests, kernel packages grouped, monthly for tools and three.js. Do this after OPS-1.

### OPS-16: Standard repository files are missing

Severity: low · Kind: gap · Verified: yes

Evidence: GitHub's community profile scores 28% and finds only a README. Not tracked: CONTRIBUTING, SECURITY, CODEOWNERS, issue and pull request templates, `.editorconfig`, a Node version pin, a changelog, or an agent instructions file.

Detail: A Cloudflare build log shows Node 22.23.4 and the review machine has 22.24.0; nothing pins either. The most useful missing file is the agent instructions file (DOCS-3): kernel constraints and "never edit solids directly" live only in the original brief.

Recommendation: Add, in this order: Node pin, agent instructions, CONTRIBUTING, SECURITY (private reporting is already on), pull request template, a bug form that asks for the diagnostic file, `.editorconfig`.

### OPS-17: No check looks at the picture

[added in verification]

Severity: medium · Kind: gap · Verified: yes

Evidence: A copy of the application whose only draw call (`app.js:1088`) was removed, so the canvas stays blank, passed 99 of 99 checks with exit code 0. Screenshots are optional and are never compared (`tests/acceptance.mjs:76`).

Detail: The checks read the kernel's model, the camera's projection and the page's text, never the canvas. Missing faces, wrong colors, lost shadows or a broken three.js upgrade could all pass.

Recommendation: Add a few tests of the drawn image: first that the canvas is not uniform and that chosen pixels show the expected face, edge and background colors. Then add a small set of reference images from the software renderer, compared with a tolerance on one fixed platform.

## Measurements

Numbers given in a finding are not all repeated. The machine (4 cores, software renderer) was shared with other reviewers, so times are indicative only.

| Metric | Value | Method |
|---|---|---|
| Suite in place, first two runs | 99 of 99, exit 0; 83.0 s and 94.1 s; identical output | Load 6 to 10 |
| Suite in place, verification run | 99 of 99, exit 0; 60 s; one detail differed by one character (saved model 81,223 against 81,222) | A second suite ran beside it |
| Code lines run | 1,880 of 2,212 (85.0%) | V8 coverage, captured before each navigation; a line counts when at least 80% of its characters ran |
| Lowest coverage by section | Files 68%, input 78%, interface 78%, units 80% | Same |
| Transfer size of `vendor.js` | 4,692 kB raw, 1,477 kB gzip, 1,150 kB Brotli | Maximum compression, local |

## Opportunities

In recommended order; items 1 to 6 should precede any split of `app.js`. Effort is S, M or L.

1. **Make the suite honest (S).** Fail on page errors, empty selections and missing checks; declare Playwright.
2. **CI and a protected `main` (S).** Build, lint, the suite on `dist/`, then a ruleset.
3. **Close the known gaps (M).** Rollback, export content, Save and Open first, because they protect user work; then the drawn image.
4. **Repository baseline (S).** License, notices, Node pin, agent instructions, SECURITY, CONTRIBUTING, templates.
5. **Kernel contract suite and workaround register (M).** Runs in Node and turns an upgrade into a report. It also specifies the kernel adapter (KA-2).
6. **Type check as a gate (M).** Clear 43 errors, then require zero.
7. **Release identity (S).** Version and commit in the build, About panel and files; tags, changelog, rollback page.
8. **Hashed files, cache rules and an update prompt (M).** Removes the mismatch hang.
9. **Unit tests by extraction (L).** Units, transactions and files leave `app.js` with tests attached.
10. **Deployment smoke test (S).** One page load per preview and production deployment, checking headers and errors.
11. **"Report a problem" (M).** A local diagnostic file, paired with the bug form.
12. **Random edit testing (M).** After each generated operation, check `validate`, undo to the start, redo, save and reload.
13. **Model library with a record (M).** Real models and every past file version, reopened on each change.
14. **Automated dependency updates (S).** Grouped kernel updates, once items 2, 3 and 5 can judge them.
15. **More browsers and a speed trend (M).** Firefox and WebKit core set; edit times reported per change, blocking only once the noise is known.

## Questions for the owner

1. Which license, and are outside contributions wanted?
2. Should a merge to `main` keep deploying to everyone, or should production follow a release tag, with `main` on a preview address?
3. How closely should Plumbline follow the kernel: every release, monthly, or only when a fix is needed?
4. Is "nothing leaves your browser unless you send it" a promise to users? It rules out automatic error reporting.
5. Which browsers and smallest window size are supported?
6. Should the version drop from 1.0.0 to 0.x until the file format is declared stable?
7. Is it acceptable to stop committing `vendor.js`, so that running from a clone needs `npm ci` and a build?

## Not verified

- Production behavior: the site is not reachable from the review machine. Not checked: cache headers, compression, whether `_headers` is applied, whether a deployment switches all files at once, and how long old deployments remain.
- Cloudflare project settings, including preview access and rollback control. The README says every branch gets a preview; neither merged pull request shows a Cloudflare check.
- GitHub Actions settings (request refused here) and the Dependabot alert list.
- Whether a failed download of `vendor.js` hangs the page as a mismatched one does.
- The suite on a hosted CI runner, a real graphics card, Firefox, Safari or a touch device.
- Whether three.js 0.188 changes how the model looks.

## Appendix A: What the 99 checks cover

| Area | Covered | Not covered (lines of `app.js`) |
|---|---|---|
| Line, Rectangle, Circle, Arc | Typed sizes, faces formed, split top, corner contact for rectangles | Free-hand sizes, snap to square, corner contact for lines (`:371-383`), refused outlines |
| Push/Pull, Offset | Volumes, through cuts, drag, repeat | Preview content, flush and level snapping, refusal with rollback, outward offset |
| Move, Rotate, Scale | Axis lock, copies, `4x`, `/2`, typed values, grips by type and drag | Free rotation and its snap, rotated copies, retyping a distance after a move (`:1974-1977`), scaling with nothing selected (`:2121-2128`) |
| Follow Me | Closed and open paths, curved refusal | Profile midway on an open path |
| Eraser, Paint, Tape | One edge, one face, one distance | Erasing faces or groups, painting groups, removing paint |
| Select | Click, double, triple, both window directions | Box selection of groups (`:1571-1575`), select all, Delete |
| Groups | Enter, leave, subtract by button; union, intersect, explode and make unique through the API | Those four by button, rename (`:531`), outline list, explode into an empty model (`:544-546`), Booleans on shared definitions (`:560-563`) |
| Inference | Endpoint, Midpoint, On Edge, On Face, axis, level; hidden corner, dwell, Shift | Center, From Point, edge meets axis |
| Camera | Wheel once, two-finger touch, zoom to fit | Mouse orbit and pan, Orbit and Pan tools, view buttons |
| Files | Reload, API round trip, one foreign file | Save and Open controls, damaged files, old versions, full storage, export content |
| Interface | Theme color change, meters, some info values | Millimeters on screen, preferences on reload, keyboard-only use, small windows, the drawn image |

## Appendix B: What should gate a merge

| Stage | Content | Expected time |
|---|---|---|
| Every pull request, required | `npm ci`; lint; type check; Node tests (units, transactions, files, kernel contract); build; size limit; acceptance suite on `dist/`; notices check | Suite 60 to 94 s here |
| Every pull request, reported | Preview smoke test; Firefox and WebKit core set; edit-speed comparison | Not measured |
| After merge | Smoke test of production | Seconds |
| Nightly, not blocking | Random edit sequences; contract suite against the kernel's preview tag; deliberately broken copies | Set by a budget |

## Appendix C: Kernel project practices worth adopting

Not worth copying at this scale: six test shards, a merge queue and sixteen workflows. Commit sign-off matters only if outside contributions are invited.

| Practice | Where in the kernel repository | Adopt here? |
|---|---|---|
| One required CI workflow with stable check names, read-only permissions and cancelled stale runs | `.github/workflows/ci.yml` | Yes, now |
| The validator judges random edit sequences; failures are shrunk and committed; long runs at night | Decision 018 | Yes, through Plumbline's own operations, after unit tests |
| A public record of each case's outcome that may improve but not regress | Decision 305 | Yes, small: a folder of real models with expected results |
| Known limitations, one per file, each tied to a test | `docs/limitations/` (9 live) | Yes: this is the pattern for the workarounds |
| Numbers that may only fall, such as file size | `check:ratchets` | Yes: it suits shrinking `app.js` |
| Testing the built package as a consumer uses it | `scripts/kernel-package-smoke.mjs` | Yes: the same idea as testing `dist/` |
| Release from a tag, with approval and written notes | `docs/RELEASING.md` | Yes, simplified |

## Refuted in verification

No finding was removed. These draft claims were corrected:

- "Logs are byte-identical": true of the first two runs; a third differed by one character in a saved file's length, with the same results.
- OPS-5 rated high: lowered to medium. The part that destroys work is rated as DATA-3; missing identity and procedure remain.
- "Breaking changes come after one release of deprecation notices" (OPS-4): true of renames only. The replacement for the removed central class first appeared in 0.2.0 itself.
- "The type check reports a renamed query field" (OPS-9): not reliably. One renamed query went unnoticed.
- The failures at 1024 × 700 might be a usability problem (OPS-11): they are test assumptions; the targets lie outside the canvas.
- "Errors go to the console only" (OPS-13): edit, export and start-up errors also show a short message in the page.
- "Unknown whether three.js 0.188 or esbuild 0.28 works" (OPS-15): a trial build passed the suite.
