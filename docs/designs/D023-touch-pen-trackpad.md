# D023 Trackpad, touch and pen input, and review mode

| | |
| --- | --- |
| Status | Proposed |
| Area | Experience |
| Phase | 3 to 4 |
| Depends on | D001, D005, D009, D011, D012, D013, D014, D015, D016, D017, D020, D022, D024 |
| Addresses | 2026-12 review: A11Y-3, UX-3, A11Y-12, UX-17, UX-26, A11Y-19, A11Y-23, A11Y-26, BUG-8, UX-4, FEAT-18 |
| Tracking issue | [#28](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/28) |

## Summary

One *input layer* turns mouse, trackpad, finger and pen events into a few plain inputs for the tools and the camera.
Phase 3 makes trackpads comfortable: a pinch zooms at the speed of the fingers, and two-finger scroll zooms, orbits or pans, as the user chooses.
Phase 4 adds *review mode*: on a tablet or phone a person opens a file, looks around, hides, cuts and measures, and cannot change it.
Editing by touch and pen, with an on-screen keypad, is designed here and built only if owner decision 6 says so.

## Problem

- **Touch cannot do the essential things.** Without a keyboard nobody can type a size, copy, lock an axis, add to a selection or cancel (A11Y-3, UX-3).
- **Fingers are read as mice.** The first point lands blind under the finger. A second finger commits the edit in progress (BUG-8, UX-4), which D001-8 stops first.
- **Trackpads are weak.** A pinch is read as a slow wheel, and two-finger scroll only zooms (A11Y-12).
- **Small screens lose controls.** At 390 × 844, 4 of 17 top controls are in view, without Undo (UX-17), so a phone cannot serve for viewing (FEAT-18). Buttons are 25.5 px high (A11Y-23).
- **Double-taps miss** when 8 px apart (UX-26), and their time limit is fixed (A11Y-26).
- **A resting palm draws** (A11Y-19).

## Goals

1. No camera gesture commits, cancels or changes a step in progress.
2. On a trackpad, a person orbits, pans and zooms without leaving the active tool.
3. On a phone and on a tablet, a person opens a file, hides the roof, cuts a room open and measures a door.
4. In review mode no document changes, whatever is pressed.
5. Input rules are tested in Node with sequences recorded on real devices.

## Non-goals

- The tool contract: [D015](D015-modeling-tools.md). Camera behavior: [D020](D020-views-scenes.md). Narrow desktop windows: [D022](D022-interface-shell.md). Browser zoom and announcements: [D025](D025-accessibility-i18n.md). Links and comments: [D032](D032-sharing-history.md).
- **Editing on a phone.** In a simulation at 390 × 844, half of the taps that landed up to 16 px off took a wrong point, even with twice today's snap distance ([measurements](../reviews/2026-12/measurements.md)).
- Pen pressure, freehand sketching, and gestures a user can redefine.

## Design

### What stays the same

A mouse works as today: left for the tool, middle or right drag to orbit, with Shift to pan, and the wheel to zoom.
A short right press opens D022's context menu.

### The input layer

**Decision: one pure function reads all device events and sends each to the tool runner, the camera or the context menu.**

```mermaid
flowchart LR
    devices[Mouse, trackpad,<br/>finger, pen] -->|samples| layer[Input layer]
    layer -->|"move, press, drag,<br/>release, withdraw"| runner[Tool runner, D015]
    layer -->|orbit, pan, zoom| camera[Camera module, D020]
    layer -->|"long press,<br/>right press"| menu[Context menu, D022]
    bar[Touch bar] -->|held keys, lock,<br/>finish, cancel| runner
    pad[Keypad] -->|text| box[Measurements box, D013]
    box -->|value| runner
```

```ts
// client/tools/input. Loads in Node.
interface Sample {                          // one device event
  kind: "down" | "move" | "up" | "lost" | "wheel" | "pinch" | "time"   // "time": a time limit has passed
  device: "mouse" | "pen" | "touch"; id: number
  x: number; y: number; time: number        // CSS px in the viewport; milliseconds
  buttons: number; keys: HeldKeys           // D015
  count?: number                            // a mouse's click count, from the browser
  dx?: number; dy?: number; scale?: number  // wheel and pinch
}
interface Around {                          // all the layer knows of the application
  takesPoint: boolean                       // the step's `picks` (D015) include "point"
  finger: "tool" | "camera"                 // who gets a single finger
  scroll: "zoom" | "orbit" | "pan"          // device preference
}
type Input =
  | { to: "tool"; type: "move" | "press" | "drag" | "release"   // "move": nothing is pressed yet
      x: number; y: number; device: Sample["device"]; keys: HeldKeys; count: number }
  | { to: "tool"; type: "withdraw" }        // forget the press still held, and make no click of it
  | { to: "camera"; type: "orbit" | "pan" | "zoom"; phase: "start" | "move" | "end"
      x: number; y: number; dx: number; dy: number; scale: number }
  | { to: "menu"; x: number; y: number }
function recognize(state: InputState, sample: Sample, around: Around): { state: InputState; out: Input[] }
```

- **The tool runner** gains `withdraw`: the step keeps what it had taken, and drops what the drag had gathered, such as a marquee.
- **Snap reach.** The layer doubles the `reach` of [D014](D014-inference-guides.md)'s rows for a finger, to 22 px for points. A pen keeps the mouse's.
- **Double-clicks.** For a mouse the browser's count is used, so the system's speed setting works. It comes with `mousedown`, because pointer events carry none. Two taps make a double-tap within 500 ms and 24 px. The tool runner uses these counts, not its own time and radius. Whatever a double- or triple-click does is also an action, such as Select Whole Solid (D015-4).

### Trackpad

**Decision: a pinch zooms, at the speed of the fingers. Two-finger scroll does what one setting says, and starts as zoom.**

| Gesture | Result |
| --- | --- |
| Pinch | Zooms, and what is under the fingers follows them |
| Two-finger scroll | Zoom, orbit or pan: the preference `scroll` |
| Shift and two-finger scroll | Pan, or orbit where scroll pans |
| Drag while O or H is held | Orbits or pans, and the active tool goes on when the key is released. A short press selects Orbit or Pan, which pauses the active tool (D015-3). |

- **Telling a pinch.** Browsers report a wheel event marked Ctrl; the layer takes it as a pinch when the Ctrl key is not down. Safari sends its own events.
- **Speed.** Chromium reports 100 times the logarithm of the scale (read in its source, [measurements](../reviews/2026-12/measurements.md)), so the zoom factor is `exp(delta / 100)`. Today's `exp(delta * 0.0016)` is six times weaker. Not verified: the rate in Firefox.
- **The offer.** The first pinch reveals a trackpad. One notice offers Zoom, Orbit or Pan for scrolling, once per browser.
- **A mouse beside the trackpad.** Whatever `scroll` says, events in whole steps without a sideways part zoom, as a wheel does. Assumption: this is mostly right. A wrong guess only moves the view.

### Fingers

**Decision: one finger works the active tool, more fingers move the camera, and nothing is placed before the finger lifts.**

| Fingers | While a tool is active | Camera tool, review mode at rest, or once a pen is in use |
| --- | --- | --- |
| One | The tool | Orbit, or the camera tool's own drag |
| Two, moving together | Orbit about the point between them | Pan |
| Two, spreading | Zoom there | Zoom there |
| Three | Pan | Nothing |

In Look Around and Walk (D020-6) one finger acts as a mouse drag, and two turn the view about the eye.

What one finger does depends on what the tool's step takes.

| Event | The step takes a thing: Select, Push/Pull | The step takes a point: Line, Rectangle |
| --- | --- | --- |
| The finger lands | Highlights what it would take | Shows the snap marker, its name and the loupe |
| It slides more than 6 px | Takes the thing where it landed, and drags | Moves the marker |
| It lifts | Takes the thing, or ends the drag | Places the point at the marker |
| It rests for 500 ms | Withdraws the press and opens the context menu | Nothing: the user is aiming |
| A second finger lands | Withdraws the press. The camera moves until every finger has lifted. | The same |

- **This replaces the interim rules of D001-8** ([D001](D001-stabilization.md)) in two steps. D023-1 moves them into the layer unchanged. D023-4 replaces their drag: a rectangle becomes two aimed touches, not one drag from a blind corner.
- **The loupe,** a circle above the finger, shows what the finger covers three times larger, with the marker. It enlarges pixels already drawn, so the scene is not drawn twice.
- **Reach alone is not enough.** In the simulation, on a tablet, today's 11 px took the intended point in 45% of taps, 22 px in 89% and 33 px in 75%.

### Sizes

**Decision: where the primary pointer is a finger (`pointer: coarse`), every control is at least 44 px high and wide.**
It is a size token of [D024](D024-visual-design-rendering.md)'s component styles.
Scale's grips take a touch within 22 px.

### Review mode

**Decision: review mode is the same application with editing switched off, not a second viewer.**

```ts
type Mode = "edit" | "review"               // session state (D002)
// In review the client reaches the core through a wrapper that refuses every transaction, undo and redo
// with `review.read-only` (worded by D009), so a forgotten button cannot edit. Commands on this list pass:
const reviewCommands: string[] = []         // empty until D032 adds its comments. Send then writes the copy with them.
                                            // In a library document a comment first asks for the lock, as Edit does:
                                            // without it nothing is stored (D012)
```

| Task | In review mode |
| --- | --- |
| Look | One finger orbits. Standard views, scenes, Pan, Zoom In and Out, Walk. |
| Read | A tap selects, and Info shows name, sizes and properties. |
| Hide, isolate, switch tags | For this session, through [D016](D016-objects.md)'s `ViewFilter`, which gains `hidden?: Id[][]` |
| Section | A saved section plane is switched on, or a temporary one dragged ([D017](D017-sections.md)) |
| Measure | Tape Measure between two aimed points, leaving no guide |
| Open | A file passes [D011](D011-file-format.md)'s reader and stays in memory. "Keep on this device" adds it to [D012](D012-storage.md)'s library. |
| Send | A picture of the view, or the file unchanged |

D022's action table gains one field, `review: true`, and menus in review mode hold only those rows.

| Device | Starts in | Edit |
| --- | --- | --- |
| Any window with a mouse or trackpad | Edit, in D022's layout | The View menu switches to review and back |
| Tablet: touch only, short side 600 px or more | Review | An Edit button (open question 2). Until D023-6 a notice says that sizes need a keyboard. |
| Phone: touch first, short side under 600 px | Review | None |
| A review copy or link | Review | None: comments only |

Assumption: the browser's `pointer` and `any-pointer` answers tell these devices apart.

Review takes no lock on a library document (D012-4). Edit asks for it; without it a tab is in review mode, shown as Read-only (D012).

### Review layouts

**Decision: one bar of five buttons and one drawer serve both devices; only the drawer's place changes.**

```text
Phone, upright              Tablet, or a phone on its side
┌─────────────────────┐     ┌──────────────────────────────┬─────────┐
│ Menu  House · Review│     │ Menu  House · Review    Edit │         │
│                     │     │                              │ drawer  │
│      viewport       │     │           viewport           │         │
├─────────────────────┤     │                              │         │
│ drawer, half height │     │                              │         │
├─────────────────────┤     ├──────────────────────────────┴─────────┤
│ Views Show Section  │     │ Views  Show  Section  Measure  Info    │
│ Measure Info        │     └────────────────────────────────────────┘
└─────────────────────┘
```

The drawer holds D022's panels, drawn by the same `mount`: scenes under Views, tags and hidden objects under Show, D032's comments under Info.
D022's folding function gains this arrangement, so messages and the path bar keep their rules.

### Editing by touch and pen

**Decision: a touch bar stands in for the keyboard, a keypad fills the measurements box, and a pen draws while fingers move the view.**
This is for tablets, if owner decision 6 chooses it.

**The touch bar** shows only what acts in the current step.

| Button | Stands for |
| --- | --- |
| Cancel, Done | Escape in D015's order, Enter |
| Copy, Add | Ctrl and Shift, on until touched again or until the tool commits |
| Axis | Red, green, blue, along or square to the remembered edge, off (D014) |
| Edit, Delete | The actions on the selection |
| 123 | The keypad |

To tell the bar which held keys a step uses, D015's `ToolStep` gains `holds?: { key: "mod" | "shift" | "alt"; title: string }[]`.

**The keypad** has digits, minus, erase and Enter, and the marks that the unit and the step's `accepts` allow, such as `'`, `"` and common fractions in feet and inches.
It types into [D013](D013-units-typed-input.md)'s field, so grammar, read-back and refusals are the same.
The field asks for no system keyboard (`inputmode="none"`), and one key brings that keyboard back.

**The pen**

- One that reports hovering works as a mouse; one that does not aims as a finger.
- While it touches or hovers, and for 500 ms after, new touches are ignored and touches down are withdrawn.
- Once it has been used, a single finger orbits, until the user picks "Draw with finger".
- Its eraser end is the Eraser while it touches, and the earlier tool returns. Its side button is the right mouse button.

## Decisions

Not verified: how SketchUp behaves on trackpads and tablets.

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | One pure function for all devices | Today's rules sit in seven event listeners and cannot be tested without a page. | A gesture library: the browser does the job (D006). |
| 2 | Scroll starts as zoom, and a notice offers more | Nothing changes for a mouse. | Guessing the device and switching. |
| 3 | A finger aims, and lifting places | The point is seen before it counts. | One drag per shape: its first corner lands blind (UX-3). |
| 4 | Two fingers orbit while a tool is active, and pan otherwise | Whoever draws needs to turn the model most. | One meaning everywhere: orbit or pan then needs a button. |
| 5 | Review is a mode of the application, and edits are refused before the core | One reader, one view, one set of panels. | A separate viewer page. Hiding buttons alone. |
| 6 | In review, actions that cannot run are left out. Departs from D022's decision 7. | A phone has no room for them, and "Review" says why. | Showing them with a reason. |
| 7 | Phones review and do not edit | Too many taps take a wrong point (Non-goals). | A phone layout for editing (UX-17). |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. The mode and what a reviewer hides are session state. |
| Performance | Budget: under 0.1 ms of the 4 ms [D007](D007-performance.md) allows a pointer move. Not verified: any model on a phone. |
| Security and privacy | Files pass the same reader and runner ([D008](D008-security-privacy.md)). Recordings hold only positions and times, and the recorder is not shipped. |
| Accessibility | Every gesture has a button or a one-finger form. |
| Help and documentation | Guide pages for trackpads and for review. The [glossary](../glossary.md) gains input layer, loupe and touch bar. |
| Tests | Recorded and random sequences in Node; touch emulation in [D005](D005-quality-engineering.md)'s browser job; real devices by hand, in D006-5's runbook. |
| Kernel | None: input, review and measuring use the read model and existing queries. |

## Risks

| Risk | Response |
| --- | --- |
| Not verified: any real trackpad, touch screen or pen. All limits are starting values. | They are constants in one place, corrected by recordings and hand checks. |
| Safari's pinch events are not standard. | Without them, scroll and the held keys zoom, orbit and pan. |
| Not verified: that a phone's file picker offers `.plumbline` files, and how large a model a phone holds. | D023-5 tries both first. The limits go into [D027](D027-documentation-system.md)'s register. |
| Aiming feels slow to a trained hand. | D023-4 is compared with a plain drag on a tablet before it replaces it. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D023-1 | The input layer for all devices, with a recorder and stored sequences. Takes over D001-8's touch rules. | 3 | M | D015-3, D020-1, D005-8 | Every pointer scenario passes unchanged, and in 10,000 random sequences no touch that a second finger joined becomes a click. |
| D023-2 | Trackpad: pinch, the `scroll` preference and its notice, camera while O or H is held | 3 | M | D023-1, D022-5, D009-4 | A pinch to twice the finger distance halves the distance to the model, and a rectangle's first corner survives an orbit by scroll and by held key. |
| D023-3 | Double-clicks by the browser's count, and wider limits for taps | 3 | S | D023-1, D015-4 | Two taps 12 px apart enter a group, and a slow double-click counts when the browser counts it. |
| D023-4 | Fingers: aim and lift, reach, loupe, long press, 44 px controls | 4 | L | D023-1, D014-2, D022-8, D024-9 | On a tablet two aimed touches draw a rectangle between two chosen corners, BUG-8's cases change nothing, and no control is under 44 px. |
| D023-5 | Review mode with its layouts, for phones, tablets and a tab without the lock | 4 | L | D023-4, D011-8, D012-9, D014-7, D016-4, D017-3, D020-6, D020-7, D021-1, D022-4 | By hand on a phone and a tablet, Goal 3 is met with a file from another machine, pressing every control leaves the document version unchanged, and the limitations register lists the missing touch editing. |
| D023-6 | Touch editing on tablets: touch bar and keypad. Only after owner decision 6. | 4 | L | D023-5, D013-7, D014-4, D015-4, D022-3 | Without a keyboard a person draws a wall 12'-6 1/2" long, copies it along the red axis by a typed distance and deletes one. |
| D023-7 | Pen: palm, eraser end, side button, fingers for the view. Only after owner decision 6. | 4 | L | D023-6 | A recorded palm beside a pen adds nothing, and the eraser end erases and gives the tool back. |

D032 builds on D023-5 alone.

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | What does two-finger scroll do before the user chooses? | Zoom, as today. Orbit. | Zoom, with the notice at the first pinch. |
| 2 | May a tablet edit before the touch bar and keypad exist (part of owner decision 6)? | Yes, with a notice. No. | Yes: a tablet with a keyboard is useful. |
| 3 | On which devices are gestures recorded and releases checked by hand? | Those the owner has. A named set. | A named set: a MacBook, a Windows laptop with touch and pen, an iPad and an Android phone. |
