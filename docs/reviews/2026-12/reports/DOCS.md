# DOCS: Documentation and documentation structure

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

## Summary

Plumbline's written record is one mostly accurate 95-line README, a one-line hint for each of 16 tools, plainly worded messages, and a test suite that reads as a specification. The rest is missing: design and decision records, an architecture description, a limitations list, a changelog, a license, agent instructions, and any help, shortcut list or version inside the application. The list of eight kernel workarounds that the code cites by number is in no tracked file. In-app guidance depends on one truncated line and a status line that is hidden on narrow screens, and some failures tell the user nothing. Shortcut text has five sources and messages are 72 scattered literals. Appendix A recommends one documentation system: typed documents with one home each, a lifecycle the owner controls, and machine checks.

## Strengths

- **The README is accurate where it speaks.** Of 15 claims checked against the source, 11 hold, including the 18 shortcut keys, the 15° snap, the npm scripts and the kernel version. The exceptions are in DOCS-6, DOCS-17 and DOCS-19.
- **Hosting settings are written down** (`README.md:39-44`, `wrangler.toml:1-2`, `_headers:1-4`).
- **The source has a visible order**: 14 numbered sections in `app.js`, mirrored by `README.md:80-83`.
- **Every kernel workaround is marked where it is implemented**, with its number: ten marks covering 1 to 8 (`app.js:163, 198, 294, 343, 416, 441, 593, 680, 728, 1873`).
- **Comments give reasons and contracts, not paraphrases** (for example `app.js:139`, `app.js:2456`). There are no TODO or FIXME marks.
- **Messages say what to do next** (`app.js:548, 678, 2432`). Refused edits are rolled back with the reason shown (`app.js:225-229`).
- **Palette tooltips are generated from the tool objects** (`app.js:2436-2448`).
- **The acceptance suite is an executable specification**: 99 checks named as sentences in 11 groups, run under the production headers (`tests/acceptance.mjs:18-25`), with a screenshot option documentation can reuse (`tests/acceptance.mjs:76`).
- **The committed `vendor.js` is reproducible.** A fresh build with the documented options is byte-identical, so a check can enforce "generated, never edited".

## Findings

### DOCS-1: There is no documentation system; one README is the whole written record

Severity: high · Kind: gap · Verified: yes

Evidence: 13 tracked files, one of them documentation (`README.md`, 95 lines, 683 words). `README.md:78-86` is the only description of how the application is built. GitHub shows 0 issues, 2 closed pull requests, 0 releases and 0 tags.

Detail: Scope, workarounds and acceptance volumes are in an untracked brief, and the fuller list of limits is in a closed pull request. There is no place for a design, decision, limitation, lesson or plan. Without a structure, each new design will set its own conventions.

Recommendation: Adopt Appendix A before the design set is written. Record the adoption as the first decision record.

### DOCS-2: Three failure paths tell the user nothing

Severity: high · Kind: risk · Verified: partly

Evidence: A failed autosave only logs a warning (`app.js:2604`). An unreadable autosave logs a warning (`app.js:2753`), the sample is built (`app.js:2755-2756`), autosave is switched on (`app.js:2761`) and the next page hide overwrites the stored text (`app.js:2607-2609`). The renderer is created at module top level (`app.js:772`), outside the only start-up error display (`app.js:2784`), and three.js throws when no WebGL 2 context is available. Confirmed by reading; the WebGL path was not run.

Detail: `README.md:19-20` promises autosave, but the user is not told when it stops or when a stored model is replaced by the sample. If WebGL 2, scripts or the bundle are unavailable, "Loading the kernel…" (`index.html:158`) stays on screen. The resulting loss of work is a persistence defect, reported and rated in the DATA report (DATA-2, DATA-3). The rating here covers the missing messages.

Recommendation: Make "every failure the user can act on has a message with a code" a rule of the message catalog (DOCS-8). Show autosave state (saved, failed, off) and never overwrite an autosave that could not be read.

### DOCS-3: There are no instructions for coding agents

Severity: high · Kind: gap · Verified: yes

Evidence: No `AGENTS.md` or equivalent is tracked. The rules are implicit or scattered: `vendor.js` is generated (`package.json:8`) yet committed; `npm test` needs an undeclared tool (`README.md:30-31`); all geometry goes through the kernel (`app.js:1-3`); edits run as transactions on one queue (`app.js:133, 210-214`); no other origin may be contacted (`_headers:6`).

Detail: Agents wrote the product and will maintain it, yet each session starts from the README alone. Nothing says what must never be done: editing `vendor.js` by hand, changing a model outside a transaction, or marking a design accepted. Two deployments failed on 30 December 2026 because the hosting build command named a script that the commit being built did not have. Agent instructions alone would not have prevented that, but an ordering rule in a release runbook would.

Recommendation: Add one `AGENTS.md` of at most 1,000 words: commands, hard rules, where the truth lives, definition of done, how to pick work. Tool-specific files should only point to it.

### DOCS-4: The application has no help: no shortcut list, onboarding, documentation link or version

Severity: high · Kind: gap · Verified: yes

Evidence: `app.js` and `index.html` contain no help, tutorial, about or documentation text, no links, no handler for `?` or F1 (`app.js:2335-2377`) and no visible version. The toolbar holds File, Undo and Redo, View, Units and Theme only (`index.html:118-149`).

Detail: A new user gets a sample building and one hint line. Nothing lists the 18 keys and modifiers together, or explains inference colors, typed-value formats (only in `README.md:67-69`), groups or refusals. A bug report cannot name a build.

Recommendation: Design in-app help as a feature fed from one source (Appendix A.8): a shortcut sheet on `?`, an instructor per tool, a first-run walk-through, a Help link and an About box.

### DOCS-5: The hint line is cut off and the status line is hidden on narrow screens

Severity: high · Kind: bug · Verified: partly

Evidence: `#hint` is one line with an ellipsis (`index.html:98`) and no tooltip (`app.js:1391`). Hints are 53 to 187 characters, median 137. Existing screenshots show the Select hint losing 4 characters at 1360 px and most of its text at 600 px. `#status` is capped at 46% of the bar (`index.html:100`); its full text is available only on hover. At 760 px and below `#status` and `#side` are `display: none` (`index.html:106-110`). There are no dialogs, live regions, `aria-` or `role` attributes. No narrow-width refusal was run.

Detail: The least obvious information comes last in each hint (typed input, `5x`), which is what is cut first. Estimated from the character width in the 1360 px screenshot, a message that reaches its cap leaves room for about 74 characters, so 15 of 16 hints are cut. At 760 px and below a refused edit gives no visible feedback, because the status line is the only channel for refusals, and the Paint hint tells the user to pick a color "at the right" in a panel that is not there.

Recommendation: Treat instruction and messages as designed surfaces: an instructor that wraps, and a message area that is never hidden. Require that any text the app relies on is readable at every supported width without hover.

### DOCS-6: The kernel workaround list is not in the repository, and there is no upgrade or release procedure

Severity: medium · Kind: gap · Verified: yes

Evidence: `README.md:85-86` refers to "the kernel workarounds listed for 0.2.0", but no tracked file lists them; the word appears only there and in the ten code marks. The list and the rule to re-check each item on a later version are in the untracked brief. No test names a workaround. The kernel's main branch is at 0.2.1-pre.0 and the kernel publishes a migration guide per minor version.

Detail: Each mark says what the code does, not how to tell whether the kernel still needs it. No test fails when a workaround becomes unnecessary or wrong. Nothing describes how to upgrade the kernel, verify `vendor.js`, or ship and roll back a release.

Recommendation: Keep a workaround register: number, kernel behavior, version observed, code sites, detecting test, condition for retiring. Add kernel-upgrade and release runbooks.

### DOCS-7: Known limitations are scattered over the README, a closed pull request and a test log line

Severity: medium · Kind: gap · Verified: yes

Evidence: `README.md:88-95` lists three limits. Pull request 1 adds that intersecting groups that do not overlap is refused, and that download and open dialogs, a real GPU, a real touch device, Firefox and Safari were not tested. `tests/acceptance.mjs:606` prints the intersect case and asserts nothing.

Detail: A user must read a pull request to learn what does not work. No limit is tied to a test or marked as the kernel's or the app's. What was not tested, the fact a user choosing a browser most needs, is in no tracked file.

Recommendation: Mirror the kernel's limitations structure: a plain list for users, one file per entry with its cause and test, `live/` and `retired/` folders. Add a "browsers and devices" page.

### DOCS-8: User-visible messages are literals at 72 sites with no codes, and the kernel's codes and notices are dropped

Severity: medium · Kind: debt · Verified: yes

Evidence: 39 `setStatus` calls, 28 `new Refusal(...)` and 5 `tx.note(...)`. Kernel text passes through at `app.js:117, 155, 292, 1443-1444, 1805, 1872, 2636`. The kernel error's `code`, documented as "a stable tag to branch on" (kernel `docs/kernel/REFUSALS.md:17`), and the `notices` a successful verb returns (kernel `docs/kernel/BUILD_A_MODELER.md:76`) are read nowhere. Duplicates and variants: `app.js:605, 616`; `2634, 2654`; `357, 382`; "Unrolls flat" (`2526`) and "Unroll flat" (`2546`). "Saved {name}." appears when a download starts, not when it finishes (`app.js:2616`).

Detail: Messages cannot be listed, reviewed, tested by code, translated or linked to help. Kernel wording can change unnoticed. Raw exception text reaches the user (`app.js:229, 2669, 2784`).

Recommendation: Introduce a message catalog keyed by stable codes, with a mapping from kernel codes, a severity and an optional help page. Generate a Messages reference and check that no new user-visible literal appears outside the catalog.

### DOCS-9: Shortcut and tool text has five sources, and eight bindings are documented nowhere

Severity: medium · Kind: debt · Verified: yes

Evidence: Sources are each tool's `key` and `hint` (`app.js:1507-2239`), the dispatch map (`app.js:2327`), hard-coded `z` and `g` handlers (`app.js:2374-2375`) repeated as labels (`app.js:2450-2451`), static tooltips (`index.html:128-129, 138`) and `README.md:54-64`. They agree today. Appendix B lists the undocumented and partly documented bindings.

Detail: A new shortcut needs edits in several places and nothing checks them. Camera gestures that work in every tool are described in the app only in the Orbit and Pan hints. Key names are fixed text, so macOS users read "Ctrl" where they press Command.

Recommendation: Keep one command registry (identifier, title, bindings, tooltip, instructor text, help page) that is also the dispatch table, and generate the other copies from it. Test that every handled binding is listed.

### DOCS-10: Nothing programmable has a reference or a stability statement

Severity: medium · Kind: gap · Verified: yes

Evidence: The file format is defined only by `app.js:101-127`: `version: 1` is written (`105`) and never read, and an instance whose definition is missing is dropped without a message (`123`). `window.plumbline` exposes 29 members behind the comment "For tests and the console" (`app.js:2766-2783`); the tests name 24. A tool is a plain object whose optional members the host calls at about 20 sites, and no comment lists them.

Detail: A script, importer or tool author must read the source and can rely on none of it. The kernel's model is worth copying: every export declares a tier, and the public surface is frozen in a file a check compares (kernel ADR-306).

Recommendation: Decide the public surfaces in the scripting and file-format designs, then generate their reference from source with a check. State a compatibility promise for saved files.

### DOCS-11: On a clean machine the documented test command fails

Severity: medium · Kind: gap · Verified: yes

Evidence: `tests/acceptance.mjs:11` requires `playwright`, which is in neither `package.json` nor `package-lock.json`; without a machine-wide copy it fails with `MODULE_NOT_FOUND`. `README.md:30-31` states the need but gives no version or install step. `--only` (`tests/acceptance.mjs:15`) is undocumented and `--shots` appears only in the file header. No Node version is stated.

Detail: The suite is the best specification the project has, so its entry cost matters. The header says checks are "driven through the real interface", while groups 7 to 10 also make 22 direct calls to the application's interface. There is no guide to writing a check.

Recommendation: Pin the test runner as a development dependency and state the Node version. Add a short testing page covering the flags and which checks bypass the pointer and keyboard.

### DOCS-12: No license, no notices for the bundled kernel, and no security policy

Severity: medium · Kind: risk · Verified: yes

Evidence: No `LICENSE`, notices, `SECURITY.md`, `CONTRIBUTING.md` or `CHANGELOG.md` is tracked, and `package.json` has no `license` field. A build report shows `vendor.js` contains the kernel, kernel-step (both Apache-2.0), three (MIT), zod (MIT) and earcut (ISC). `vendor.js.LEGAL.txt` names three.js only and `vendor.js` contains neither "Apache" nor "Copyright". The kernel's license, section 4(a), requires giving recipients a copy of the license.

Detail: The public repository grants no stated permission to use or contribute. The site distributes Apache-2.0 code without the license text or the kernel's own notices; the legal effect is not judged here, but the remedy is cheap. There is no stated way to report a security problem.

Recommendation: The owner chooses a license. Then add `LICENSE`, a `THIRD_PARTY_NOTICES.md` generated at build time and shipped with the site, and a `SECURITY.md` modeled on the kernel's.

### DOCS-13: No version, release or change history that a user or maintainer can read

Severity: medium · Kind: gap · Verified: yes

Evidence: `package.json:3` says `1.0.0`; there are no tags, releases or changelog. Every push to `main` deploys (`README.md:35-37`). `build/site.mjs:5-8` copies five files unchanged, so no version, commit or kernel version reaches the page.

Detail: Each merge to `main` is a release, and nothing records what changed for users or which build is running.

Recommendation: Decide the release model in the versioning design. Either way keep a `CHANGELOG.md` with an Unreleased section and stamp version, commit and kernel version into the page at build time.

### DOCS-14: The founding brief is untracked, and review evidence needs a permanent home

Severity: medium · Kind: risk · Verified: yes

Evidence: `README.md:85-86` and the ten workaround marks use the brief's numbering, and test groups 1 to 7 follow its acceptance checks, but the brief is in no tracked file. The review's scripts and screenshots were made in a temporary folder.

Detail: If the brief is lost, the numbers in the code lose their meaning. Publishing the review reports solves part of the evidence problem, but numbers whose scripts are not kept cannot be re-measured.

Recommendation: Commit the brief as a frozen historical record if the owner agrees it can be public. Commit the small scripts behind each review's numbers beside its reports.

### DOCS-15: Comments are good where they exist, but the densest code has the fewest, and nothing is typed

Severity: medium · Kind: debt · Verified: yes

Evidence: 54 doc blocks and 33 line comments in 2,784 lines; 38 of 128 top-level declarations (30%) have a doc comment; no `@param`, `@returns` or `@type` tags. `updatePanel` (100 lines from `app.js:2496`), `tools.scale` (86 from `2061`), `tools.rotate` (73 from `1986`), `tools.select` (72 from `1507`) and `tools.push` (66 from `1775`) contain no comment. 80 tolerance-like literals are unnamed (`1e-9` 31 times). 53 lines exceed 160 characters.

Detail: Tool interaction, inference ranking and the info panel are likely to change most and are explained least. The shape of a snap result, tool or transaction can be learned only by reading every use. The kernel forbids new tolerance literals without a named basis (kernel `CONTRIBUTING.md:72-74`).

Recommendation: When the module is split, give each module a header stating responsibility and invariants, declare shared shapes once as compiler-checked typed comments, and name every tolerance. Do not add comments that restate code.

### DOCS-16: An agent using the product has nothing to read

Severity: medium · Kind: gap · Verified: yes

Evidence: Tracked text mentions no agent or tool protocol. The only programmable entry is `window.plumbline` (DOCS-10), and refusals carry no code (DOCS-8). The kernel has an agent guide (`docs/kernel/AI_AGENTS.md`) and a generated tool reference (`docs/kernel/MCP_TOOLS.md:7`).

Detail: An agent asked to model something has no list of capabilities, no parameter descriptions, and no way to tell a refusal from a failure except by parsing English. Nothing says what is safe to call.

Recommendation: Generate machine-readable command and message lists from the registry and catalog, serve them at stable addresses, and write one agent page on top.

### DOCS-17: README gaps, four names for one product, and small inconsistencies

Severity: low · Kind: debt · Verified: yes

Evidence: "Three static files" (`README.md:11`) against five copied files (`README.md:46`; `build/site.mjs:5`). `npm run serve` (`package.json:10`) is not mentioned. No image, license, browser support, Node version or file format. Names: "Plumbline", `plumbline-modeler`, `Commonplace-Kernel-Modeler`, `cpk-model`. The GitHub description does not name the product and there are no topics. One British spelling in tracked text (`_headers:1`).

Detail: Each is small; together they are a visitor's first impression.

Recommendation: Fix them in the README rewrite. Set the canonical name, description, topics and house spelling once.

### DOCS-18: A damaged Plumbline file is reported as "not valid JSON" [added in verification]

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:2621` shows "That file is not valid JSON." for every error that is not a `Refusal`. Running the application's own `deserializeDoc` against the installed kernel in Node, valid JSON with a malformed color list, or with an instance lacking a matrix, throws a `TypeError` that this line would report as invalid JSON. An instance with a missing definition opens with that instance absent.

Detail: The message names the wrong cause for the file a user most needs help with, and a partial load is reported as "Opened." (`app.js:2623`).

Recommendation: Give parse failure, wrong structure, kernel refusal and partial load separate codes and messages in the catalog, naming what was damaged or left out.

### DOCS-19: The README's "48 steps" of undo is a maximum, not a promise [added in verification]

Severity: low · Kind: debt · Verified: yes

Evidence: `README.md:76` says "48 steps". `trimHistory` also drops the oldest action when kernel steps on one model exceed 48 (`app.js:198-208`), and Offset can use two kernel steps (`app.js:440, 448`). Running that function in Node with 100 actions on one model left 48, 24 and 16 undoable actions at one, two and three kernel steps each.

Detail: A user who offsets repeatedly can undo about half as far as documented. Undo history is also empty after a reload (`app.js:2739`), which nothing says.

Recommendation: State the real rule in the user guide, or change the design so that the limit counts user actions.

## Measurements

Static reading and Node scripts, re-run by the second reviewer. No browser was launched.

| Metric | Value |
| --- | --- |
| README | 95 lines, 683 words; 11 of 15 checked claims hold |
| `app.js` line length | median 44, 90th percentile 112, maximum 255 |
| Tooltips in `index.html` | 16; 9 of 22 buttons have none |
| Hints | 16 of 16 tools; 13 over 100 characters, 6 over 160 |
| Status calls drawn as errors | 14 of 39 |
| Console calls with nothing shown to the user | 3 of 7 (`app.js:136, 2604, 2753`) |
| Bundled bytes in `vendor.js` | kernel 3.43 MB, three 0.74 MB, zod 0.46 MB, kernel-step 0.05 MB, earcut 0.006 MB |
| Kernel decision records | 50; median 584 words, maximum 1,384 |
| Kernel limitations | 9 live, 139 retired; longest entry 6,027 words |

## Opportunities

S, M and L are rough relative sizes, not measured estimates.

1. One command registry feeding dispatch, tooltips, shortcut sheet, reference and agent list (M).
2. A message catalog with stable codes (M).
3. Help pages built from the user guide and served with the app (M).
4. Shortcut sheet on `?` (S after 1).
5. Instructor panel with steps and modifiers for the active tool (M).
6. First-run walk-through that is also acceptance check 1, so a test keeps it true (M).
7. User guide screenshots from the test suite (S).
8. A documentation check script and workflow (S to M).
9. A probe test per kernel workaround, in plain Node (M).
10. A limitations register with one test per entry (S to M).
11. Generated scripting reference and a file-format schema that also validates opened files (M).
12. Machine-readable command and message lists for agents (S after 1 and 2).
13. Build stamp and About box with notices (S).
14. Changelog with "What's new" in the app (S).
15. Lessons log seeded with the failed deployments (S).
16. Glossary: group, definition, copy, inference, refusal, profile, path, Measurements box (S).
17. "Learn more" links on refusals (S after 2 and 3).
18. A check that `vendor.js` equals a fresh build (S).
19. A documentation truth pass before each release (S, recurring).

## Questions for the owner

1. How should an acceptance be recorded: a pull request that changes only status lines and that you merge (recommended), or something else?
2. May unaccepted designs stay on `main` marked Proposed? Appendix A assumes merging records a document and does not approve it.
3. Which license applies, and are outside contributions wanted?
4. What is a release: dated continuous entries or tagged versions? What replaces `1.0.0`?
5. Is the user guide in-app only or also a public site? English only?
6. American English, as in the kernel? Do Push/Pull, Follow Me and Tape Measure stay as product vocabulary?
7. May the founding brief be committed to the public repository?
8. Should review scripts and screenshots be committed with the reports?
9. Which name is canonical, and should the repository or deployment be renamed?
10. Is about 1,500 words per design right, and do you want to accept singly or by roadmap phase?
11. Are development dependencies for documentation checks acceptable?

## Not verified

- The hint widths at which text is cut, beyond two existing screenshots, and how tooltips behave on touch.
- WebGL failure and narrow-screen refusals in a running browser.
- Hosting settings and preview deployments.
- Legal effect of the missing license and notices; any trademark question about tool names.
- The C4 model's source.
- How the diagrams below look on GitHub. Both parse with Mermaid 13.0.0.
- Whether a code owner review can be required when the owner's own account opened the pull request.
- Reading rate (200 to 250 words a minute) is an assumption.

## Appendix A: The documentation system to adopt

If adopted, this becomes `docs/README.md` (the map) and `docs/WRITING.md` (the rules).

### A.1 Principles and readers

1. One home for each fact; everything else links to it.
2. Sort documents by how they age: living documents must be true today; frozen documents were true on their date.
3. Lead with the decision. Every document type except reviews has a length budget.
4. Agents may write anything except a decision. Only the owner accepts, rejects or supersedes.
5. Check by machine what a machine can check, and generate what restates code.
6. Links point backward in time; a script computes the reverse direction.

| Reader | Has today | Lacks | Findings |
| --- | --- | --- | --- |
| Architect | hints, tooltips, messages, sample | help, shortcuts, onboarding, limits, version | 2, 4, 5, 7, 8, 9, 13, 18, 19 |
| Contributor | README, section banners, tests | architecture, decisions, types, testing guide | 1, 10, 11, 15 |
| Maintainer | hosting settings, workaround marks | register, runbooks, changelog, notices | 6, 12, 13, 14 |
| Script or extension author | `window.plumbline` in the console | reference, stability, file format | 10 |
| Coding agent | README | instructions, hard rules, map, order of work | 1, 3 |
| Agent using the product | nothing | capabilities, commands, error codes | 8, 16 |

### A.2 Document types, homes and costs

| Type | Question it answers | Ages | Home | If neglected |
| --- | --- | --- | --- | --- |
| README | What is it, how do I try it? | living | `README.md` | poor first impression |
| Agent instructions | What must an agent know first? | living | `AGENTS.md` | every session starts wrong |
| Contributing | What does a pull request need? | living | `CONTRIBUTING.md` | uneven changes |
| Changelog | What changed for users? | append-only | `CHANGELOG.md` | users never learn |
| License, notices, security | What may I do, what is inside, how do I report? | living | root | legal and trust risk |
| Map; writing rules | Where is it; how do I write it? | living | `docs/README.md`, `docs/WRITING.md` | rules decay |
| User guide | How do I learn, do, look up, understand? | living | `docs/user/` | users are misled |
| Architecture | How is it built today? | living | `docs/architecture/README.md` | worse than none |
| Workaround register | What do we do because of the kernel? | living | `docs/architecture/kernel-workarounds.md` | stale code stays |
| Design | What will be built, and why this way? | amendable, then frozen | `docs/design/` | old plans read as fact |
| Decision record | What rule did we adopt, and why? | frozen once accepted | `docs/decisions/` | choices undone unknowingly |
| Review | What did we find on this date? | frozen | `docs/reviews/` | none; it is dated |
| Roadmap | In what order? | living | `docs/roadmap.md` | wrong work first |
| Limitations | What does not work? | live, then retired | `docs/limitations/` | users hit surprises |
| Lessons | What went wrong, what rule came of it? | append-only | `docs/lessons/` | mistakes recur |
| Runbooks | How do I release, deploy, upgrade? | living | `docs/maintaining/` | errors under pressure |
| Glossary | What do we call things? | living | `docs/glossary.md` | two words for one thing |

A design proposes a change and ends when built. A decision record states one rule that outlives it. The architecture description says what is true now. Write a decision record when a future contributor might undo the choice without knowing why it was made.

If the load is too high, fold lessons into `AGENTS.md`, the glossary into the user guide and runbooks into the contributing guide. Keep decision records, limitations and the map.

### A.3 Tree, names and numbers

```text
README.md  AGENTS.md  CONTRIBUTING.md  CHANGELOG.md  SECURITY.md
LICENSE  THIRD_PARTY_NOTICES.md
.github/            pull_request_template.md, ISSUE_TEMPLATE/
docs/
  README.md         the map, with an "I want to ..." table
  WRITING.md  glossary.md  roadmap.md
  user/             README.md, tutorials/, how-to/, reference/ (mostly generated), explanation/
  architecture/     README.md, kernel-workarounds.md
  design/           README.md (index), 0000-template.md, 0001-product-direction.md, ...
  decisions/        README.md (index by theme), 0000-template.md, 0001-documentation-system.md, ...
  reviews/          README.md (index), 2026-12/ (README.md, reports/, evidence/)
  limitations/      README.md, live/, retired/
  lessons/          README.md, 2026-12-30-build-command-before-script.md
  maintaining/      releasing.md, deployment.md, upgrading-the-kernel.md
```

- Numbered files are `NNNN-short-slug.md`, never reused or renumbered. Whoever coordinates a batch assigns numbers before writing starts, so parallel writers do not collide.
- Citations: `DES-0007`, `ADR-0004 D2`, work item `DES-0007-W2`, finding `R1-DOCS-9`, where R1 is this review's number in the reviews index. Kernel records are written "kernel ADR-306".
- Names are lower-case and hyphenated; each folder index is `README.md` and lists every file once. Slugs and headings are frozen at merge because they are link targets.

### A.4 Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Proposed: author says it is ready
    Proposed --> Accepted: owner
    Proposed --> Rejected: owner
    Accepted --> Implementing: first work item merged
    Implementing --> Implemented: last work item merged
    Accepted --> Superseded: owner accepts a replacement
    Implementing --> Superseded: owner accepts a replacement
    Implemented --> Superseded: owner accepts a replacement
```

- **Merging records a document; it does not approve it.** Only the status line says whether it is agreed. Nobody implements a Proposed design; its issues carry the label `design-proposed` until acceptance.
- **An owner decision** is a pull request that changes only status lines, merged by the owner: `Accepted, 2027-01-14 (#23)`. A script can enforce the shape but not who decided, so `AGENTS.md` must forbid agents to merge such a pull request.
- **Decision records** use Proposed, Accepted, Rejected, Superseded by, and Deprecated.
- **A superseded or rejected document** stays where it is, with one line under the title: "Superseded by DES-0031 on 2027-06-02. Kept for history; do not implement from this document."
- **When a design is implemented**, its last pull request moves lasting content into the architecture description, user guide and limitations.

| Document | May change | Must not change |
| --- | --- | --- |
| Accepted design | typos, links, work-item columns; corrections logged with date and pull request and accepted by the owner | Summary and Goals; changing them needs a new design |
| Implemented design | status, typos, links | everything else |
| Accepted decision record | status, typos, "In the code" | context, decision, alternatives, consequences |
| Review | typos | findings and evidence |

### A.5 Traceability and the source of truth

```mermaid
flowchart LR
    F["Finding R1-DOCS-9"] --> D["Design DES-0007"]
    D --> A["Decision ADR-0004"]
    D --> W["Work item DES-0007-W2"]
    W --> I["Issue"]
    I --> P["Pull request"]
    P --> C["Code, tests, living documents, changelog"]
    C -. cites .-> A
```

Each link is stored once: designs name findings and decisions in their header; the work-item table names issues and pull requests; an issue names its work item in its title; a pull request says `Implements DES-0007-W2`; code comments cite `ADR-0004 D2`.

- **What the product does:** code and tests win. A living document that disagrees has a bug.
- **What it should do:** accepted decision records, then accepted designs, then the roadmap for order, then issues.
- **When an issue and a design disagree, the design is right.** To change the requirement, change the design first, then the issue. An issue holds a link, an order, a "done when" and discussion, never requirements.
- Every finding of medium severity or above is addressed by a design or listed in the roadmap under "Not planned" with a reason.

### A.6 Templates and budgets

**Design:** header table (Status, Decision needed, Addresses, Depends on, Decisions, Tracking issue), then:

| Section | For | Keep out |
| --- | --- | --- |
| Summary | the decision and what the user gets, five sentences | background |
| Problem | what is wrong today, with evidence | solutions |
| Goals and non-goals | what success means and what is excluded | tasks |
| Proposal | behavior first, then structure | code beyond signatures and data shapes |
| Alternatives considered | a table, including "do nothing" | options nobody would choose |
| Impact | one line each: file format, performance, security, accessibility, documentation and help, tests, kernel, rollout | essays |
| Work items | identifier, testable outcome, depends on, size, issue, pull request; each leaves `main` shippable | dates, names |
| Acceptance | observable checks for the whole design | implementation steps |
| Risks and open questions | each with who decides | reassurance |
| Changes after acceptance | dated log | rewrites |

**Decision record:** title (the decision as a sentence), Status, Context (facts, no solution), Decision (numbered D1, D2; one decision), Alternatives rejected, Consequences (costs included), In the code (paths and the test that holds the rule).

| Document | Target words | Limit |
| --- | --- | --- |
| Decision record | 600 | 900 |
| Design | 1,500 | 2,500 |
| Overarching design | 2,500 | 3,500 |
| README; `AGENTS.md` | 600; 700 | 900; 1,000 |
| How-to page | 400 | 700 |
| Lesson; limitation | 200 | 300 |

Over the limit means split. Twenty designs and fifteen records at target are about 39,000 words, near three hours of reading, which is why acceptance should follow roadmap phases.

### A.7 Style, and keeping it true

- Separate what is ("today", with a path) from what will be ("will").
- Cite evidence. Label "Assumption:", "Open question:" and "Not verified:".
- Short paragraphs, tables for comparisons, plain words, one word per thing, American English.
- Diagrams are Mermaid text, at most about 15 nodes.
- One sentence per source line, so a diff shows the sentences that changed.
- Living documents cite paths and names; only frozen documents cite line numbers, with the commit.

| Mechanism | Catches | Cost or gap |
| --- | --- | --- |
| Documents change in the same pull request as code; template checklist | undocumented behavior | relies on honesty |
| `check:docs` in continuous integration: links, identifiers, statuses, indexes, budgets, edits to accepted records, workaround register, commands named in `AGENTS.md`, spelling | structural drift | one script to maintain; cannot judge truth |
| Generated reference with a check mode | hand edits, stale pages | generator code |
| Tutorial and typed-input examples run as tests | broken instructions | test time |
| Truth pass before each release, at least quarterly | drift in hand-written pages | one session and one review |
| Optional linter, spelling and diagram parser | noise, typos, syntax | markdownlint-cli2 0.25.0 has 9 direct dependencies, cspell 10.7.0 has 21; mermaid 13.0.0 installs 38 packages, 39 MB |

A changelog edit should be a checklist item, not a required check: Keep a Changelog's unreleased 2.0.0 draft warns that a required check teaches people to add a line to pass it.

### A.8 In-app help from one source

| Source | Generates |
| --- | --- |
| Command registry | key dispatch, tooltips, instructor, shortcut sheet, `reference/tools.md` and `shortcuts.md`, agent command list |
| Message catalog, with kernel code mapping | status display, `reference/messages.md`, tests by code, later translation |
| `docs/user/` Markdown | GitHub pages; the app's `help/` folder at build time, so help matches the running build |
| Version, commit, kernel version at build | About box, saved files, bug form |

Short run-time text lives in code; long explanation lives in Markdown. A test fails when a command has no reference entry, a page names an unknown command or code, or a generated page is stale.

### A.9 What to mirror from the kernel project

| Kernel practice | Mirror? |
| --- | --- |
| `docs/decisions/` with a themed index and "ADR-N: the decision as a sentence" titles | Yes |
| Sections Context, Decision, Consequences, In the code; numbered parts cited in code | Yes, plus "Alternatives rejected" |
| Later changes folded into the record (`docs/decisions/README.md:13-15`) | No: records are immutable, so a rule cannot change without the owner seeing a new document |
| Limitations: plain list, `live/` and `retired/`, regression test, checked index | Yes, with short structured entries |
| Architecture map with "An edit, end to end" and "How the boundary is kept" | Yes, same headings |
| Guide snippets that run as a test; generated reference with a check | Yes |
| Release runbook, pull request requirements, issue forms, `SECURITY.md`, notices, reviewer instructions | Yes, shorter |
| American English checked by script | Yes |
| Plans rewritten in place | No: amended with a log, then frozen |
| No changelog file; no agent instructions | No: add both |
| Upper-case guide file names | No: lower-case, because they become help addresses |

### A.10 Practices drawn on

| Practice | Taken | Departure |
| --- | --- | --- |
| Diátaxis | four kinds of user documentation | user guide only; pages added on demand |
| Architecture decision records | one decision each, superseded rather than edited | adds alternatives (as MADR does) and "In the code" |
| arc42 | its twelve sections as a checklist | seven headings: purpose and quality goals, context, building blocks, how an edit runs, deployment, rules that hold everywhere, risks |
| C4 model (not verified here) | context and container views | plain flowcharts; Mermaid's C4 page lists unfinished features |
| Keep a Changelog | file name, Unreleased section, grouped types | dated entries if deployment stays continuous |
| Rust request-for-comments process | agree before code; substantial change needs a new document | merging is not acceptance; sequential numbers; no public comment period |
| `AGENTS.md` | one predictable instruction file | budgeted and checked |

### A.11 Order of adoption

1. **Documentation-only pass:** map, writing rules and templates; first decision record; this review; designs and decisions as Proposed; roadmap and issues; limitations; workaround register; first lesson; glossary; `AGENTS.md`, `CONTRIBUTING.md`, `CHANGELOG.md`; README as a front door. No `LICENSE` until the owner chooses.
2. **First code work:** documentation check, build stamp, pinned test runner.
3. **With the features:** command registry, message catalog, help build, generated reference, tutorial as a test.

## Appendix B: Bindings that are undocumented or only partly documented

| Binding | Effect | Code (`app.js`) | README | In the app |
| --- | --- | --- | --- | --- |
| Ctrl+Shift+Z | Redo | 2340 | no | no |
| Ctrl+S | Save | 2342 | no | no |
| Ctrl+A | Select all | 2343 | no | no |
| Command in place of Ctrl | same as Ctrl | 2339 | no | no |
| Delete, Backspace | Erase the selection | 2372 | no | no |
| Double-click an edge | Adds its faces | 1543 | no | no |
| Double-click empty space | Leaves the group | 1533 | no | no |
| Double-click a row in the Groups list | Opens the group | 2588 | no | no |
| Shift held while drawing | Keeps the current axis | 2371 | yes | no |
| One finger; two fingers | Tool; orbit and zoom | 2258-2294 | yes | no |
| Arrow keys | Right, Left, Up lock red, green, blue; Down clears | 2363-2369 | yes | hints do not say which arrow |
| Wheel; middle or right drag | Zoom; orbit, with Shift pan | 2271, 2320 | yes | Pan and Orbit hints only |
| Typed formats `12'6"`, `5' 3 1/2"`, `2.4m`, `300mm` | Exact input | 36-53 | yes | only `8,10` is shown |
| Esc | Clears typing, cancels, clears selection, leaves group, returns to Select, in that order | 2351-2361 | leaving a group only | partly |
| Shift+click; double-click and triple-click a face; drag right or left | Add; edges; body; inside or crossed | 1530-1577 | no | Select hint |
| Double-click in Push/Pull | Repeats the last distance | 1820 | no | hint |

## Refuted in verification

No finding was refuted. These claims were removed or corrected:

- "48 steps" was counted as an accurate README claim; it is only a maximum (DOCS-19).
- The failed deployments were presented as the cost of missing agent instructions; they were an ordering error between hosting settings and a merge (DOCS-3).
- The draft omitted that the status line, unlike the hint, carries its full text as a tooltip (DOCS-5).
- Undocumented bindings were counted as six; there are eight (DOCS-9).
- Whether `vendor.js` equals a fresh build was listed as unverified; it does, byte for byte.
- A count of comments that "give a reason" was dropped as not reproducible.
- The full inventory of interface text was cut for length.
