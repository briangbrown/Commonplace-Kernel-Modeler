# Application review, December 2026

| | |
| --- | --- |
| Date | 30 December 2026 |
| Commit reviewed | `1ee354c` |
| Kernel | 0.2.0 as published; upstream source read at 0.2.1-pre.0 |
| Status | Frozen: a record of that date, not updated |
| Reports | 18, in [reports/](reports/) |

## Summary

Plumbline is a working prototype with a sound modeling core.
An architect can draw, push, pull, snap and type exact sizes.
What surrounds the core is weak.
Saved work can be lost without a message, and opened files are trusted almost completely.
Some ordinary edits give a wrong shape and report success.
The interface assumes a mouse, a wide window and a US keyboard.
No automatic test runs before a change goes live.
The review produced 356 findings: 18 critical, 68 high, 201 medium and 69 low.
The critical findings describe five defects.

## How the review was done

- **First pass.** One reviewer for each of the 18 dimensions listed below wrote a report with evidence.
- **Second pass.** A second reviewer re-ran or re-read every critical and high finding and corrected the report.
- **Result.** 219 findings confirmed as written, 101 corrected, 36 added, none refuted.
- **Environment.** Headless Chromium with software rendering, and Node 22, where the kernel also ran alone.
- **Citing a finding.** By report key and number, such as `PERF-3`.
- **Severity.** Critical (work is lost, a file or link can do harm, or core use is blocked), high (serious for users, or makes most later work harder), medium (noticeable but contained), low (minor).
- **Kind.** Bug (wrong behavior), gap (missing), risk (possible later harm), debt (makes change harder), fact (information), opportunity (useful, within reach).

## Results at a glance

Reports overlap: the columns count findings, not separate defects.

| Report | Critical | High | Medium | Low | State in one sentence |
| --- | --- | --- | --- | --- | --- |
| [ARCH](reports/ARCH.md): Architecture and maintainability | 1 | 6 | 13 | 4 | One 2,784-line module with sound layering but no enforced boundaries, types or unit tests. |
| [BUG](reports/BUG.md): Correctness and robustness | 3 | 6 | 12 | 3 | Undo is reliable in ordinary use; Follow Me, stretched groups and some pushes give wrong results. |
| [PERF](reports/PERF.md): Performance baseline | 2 | 2 | 9 | 3 | Small models are fast; cost grows with the whole model. |
| [SEC](reports/SEC.md): Security and privacy | 4 | 1 | 7 | 4 | No model data leaves the page, but opened files are trusted. |
| [UX](reports/UX.md): Ease of use and interaction design | 1 | 8 | 15 | 2 | Drawing feels right; saving, messages, help and touch do not. |
| [A11Y](reports/A11Y.md): Accessibility, internationalization and device support | 0 | 5 | 15 | 7 | It works for sighted mouse users on wide windows, not for others. |
| [VIS](reports/VIS.md): Visual design and rendering quality | 0 | 2 | 17 | 7 | The interface has an identity; the viewport looks flat and has no true elevations. |
| [FEAT](reports/FEAT.md): Feature completeness for architects | 0 | 9 | 11 | 1 | A sound massing tool: of 102 capabilities, 17 are present, 18 partial, 67 missing. |
| [DATA](reports/DATA.md): Document model, file format, persistence and versioning | 4 | 3 | 7 | 6 | Geometry is saved exactly, but in one fragile browser slot. |
| [IO](reports/IO.md): Import and export | 1 | 3 | 12 | 5 | STEP geometry is exact but loses names and colors; only Plumbline's own files open. |
| [API](reports/API.md): Extensibility, scripting and agent readiness | 1 | 5 | 12 | 2 | No public programming interface exists, but 18 operations are a good seed. |
| [OPS](reports/OPS.md): Testing, delivery and repository hygiene | 0 | 3 | 11 | 3 | A repeatable test suite exists, but nothing runs it before a release. |
| [DOCS](reports/DOCS.md): Documentation | 0 | 5 | 12 | 2 | One README is the whole written record, and the application has no help. |
| [COLLAB](reports/COLLAB.md): Real-time collaboration readiness | 1 | 4 | 14 | 1 | The kernel is close to ready; the application is built for one user in one tab. |
| [KA](reports/KA.md): Kernel verbs and queries | 0 | 3 | 13 | 3 | The application uses 22 of 66 kernel exports; its eight workarounds for kernel gaps are still needed. |
| [KB](reports/KB.md): Kernel format packages and agent server | 0 | 1 | 10 | 7 | STEP, STL, DXF and IFC import are within reach once documents can hold them. |
| [KC](reports/KC.md): Kernel guarantees, limits and direction | 0 | 2 | 8 | 5 | Refused edits are harmless, but the validity check has gaps and the interface may change. |
| [ECO](reports/ECO.md): Third-party building blocks | 0 | 0 | 3 | 4 | Most of the 100 candidates are current; the site omits required license notices. |

## What is strong

- **Undo is reliable in ordinary use.** Undoing 118 random edits restored every recorded state ([BUG](reports/BUG.md)).
  Exceptions: ARCH-23, BUG-5 and API-7.
- **Curves are exact, not faceted.** The volume of a cylinder pushed to a new radius matched the formula to 14 digits ([FEAT](reports/FEAT.md)).
- **There is one way to edit.** All tools commit through 18 operations on one queue ([API](reports/API.md)), which run without a page once four interface functions are replaced ([ARCH](reports/ARCH.md)).
- **Models stay private.** The page contacts no third party (SEC-14); under the production headers no injected script ran ([SEC](reports/SEC.md)).
- **Idle time and repeated groups are cheap.** An idle window draws nothing; a push takes 11 ms with 1,000 copies of one group ([PERF](reports/PERF.md)).
- **The kernel keeps reading old files.** One solid saved by kernels 0.1.1, 0.1.6 and 0.2.0 loads in every version tried ([KC](reports/KC.md)).
- **Tests and build are repeatable.** The suite passed all 99 checks in three runs, and rebuilding `vendor.js` gave an identical file ([OPS](reports/OPS.md)).

## The five critical defects

| Defect | Findings |
| --- | --- |
| The only saved copy is overwritten by a second tab, a `?sample` or `?empty` link, New, or a start that could not read it. | ARCH-1, BUG-1, PERF-2, SEC-3, UX-1, DATA-1, DATA-3, COLLAB-1 |
| Autosave stops without telling the user when storage is full (about 900 boxes) or unavailable. | BUG-7, PERF-1, DATA-2 |
| Text from an opened file is inserted into the page as markup, so a file can imitate the interface. | BUG-14, SEC-1, DATA-4, IO-1, API-1 |
| One bad file can stop the application from starting on every later visit. | SEC-2 |
| Opened files are barely checked, and some make every later autosave fail unnoticed. | SEC-5 |

Each finding is listed under its main defect; ARCH-1, UX-1 and BUG-14 also touch another.
ARCH-3 (third defect) and DATA-20 (fourth) are rated high.

## Themes

| Theme | What the review found | Lead findings |
| --- | --- | --- |
| Wrong results without a warning | Follow Me gave a wrong solid on 80 of 210 L-shaped outlines. Stretched groups measure wrongly. Some pushes leave an open shell. Move can pass one part of a solid through another. | BUG-3, BUG-6, BUG-9, KA-1, KC-1 |
| An edit can hit the wrong target | A number typed after leaving a group can change another object. Correcting the last step can undo another one. | ARCH-2, BUG-4, UX-24, API-6 |
| Built for one kind of user | None of the 51 buttons tested works from the keyboard. Touch users cannot type a size. A decimal comma can draw the wrong size. Screen readers get letters for tool names. | A11Y-1 to A11Y-5, UX-3 |
| The application does not explain itself | Messages are cut off, go stale, or disappear at 760 px and below. There is no help or shortcut list. `12'-6"` is refused. | UX-5, UX-6, UX-8, UX-11, DOCS-4, DOCS-5 |
| Each action works on the whole model | A push/pull preview takes 148 ms at 200 boxes and 556 ms at 1,000. From 300 to 350 boxes, snapping takes longer than one screen refresh (1/60 s). | PERF-3, PERF-4, PERF-6, KA-3 |
| A massing tool, not yet a project tool | Interior work, scaled drawings, nested groups and imports are missing. Of the 85 capabilities not fully present, 32 need a document model change. | FEAT-1, FEAT-2, FEAT-3, FEAT-8, DATA-7, IO-10 |
| No boundaries in the code or around the kernel | The code cannot load without the page. Ten of its 14 sections call a wholly experimental kernel interface. | ARCH-4, ARCH-6, KA-2, KC-2 |
| Edits are not data | Edits cannot be logged, replayed or sent, and nothing announces a change. Scripts, agents and collaboration need both. | API-2, API-8, COLLAB-2, COLLAB-3 |
| Nothing guards a release | No tests run automatically, and `main` is unprotected. Twelve deliberately broken copies passed the suite. No test guards a kernel upgrade. The license and most required notices are missing. | OPS-1, OPS-2, OPS-4, OPS-12, OPS-17, ECO-1 |

## What was not verified

- **Browsers.** Nothing was run in Firefox or Safari.
- **Devices.** No real graphics card, touch screen, pen, trackpad, slower computer, screen reader or speech control was used.
- **Live site.** It was unreachable, so headers, caching, previews and rollback were not checked.
- **Files.** Real open and save dialogs were not tried, and no exported file was opened in another CAD program.
- **Second pass.** The second reviewers of ARCH, DATA, IO, API, DOCS, COLLAB and KA repeated no browser runs.
  Nine of the 86 critical and high findings are marked "partly" verified, including DATA-4, IO-1 and API-1.
- **Model variety.** Scaling tests used at most 2,000 plain boxes, not curved or irregular models.
- **Kernel.** Results in other browser engines, and many verbs the application does not use, were not tested.
- **Real users.** No architect was interviewed or observed.
  Importance ratings and statements about SketchUp rest on judgment.
- **Legal questions.** Trademarks and the effect of the missing license and notices were not assessed.
- **Third-party packages.** No ECO candidate was tried in the application.

## Evidence

The measurement scripts ran on the review machine and are not part of the repository.
Each report states its method and numbers.
Exploit details are withheld; each weakness is described with its fix.

## Where the findings go

The designs in [../../designs/](../../designs/) address the findings.
[../../designs/coverage.md](../../designs/coverage.md) lists the design for each finding.

Each report ends with questions for the owner.
They need no answer there: the designs settle some and ask the rest again, in [D000](../../designs/D000-overview.md#decisions-for-the-owner) and in their own Open questions.
