# ADR-0048 The web address may change, so no design may depend on it

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-02 |
| Source | Owner's answer of 2 January 2027 to owner decision 14 of [D000](../designs/D000-overview.md) |

## Context

A browser keeps what a site stores under the site's web address.
At another address it is not found.
So D000 asked for an address for good before Phase 2, when models are kept in the browser.
The owner answered: "Why does this matter? I may change the url in the future."

## Decision

- **D1.** The address may change at any time. None has to be chosen before models are kept in the browser.
- **D2.** A design that keeps work in the browser also says how that work follows a change of address.

This replaces the recommendation of owner decision 14, which was accepted with the overview on 1 January 2027.

## Consequences

- Phase 2 waits for no address.
- The earlier address has to stay online after a change, because only its own pages can read what is stored there.
- [D012](../designs/D012-storage.md) plans the move. In a trial in three browser engines, 12 files of random bytes came over in about a second. Real models also have to be checked, which takes longer.

## Rejected alternatives

- **One address for good, chosen now.** The owner does not want to be bound to it.
- **Only "Export all" and "Import all".** Two steps and a file, and a user who forgets them loses sight of their work.

## In the code

- Not yet built: D012-8 and D012-11. Today one model is kept in the browser, and it stays behind at a change of address.
