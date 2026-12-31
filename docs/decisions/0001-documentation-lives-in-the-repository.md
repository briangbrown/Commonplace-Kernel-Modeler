# ADR-0001 Documentation lives in the repository, one home per fact

| | |
| --- | --- |
| Status | Proposed |
| Date | 2026-12-30 |
| Source | The owner's request of 30 December 2026 for a documentation structure, and the DOCS report of the [2026-12 review](../reviews/2026-12/README.md) |

## Context

One README was the whole written record of Plumbline (DOCS-1).
The reasons behind the code, the kernel workarounds and the known limits lived in a brief that is not in the repository, or were scattered (DOCS-6, DOCS-7, DOCS-14).
The December 2026 review then produced 18 reports, and an overview and 33 designs followed.
Without a structure, that much text cannot be reviewed, kept true or found again.
People and coding agents both work from this repository and need the same source; the agents had no instructions at all (DOCS-3).

## Decision

- **D1.** All documentation is Markdown in this repository, under `docs/`, and follows the [documentation standard](../standards/documentation.md).
- **D2.** Each kind of information has one kind of document and one home. Each document is either frozen (reviews, accepted decision records, implemented designs) or living (architecture, glossary, roadmap, standards).
- **D3.** Work is traceable in both directions: review finding, design, work item, issue, pull request, then code, living documents and decision records.
- **D4.** Merging a document publishes it. Only the owner accepts a design or a decision record.
- **D5.** A design is the source of truth for what will be built. An issue points to its work item and never holds requirements.
- **D6.** Every document type has a word limit, and prose is written one sentence per source line.

## Consequences

Documents are reviewed in pull requests, versioned with the code they describe, and readable by agents without another tool.
A change in behavior must change the living documents in the same pull request, which takes discipline.
Plain Markdown gives up inline comments and rich layout.
The checks in the standard are made by hand until the automated checks of [D027](../designs/D027-documentation-system.md) exist.

## Rejected alternatives

- **A wiki or an external document tool.** It drifts from the code, is not versioned with it, and agents working in the repository cannot read it.
- **Issues as the place for requirements.** Requirements scatter across comments and their changes are not reviewed.
- **One large design document.** It cannot be reviewed in parts or accepted phase by phase.
- **A documentation site generator now.** It adds a build and a dependency before there is a user guide. D027 revisits it.

## In the code

- [`docs/standards/documentation.md`](../standards/documentation.md): the rules.
- [`docs/README.md`](../README.md): the map.
- [`docs/designs/TEMPLATE.md`](../designs/TEMPLATE.md) and [`TEMPLATE.md`](TEMPLATE.md): the templates.
- Automated checks: not yet built (D027).
