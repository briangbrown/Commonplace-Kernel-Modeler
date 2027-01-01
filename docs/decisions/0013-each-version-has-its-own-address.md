# ADR-0013 The front address opens the current release, and each earlier version has an address of its own

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-31 |
| Source | Owner's instruction; [D006](../designs/D006-release-delivery.md) decision 1 |

## Context

The owner wants to release versions: `/` opens the current release, and `/v0/` opens the original modeler as it was on 31 December 2026.
Asked about a branch `v0` for the original and a branch `release` for the live site, the owner answered "Create both".

Browser storage belongs to an *origin*, the scheme and host of an address, whatever the path.
v0 keeps its only saved copy under one fixed name and writes it again whenever its page is left (DATA-1).
Any later version on the same origin would share that storage.

## Decision

- **D1.** `/` opens the current release. The live site is built from the branch `release`, which moves only when the owner approves a release.
- **D2.** `/v0/` opens the original modeler. From 0.1 on, `/v0.1/`, `/v0.2/` and so on open the last patch of each minor release that a newer one has replaced.
- **D3.** Each earlier version is a branch named after it, which the hosting service serves at its own origin, such as `v0.cpk-model.pages.dev`. The live site only redirects there.
- **D4.** A version branch never changes after it is created. `v0` stays at commit `9f80c51`.

D1 replaces the sentence "A push to `main` goes live" in [ADR-0012](0012-static-hosting-with-a-content-security-policy.md) D1, and `dist/` now holds the files that `build/site.mjs` names, not five.

## Consequences

- An old version runs exactly as it was, with its own files, response headers and storage.
- Models kept in the browser belong to one version. To carry one over, save it to a file and open that file in the other version.
- An earlier version keeps its defects for good, including those that can lose work.
- The browser's address bar shows the version's own address after the redirect.
- The redirects are temporary ones (302), so they can follow the site to another address (D006-10).

## Rejected alternatives

- **A folder for each version inside the live site.** v0 could overwrite the model that the current version keeps, and its weaknesses would reach current documents. Each version would also add about 5 MB to the repository.
- **One page that loads the version asked for.** It shares storage in the same way, and an old version would no longer run as it was.
- **Rebuilding an old version from its tag at each release.** Its tools age, and the result could differ from what was released.

## In the code

- `_redirects`: one pair of lines for each earlier version. `404.html`: any other unknown address.
- `.github/rulesets/v0.json`: the rule that keeps anyone from changing or deleting the branch `v0`. In force since 31 December 2026.
- `build/site.mjs` copies both `_redirects` and `404.html`. `tests/site.test.mjs` fails if a version opens on the live site's own origin.
- `.github/workflows/release.yml` and `build/release.mjs`: they check a tag, create the branch of the minor release that it replaces, and move `release`. The hosting service writes the dot in a branch's name as a hyphen: `v0-1.cpk-model.pages.dev`.
- `.github/rulesets/release.json`, `tags.json` and `versions.json`: the rules for `release`, for the tags, and for D4 on every branch such as `v0.1`. In force once the owner has imported them.
