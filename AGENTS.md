# Instructions for coding agents

Plumbline is a direct 3D modeler for architects that runs in a browser, built on the Commonplace geometry kernel.
Read this file before changing anything.

## Before you change code

1. Find the work item in the issue title, for example `D004-2`, and read its design in [`docs/designs/`](docs/designs/README.md). The design is the source of truth. The issue only points to it.
2. Read [D000](docs/designs/D000-overview.md) for the rules every change follows.
3. Build only from a design whose Status line says **Accepted**, unless the owner tells you otherwise in words.
4. If the design is wrong or unclear, say so and change the design in the same pull request. Never work around it silently.

## Rules in force

These come from accepted [decision records](docs/decisions/README.md).
Where a record says "not yet built", the older rule it names still holds, or, if none, today's behavior.

- The kernel makes all geometry. Never build or edit solids yourself (ADR-0002).
- The application is static files. No server code (ADR-0003).
- Models are stored in meters, with Z up (ADR-0004).
- Every edit runs through the one edit queue, inside a transaction (ADR-0026).
- A user's work stays on their device. No analytics, no automatic error reports, and nothing is sent until the user chooses to send it (ADR-0014).
- All kernel packages have one exact version and are upgraded together, in a pull request that changes nothing else (ADR-0019).
- Never push to the branch `v0` or `release`. A tag `v*` moves `release`, the live site: push one only after the owner approved that release (ADR-0013).
- Odd-looking code around a kernel call may be a workaround. Check the [workaround register](docs/architecture/kernel-workarounds.md) before changing it.

These hold whatever a design says:

- Never put text from a file, an address or the user into the page as markup.
- Never weaken, skip or delete a test or a check to make a change pass.
- Never write a secret, a personal detail or anything from another repository into this one.

## Commands

| Command | What it does |
| --- | --- |
| `npm ci` | Installs the pinned dependencies. |
| `npm run serve` | Builds the site and serves it on port 8080. Reload after an edit. |
| `npm test` | Runs the Node tests (`npm run test:node`), then the browser tests (`npm run test:browser`; in Firefox and WebKit `npm run test:engines`). `npx playwright install` brings the browsers. [Testing](docs/architecture/testing.md) has the flags. |
| `npm run test:defects` | Breaks copies of the application, and demands that the tests notice each. |
| `npm run contract:update` | Stores the kernel's names and refusal codes, which `npm test` compares. Only in a kernel upgrade, after looking at each change. |
| `npm run check:code` | Checks format, lint, complexity, types, layers and the quarantine. `npm run format` repairs the format. |
| `npm run check:docs` | Checks the documents. `npm run update:docs` rewrites their generated tables. |
| `npm run build:site` | Builds `dist/`, which is deployed, from libraries that `npm run build` makes in `out/`. Commit neither. |

## Where things are

| Path | Holds |
| --- | --- |
| `src/app.js` | The application. [Architecture as built](docs/architecture/README.md) describes its 14 numbered sections. |
| `src/core/kernel/`, `src/core/formats/`, `src/client/session/`, `src/hosts/browser/` | Kernel adapter; strict reader; session; loader, runner, update check. |
| `src/packages.ts` | What comes from npm (`build/library-list.mjs`). |
| `index.html`, `app.css` | The page, its styles. |
| `tests/scenarios/` | The browser tests, with real or recorded (`tests/recordings/`) input. |
| `tests/pictures/` | Reference pictures, drawn only by the workflow Pictures. |
| `tests/**/*.test.mjs` | Node tests. Those in `tests/core/` test document and operations, only through `createCore()` in `tests/core/seam.mjs`. |
| `tests/models/` | Saved models, whose records may only improve: `npm run models:update`. |
| `tests/random/`, `tests/sequences/` | Random edits, and those that failed. |
| `tests/quarantine.json` | Five unreliable tests at most, which the gate skips. |
| `tests/defects/` | Seeded defects. Update them with the code they name. |
| `tests/contract/` | The kernel contract suite. A new use of a kernel function needs a case here, and a new workaround needs a probe. Its upgrade gate compares the kernel with what is stored. Never edit its `stored-*.mjs` by hand. |
| `tests/kernel-requests/` | A case per [kernel request](docs/architecture/kernel-requests.md). |
| `build/` | Builds, local server, coverage report, checks of code, documents, releases and deployments. |
| `src/layers.json` | What each [layer](docs/architecture/README.md#layers) may import. |
| `biome.jsonc`, `tsconfig.json`, `src/tsconfig.json` | The rules of `npm run check:code`, strict for `.ts`. An exception in `build/complexity.json` moves with its function. Never add one. |
| `.github/` | The workflows with the required check `gate`, rules of branches and tags, templates. |
| `.devcontainer/` | The [container](docs/runbooks/working-in-a-container.md) to work in. |
| `CONTRIBUTING.md`, `SECURITY.md` | Outside contributions, private reports of weaknesses. |
| `_headers`, `_redirects`, `wrangler.toml` | Response headers, addresses of earlier versions, and hosting. |
| `docs/` | All [documentation](docs/README.md). |

## Documents

- Follow the [documentation standard](docs/standards/documentation.md), and run `npm run check:docs`.
- A pull request that changes behavior also changes the living documents it makes untrue, and `CHANGELOG.md` if users notice.
- A pull request description says `Implements D004-2` and closes that issue.
- Never set a design or a decision record to Accepted on your own judgment. Only the owner accepts. You may prepare the change when the owner has said so, citing their words.
- Progress lives in issues, not in documents.
