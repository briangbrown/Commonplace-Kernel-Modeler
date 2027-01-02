# Documentation standard

How this project's documentation is organized, written and kept true.
It applies to everything under `docs/` and to the documents in the top folder, such as `README.md` and `AGENTS.md`.
The [map](../README.md) says where each document is.

## Principles

1. **One home per fact.** Each kind of information has one kind of document. Everything else links to it.
2. **Frozen or living, never both.** A document either records a moment and is not edited again, or describes the present and is kept true.
3. **Decision first, and short.** A reader who stops after the summary knows what is proposed. Every document type has a word limit.
4. **Merging publishes. Only the owner accepts.** A document on `main` can be read and linked. Its status line says whether it is agreed.
5. **Documents change with the code.** A pull request that changes behavior changes the living documents it makes untrue.

## Document types

| Type | Question it answers | Home | Ages as |
| --- | --- | --- | --- |
| Readme | What is this, and how do I try it? | `README.md` | Living |
| Agent instructions | What must a coding agent know before changing this repository? | `AGENTS.md` | Living |
| Contributing guide | How does somebody outside the project propose a change? | `CONTRIBUTING.md` | Living |
| Security policy | How is a weakness reported, and what gets fixes? | `SECURITY.md` | Living |
| Changelog | What changed for the people who use Plumbline? | `CHANGELOG.md` | Living |
| Map | Where is each document? | `docs/README.md` | Living |
| Standard | How do we write and keep documents? | `docs/standards/` | Living |
| Glossary | What does this word mean here? | `docs/glossary.md` | Living |
| Review | What was true on that date, and how do we know? | `docs/reviews/` | Frozen when published |
| Design | What will we build, and why this way? | `docs/designs/` | Amendable until implemented, then frozen |
| Decision record | What rule did we adopt, and what did we reject? | `docs/decisions/` | Frozen when accepted |
| Roadmap | In what order do we build? | `docs/roadmap.md` | Living |
| Architecture | How does the system work today? | `docs/architecture/` | Living |
| Runbook | How is this done, step by step, and how is it undone? | `docs/runbooks/` | Living |
| Lesson | What went wrong once, and what stops it from happening again? | `docs/lessons/` | Frozen when merged |
| Limitation | What can a user try today that does not do what they expect? | `docs/limitations/` | Live, then retired |
| Explanation | What does a user need to understand, apart from any one task? | `docs/guide/explanation/` | Living |

Further types are planned in [D027](../designs/D027-documentation-system.md): the other kinds of page in the user guide, and generated reference.
A folder is created when its first document is written, not before.

**Design, decision record or architecture?**
A design proposes a change and ends when it is built.
A decision record states one rule that outlives the design.
The architecture description says what is true now.
Write a decision record when a later contributor might undo a choice without knowing why it was made.

## How documents connect

```mermaid
flowchart LR
    F[Review finding<br/>PERF-3] --> D[Design<br/>D007]
    D --> W[Work item<br/>D007-2]
    W --> I[Issue]
    I --> P[Pull request]
    P --> C[Code, tests,<br/>living documents]
    D --> A[Decision record<br/>ADR-0012]
    C -. cites .-> A
```

Each link is stored once.
A design names the findings it addresses in its header.
The [roadmap](../roadmap.md) names each work item's issue, and a design's header names its tracking issue.
An issue names its work item in its title and links to the design.
A pull request says `Implements D007-2` and closes the issue.
Code that depends on a rule cites its decision record in a comment.

## Identifiers

| Thing | Form | Example | Rule |
| --- | --- | --- | --- |
| Finding | `<REPORT>-<n>` | `PERF-3` | Assigned in a review. A document names the review once, in its header. |
| Design | `D<nnn>` | `D007` | Next free number. Never reused. A name, not an order. |
| Work item | `D<nnn>-<n>` | `D007-2` | A row in a design's work-item table. One issue each. |
| Decision record | `ADR-<nnnn>` | `ADR-0012` | Next free number. Never reused. |

File names carry the identifier and a short slug in lower case: `docs/designs/D007-performance.md`, `docs/decisions/0004-meters-and-z-up.md`.
A slug and a heading do not change after merge, because other documents link to them.
Records of the geometry kernel's own project are cited as "kernel decision 301".

## Designs

Write a design for a change that is too large or too consequential to settle in an issue.
Start from the [template](../designs/TEMPLATE.md) and keep its sections in order.
[D000](../designs/D000-overview.md) holds the rules and terms that every design follows.

A design for work that is still far off may be a *direction design*.
It fixes the approach, what earlier work must keep open, and the trigger for the full design.
Its first work item is that full design.

### Status

| Status | Meaning |
| --- | --- |
| Draft | Incomplete. Not ready for review. |
| Proposed | Complete, awaiting the owner's decision. Nobody builds from it. |
| Accepted | The owner has agreed. Work may start. |
| Implemented | Every work item is closed. The design is now history. |
| Superseded, Rejected | Kept, never deleted, with one line under the title saying why and what replaced it. |

- **Acceptance is the owner's act.** The owner accepts a design by merging a pull request that changes only its status line, and with `npm run update:docs` the matching cell of the folder's index, or by saying so in an issue or pull request. An agent may prepare that change. It must cite the owner's words. An agent never decides acceptance.
- **One work item can be approved early.** The owner may approve a single work item of a Proposed design, in words, on its issue or in the design review issue. The design's status does not change.
- **Progress is not a status.** Which work items are open or done lives in issues, nowhere else.
- When a design is accepted, each row of its Decisions table that sets a lasting rule becomes a decision record. A row that replaces or narrows an accepted record names it, and its record supersedes that one.
- When a design is implemented, its last pull request moves what is still true into the living documents. The design stays as the record of why.

### Source of truth

1. For what the product does today, code and tests are the truth. A living document that disagrees has a bug.
2. For what the product should do, the order is: accepted decision records, then accepted designs, then the roadmap for order.
3. **An issue never holds requirements.** It holds a link to its work item, the "done when" line and the discussion. If an issue and its design disagree, the design is right and the issue is corrected.
4. If building shows that a design is wrong, change the design in the same pull request and say why. If the change reverses a decision record, add a record that supersedes it.

### Changes after acceptance

| Document | May change | Must not change |
| --- | --- | --- |
| Accepted design | Typos, links, the work-item table. Other corrections, each logged in a "Changes after acceptance" section and agreed by the owner. | Summary, Goals and Decisions. Changing them needs a new design, or a decision record with the owner's words, which the changed line names. |
| Implemented design | Status, typos, links | Everything else |
| Accepted decision record | Status, typos, "In the code" | Context, decision, consequences, alternatives |
| Review | Typos | Findings and evidence |

### Work items and issues

Each row of a design's work-item table becomes one issue, titled with its identifier and a short form of the deliverable.
Each design has one tracking issue that lists its work items.
Milestones are the roadmap's phases.
Every work item leaves `main` in a state that can ship.
The order of work comes only from the "Depends on" column of the work-item tables, which must hold no cycle.
The "Depends on" line of a design's header names the designs to read with it, and two designs may name each other.

| Size | Meaning |
| --- | --- |
| S | One small pull request. |
| M | One substantial pull request. |
| L | Two to four pull requests. Its issue lists the parts before work starts. |
| XL | Needs its own breakdown. Do not start as written. |

Work items in distant phases are large on purpose.
They are split when their design is accepted for building.

## Decision records

A decision record states one decision on one page.
Start from the [template](../decisions/TEMPLATE.md).
Its title is the decision as a sentence.
An accepted record is not edited.
A later record supersedes it, and each links to the other.

## Reviews

A review is a dated record of evidence, pinned to a commit.
Its reports are not edited after publication, so line numbers are allowed there.
A measurement made later, while a design is written, is added to the review's [measurements](../reviews/2026-12/measurements.md) with its method, and cited from the design.
Each finding has an identifier, a severity, evidence and a recommendation.
[`docs/designs/coverage.md`](../designs/coverage.md) lists the design that addresses each finding.
Every finding of medium severity or above is addressed by a design or listed there as not planned, with a reason.

## Writing rules

- **Lead with the decision.** Then give the reasons.
- **Stay within the limit.** Code blocks, comments, link targets and a "Changes after acceptance" section do not count. Cut first. Split the document if cutting is not enough.

  | Document | Target words | Limit |
  | --- | --- | --- |
  | Design | 1,500 | 2,500 |
  | Direction design | 900 | 1,500 |
  | Overview design | 2,500 | 3,500 |
  | Decision record | 300 | 600 |
  | Readme | 800 | 900 |
  | `AGENTS.md` | 500 | 800 |
  | Runbook | 500 | 700 |
  | Lesson | 200 | 300 |
  | Limitation | 150 | 300 |

- **One sentence per source line.** A diff then shows the sentences that changed.
- **Short paragraphs.** Four sentences at most, one idea each.
- **Tables for comparisons, diagrams for structure.** Diagrams are Mermaid text, two per document at most, about fifteen nodes at most. Code blocks show interfaces and data shapes, not implementations.
- **Plain words, used the same way everywhere.** A term is defined once in the [glossary](../glossary.md).
- **American English**, as in the application's interface.
- **Separate what is from what will be.** Present tense, with a file or function name, for what exists. "Will" for what a design changes.
- **Cite evidence.** A finding identifier, a measurement with its method, or a function by name. Line numbers belong only in reviews.
- **Say what is not known.** Label "Assumption:", "Not verified:" and "Open question:".
- **No promises about time.** Sizes, not days. Phases, not dates.
- Relative links inside the repository. One top-level heading per file. Sentence-case headings.

## Before merging a document

Run `npm run check:docs`.
It is required on every pull request, and it fails when:

- a relative link, in Markdown or HTML, leads to no file or heading, or a cited design, work item, decision record or finding does not exist;
- a design or decision record leaves its template, its file name does not carry its identifier, or its status is not a valid one;
- the index above a document does not list it, or gives it another status;
- a pull request that changes a status to Accepted changes anything but status lines and their index cells;
- a document is over its limit of words or diagrams;
- a table row has more or fewer cells than its header, or the glossary defines a term twice;
- a table that repeats other documents is out of date;
- a merge left its marks in a document;
- the [register of kernel workarounds](../architecture/kernel-workarounds.md), the code that it names and the probes disagree;
- the [list of limitations](../limitations/README.md) and the tests that show them disagree;
- the form `.github/ISSUE_TEMPLATE/truth-pass.yml` names no box for a living page, or names a page that is gone;
- a word on its list of British spellings appears outside a review, or a file under `docs/` names a temporary folder;
- a document that describes the present names a path or an `npm run` script that does not exist, in its text or in a block of shell commands, or that form does.

The tables of the designs index, the records index, the roadmap, the [coverage page](../designs/coverage.md) and the list of limitations repeat what designs, records, reviews and limitations say.
Run `npm run update:docs` after changing a header, a summary, a work item or a limitation, and it rewrites them.
Three things in them are yours, and it keeps them: the order of work and the issue numbers in the roadmap, which design owns a finding, and the reason why a finding needs no design.

Mark a code block with its language, or with `text`: a block without one is read as shell commands.
A file name written without its folder passes when any folder holds a file of that name, so write the path where it matters.

Before each release, somebody compares every living page with what is true, box by box in that form ([Releasing](../runbooks/releasing.md#steps)).
A new living page gets a box there, or a place in one.

It warns, without failing, when a frozen document changes, other than the measurements of a review, and when a new decision record is already Accepted.

The author still checks by hand:

1. Terms match the glossary.
2. Nothing in the document restates a fact whose home is elsewhere.
