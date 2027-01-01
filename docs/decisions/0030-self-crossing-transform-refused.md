# ADR-0030 A transform that pushes a solid through itself is refused

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | [D009](../designs/D009-errors-recovery.md) decision 6 and open question 1, accepted by the owner's answer "Yes, go straight on" of 1 January 2027 |

## Context

Two posts stand on one base, and an arm on the first points at the second.
Moving the end of the arm 4 m, through the second post, succeeds without a message (KC-1).
The volume then reads 70 m³ where 69 is true, because the overlap counts twice, and exports receive the crossed faces.
The kernel's check, `validate`, reports no problem.
Push/Pull over the same distance joins the two parts and gives 69 m³.

## Decision

- **D1.** Plumbline refuses a transform (Move, Rotate or Scale of part of a body) that pushes flat faces of one body through each other. The refusal has the code `geometry.self-crossing`, and the document stays as it was.
- **D2.** The kernel adapter tests this after the kernel's transform and before the transaction commits. It asks the kernel, with the query `intersectEdgeFace`, whether an edge passes through a face, for each face that moved or changed shape.
- **D3.** Parts that only touch are allowed. So are two bodies that overlap.
- **D4.** The message suggests Push/Pull, which joins the parts, or a shorter move.
- **D5.** If D009-9 finds the test unreliable, for example because it refuses a valid edit in the stored random sequences of [D005](../designs/D005-quality-engineering.md), it ships as a warning. The gap is then listed as a limitation, and "In the code" says so.
- **D6.** The rule holds until the kernel makes this check itself.

## Consequences

- A transform that crosses flat faces, as in KC-1, no longer commits unnoticed.
- A curved face is not tested, so a curved solid can still pass through itself unnoticed.
- Each transform takes longer. Untuned, one test took 76 ms in a body of 1,611 faces, and it has to fit the time allowed for a commit ([D007](../designs/D007-performance.md)).
- The test was measured on one shape, where it judged all four moves rightly. An edge that meets a face exactly at its border was not tried, so a crossing could be missed there, or a valid move refused.
- SketchUp allows such a move (not verified), so this departs from a habit that Plumbline otherwise follows ([ADR-0010](0010-familiar-interaction-own-identity.md)).
- It is a workaround for the kernel, so it needs a row in the [workaround register](../architecture/kernel-workarounds.md), a probe and a request to the kernel's project ([ADR-0019](0019-take-every-kernel-release.md)).

## Rejected alternatives

- **Warn and commit.** The wrong solid would stay in the model.
- **Wait for the kernel.** Volumes and exports would be wrong until then.

## In the code

- The test, its row, its probe and the request: not yet built (D009-9, Phase 1).
- Until then the kernel's answer alone decides ([ADR-0002](0002-the-kernel-makes-all-geometry.md)). `ops.transform` in `src/app.js` calls `transformEntities`, and a move that crosses commits without a message.
