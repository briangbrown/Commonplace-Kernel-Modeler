# SEC: Security and privacy

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

## Summary

Plumbline makes no third-party requests and sends no model data anywhere. Under its content security policy, no injected script ran. The weak point is the opened file, which the app trusts almost completely. A crafted file can put markup into the interface, freeze the tab, switch autosave off, or stop the app from starting on every later visit. Separately, following a `?empty` or `?sample` link overwrites the saved model when the visitor leaves.

The fixes are modest: one strict document reader, text nodes in place of `innerHTML`, a guarded start-up, and loading in a worker with a time limit. The policy can be tightened today without breaking the app, but it cannot replace those fixes. The bundle is byte-reproducible, yet nothing checks it. Plugins, agents and collaboration each need a boundary that does not exist yet.

## Strengths

- **Script is blocked under the real headers** (`_headers:6`). Inline handlers, script elements, `javascript:` links and inline script in nested frames all failed.
- **No model data left the page.** External images, style URLs, style imports, stylesheets, prefetch, external frames, link pings and forms were all refused. The stand-in "other site" received requests only from navigations.
- **Group names are handled safely on screen.** They reach the page only through `textContent`, `.value` and `.title` (`app.js:2563`, `2570`, `2580`, `2592`).
- **No prototype pollution found.** Loaded tables are `Map`s (`app.js:118-126`), and documents with hostile keys left `Object.prototype` clean.
- **A file cannot change the kernel's process-wide tolerances.** The app loads with `tolerances: 'keep'` (`app.js:116`), which ignores the document's own values.
- **The bundle can be verified.** A clean install and build in a scratch copy, done twice, gave a `vendor.js` identical to the committed one (SHA-256 `8dfb3908…14769`).
- **Runtime packages are pinned** exactly, with integrity hashes in the lockfile. `npm audit` reported 0 vulnerabilities, and the kernel package carries build provenance.
- **Useful repository settings are on:** private vulnerability reporting, secret scanning with push protection, and automated dependency security updates.

## Findings

Browser results come from headless Chromium with the real response headers unless stated otherwise. Exact payloads are withheld from this report.

### SEC-1: A face color in an opened file becomes markup in the page
Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:118` (colors read unchecked), `2528`, `2498`, `2564` (color joined into `innerHTML`). Reproduced through the real file input. Details are withheld until D001-1 ships.

Detail: The policy blocks script and external loads, but not other markup, and autosave keeps it. The realistic harm is phishing through a look-alike page or a false interface. No way to carry model data out was found.

Recommendation: Accept only `#rrggbb` or no color, in both the loader and `ops.paint` (`app.js:503`). Build panel rows from text nodes and forbid `innerHTML` with non-constant strings by lint rule.

### SEC-2: One bad file can stop the app from starting on every later visit
Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:2758` (first display runs outside the start-up `try`), `231-234` and `1053-1054` (a display error escapes after the document was replaced), `2607`. Reproduced through the real file input with two kinds of altered file. Details are withheld until D001-4 ships.

Detail: The file replaces the document, the display throws, and the status line stays empty. Until the page is left, Undo restores the previous model and the stored copy is intact, but nothing tells the user so. Leaving saves the bad document over it, and every plain visit then ends at "Could not start". `?sample` does start the app, but leaving it overwrites the slot again, so the stored document is lost either way.

Recommendation: Display a candidate document before committing it and roll back on failure. Put the first display inside the guarded start-up; if it fails, set the stored document aside, start empty, say so and offer the raw data as a download.

### SEC-3: Following a link can destroy the saved model
Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:2749-2761` (`?empty` and `?sample` skip the restore, then autosave is switched on), `2601-2608`. Reproduced: with a 6-face model saved, visiting either address and leaving without an edit left an empty model or the sample building in its place.

Detail: Any site, message or bookmark can carry such a link, and the user gets no warning. Framing is refused, so it takes a top-level visit. Opening a file someone sent has the same effect: it replaces the only stored copy, and Undo is gone after a reload.

Recommendation: Never write to the slot before the user has edited, and never let a session that skipped the restore overwrite it. A separate slot per document removes the problem.

### SEC-4: A very small file freezes the tab
Severity: high · Kind: bug · Verified: yes

Evidence: A file of about 3 KB with one altered value: opening it had not returned after 60 s in the browser. In Node the kernel's `loadModel` accepted it in 0.6 s, and `tessellate` was still running when stopped at 40 s. In the fuzz log, 18 of 3,434 single-value changes hung for over 15 s. The values involved are withheld until the kernel's maintainers have been told.

Detail: Loading and display geometry run on the main thread with no limit, so the user must close the tab. The saved model survives, because the hang comes before the next autosave; a second tab restored it. Rejecting obviously invalid numbers is not enough to prevent it. The kernel's security guide says its loader refuses what it cannot hold, which fails here, and advises running untrusted jobs in a worker with limits, which the app does not do.

Recommendation: Load and tessellate outside files in a worker with time and memory limits and a cancel button, and range-check geometric values first. Report the loader gap upstream through its private channel.

### SEC-5: Documents are accepted without a schema, and some switch autosave off
Severity: critical · Kind: gap · Verified: yes

Evidence: `app.js:113-127`, `2604`, `2621`; 33 altered documents and a control, re-run. After opening one altered file, an edit was made and the page left; the next visit restored the model from before the file was opened. The fuzz counts come from the first reviewer's log and were not re-run.

Detail: That file opens normally, but every later autosave fails with only a console warning, and Save throws. Edits made from then on are lost without notice, which is why this was raised from high. In the fuzz run, 448 altered documents loaded although `validate` finds problems in them, and 129 gave non-finite positions. The app never calls `validate` on a file.

| Hostile content | Outcome |
|---|---|
| one kind of altered file, withheld until D011-1 ships | opens; **autosave and Save fail from then on** |
| Infinity in an instance matrix | opens; STEP refuses; STL contains NaN or Infinity; reload silently changes the matrix |
| matrix of strings, or too few numbers | opens; STEP refuses; STL contains NaN |
| `null` matrix, malformed colors, definitions or mesh | refused; wrong shapes in valid JSON are reported as "not valid JSON" |
| repeated instance ids | opens; one copy is missing from the display and the STL |
| instance id `root` | opens; by the code (`app.js:1033`), it hides ungrouped geometry |
| `__proto__` and `constructor` keys | ignored |
| group name of 3 million characters | opens |
| 20,000 instances (1.5 MB) | opens in 2.1 to 3.6 s; next start took 3.6 to 7.8 s |

Recommendation: Write one strict reader for files, autosave and future network input: types, finiteness, ranges, unique ids, and caps on size, counts and depth, then the kernel's `validate`. Keep the hostile files as fixtures.

### SEC-6: Whatever reaches `main` goes live unchecked
Severity: medium · Kind: risk · Verified: yes

Evidence: README "Deployment" (a push to `main` deploys). GitHub API: `main` is not protected and there are no rulesets; the repository has no workflows. Rebuild test: see Measurements.

Detail: The host rebuilds `vendor.js` from the lockfile, so the committed copy is not what production serves; it is what local users and the tests run. A 4.5 MB minified diff cannot be judged by eye, so a tampered bundle could pass review. The build is reproducible, which makes an automatic check cheap.

Recommendation: Protect `main` with a check that rebuilds, compares hashes and runs the acceptance suite. Alternatively, stop committing the bundle.

### SEC-7: The policy is good, but leaves navigation, styles and inline frames open
Severity: medium · Kind: gap · Verified: yes

Evidence: `_headers:5-11`, and policy variants run against the app. A strict variant (`default-src 'none'`, no `'unsafe-inline'`, no images, `base-uri` and `frame-src` `'none'`, plus `Cross-Origin-Opener-Policy`) started the app and completed Save, STEP, STL and PDF.

Detail: The strict variant blocked injected style rules and style attributes. No variant tested stops every kind of injected markup, so SEC-1 must be fixed in code. The line-by-line assessment and the `'unsafe-inline'` question are in Appendix C.

Recommendation: Move the CSS to a file, drop `'unsafe-inline'` and adopt the strict variant. Adopt Trusted Types once `innerHTML` is gone; today it breaks start-up at `app.js:2442`.

### SEC-8: The policy exists only where the host sends it
Severity: medium · Kind: risk · Verified: yes

Evidence: README "Run it" and `package.json` `serve` use `python3 -m http.server`, which does not read `_headers`. With no headers, nothing limits the SEC-1 weakness.

Detail: Anyone running a local copy, or hosting it elsewhere, has no second line of defense. That server also listens on every network interface by default and serves the whole folder. A `<meta>` copy of today's policy blocked script in a test and broke nothing.

Recommendation: Add the policy as a `<meta>` element too (it cannot carry `frame-ancestors`). Make `npm run serve` bind to localhost and send the real headers.

### SEC-9: `window.plumbline` gives any script on the page full control
Severity: medium · Kind: risk · Verified: yes

Evidence: `app.js:2767-2783`.

Detail: It exposes the live document, all operations, open, export, history and the kernel. That adds no exposure today, because only the app's own script runs. Plugins in the same page would have no permission model: they could read every model, alter history and use the user's storage. Hiding the global would not help, since scripts in one page share everything.

Recommendation: Treat it as a test hook and do not grow it into the plugin interface. Third-party code must run in a separate context and send messages.

### SEC-10: Models sit unencrypted in storage shared by the whole origin
Severity: medium · Kind: risk · Verified: yes

Evidence: `app.js:2484`, `2604`. After use, `localStorage` held the autosave; there were no cookies, session storage or databases.

Detail: The next person using the same browser profile sees the last model on opening the site, and nothing in the interface says so or offers to clear it. Any script ever served from this origin can read it, so documentation, demos or plugins hosted there would share access. Files saved after a reload also carry the kernel's edit record, which can reveal removed work.

Recommendation: Say where work is kept, add "Clear this browser's copy", and serve only the app from its origin. Leave the edit record out of shared files by default.

### SEC-11: Licenses and a security contact are missing
Severity: medium · Kind: gap · Verified: yes

Evidence: No `LICENSE` or `SECURITY.md`. `vendor.js.LEGAL.txt` (188 bytes) names only three.js, while the bundle also contains both kernel packages (Apache-2.0), zod (MIT) and earcut (ISC), as shown by the bundler's own input list.

Detail: Without a license, others have no stated right to use or contribute. The kernel ships a third-party notices file that is not passed on. The shipped notices therefore appear incomplete; this is a reading, not legal advice. Private vulnerability reporting is enabled, but nothing points to it.

Recommendation: Choose a license, generate full third-party notices at build time, and add a short `SECURITY.md`.

### SEC-12: No routine for dependency updates
Severity: low · Kind: gap · Verified: yes

Evidence: No update configuration in the repository. `package.json` allows `esbuild ^0.25.0` (locked at 0.25.12), the one package with an install script. `tests/acceptance.mjs` needs Playwright, which no manifest lists (README says so).

Detail: Security fixes may arrive as pull requests, but no check would tell the owner whether one is safe to merge. The pinned three.js version has no provenance record on npm.

Recommendation: Schedule grouped updates gated by the acceptance suite, pin the test tools, and review the kernel's changes by hand.

### SEC-13: The bundle trips the policy at every start
Severity: low · Kind: debt · Verified: yes

Evidence: One `script-src eval` violation per load, at `vendor.js:14`. Its source is zod's test for dynamic code (`allowsEval` in `node_modules/zod/v4/core/util.js`), brought in by the kernel.

Detail: It is caught and harmless, but would fill a violation report with noise and hide real attacks. zod skips the test when its `jitless` option is set.

Recommendation: Ask upstream to set that option, or set it before the kernel loads, before turning on violation reporting.

### SEC-14: The app sends nothing to anyone
Severity: low · Kind: fact · Verified: yes

Evidence: Every request recorded across two loads, 16 tools, and Save, STEP, STL and PDF.

Detail: The only requests were `index.html`, `app.js` and `vendor.js` from the app's own origin. There were no WebSockets and no cookies. The host still sees normal access logs.

Recommendation: Keep this as an automated test and state it in the product. It is a real advantage for confidential work.

### SEC-15: Exports do not carry injected text
Severity: low · Kind: fact · Verified: yes

Evidence: Exports made with group names holding quotes, line breaks, STEP escapes and PDF operators.

Detail: The PDF title was escaped correctly. Group names did not appear in the STEP text at all, though the app passes them (`app.js:2633`). STL uses a fixed name. One kind of altered file makes the PDF export fail with an internal message.

Recommendation: Keep these names as test cases, especially if STEP later carries names.

### SEC-16: No test covers a hostile file or any security property [added in verification]
Severity: medium · Kind: gap · Verified: yes

Evidence: `tests/acceptance.mjs:18-20` applies the real headers, and `:452-454` opens one good file and one file from another application. Nothing in the suite looks at policy violations, outside requests, markup or damaged documents.

Detail: The suite proves that the app works under the policy, not that the policy or the loader protects anything. SEC-1, 2, 4 and 5 could all return unnoticed after a fix. Loosening `_headers` would fail no check.

Recommendation: Add a security group to the suite: hostile fixtures with expected refusals, a zero-request check, an exact header check, and a scheduled fuzz run.

## Measurements

Headless Chromium or Node 22 on a shared 4-core container; single runs.

| Metric | Value | Method | Re-measured |
|---|---|---|---|
| Rebuilt `vendor.js` equals the committed file | yes, byte for byte | clean install without scripts, build, compare | yes |
| Script payloads that ran under `_headers` | 0 of 5 | in the browser | yes |
| Third-party requests in a full session | 0 | browser request log | yes |
| Altered kernel documents | 3,434: 1,388 refused, 2,009 loaded, 17 threw in the loader, 2 threw later, 18 hung | one value changed per run in a box and a cylinder, 15 s limit | log checked only |
| Loaded although `validate` finds problems | 448 | same | log checked only |

## Opportunities

- **One strict document reader** with fixtures and a fuzz job (M). It addresses SEC-1, 2, 4 and 5 together, and later features reuse it.
- **Safe open** (M): load in a worker, check, preview, then commit. A same-origin worker file is allowed under today's policy; `blob:` workers are refused.
- **Security tests in CI** (S): hostile files, zero-request check, bundle hash, header check.
- **Strict policy** (S): the tested variant in SEC-7.
- **A visible privacy statement** (S), with a control to clear stored work.
- **Boundaries for later features:** see Appendix D.

## Questions for the owner

1. Will third-party plugins be allowed at all, or only scripts the user writes? This decides how much isolation to build.
2. Is "your model never leaves your computer" a promise? Collaboration and agents would need explicit exceptions.
3. Which license should the repository carry?
4. Should shared files include edit history by default?
5. Will a custom domain be used? Moving origin leaves stored models behind, so it is better done early.
6. Who will answer security reports, and how quickly?
7. May the kernel loader problem in SEC-4 be reported upstream privately before these documents are published?

## Not verified

- The live site: whether the host really sends `_headers`, and whether pull requests from forks get public preview builds.
- Firefox and Safari; their handling of these payloads may differ.
- Whether connection hints or DNS lookups leak anything; only HTTP requests were logged.
- npm registry signatures, and bundle reproducibility on other operating systems.
- Fuzzing of splines, freeform surfaces or combined changes, and very large meshes (memory exhaustion).

## Appendix A: Trust boundaries today

Assets: the user's model (possibly confidential client work), the single autosave slot, the user's trust in the page, and the origin itself.

| Input | Who controls it | Where it enters | Checked? |
|---|---|---|---|
| Opened `.json` file | anyone who sends one | `openText`, `app.js:2618` | `app` and `root` present; kernel loader for each mesh; `units` allow-listed; nothing else |
| Autosave | any script on the origin; any file opened earlier | `start`, `app.js:2751` | same |
| URL | anyone who can post a link | `app.js:2747` | only the presence of `empty` and `sample` is read, but see SEC-3 |
| Preferences | any script on the origin | `app.js:2487` | allow-listed |
| Typed measurements | the user | `parseLength`, `app.js:37` | fixed patterns; copy counts capped at 500 (`app.js:1922`) |
| Pasted text | the user | group name box | shown as text |

## Appendix B: DOM sinks

`app.js` has no `eval`, `new Function`, `document.write`, `outerHTML`, `insertAdjacentHTML` or string timer.

| Sink | Source of the string | Attacker-controlled? |
|---|---|---|
| `innerHTML`, `app.js:1391` | tool names and hints | no |
| `innerHTML`, `app.js:2442` | icons and shortcut keys | no |
| `innerHTML`, `app.js:2564` | info panel rows | **yes, the Paint row (`2528`)**; the Surface row (`2525`) is derived from the file, and no altered document made it contain markup |
| `innerHTML`, `app.js:2576` | constant | no |
| `a.href`, `app.js:2614` | `blob:` URL made by the app | no |
| `style.background`, `app.js:1356`, `2473` | snap colors, palette | no |
| `tint.set(c)`, `app.js:844` | face color from the file | yes, but it reaches only the color parser |

## Appendix C: Response headers line by line

| Line | Assessment |
|---|---|
| `default-src 'self'` | sound; `'none'` with explicit entries is stricter and works |
| `script-src 'self'` | the key control; keep it free of `unsafe-*`. It also governs workers |
| `style-src 'self' 'unsafe-inline'` | allows injected styles; removable, see below |
| `img-src 'self' data: blob:` | can be `'none'`; the comment that `blob:` serves downloads is wrong, since downloads work without it |
| `connect-src 'self'` | right today; collaboration and agents will need exact additions |
| `object-src`, `form-action`, `frame-ancestors` `'none'` | right |
| `base-uri 'self'` | can be `'none'` |
| `frame-src` (absent) | external frames are already refused; `'none'` is tidy but does not stop inline frames |
| `nosniff`, `X-Frame-Options`, HSTS | right |
| `Referrer-Policy` | sends the origin to other sites; `no-referrer` would do |
| `Permissions-Policy` | names four features; extend to USB, serial, Bluetooth and similar |
| `Cross-Origin-Opener-Policy` (absent) | add `same-origin`; tested without problems |

**Removing `'unsafe-inline'`.** Dropping it outright disables the page's `<style>` element and the layout collapses. Allowing that element by hash worked: layout and group selection behaved. Only the two `style="display:none"` attributes (`index.html:165-166`) were refused, and the script sets the same state itself. Styles set from script, including those three.js sets on its canvas, are not affected.

## Appendix D: Requirements for later features

Requirements, not designs. Browser behavior marked * was not verified here.

| Feature | Main risks | Requirements | Size |
|---|---|---|---|
| Scripting | endless loops, reading the model, network use | worker or bundled interpreter, never dynamic code in the page; today's policy refuses `eval`, `data:` modules, `blob:` workers and WebAssembly, so any exception needs its own policy; time and memory limits; stop button; one undo step per run; edits only through validated operations | L |
| Plugins | same powers as the app; hostile updates; deceptive interface | separate origin or sandboxed frame without same-origin rights*; message interface with checked arguments; permissions per capability (read model, edit, files, network host), granted by the user and revocable; pinned versions with hashes; visible frame around plugin interface | XL |
| Agents | text in a file (group names, later notes) read as instructions; unwanted edits; model sent to a third party | mark file content as data, never as instructions; read-only by default; preview or undoable batch for edits; confirmation for export, delete and sharing; state what is sent and to whom; keys never in `localStorage`; a local bridge checks the origin and uses a pairing secret | L |
| Shared links | guessing, forwarding, link previews leaking data | long random ids; expiry and revocation; read-only by default; opening a link never touches saved work (SEC-3); shared files pass the strict reader; key in the URL fragment if end-to-end encrypted | L |
| Real-time collaboration | forged operations, one user freezing all, lost access control | accounts or signed invitations; roles checked by the server for each operation; origin check on sockets; every operation validated again on receipt; size and rate limits; audit trail; stated retention and deletion | XL |

Two rules apply to all five. Input from a file, a peer, a plugin or an agent goes through the same reader and the same validated operations. Each new network destination is added to the policy by exact host.

## Refuted in verification

No finding was refuted as a whole. These claims were removed or corrected:

- **SEC-7:** "add `frame-src 'none'`" was offered as the cure for inline frames. Tested, it does not stop them.
- **SEC-5:** raised from high to critical, because edits made after opening such a file are lost without notice.
- **SEC-2:** the draft left open whether Undo recovers. It does, until the page is left.
- **SEC-7:** the draft left open whether `data:` and `blob:` images are needed. They are not.
