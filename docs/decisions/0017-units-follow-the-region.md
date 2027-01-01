# ADR-0017 A new user starts in the units of their region

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-31 |
| Source | Owner's answer of 31 December 2026, "By region"; [D000](../designs/D000-overview.md) owner decision 9 |

## Context

Today every new user starts in feet and inches (A11Y-15).
Models are stored in meters whatever a person reads or types ([ADR-0004](0004-meters-and-z-up.md)), so a different start changes no model.
The owner was asked: "Which units should the app start with for a new user?"
The option chosen says: "Feet and inches in the US, metric elsewhere. Anyone can switch, and both work equally well."

## Decision

- **D1.** A new user in the United States starts in feet and inches. Everywhere else a new user starts in metric units.
- **D2.** Anyone can switch at any time.
- **D3.** Both systems work equally well.

Which metric unit comes first, meters or millimeters, is still open ([D013](../designs/D013-units-typed-input.md), open question 2).

## Consequences

- A new user outside the United States no longer has to find the units menu first.
- Two new users can start in different units, so instructions cannot assume one system.
- Every feature that reads or prints a size needs tests in both systems.
- The region has to be guessed. D013 proposes the browser's language, which can differ from where the user works, so its first notice offers a change.

## Rejected alternatives

- **Feet and inches for everyone.** Offered to the owner and not chosen.

## In the code

- `src/app.js`: `state.units` starts as `'ftin'`, so a new user still starts in feet and inches. The units menu, `#units`, switches to meters or millimeters, and `savePrefs` keeps the choice.
- The start by region: not yet built (D013-5, Phase 2).
