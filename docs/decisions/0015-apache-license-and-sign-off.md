# ADR-0015 Plumbline is licensed under Apache-2.0, and contributions carry a sign-off

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-31 |
| Source | Owner's answer of 31 December 2026, "Apache-2.0"; [D000](../designs/D000-overview.md) owner decision 4; [D006](../designs/D006-release-delivery.md) decision 7 |

## Context

The repository is public but has no license (OPS-12).
By default nobody else may use or change the code.
The geometry kernel is licensed under Apache-2.0.
The owner was asked which license Plumbline should have.
The option chosen says: "The same as the kernel. Anyone may use and change it, and contributors sign off their work."

## Decision

- **D1.** Plumbline is licensed under Apache-2.0.
- **D2.** Contributions are accepted under the same license.
- **D3.** Each contribution carries its author's sign-off: a line in the commit message that says the author may contribute the work under this license.

Whether the owner's own commits and those of coding agents need a sign-off is not decided here.
That is settled with `CONTRIBUTING.md` (D006-2), where the practice starts.

## Consequences

- Anyone may use and change Plumbline under the license's terms.
- The license matches the kernel's, and it grants patent rights.
- Contributing takes one more step, the sign-off, and somebody has to check that it is there.

## Rejected alternatives

- **MIT.** It has no explicit patent grant.
- **No license for now.** Nobody could use the code or contribute to it.

## In the code

- `LICENSE` is the license's text, unchanged. `NOTICE` holds the copyright line, and `package.json` names the license.
- `CONTRIBUTING.md` says who signs off, and how. The owner's own commits and those of coding agents working for the owner need no sign-off.
- No commit carries a sign-off yet.
