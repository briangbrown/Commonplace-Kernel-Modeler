# Browsers and devices

Where Plumbline was tested, and where it never was.
The [README](../../README.md#supported-browsers) says which browser is supported.
This is a living document: a change to `playwright.config.mjs` or `.github/workflows/ci.yml` that makes a statement here untrue also changes the statement.

## What is tested

Every test below runs on every pull request, before the change can be merged.

| Part | How it is tested |
| --- | --- |
| Browser | Chromium, in the build that the test tool Playwright brings, without a visible window |
| System | Linux: Ubuntu 24.04, on GitHub's machines |
| 3D drawing | In software, on the processor, never on a graphics card |
| Window | Every browser test at 1360 by 860 pixels, and the most important ones at 1024 by 700 too. A few use other sizes, or a screen of double density. |
| Mouse, wheel and keyboard | Playwright sends the browser the events of a mouse and of a keyboard. |
| Touch | Tests send Chromium the events of a touch screen: one finger uses a tool, and two orbit and zoom. No screen is touched. |
| Save and the exports | Tests press Save, STEP, STL, Flat PDF and PNG, take the file that the browser downloads, and check its name and its contents, but of the PDF only that it is whole. The window in which a browser asks where to save never appears. |
| Open | Tests press Open, and hand over a file when the browser asks for one. The window in which you choose a file never appears. |

Shapes, sizes, undo and saved files are also tested in Node, without a browser.

## What was never tested

No test runs on any of these, and no check by hand is recorded.

| Part | Never tested |
| --- | --- |
| Browsers | Chrome, Edge, Firefox and Safari themselves. Chrome and Edge are built on Chromium. [D005-8](../designs/D005-quality-engineering.md#work-items) brings tests in Firefox, and in WebKit, which Safari is built on. |
| Systems | macOS, Windows, and the systems of phones and tablets. On a Mac this includes the Command and Option keys. |
| Graphics | A real graphics card |
| Touch and pointing | A real touch screen, a pen and a trackpad |
| Windows of the browser and the system | The one for saving a file, and the one for choosing a file |
| Assistive technology | Screen readers and speech control |

So Plumbline may work in these places, and nobody has shown that it does.
[ADR-0016](../decisions/0016-four-desktop-browsers.md) names the browsers that it is meant to work in.
If something fails in yours, [`CONTRIBUTING.md`](../../CONTRIBUTING.md) says how to report it.
