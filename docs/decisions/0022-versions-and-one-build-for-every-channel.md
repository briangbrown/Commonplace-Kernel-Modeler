# ADR-0022 Release versions stay at 0.x until the file format is stable, and one set of bytes serves every channel

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-31 |
| Source | [D006](../designs/D006-release-delivery.md) decisions 2, 3 and 4, accepted by the owner's answer "Build all of it" of 31 December 2026 |

## Context

`package.json` says 1.0.0, which promises a stability that does not exist, and nothing names a release (OPS-5).
The files that are tested are not the files that are deployed (OPS-6).
There are two channels: previews of every branch, and the live site ([ADR-0013](0013-each-version-has-its-own-address.md)).
The hosting service builds both, without a secret in the repository ([ADR-0012](0012-static-hosting-with-a-content-security-policy.md)).

## Decision

- **D1.** Release versions restart at 0.1.0 and stay at 0.x until [D011](../designs/D011-file-format.md) declares the file format stable.
- **D2.** The hosting service builds what it serves. CI builds the same commit, and hashes must prove that the two agree. A mismatch fails the release.
- **D3.** One set of bytes serves every channel. The build holds no clock time, and the page works out its channel and its feature flags when it runs.

## Consequences

- What was tested is what users get, and no deployment secret has to be guarded.
- Node and every build tool must be pinned, because one different byte fails a release. Not verified: that the hosting service's build matches CI's.
- Unfinished features ship to the live site too, switched off.
- The build stamp names a commit, not a time.
- A version of 0.x tells users that the file format may still change.

## Rejected alternatives

- **Keep 1.0.0.** It promises stability that does not exist.
- **Calendar versions.** The design gives no reason of its own.
- **CI uploads the files with a deployment secret.** The secret must be guarded. Kept as a fallback.
- **Channels and flags fixed when building.** Each channel would have other bytes, and the proof would not hold.

## In the code

- `package.json` holds the version, and `build/site.mjs` puts it into the build stamp. `build/release.mjs` checks the number of a release.
- `wrangler.toml` and `build/site.mjs`: what the hosting service builds and serves. `.node-version` pins Node.
- `build/site.mjs` writes `build.json` with the hashes. `build/smoke.mjs` compares them with what is served, after each merge and each release. They have matched after every merge since 1 January 2027, which settles the "Not verified" above.
- Feature flags: not yet built (D006-7, Phase 1).
