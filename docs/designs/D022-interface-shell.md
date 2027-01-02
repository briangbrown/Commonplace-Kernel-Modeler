# D022 Interface shell: actions, layout, panels, menus and settings

| | |
| --- | --- |
| Status | Proposed |
| Area | Experience |
| Phase | 3 |
| Depends on | D002, D004, D006, D009, D010, D012, D013, D034 |
| Addresses | 2026-12 review: A11Y-4, DOCS-5, A11Y-7, A11Y-17, VIS-19, A11Y-21, API-10, DOCS-9, UX-10, UX-17, UX-19, A11Y-24 |
| Tracking issue | [#27](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/27) |

## Summary

Everything a user can do becomes a declared action, run by keys, menus, buttons and fields.
Menus, a command palette, a context menu and a shortcut editor are built from one table.
The window's regions fold when space is short, so no message or action is hidden at any width or zoom.
Panels are declared in a table, and sizes, positions and radii can be edited in the info panel.
The interface keeps using the browser's own elements, through a small module.

## Problem

- **Narrow windows hide what matters.** At 760 px or less, as in a 1360 px window at 200 percent zoom, refusals, paint, entity info and group actions are gone (A11Y-4).
- **Text is cut.** The top bar needs 1,236 px and scrolls with no cue (VIS-19). Hints lose their end, which holds the least obvious part (A11Y-21, DOCS-5).
- **Actions are registered in five places, none complete.** Changing units and renaming are unnamed handlers (API-10), and eight bindings are documented nowhere (DOCS-9).
- **Focus is lost.** Any button click moves it to the canvas, and `updatePanel` rebuilds the group list under it (A11Y-7).
- **Gaps.** Letter shortcuts cannot be turned off (A11Y-17), a right-click without a drag does nothing (UX-10), and the info panel cannot be edited (UX-19).

## Goals

1. Every control, and every key a tool does not handle itself, runs a row of the action table.
2. From 320 CSS px wide upward, every action and message can be reached and read without hover or sideways scrolling.
3. Keyboard focus stays after a key press, and returns to the viewport after a pointer click.
4. Any shortcut can be changed or turned off.
5. A new panel, action or preference is one table row.

## Non-goals

- Colors, icons and styles: [D024](D024-visual-design-rendering.md). Names, announcements and keyboard layouts (A11Y-6): [D025](D025-accessibility-i18n.md).
- The instructor, the shortcut sheet and help: [D026](D026-help-onboarding.md). Message text: [D009](D009-errors-recovery.md).
- Touch layouts and review mode: [D023](D023-touch-pen-trackpad.md). Tools and their table: [D015](D015-modeling-tools.md). Clipboard, outliner and tags: [D016](D016-objects.md).
- Floating panels, custom toolbars, several windows.

## Design

### What stays the same

The window keeps its arrangement, and every default key its meaning.

### Actions

**Decision: one action table declares everything a user can invoke, and no button or key has a handler of its own.**

```mermaid
flowchart LR
    key[Key] --> dispatcher[Dispatcher]
    menu[Menus and context menu] --> dispatcher
    palette[Command palette] --> dispatcher
    control[Buttons and fields] --> dispatcher
    dispatcher --> action[Row of the action table]
    action -->|commands| core[Core]
    action -->|changes| session[Session and preference stores]
    core -->|result| presenter[Presenter, D009]
```

```ts
// client/shell/actions: loads in Node. D027-11 generates the action page from it.
interface ActionDeclaration<A = void> {
  id: string                 // "file.save", "tool.push", "view.top". Never renamed, never reused.
  title: string              // "Push/Pull"
  summary: string            // one sentence: its tooltip and its line in the palette
  also?: string[]            // other words people search for: "extrude"
  args?: Schema<A>           // base/schema (D002): a value that a field or swatch supplies
  menu?: { menu: MenuId; section: string; order: number }     // required, unless the row has args
  context?: ("face" | "edge" | "instance" | "object" | "none")[]   // offered on a right-click on these
  keys?: string[]            // defaults: "P", "Mod+Shift+Z". Mod is Command on a Mac and Ctrl elsewhere
  icon?: string              // D024
  flag?: string              // D006
  review?: true              // from D023-5: also offered in review mode
  unavailable?(state: ShellState): Message | null   // why it cannot run now, as a D009 code
  checked?(state: ShellState): boolean              // the active tool, an open panel
  run(services: ShellServices, args: A): Promise<Result<unknown>>
}
// ShellState: read-only session, preferences, document mirror and history (D002, D004).
// ShellServices: the core, the three stores and the presenter.
```

| Rows | Come from | Example |
| --- | --- | --- |
| Tools | D015's tool table | `tool.push` |
| Panels | The panel table below | `panel.outliner` |
| Exports | D028's format table | `export.step` |
| Everything else | The design that owns the feature | `edit.undo` |

- D002-10 moves today's 24 `commands` into the table, under ids of this form. D022-2 adds the rest, before any shortcut is stored.
- **Unavailable actions stay visible with their reason.** Their keys show it on the status line.
- **Not actions:** pointer gestures, held modifiers, axis-lock arrows (D015, [D014](D014-inference-guides.md)) and typed values ([D013](D013-units-typed-input.md)).

### Regions

**Decision: the window has nine regions, and what does not fit folds into a labeled button, never out of sight.**

```text
┌ Menus │ Name · Saved │ Undo Redo │ View │ Search │ Panels ┐  top bar
├───────┬─────────────────────────────────────────┬─────────┤
│ Tools │ notice bar                              │ Panels  │
│       │ path bar                                │         │
│       │               viewport                  │         │
│       │ status line                             │         │
├───────┴─────────────────────────────────────────┴─────────┤
│ Hint                              Measurements │ Units    │  bottom bar
└───────────────────────────────────────────────────────────┘
```

| Region | Holds | When space is short |
| --- | --- | --- |
| Top bar | Menus, document name, save state, Undo, Redo, views, Search, Panels | Menus fold into one Menu button, then views and Redo join it. Undo and the save state's words stay. |
| Notice bar | D009's notices, over the viewport | It wraps. The two most severe show, and a button opens the rest. |
| Path bar | The edit context (D016), the scene in use (D020) | Middle steps fold. |
| Tool palette | D015's tools | The rest moves to "More tools" at its end. |
| Viewport | The 3D view | Below 480 px wide, the panel dock becomes a drawer. |
| Status line | The last action's result, over the viewport | It wraps. |
| Panel dock | Panels | A drawer, opened by Panels and closed by Escape. |
| Bottom bar | Lock and axes indicator (D014), hint, measurements box and its read-back (D013), units | The hint wraps, then takes a row of its own. |
| Screens | [D012](D012-storage.md)'s library, [D034](D034-history.md)'s History | Never over the top bar or a message. |

- **One function decides** what folds, from the window's and contents' widths, so Node tests cover every size.
- **A message never resizes the viewport, and only a dialog may cover one.** The status line lies over the view and lets clicks through. D009's longest message, 200 characters, needs about 1,160 px ([measured](../reviews/2026-12/measurements.md)): two or three lines in a 680 px window.
- **A hint holds the next step, in at most 80 characters of English.** Today they reach 187. The rest moves to D026's instructor; until that lands, a More button beside the hint shows it.
- **A row of D015's tool table can name the panel it needs.** Choosing Paint opens the materials panel (DOCS-5).
- The regions are `header`, `nav`, `main`, `aside` and `footer` elements (A11Y-24).

### Menus, palette and context menu

**Decision: eight menus with names SketchUp users know, a command palette and a context menu, all built from the table.**

| Menu | Holds |
| --- | --- |
| File | New, Open, Import, Save, Export, the document library, restore |
| Edit | Undo, clipboard, delete, select, group and component actions |
| View | Display styles, hide, isolate, guides |
| Camera | Standard views, projection, fit, orbit, pan |
| Draw, Tools | The tools of D015 |
| Window | Panels, Settings |
| Help | D026 |

Assumption: SketchUp uses these names.

- **Command palette.** `Mod+K` or Search opens it. It searches titles, summaries and `also`, and shows each action's key, or why it cannot run.
- **Context menu.** A right press that moves less than 6 px opens it on release, so a right drag still orbits. It first selects what is under the pointer. Shift+F10 opens it at the selection. Long press is D023's.

### Keys, focus and Escape

**Decision: one dispatcher offers each key to these owners in order until one takes it.**

1. The open menu, palette or dialog.
2. A text field: everything except `Mod` keys that do not edit text, such as Save.
3. The focused control: Enter, Space, arrows, and letters in a list.
4. The tool's step in progress and the measurements box (D013, D015).
5. The action table.

Focus follows four rules, which replace [D001](D001-stabilization.md)'s interim ones.

- After a click or choice made by pointer, focus returns to the viewport. After one made by key it stays. A click made by key has `event.detail` 0 (measured).
- An overlay returns focus to where it was opened from, or to the viewport if a pointer opened it.
- Lists change in place. If a focused row goes, its neighbor takes the focus.
- Each bar is one Tab stop with arrow keys inside. F6 moves between regions, and the viewport shows its focus.

Escape closes an overlay first, then follows D015's order (UX-23).

**Shortcut editor.** Settings lists every action with its keys, to change, add, remove or reset.
One switch turns off all single letters and `?`.
A key already in use moves only after the editor asks, in place.
Letters still act outside text fields and lists (A11Y-17).
A Mac shows Command, not Ctrl (DOCS-9).

### Panels

**Decision: a panel is a table row that draws itself into a given element and follows the stores.**

```ts
interface PanelDeclaration {
  id: string; title: string; summary: string; icon: string
  order: number
  openAtFirst: boolean
  mount(host: HTMLElement, services: ShellServices): () => void   // draws and subscribes; returns "unmount"
}
```

This design fills two panels: Info, about the selection, and History, D034's list: each step with its time, name and maker, and those set aside. A click goes there.
Outliner and Tags are D016's, Materials [D018](D018-materials.md)'s, Scenes [D020](D020-views-scenes.md)'s and the instructor D026's.
Until then, today's paint swatches and group list fill Materials and Outliner.
Open panels, their order and the dock's width are device preferences.

**Editable values.** A value that can change is a field, and each field runs an action with arguments.

| Field | Shown for | Command (D004) |
| --- | --- | --- |
| Name | One instance | `rename` |
| Width, depth, height | One instance, along its own axes, from its lower corner | `transform` |
| Position | One instance: the lower corner of its box, in the edit context | `transform` |
| Radius | A free circle | `transform`, in its plane |
| Radius | The rim of a round wall or hole | `push` on that wall |

Fields read D013's grammar.
Enter or leaving a field commits, Escape restores the old value (A11Y-24), and a refusal keeps the typed text.
An edit stays bound to the thing it started on.
Measured in Node: both radius routes gave the exact radius, one on two discs, the other on a cylinder and a round hole.
Arcs, and rims between two round walls, stay read-only.
Until [D019](D019-annotations-quantities.md) corrects the totals, a figure without groups says so (UX-19).

### Document name, save state and dialogs

**Decision: the document's name and D012's save state stand together in the top bar at every width.**
The name is edited in place, and the state opens the actions D012 lists.
Connected agents ([D031](D031-agents.md)) show there too.

**Decision: a dialog is the browser's own modal `<dialog>`, one at a time, only for a choice that cannot wait or for Settings.**

### Settings

**Decision: settings follow D000's three kinds of state, and Settings shows the first two apart.**

| Kind | Examples | Where the user finds it |
| --- | --- | --- |
| Document setting | Units, precision, site | Settings, "This document", also from the units button. Changed by `setSetting`, so Undo reverses it. |
| Device preference | Theme, shortcuts, panel arrangement, number format, units for new documents | Settings, "This browser" |
| Session state | Active tool, selection, current paint, camera | Beside its use, never in Settings |

```ts
interface PreferenceDeclaration<V> {
  id: string                 // "theme", "shortcuts". Never renamed.
  title: string; summary: string
  section: string            // the heading it stands under in Settings
  schema: Schema<V>
  fallback: V
}
// localStorage "plumbline.prefs", today's key: one JSON object, a value per id.
// An unknown id is kept. A value that fails its schema falls back alone.
type Shortcuts = Record<string, string[]>   // only what the user changed, by action id; [] turns an action's keys off
```

Preferences stay in `localStorage`: the theme is needed before the first drawing, and D012's database answers later.
Today's `units` value becomes the default for new documents (D010).
A key the user chose wins over a default that a later release adds.

### How the interface is built

**Decision: the browser's own elements, through one small module of plain functions; no interface library and no custom elements.**

The module, `client/shell/ui`, makes elements, updates lists by key, and holds the shared menu, dialog and field.

Measured for this design ([measurements](../reviews/2026-12/measurements.md)) in Chromium: one panel with a text field and 2,000 rows, built three ways.

| | Own module | lit-html 3.3.3 | Preact 11.3.0 |
| --- | --- | --- | --- |
| Compressed size, panel included | 0.8 kB | 4.4 kB | 5.0 kB |
| First drawing; one row selected | 15 ms; 1 ms | 20 ms; 0.7 ms | 16 ms; 1.3 ms |
| Focus and half-typed text kept | Yes | Yes | Yes |
| Runs when the browser blocks every text-to-markup call ([D008](D008-security-privacy.md)) | Yes | No | Yes |

Speed and focus do not decide it.
Our module leaves no library to follow, and D006 admits one only when the browser cannot do the job.
Custom elements add nothing needed here, and Node, which must be able to import every module (D002), lacks their base class (measured).

The trial was small, so D022-1 repeats it on today's info panel and group list.
If the module needs more than 400 lines, Preact is adopted, a new record replaces ADR-0005's second rule, and panels keep the `mount` interface.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | One action table; tools, panels and exports add rows | One list serves menus, keys, palette, help and tests (API-10). | A list per place, as today. Merging it with commands, which never read the session (D000). |
| 2 | A module of our own. Keeps the second rule of [ADR-0005](../decisions/0005-plain-javascript-modules-no-interface-framework.md). | No library to follow. | lit-html, Preact, custom elements. |
| 3 | Fold by what fits | Zoom, dock and language change the space. | Fixed breakpoints. Sideways scrolling. |
| 4 | The status line lies over the viewport | Full width, and the view never jumps. | The bottom bar, where it is cut or makes the bar grow. |
| 5 | Eight familiar menus | D000 rule 3. | One menu button always. |
| 6 | Letters act outside text fields, and can be changed or turned off | Habit; the editor and switch meet WCAG 2.1.4. | Only while the viewport has focus. |
| 7 | An unavailable action shows its reason, except in review mode (D023) | People learn what to select first. | Hiding it, as group buttons do today. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. Preferences never enter a file. |
| Performance | Panels redraw what changed, on the next frame; slow values wait for idle time (D007-8). Not verified: lists of 20,000 rows. |
| Security and privacy | Elements are built from text, not markup. |
| Accessibility | Landmarks, tab stops and focus rules, for D025 to build on. |
| Help and documentation | D027-11 generates the action page. The guide gains "Find any command" and "Change a shortcut", and the [glossary](../glossary.md) panel dock, status line and command palette. |
| Tests | Every action by key and by palette. Layout at 1360 × 860, 1024 × 700, 680 × 430 and 320 × 256. |
| Kernel | `transformEntities` and `offset` (push), through existing commands: experimental, stable by 2027-Q2. Largest case verified for a radius: one round shape, such as a hole through a slab (this design). Without them the radius is read-only. |

## Risks

| Risk | Response |
| --- | --- |
| A browser keeps a key for itself. Not verified: `Mod+K`, F6 and Shift+F10 in any browser. | New gets no default key. The hand check of D006-5 presses each default, and the editor can change it. |
| Not verified: dialogs, popovers and focus outside Chromium. | D022-1 runs in D005's three engines. |
| Phase 3 designs need regions and panels early. | D022-1 to D022-4 come first. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D022-1 | `client/shell/ui`; today's info panel and group list rebuilt on it | 3 | M | D002-10, D009-4, D005-8 | Over 100 edits a focused row and half-typed text survive in three engines, and the 400-line test decides on Preact. |
| D022-2 | The full action table, the dispatcher, focus rules and platform key names | 3 | L | D022-1, D004-8, D006-7 | Every key handled today, except those listed as not actions, runs a row, two rows with one key fail the build, and A11Y-7's four cases pass. |
| D022-3 | Regions, menus, folding, status line, short hints, name and save state | 3 | L | D022-2, D012-5, D012-7, D034-3 | At the four test sizes no bar scrolls sideways, each action is reachable, and D009's longest message is readable. |
| D022-4 | Panel table, dock and drawer, with the History panel | 3 | M | D022-3, D004-4, D034-3 | At 680 × 430 a user renames a group, paints a face and reads a refusal (A11Y-4). |
| D022-5 | Preference table and Settings; `plumbline.prefs` carried over | 3 | M | D022-3, D013-4, D013-5 | Undo reverses a unit change, a damaged value falls back alone, and today's theme survives. |
| D022-6 | Shortcut editor and the switch for letters | 3 | M | D022-5 | With letters off no letter acts, and a changed key survives a reload and shows in menus and tooltips. |
| D022-7 | Command palette | 3 | M | D022-3 | Every action without arguments is found by title, and "extrude" finds Push/Pull. |
| D022-8 | Context menu | 3 | M | D022-3 | A right-click offers the actions for a face, an edge and a group, and a right drag still orbits. |
| D022-9 | Editable name, size, position and radius | 3 | M | D022-4, D004-6, D010-9, D009-1, D013-2 | Each field changes the model exactly, Escape restores it, and a partial total says so. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Which menus? | File, Edit, View, Camera, Draw, Tools, Window, Help. Fewer: File, Edit, View, Help. | All eight, once checked against current SketchUp. |
| 2 | Which panels are open at first? | Info only. Info, Outliner and Materials, as today. | As today, below the instructor ([D026](D026-help-onboarding.md)), until people have used the dock. |
