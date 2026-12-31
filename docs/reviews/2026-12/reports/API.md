# API: Extensibility, scripting and agent readiness

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

## Summary

Plumbline has no public programming interface. `window.plumbline` is an undocumented test hook that hands out live internals. Its 18 operations are a good seed for a command layer: each is one queued transaction, and every tool commits through them. But most take live objects and read the edit context from ambient state; failures reach the caller as `null` plus status-bar text; nothing emits events. As shipped, nothing runs without a browser, although the document and operations code ran in Node with four interface functions stubbed.

Defects reproduced: a paint value from a file reaches the page as HTML, a large push empties the undo list, and "replace my last step" can destroy another step. Entity ids are unique only within one part. The kernel project supplies a strong reference: structured refusals, dry runs, an edit record and a working agent server, which cannot open a Plumbline document.

## Strengths

- **One queue, one transaction per action** (`app.js:131-138`, `:214-236`). A refused step undoes the steps before it and records nothing.
- **Tools commit only through `ops`.** All 18 `transact` calls are inside it (`app.js:365-585`), so interface and scripts share one implementation, kernel workarounds included.
- **The seam for a headless core is narrow.** Lines 1-768 reach the interface through 16 calls to four functions (`setStatus`, `syncView`, `clearPreview`, `activeTool`) plus the selection sets.
- **The kernel answers programs well:** refusals with `code`, `kind` and `message`, `canRun`, dry runs, and ids that survive save, load, clone, undo and redo.
- **The content security policy blocks dynamic code** (`_headers:6`). `eval`, inline script, `blob:` and `data:` modules, `blob:` workers, WebAssembly and connections to other origins were refused.
- **The app is easy to drive in tests** through `ready`, `idle()`, `screenOf()` and `stats()`, and the viewport can be captured at any time (`app.js:772`).

## Findings

"Headless run" below means `app.js` lines 1-768 executed in Node with the four interface functions stubbed. Verified "partly" means the code and any headless part were re-checked, but the first reviewer's browser result was not re-run.

### API-1: A paint value from a script or a file is inserted into the page as HTML
Severity: critical · Kind: bug · Verified: partly
Evidence: `app.js:506` stores any value and `:118` loads any value; `:2528`, `:2498` and `:2564` put it into `innerHTML`. Headless run: values that are not colors were accepted, and survived save and load. SEC-1 has the browser result.
Detail: A `.plumbline.json` file can carry markup that enters the interface. On the deployed site the policy header stops script but not other markup.
Recommendation: Accept only `#rrggbb` or no color, at both the operation and the loader, and build panel rows from text nodes. Keep the policy as the second line of defence.

### API-2: There is no command model: operations need live objects and ambient state
Severity: high · Kind: debt · Verified: yes
Evidence: `app.js:361-591` and Appendix A.2. 12 of 18 operations read `ctx()` and 5 change the selection. Headless run: `line` with plain arrays, and `boolean` with instance ids, resolved `null` with a raw JavaScript error as the message.
Detail: Only `push`, `inset` and `followMe` always take plain data. Others need vector, matrix or instance objects, or a function (`:486`); `makeGroup` reads the selection. Which model is edited is never an argument. Such calls cannot be logged, replayed, validated or described to an agent.
Recommendation: Define every user-level action as a named command with plain-data arguments and results, a schema and an explicit target context. Keep today's functions as adapters during the move.

### API-3: The document and its operations cannot run outside the page
Severity: high · Kind: debt · Verified: yes
Evidence: Importing `app.js` in Node fails with "document is not defined" (`app.js:10` from `:771`); it has no `export`. `transact` calls the status bar and display (`:223-233`); STL export reads display buffers (`:2641-2642`).
Detail: The kernel and `vendor.js` both load in Node; the application does not, because one module creates the renderer as it loads. So every test needs a browser, and there can be no converter or server-side agent. The headless run shows the cut is small.
Recommendation: Separate a core (document, commands, transactions, file format, export) that imports no DOM or renderer and reports outcomes as values and events. Prove it with Node tests.

### API-4: `window.plumbline` exposes mutable internals, and writing through it bypasses undo
Severity: medium · Kind: risk · Verified: yes
Evidence: `app.js:2766-2783`; 29 members, no version. Tests use private state (`tests/acceptance.mjs:187`, `:534`, `:581`, `:615`). Headless run: rectangle A through `ops`, then B through the kernel; one undo said "Undo: Rectangle" but removed B and left A.
Detail: Nothing separates what may be called from what is merely reachable, so refactoring private fields breaks tests. Kernel edits made directly skip the queue and put the undo list out of step. Entering a group has no direct function, which is why tests assign `state.editInst`.
Recommendation: Replace it with a small documented interface (commands, queries, events, version) that returns copies. Put test helpers on a separate test object.

### API-5: A failed operation returns `null` and leaves a sentence in the status bar
Severity: medium · Kind: gap · Verified: yes
Evidence: `app.js:155` keeps only the kernel's `message`; `:225-230` returns `null` for refusals and exceptions alike; `:533` returns `null` for "nothing to change". Tests read the status bar for the reason (`tests/acceptance.mjs:53`).
Detail: A caller cannot tell a refusal from its own mistake, and loses the kernel's code, kind and notices. The next operation overwrites the message. There is no check-only call, although the kernel offers `canRun` and dry runs.
Recommendation: Give every command one result shape: success, value, refusal with stable code and kind, notices. Report programming errors separately.

### API-6: The undo list is built for a single actor, and "replace last" can destroy the wrong step
Severity: high · Kind: bug · Verified: yes
Evidence: `app.js:145-146`, `:218`; tools recognize "their" step by its display label (`:1835`, `:1975`, `:2052`). Headless runs: (a) with a user's push followed by a script's push, a replacing push undid the script's edit and pushed the user's solid further, to 51.558 m³ where 42 was meant; (b) a replacing `transform` whose ids were absent resolved successfully, removed the previous step and left nothing to undo or redo; (c) after 60 operations, 48 could be undone.
Detail: Steps have no id, author or grouping, so long scripts leave work that cannot be undone. From the code, case (b) needs no second actor: Move keeps its remembered target after a group is left (`:1402-1409`), where those ids may not exist. Steps hold closures and live models, so history cannot be saved or sent.
Recommendation: Give each transaction an id, an origin and an optional group, and make "replace" name an id. Record each step as data beside whatever reverses it.

### API-7: One action with more than 48 kernel steps on a model empties the undo list
Severity: high · Kind: bug · Verified: yes
Evidence: `app.js:198-208` trims until no model has more than 48 steps, without sparing the newest entry; `:416-431` spends one step per filled hole. Headless run: pushing a face with 47 filled holes left one undo entry; with 48, none, and undo answered "Nothing to undo."
Detail: The user gets no warning, and all earlier history goes too. It is reachable from Push/Pull on an open flat face with 48 or more outlines drawn inside it, such as a facade. Multi-step actions also shorten history below 48 actions. A script or agent session therefore cannot simply be one large transaction.
Recommendation: Never trim the newest entry, and say when history is dropped. Choose how large groups are undone: the kernel's `groupTop` folded 60 steps into one here; the kernel's agent server uses snapshots.

### API-8: Nothing announces a change
Severity: high · Kind: gap · Verified: yes
Evidence: `app.js` contains no event dispatch, message or channel call. Refresh is by direct calls (`:233`, `:246`, `:258`, `:1399`, `:1408`, `:2758`; hand-written pairs at `:1527`, `:1895`, `:2126`, `:2357`, `:2422`, `:2585`).
Detail: Document, selection, tool, context and unit changes cannot be observed from inside or outside. `syncView` rebuilds every part because it is not told what changed (`:1030-1032`). Extensions, agents, autosave and collaboration all need this notification.
Recommendation: Emit a small set of typed events from the core: committed, undone, redone, selection, context, tool, settings. Move the interface's own refresh onto them.

### API-9: Names do not survive between runs, and groups have no usable handle
Severity: medium · Kind: gap · Verified: yes
Evidence: `newId` uses the clock, a counter and `Math.random` (`app.js:19-20`); kernel ids carry a random per-process tag (kernel decision 304). No operation accepts an instance id. Renaming allows duplicates (`:531-535`). Two saves of one document differ in bytes and match once `version` and `since` are removed.
Detail: Within a session a script can refer to what it made; between sessions nothing is stable. A macro cannot replay stored ids, and nothing cheaply answers "did this change?".
Recommendation: Let commands accept and return ids for everything, with an injectable id source. Add a comparison that ignores save stamps, and consider user-given names or tags.

### API-10: Actions are registered in five places, none complete
Severity: medium · Kind: debt · Verified: yes
Evidence: `ops` (18), `tools` (16), `commands` (24, `app.js:2405-2429`), `SHORTCUTS` (16, `:2327`) and hard-coded keys (`:2339-2376`); also palette order (`:2438`), icons (`:2383`) and 22 `data-cmd` attributes.
Detail: No list answers "what can the user do". A tool's key is stated twice. Changing units, choosing a paint color, renaming and outline selection exist only as anonymous handlers (`:2464-2466`, `:2474`, `:2581`).
Recommendation: Keep one registry with id, title, description, schema, shortcut, enabled rule and effect flags. Generate menus, palette, keys, documentation and agent tools from it.

### API-11: Tools, snapping, panels and file formats have no extension seam
Severity: medium · Kind: debt · Verified: partly
Evidence: Tools are literals calling module-private functions (`app.js:1507-2239`); `infer` (`:1265-1352`), the panel (`:2496-2595`) and export (`:2630-2666`) are single functions; Scale is special-cased (`:2357`, `:2586`). In the browser, a tool added at run time received input but had no button, key or overlay access, and replacing `plumbline.infer` had no effect.
Detail: Every addition means editing `app.js`. The tool contract exists only by implication (Appendix A.3).
Recommendation: Write down the tool contract and its services, and add registration points for tools, snap providers, panels, importers and exporters. Register built-in features through them.

### API-12: Agents have no entry point, and the kernel's agent server cannot work on a Plumbline document
Severity: medium · Kind: gap · Verified: partly
Evidence: Given a Plumbline file, the server exits with code 1, "Not a scene file"; `app.js:114` refuses the reverse. `connect-src 'self'` (`_headers:6`) blocks other origins. In the browser, the server ran in a page worker under the deployed policy.
Detail: The server's scene has no groups, instances, placements or colors, and no idea of a user at work. Plumbline offers no tool list, model description beyond `stats()`, dry run, session undo or proposal. Appendix B compares them.
Recommendation: Treat agents as one more client of the command model. Settle transport and trust (see the questions) before designing.

### API-13: The de-facto script surface includes an experimental third-party API
Severity: medium · Kind: risk · Verified: yes
Evidence: `app.js:2768` exposes the kernel. Its installed entry declarations carry 174 "experimental" tags, target 2027-Q2, and no public one. `rectangle` and `circle` return kernel results unchanged (`:350`, `:358`).
Detail: Kernel decision 306 allows changes between minor releases while it is 0.x. Scripts written against it, or against results that pass through, can break on any upgrade.
Recommendation: Keep kernel types out of stable signatures. Label any direct kernel access as unstable.

### API-14: Page code can reach everything; there is no boundary for an extension
Severity: medium · Kind: risk · Verified: partly
Evidence: In the browser, page code read and rewrote the autosave, replaced members and intercepted the Rectangle tool through `ops`. The policy stopped requests to other origins but does not restrict navigation. A same-origin worker file runs.
Detail: Today only the app's own code runs. An extension loaded into the page could read or replace the model, bypass undo and send data out.
Recommendation: Run user and third-party code in an isolated context that sees only the message form of the API, with permissions. Document each policy exception.

### API-15: Entry points do not check their arguments consistently
Severity: low · Kind: bug · Verified: yes
Evidence: Unknown export kinds return a PDF (`app.js:2658`); `setView` throws on an unknown name (`:1216`); `setTool` ignores one (`:1384`); `boolean('xor', …)` shows "K[kind] is not a function" (`:566`); `erase` accepts unknown ids (`:499`); `rename` with a bad instance throws at once instead of returning a promise (`:532`).
Detail: Harmless today; routine once scripts and agents call.
Recommendation: Validate against the command schema first and refuse by naming the argument.

### API-16: Some document state changes outside transactions, and measurement is fixed to cubic feet
Severity: low · Kind: bug · Verified: yes
Evidence: `openText` sets units before its transaction (`app.js:2622`) and the selector assigns them directly (`:2464`), though units are saved (`:105`). Operations change selection outside the step (`:518`, `:552`, `:568`, `:578`). `stats()` reports `volumeFt3` (`:2778`).
Detail: Undoing an Open does not restore the units, and undo does not restore selection.
Recommendation: Classify state as document, session or view, and route document state through commands. Report SI units.

### API-17: The kernel keeps a replayable edit list in each loaded model; the app neither uses nor bounds it
Severity: medium · Kind: risk · Verified: yes
Evidence: After a load, `saveModel` writes `since.edits` with each verb, its operands and `firstId`. Re-run in Node: the list survived a further save and load and kept growing. About 620 bytes per rectangle. The app saves it every time (`app.js:103`, `:2604`).
Detail: It is a ready-made log of kernel verbs, but knows nothing of groups, colors or composite operations, so it is not a macro format. It enlarges every autosave across reloads.
Recommendation: Decide whether the app's log, the kernel's, or both serve replay and merging, and whether `since` belongs in saved files.

### API-18: An entity id does not identify an entity in the document [added in verification]
Severity: medium · Kind: risk · Verified: yes
Evidence: Groups and unique copies are made from clones that keep ids (`app.js:309`, `:526`). Headless run: a box and its copy shared all 6 face ids; one `push` call with the same id changed the first solid or the second depending on `state.editInst`.
Detail: Ids are unique only within a part, but operations, selection and tools carry the id alone. A script, macro or agent can therefore edit the wrong solid without an error.
Recommendation: Address entities by part and id together in every command, event and stored reference.

### API-19: Operations accept removed groups and non-finite placements [added in verification]
Severity: medium · Kind: bug · Verified: yes
Evidence: `app.js:460-465`, `:537-552`, `:124`. Headless runs: moving an erased group recorded an undo step with no visible effect; exploding it put its solid into the model; a placement containing NaN was accepted, saved as `null` and loaded again without complaint. The kernel itself refuses NaN and string distances.
Detail: Instance operations bypass the kernel's checks and have none of their own. Script or agent mistakes would enter the document and its file.
Recommendation: Refuse instances not in the document and matrices that are not sixteen finite, invertible numbers. Apply the same check on load.

### API-20: An operation's outcome can contradict the document [added in verification]
Severity: medium · Kind: bug · Verified: yes
Evidence: Context is read before queueing (`app.js:364`, `:387`); `syncView` runs in `finally` (`:231-234`). Headless runs: `replaceDocument` followed at once by `rectangle` reported one face, drawn into the discarded document, with an undo entry; when the display threw, the promise was rejected although the edit was kept.
Detail: Callers that do not await each call, or that retry after a rejection, will lose or duplicate work.
Recommendation: Resolve the context when the command runs, and keep display failures out of command results.

## Measurements

Timings are the first reviewer's, on a shared 4-core container; read them as orders of magnitude. Counts and sizes marked † were re-measured.

| Metric | Value |
|---|---|
| Kernel exports reachable † | 66, of which 56 functions; rendering library 428 |
| Largest undoable transaction † | 48 kernel steps on one model |
| Kernel undo depth, 60 edits | loaded or cloned model 50; new model 60 |
| Scripted `line`, small model | about 3 ms with display refresh |
| `vendor.js` import in Node | about 0.2-0.3 s |
| Kernel in a page worker, start to first solid | 387 ms |
| Agent server tools † | 37: 9 read-only, 4 destructive, 22 with `dryRun`; list 41,912 bytes |
| Agent server start / simple edit / 640 px view | about 0.6 s / 50 ms / 140 ms |
| Agent server added to the app's bundle | 509 KB minified, 113 KB gzip |

## Opportunities

- Adopt the kernel's result shape for all commands.
- Move geometry checks to a headless core.
- Build a command-line tool on that core: convert, validate, describe, run a script.
- Reuse the kernel server's protocol layer with Plumbline's own tools; its tool-definition types are not exported.
- Draw proposals with the existing dry-run preview (`app.js:1001`, `:1803`).
- Generate a command palette and editable shortcuts from the registry.
- Record macros as scripts, so there is one format.
- Keep a journal of committed commands for crash recovery.
- Share one bounded model description between agents and screen readers.
- Register importers and exporters as modules.
- Generate types and reference pages from schemas.
- Fold each transaction's kernel steps into one.

## Questions for the owner

1. Who is scripting for: users inside the app, developers outside it, or both?
2. Is an in-app assistant a goal, and who provides and pays for model access?
3. May the product have a server component, or must it stay static files?
4. Are third-party extensions wanted, or only first-party modules?
5. When should the scripting API promise stability, given the kernel's 2027-Q2 target?
6. May scripts and agents use kernel verbs the interface does not offer?
7. Should production builds keep a console object?
8. Do agent edits apply directly, or as proposals? Does one undo take back a whole turn?
9. Should users be able to name or tag faces, edges and groups?
10. What license will the application carry?
11. Can changes be requested from the kernel's maintainers?
12. What may leave the user's machine when an agent is attached, and is a visible stop control required from the start?

## Not verified

- Firefox and Safari. Browser results come from the first reviewer's headless Chromium runs, not repeated here because timing work needed the machine quiet.
- Whether agent hosts can connect to a server inside a browser tab.
- The kernel's `reconcile`, `merge` and `diff`, and id-stable replay from `since.edits`.
- Script edits during a user's gesture.
- API cost on large models.
- Per-path policies or same-origin functions on the hosting plan.
- The agent server's `--id-enums` mode and most of its modelling tools.

## Appendix A: The current programmable surface

### A.1 Members of `window.plumbline`

| Nature | Members |
|---|---|
| Interface candidates | `ops`, `commands` (partial), `parseLength`, `formatLength`, `setTool`, `setView`, `zoomFit`, `undo`, `redo`, `serialize`, `openText`, `exportText` |
| Test hooks | `autosaveNow`, `syncView`, `idle`, `camera` (read only), `screenOf`, `stats`, `ready` |
| Leaked internals (live references) | `K`, `THREE`, `doc`, `state`, `tools`, `selection`, `history`, `ctx`, `defOf`, `infer` |

Missing: enter group, transactions, events, camera setter, picking, version.

### A.2 Operations

All run as one transaction and, if anything changed, one undo step. Refusals and exceptions inside the transaction resolve `null`. None can be replayed as called.

| Operation | Arguments that are not plain data | Reads context | Resolves to |
|---|---|---|---|
| `line(points, closed)` | vectors | yes | `{ faces, halfEdgeIds }` |
| `closeChainAsGroup(points, halfEdgeIds)` | vectors | yes | `{ inst }` |
| `rectangle(corners)` | vectors | yes | `{ faces, inst?, result }` |
| `circle(center, radius, normal, hostFaceId)` | vectors | yes | as `rectangle` |
| `arc(start, end, bulge)` | vectors | yes | `{ faces }` |
| `push(faceId, distance, { replaceLast })` | none | yes | `{ ids }` |
| `inset(faceId, distance, { replaceLast })` | none | yes | `{ ids }` |
| `transform(label, { ids, insts }, matrix, { copy, replaceLast })` | matrix, instances | yes | `{ made, bases }` |
| `arrayCopies(label, bases, previous, count, matrixAt)` | instances, matrices, function | no | `{ made }` |
| `erase(ids, insts)` | instances | yes | `true` |
| `paint(faceIds, color, insts)` | instances | yes | `true` |
| `makeGroup()` | reads the selection | yes | `{ inst }` |
| `makeUnique(inst)`, `explode(inst)` | instance | no | `true` |
| `rename(inst, name)` | instance | no | `true`, or `null` if unchanged |
| `boolean(kind, a, b)` | instances | no | `true` |
| `followMe(path, profileFaceId)` | none | yes | `{ inst }` |
| `replaceDocument(label, next)` | live parts and maps | no | `true` |

Distances for `push` and `inset` are in the context's frame; points are in world meters. `inst` is always a live object.

### A.3 The implicit tool contract

| Part | Members and callers |
|---|---|
| Data | `name`, `hint` (written as HTML, `:1391`), `key` (tooltip only), `measure`, `cursor`, `camera` |
| Pointer | `down` or `click` (`:2280`), `move` (`:2303`), `up`, or `click` after a drag while `busy()` (`:2314-2315`) |
| Keyboard | `value(text)` (`:2332`), `modifier(true)` (`:2344-2347`), `cancel()` on Escape (`:2356`) |
| Lifecycle | `activate`, `deactivate` (`:1386`, `:1393`), `reset` after undo or redo (`:245`, `:257`), `frame` after each render (`:1089`) |
| Services used | inference, overlay, preview, measurements box, status, hover, picking: all module-private |

Actions with no operation: enter and leave group, select, save, export, undo, redo, views, units, theme, axis lock, measure.

## Appendix B: The kernel's agent server and what Plumbline needs

`@commonplace-technologies/kernel-mcp` 0.2.0 (Apache-2.0, Node 20 or later) speaks the Model Context Protocol: JSON-RPC 2.0 over standard input and output, one process per scene file, one call at a time. The server class is separate from the transport and imports no Node module, so a page worker can host it. It holds named kernel models in memory with a 100-step snapshot history, writes only on `save`, and confines exports to the scene's folder. Its 37 tools are 7 reads, 28 edits (including undo, redo, save) and 2 exports.

| Need | Plumbline today | Kernel's server | Plumbline requires |
|---|---|---|---|
| Description | `stats()` | `scene_summary`, `list_faces` (filter, limit 60), `list_edges`, `describe` | Bounded levels: document, groups, solids, faces |
| Edit result | uneven | created ids, removed counts, `became`, notices | the same, with groups and colors |
| Refusal | text | `code`, `kind`, `message`; model unchanged | the same |
| Dry run | tool previews only | 22 tools | every changing command |
| Pictures | viewport capture | 8 named or free directions, PNG, no GPU, legend | both |
| Checks | `stats()` | `measure`: validity, volume, area, bounds | the same per group, plus distances |
| Session undo | none | one step at a time | one group per turn |
| Proposal | none | none | run on a copy, show, accept or discard |
| User's focus and edits | leaked objects | none | selection, context, view, revision counter |
| Limits | none | read-only flag, destructive marks | grants for edit, export, open and network; cancel |

| Deployment | What it adds |
|---|---|
| Agent on the open tab | An outbound path (same-origin relay, policy exception, or desktop or extension bridge), an indicator and a stop control |
| Agent on a file | The headless core, atomic file access, exports from the model, an image renderer without a GPU |
| Assistant in the app | A conversation interface, a network path, custody of credentials, cost limits, proposals |

## Appendix C: Design requirements

**Command model.** One registry of all user actions. Plain data in SI units; explicit context; entities named by part and id. One result shape. Validation before running, shared with file loading. A check-only form. Atomic commands on one queue. Transactions with id, origin, translatable label and grouping, not limited by kernel history depth. Steps recorded as replayable data. Typed events. Progress and cancel for long work.

**Scripting API.** A documented surface with a semantic version, stability levels and a deprecation policy. No kernel or rendering types. Snapshots, not live objects. The same API in the page, in Node and as messages, from one schema source. Discoverable commands and tested examples. File, API and kernel versions readable separately, with the file version checked on load; it is not today (`app.js:113-127`).

**Extensions.** Typed points for commands, tools, snapping, panels, importers, exporters and settings, used by built-in features too. A manifest with permissions. Isolation for untrusted code. Failures contained. Unknown document data preserved. No raw HTML.

**Macros.** Record commands, not gestures. Refer to earlier results symbolically and to existing things by selector. Typed values become parameters. Replay as one group that rolls back on refusal. Stored as script text with its API version.

**Headless runtime.** The same core code in Node and workers, behind a small host interface for files and images. Untrusted files run in their own worker or process with time and memory limits, as the kernel's security guide asks. A command-line program with exit codes and atomic writes.

**Agents.** Commands only, described for agents. Bounded reads with paging. Dry-run ids treated as forecasts, since the kernel guarantees them only if nothing else draws an id. Stale references refused. One undo group per turn. Read-only mode, visible attachment, stop control. A statement of what leaves the machine; by default nothing. Tests by scripted transcripts, without a language-model service.

## Refuted in verification

No whole finding was refuted. These claims were removed or corrected:

- That the kernel's edit list restarts at each load (API-17). It persists through save and load; severity raised from low to medium.
- That the undo-replacement defect needs a second actor (API-6). By the code, one user can trigger it.
- That every operation returns a promise and resolves `null` on bad input. `rename` can throw at once (API-15).
- High severity for API-4 and API-5, lowered to medium: both are contained and affect only callers that do not exist yet.
