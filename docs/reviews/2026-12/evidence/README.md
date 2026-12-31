# Evidence of the December 2026 review

These are the scripts and small results behind the [application review](../README.md) and the [measurements](../measurements.md) made for the designs.
They are frozen: they show how a figure was reached, and they are not maintained.
A test, `tests/review-evidence.test.mjs`, keeps temporary paths out of them.

## What is here

| Folder | Holds |
| --- | --- |
| `review/<KEY>/` | The first reviewer's scripts for the report with that key: `review/BUG/` belongs to [`reports/BUG.md`](../reports/BUG.md). |
| `review/<KEY>-verify/` | The second reviewer's own scripts for the same report. |
| `designs/Dnnn/` | The scripts behind the measurements of that design. "The review's working folder for D010" is `designs/D010/`. |
| `designs/check-Dnnn/` | The scripts used to check that design's claims. |

## What is not here

- Scripts and comments about weaknesses that are not fixed yet are kept back.
  So are the scripts that try what a security policy lets through: most of those of D008, and `probe.mjs`, `probe2.mjs`, `probe4.mjs` and `secure.mjs` of D029.
  The reports `SEC` and `KB` have no folder here.
- Copies of the application, of packages and of their source are left out, and so are screenshots and large results.
- Of a script that both reviewers ran unchanged, only the first copy is kept.
- Scripts that only counted or edited the text of a document are left out.

So a page can name a script that is not here.
Four scripts import such a copy and cannot run without it: `designs/D028/pdfworker.js`, `designs/D028/stepsize.mjs`, `review/API-verify/more.mjs` and `review/VIS/proto.mjs`.
`designs/D028/run.mjs` also reads sample files of other projects, which are left out.

## Running a script

The scripts were written for Node 22 and commit `1ee354c`, with kernel 0.2.0.
Some read `app.js` by line number, so on another commit they can fail or give other results.
They find the application through one environment variable, `PLUMBLINE`: the full path of a checkout with its dependencies installed.

```sh
git worktree add ../plumbline-review 1ee354c
cd ../plumbline-review
npm ci
npm install --no-save playwright@1.63.0
npx playwright install chromium
export PLUMBLINE="$PWD"
cd -
```

Then run a script from its own folder in this repository, because many read and write files beside themselves:

```sh
cd docs/reviews/2026-12/evidence/designs/D010
node bake.mjs
```

| If | Then |
| --- | --- |
| A script writes to `out/`, `site/` or `shots/` | Create that folder first. |
| A script reads a file that is not here | Another script in the folder writes it. Most name it in their first lines. |
| The folder has a `package.json` | Run `npm install --ignore-scripts` there first. It installs the versions of today, not the ones that were measured. |
| A script bundles code with esbuild | Run `npm ci` in this repository too. |
| A script reads `review/IO/pkgs/` | Install the kernel's add-on packages there first, at version 0.2.0. |
| `review/DOCS/checks.sh` | It also needs `KERNEL_CLONE`, the full path of a clone of the kernel's repository. |

Do not commit what a script writes.

Two things were changed when the scripts were filed, and nothing else in what they do:

- Paths of the machine they ran on became `PLUMBLINE`, `KERNEL_CLONE` or a path relative to the script, which turned some `import` lines into `await import(...)`.
- The small servers that some of them start now answer only the computer they run on.
