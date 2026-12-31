# Reviews

A review is a dated record of evidence, pinned to a commit.
It is not edited after publication.
Designs cite its findings by identifier, for example `PERF-3`.

| Review | Date | Commit | Scope | Findings |
| --- | --- | --- | --- | --- |
| [Application review, December 2026](2026-12/README.md) | 2026-12-30 | `1ee354c` | The whole application, in 18 reports | 356: 18 critical, 68 high, 201 medium, 69 low |

[`designs/coverage.md`](../designs/coverage.md) lists the design that addresses each finding.

The [founding brief](2026-12/founding-brief.md) is filed with the December 2026 review.
It is the owner's first message, word for word: the prompt that the original modeler, now at `/v0/`, was built from.
Nobody edits it, and a test compares it with a stored hash.
