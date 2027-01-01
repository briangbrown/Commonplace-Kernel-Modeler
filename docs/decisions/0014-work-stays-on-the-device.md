# ADR-0014 What a user makes stays on their device unless they choose to send it

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-31 |
| Source | Owner's answer of 31 December 2026, "Yes"; [D000](../designs/D000-overview.md) owner decision 2 |

## Context

Plumbline is static files ([ADR-0003](0003-static-files-no-server-code.md)), and it sends nothing to anyone (SEC-14).
Later designs propose features that would send work, such as share links ([D032](../designs/D032-sharing-history.md)).
The owner was asked: "May the app promise in writing that a user's work stays on their device unless they choose to send it?"
The option chosen says: "It's true today. Anything that sends work somewhere, such as share links, would always be optional."

## Decision

- **D1.** Plumbline promises this in writing to its users.
- **D2.** A feature that sends work is optional, and sends nothing until the user chooses to.
- **D3.** Single-user work never needs a service. A service is deployed separately from the application.
- **D4.** This rules out automatic error reports and usage analytics.

ADR-0003 stays in force: a service needs a decision of its own.

## Consequences

- Every feature that uses a network must be designed as an option that the user can see.
- A written promise must stay true with every release, so a test has to guard it.
- The project learns of a failure only when a user reports it, and has no figures on how Plumbline is used.
- Work lives in one browser's storage, which the browser may clear, unless the user saves a file (DATA-13).
- The hosting service still sees requests for the application's own files.

## Rejected alternatives

- **No promise yet.** Offered to the owner and not chosen.
- **An error-reporting service.** It would send data without the user choosing to.
- **Usage analytics.** They would break the promise.

## In the code

- `src/app.js` sends nothing: `autosaveNow` writes to `localStorage`, `download` hands the user a file, and `eraseData` removes what the browser keeps.
- `src/hosts/browser/update.ts` makes the only request of its own. It asks the site for `build.json`, one of the application's files, to learn of an update, and sends nothing with it.
- `_headers`: `connect-src 'self'` lets the page contact only its own origin.
- The promise in writing: [Privacy](../guide/explanation/privacy.md). `tests/privacy.test.mjs` holds its words.
- A test that fails when the page contacts another address: not yet built (D008-2).
