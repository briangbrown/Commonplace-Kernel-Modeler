# ADR-0035 Plumbline stays smooth at 20,000 faces and workable at 100,000

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | [D000](../designs/D000-overview.md) owner decision 7, accepted as recommended by the owner's answer "Yes, go straight on" of 1 January 2027 |

## Context

No model size is stated that Plumbline supports (KC-5).
Previews, display, snapping and saving each touch the whole model.
In the review, one Push/Pull preview took 148 ms with 200 boxes in one model, which is 1,200 faces, and 556 ms with 1,000 boxes (PERF-3).
Without a stated size, no design can say what is fast enough.

## Decision

- **D1.** Two reference models stand for large work:

| Model | Faces in definitions | Instances |
| --- | --- | --- |
| *House* | 20,000 | 2,000 |
| *Building* | 100,000 | 20,000 |

- **D2.** Work stays smooth at the House size: it keeps within the limits set for that model (D4).
- **D3.** Work stays possible at the Building size. Its limits may be looser.
- **D4.** Each design that sets limits for speed, memory or the size of files sets them for these two models.

A face counts once in its definition, however many instances show it.
The limits in numbers are not part of this record.
[D007](../designs/D007-performance.md), still proposed, suggests them for speed and memory.
Until it is accepted, only its work items D007-1 and D007-2 count, which the owner approved without the design.
D007-2 stops a merge that breaks a limit on a count or a size, not one on time.

## Consequences

- "Fast enough" can become a number that a test checks, once a design sets the limits.
- Phase 3 ends only when the limits hold at the House size, except the growth of memory (D000). That waits for the kernel, as D007 explains.
- Both models, and tests that measure them, have to be built and kept.
- Drawing, picking and storage must do work in proportion to an edit, not to the document.
- A model of this size is smooth only if it is divided into definitions. In one definition of 1,000 boxes, the kernel's part of a single push took 170 ms (PERF-5).
- Nothing is promised above the Building size.
- Not verified: a model of either size in a browser. What was measured so far is plain boxes in Node, and curved faces cost more.

## Rejected alternatives

The overview records no alternatives.
The rule excludes these, and the reasons are inferred.

- **No stated size, as today.** Users would find the limit by meeting it.
- **Smooth at 100,000 faces too.** It asks five times as much, and today's code slows down far below the House size.

## In the code

- Not yet built: the two models and the first report (D007-1), and limits that stop a merge (D007-2), both Phase 1. The supported size on the page of limits: D007-11, Phase 3.
- Until then no test measures speed or memory, and no older record covers this.
