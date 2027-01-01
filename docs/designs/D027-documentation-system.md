# D027 Documentation system: guides, reference and checks

| | |
| --- | --- |
| Status | Proposed |
| Area | Experience |
| Phase | 0 to 3 |
| Depends on | Phase 0: D003, D005. Phase 1: D002, D004, D006, D009. Phase 2: D011. Phase 3: D012, D013, D014, D015, D016, D021, D022, D028. |
| Addresses | 2026-12 review: DOCS-1, DOCS-3, DOCS-6, DOCS-7, DOCS-14, DOCS-17, DOCS-10, DOCS-19 |
| Tracking issue | [#32](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/32) |

## Summary

Plumbline gets a user guide, generated reference pages, a register of known limits, a lessons log and runbooks (step-by-step procedures).
They complete the [documentation standard](../standards/documentation.md).
One script, required in CI, takes over the hand checks a machine can do.
Reference pages are generated from the declaration tables, and every known limit and kernel workaround names a test.
[D026](D026-help-onboarding.md) builds the in-app help from the guide.

## Problem

Before this documentation set, the only record was a README of 683 words (DOCS-1), and coding agents had no instructions (DOCS-3).
The standard, `AGENTS.md`, an architecture description and a workaround register now exist, but only a person checks them.

- The code cites eight kernel workarounds by number. No test names one (DOCS-6), and the founding brief that numbered them is untracked (DOCS-14).
- Known limits are spread over `README.md`, a closed pull request and a test line that asserts nothing (DOCS-7).
- No procedure exists for a release or a kernel upgrade (DOCS-6). Two deployments failed because the hosting service's build command named a script the commit lacked (DOCS-3).
- Nothing programmable has a reference (DOCS-10).
- The README says "three static files"; `build/site.mjs` copies five. The product has four names (DOCS-17).
- The scripts behind the review's numbers sit in a temporary folder (DOCS-14).

## Goals

1. CI fails a pull request that breaks a relative link, cites an unknown identifier, exceeds a word limit or leaves a generated page stale.
2. No hand-written page restates a declaration table.
3. Every live limitation and workaround names a test that runs in CI.
4. Deploying and upgrading the kernel each have a checked runbook.
5. When Phase 3 ends, a user guide exists whose tutorial runs as a test.

## Non-goals

- The standard itself, and the in-app help of D026.
- Workaround entries, their tests, the steps of a kernel upgrade and upstream requests (KC-6): [D003](D003-kernel-boundary.md).
- The changelog, the release process, and the contributing and security files (OPS-16): [D006](D006-release-delivery.md).
- The testing page (DOCS-11): [D005](D005-quality-engineering.md). Module headers and types (DOCS-15): [D002](D002-architecture.md).
- API reference content: [D029](D029-scripting-headless.md). The page for agents that use the product (DOCS-16): [D031](D031-agents.md). Both use the generator here.
- A documentation website, a translated guide, and a diagram syntax check (38 packages; DOCS report, Appendix A.7).

## Design

### Document types added

**Decision: six types complete the standard.**
The first document of a type adds its row to the standard and to the [map](../README.md).

| Type | Home | Ages as | Word limit |
| --- | --- | --- | --- |
| User guide page | `docs/guide/` | Living | 700 |
| Generated reference | `docs/guide/reference/` | Generated, never edited | None |
| Limitation | `docs/limitations/` | Live, then retired | 300 |
| Workaround register (exists) | `docs/architecture/kernel-workarounds.md` | Living | None |
| Lesson | `docs/lessons/` | Frozen when merged | 300 |
| Runbook | `docs/runbooks/` | Living | 700 |

### The documentation check

**Decision: one script, `npm run check:docs`, using only Node's built-in modules, is a required check in CI.**

| Check | Rule |
| --- | --- |
| Links and identifiers | Every relative link, anchor, design, work item, decision record and finding cited exists. |
| Structure | Designs and decision records keep their template's sections and a valid status. Each folder index lists every file. |
| Acceptance shape | A pull request that sets a status to Accepted changes only status lines and the matching status in the folder index. |
| Limits | No document exceeds its word limit or holds more than two diagrams. |
| Language | No British spelling from a fixed list, except in published reviews. No temporary path in any file under `docs/`. |
| Paths and commands | Every repository path and `npm run` script named in a living document, except the roadmap, exists. |
| Registers | The rules for workarounds and limitations below, added by D027-4 and D027-5. |
| Generated pages | Running a generator changes nothing. Added by D027-7 and D027-13. |

The check cannot judge truth or see who accepted a design.
An edit to a frozen document gives a warning, not a failure, because typos may be corrected.
Seeded defects (deliberate faults) test the script.
Its budget is 30 seconds in CI, with no network.

### Workaround register

**Decision: the register keeps the numbers the code already cites, and each entry names the test that says when it can go.**
Today's [register](../architecture/kernel-workarounds.md) is a table of ten rows with no tests.
D027-4 moves it to the format below; D003 owns what each entry says.
A *probe* is a contract test that fails when the kernel stops needing the workaround.

```text
## Workaround 4: <the kernel behavior, in one sentence>
Plumbline:   what the code does about it
Kind:        missing option | kernel design | gap | not used yet
Observed at: kernel 0.2.0
Upstream:    the request in D003's list, or "by design"
Code:        the functions that carry it
Probe:       the name of the test
Findings:    review findings
Retire when: the condition
Status:      Live | Retired at kernel <version>
```

The check enforces three rules:

- every number cited in code has a Live entry, and each number appears once;
- every Live entry has a code mark, and names functions and a probe that exist;
- a Retired entry stays on the page, with no code mark left.

Rows 9 and 10 have no code mark, so D027-4 adds two comments.

### Limitations register

**Decision: one file per limitation, each with a test, in `live/` and `retired/` folders, as the kernel project keeps its own.**

| File | Holds |
| --- | --- |
| `README.md` | For users: what does not work, one plain sentence per entry. |
| `browsers-and-devices.md` | What was tested, and what never was. D006's supported-browser statement links here. |
| `live/<slug>.md` | What you see, the cause (kernel or Plumbline), what to do instead, the test, and the design that will end it. |
| `retired/<slug>.md` | The entry, with the test that shows the limit is gone. |

A missing feature belongs on the roadmap: an entry describes something a user can attempt today and be surprised by.
Its test names it and asserts the limited behavior, so a failure means the limit moved and the entry must change.

### Generated reference

**Decision: by D000 rule 10, one generator writes every reference page from the declaration tables; the pages are committed.**
`npm run docs:reference` writes them, and the documentation check compares them.

```mermaid
flowchart LR
    T[Declaration tables] --> G[Reference generator]
    S[File schema] --> G
    G --> R[Reference pages]
    G --> J[JSON lists for agents]
    X[Test scenarios] --> I[Guide pictures]
    I --> H[Hand-written guide pages]
    R --> B[Help build, D026]
    H --> B
    C[Documentation check] -. checks .-> R
    C -. checks .-> H
```

| Page | Generated from | Source owner | Phase |
| --- | --- | --- | --- |
| `commands.md`, `commands.json` | Command and query tables | D004, D029 | 1 |
| `messages.md`, `messages.json` | Message catalog | D009 | 1 |
| `file-format.md` | Published JSON Schema | D011 | 2 |
| `actions.md`, with shortcuts | Action table | D022 | 3 |
| `tools.md` | Tool table | D015 | 3 |
| `snaps.md` | Snap table | D014 | 3 |
| API reference | Public API declarations | D029 | Set by D029 |

The generator runs in Node, and its output is sorted by id without a date, so the same tables give the same bytes.
A table row without an id, a title and a one-sentence summary fails the check.
Assumption: the action and tool tables, which belong to the browser client, can be loaded in Node.

### User guide

**Decision: the guide is Markdown in `docs/guide/`, in four kinds, and a page is written when its feature ships.**
The kinds are `tutorials/`, `how-to/` (one task per page), `explanation/` and the generated `reference/`.

- The "Help and documentation" row of each design names the pages it adds.
- File names do not change after merge. They become help addresses (D026) and targets of "learn more" links.
- Each tutorial has an acceptance scenario of the same name, which also takes the page's pictures, with `page.screenshot()`.
- A test parses each typed-input example with [D013](D013-units-typed-input.md)'s grammar.
- Pictures are committed. The check fails for one that no scenario produces or that has no text alternative.

The first edition has one tutorial, which follows the exit test of Phase 3, and how-to and explanation pages for exact sizes, groups, files and snapping.
It states the real undo limit as [D004](D004-command-model.md) leaves it (DOCS-19).

### Living pages and how each stays true

**Decision: each page below has a named mechanism that keeps it true, and a truth pass before each release covers what no mechanism can.**

| Page | Rule | Kept true by |
| --- | --- | --- |
| Architecture description | Seven headings: purpose, context, building blocks, an edit end to end, deployment, rules that hold everywhere, risks. | The path check. D027-8 rewrites [today's page](../architecture/README.md) and generates its building-blocks table from the layer list of D002's import check. |
| Runbook | When to use it, numbered steps with commands and expected results, how to check, how to undo. | The command check. A design that changes a procedure rewrites its runbook. |
| Lesson | What happened, why, the rule, and where the rule now lives. | Not merged unless it names a check, a test, a runbook step or a line of `AGENTS.md`. |
| `AGENTS.md` | A new rule enters only from an accepted decision record or a lesson. Tool-specific files only point to it. | The check: its word limit, and each command, path and decision record it names. |
| [Glossary](../glossary.md) | A new term is added here first. | The check: each term is defined once. |

Assumption: D002 keeps its layer list as data.
Phase 0 delivers `deploying.md`, and `upgrading-the-kernel.md` with D003's steps.
D006 writes `releasing.md`.
`deploying.md` records the rule the failed deployments lacked: a script reaches every built branch before a hosting setting names it.
A truth pass, tracked by one issue, confirms or corrects every hand-written living page.
The documentation check fails when its form misses one.

### README, brief and review evidence

**Decision: the README becomes a front door, and "Plumbline" is the one name a person reads.**
Within 900 words, a limit the standard gains, it says what the product is, shows a picture, gives the commands and Node version, and links to the map.
Links replace its "Known limits" and "Deployment" sections once D027-5 and D027-6 give them a home.
The repository, package and hosting names are listed once, as identifiers.
D027-2 fixes the one British spelling in `_headers` and proposes the repository description and topics, which the owner sets.

**Decision: the founding brief and the review's scripts are kept beside the review, frozen.**
The brief goes unedited to `docs/reviews/2026-12/founding-brief.md`.
The scripts go to `docs/reviews/2026-12/evidence/`, without any that show how to exploit a weakness.
Screenshots are not kept.
The review text is frozen, so the [reviews index](../reviews/README.md) links to both.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | One check script with no third-party packages | One file to maintain. D006 prefers the platform to a dependency. | A Markdown linter and a spelling tool: 9 and 21 direct dependencies (DOCS report, Appendix A.7). Hand checks decay. |
| 2 | Reference pages are generated and committed | They cannot drift, and a change shows as a diff. | Hand-written pages: shortcut text already has five sources (DOCS-9). Generating only at build leaves no diff to review. |
| 3 | The register keeps the code's workaround numbers | Ten comments already cite them. | New identifiers. |
| 4 | One file and one test per limitation | A limit cannot move unseen. | A list in the README, with no tests. |
| 5 | Guide pages are written when a feature ships | Phases 2 and 3 replace the interface a guide written now would describe. | Write the full guide now. |
| 6 | The truth pass is tied to releases and tracked by an issue | Progress lives in issues. | Review dates on pages, which go stale. |
| 7 | The brief is filed with the review, frozen | No new document type is needed. | Leave it untracked: ten decision records cite a source that readers cannot open. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. `file-format.md` is generated from D011's schema. |
| Performance | None in the application. |
| Security and privacy | Entries describe a weakness and its fix, never the steps ([D008](D008-security-privacy.md)). Private reports never enter the repository. |
| Accessibility | Guide pictures need a text alternative. Guide pages become in-app help, so [D025](D025-accessibility-i18n.md)'s rules apply. |
| Help and documentation | This design is the source D026 builds help from. |
| Tests | Seeded defects, one test per limitation, tutorial scenarios, parsed typed-input examples. |
| Kernel | No kernel feature is needed. Probes run in D003's contract suite. |

## Risks

| Risk | Response |
| --- | --- |
| The documentation load is too high for a small team. | Generate before writing. If needed, fold lessons into `AGENTS.md` and runbooks into the contributing guide. |
| Pictures taken on software rendering differ from a real GPU. | Not verified: only software rendering was run. Pictures are retaken at each truth pass. |
| The review could not reach the hosting settings, a rollback or the repository rules. | Not verified. D027-6 walks through the deployment runbook on the real project. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D027-1 | Documentation check, required in CI | 0 | M | D005-1 | The check passes on `main`, and fails on each seeded defect: broken link, unknown identifier, missing index line, design over its limit, missing script. |
| D027-2 | README as a front door, with one product name | 0 | S | D027-1 | The README passes the check, and each README claim faulted by DOCS-6, DOCS-17 and DOCS-19 is corrected. |
| D027-3 | Founding brief and review evidence committed | 0 | S | None | Both are under `docs/reviews/2026-12/`, linked from the reviews index, without temporary paths. |
| D027-4 | Workaround register in its new format, with its check | 0 | S | D027-1, D003-1 | Removing an entry, a probe or a code mark each fails the check. |
| D027-5 | Limitations register with today's entries, and the browsers and devices page | 0 | M | D027-1, D027-2, D005-1 | Each limit in `README.md`, pull request 1 and the acceptance log is a live entry whose test runs in CI, a line on the browsers and devices page, or, if a missing feature, on the roadmap. |
| D027-6 | Runbooks for deploying and upgrading the kernel, and the first lesson | 0 | S | D027-1, D027-2, D003-1 | Someone other than the author completes a deployment on the real project and rehearses an upgrade on a branch, and the lesson on the failed deployments names a runbook step. |
| D027-13 | Generated index tables, roadmap and coverage page | 0 | S | D027-1 | Changing a status or a work item without regenerating fails CI. |
| D027-7 | Reference generator; command and message pages with JSON lists | 1 | M | D027-1, D004-2, D009-3 | Adding a command or a message without regenerating fails CI. |
| D027-8 | Architecture description of the layered code | 1 | S | D027-7, D002-11 | The page has the seven headings, and moving a module between layers without regenerating fails CI. |
| D027-9 | Truth pass: issue template and release runbook step | 1 | S | D006-5 | The release runbook holds the step, and one pass has run with its corrections merged. |
| D027-10 | File format reference page | 2 | S | D027-7, D011-6 | Changing the schema without regenerating fails CI. |
| D027-11 | Action, tool and snap reference pages; guide pictures from scenarios | 3 | M | D027-7, D014-1, D015-3, D022-2 | Every handled key is in `actions.md` or `tools.md`, and the check fails for a picture no scenario produces. |
| D027-12 | User guide, first edition | 3 | L | D027-11, D012-9, D013-7, D014-4, D016-4, D021-4, D028-2 | The tutorial runs as an acceptance scenario, each typed-input example parses, and the first-edition pages exist. |

## Open questions

The owner answered question 1 on 31 December 2026: commit both.

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | May the founding brief and the review's scripts be committed to the public repository? | Commit; keep private | Commit both, once the owner has read the brief for anything private. The register explains the workaround numbers either way. |
| 2 | Is anything renamed to match the product name? | Rename the repository and hosting project; rename nothing | Rename nothing. A new web address leaves work stored in the browser behind. D006 covers a move to an owned domain. |
| 3 | Is the guide also a public website? | Repository and in-app help; a separate site | Repository and in-app help only, in English (D025). |
