# ADR-0049 Plumbline keeps no copy of the kernel's source

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-02 |
| Source | Owner's answer of 2 January 2027 |

## Context

The kernel has one maintainer (KC-7).
[D003](../designs/D003-kernel-boundary.md) planned a copy of its source in a repository of the owner, in case the original disappears or a fix has to be built here.
The owner answered: "Why do you need a copy? You should have access to the full source history in the repo."

## Decision

- **D1.** Plumbline keeps no copy of the kernel's source. It is read where its project publishes it.
- **D2.** The early warning stays: a run that tries the contract suite on the kernel's newest source.

This record changes what D003 says about a mirror.

## Consequences

- If that repository disappeared, the published packages of each version would remain. They hold built code and types, not the source.
- A fix that comes only together with a break is taken with the break, by the upgrade steps of [ADR-0019](0019-take-every-kernel-release.md).

## Rejected alternatives

- **A private copy as insurance.** One more repository to keep up to date, which the owner sees no need for.

## In the code

- The early warning: `.github/workflows/early-warning.yml`, `build/early-warning.mjs` and `build/early-warning-issue.mjs`.
