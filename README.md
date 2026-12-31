# Plumbline

A direct 3D modeler for the browser, for people who already know how to draw on
faces, push and pull, snap to geometry and type exact sizes. Every solid, face
and edge is made and edited by
[`@commonplace-technologies/kernel`](https://github.com/commonplace-technologies/kernel) 0.2.0;
three.js only draws it.

## Documentation

Where the product may go, how it works today and the proposed order of work are in [`docs/`](docs/README.md).
Start with the [overview](docs/designs/D000-overview.md) and the [roadmap](docs/roadmap.md).
Coding agents start with [`AGENTS.md`](AGENTS.md).

## Run it

The app is a few static files, without server code.
Browsers do not load modules from `file://`, so serve them:

```sh
npm ci               # once: the pinned dependencies
npm run serve        # builds the site, then open http://localhost:8080
```

It is served as on the live site, with the same response headers, and only to your own computer.
`npm run serve -- .` serves the source files instead, so that an edit shows after a reload.

A first visit opens on a small sample building.

The browser keeps one model: Plumbline autosaves each change to `localStorage`, and the next visit restores it.

- New and Open keep the model they replace as a previous copy.
  There is no button yet that brings it back after a reload, so use Undo before you leave, or Save first.
- When the browser has no room for both, the stored model stays, and the new one is not autosaved.
- The links `?sample` and `?empty` open the sample building and an empty model.
  A tab opened by such a link is not autosaved, so a link never replaces your model.
- When two tabs hold the model and one of them saves a change, the other stops autosaving.
- A stored model that cannot be opened is left as it is, and an empty model opens.

A tab that is not autosaved says so at the bottom of the window, with the reason.
Save downloads the model as a file.

## Supported browsers

Plumbline supports Chromium on a desktop computer, the one browser its test suite runs in.
Chrome and Edge are built on Chromium, but the suite does not run in them.
Firefox and Safari are planned and not yet tested ([ADR-0016](docs/decisions/0016-four-desktop-browsers.md)).

## Build and test

```sh
npm ci                                       # the pinned dependencies, with the Node version in .node-version
npx playwright install chromium              # once: the browser the tests drive (add --with-deps on a bare Linux machine)
npm run build                                # bundles the kernel, kernel-step and three into vendor.js with esbuild
npm test                                     # the Node tests, then the browser tests in headless Chromium
npx playwright test groups                   # the browser tests of one file
npm run check:code                           # the format, the lint rules and the types; `npm run format` repairs the format
npm run check:docs                           # the links, identifiers, structure and limits of the documents
```

[Testing](docs/architecture/testing.md) lists every command and shows how to add a test.

GitHub runs the same on every pull request, and `main` accepts only a pull request
whose check `gate` passed.

The build also writes `THIRD-PARTY-NOTICES.txt`, the license texts of those packages and of the packages they use.
The page links to it as "Licenses", under the tools.
The build fails if a package has no license text, or a license that [D006](docs/designs/D006-release-delivery.md) does not allow.

## Deployment

Cloudflare Pages builds the branch `release` to https://cpk-model.pages.dev/, and every other branch to a preview.
[Deploying](docs/runbooks/deploying.md) holds its settings, and what to do when a deployment fails.

`npm run build:site` rebuilds `vendor.js` and the notices, and copies the files the site
needs into `dist/`. `dist/build.json` lists those files with their hashes.
`wrangler.toml` names the project and the output folder; `_headers` sets the
content security policy and the other response headers.
The browser tests run on `dist/` with the same headers, so `npm test` also proves
that the site is whole and runs under them.

## Versions

| Address | Opens |
| --- | --- |
| https://cpk-model.pages.dev/ | The current release |
| https://cpk-model.pages.dev/v0/ | The original modeler, as it was on 31 December 2026 |

`/v0/` leads to https://v0.cpk-model.pages.dev/, which is built from the branch
`v0` and never changes, so its [known defects](docs/reviews/2026-12/README.md) stay too.
Models kept in the browser belong to one version: to carry one over, save it to
a file and open that file in the other version.
[ADR-0013](docs/decisions/0013-each-version-has-its-own-address.md) says why.

The line at the bottom of the panel on the right names the build that is open.
[`CHANGELOG.md`](CHANGELOG.md) says what changed.

The original modeler was built from one prompt.
It is kept word for word as the [founding brief](docs/reviews/2026-12/founding-brief.md).

## Tools

| Key | Tool | Key | Tool |
|---|---|---|---|
| Space | Select | M | Move (Ctrl/Option copies; `5x`, `/5`) |
| L | Line | Q | Rotate (snaps to 15°) |
| R | Rectangle | S | Scale (corner and side grips) |
| C | Circle | F | Offset |
| A | Arc (two ends, then bulge) | W | Follow Me |
| P | Push/Pull | E | Eraser |
| B | Paint | T | Tape measure |
| O | Orbit | H | Pan |
| Z | Zoom to fit | G | Make group |

- Every tool works click-move-click and press-drag-release.
- Type a number at any time to fill the measurements box, then Enter:
  `12'6"`, `5' 3 1/2"`, `8,10`, `2.4m`, `300mm`. A bare number is inches, meters or
  millimeters by the unit setting.
- Right, Left and Up arrows lock the red, green and blue axes; Down clears the lock;
  holding Shift keeps the axis the rubber line is on.
- The wheel zooms toward the cursor; middle or right drag orbits around the point
  under the cursor, with Shift it pans. On touch, one finger uses the tool and two
  fingers orbit and zoom.
- Double-click a group to edit it (copies share one definition); Esc leaves.
- Ctrl+Z / Ctrl+Y undo and redo, up to 48 steps, or 42 on a model that was opened or
  restored. Some edits, such as an offset, count as two. "New" and "Open" are undoable too.
- The File buttons export the model as STEP or STL, a flat pattern as PDF, and a
  picture of the view as PNG. The picture has the size and sharpness of the view, at most
  two pixels to a CSS pixel, and leaves out the selection and the marks of the tools.

## How it is put together

`app.js` is one module in numbered sections: units, the document (a root model plus
group definitions and instances), one async edit queue with transactions and an
undo list, the operations the tools call, display, camera, screen-space inference,
the tools, input, the interface, files, and the sample building.
`core/formats/` holds the reader that checks every file and stored model before the
app takes it in.

The kernel workarounds listed for 0.2.0 are each marked in the code with the word
"Workaround" and their number.

## Known limits

- No guides, section planes or nested groups. Follow Me takes flat paths of
  straight edges, open or closed.
- The kernel sometimes re-derives a lone sheet face the other way up (for example
  when a line is drawn up from one of its edges), which shows its blue-gray back.
  There is no verb to reverse a face, so the app leaves it.
- Explode unites a group into the model, so both must be closed solids.

## Contributing and license

[`CONTRIBUTING.md`](CONTRIBUTING.md) says how to propose a change, and [`SECURITY.md`](SECURITY.md) how to report a weakness in private.

Plumbline is licensed under [Apache-2.0](LICENSE).
The packages bundled in `vendor.js` keep their own licenses, listed in [`THIRD-PARTY-NOTICES.txt`](THIRD-PARTY-NOTICES.txt).
