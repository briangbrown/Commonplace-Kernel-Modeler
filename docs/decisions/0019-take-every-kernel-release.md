# ADR-0019 Plumbline takes every kernel release, and a failing contract test or probe blocks the upgrade

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-31 |
| Source | [D003](../designs/D003-kernel-boundary.md) decisions 4 and 5, accepted by the owner's answer "Build all of it" of 31 December 2026 |

## Context

The kernel's security fixes reach only its newest release (KC-8).
It also changes fast: seven releases reached npm in December 2026, and no test guards an upgrade (OPS-4).
Plumbline works around ten kernel behaviors, listed in the [workaround register](../architecture/kernel-workarounds.md), and nothing says when one can go (KC-6).

## Decision

- **D1.** Plumbline takes every kernel release, each in a pull request that changes nothing else. By default it ships no more than one kernel release behind.
- **D2.** All kernel packages are pinned to one exact version and move together.
- **D3.** A contract suite tests each kernel behavior that Plumbline relies on, with one *probe* (test) for each workaround.
- **D4.** A failing contract test or probe blocks the upgrade. A probe that fails because its workaround is no longer needed is settled by removing the workaround. If the kernel only misbehaves differently, the probe and its register row are corrected.

## Consequences

- Security fixes arrive soon, and each upgrade is small enough to see what it broke.
- Upgrades become regular work, at the kernel's pace and not at Plumbline's.
- Every workaround needs a probe, and every behavior relied on needs a test.
- A release that changes saved files is a barrier to going back to an earlier Plumbline release.

## Rejected alternatives

- **Upgrade monthly, or only when needed.** Security fixes would come late.
- **Report a failing probe without blocking.** Workarounds would outlive their reason.

## In the code

- `package.json` pins both kernel packages to exactly 0.2.0.
- The contract suite and its probes: `tests/contract.test.mjs` and `tests/contract/`.
- The check that blocks an upgrade: the same suite and `tests/kernel-floor.test.mjs`, in the job `node` of `.github/workflows/ci.yml`. It compares the versions, the names and the refusal codes of the kernel packages, and what an older kernel reads of saved files.
- After an upgrade, `package.json` can also name `kernel-floor`. It is an older kernel that only `tests/kernel-floor.test.mjs` loads, and it is never in the bundle, so D2 does not cover it.
- The upgrade runbook: [`docs/runbooks/upgrading-the-kernel.md`](../runbooks/upgrading-the-kernel.md).
