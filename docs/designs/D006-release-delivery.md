# D006 Release, versioning and delivery

| | |
| --- | --- |
| Status | Accepted |
| Area | Foundations |
| Phase | 0 to 2 |
| Depends on | D001, D002, D003, D005, D011 |
| Addresses | 2026-12 review: A11Y-18, DOCS-12, DOCS-13, ECO-1, ECO-3, ECO-4, ECO-5, OPS-5, OPS-6, OPS-7, OPS-12, OPS-14, OPS-15, OPS-16, SEC-11, SEC-12, A11Y-27, ARCH-19, DOCS-6, SEC-6, SEC-8 |
| Tracking issue | [#11](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/11) |

## Summary

Plumbline gets a release identity: a release version, a build stamp in the page and in saved files, a changelog, a license and complete third-party notices.
Production follows release tags, and a build manifest proves at each deployment that the files served are the files tested.
File names carry a content hash, so a page never mixes two builds, and an open page offers an update instead of taking one.
From Phase 2 the application can be installed and starts without a network.
A written policy admits dependencies, and one flag table holds unfinished features.

## Problem

- **No identity.** `package.json` says 1.0.0, there are no tags, and no page or saved file names a release or kernel version (OPS-5, DOCS-13).
- **Tested files are not deployed files.** Every push to `main` is production, yet the suite serves the repository root and production a `dist/` assembled from five fixed names (OPS-6).
- **An update can break a page.** Script names are fixed and no cache rule exists, and a mismatched pair of files left the page on "Loading the kernel…" (OPS-7).
- **Notices are incomplete.** The shipped legal file names one of five bundled packages, and there is no license or security policy (ECO-1, OPS-12, DOCS-12, SEC-11).
- **No offline start and no installation** (A11Y-18).
- **No rules for dependencies.** Updates have no routine (OPS-15, SEC-12), and some packages considered for later designs are copyleft, stale or superseded (ECO-3, ECO-4, ECO-5).
- **An untidy repository.** `vendor.js` is both committed and rebuilt (OPS-14), and standard files are missing (OPS-16).

## Goals

1. Every page and saved file names its release, commit and kernel version.
2. Production serves the bytes that passed the checks, proven by hash.
3. No page runs code from two builds or is updated without consent.
4. After one online visit, Plumbline starts without a network.
5. Every bundled package's license text ships.

## Non-goals

- CI jobs, required checks and the ruleset on `main`: [D005](D005-quality-engineering.md).
- What the build emits: [D002](D002-architecture.md).
- The content security policy's rules: [D008](D008-security-privacy.md).
- The About box ([D026](D026-help-onboarding.md)), the file format version ([D011](D011-file-format.md)), API versions ([D029](D029-scripting-headless.md)), the kernel pin ([D003](D003-kernel-boundary.md)).
- Staged rollouts and a beta channel.

## Design

### What stays the same

Plumbline remains static files: no server code, no deployment secret.
The hosting service still builds the repository with `npm run build:site`, a frozen name (DOCS-3).

### Release identity

**A release is a tagged commit of `main` with a three-part release version (major.minor.patch), starting at 0.1.0 and staying 0.x until D011 declares the file format stable.**

| Part | Changes when |
| --- | --- |
| Minor | A capability is added, or what is written to files or storage changes. |
| Patch | Only defects are fixed, so rolling back within a minor release is safe. |
| Major | From 1.0.0: something users relied on is removed or changed. |

```ts
// No clock time: two builds of one commit are byte-identical.
interface BuildInfo {
  product: "plumbline"
  release: string   // "0.3.0", from package.json
  commit: string    // full hash of the commit that was built
  kernel: string    // "0.2.0", from the installed kernel package's package.json
}
// dist/build.json, written last by the site build
interface BuildManifest extends BuildInfo {
  files: { path: string; sha256: string; bytes: number }[]   // every served file except build.json itself
}
```

The site build writes the stamp into `index.html`, so a new commit renames no unchanged file.
The page shows it as one line until D026's About box.
Saved files gain `generator: BuildInfo` for diagnosis only, in the place D011 gives it: no reader branches on it.

`CHANGELOG.md` has an Unreleased section and one per release, written in the pull request that changes behavior.
Each release ends with a rollback line: `safe`, or `barrier` when it writes files or storage that the previous release cannot open or would lose data from, or first ships the offline worker, which an older release cannot replace.

### Channels and the deployment proof

**Production follows release tags, every branch gets a preview, and a smoke test proves each deployment by hash.**
An origin is the web address that browser storage belongs to.

```mermaid
flowchart LR
    pr[Pull request] --> ci[CI builds dist and runs the checks]
    pr --> prev[Preview origin]
    ci --> main[main]
    main --> mainprev[Preview of main]
    main --> tag[Tag v0.3.0]
    tag --> rel[Branch release]
    rel --> prod[Production origin]
    prev --> smoke[Smoke test: hashes, headers, clean start]
    mainprev --> smoke
    prod --> smoke
```

| Channel | Built from | Origin |
| --- | --- | --- |
| Preview | Every branch, including `main` | One per deployment, with its own storage |
| Production | Branch `release`, moved only to a tagged commit of `main` | The public address, and earlier ones |

The page works out its channel from its origin at run time, so the same bytes serve both.
Earlier versions keep addresses of their own, such as `/v0/` ([ADR-0013](../decisions/0013-each-version-has-its-own-address.md)).

CI builds `dist/` and keeps its `build.json`.
Once the origin's `build.json` names the same commit, the smoke test compares the hash of every listed file, checks response headers against `_headers`, and starts the page without errors.
A mismatch fails the release; later a missed budget does too (D007-10, D007-11).
The proof needs a reproducible build: the hosting service's matches CI's byte for byte (checked after each merge).

A release follows a runbook, `docs/runbooks/releasing.md`.
A pull request closes the Unreleased section and opens it with a few sentences for users (D026-8), the owner tags the merged commit, and a workflow checks tag and changelog, keeps the replaced minor release at its address, moves `release` and publishes the notes.

**Roll forward by default.**
A rollback moves `release` to an earlier tag, never past a `barrier`.
That is safe only once an older build refuses newer data without overwriting it (DATA-3: [D001-2](D001-stabilization.md), D011-1).

### File names, caching and updates

**Every file except a short list carries a content hash in its name and is cached for good; fixed names are always revalidated.**

| Files | Name | `Cache-Control` |
| --- | --- | --- |
| `index.html`, `404.html`, the page `/move` (D012), `build.json`, `sw.js`, the web app manifest, notices, help pages and their lists (D026) | Fixed | `no-cache` |
| Everything else | `assets/<name>.<hash>.<ext>`, one flat folder | `public, max-age=31536000, immutable` |

- **Boot loader.** `index.html` names one small script, which loads the application and shows a readable message if that fails. Phase 0 ships it with today's names and `no-cache` on every file.
- **Update prompt.** The page reads `build.json` at start, on regaining focus and when a lazy load fails. Any other `commit`, newer or older, shows "Update available"; accepting writes pending saves, then reloads.
- **One file list,** derived from the build output, not from fixed names (OPS-6).
- **Hosting rules.** Each path gets one cache value: the rule for `assets/` takes the general one away, because the service joins two. The build ships `404.html`, without which a missing file gets the start page. The smoke test checks both.
- **One local server** serves `dist/` on `localhost` with `_headers` applied by path, for `npm run serve` and the suite (OPS-6, SEC-8).
- **`vendor.js` leaves the repository** in D002-1. Until then CI fails if the committed copy differs from a rebuild (SEC-6).
- **Source maps.** Only the application's are deployed: the kernel's is 13.8 MB (D002).

### Offline start and installation

**A small hand-written service worker stores one whole release and activates a new one only when the user accepts.**
A service worker is a script the browser keeps to serve an application's files without a network.
The build writes the file names and hashes into it.

```mermaid
sequenceDiagram
    participant U as User
    participant P as Open page, build A
    participant W as New worker, build B
    participant H as Hosting service
    W->>H: fetch every file of B and check its hash
    W-->>P: installed, waiting
    P->>U: Update available
    U->>P: Update now
    P->>P: write pending saves
    P->>W: activate
    W-->>P: in control
    P->>P: reload into build B
```

1. One cache per build, installed only if every listed file arrives with the right hash.
2. Nothing else is cached, `build.json` always comes from the network, no other origin is contacted, and document storage is never touched ([D012](D012-storage.md)).
3. Other open tabs show "This tab runs an older version", and the old cache stays until no page uses it.
4. `sw.js` is always fetched fresh, and the failure screen offers "Reload without the offline copy", which removes only the worker and its caches.

A web app manifest (name, icons, own window) makes Plumbline installable.
The worker waits for Phase 2 because it keeps old builds alive longer, and each must refuse newer data cleanly.
Not verified: offline start and installation in any browser.

### Origin

**The address may change, and nothing waits for one ([ADR-0048](../decisions/0048-the-web-address-may-change.md)).**
Stored documents, the installed application and the worker belong to the origin, and no browser moves them (DATA-13).
After a change the earlier address keeps serving, points to the new one, and keeps its page `/move`, through which the documents follow (D012).

One list in the build names the addresses, oldest first. The last is in force.
A page finds its place there at run time, so the same bytes serve all. Outside the list, as in a preview, it moves nothing.
Assumption: the hosting service can serve one deployment at both.

### License and notices

**Apache-2.0, for contributions too, with a sign-off ([ADR-0015](../decisions/0015-apache-license-and-sign-off.md)).**
The build reads the bundler's input list and writes `THIRD-PARTY-NOTICES.txt`, linked from the page: each bundled package's name, version, license text and own notices file, if any.
The build fails on a missing license text or a license outside the allowlist below.

### Dependencies

**Prefer the platform: a dependency is admitted only if it passes every check.**

| Check | Rule |
| --- | --- |
| Need | The supported browsers cannot do it (ECO, Appendix D). |
| License | Shipped code: Apache-2.0, MIT, ISC, BSD or 0BSD; anything else needs a decision record (ECO-3). Unshipped tools: any open-source license. |
| Upkeep | Released within two years, or small, finished and ours to own (ECO-4). |
| Current line | Not deprecated or in maintenance; the major version is named (ECO-5). |
| Cost | Within D007's size budget, and no new policy source unless D008 agrees (ECO-7). |

Every version is pinned exactly, and the repository's update bot opens pull requests.

| Group | Routine | Judged by |
| --- | --- | --- |
| Security advisories | At once (already on) | Required checks |
| Kernel packages, together | D003's procedure | Contract suite |
| three.js, within the kernel's accepted range | Monthly | Picture tests; by eye until they exist |
| Tools and CI actions | Monthly, grouped | Required checks |

### Flags

**Unfinished features merge behind flags declared in one typed table and resolved at run time.**

```ts
interface FlagDeclaration {
  id: string        // "sections.filledCut"
  title: string
  workItem: string  // "D017-2": the item that removes the flag
  stage: "off" | "preview" | "on"
  // off: tests and developers. preview: on outside production. on: everywhere, awaiting removal.
}
```

No file records a flag, and a flagged feature writes only data that the production build preserves (D000 rule 9).
CI runs the suite at production defaults, and a feature's own tests switch its flag on.
A flag at `on` is deleted in the next release.

### Repository

- **Files:** `LICENSE`, `SECURITY.md` (private reporting; fixes in the latest release), `CONTRIBUTING.md`, `CODEOWNERS`, pull request template, a bug form asking for the build stamp, `.editorconfig`.
- **Rules:** tags `v*` never move, and only the release procedure moves `release`.
- **Supported browsers:** the README names only browsers the suite runs in.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Production follows tags through a `release` branch, with `main` on a preview address | Users are prompted per release, not per merge. | Deploy every merge, as today. |
| 2 | The hosting service builds, and hashes prove the result | No secret to guard, and two builds must agree (SEC-6). | CI uploads `dist/` with a deployment secret. Kept as fallback. |
| 3 | Reset 1.0.0 to 0.1.0, and stay 0.x until the file format is stable | 1.0.0 promises stability that does not exist. | Keep 1.0.0. Calendar versions. |
| 4 | No clock time in the build; channel and flags resolved at run time | The same bytes serve every channel, so the proof holds. | Build-time channels and flags. |
| 5 | A hand-written worker storing a whole release | Mismatched code never opens a model (A11Y-18). | A generated worker: its build package has 37 dependencies (ECO, Appendix A). Activation at once. |
| 6 | `vendor.js` is built, not committed | Each upgrade is an unreadable 4.7 MB change (OPS-14). | Keep committing it too, as today: the two can drift. |
| 7 | Apache-2.0 | It matches the kernel and grants patent rights. | MIT: no explicit patent grant. No license: nobody may use or contribute. |
| 8 | Monthly grouped updates, none merged automatically | Updates get a routine, and a person judges each. | Automatic merging. Updating only on failure. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | Saved files gain an optional `generator` object, which D011-1 accepts and ignores. |
| Performance | Unchanged files are not downloaded again. The offline copy (today 4,692 kB, OPS-7) shares the origin's storage quota with documents (D012). |
| Security and privacy | The hash proof detects altered files. Only a move (D012) contacts another origin. |
| Accessibility | The update prompt and failure screen follow D025. |
| Help and documentation | `CHANGELOG.md` feeds D026's "what's new". `AGENTS.md` and `README.md` change when `vendor.js` leaves. |
| Tests | A smoke test per deployment; offline start, updates and mismatched files in the browser. |
| Kernel | None needed: the build reads the version in the package's `package.json`. |

## Risks

| Risk | Response |
| --- | --- |
| The hosting service's build and CI's build differ in bytes. | Pin Node and every tool. CI builds the branch head. |
| A faulty worker strands users on a broken build. | Keep it small and tested, never cache `sw.js`, and offer the recovery action. |
| The hosting service drops old hashed files while a page needs one. | A failed lazy load shows the update prompt. From Phase 2 the worker holds the whole release. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D006-1 | Generated third-party notices, shipped and linked; license allowlist enforced | 0 | S | None | The shipped notices hold the license text of all five bundled packages, and a build with an unlisted license fails. |
| D006-2 | `LICENSE` as the owner decides, the other files of "Repository", the supported-browser statement | 0 | S | None | Each file is tracked, and `LICENSE` matches the owner's recorded decision. |
| D006-3 | Build stamp in the page and in saved files; release version 0.1.0; `CHANGELOG.md` | 0 | S | D011-1 | A test of `dist/` reads release, commit and kernel version from the page and from a saved file that the strict reader opens. |
| D006-4 | One artifact: `build.json`, the local server, the suite on `dist/`, the `vendor.js` drift check, the boot loader | 0 | M | D005-1, D006-3 | The suite passes against `dist/`, a missing file or an altered `vendor.js` fails CI, and a bundle with a missing export shows the failure screen. |
| D006-5 | Release channels: `release` branch, tag rules, workflow, smoke test, runbook with every design's hand checks | 0 | M | D001-4, D006-3, D006-4 | Releases 0.1.0 and 0.1.1 reached production with every hash confirmed, and a practice rollback between them is recorded. |
| D006-6 | Dependency checklist, exact pins, grouped update configuration | 1 | S | D005-1, D003-1, D006-1 | The update bot opens grouped pull requests, and every dependency is pinned exactly. |
| D006-7 | Flag table with run-time resolution | 1 | S | D002-5 | A sample flag is off in production and on in a preview from the same bytes. |
| D006-8 | Hashed file names, cache rules, update prompt, deployed source maps | 1 | M | D002-1, D006-4 | In a test, two builds served in turn never mix files, and an open page reloads only after the user accepts. |
| D006-9 | Offline start and installation: service worker (D008's policy), manifest, recovery, erasing the copy | 2 | M | D006-8, D008-5, D011-1 | A reload without a network opens the stored document, a new release waits until accepted, recovery leaves documents intact, and erasing leaves no cache. |
| D006-10 | A change of address: the runbook, and the list that names the new one | 2 | S | D006-5, D012-11, D034-6 | In a rehearsal between two preview addresses, a library with its histories reaches the second, and the first points there. |
| D006-11 | Earlier versions: `/v0/` opens the original modeler; a page for unknown addresses | 0 | S | None | `/v0/` opens commit `9f80c51` at its own origin, a test refuses any version on the live site's origin, and an unknown address answers 404. |

## Open questions

None. On 31 December 2026 the owner accepted both recommendations:

1. `vendor.js` leaves the repository.
2. A weak-copyleft dependency (changes to the library must be published) needs a decision record each time.

## Changes after acceptance

| Date | Change | Agreed |
| --- | --- | --- |
| 2026-12-31 | Earlier versions keep addresses of their own: a sentence under "Channels", a step of the release procedure, and D006-11. | The owner asked for it, and answered "Create both" about the branches `v0` and `release`. |
| 2026-12-31 | Two statements marked "Not verified" were checked: every branch gets a preview, and a missing file is answered with the start page unless the site has `404.html`. | Corrections of fact. |
| 2026-12-31 | "License and notices" states the license as decided, no longer as recommended. Both open questions are marked as answered. One reference is shorter, to stay within the word limit. | The owner answered "Apache-2.0", and "Build all of it", which accepts the recommendations. |
| 2027-01-01 | Two statements marked "Not verified" are settled. By the code of the hosting service's own tool (wrangler 4.177.0), it joins the values of two rules that name one header. A repository rule can demand that a check passed on a commit, and not that a certain workflow pushes it. | Corrections of fact. |
| 2027-01-01 | Details that the release check adds to "Release identity": a version is one step after the newest, and a tag that was refused uses up its number. A release of the same minor version as the newest one is never a `barrier`. A rollback reads the rollback lines on `main`, so that a barrier found out later counts. The newest release leads forward again after a rollback. From the first release, only the hosting service's dashboard leads back. The branch of each earlier version is locked, and the owner can demand an approval before the live site moves. The smoke test runs on the preview of `main` and on the live site, not on the preview of each pull request, whose files CI tests in its own build. | Details settled while building D006-5. |
| 2027-01-01 | The statement that the hosting service's build was not yet compared with CI's is settled: the check after each merge found them equal. | A correction of fact. |
| 2027-01-01 | D006-8 comes before the first release that holds the built files of D002-1. After such an update, Back can open a page that says that it could not start, and Reload repairs it. Chromium shows the page of the version before from its memory, and that page asks for files that are gone. WebKit shows the new page with the old `app.js` from its memory, which asks for the same files. Firefox shows the old page as it was left, still running. With content hashes each page would ask for its own files. | A correction found while building D002-1, measured in all three engines. |
| 2027-01-01 | D006-8 depends on D006-4 and no longer on D006-5. It needs what D006-5 has built, but D006-5 is done only after the second release, which has to wait for D006-8. | A correction found while building D002-1. |
| 2027-01-01 | The smoke test compares again for up to three minutes, because the host does not switch over everywhere at once. At the release of 0.1.0 it compared in those seconds and failed, and the next run found no difference. The owner can also tag a commit by publishing a release on GitHub, as they did for 0.1.0: it starts the same workflow. | Seen at the first release. |
| 2027-01-01 | Details of "Dependencies". The bot waits until a version is seven days old, except for the kernel and for a fix of a known weakness. It opens one pull request for the tools and one for the actions. It has one schedule for all packages, so its monthly pull request for the kernel is only a notice: a person looks for new versions more often, and D003's procedure decides. three.js comes with its types. zod, which the table does not name, is shipped: it gets a pull request of its own, and like three.js it stays within the kernel's accepted range, so that the site holds one copy. | Details settled while building D006-6. |
| 2027-01-01 | "Hosting rules" says how each path gets one cache value. The risk about old hashed files is no longer marked "Not verified": the service can keep them for up to a week, and says that they can go at any time. | Corrections of fact, from the service's documentation and its own tool (wrangler 4.177.0). |
| 2027-01-01 | The page asks for `build.json` at most once in 10 minutes when it regains the focus. The prompt says first when a reload would lose work, and offers to save a file. A build whose prompt was closed is offered again in that tab only when a lazy load fails, because a reload repairs that. | Details settled while building D006-8. |
| 2027-01-01 | The page preloads the scripts of its start, which hashed names allow again. A first visit on a slow line is about 11 % shorter in all three engines. | Measured while building D006-8. |
| 2027-01-02 | "Origin" said that production moves to the owner's permanent address before documents are kept there. Now nothing waits for an address: after a change the earlier one keeps serving, points to the new one and keeps its page `/move`. D006-10 was "Production at the owner's permanent address; the earlier one points to it", in Phase 1, before D012-8. It is now the runbook and the list of addresses, in Phase 2, after D012-11 and D034-6. The file names, the channels and the privacy row name what follows from this. | The owner answered "Why does this matter? I may change the url in the future" to owner decision 14 ([ADR-0048](../decisions/0048-the-web-address-may-change.md)). |
| 2027-01-02 | To stay within the word limit, the table of open questions became the two answers, and one of two sentences about equal builds went. The README names Firefox and WebKit by now, so "Supported browsers" no longer waits for them. "Not verified" is gone about the workflow that moves `release`: it has moved it, and the [runbook](../runbooks/releasing.md) says what to do if GitHub refuses. | Corrections of fact. |
| 2027-01-02 | With D006-9, "Erase this browser's data" also takes the offline copy. D008-8 was to do it. But erasing has to cover the library before that goes live (D012-8), and an offline copy made earlier could go on writing to the old place. | Order of work, found while writing [D034](D034-history.md). |
