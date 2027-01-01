# ADR-0016 Plumbline works in current desktop Chrome, Edge, Firefox and Safari

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-31 |
| Source | Owner's answer of 31 December 2026, "All four"; [D000](../designs/D000-overview.md) owner decision 6; [D005](../designs/D005-quality-engineering.md), "Browsers" |

## Context

Browser support is neither stated nor tested (A11Y-27).
The acceptance suite runs in one browser, Chromium, and nobody has verified any other.
The owner was asked: "Which desktop browsers must the app work in? Every change would be tested for them."
The option chosen says: "Chrome, Edge, Firefox and Safari, with trackpads. Viewing on tablets and phones comes later, in Phase 4."

## Decision

- **D1.** Plumbline works in the current desktop versions of Chrome, Edge, Firefox and Safari, with a mouse or a trackpad.
- **D2.** Every pull request is tested in the engines Chromium, Firefox and WebKit, and each release by hand in Safari. A failure is fixed, or becomes a listed limitation with a test that expects it.
- **D3.** Tablets and phones are for viewing, from Phase 4.

Editing by touch is not decided here. It stays open in D000, owner decision 6.

## Consequences

- A feature that one of the four lacks needs another way, or a listed limitation.
- Checks take longer, because every pull request runs the core scenarios in three engines: Chromium, Firefox and WebKit.
- The WebKit that the tests use is not Safari, which is why each release needs the check by hand.
- Edge itself is not tested: no design names a check in it.
- Until the tests run in an engine, the README does not name its browsers as supported.

## Rejected alternatives

- **Chrome and Edge only.** Offered to the owner and not chosen.
- **Report failures in Firefox and WebKit without blocking a merge.** Optional reports go unread.

## In the code

- `playwright.config.mjs` starts Chromium, and `playwright.engines.mjs` Firefox and WebKit.
- The job `engines` of `.github/workflows/ci.yml` runs the core set in Firefox and WebKit, as a part of the required check. Every night, `nightly.yml` runs all tests there.
- `tests/scenarios/engines.mjs` lists the tests that an engine leaves out, where D2 asks for a test that expects the limitation. [D005](../designs/D005-quality-engineering.md#changes-after-acceptance) says why.
- `README.md` states the supported browsers, and names the three engines.
- `docs/limitations/` holds the listed limitations, and what was tested where. The check in Safari is a step of `docs/runbooks/releasing.md`.
- Better trackpad gestures: not yet built (D023-2, Phase 3). Viewing on tablets and phones: not yet built (D023-5).
