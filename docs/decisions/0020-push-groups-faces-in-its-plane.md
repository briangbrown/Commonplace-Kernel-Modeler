# ADR-0020 A push moves the other faces in its plane into a group of their own

| | |
| --- | --- |
| Status | Superseded by [ADR-0050](0050-a-push-keeps-the-faces-beside-it.md) |
| Date | 2026-12-31 |
| Source | [D003](../designs/D003-kernel-boundary.md) decision 7 and open question 2, accepted by the owner's answer "Build all of it" of 31 December 2026 |

## Context

A person draws a rectangle, divides it with a line, and pushes one half up.
The kernel reports success, but the result is an open shell with a volume of 0, and later cuts into it can fail (BUG-9).
Closing the base afterwards does not help, because the other half stays attached to it.
`ops.push` already moves the face inside a ring into its own group, but it misses a divided floor.

## Decision

- **D1.** Before a push, the other faces of the pushed face's body move into one group of their own. The push then gives a closed solid.
- **D2.** This applies when every face of that body lies in one plane.
- **D3.** A notice names the new group.

## Consequences

- All six cases tried ended as closed solids. They had straight edges only.
- The user has a group they did not ask for, and must open it to work on those faces.
- SketchUp keeps such faces in place (not verified), so this departs from a habit that Plumbline otherwise follows ([ADR-0010](0010-familiar-interaction-own-identity.md)).
- It is a workaround, so it needs a probe and a row in the register ([ADR-0019](0019-take-every-kernel-release.md)). The kernel's maintainers are asked for a push that closes the solid.
- A body with faces in several planes is outside the rule. If its push leaves it open, the user gets a warning (D001-10).

## Rejected alternatives

- **Warn only.** The solid would stay open.
- **Refuse the push.** Offered in the design and not recommended.

## In the code

- Removed with [ADR-0050](0050-a-push-keeps-the-faces-beside-it.md). Only a floor inside a ring still moves into a group of its own: `clearFloor` in `src/app.js`.
