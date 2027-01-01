# Browsers and devices

Where Plumbline was tested, and where it never was.
The [README](../../README.md#supported-browsers) says which browsers are supported.
This is a living document: a change to `playwright.config.mjs`, `playwright.engines.mjs` or `.github/workflows/ci.yml` that makes a statement here untrue also changes the statement.

## What is tested

The browser tests run in three engines, the parts of a browser that show a page: Chromium, Firefox and WebKit.
Chrome and Edge are built on Chromium, and Safari on WebKit.

- **Before a change is merged:** every test in Chromium, and the most important ones in Firefox and WebKit. Those are a test for each tool, the keyboard, the wheel, the focus, the colors of the view, saving, opening and restoring a model, a slow start, and what happens after an update.
- **Every night:** every test in Firefox and WebKit, except for [a few kinds](#what-is-not-tested-in-every-engine).

| Part | How it is tested |
| --- | --- |
| Browser | Chromium, Firefox and WebKit, in the builds that the test tool Playwright brings. Nobody watches: Chromium and WebKit run without a window, and Firefox draws its window on a screen that exists only in memory. |
| System | Linux: Ubuntu 24.04, on GitHub's machines |
| 3D drawing | In software, on the processor, never on a graphics card |
| Window | Every browser test at 1360 by 860 pixels, and the most important ones at 1024 by 700 too, in Chromium. A few use other sizes, or a screen of double density. |
| Mouse, wheel and keyboard | Playwright sends the browser the events of a mouse and of a keyboard. |
| Touch | In Chromium only. Tests send it the events of a touch screen: one finger uses a tool, and two orbit and zoom. No screen is touched. |
| Save and the exports | Tests press Save, STEP, STL, Flat PDF and PNG, take the file that the browser downloads, and check its name and its contents, but of the PDF only its title and that it is whole. No test checks that its drawing is right. The window in which a browser asks where to save never appears. |
| Open | Tests press Open, and hand over a file when the browser asks for one. The window in which you choose a file never appears. |

Shapes, sizes, undo and saved files are also tested in Node, without a browser.

## What is not tested in every engine

Each row is an entry of `tests/scenarios/engines.mjs`, which leaves its tests out.

| Part | Not tested in | Why |
| --- | --- | --- |
| Touch | Firefox, WebKit | Playwright can send drags and several fingers only to Chromium. Tablets and phones are [planned for Phase 4](../decisions/0016-four-desktop-browsers.md). |
| Reference pictures | Firefox, WebKit | Each engine draws lines and text a little differently. The eight pictures are compared in Chromium, and the colors of the view are tested in all three. |
| A window that changes screens | Firefox, WebKit | Only Chromium can start with several made-up screens. There, a test moves the window to screens of another density and checks that the view stays sharp. |
| The coverage report | Firefox, WebKit | Only Chromium tells which code ran. The report says what the tests cover, and nothing about Plumbline itself. |

Three things are tested in another way:

- **The start, in Firefox and WebKit.** The live site sends the header Cross-Origin-Opener-Policy, which keeps other pages away from its window. The tests leave it out in these two engines, because with it Playwright sometimes waits forever for the page to open. So no test has started the site there with every header that it sends.
- **Leaving with unsaved work, in WebKit.** WebKit can [close a busy tab without asking](live/busy-tab-closes-without-asking.md), and on a slow machine a tab is often busy. So most tests there reload the page instead, and for that WebKit waits.
- **Cookies in "Erase this browser's data", in WebKit.** Over http, as in the tests, WebKit lets no page remove a cookie in the way Plumbline does. Over https it does. Plumbline itself sets no cookies.

## What was never tested

No test runs on any of these, and no check by hand is recorded.

| Part | Never tested |
| --- | --- |
| Browsers | Chrome, Edge, Firefox and Safari themselves, as people install them. The WebKit that the tests use is not Safari, and runs on Linux. |
| Systems | macOS, Windows, and the systems of phones and tablets. On a Mac this includes the Command and Option keys. |
| Graphics | A real graphics card |
| Touch and pointing | A real touch screen, a pen and a trackpad |
| Windows of the browser and the system | The one for saving a file, and the one for choosing a file |
| Assistive technology | Screen readers and speech control |

So Plumbline may work in these places, and nobody has shown that it does.
[ADR-0016](../decisions/0016-four-desktop-browsers.md) names the browsers that it is meant to work in.
If something fails in yours, [`CONTRIBUTING.md`](../../CONTRIBUTING.md) says how to report it.
