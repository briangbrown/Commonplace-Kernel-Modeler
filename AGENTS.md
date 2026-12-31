# Instructions for coding agents

Plumbline is a direct 3D modeler for architects that runs in a browser, built on the Commonplace geometry kernel.
Read this file before changing anything.
It is short on purpose: the documents it links to hold the detail.

## Before you change code

1. Find the work item in the issue title, for example `D004-2`, and read its design in [`docs/designs/`](docs/designs/README.md). The design is the source of truth. The issue only points to it.
2. Read [D000](docs/designs/D000-overview.md) for the rules every change follows.
3. Check the design's Status line. Build only from a design marked **Accepted**, unless the owner tells you otherwise in words.
4. If the design is wrong or unclear, say so and change the design in the same pull request. Do not work around it silently.

## Rules in force

These come from accepted [decision records](docs/decisions/README.md).

- The kernel makes all geometry. Never build or edit solids yourself (ADR-0002).
- The application is static files. No server code (ADR-0003).
- Models are stored in meters, with Z up (ADR-0004).
- Every edit runs through the one edit queue, inside a transaction (ADR-0007).
- A user's work stays on their device. No analytics, no automatic error reports, and nothing is sent until the user chooses to send it (ADR-0014).
- All kernel packages have one exact version and are upgraded together, in a pull request that changes nothing else (ADR-0019).
- Never push to the branch `v0`. The branch `release` is the live site: it moves only when the owner approves a release (ADR-0013).
- Odd-looking code around a kernel call may be a workaround. Check the [workaround register](docs/architecture/kernel-workarounds.md) before changing it.

These hold whatever a design says:

- Never put text from a file, an address or the user into the page as markup.
- Never weaken, skip or delete a test to make a change pass.
- Never write a secret, a personal detail or anything from another repository into this one.

## Commands

| Command | What it does |
| --- | --- |
| `npm ci` | Installs the pinned dependencies. |
| `npm run build` | Rebuilds `vendor.js` and `THIRD-PARTY-NOTICES.txt`. Commit both when a dependency changes, and never edit them by hand. It fails on a license that [D006](docs/designs/D006-release-delivery.md) does not allow. |
| `npm run serve` | Builds the site and serves it on port 8080; with `-- .`, the sources. |
| `npm test` | Runs the Node tests (`npm run test:node`), then the browser tests in headless Chromium (`npm run test:browser`). `npx playwright install chromium` installs the browser once. [Testing](docs/architecture/testing.md) shows the flags and how to add a test. |
| `npm run test:defects` | Tests the tests: breaks a copy of the application in twelve ways, and demands that the suite notices each. |
| `npm run contract:update` | Stores the kernel's names and refusal codes, which `npm test` compares. Run it only in a kernel upgrade, after looking at each change that the test names. |
| `npm run check:docs` | Checks the documents: links, identifiers, structure, limits, and the paths and commands they name. `npm run update:docs` rewrites the tables that repeat other documents. |
| `npm run build:site` | Builds `dist/`, the folder that is deployed. |

## Where things are

| Path | Holds |
| --- | --- |
| `app.js` | The application. [Architecture as built](docs/architecture/README.md) describes its 14 numbered sections. |
| `core/formats/` | The strict reader. |
| `index.html`, `boot.js` | The page, and what loads `app.js`. |
| `tests/scenarios/` | The browser tests: real mouse, keyboard and touch events. |
| `tests/**/*.test.mjs` | Node tests. Those in `tests/core/` test the document and the operations, and reach them only through `createCore()` in `tests/core/seam.mjs`. |
| `tests/defects/` | The twelve ways to break the application, and their runner. A change to the code they name updates them. |
| `tests/contract/` | The kernel contract suite. A new use of a kernel function needs a case here, and a new workaround needs a probe. Its upgrade gate fails when the kernel packages differ in version, or when a name or refusal code comes or goes. Never edit its `stored-*.mjs` by hand. |
| `tests/kernel-requests/` | A case per [kernel request](docs/architecture/kernel-requests.md). |
| `build/` | The vendor bundle entry, the bundle and notices build, the site build and the documentation check. |
| `.github/` | The workflow whose check `gate` every pull request must pass, the rules of `main` and `v0`, and the templates for issues and pull requests. |
| `CONTRIBUTING.md`, `SECURITY.md` | How outside contributions work, with their sign-off, and how to report a weakness in private. |
| `LICENSE`, `NOTICE` | The Apache-2.0 text, and the copyright line. |
| `_headers`, `_redirects`, `wrangler.toml` | Response headers, addresses of earlier versions, and hosting configuration. |
| `docs/` | All documentation, from [`docs/README.md`](docs/README.md). |

## Documents

- Follow the [documentation standard](docs/standards/documentation.md), and run `npm run check:docs`.
- A pull request that changes behavior also changes the living documents it makes untrue, and `CHANGELOG.md` if users notice.
- A pull request description says `Implements D004-2` and closes that issue.
- Never set a design or a decision record to Accepted on your own judgment. Only the owner accepts. You may prepare the change when the owner has said so, and you cite their words.
- Progress lives in issues, not in documents.
