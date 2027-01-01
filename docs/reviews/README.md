# Reviews

A review is a dated record of evidence, pinned to a commit.
It is not edited after publication.
Designs cite its findings by identifier, for example `PERF-3`.

| Review | Date | Commit | Scope | Findings |
| --- | --- | --- | --- | --- |
| [Application review, December 2026](2026-12/README.md) | 2026-12-30 | `1ee354c` | The whole application, in 18 reports | 356: 18 critical, 68 high, 201 medium, 69 low |
| [Trial of the read model, and of the core in a worker](2027-01-read-model-spike/README.md) | 2027-01-01 | `0f3a50d` | The four tests of D003-5, and their costs | No identifiers. [D003](../designs/D003-kernel-boundary.md#the-read-model-and-its-spike) holds the results |

[`designs/coverage.md`](../designs/coverage.md) lists the design that addresses each finding.

The [founding brief](2026-12/founding-brief.md) is filed with the December 2026 review.
It is the owner's first message, word for word: the prompt that the original modeler, now at `/v0/`, was built from.
Nobody edits it, and a test compares it with a stored hash.

Two more things are filed with that review:

- [Measurements](2026-12/measurements.md): what was measured after the review, while the designs were written.
- [Evidence](2026-12/evidence/README.md): the scripts and small results behind the reports and the measurements, and how to run them.

The review itself is frozen and says that its scripts are not part of the repository.
They were added on 31 December 2026, after the owner agreed.
Scripts about weaknesses that are not fixed yet are kept back.
