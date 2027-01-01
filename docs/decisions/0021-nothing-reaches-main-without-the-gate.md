# ADR-0021 Nothing reaches `main` without the gate, and nobody bypasses it

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-31 |
| Source | [D005](../designs/D005-quality-engineering.md) decisions 2, 3 and 8 and open question 1, accepted by the owner's answer "Build all of it" of 31 December 2026; the owner's answer "Yes, when tests pass" of the same day |

## Context

The December 2026 review found nothing that guarded `main`: no workflow and no branch rule (OPS-1).
The acceptance suite ran 85% of the code lines, yet twelve copies with one behavior broken passed it (OPS-2, OPS-17).
A coding agent asked: "When a change passes every test, may I merge it into main myself?"
The owner answered: "Yes, when tests pass".
So the tests have to deserve that trust.

## Decision

- **D1.** `main` changes only by a pull request on which one required check, the *gate*, passed on an up-to-date branch. No reviewer is required.
- **D2.** Nobody bypasses the gate, the owner included, and nobody force-pushes or deletes `main`.
- **D3.** The gate never retries a test. A test that fails with no cause in the change is listed with an issue and then runs only at night. The list holds at most five.
- **D4.** Seeded defects judge the suite: copies of the application with one behavior broken, each of which must fail the checks named for it. Coverage is reported and blocks nothing.

The owner's answer lets the agent that builds Phase 0 merge its own pull requests.
This record gives no other agent that permission.
Merging decides nothing that is the owner's to decide: accepting a design or a record needs the owner's words, and a release needs the owner's approval ([ADR-0013](0013-each-version-has-its-own-address.md)).

## Consequences

- An urgent fix waits for the gate too. Its budget is 10 minutes. It took about two on 31 December 2026.
- One unreliable test can hold up unrelated work until it is listed, and a sixth has to be fixed.
- With one maintainer and no required reviewer, only the tests stand between a mistake and `main`.
- Seeded defects go stale as code moves, and a stale one fails, so they need upkeep.

## Rejected alternatives

- **Bypass by the owner in an emergency.** The gate takes minutes.
- **A required reviewer.** There is one maintainer.
- **Every job listed as required.** Each new job would need a change to the branch rules.
- **Automatic retries.** A retry hides a race (OPS-11).
- **A coverage threshold.** 85% of lines hid all twelve defects.
- **A mutation tool over all code.** The design gives no reason of its own.

## In the code

- `.github/workflows/ci.yml`: its last job, `gate`, passes only if every other job did.
- `.github/rulesets/main.json`: the rules for `main`, with an empty list of who may bypass them. In force since 31 December 2026.
- `tests/defects/`: the seeded defects and their runner. The gate runs the tests named for each, and `.github/workflows/nightly.yml` the whole suite against each.
- `tests/quarantine.json`: the list of unreliable tests. `tests/quarantine.mjs` checks it, and runs them for `.github/workflows/nightly.yml`.
