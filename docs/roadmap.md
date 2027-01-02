# Roadmap

The order of work.
`npm run update:docs` fills its tables from the work items of the [designs](designs/README.md), which remain the source of truth for what each item is.
[D000](designs/D000-overview.md#order-of-work) explains the phases.

- A phase ends in a state worth shipping and has an exit test.
- Within a phase, items are listed in the order to build them. An item's dependencies always come before it.
- "After" names what an item waits for. A design's identifier there means that design's items of earlier phases.
- Nobody builds from a design that is still Proposed, unless the owner approved that one item.
- Items in later phases are large on purpose. They are split when their design is accepted for building.
- Progress lives in the issues, listed in build order in [#5](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/5). This page changes only when the order or the set of work changes.

| Phase | Outcome | Work items | Sizes |
| --- | --- | --- | --- |
| [0 Safe ground](#phase-0-safe-ground) | No known way to lose work. Every merge is tested before it deploys. | 48 | 20 S, 27 M, 1 L, 0 XL |
| [1 Foundations](#phase-1-foundations) | A typed, layered codebase with one write path. Structure changes; behavior does not. | 60 | 11 S, 44 M, 5 L, 0 XL |
| [2 Durable documents](#phase-2-durable-documents) | Documents with identity, nesting and settings, a versioned format, safe storage. | 47 | 14 S, 29 M, 4 L, 0 XL |
| [3 Fluent modeling](#phase-3-fluent-modeling) | Everyday modeling is precise, fast, organized, discoverable and accessible. | 96 | 14 S, 56 M, 26 L, 0 XL |
| [4 Project work](#phase-4-project-work) | A real project can be modeled, documented, exchanged and reviewed. | 30 | 0 S, 5 M, 24 L, 1 XL |
| [5 Open platform](#phase-5-open-platform) | Programs drive Plumbline through a stable API. | 14 | 0 S, 3 M, 9 L, 2 XL |
| [6 Working together](#phase-6-working-together) | People share, comment and keep versions. | 12 | 0 S, 0 M, 9 L, 3 XL |
| [7 Paper and converters](#phase-7-paper-and-converters) | Drawings on paper, and files of other programs. | 12 | 0 S, 6 M, 5 L, 1 XL |
| | **Total** | 319 | 59 S, 170 M, 83 L, 7 XL |

## Phase 0: Safe ground

No known way to lose work. Every merge is tested before it deploys.

**Exit test.** The suite fails on page errors and on each seeded defect (D005). CI gates `main`. The five critical defects are fixed with regression tests. Every file passes a strict reader. License, notices and a version stamp ship.

| Order | Work item | Deliverable | Size | After | Issue |
| --- | --- | --- | --- | --- | --- |
| 1 | [D005-1](designs/D005-quality-engineering.md#work-items) | An honest suite that gates `main`: pinned tools, failure rules, a check per seeded defect, no fixed waits, workflow, ruleset | L | | [#39](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/39) |
| 2 | [D005-2](designs/D005-quality-engineering.md#work-items) | The test hook, the suite on Playwright's runner, the testing page | M | D005-1 | [#40](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/40) |
| 3 | [D005-3](designs/D005-quality-engineering.md#work-items) | Format, lint and the loose type check, required at zero | M | D005-1 | [#41](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/41) |
| 4 | [D005-4](designs/D005-quality-engineering.md#work-items) | Node tests of today's document and operations code, behind the seam | M | D005-1 | [#42](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/42) |
| 5 | [D005-5](designs/D005-quality-engineering.md#work-items) | Random edits in Node, stored sequences, the nightly workflow, the quarantine list | M | D005-3, D005-4 | [#43](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/43) |
| 6 | [D005-6](designs/D005-quality-engineering.md#work-items) | Seeded defects as a permanent job | S | D005-2, D005-5 | [#44](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/44) |
| 7 | [D005-7](designs/D005-quality-engineering.md#work-items) | Pictures: colors at named points, then eight reference pictures made in CI | M | D005-2 | [#45](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/45) |
| 8 | [D003-1](designs/D003-kernel-boundary.md#work-items) | Kernel contract suite in Node, with a probe for each of the ten register rows | M | | [#46](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/46) |
| 9 | [D003-2](designs/D003-kernel-boundary.md#work-items) | Upgrade gate in CI: the suite, lockstep versions, stored export list | S | D003-1, D005-1 | [#47](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/47) |
| 10 | [D003-3](designs/D003-kernel-boundary.md#work-items) | Upstream requests page; first reports filed | S | D003-1 | [#48](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/48) |
| 11 | [D011-1](designs/D011-file-format.md#work-items) | Strict reader for version 1, used by Open and autosave | M | D005-1, D003-1 | [#49](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/49) |
| 12 | [D011-2](designs/D011-file-format.md#work-items) | Files and autosave without the kernel's stamp and edit record, with `requires.kernel` | S | D011-1 | [#50](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/50) |
| 13 | [D011-3](designs/D011-file-format.md#work-items) | Fixtures and the kernel floor check in the upgrade gate | S | D011-2, D003-2 | [#51](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/51) |
| 14 | [D001-1](designs/D001-stabilization.md#work-items) | Paint is a color; the info panel is built from text | S | D005-1, D003-1 | [#52](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/52) |
| 15 | [D001-2](designs/D001-stabilization.md#work-items) | Autosave writes only this tab's own, newest work | M | D001-1 | [#53](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/53) |
| 16 | [D001-3](designs/D001-stabilization.md#work-items) | Save state is always visible | M | D001-2 | [#54](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/54) |
| 17 | [D001-4](designs/D001-stabilization.md#work-items) | Safe start, restore and open | M | D011-1, D001-3 | [#55](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/55) |
| 18 | [D001-5](designs/D001-stabilization.md#work-items) | Undo integrity | M | D001-1 | [#56](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/56) |
| 19 | [D001-6](designs/D001-stabilization.md#work-items) | Typed values bound to their edit | M | D001-5 | [#57](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/57) |
| 20 | [D001-7](designs/D001-stabilization.md#work-items) | Operations check their targets when they run | S | D001-6 | [#58](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/58) |
| 21 | [D001-8](designs/D001-stabilization.md#work-items) | Input slips | M | D001-6 | [#59](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/59) |
| 22 | [D001-9](designs/D001-stabilization.md#work-items) | First-session failures | M | D001-3 | [#60](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/60) |
| 23 | [D027-3](designs/D027-documentation-system.md#work-items) | Founding brief and review evidence committed | S | | [#61](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/61) |
| 24 | [D001-10](designs/D001-stabilization.md#work-items) | Wrong results are refused or flagged | M | D001-7, D027-3 | [#62](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/62) |
| 25 | [D003-4](designs/D003-kernel-boundary.md#work-items) | Push/Pull beside faces in its plane gives a closed solid | M | D003-1, D001-10 | [#63](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/63) |
| 26 | [D001-11](designs/D001-stabilization.md#work-items) | Small defects in the group list and marquee | S | D001-9 | [#64](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/64) |
| 27 | [D001-12](designs/D001-stabilization.md#work-items) | Small defects in the display, and two slow paths | M | D001-4 | [#65](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/65) |
| 28 | [D015-1](designs/D015-modeling-tools.md#work-items) | Follow Me keeps a profile's position and orientation on open and closed straight paths. Replaces the refusal of D001-10, whose tests stay. | M | D001-10, D003-1 | [#66](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/66) |
| 29 | [D015-2](designs/D015-modeling-tools.md#work-items) | A double-click repeats the last push or offset, or does nothing | S | D001-8 | [#67](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/67) |
| 30 | [D008-1](designs/D008-security-privacy.md#work-items) | The strict policy and its copy in the page, styles in a file, no install scripts, the lint pattern, the last three markup calls replaced | M | D001-1, D005-3, D011-1 | [#68](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/68) |
| 31 | [D013-1](designs/D013-units-typed-input.md#work-items) | Accept unambiguous everyday length notation; refuse ambiguous input instead of guessing | M | D005-1, D001-8 | [#69](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/69) |
| 32 | [D021-1](designs/D021-drawings-output.md#work-items) | Export a picture (PNG) of the current view | S | D005-1 | [#70](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/70) |
| 33 | [D006-1](designs/D006-release-delivery.md#work-items) | Generated third-party notices, shipped and linked; license allowlist enforced | S | | [#71](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/71) |
| 34 | [D006-2](designs/D006-release-delivery.md#work-items) | `LICENSE` as the owner decides, the other files of "Repository", the supported-browser statement | S | | [#72](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/72) |
| 35 | [D006-3](designs/D006-release-delivery.md#work-items) | Build stamp in the page and in saved files; release version 0.1.0; `CHANGELOG.md` | S | D011-1 | [#73](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/73) |
| 36 | [D008-4](designs/D008-security-privacy.md#work-items) | Privacy page, linked in the repository until D026-5, and "Erase this browser's data" for today's keys | S | D001-3, D006-3, D011-2 | [#74](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/74) |
| 37 | [D006-4](designs/D006-release-delivery.md#work-items) | One artifact: `build.json`, the local server, the suite on `dist/`, the `vendor.js` drift check, the boot loader | M | D005-1, D006-3 | [#75](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/75) |
| 38 | [D008-2](designs/D008-security-privacy.md#work-items) | Security cases in the gate: policy, no contact, refusal fixtures, names | M | D005-2, D006-4, D008-1, D011-1 | [#76](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/76) |
| 39 | [D008-3](designs/D008-security-privacy.md#work-items) | The first runner: geometry and display tried in a worker, for Open and restore | M | D001-4, D006-4, D008-1 | [#77](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/77) |
| 40 | [D006-5](designs/D006-release-delivery.md#work-items) | Release channels: `release` branch, tag rules, workflow, smoke test, runbook with every design's hand checks | M | D001-4, D006-3, D006-4 | [#78](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/78) |
| 41 | [D006-11](designs/D006-release-delivery.md#work-items) | Earlier versions: `/v0/` opens the original modeler; a page for unknown addresses | S | | [#343](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/343) |
| 42 | [D027-1](designs/D027-documentation-system.md#work-items) | Documentation check, required in CI | M | D005-1 | [#79](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/79) |
| 43 | [D027-13](designs/D027-documentation-system.md#work-items) | Generated index tables, roadmap and coverage page | S | D027-1 | [#360](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/360) |
| 44 | [D027-2](designs/D027-documentation-system.md#work-items) | README as a front door, with one product name | S | D027-1 | [#80](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/80) |
| 45 | [D027-4](designs/D027-documentation-system.md#work-items) | Workaround register in its new format, with its check | S | D027-1, D003-1 | [#81](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/81) |
| 46 | [D027-5](designs/D027-documentation-system.md#work-items) | Limitations register with today's entries, and the browsers and devices page | M | D027-1, D027-2, D005-1 | [#82](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/82) |
| 47 | [D005-8](designs/D005-quality-engineering.md#work-items) | Firefox and WebKit: the core set at the gate; the whole suite and the contract cases nightly | M | D005-2, D005-5, D003-1, D006-2, D027-5 | [#83](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/83) |
| 48 | [D027-6](designs/D027-documentation-system.md#work-items) | Runbooks for deploying and upgrading the kernel, and the first lesson | S | D027-1, D027-2, D003-1 | [#84](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/84) |

## Phase 1: Foundations

A typed, layered codebase with one write path. Structure changes; behavior does not.

**Exit test.** The core runs headless. Only the adapter imports the kernel. Every tool commits through commands that name their targets. Refusals show cataloged messages.

| Order | Work item | Deliverable | Size | After | Issue |
| --- | --- | --- | --- | --- | --- |
| 49 | [D005-9](designs/D005-quality-engineering.md#work-items) | Model library with records, the coverage report | M | D005-4 | [#85](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/85) |
| 50 | [D003-5](designs/D003-kernel-boundary.md#work-items) | Spike: the read model, and the core in a worker | M | D003-1, D005-8 | [#86](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/86) |
| 51 | [D003-10](designs/D003-kernel-boundary.md#work-items) | Early-warning run | M | D003-1, D005-1 | [#87](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/87) |
| 52 | [D002-1](designs/D002-architecture.md#work-items) | The `src/` tree and the two-stage build with source maps, after one formatting-only commit (OPS-9) | M | D001, D005, D006-4 | [#88](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/88) |
| 53 | [D002-2](designs/D002-architecture.md#work-items) | Layer list, structure check and baseline | S | D002-1 | [#89](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/89) |
| 54 | [D003-6](designs/D003-kernel-boundary.md#work-items) | Adapter core: definitions by id, results, code table, writer, stamps | M | D002-2, D003-1 | [#90](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/90) |
| 55 | [D003-7](designs/D003-kernel-boundary.md#work-items) | Workarounds 1 to 10 as one function each | M | D003-6 | [#91](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/91) |
| 56 | [D002-3](designs/D002-architecture.md#work-items) | The core stops calling the page: interim events, results, targets as arguments | M | D001, D005 | [#92](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/92) |
| 57 | [D002-4](designs/D002-architecture.md#work-items) | Sections 1 to 3 become `base`, `core/document` and `core/formats`, strictly typed | M | D002-2, D002-3, D003-1 | [#93](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/93) |
| 58 | [D002-5](designs/D002-architecture.md#work-items) | Sections 4, 5 and 13 become `core/commands` behind `core/api`; `base/schema`; the Node host | M | D002-4 | [#94](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/94) |
| 59 | [D002-6](designs/D002-architecture.md#work-items) | Plain-array math in `base` replaces three.js in base and core; an instance's matrix becomes 16 numbers (D010) | L | D002-5 | [#95](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/95) |
| 60 | [D002-7](designs/D002-architecture.md#work-items) | The three client stores | M | D002-5 | [#96](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/96) |
| 61 | [D002-8](designs/D002-architecture.md#work-items) | Sections 6 and 7 become `client/view` | M | D002-7 | [#97](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/97) |
| 62 | [D002-9](designs/D002-architecture.md#work-items) | Sections 8 to 10 become `client/tools` | L | D002-8 | [#98](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/98) |
| 63 | [D002-10](designs/D002-architecture.md#work-items) | Sections 11, 12 and 14 become `client/shell` and `hosts/browser`, with the action table (D022's ids) and the test hook | M | D002-9 | [#99](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/99) |
| 64 | [D002-11](designs/D002-architecture.md#work-items) | Conventions held by checks: tolerances, colors, headers, limits, every layer strict | L | D002-6, D002-10 | [#100](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/100) |
| 65 | [D010-1](designs/D010-document-model.md#work-items) | Plain-data document: schemas, mapping from `doc` and `Part`, invariant checker | M | D002-6, D003-6 | [#101](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/101) |
| 66 | [D005-10](designs/D005-quality-engineering.md#work-items) | Tests follow the layers: none reaches past `core/api`, and D010's checker judges every transaction | M | D002-5, D010-1, D005-5 | [#102](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/102) |
| 67 | [D010-2](designs/D010-document-model.md#work-items) | Ids from the host replace `newId`; the session's name; document id and name | S | D010-1 | [#103](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/103) |
| 68 | [D010-3](designs/D010-document-model.md#work-items) | Definition and document version labels; lineage steps; this design's lineage cases in the kernel contract suite | M | D010-1, D003-1 | [#104](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/104) |
| 69 | [D003-8](designs/D003-kernel-boundary.md#work-items) | Read model built and patched; display, picking and inference read it | L | D003-5, D003-6, D002-7, D010-3 | [#105](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/105) |
| 70 | [D003-9](designs/D003-kernel-boundary.md#work-items) | STEP and flat-pattern output wrapped, kernel imports closed, upgrade runbook rewritten | M | D003-7, D003-8, D027-6 | [#106](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/106) |
| 71 | [D010-4](designs/D010-document-model.md#work-items) | Entity references and the resolver; selection and edit context hold them | M | D010-3, D002-7 | [#107](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/107) |
| 72 | [D004-1](designs/D004-command-model.md#work-items) | The queue and its contract, with previews per drag | M | D002-5, D003-6 | [#108](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/108) |
| 73 | [D004-2](designs/D004-command-model.md#work-items) | Command table, schemas, `check`, results; tools and actions issue commands only. Replaces D001's target checks. | L | D004-1, D010-2, D010-4 | [#109](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/109) |
| 74 | [D007-1](designs/D007-performance.md#work-items) | Recipe, generator, cases, runner, first report; upstream requests | M | D002-5, D005-5, D003-3 | [#110](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/110) |
| 75 | [D007-2](designs/D007-performance.md#work-items) | Budgets enforced: gate counts and sizes, nightly trend, `stats()` | M | D007-1, D002-1, D005-2 | [#111](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/111) |
| 76 | [D006-6](designs/D006-release-delivery.md#work-items) | Dependency checklist, exact pins, grouped update configuration | S | D005-1, D003-1, D006-1 | [#112](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/112) |
| 77 | [D006-7](designs/D006-release-delivery.md#work-items) | Flag table with run-time resolution | S | D002-5 | [#113](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/113) |
| 78 | [D006-8](designs/D006-release-delivery.md#work-items) | Hashed file names, cache rules, update prompt, deployed source maps | M | D002-1, D006-4 | [#114](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/114) |
| 79 | [D027-9](designs/D027-documentation-system.md#work-items) | Truth pass: issue template and release runbook step | S | D006-5 | [#116](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/116) |
| 80 | [D008-5](designs/D008-security-privacy.md#work-items) | Trusted Types, with one policy for script names | S | D002-10, D005-8, D008-3 | [#117](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/117) |
| 81 | [D011-4](designs/D011-file-format.md#work-items) | Version 1 codec in `core/formats` over the plain-data document, and its JSON Schema | M | D002-5, D010-1 | [#118](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/118) |
| 82 | [D008-6](designs/D008-security-privacy.md#work-items) | Nightly altered fixtures through the reader | S | D005-5, D011-4 | [#119](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/119) |
| 83 | [D013-2](designs/D013-units-typed-input.md#work-items) | `base/units`: unit table, `parseValue`, `formatQuantity`; the core reports SI values | M | D013-1, D002-4 | [#120](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/120) |
| 84 | [D009-1](designs/D009-errors-recovery.md#work-items) | Catalog in `base/messages`: table, text, formatter. D001's and D008-3's strings and the operations' refusals and notes move to it. | M | D002-4, D013-2, D001, D008-3 | [#121](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/121) |
| 85 | [D009-2](designs/D009-errors-recovery.md#work-items) | The 39 `setStatus` calls take codes and follow the rules; the lint pattern | M | D009-1 | [#122](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/122) |
| 86 | [D009-3](designs/D009-errors-recovery.md#work-items) | Every code of D003, D004, D008 and D011 worded; the completeness test | M | D009-1, D003-6, D004-2, D011-1 | [#123](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/123) |
| 87 | [D009-6](designs/D009-errors-recovery.md#work-items) | Start-up states, failure screen, safe start. Replaces D001's start messages. | M | D009-1, D006-4, D001-4, D002-10 | [#124](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/124) |
| 88 | [D004-3](designs/D004-command-model.md#work-items) | Journal, draft, steps as data, but for `change` (D034-1); wave 1. Replaces D001's transaction ids. | M | D004-2, D010-3, D009-1 | [#125](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/125) |
| 89 | [D034-1](designs/D034-history.md#work-items) | The step: both calls of `Geometry`, and the change made inside the job | M | D004-3, D003-7 | [#456](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/456) |
| 90 | [D004-4](designs/D004-command-model.md#work-items) | Change record, change message, events, `restore` | M | D004-3, D002-7, D003-8 | [#126](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/126) |
| 91 | [D009-4](designs/D009-errors-recovery.md#work-items) | The presenter: routing, clearing, wrapping, core notices shown | M | D009-2, D004-4, D002-10 | [#127](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/127) |
| 92 | [D009-5](designs/D009-errors-recovery.md#work-items) | Diagnostic log and the one path for unexpected errors | S | D009-4, D005-2 | [#128](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/128) |
| 93 | [D009-7](designs/D009-errors-recovery.md#work-items) | Display containment and the lost-view states | M | D009-4, D003-8, D002-8 | [#129](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/129) |
| 94 | [D009-8](designs/D009-errors-recovery.md#work-items) | Model health: its three notices, and the check before export and on request | M | D009-4, D003-8 | [#130](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/130) |
| 95 | [D009-10](designs/D009-errors-recovery.md#work-items) | Diagnostics file and "Report a problem" | S | D009-5, D009-8, D006-2, D006-3 | [#131](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/131) |
| 96 | [D004-5](designs/D004-command-model.md#work-items) | Undo by the kernel, parked definitions, the limits; wave 2. Replaces D001's trim. | M | D004-3, D003-7 | [#132](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/132) |
| 97 | [D004-6](designs/D004-command-model.md#work-items) | `replaces`; wave 3. Replaces D001's tool memory. | M | D004-5, D034-1 | [#133](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/133) |
| 98 | [D009-9](designs/D009-errors-recovery.md#work-items) | Self-crossing check after a transform, with its register row, probe and upstream request | M | D009-3, D004-6, D003-8, D003-3, D027-5 | [#134](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/134) |
| 99 | [D004-7](designs/D004-command-model.md#work-items) | Wave 4: commands that make or join definitions | M | D004-6 | [#135](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/135) |
| 100 | [D013-3](designs/D013-units-typed-input.md#work-items) | The units menu issues `setSetting`; a preference holds only the defaults for new documents | S | D013-2, D004-3, D002-10 | [#136](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/136) |
| 101 | [D004-8](designs/D004-command-model.md#work-items) | `replaceDocument` and the sample; the old write path deleted | M | D004-7, D004-4, D013-3 | [#137](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/137) |
| 102 | [D004-9](designs/D004-command-model.md#work-items) | Actors and batches | M | D004-8 | [#138](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/138) |
| 103 | [D004-10](designs/D004-command-model.md#work-items) | Undo and redo from stored records, faults that keep the history, the log | M | D004-9, D034-1 | [#139](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/139) |
| 104 | [D007-3](designs/D007-performance.md#work-items) | View state per definition, patched and released | M | D007-2, D004-4, D003-8, D002-8 | [#140](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/140) |
| 105 | [D029-1](designs/D029-scripting-headless.md#work-items) | The rest of `Core`: queries, `read`, `write`, `export`, `entries`, and a level on every row | M | D003-9, D004-4, D005-10, D010-4, D011-4, D013-2 | [#141](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/141) |
| 106 | [D027-7](designs/D027-documentation-system.md#work-items) | Reference generator; command and message pages with JSON lists | M | D027-1, D004-2, D009-3 | [#142](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/142) |
| 107 | [D029-2](designs/D029-scripting-headless.md#work-items) | The `Api`, marked experimental: callers, function form, surface file, reference page | M | D029-1, D004-9, D013-2, D027-7 | [#143](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/143) |
| 108 | [D027-8](designs/D027-documentation-system.md#work-items) | Architecture description of the layered code | S | D027-7, D002-11 | [#144](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/144) |

## Phase 2: Durable documents

Documents with identity, nesting and settings, a versioned format, safe storage.

**Exit test.** Version 1 files migrate. Version 2 passes the same reader. A document library replaces the single slot, and two tabs cannot overwrite each other.

| Order | Work item | Deliverable | Size | After | Issue |
| --- | --- | --- | --- | --- | --- |
| 109 | [D010-5](designs/D010-document-model.md#work-items) | Component and group kinds; unused group definitions removed; purge; unique component names; until D016-1 a copied group becomes a component | M | D010-1, D004, D006-7 | [#145](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/145) |
| 110 | [D010-6](designs/D010-document-model.md#work-items) | Nesting: any definition as `parent`, cycle and depth checks, nested instances drawn, picked, and entered by today's double-click ([D016](designs/D016-objects.md) completes entering) | L | D010-5 | [#146](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/146) |
| 111 | [D010-7](designs/D010-document-model.md#work-items) | Document objects: envelope, kept unknown data, anchors updated at commit | M | D010-4, D004, D006-7 | [#147](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/147) |
| 112 | [D010-8](designs/D010-document-model.md#work-items) | Attribute table and carry rule, across both operands of a Boolean, the largest face deciding | M | D010-4, D004 | [#148](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/148) |
| 113 | [D010-9](designs/D010-document-model.md#work-items) | Placement classes: edits true in a stretched copy; mirrored instances refused in Explode and Booleans | M | D010-6, D010-7 | [#149](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/149) |
| 114 | [D011-5](designs/D011-file-format.md#work-items) | CBOR and tables, with the hashes of contents and document record | M | D011-4, D010-3 | [#150](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/150) |
| 115 | [D011-6](designs/D011-file-format.md#work-items) | Version 2 schema, its JSON Schema, and the migration from version 1 | M | D011-5 | [#151](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/151) |
| 116 | [D011-7](designs/D011-file-format.md#work-items) | Archive reader and writer, with assets, thumbnail, limits and salvage | L | D011-6 | [#152](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/152) |
| 117 | [D008-7](designs/D008-security-privacy.md#work-items) | The full runner: all six stages, archives, and the same interface in Node | M | D008-3, D011-7 | [#153](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/153) |
| 118 | [D012-1](designs/D012-storage.md#work-items) | Storage service: tables, guarded write, assembly, memory implementation | M | D011-7, D002-10, D006-7 | [#154](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/154) |
| 119 | [D012-2](designs/D012-storage.md#work-items) | Steps stored as they happen, and whole versions compared with them | M | D012-1, D004-10, D034-1, D007-1, D011-5, D029-1 | [#155](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/155) |
| 120 | [D012-3](designs/D012-storage.md#work-items) | Documents in a tab: New, Open and links | M | D012-2, D004-8, D010-2 | [#156](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/156) |
| 121 | [D012-4](designs/D012-storage.md#work-items) | One writer per document | M | D012-3 | [#157](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/157) |
| 122 | [D012-5](designs/D012-storage.md#work-items) | Save states, document name, quota, `storage` codes | M | D012-2, D009-4 | [#158](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/158) |
| 123 | [D012-6](designs/D012-storage.md#work-items) | Quarantine and the `opening` marker | S | D012-3, D009-6 | [#159](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/159) |
| 124 | [D012-7](designs/D012-storage.md#work-items) | Library screen: list, thumbnails, rename, duplicate, remove, templates | M | D012-4, D012-5 | [#160](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/160) |
| 125 | [D034-2](designs/D034-history.md#work-items) | Undo and Redo from stored steps, with the stop where the model was opened | M | D034-1, D012-3, D012-4, D004-10 | [#457](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/457) |
| 126 | [D034-3](designs/D034-history.md#work-items) | The History screen: going back, steps set aside, "Open as a copy", "Clear history" | M | D034-2, D012-7 | [#458](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/458) |
| 127 | [D018-1](designs/D018-materials.md#work-items) | Paint follows rules 1 and 2; `followColors` and workaround 7 retired, with its register row and probe | M | D010-8, D015-1, D027-4 | [#161](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/161) |
| 128 | [D018-2](designs/D018-materials.md#work-items) | Materials as document objects, their commands, and the mapping of version 1 colors; today's swatches choose materials | M | D018-1, D010-7, D011-6 | [#162](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/162) |
| 129 | [D008-8](designs/D008-security-privacy.md#work-items) | Erasing covers the library, with its steps and whole versions | S | D008-4, D012-7 | [#171](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/171) |
| 130 | [D034-4](designs/D034-history.md#work-items) | Limits: what goes first, and room made early | S | D034-3, D012-5 | [#459](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/459) |
| 131 | [D012-8](designs/D012-storage.md#work-items) | Switch-over: D001's keys migrated, the flag on | S | D008-7, D008-8, D012-6, D012-7, D018-2, D034-4 | [#163](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/163) |
| 132 | [D011-8](designs/D011-file-format.md#work-items) | Save writes version 2, Open reads both; the flag hiding kinds, nesting and document objects is removed | M | D011-7, D010-5, D010-6, D010-7, D012-8, D018-2 | [#164](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/164) |
| 133 | [D011-9](designs/D011-file-format.md#work-items) | Optional STEP copy | S | D011-8, D003-9 | [#165](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/165) |
| 134 | [D011-10](designs/D011-file-format.md#work-items) | Display parts in files and library, and the picture while a document opens | L | D011-8, D003-8, D008-7 | [#462](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/462) |
| 135 | [D011-11](designs/D011-file-format.md#work-items) | The text twin | S | D011-7 | [#463](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/463) |
| 136 | [D012-9](designs/D012-storage.md#work-items) | Files: save in place, download, drop, `ancestors`, the id rule | M | D012-8, D011-8 | [#166](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/166) |
| 137 | [D012-10](designs/D012-storage.md#work-items) | The camera and the open group, remembered with the document | S | D012-8 | [#167](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/167) |
| 138 | [D012-11](designs/D012-storage.md#work-items) | Export all, import all, and the move from an earlier address | M | D012-9 | [#168](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/168) |
| 139 | [D034-5](designs/D034-history.md#work-items) | Files that come back | S | D034-2, D012-9 | [#460](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/460) |
| 140 | [D034-6](designs/D034-history.md#work-items) | A copy with history, and histories in "Export all" and in the move to a new address | M | D034-5, D012-11 | [#461](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/461) |
| 141 | [D012-12](designs/D012-storage.md#work-items) | D001's three keys and autosave code removed | S | D012-8, D006-5 | [#169](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/169) |
| 142 | [D006-9](designs/D006-release-delivery.md#work-items) | Offline start and installation: service worker (D008's policy), manifest, recovery, erasing the copy | M | D006-8, D008-5, D011-1 | [#170](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/170) |
| 143 | [D006-10](designs/D006-release-delivery.md#work-items) | A change of address: the runbook, and the list that names the new one | S | D006-5, D012-11, D034-6 | [#115](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/115) |
| 144 | [D029-3](designs/D029-scripting-headless.md#work-items) | Files in Node; `validate`, `describe`, and `convert` to the current file version and the text twin | M | D029-2, D008-7, D011-8, D011-11 | [#172](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/172) |
| 145 | [D029-4](designs/D029-scripting-headless.md#work-items) | `window.plumbline` becomes the function form; the hook moves to `window.plumblineTest` | S | D029-2, D002-10, D005-2 | [#173](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/173) |
| 146 | [D031-1](designs/D031-agents.md#work-items) | `agent` on the rows, `trial`, and undo inside an open batch | M | D004-10, D029-2 | [#174](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/174) |
| 147 | [D031-2](designs/D031-agents.md#work-items) | Tool layer: list, handles, short names, units, turns, stored conversations | M | D031-1, D009-3 | [#175](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/175) |
| 148 | [D031-3](designs/D031-agents.md#work-items) | Experimental server on files | M | D031-2, D029-3 | [#176](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/176) |
| 149 | [D031-4](designs/D031-agents.md#work-items) | Both pages and both lists | S | D031-3, D027-7 | [#177](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/177) |
| 150 | [D027-10](designs/D027-documentation-system.md#work-items) | File format reference page | S | D027-7, D011-6, D011-10 | [#178](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/178) |
| 151 | [D007-4](designs/D007-performance.md#work-items) | Spatial index, rebuilt at idle; picking and inference read it | M | D007-3 | [#179](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/179) |
| 152 | [D007-5](designs/D007-performance.md#work-items) | The worker decision, and the move if all hold | L | D003-5, D004-8, D006-7, D007-2 | [#180](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/180) |
| 153 | [D007-6](designs/D007-performance.md#work-items) | Long-session case; the steps in memory measured and capped | S | D034-2, D007-2 | [#181](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/181) |
| 154 | [D013-4](designs/D013-units-typed-input.md#work-items) | Precision, the units `in`, `ft` and `cm`, and the `~` mark | M | D013-3, D011-8 | [#182](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/182) |
| 155 | [D013-5](designs/D013-units-typed-input.md#work-items) | Defaults by locale, the number-format preference, the first-start notice | M | D013-3, D009-4 | [#183](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/183) |

## Phase 3: Fluent modeling

Everyday modeling is precise, fast, organized, discoverable and accessible.

**Exit test.** The sample house is traced from a scaled image, edited inside with nesting, hide and tags, and exported as a picture of its front at 1:100. Budgets hold at the House reference model, heap growth excepted (D007). Every action works from the keyboard. Help ships with the app.

| Order | Work item | Deliverable | Size | After | Issue |
| --- | --- | --- | --- | --- | --- |
| 156 | [D007-7](designs/D007-performance.md#work-items) | Preview pipeline: stand-ins and exact overlays | L | D004-6, D007-3, D007-5 | [#184](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/184) |
| 157 | [D007-8](designs/D007-performance.md#work-items) | Idle work; the large-definition and reload notices | M | D007-4, D007-6, D009-4, D009-8 | [#185](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/185) |
| 158 | [D007-9](designs/D007-performance.md#work-items) | Drawing: instancing, shadows on change, culling | L | D007-3, D010-6 | [#186](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/186) |
| 159 | [D007-10](designs/D007-performance.md#work-items) | Start-up: sample file, shell first, on-demand loading, `/core` trial | M | D004-8, D011-10, D006-5, D007-2 | [#187](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/187) |
| 160 | [D007-11](designs/D007-performance.md#work-items) | Release gate and the supported size | S | D006-5, D027-5, D007-7, D007-8, D007-9, D007-10 | [#188](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/188) |
| 161 | [D022-1](designs/D022-interface-shell.md#work-items) | `client/shell/ui`; today's info panel and group list rebuilt on it | M | D002-10, D009-4, D005-8 | [#189](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/189) |
| 162 | [D022-2](designs/D022-interface-shell.md#work-items) | The full action table, the dispatcher, focus rules and platform key names | L | D022-1, D004-8, D006-7 | [#190](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/190) |
| 163 | [D022-3](designs/D022-interface-shell.md#work-items) | Regions, menus, folding, status line, short hints, name and save state | L | D022-2, D012-5, D012-7, D034-3 | [#191](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/191) |
| 164 | [D022-4](designs/D022-interface-shell.md#work-items) | Panel table, dock and drawer, with the History panel | M | D022-3, D004-4, D034-3 | [#192](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/192) |
| 165 | [D022-5](designs/D022-interface-shell.md#work-items) | Preference table and Settings; `plumbline.prefs` carried over | M | D022-3, D013-4, D013-5 | [#193](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/193) |
| 166 | [D022-6](designs/D022-interface-shell.md#work-items) | Shortcut editor and the switch for letters | M | D022-5 | [#194](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/194) |
| 167 | [D022-7](designs/D022-interface-shell.md#work-items) | Command palette | M | D022-3 | [#195](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/195) |
| 168 | [D022-8](designs/D022-interface-shell.md#work-items) | Context menu | M | D022-3 | [#196](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/196) |
| 169 | [D022-9](designs/D022-interface-shell.md#work-items) | Editable name, size, position and radius | M | D022-4, D004-6, D010-9, D009-1, D013-2 | [#197](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/197) |
| 170 | [D013-6](designs/D013-units-typed-input.md#work-items) | The measurements box as a text input with read-back. Replaces D001-8's rules for stray digits, Delete and Backspace. | M | D013-5, D002-10, D005-8 | [#198](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/198) |
| 171 | [D013-7](designs/D013-units-typed-input.md#work-items) | Typed corrections for Rectangle, Circle, Arc, Offset and Scale, counts included; Scale to a length | M | D013-6, D004-6 | [#199](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/199) |
| 172 | [D013-8](designs/D013-units-typed-input.md#work-items) | Points and slopes | M | D013-6 | [#200](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/200) |
| 173 | [D014-1](designs/D014-inference-guides.md#work-items) | Snap table and engine, with today's snaps as rows | L | D002-9, D007-4 | [#201](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/201) |
| 174 | [D015-3](designs/D015-modeling-tools.md#work-items) | Contract, tool runner and table, for today's 16 tools. Replaces D001-8's drag and copy rules. | L | D002-10, D004-8, D009-5, D013-6, D014-1, D022-2 | [#202](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/202) |
| 175 | [D014-2](designs/D014-inference-guides.md#work-items) | Hidden points, end-on lines, rectangles without area, and the marker | M | D014-1, D009-4 | [#203](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/203) |
| 176 | [D014-3](designs/D014-inference-guides.md#work-items) | Remembered edges and the new snaps | L | D014-2 | [#204](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/204) |
| 177 | [D014-4](designs/D014-inference-guides.md#work-items) | Locks per step, the Down arrow, and the indicator | M | D014-3, D015-3, D022-3 | [#205](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/205) |
| 178 | [D014-7](designs/D014-inference-guides.md#work-items) | Guides and Tape Measure | L | D014-3, D010-7, D011-8, D013-7, D022-2 | [#206](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/206) |
| 179 | [D014-8](designs/D014-inference-guides.md#work-items) | Protractor | M | D014-4, D014-7, D013-8 | [#207](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/207) |
| 180 | [D014-9](designs/D014-inference-guides.md#work-items) | Exact points where the read model has none | S | D014-2, D029-1 | [#208](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/208) |
| 181 | [D016-1](designs/D016-objects.md#work-items) | Components and groups at any depth, independent copies of groups, Make Unique, instance names; both made from any mix of faces, edges and objects | L | D010-6, D011-8, D009-3 | [#209](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/209) |
| 182 | [D016-2](designs/D016-objects.md#work-items) | Edit context as a path: path bar, entering, leaving, fading | M | D016-1, D010-9, D009-4, D007-4 | [#210](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/210) |
| 183 | [D015-4](designs/D015-modeling-tools.md#work-items) | One highlight, grouped faces, Escape, the path step, partly used selections, Select Whole Solid. Replaces D001-9's grouped-face message. | M | D015-3, D016-2 | [#211](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/211) |
| 184 | [D015-5](designs/D015-modeling-tools.md#work-items) | Polygon, Three-point Arc, Rotated Rectangle, Divide | M | D015-4, D003-7 | [#212](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/212) |
| 185 | [D014-5](designs/D014-inference-guides.md#work-items) | Drawing axes: Align, the Axes tool, Reset, and shapes that follow the edge they start on | L | D014-4, D016-2, D013-8 | [#213](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/213) |
| 186 | [D014-6](designs/D014-inference-guides.md#work-items) | Groups and components made while the axes are turned keep them | S | D014-5, D016-1 | [#214](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/214) |
| 187 | [D016-3](designs/D016-objects.md#work-items) | Hide, isolate and lock, with `visible` behind drawing, picking, snapping and selection | M | D016-2, D010-8 | [#215](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/215) |
| 188 | [D016-4](designs/D016-objects.md#work-items) | Tags and levels, with their panel | M | D016-3, D010-7, D022-4 | [#216](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/216) |
| 189 | [D016-5](designs/D016-objects.md#work-items) | Outliner and component list | L | D016-4, D007-2 | [#217](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/217) |
| 190 | [D016-6](designs/D016-objects.md#work-items) | Copies of loose geometry stay loose, with their register row, probe and kernel request | L | D004-6, D010-8, D003-3 | [#218](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/218) |
| 191 | [D015-6](designs/D015-modeling-tools.md#work-items) | Booleans with several operands, Trim, Split, facets on request; Explode for any group | L | D015-4, D007-7, D010-9, D016-6 | [#219](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/219) |
| 192 | [D016-7](designs/D016-objects.md#work-items) | Fragments: copy, cut, paste, paste in place and duplicate inside a document; Insert from the component list | M | D016-2, D016-6, D007-7 | [#220](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/220) |
| 193 | [D016-8](designs/D016-objects.md#work-items) | Properties on components and instances | S | D016-5 | [#221](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/221) |
| 194 | [D024-12](designs/D024-visual-design-rendering.md#work-items) | Sky and ground as a backdrop, axes without an end, and no far plane | M | D002-8 | [#441](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/441) |
| 195 | [D020-1](designs/D020-views-scenes.md#work-items) | The camera value and the camera module, for all three projections; drawing, picking, snapping and gestures use it | M | D002-8, D002-9, D012-10 | [#222](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/222) |
| 196 | [D020-2](designs/D020-views-scenes.md#work-items) | Parallel and two-point: button, Iso at the nearest corner, Bottom, Look at Face, the view's name, drawing in an upright view | M | D020-1, D002-10, D024-12 | [#223](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/223) |
| 197 | [D020-3](designs/D020-views-scenes.md#work-items) | Depth range, zoom limits and fit from the model's size | M | D020-1, D024-12 | [#224](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/224) |
| 198 | [D020-4](designs/D020-views-scenes.md#work-items) | Moves between views, Previous and Next View, Zoom to Selection, Field of View | M | D020-2, D020-3 | [#225](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/225) |
| 199 | [D020-5](designs/D020-views-scenes.md#work-items) | Site settings, the far-from-origin notice, `moveModel`, north from two points | M | D004-6, D009-4, D010-7, D011-8, D022-5 | [#226](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/226) |
| 200 | [D020-6](designs/D020-views-scenes.md#work-items) | Position Camera, Look Around and Walk | M | D020-4, D007-4, D013-6, D015-3 | [#227](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/227) |
| 201 | [D023-1](designs/D023-touch-pen-trackpad.md#work-items) | The input layer for all devices, with a recorder and stored sequences. Takes over D001-8's touch rules. | M | D015-3, D020-1, D005-8 | [#228](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/228) |
| 202 | [D023-2](designs/D023-touch-pen-trackpad.md#work-items) | Trackpad: pinch, the `scroll` preference and its notice, camera while O or H is held | M | D023-1, D022-5, D009-4 | [#229](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/229) |
| 203 | [D023-3](designs/D023-touch-pen-trackpad.md#work-items) | Double-clicks by the browser's count, and wider limits for taps | S | D023-1, D015-4 | [#230](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/230) |
| 204 | [D028-1](designs/D028-interoperability.md#work-items) | Format table, the runner's new jobs, loss reports, today's exports as rows, wrapper checks with probes, requests | L | D008-7, D009-4, D029-1, D003-9 | [#231](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/231) |
| 205 | [D028-2](designs/D028-interoperability.md#work-items) | Reference content: object, commands, drawing, snaps, Set Scale; pictures by dialog, drop and paste | L | D028-1, D010-7, D010-8, D011-8, D014-1 | [#232](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/232) |
| 206 | [D028-3](designs/D028-interoperability.md#work-items) | PDF pages: page, area and drawing scale | M | D028-2, D006-6 | [#233](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/233) |
| 207 | [D024-1](designs/D024-visual-design-rendering.md#work-items) | Token table in place of D002-11's colors, CSS variables, contrast test, lint pattern; axis, field and text colors corrected | M | D002-11, D005-7 | [#234](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/234) |
| 208 | [D024-2](designs/D024-visual-design-rendering.md#work-items) | Three lights in place of D001-12's, grid, axis letters and compass | L | D024-1, D024-12 | [#235](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/235) |
| 209 | [D024-3](designs/D024-visual-design-rendering.md#work-items) | Line shader: outlines, no seams, thinning, density; the edge-point case in D003's contract suite | L | D024-1, D007-3 | [#236](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/236) |
| 210 | [D024-4](designs/D024-visual-design-rendering.md#work-items) | States: two-tone outlines, dots, hatches, hidden parts, faded surroundings | L | D024-3 | [#237](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/237) |
| 211 | [D024-5](designs/D024-visual-design-rendering.md#work-items) | `Mark`, replacing `setOverlay`: snap shapes, dimensions, angles, stand-ins and previews | L | D024-4, D002-9, D013-2, D007-7 | [#238](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/238) |
| 212 | [D024-6](designs/D024-visual-design-rendering.md#work-items) | Style table with four styles, the switches, and their actions | M | D024-2, D024-3, D022-2 | [#239](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/239) |
| 213 | [D020-7](designs/D020-views-scenes.md#work-items) | Scenes: object, commands, panel, keys; view, tags and style; the opening rule | L | D020-4, D010-7, D011-8, D012-10, D016-4, D022-4, D024-6 | [#240](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/240) |
| 214 | [D024-7](designs/D024-visual-design-rendering.md#work-items) | Fitted shadows | M | D024-2, D007-9 | [#241](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/241) |
| 215 | [D024-8](designs/D024-visual-design-rendering.md#work-items) | Dark view and its preference | M | D024-4, D024-6, D022-5 | [#242](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/242) |
| 216 | [D024-9](designs/D024-visual-design-rendering.md#work-items) | Component styles, sizes, focus ring, motion, and the test page | M | D024-1, D022-1 | [#243](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/243) |
| 217 | [D024-10](designs/D024-visual-design-rendering.md#work-items) | Icon files, redrawn and new icons, tooltips, the plumb-bob as tab icon | M | D024-9, D022-2 | [#244](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/244) |
| 218 | [D024-11](designs/D024-visual-design-rendering.md#work-items) | Sketch style | M | D024-6 | [#245](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/245) |
| 219 | [D025-1](designs/D025-accessibility-i18n.md#work-items) | The checker in the gate, with a shrinking list of exceptions; page zoom allowed | S | D005-2, D006-6 | [#246](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/246) |
| 220 | [D025-2](designs/D025-accessibility-i18n.md#work-items) | Names, roles, states, visible labels and 24 px controls | M | D025-1, D018-2, D022-4 | [#247](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/247) |
| 221 | [D025-3](designs/D025-accessibility-i18n.md#work-items) | Announcer and its table; Describe | M | D025-2, D004-4, D009-4, D012-5 | [#248](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/248) |
| 222 | [D025-4](designs/D025-accessibility-i18n.md#work-items) | `keyOf`, in the dispatcher and the measurements box | S | D013-6, D022-2 | [#249](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/249) |
| 223 | [D025-5](designs/D025-accessibility-i18n.md#work-items) | System colors in the token table | S | D018-2, D024-9 | [#250](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/250) |
| 224 | [D025-6](designs/D025-accessibility-i18n.md#work-items) | Every interface text in the catalog; the type rule and the text test | L | D009-2, D015-3, D022-5 | [#251](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/251) |
| 225 | [D025-7](designs/D025-accessibility-i18n.md#work-items) | Region, dates, isolated values, start and end in style sheets, names from actions | M | D016-1, D024-9, D025-6 | [#252](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/252) |
| 226 | [D026-1](designs/D026-help-onboarding.md#work-items) | Help menu and About screen. Replaces D006-3's line. | S | D022-3, D006-1, D006-2, D006-3, D008-4, D009-10 | [#253](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/253) |
| 227 | [D026-5](designs/D026-help-onboarding.md#work-items) | Help build: pages, checks, sizes, offline | M | D006-6, D006-9, D007-2, D008-4, D024-9, D025-1, D027-5, D027-7 | [#254](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/254) |
| 228 | [D026-8](designs/D026-help-onboarding.md#work-items) | What's new: page, mark, opening sentences | S | D026-1, D026-5, D006-5, D006-8, D022-5 | [#255](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/255) |
| 229 | [D018-3](designs/D018-materials.md#work-items) | Materials on copies and components, `materialOf`, and the look kept when objects join or move | M | D018-2, D016-1, D007-9 | [#256](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/256) |
| 230 | [D025-8](designs/D025-accessibility-i18n.md#work-items) | Text outline: function, query, and outliner rows for solids, faces and edges | L | D016-5, D018-3, D025-6, D029-1 | [#257](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/257) |
| 231 | [D025-9](designs/D025-accessibility-i18n.md#work-items) | Keyboard target in every tool; Orbit and Pan by key | L | D013-8, D014-4, D015-4, D020-4, D025-3, D025-8 | [#258](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/258) |
| 232 | [D018-4](designs/D018-materials.md#work-items) | Translucent faces | M | D018-3 | [#259](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/259) |
| 233 | [D018-5](designs/D018-materials.md#work-items) | Materials panel, starter materials and the paint tool's keys | M | D018-4, D022-4 | [#260](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/260) |
| 234 | [D025-10](designs/D025-accessibility-i18n.md#work-items) | The house without a pointer, the hand checks, two trials, and the accessibility page | M | D006-5, D018-5, D020-7, D025-4, D025-5, D025-7, D025-9, D027-5 | [#261](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/261) |
| 235 | [D026-9](designs/D026-help-onboarding.md#work-items) | Empty states | S | D022-4, D025-6, D016-5, D018-5, D020-7 | [#262](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/262) |
| 236 | [D018-6](designs/D018-materials.md#work-items) | Colors handed to kernel writers, with the new register row and probe | S | D018-3, D003-9 | [#263](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/263) |
| 237 | [D028-4](designs/D028-interoperability.md#work-items) | STEP and STL exports rebuilt, with round-trip tests | L | D028-1, D010-6, D016-3, D018-6, D009-8 | [#264](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/264) |
| 238 | [D015-8](designs/D015-modeling-tools.md#work-items) | Mirror, first step | M | D015-4, D010-9, D016-6, D028-4 | [#265](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/265) |
| 239 | [D021-9](designs/D021-drawings-output.md#work-items) | Export Picture: format, size, scale, style, axes, ground and background; one for each scene | M | D013-5, D020-2, D020-7, D022-3, D024-6, D028-1 | [#299](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/299) |
| 240 | [D021-5](designs/D021-drawings-output.md#work-items) | Flat pattern renamed, its scale printed, approximate pieces marked | S | D028-1 | [#269](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/269) |
| 241 | [D015-7](designs/D015-modeling-tools.md#work-items) | Offset on lines, Thickness, Revolve, Round, Push/Pull to the next face | L | D015-4, D003-7, D007-7, D021-5 | [#270](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/270) |
| 242 | [D027-11](designs/D027-documentation-system.md#work-items) | Action, tool and snap reference pages; guide pictures from scenarios | M | D027-7, D014-1, D015-3, D022-2 | [#271](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/271) |
| 243 | [D026-2](designs/D026-help-onboarding.md#work-items) | Gesture table with today's rows, its completeness test, and its rows in the tool page | M | D015-3, D014-4, D022-2, D023-1, D027-11 | [#272](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/272) |
| 244 | [D026-3](designs/D026-help-onboarding.md#work-items) | Shortcut sheet | M | D026-1, D026-2, D022-6 | [#273](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/273) |
| 245 | [D026-4](designs/D026-help-onboarding.md#work-items) | Instructor panel. Replaces D022-3's More button. | M | D026-2, D022-4, D009-4, D013-6 | [#274](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/274) |
| 246 | [D026-6](designs/D026-help-onboarding.md#work-items) | Topics: F1, "Learn more", pages in Search, the topic test | M | D026-4, D026-5, D022-7, D009-3 | [#275](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/275) |
| 247 | [D026-7](designs/D026-help-onboarding.md#work-items) | Walk-through, its offer and its scenario | M | D026-4, D005-8, D012-3, D016-2, D022-5, D024-5, D025-3 | [#276](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/276) |
| 248 | [D027-12](designs/D027-documentation-system.md#work-items) | User guide, first edition | L | D027-11, D012-9, D013-7, D014-4, D016-4, D021-9, D028-2, D034-4 | [#277](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/277) |
| 249 | [D026-10](designs/D026-help-onboarding.md#work-items) | Topics for the messages above, and a trial with two newcomers | S | D026-3, D026-6, D026-7, D027-12 | [#278](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/278) |
| 250 | [D019-1](designs/D019-annotations-quantities.md#work-items) | The measuring module behind `summary` and `measure`, and the corrected info panel | M | D029-1, D007-8, D010-9, D013-4, D016-4, D022-9 | [#279](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/279) |
| 251 | [D031-5](designs/D031-agents.md#work-items) | `outline` as the first tool, and pictures of files | M | D031-3, D020-1, D025-8 | [#280](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/280) |

## Phase 4: Project work

A real project can be modeled, documented, exchanged and reviewed.

**Exit test.** A sample project is cut open, dimensioned and shown in pictures, round-trips its exchange formats, and can be reviewed on a tablet.

| Order | Work item | Deliverable | Size | After | Issue |
| --- | --- | --- | --- | --- | --- |
| 252 | [D016-9](designs/D016-objects.md#work-items) | Copy and paste between documents and tabs | L | D016-7, D011-8, D008-7 | [#281](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/281) |
| 253 | [D016-10](designs/D016-objects.md#work-items) | Save and insert components, and the library shelf | L | D016-9, D012-7 | [#282](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/282) |
| 254 | [D016-11](designs/D016-objects.md#work-items) | Openings that cut their wall and repeat with it, beginning with a breakdown | XL | D016-6, D016-10 | [#283](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/283) |
| 255 | [D017-1](designs/D017-sections.md#work-items) | The section plane, its tool, frame and handle; the clipped view with the moving fill; clicks, snaps, selection and shadows that follow the cut | L | D007-9, D012-10, D014-7, D015-4, D016-3, D020-4, D024-5 | [#284](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/284) |
| 256 | [D017-2](designs/D017-sections.md#work-items) | Outlines and fill at rest, the cut line, the three snaps, and `cuts` in the display style | L | D017-1, D007-8, D018-3, D024-6 | [#285](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/285) |
| 257 | [D017-3](designs/D017-sections.md#work-items) | Several planes, the Sections panel, scenes that keep planes, and floor plans from levels | L | D017-2, D016-4, D020-7, D022-4 | [#286](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/286) |
| 258 | [D018-7](designs/D018-materials.md#work-items) | Pictures on flat faces: import, limits, drawing, `shift` and `turn` | L | D018-5, D011-8, D008-7 | [#288](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/288) |
| 259 | [D019-2](designs/D019-annotations-quantities.md#work-items) | The `annotation` type, its commands, the following rule, the `readings` query and the notice | L | D010-7, D011-8, D003-8, D029-1, D009-4, D014-7, D016-1 | [#289](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/289) |
| 260 | [D019-3](designs/D019-annotations-quantities.md#work-items) | Dimension tool with radius, diameter and strings; drawing, style and visibility | L | D019-2, D024-5, D015-4, D014-4, D016-4 | [#290](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/290) |
| 261 | [D019-4](designs/D019-annotations-quantities.md#work-items) | Angle Dimension, and slopes as `6:12` | M | D019-3, D013-8 | [#291](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/291) |
| 262 | [D019-5](designs/D019-annotations-quantities.md#work-items) | Text tool, with values and properties in labels | M | D019-3, D016-8, D018-3 | [#292](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/292) |
| 263 | [D019-6](designs/D019-annotations-quantities.md#work-items) | Area tool, on faces and on corners, with totals in the panel | M | D019-1, D019-5 | [#293](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/293) |
| 264 | [D019-7](designs/D019-annotations-quantities.md#work-items) | Schedules: object, `quantities` query, panel | L | D019-6, D022-4 | [#294](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/294) |
| 265 | [D019-8](designs/D019-annotations-quantities.md#work-items) | CSV export of a schedule | M | D019-7, D028-1 | [#295](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/295) |
| 266 | [D020-8](designs/D020-views-scenes.md#work-items) | Sun by place, date and time, its panel, and scenes that keep it | L | D020-5, D020-7, D007-9, D024-2 | [#296](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/296) |
| 267 | [D028-5](designs/D028-interoperability.md#work-items) | Exchange files with records, the end-of-file checks with their cut-off cases, the nightly run | M | D028-1, D005-9 | [#300](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/300) |
| 268 | [D028-6](designs/D028-interoperability.md#work-items) | DXF as linework: layers, units, survey origin, entity limit | L | D028-2, D028-5, D020-5 | [#301](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/301) |
| 269 | [D028-7](designs/D028-interoperability.md#work-items) | Meshes: STL, OBJ, Collada and glTF | L | D028-2, D028-5, D007-9 | [#305](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/305) |
| 270 | [D028-8](designs/D028-interoperability.md#work-items) | STEP as components | L | D028-1, D028-5, D016-7 | [#306](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/306) |
| 271 | [D028-9](designs/D028-interoperability.md#work-items) | Make Edges and Make Solid | L | D028-6, D028-7, D016-7 | [#307](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/307) |
| 272 | [D028-10](designs/D028-interoperability.md#work-items) | glTF and 3MF exports | L | D028-4, D018-7 | [#308](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/308) |
| 273 | [D028-11](designs/D028-interoperability.md#work-items) | IFC as context, by level and class | L | D028-7, D016-4, D020-5 | [#309](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/309) |
| 274 | [D023-4](designs/D023-touch-pen-trackpad.md#work-items) | Fingers: aim and lift, reach, loupe, long press, 44 px controls | L | D023-1, D014-2, D022-8, D024-9 | [#310](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/310) |
| 275 | [D023-5](designs/D023-touch-pen-trackpad.md#work-items) | Review mode with its layouts, for phones, tablets and a tab without the lock | L | D023-4, D011-8, D012-9, D014-7, D016-4, D017-3, D020-6, D020-7, D021-1, D022-4 | [#311](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/311) |
| 276 | [D023-6](designs/D023-touch-pen-trackpad.md#work-items) | Touch editing on tablets: touch bar and keypad. Only after owner decision 6. | L | D023-5, D013-7, D014-4, D015-4, D022-3 | [#312](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/312) |
| 277 | [D023-7](designs/D023-touch-pen-trackpad.md#work-items) | Pen: palm, eraser end, side button, fingers for the view. Only after owner decision 6. | L | D023-6 | [#313](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/313) |
| 278 | [D015-9](designs/D015-modeling-tools.md#work-items) | Follow Me on arcs and circles | L | D015-1, D015-7 | [#314](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/314) |
| 279 | [D015-10](designs/D015-modeling-tools.md#work-items) | Array Along Path | L | D015-4, D016-6 | [#315](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/315) |
| 280 | [D015-11](designs/D015-modeling-tools.md#work-items) | Reversed faces and soft edges | L | D015-4, D010-8, D024-3 | [#316](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/316) |
| 281 | [D015-12](designs/D015-modeling-tools.md#work-items) | Mirror, second step, once a kernel release has the verb | L | D015-6, D015-8 | [#317](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/317) |

## Phase 5: Open platform

Programs drive Plumbline through a stable API.

**Exit test.** Public API 1.0, a command-line tool and an agent server, each with tests.

| Order | Work item | Deliverable | Size | After | Issue |
| --- | --- | --- | --- | --- | --- |
| 282 | [D031-9](designs/D031-agents.md#work-items) | A second core beside the open model, tried in three browser engines | M | D007-5, D034-1 | [#464](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/464) |
| 283 | [D031-10](designs/D031-agents.md#work-items) | Drafts: stored, shown, kept, discarded | M | D031-9, D022-4, D024-5, D034-3 | [#465](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/465) |
| 284 | [D031-11](designs/D031-agents.md#work-items) | Conflicts: what the agent is told, and what the user may choose | M | D031-10 | [#466](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/466) |
| 285 | [D029-5](designs/D029-scripting-headless.md#work-items) | Script runs in a draft: header, parameters, sealed frame, interpreter, limits, the list of callers, Stop; behind a flag until D029-6 | L | D029-2, D008-5, D013-5, D022-4, D031-11 | [#318](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/318) |
| 286 | [D029-6](designs/D029-scripting-headless.md#work-items) | Scripts panel, with scripts kept on the device | L | D029-5, D022-4, D012-8 | [#319](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/319) |
| 287 | [D029-7](designs/D029-scripting-headless.md#work-items) | Macros | L | D029-6 | [#320](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/320) |
| 288 | [D029-8](designs/D029-scripting-headless.md#work-items) | The package and command line, with `run`, and `convert` to each format D028 then writes | L | D029-3, D029-5, D028-4, D006-5 | [#321](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/321) |
| 289 | [D031-6](designs/D031-agents.md#work-items) | The server in D029's package, no longer experimental | L | D031-4, D031-5, D029-8 | [#322](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/322) |
| 290 | [D029-9](designs/D029-scripting-headless.md#work-items) | API 1.0: levels settled, examples, guide pages, the promise published | L | D029-7, D029-8, D031-6, D027-12 | [#323](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/323) |
| 291 | [D031-7](designs/D031-agents.md#work-items) | Connecting tabs, to look only: code, bridge, link worker, Agent panel, pictures, `focus`, Stop | L | D031-6, D006-5, D008-5, D022-4 | [#324](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/324) |
| 292 | [D031-8](designs/D031-agents.md#work-items) | Suggest and Edit in a tab: drafts, the direct way, "Take back" | L | D031-7, D031-11 | [#325](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/325) |
| 293 | [D030-1](designs/D030-extensions.md#work-items) | The full design, with a trial of an action, a tool and a converter | L | D029-9 | [#326](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/326) |
| 294 | [D030-2](designs/D030-extensions.md#work-items) | Installing, powers, frames, registry and own data; actions, styles and preferences | XL | D030-1, D012-8, D022-5, D024-6 | [#327](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/327) |
| 295 | [D030-3](designs/D030-extensions.md#work-items) | Tools, panels and converters, with the guide for authors | XL | D030-2, D015-3, D022-4, D028-7 | [#328](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/328) |

## Phase 6: Working together

People share, comment and keep versions.

**Exit test.** A reviewer opens a shared link and comments. Two versions are compared and merged. Live editing is built only after its full design is accepted.

| Order | Work item | Deliverable | Size | After | Issue |
| --- | --- | --- | --- | --- | --- |
| 296 | [D032-1](designs/D032-sharing-history.md#work-items) | Review copies, opened in review mode | L | D011-8, D012-9, D016-3, D016-8, D023-5 | [#329](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/329) |
| 297 | [D032-2](designs/D032-sharing-history.md#work-items) | The share service, its in-memory form and its runbook | L | D006-5 | [#330](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/330) |
| 298 | [D032-3](designs/D032-sharing-history.md#work-items) | Share links, view only | L | D032-1, D032-2, D008-7, D008-8, D011-10 | [#331](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/331) |
| 299 | [D032-4](designs/D032-sharing-history.md#work-items) | Comments in documents and review copies | L | D032-1, D010-7, D020-1, D022-4, D024-5 | [#332](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/332) |
| 300 | [D032-5](designs/D032-sharing-history.md#work-items) | Comments through links | L | D032-3, D032-4 | [#333](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/333) |
| 301 | [D032-6](designs/D032-sharing-history.md#work-items) | Versions panel, names and compare | L | D003-8, D034-3, D034-4, D022-4, D024-4, D029-1 | [#334](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/334) |
| 302 | [D032-7](designs/D032-sharing-history.md#work-items) | A second tab that follows | L | D004-4, D012-4, D034-2 | [#335](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/335) |
| 303 | [D032-8](designs/D032-sharing-history.md#work-items) | Merge of records: the common version, the merge screen, whole definitions as the choice | L | D032-6, D004-10, D011-8, D034-5 | [#336](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/336) |
| 304 | [D032-9](designs/D032-sharing-history.md#work-items) | Merge of solids, with four answers; its checks registered, with a probe | XL | D032-8, D003-3, D008-7, D009-9 | [#337](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/337) |
| 305 | [D033-1](designs/D033-realtime-collaboration.md#work-items) | The full design, with a trial against a relay in memory and one hour of two people | L | D007-5, D032-5, D032-7, D032-9 | [#338](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/338) |
| 306 | [D033-2](designs/D033-realtime-collaboration.md#work-items) | The relay: one person edits, others follow and comment | XL | D033-1, D032-3 | [#339](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/339) |
| 307 | [D033-3](designs/D033-realtime-collaboration.md#work-items) | Several editors: commands run again, merging, questions, undo | XL | D033-2, D034-3 | [#340](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/340) |

## Phase 7: Paper and converters

Drawings on paper, and files of other programs.

**Exit test.** The sample project yields dimensioned plans, sections and elevations on sheets. A SketchUp and a DWG file come in and an IFC file goes out, each with a loss report.

| Order | Work item | Deliverable | Size | After | Issue |
| --- | --- | --- | --- | --- | --- |
| 308 | [D021-2](designs/D021-drawings-output.md#work-items) | `LineDrawing`: full size, outlines, colors, limits, its register row and probe; requests filed | M | D018-6, D020-1, D028-1 | [#266](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/266) |
| 309 | [D021-3](designs/D021-drawings-output.md#work-items) | `Page`, the PDF and SVG module, and the font with its license | M | D021-2, D006-6 | [#267](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/267) |
| 310 | [D021-4](designs/D021-drawings-output.md#work-items) | Export View: dialog, scales, paper, caption, scale bar | M | D021-3, D021-9, D016-3 | [#268](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/268) |
| 311 | [D021-6](designs/D021-drawings-output.md#work-items) | Sheets and placed views, as lines or pictures: objects, commands, panel, sheet on screen, redrawing | L | D021-4, D010-7, D011-8, D020-7, D022-4 | [#297](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/297) |
| 312 | [D021-7](designs/D021-drawings-output.md#work-items) | Title block, revisions, north point, Issue | M | D021-6, D034-3, D020-5, D028-2 | [#298](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/298) |
| 313 | [D021-8](designs/D021-drawings-output.md#work-items) | DXF of a view at true size | M | D021-4, D028-6 | [#302](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/302) |
| 314 | [D017-4](designs/D017-sections.md#work-items) | `cutAway` for drawings, in the runner, with its register row and probe | L | D017-3, D003-9, D008-7, D028-1 | [#287](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/287) |
| 315 | [D021-10](designs/D021-drawings-output.md#work-items) | Section views, annotations and reference content on drawings | L | D021-6, D021-8, D017-4, D019-4, D019-6 | [#303](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/303) |
| 316 | [D021-11](designs/D021-drawings-output.md#work-items) | Flat patterns of several objects, with options, SVG and DXF | M | D021-3, D021-5, D021-8 | [#304](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/304) |
| 317 | [D028-12](designs/D028-interoperability.md#work-items) | Read SketchUp files: trial, design, converter | XL | D028-5, D016-7, D018-7 | [#442](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/442) |
| 318 | [D028-13](designs/D028-interoperability.md#work-items) | Read DWG files: trial, design, converter | L | D028-6 | [#443](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/443) |
| 319 | [D028-14](designs/D028-interoperability.md#work-items) | Write IFC files: trial, design, converter | L | D028-4, D016-4 | [#444](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/444) |
