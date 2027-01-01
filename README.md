# Plumbline

A direct 3D modeler for architects that runs in a web browser.
Draw on faces, push and pull them into solids, snap to what is there, and type exact sizes.

![Plumbline with its sample building, a gabled studio with a door, windows and a porch on four posts. The tools are at the left, and information about the model, the paint colors and the groups at the right.](docs/images/plumbline.png)

**Try it: <https://cpk-model.pages.dev/>.**
There is nothing to install and no account.
Your work stays on your device unless you choose to send it: see [Privacy](docs/guide/explanation/privacy.md).

Every solid is made by the [Commonplace geometry kernel](https://github.com/commonplace-technologies/kernel), and three.js only draws it.
Models are saved to files of your own, and exported as STEP, STL, flat patterns in PDF and pictures in PNG.

## Tools

| Key | Tool | Key | Tool |
| --- | --- | --- | --- |
| Space | Select | M | Move. Ctrl or Option copies, then `5x` or `/5`. |
| L | Line | Q | Rotate. It snaps every 15°. |
| R | Rectangle | S | Scale, by a corner or a side |
| C | Circle | F | Offset |
| A | Arc: two ends, then the bulge | W | Follow Me |
| P | Push/Pull | E | Eraser |
| B | Paint | T | Tape measure |
| O | Orbit | H | Pan |
| Z | Zoom to fit | G | Make group |

- **Draw** with click, move, click, or press, drag, release.
- **Type** a size once a shape or edit is begun, then Enter: `12'-6"`, `3m 20cm`, `2,4m`, or `8x10` for two sizes. Bare numbers are inches, meters or millimeters, as set. Refused text stays in the box until Escape. After a push, move or turn, a typed size corrects it, until the next edit, undo, or entering or leaving a group.
- **Lock an axis** with an arrow key: Right is red, Left is green, Up is blue. Down unlocks. Holding Shift keeps the axis you are on.
- **Look around:** the wheel zooms toward the cursor, a middle or right drag orbits, and Shift with it pans. On touch, one finger uses the tool, which acts when it lifts, and two orbit and zoom.
- **Edit a group** with a double-click. Copies share one definition, so editing one edits all. Escape leaves.
- **Undo** with Ctrl+Z and redo with Ctrl+Y: up to 48 steps, or 42 on a model that was opened or restored. Some edits, such as an offset, count as two. New and Open can be undone too, until the page is closed.

## Where your work is kept

Plumbline saves the model in this browser after each change, and the next visit brings it back.

- The browser keeps one model, and the one it last replaced as a previous copy. After a reload, "Restore the previous model" changes the two over. **Save anything else you want to keep:** it downloads the model as a file.
- "Erase this browser's data", under the tools, removes both.
- A saved file holds the model and not the steps that led to it. The place of an erased face, or of an erased line that divided or closed a face, can still remain in it.
- A tab opened by the link `?sample` or `?empty` is not saved in the browser, so a link never replaces your model. "Keep this model here" makes its model yours.
- When two tabs hold the model and one of them saves a change, the other stops saving, and asks which copy you want.
- A tab that is not saved says so at the top of the view, with the reason and what you can do. If its work is saved nowhere, the browser asks before you leave it, though [not always in Safari and Firefox](docs/limitations/live/busy-tab-closes-without-asking.md).

## Supported browsers

Plumbline supports the current Chrome, Edge, Firefox and Safari on a desktop computer.
Its tests run in Chromium, which Chrome and Edge are built on, in Firefox, and in WebKit, which Safari is built on.
[Browsers and devices](docs/limitations/browsers-and-devices.md) says exactly what was tested, and what never was.

## Versions

| Address | Opens |
| --- | --- |
| <https://cpk-model.pages.dev/> | The current release |
| <https://cpk-model.pages.dev/v0/> | The original modeler, as it was on 31 December 2026 |

The line at the bottom of the panel on the right names the build that is open, and [`CHANGELOG.md`](CHANGELOG.md) says what changed.
The original never changes, so its [known defects](docs/reviews/2026-12/README.md) stay.
It was built from one prompt, kept word for word as the [founding brief](docs/reviews/2026-12/founding-brief.md).
Models kept in the browser belong to one version: to carry one over, save it to a file and open that file in the other ([ADR-0013](docs/decisions/0013-each-version-has-its-own-address.md)).

## Known limits

[What does not work today](docs/limitations/README.md) lists what you may try today that does not do what you expect, with what to do instead.

## Run and test it on your computer

You need Node 22, in the version that [`.node-version`](.node-version) names.

```sh
npm ci                            # once: the pinned dependencies
npm run serve                     # builds the site, then open http://localhost:8080
npx playwright install chromium   # once: the browser that the tests use
npm test                          # the Node tests, then the browser tests
npm run check:code                # format, lint and types; `npm run format` repairs the format
```

The application is static files without server code, so any web server can serve `dist/`, the folder that `npm run build:site` makes.

## Change it

| I want to | Read |
| --- | --- |
| Propose a change | [`CONTRIBUTING.md`](CONTRIBUTING.md) |
| Report a security weakness, in private | [`SECURITY.md`](SECURITY.md) |
| Add a test, or run one | [Testing](docs/architecture/testing.md) |
| Know how the code works | [Architecture as built](docs/architecture/README.md) and its [kernel workarounds](docs/architecture/kernel-workarounds.md) |
| Know where the product is going | [Overview](docs/designs/D000-overview.md) and [roadmap](docs/roadmap.md) |
| Deploy it, or take a new kernel | [Runbooks](docs/runbooks/README.md) |
| Find any other document | [Map of the documentation](docs/README.md) |
| Work on it with a coding agent | [`AGENTS.md`](AGENTS.md) |

People read one name, Plumbline.
Three other names stay as identifiers: the repository `Commonplace-Kernel-Modeler`, the package `plumbline-modeler` and the hosting project `cpk-model`.

## License

[Apache-2.0](LICENSE).
The packages bundled in `vendor.js` keep their own licenses, listed in [`THIRD-PARTY-NOTICES.txt`](THIRD-PARTY-NOTICES.txt).
