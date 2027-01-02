# Plumbline documentation

Everything written about Plumbline lives here, in the repository, beside the code.
The [documentation standard](standards/documentation.md) says how it is organized, written and kept true.

## Start here

| I want to | Read |
| --- | --- |
| Understand where the product is going | [D000 Overview](designs/D000-overview.md) |
| Read the prompt that the original modeler was built from | [Founding brief](reviews/2026-12/founding-brief.md) |
| See what the December 2026 review found | [Application review](reviews/2026-12/README.md) |
| Know what to build next | [Roadmap](roadmap.md) |
| Review and accept the designs | [Reviewing the designs](#reviewing-the-designs) |
| Change the code | [`AGENTS.md`](../AGENTS.md), then the design named in your issue |
| Contribute from outside the project | [`CONTRIBUTING.md`](../CONTRIBUTING.md) |
| Report a security weakness | [`SECURITY.md`](../SECURITY.md) |
| See what changed between releases | [`CHANGELOG.md`](../CHANGELOG.md) |
| Know how the code works today | [Architecture as built](architecture/README.md) |
| Know what does not work today, and in which browsers Plumbline was tested | [What does not work today](limitations/README.md) |
| Run the tests, or add one | [Testing](architecture/testing.md) |
| Deploy the site, take a new kernel, or set up a computer | [Runbooks](runbooks/README.md) |
| Add a dependency, or take an update | [Adding and updating dependencies](runbooks/updating-dependencies.md) |
| Know where a user's work is kept, and what leaves the device | [Privacy](guide/explanation/privacy.md) |
| Know why a rule exists | [Decision records](decisions/README.md) |
| Know how undo and the history of a document will work | [D034 History](designs/D034-history.md) |
| Look up a term | [Glossary](glossary.md) |
| Write or change a document | [Documentation standard](standards/documentation.md) |

## What is here

| Folder | Holds | Ages as |
| --- | --- | --- |
| [`designs/`](designs/README.md) | The overview and one design per area: what will be built, and why | Amendable until built, then frozen |
| [`decisions/`](decisions/README.md) | One rule per record, with what was rejected | Frozen when accepted |
| [`reviews/`](reviews/README.md) | Dated reviews with their evidence | Frozen when published |
| [`architecture/`](architecture/README.md) | How the code works today, how it is tested, the kernel workaround register, and the [requests to the kernel's project](architecture/kernel-requests.md) | Living |
| `guide/` | Pages for the people who use Plumbline. So far one: [Privacy](guide/explanation/privacy.md) | Living |
| [`runbooks/`](runbooks/README.md) | Procedures, step by step | Living |
| [`lessons/`](lessons/README.md) | What went wrong once, and the rule that came of it | Frozen when merged |
| [`limitations/`](limitations/README.md) | What does not work today, a page for each limit with its test, and what was tested where | Live, then retired |
| [`standards/`](standards/documentation.md) | How documents are written and kept | Living |
| `images/` | Pictures that a document shows | Living |
| [`roadmap.md`](roadmap.md) | The order of work, by phase | Living |
| [`glossary.md`](glossary.md) | One meaning per term | Living |

## Designs by concern

| Concern | Designs |
| --- | --- |
| Data safety | [D001](designs/D001-stabilization.md), [D012](designs/D012-storage.md), [D034](designs/D034-history.md), [D009](designs/D009-errors-recovery.md) |
| Undo and history | [D034](designs/D034-history.md), on the transactions of [D004](designs/D004-command-model.md); stored by [D012](designs/D012-storage.md); names, compare and merge in [D032](designs/D032-sharing-history.md) |
| Ease of use | [D013](designs/D013-units-typed-input.md), [D014](designs/D014-inference-guides.md), [D015](designs/D015-modeling-tools.md), [D022](designs/D022-interface-shell.md), [D023](designs/D023-touch-pen-trackpad.md), [D026](designs/D026-help-onboarding.md) |
| Performance | [D007](designs/D007-performance.md); loading and saving in [D012](designs/D012-storage.md) and [D011](designs/D011-file-format.md) |
| Security and privacy | [D008](designs/D008-security-privacy.md); first fixes in [D001](designs/D001-stabilization.md); the strict reader in [D011](designs/D011-file-format.md) |
| Beauty | [D024](designs/D024-visual-design-rendering.md), [D022](designs/D022-interface-shell.md) |
| Accessibility | [D025](designs/D025-accessibility-i18n.md) |
| Project features | [D016](designs/D016-objects.md), [D017](designs/D017-sections.md), [D018](designs/D018-materials.md), [D019](designs/D019-annotations-quantities.md), [D020](designs/D020-views-scenes.md), [D021](designs/D021-drawings-output.md) |
| Interoperability | [D028](designs/D028-interoperability.md), [D021](designs/D021-drawings-output.md) |
| File format | [D011](designs/D011-file-format.md), on the model of [D010](designs/D010-document-model.md) |
| Documentation, including in the app | [D027](designs/D027-documentation-system.md), [D026](designs/D026-help-onboarding.md) |
| Code maintainability | [D002](designs/D002-architecture.md), [D003](designs/D003-kernel-boundary.md), [D004](designs/D004-command-model.md), [D005](designs/D005-quality-engineering.md) |
| Versioning | Releases [D006](designs/D006-release-delivery.md); files [D011](designs/D011-file-format.md); kernel [D003](designs/D003-kernel-boundary.md); API [D029](designs/D029-scripting-headless.md); versions of a document [D034](designs/D034-history.md) and [D032](designs/D032-sharing-history.md) |
| Scripting | [D029](designs/D029-scripting-headless.md) |
| Extensibility | [D030](designs/D030-extensions.md); the declaration tables in [D004](designs/D004-command-model.md), [D014](designs/D014-inference-guides.md), [D015](designs/D015-modeling-tools.md), [D022](designs/D022-interface-shell.md), [D028](designs/D028-interoperability.md) |
| Agent integration | [D031](designs/D031-agents.md), whose drafts use [D034](designs/D034-history.md) |
| Sharing and real-time collaboration | [D032](designs/D032-sharing-history.md), [D033](designs/D033-realtime-collaboration.md), on the steps of [D034](designs/D034-history.md) |

## Reviewing the designs

One overview and 33 designs were written in December 2026, and [D034](designs/D034-history.md) in January 2027.
Each is **Proposed** until the owner accepts it, and nobody builds from a Proposed design.
The [index](designs/README.md) shows which are accepted.

A suggested order, in three batches:

1. **The direction and the foundations**: [D000 Overview](designs/D000-overview.md), then D001 to D006, D009 and D010. D000 holds the direction, the rules and the 14 decisions only the owner can make, with the answers given so far. The owner accepted D001, D003, D005 and D006 on 31 December 2026, and D000, D002, D004, D009 and D010 on 1 January 2027.
2. **Durable documents**: D034 first, because it says what an undo step keeps and lists what accepted designs must change, then D012, D011 and D008. They build on D004 and D010 and depend on each other.
3. **The rest, phase by phase**, as each phase comes near. Later designs will be sharper if they are re-read then.

Thirty-one work items of later designs are scheduled in Phases 0 and 1, such as the strict reader (D011-1), picture export (D021-1) and the documentation check (D027-1).
The owner approved those in Phase 0 on 31 December 2026, and those in Phase 1 on 1 January 2027.
Items of later phases can be approved in the [design review issue](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/4), together or one by one, without accepting the whole design.

Every design has the same sections.
*Summary* says what is proposed.
*Decisions* lists the choices to accept, each with the alternative that lost.
*Open questions* lists what only the owner can decide, each with a recommendation.
*Work items* lists the deliverables. Each is one issue.

To accept a design, change its Status line to `Accepted` and run `npm run update:docs`, which changes the matching cell of the [designs index](designs/README.md), in a pull request that changes nothing else.
Or say which designs you accept in the [design review issue](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/4), and an agent prepares that pull request.
To ask for changes, comment on the design's tracking issue.
