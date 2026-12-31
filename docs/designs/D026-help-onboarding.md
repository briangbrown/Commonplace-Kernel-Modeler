# D026 In-app help and onboarding

| | |
| --- | --- |
| Status | Proposed |
| Area | Experience |
| Phase | 3 |
| Depends on | D004, D006, D008, D009, D012, D013, D014, D015, D016, D022, D023, D024, D025, D027 |
| Addresses | 2026-12 review: DOCS-4, UX-11, DOCS-9, A11Y-21, DOCS-5, DOCS-13, OPS-5 |
| Tracking issue | [#31](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/31) |

## Summary

An *instructor* panel follows the active tool, `?` lists every key and gesture, and a short walk-through on the sample house shows a newcomer the first moves.
Short help text comes from the tables that run the application, plus one table for gestures, so it stays true.
The user guide becomes plain help pages that ship with every release, open without a network, and are one key away from a tool or a refusal.
An About screen names the release, and "What's new" lists its changes.

## Problem

- **There is no help.** No shortcut list, link, About box or version, and `?` and F1 do nothing (DOCS-4, UX-11).
- **One hint line does all the teaching, and is cut first** (A11Y-21, DOCS-5). The Select hint needs 1,087 px and has 737 in a 1,024 px window (UX report).
- **Knowledge is out of reach.** Length formats and which arrow locks which axis stand only in `README.md` (UX-11). Eight bindings stand nowhere (DOCS-9).
- **Text can drift.** It has five sources that nothing compares, and Mac users read "Ctrl" (DOCS-9).
- **The first start suggests nothing.** It shows only a finished building (UX-11).

## Goals

1. Every key and gesture the application handles is listed in it, and a test proves it.
2. No short help text is written twice.
3. Two people new to Plumbline finish the walk-through unaided.
4. Every tool, and every refusal that needs more than its own text, is one key from its page, also offline.
5. Help never covers the work unasked, and adds no page or picture to the start-up load.

## Non-goals

- Writing the guide and the reference: [D027](D027-documentation-system.md). Hints and tool rows: [D015](D015-modeling-tools.md). Message text: [D009](D009-errors-recovery.md). Tooltips: [D024](D024-visual-design-rendering.md).
- Videos, and search inside the text of pages, which needs a script and an index.
- Usage counts, which D000 rules out, and an assistant that answers questions (owner decision 13).
- Translated help ([D025](D025-accessibility-i18n.md)), and a walk-through for [D023](D023-touch-pen-trackpad.md)'s review mode.

## Design

### What stays the same

The hint line keeps the next step in at most 80 characters ([D022](D022-interface-shell.md)).
A first visit opens the sample ([D012](D012-storage.md)).

### Where help comes from

**Decision: short text comes from the declaration tables, long text from the user guide, and this design adds one table, for gestures.**

```mermaid
flowchart LR
    tools[Tool table, D015] --> inst[Instructor]
    gestures[Gesture table] --> inst
    gestures --> sheet[Shortcut sheet]
    actions[Action table, D022] --> sheet
    guide[User guide and reference, D027] --> build[Help build]
    limits[Known limits, D027] --> build
    log[CHANGELOG.md, D006] --> build
    build --> pages[Help pages]
    inst -. more .-> pages
    messages[Messages, D009] -. learn more .-> pages
```

### The gesture table

**Decision: every pointer gesture, held key and axis lock is a row of one table, and a test finds missing rows.**
They are not actions (D022), so no other table lists them.

```ts
// client/tools/gestures: loads in Node. A tool's rows stand in its module; the input layer (D023) adds the camera's.
interface GestureDeclaration {
  id: string                    // "camera.orbit", "move.copy". Never renamed, never reused.
  title: string                 // "Copy"
  summary: string               // "Leaves the original where it is and moves a copy."
  input: string[]               // any one will do: "right-drag", "double-click", "Shift+click", "ArrowRight"
  tools: "all" | string[]       // ids in the tool table
  steps?: string[]              // only in these steps of the tool
  device?: "mouse" | "trackpad" | "pen" | "touch"
}
```

| First rows | Input |
| --- | --- |
| Turn, move and zoom the view, in any tool | Right or middle drag; with Shift; wheel or pinch |
| Lock to red, green or blue ([D014](D014-inference-guides.md)) | Right, Left or Up arrow |
| Keep the direction now shown, or the plane | Shift, held |
| Add to the selection; take a face's edges; take the whole solid | Shift-click; double-click; triple-click |
| Repeat the last distance, in Push/Pull and Offset | Double-click |
| Copy, in Move and Rotate | Ctrl or Alt; on a Mac, Command or Option |

- **Complete by test.** A Node test repeats every tool's input lists (D015-3) with each held key and with double-clicks, and notes which steps answer differently. It sends every button, wheel and held key through D023's `recognize`, and reads from each step's `Aim` whether arrow keys lock (D014). A reaction without a row fails the gate. Gestures inside panels escape the test, so each must be an action.
- **Typed values need no rows.** The step's `Measure` names the kinds it accepts, and [D013](D013-units-typed-input.md) gives examples.
- **Key names.** Texts name an action, never a letter. D009's parameter types gain `key`: an action id, shown as its present key on this platform, or as its menu path if it has none.

### The instructor

**Decision: the instructor is a row of D022's panel table, open at first, and it follows the tool, its step and the last message.**

| Part | Comes from |
| --- | --- |
| Title, key and summary | The tool's row |
| All steps, the current one marked | The hints of its `steps` |
| What else works now | Gesture rows for this step, then for the tool |
| What can be typed, with an example | `Measure` |
| The last message, its code, and "Learn more" | The presenter (D009) |
| "More about Push/Pull" | The tool's help page |

The rest of today's long hints becomes gesture rows, typed examples or guide text, so the More button of D022-3 goes.
Text wraps, and in a narrow window the panel is D022's drawer.

### The shortcut sheet

**Decision: `?` opens a screen with every action that has a key and every gesture, as they are set now.**

- It is one of D022's screens, so it covers no message, and Escape closes it without ending the tool's step.
- The active tool's gestures come first, then the general ones, then actions by menu. A field filters them, and "Change" opens the shortcut editor (D022-6).
- `?` is matched as a character, so it works on any layout. The switch for letters turns it off.

### First steps: the walk-through

**Decision: a first visit offers seven steps on the sample; each ends when its result exists, however the user got there.**

| Step | Text, at most 80 characters | Ends when |
| --- | --- | --- |
| `turn` | Turn the view: drag with the right button, or press O and drag. | The camera has turned 10° |
| `draw` | Press R. Click two corners on the ground beside the house. | A rectangle is committed |
| `push` | Press P. Click the new face, move up, and click again. | A push is committed |
| `exact` | Type 4' and press Enter. The box is now exactly that high. | A typed size replaces that push |
| `enter` | Press Space, then double-click a porch post to edit it. | The edit context is the post |
| `undo` | Press Esc until you are out of the post, then Ctrl+Z to undo. | An undo is recorded |
| `keep` | Your work is kept in this browser. Save a file to take it along. | The user saves, or chooses Finish |

Keys and size follow the user's shortcuts, platform and units.

```ts
// client/shell/help/walkthrough: loads in Node.
interface WalkStep {
  id: string
  text: Message                                        // D009
  show?: { action: string } | { point: Vec3 }          // a button to outline, or a point of the sample to ring
  done(before: ShellState, now: ShellState, last: ChangeRecord | null): boolean   // ShellState: D022
}
```

- **An offer.** It stands at the top of the instructor, or in the hint's place in a narrow window, with Start and Not now. Any step can be skipped.
- **Offered once.** A device preference, `help.offered`, remembers the answer. The Help menu starts it again.
- **The user's work is safe.** The open document is stored first, and the steps run in a new copy of the sample, as `?sample` gives (D012).
- **It is a test.** A browser scenario does what each text says, and checks that the step ends.

Measured for this design ([measurements](../reviews/2026-12/measurements.md)): on today's sample the first six steps worked with real pointer and key events, and each changed something a test can read.

### Help pages

**Decision: a build step turns the guide into plain HTML files under `help/`, which open in their own tab.**

| Source | Address |
| --- | --- |
| `docs/guide/**`, reference and privacy page included | `help/<same path>.html` |
| `docs/limitations/`: the list, the live entries, browsers and devices | `help/limits/` |
| `CHANGELOG.md` | `help/whats-new.html` |
| `commands.json`, `messages.json` (D031) | `help/reference/` |

- **They match the release,** and its offline copy holds them (D006-9).
- **They need no script, graphics or kernel,** so D009's failure screen can link to them.
- **Links out.** A link to a document that is not help, such as a design, leads to the source repository at the release's commit.
- **The build refuses** raw HTML, a link to nothing and a picture without a text alternative.
- **They look like Plumbline,** with D024's tokens. They give the default keys, for both platforms.
- **Converter.** The package `marked` joins the build tools under D006's checks. It reports raw HTML separately (measured).
- **Size.** All help is at most 3 MB compressed, checked beside D007-2's sizes. A page of this documentation set averages 8 kB and a picture of the view 62 kB (measured), so about 60 pages and 40 pictures fit.

Page names never change (D027), so they join D006's short list of fixed names.

### From a tool or a message to its page

**Decision: a help topic is the path of a page, with a heading if needed, such as `how-to/exact-sizes#feet-and-inches`.**

- **A tool** without its own topic leads to its section of `reference/tools`.
- **A message** has a topic only when a page says more.

| Messages | Lead to the page on |
| --- | --- |
| `value.*` | Exact sizes |
| `snap.*` | Snapping |
| `object.*` | Groups and components |
| `file.*`, `storage.*` | Files, and where work is kept |
| A refusal caused by a known limit | That limit |

**F1 opens the most useful page:** that of the message on screen, else that of the active tool.
A notice or dialog shows a "Learn more" link.
The status line lets clicks through (D022), so its text ends with "F1: learn more", and the instructor shows the link.

**Search finds pages:** D022's command palette lists matching page titles after the actions, from a list loaded when it first opens.

A test resolves every topic that a table names.

### The Help menu, About and What's new

**Decision: the Help menu holds eight actions, and nothing in it opens unasked.**

They are Help (F1), User Guide, Keyboard and Gestures (`?`), Instructor, First Steps, What's New, Report a Problem (D009-10) and About Plumbline.

**About,** another screen, replaces D006-3's one-line stamp.
It shows release, commit, kernel version and channel (D006), with "Copy", and links to the license, the third-party notices, the privacy page and the source.

**What's new:** after an update the Help menu carries a mark until the page is opened.
A device preference, `help.release`, remembers the last release seen.
Each release section of `CHANGELOG.md` opens with up to five plain sentences for users, and the release workflow refuses a section without them.

### Empty states

**Decision: every panel, and an empty document, says in one sentence what to do first, and offers at most one action.**

| Where | Text |
| --- | --- |
| An empty document, over the ground | Press R and draw a rectangle, or drop a file here. |
| Scenes, none saved | Save this view as a scene to come back to it. |
| Outliner, no objects | Select faces and press G to make them one object. |

A panel's text stands in D025's catalog as `panel.<id>/empty`, and a test fails for a panel without one.
Clicks pass through the text over the ground.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | One gesture table, completed by a test | The code shows what is missing. | Longer hints. Hand-written panel text, a sixth source (DOCS-9). |
| 2 | Help pages are files in their own tab | They need no code, and work when the application does not start. | A panel or a frame, which D008's rules on markup and frames forbid. Links to the repository, which need a network. |
| 3 | `marked`, as a build tool | No dependencies, and it converted all our documents. | Our own converter: more code to keep. markdown-it, micromark: 6 and 18 dependencies. commonmark: no release for over two years. |
| 4 | The walk-through is offered, and steps end on results | Any route to the result counts. | A tour that dims the screen. |
| 5 | A topic is a path | Nothing to keep in step. | A table from topic to page. |
| 6 | F1 follows what the user is doing | One key to learn. | F1 for the first page only. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. |
| Performance | The instructor never redraws as the pointer moves. |
| Security and privacy | Pages carry no script and have the application's policy with `img-src 'self'` ([D008](D008-security-privacy.md)). Plumbline records nothing about what is read. |
| Accessibility | D025-1's checker covers pages, shortcut sheet and About. D025's announcer speaks each new step of the walk-through. |
| Help and documentation | D027-11's tool page lists the gesture rows. The [glossary](../glossary.md) gains instructor, gesture, walk-through and help topic. |
| Tests | The gesture, topic and walk-through tests, and a page opened offline. |
| Kernel | None. |

## Risks

| Risk | Response |
| --- | --- |
| Not verified: whether each browser lets a page take F1. In headless Chromium the page received it and could cancel it. | The Help menu, and the hand check of D006-5. |
| Not verified: how a help tab opens from the installed application, and whether the hosting service redirects addresses that end in `.html`, which could break offline pages. | D026-5 tries both on a preview, and changes the addresses if needed. |
| D013's units notice and the offer appear together at the first start. | They stand apart, and neither blocks. |
| Assumption: SketchUp users know a panel called Instructor. | The title is one word in a table. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D026-1 | Help menu and About screen. Replaces D006-3's line. | 3 | S | D022-3, D006-1, D006-2, D006-3, D008-4, D009-10 | About shows and copies the release, commit and kernel version of `build.json`, and every link opens. |
| D026-2 | Gesture table with today's rows, its completeness test, and its rows in the tool page | 3 | M | D015-3, D014-4, D022-2, D023-1, D027-11 | Removing the row of a held key, a double-click or a camera drag fails the gate. |
| D026-3 | Shortcut sheet | 3 | M | D026-1, D026-2, D022-6 | Every binding that DOCS-9 lists is found in it, a changed key shows, and an emulated Mac shows Command. |
| D026-4 | Instructor panel. Replaces D022-3's More button. | 3 | M | D026-2, D022-4, D009-4, D013-6 | In every step of every tool it shows the hint, the gestures and, where a value can be typed, an example that parses, in full at 680 × 430. |
| D026-5 | Help build: pages, checks, sizes, offline | 3 | M | D006-6, D006-9, D007-2, D008-4, D024-9, D025-1, D027-5, D027-7 | Every guide page is served and opens offline, a seeded raw tag or broken link fails the build, and the start-up load is unchanged. |
| D026-6 | Topics: F1, "Learn more", pages in Search, the topic test | 3 | M | D026-4, D026-5, D022-7, D009-3 | F1 opens the active tool's section, a message with a topic opens its page from every surface, and an unknown topic fails the gate. |
| D026-7 | Walk-through, its offer and its scenario | 3 | M | D026-4, D005-8, D012-3, D016-2, D022-5, D024-5, D025-3 | The scenario passes in three engines and a narrow window, the earlier document is unchanged, and a second visit offers nothing. |
| D026-8 | What's new: page, mark, opening sentences | 3 | S | D026-1, D026-5, D006-5, D006-8, D022-5 | After an update the mark shows until the page is opened, a first visit has none, and a release without opening sentences is refused. |
| D026-9 | Empty states | 3 | S | D022-4, D025-6, D016-5, D018-5, D020-7 | Each panel shows its sentence when empty, and a panel without one fails the gate. |
| D026-10 | Topics for the messages above, and a trial with two newcomers | 3 | S | D026-3, D026-6, D026-7, D027-12 | Each message group leads to its page, both newcomers finish unaided, and whatever slowed them is an issue. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Is the instructor open at first, above the panels D022 opens? | Open. Closed, with only the hint. | Open: newcomers cannot look for what they do not know. |
| 2 | Does the walk-through start by itself on a first visit? | Offer it. Start it. | Offer it: some visitors want to try the model at once. |
