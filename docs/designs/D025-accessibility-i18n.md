# D025 Accessibility and languages

| | |
| --- | --- |
| Status | Proposed |
| Area | Experience |
| Phase | 3 |
| Depends on | D002, D003, D004, D009, D010, D012, D013, D014, D015, D016, D018, D020, D022, D024, D029, D034 |
| Addresses | 2026-12 review: A11Y-5, A11Y-6, A11Y-8, A11Y-11, A11Y-14, A11Y-20, A11Y-22, A11Y-24, A11Y-1 |
| Tracking issue | [#30](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/30) |

## Summary

Every control gets a name, a role and a state, and results are announced to screen readers, which read a page aloud.
The keyboard becomes a second pointer: a person steps through objects, faces, edges and corners, and tools take them as clicks.
A text outline describes the model in words, for people and agents.
Shortcuts work on any keyboard layout, and forced colors keep every state visible.
Every text comes from one catalog, so a second language is one more file.

## Problem

- **No names or announcements.** A screen reader gets "E" for Eraser and `#c96f4a` for a paint, and hears no refusal (A11Y-5).
- **Modeling needs a pointer.** By key a person can select everything or nothing, and cannot turn the view (A11Y-8).
- **Shortcuts assume Latin letters.** No tool key works on a Cyrillic or Greek layout (A11Y-6).
- **Forced colors hide state.** When the system replaces a page's colors, the active tool looks like the others and all 12 swatches are blank (A11Y-11).
- **Text is fixed.** `app.js` holds 184 distinct English strings, and until D001-6 three tools compare undo labels with them (A11Y-14).
- **Smaller faults.** Pinch zoom is forbidden (A11Y-20), sizes garble in right-to-left text (A11Y-22), and fields lack visible labels (A11Y-24).

An automatic checker found five broken rules, but not that none of 51 buttons worked by key (A11Y-1).

## Goals

1. The interface meets WCAG 2.2, level AA. The 3D view gets a best effort.
2. The sample house can be modeled, painted and saved with no pointer event.
3. Every result, refusal and lasting condition is announced once, and no pointer move is.
4. Every shortcut works on Latin and other layouts.
5. Outside the help pages, all text on screen comes from the catalog, the document or the user.

## Non-goals

- A translation workflow, right-to-left layout and a made-up test language, until a second language is chosen (D000). Help pages stay in English ([D027](D027-documentation-system.md)).
- Messages: [D009](D009-errors-recovery.md). Number grammar: [D013](D013-units-typed-input.md). Colors: [D024](D024-visual-design-rendering.md). Focus and the switch for letters: [D022](D022-interface-shell.md). Touch: [D023](D023-touch-pen-trackpad.md).
- WCAG level AAA, and our own high-contrast theme.

## Design

### What stays the same

Native buttons and fields, words beside every snap, and Tab never gets stuck.

### The target

**Decision: WCAG 2.2 AA (the web accessibility standard) around the view; for the view, a text outline and full keyboard use.**

| Requirement | Met by |
| --- | --- |
| Text can be enlarged | Zoom is allowed again. D024-9 sizes text in `rem`, and D022-3 folds the window down to 320 px. |
| Text and controls stand out | D024's contrast tests |
| Everything works by key | D022's action table; "The keyboard as a pointer" below |
| No action needs a drag | Click-move-click, as today; Shift-click instead of the marquee; row actions in the outliner (D016). |
| Controls are at least 24 by 24 px | `client/shell/ui` |
| Nothing depends on speed | No message leaves on a timer (D009). A point taken by key is remembered at once, as if rested on (D014). The outliner enters a group without a double-click. |

Not verified: the standard's wording.

### Names, roles and states

**Decision: a control's name comes from its table row, and `client/shell/ui` cannot build one without.**
A role says what kind of control it is.

| Element | A screen reader gets |
| --- | --- |
| Button of an action or tool | Title, key, summary, and "pressed" when `checked` |
| Unavailable action | Title, "unavailable" and the reason |
| Paint | The material's name ([D018](D018-materials.md)) |
| Outliner row | Its description, level and whether it is open |
| Field | A visible label. The measurements box has its read-back or error. |
| 3D view | Role `application`, "3D view", and a description: what is open, what it holds, what is selected |
| Dialog, failure screen | A heading, and focus on the first safe action |
| Notice, update prompt | An announcement; it never takes the focus |

`application` asks it to pass keys to the page (not verified with a real one).
The document's name becomes the page's main heading; D022 brings landmarks, platform key names and an Escape that restores (A11Y-24).

### Announcements

**Decision: one announcer, `client/shell/announce`, turns events into speech through a table.**
It writes to two hidden regions, one that waits and one that interrupts.

| Event | Spoken | Interrupts |
| --- | --- | --- |
| Message of level `info` or `warning` (D009) | Its text | No |
| Message of level `error`; any refusal of the user's own action | Its text | Yes |
| Commit, undo, redo ([D004](D004-command-model.md)) | The step's label, such as "Undone: Push/Pull" | No |
| Undo stops at an opening ([D034](D034-history.md)) | Its message | No |
| Tool, step or lock changed ([D014](D014-inference-guides.md)); view or scene ([D020](D020-views-scenes.md)) | The title and hint, or "Locked: X (red)"; its name | No |
| Keyboard target or selection changed | Its description, or counts | No |
| Not saved or Read-only begins or ends ([D012](D012-storage.md)) | The save state | When it begins |
| Core busy for 1 s (`activity`), or a file opening ([D008](D008-security-privacy.md)) | What runs, how to cancel, and the end | No |
| Script or agent ([D029](D029-scripting-headless.md)) | One line when its work ends; script output as a readable log | No |

- **Never while moving.** An action, Describe (proposed key D), says the tool, step, lock, target and live measurement.
- **Some rows come later:** locks with D025-9, scenes with D025-10, scripts with D029-6.
- **The newest wins** over a waiting announcement about the same thing. A repeated refusal is spoken again.

### The text outline

**Decision: one pure function describes the model as rows of code and data, for the outliner, the announcer and agents.**

```mermaid
flowchart LR
    records[Document mirror] --> outline[Outline function]
    models[Read models] --> outline
    outline --> outliner[Outliner rows, D016]
    outline --> target[Keyboard target]
    outline --> query[Query outline, D029]
    query --> agents[Agents, D031]
    target --> announcer[Announcer]
    target --> runner[Tool runner, D015]
    pointer[Pointer] --> runner
```

```ts
// core/document/outline, exported by core/api. The client runs it on its own copies;
// the query `outline` runs it in the core and answers at most 1,000 rows, like D029's lists.
interface OutlineRow {
  on: { path: Id[] } | { path: Id[]; body: Id } | EntityRef   // object; solid or open body; face, edge or corner
  says: Message                                               // a code and data in meters: never a sentence
  inside: number                                              // rows it opens to
}
interface OutlineRequest { path: Id[]; inside?: OutlineRow["on"]; from?: number; limit?: number }
```

| Row | Description |
| --- | --- |
| Object | "Post, component, 4 copies, 0.200 m by 0.200 m by 2.400 m" |
| Face | "Face, facing up, 6.000 m by 4.000 m, middle at 3.000 m, 2.000 m, 0.000 m, Oak" |
| Edge | "Edge along X (red), 6.000 m, middle at …" |

- **Position is always included.** Of the sample's 33 top-level faces, direction and size told 14 apart; the middle told all ([measured](../reviews/2026-12/measurements.md)). Not verified: curved faces.
- **Order.** Objects go by name ([D016](D016-objects.md)); faces and edges from the top down, then along the axes, so a reload keeps it.
- **The outliner gains rows** for the open definition's solids, faces and edges, behind a switch. Its filter matches descriptions, such as "up".
- **Positions** follow the drawing axes; for agents ([D031](D031-agents.md)), the definition's own.

### The keyboard as a pointer

**Decision: a tool receives a *keyboard target*, a thing chosen by key, as if it were clicked, so no tool has keyboard code.**

| Action | Proposed key | Does |
| --- | --- | --- |
| Next, Previous Target | N, Shift+N | The next thing of the same kind, in the outline's order |
| Go In, Go Out | I, U | From a face to its edges, then to its corners; and back |
| Take | Enter | A click there: on a corner, the middle of an edge, a point inside a face, or an object's lowest corner. Shift, Ctrl and Alt act as in a click |

- **What it visits.** It starts with the first kind the step's `picks` names (D015). Go In opens an object only where a point is asked for, since its faces cannot be picked from outside.
- **Enter** goes first to typed text, then to a target not yet taken, then to the tool's finish.
- **Seen too.** The target is highlighted as if hovered, and the view pans to one off screen. The outliner's focused row is also the target, so Enter on it is Take, which with Select chooses the row (D016).
- **Direction.** After a key, a resting pointer is ignored until it moves. An axis lock gives the direction and a typed length the size; a minus sign reverses it.
- **Points** can be typed (D013-8).
- **View.** Arrows turn the view 15° in Orbit and move it a tenth in Pan; in both, plus and minus zoom. Both only pause the active tool (D015).

Pushing a wall out: P, then N until "Face, facing X (red)", Enter, `3m`, Enter.

### Keyboard layouts

**Decision: a shortcut follows the letter on the key; its place counts only where the key gives no Latin letter.**
One function, `keyOf(event)`, serves D022's dispatcher and shortcut editor.

| The key press gives | It counts as |
| --- | --- |
| A letter from A to Z | That letter, as printed on French and German keyboards |
| Any other letter, or a sign made with Option on a Mac | The letter at that place on a US keyboard, from `event.code` |
| A character typed with AltGr, or part of a composed character | Text, never a shortcut |
| A digit of another script, in the measurements box | The same digit from 0 to 9, before D013 reads it |

Dead keys and typographic marks are D013's.
Not verified: real layouts.

### Forced colors

**Decision: D024's `ColorToken` gains one field, `system`, the system color that replaces it; color samples keep their own.**

| Shows | System color |
| --- | --- |
| Active tool, selected row, focus ring | `Highlight`, with `HighlightText` on it |
| Borders of controls and fields | `ButtonBorder` |
| Unavailable | `GrayText` |
| Labels over the view | `Canvas` and `CanvasText` |
| Swatches and thumbnails | Unchanged, by `forced-color-adjust: none` |

The drawn view does not change (measured in Chromium's emulation).

### One text catalog

**Decision: every text has an id in `base/messages`; a table row keeps its English, and its ids come from the row.**

```ts
// base/messages, beside D009's messages.
type TextId = string            // "action.tool.push/title" comes from the row; "info.volume" stands alone
interface TextDeclaration { id: TextId; english: Text; note?: string }   // a text of no table row; the note helps translators
interface Language { tag: string; name: string; texts: Partial<Record<TextId, Text | MessageText>> }   // later: one file each
function textOf(id: TextId, context: FormatContext, data?: Message["data"]): string   // the language shown, then English
function localeFor(language: string, browser: readonly string[]): string              // "en", ["de-DE", "en-US"] → "en-DE"
```

- **No literals.** An element accepts a text id or a value marked as the document's or the user's, never a plain string.
- **D009's small format is enough.** One text per plural form covers the 20 languages tried, from one form in Japanese to six in Arabic (measured). `other` is required, and replaces a missing form.

Three writing rules keep texts translatable:

1. A text is a whole sentence or label with at most one count. `Intl.ListFormat` joins lists.
2. A text that names another puts it after a colon, as in "Undone: Push/Pull". D009's parameters gain a type for this, `message`.
3. Names from the document are quoted and never inflected.

### Region, dates and names

**Decision: language, region and number format are three separate things.**

| | Comes from | Changes |
| --- | --- | --- |
| Language | A device preference, once there are two | Every text, and the page's `lang` |
| Region | The first language the browser lists | Dates and clock |
| Number format | D013's preference | The decimal mark |

- **Dates name the month,** since 3 December is `12/3/26` in the United States and `03/12/2026` in Britain (measured).
- **Values hold together.** A size such as `7' × 6'` is isolated as left-to-right text, and style sheets say start and end, not left and right (A11Y-22).
- **Generated names are data.** A name such as "Floor" is made in the reader's language and never translated.

### Checks

**Decision: a checker guards markup, scenarios prove use, and a person listens before a release.**

| Check | Runs |
| --- | --- |
| axe-core, which is not shipped, on every region, panel, menu and dialog, in both themes and forced colors | [D005](D005-quality-engineering.md)'s `browser` job |
| Every action and panel by name and key. What is announced, in order. | `browser` job |
| The house, without a pointer | Three engines |
| A Windows and a Mac screen reader, a high-contrast theme and a Cyrillic layout | By hand, in the release runbook (D006-5) |

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | AA for the interface, best effort for the view | Only the first can be tested. | One claim for everything. |
| 2 | A keyboard target feeds the tools' normal input | Later tools work by key. | Keys in each tool. A crosshair moved by arrows, which are locks. |
| 3 | One outline, shown in the outliner | A list everyone uses stays right. | A hidden copy for screen readers. |
| 4 | One announcer with hidden regions | One queue decides order. | Live roles on the visible messages (A11Y-5). |
| 5 | Letter first, place second | Habit follows the printed key. | Place always, as in games. |
| 6 | English stays in the table row | A row can be read alone (D000 rule 10). | Every title moved to one file. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. |
| Performance | Not measured. The outline joins D007's cases. |
| Security and privacy | Names in descriptions are text, never markup. The browser's languages are read, not sent. |
| Accessibility | This design. |
| Help and documentation | Guide pages "Model with the keyboard" and "Accessibility". |
| Tests | "Checks", and the outline in Node. |
| Kernel | None: the outline reads the read model ([D003](D003-kernel-boundary.md)). |

## Risks

| Risk | Response |
| --- | --- |
| No keyboard or screen-reader user has tried this. | D025-10's two trials. |
| Walking through thousands of faces is slow. | The outliner's filter. |
| Screen readers differ. | One announcer, tuned in the hand check. |
| Not verified: what N, I, U and D mean to SketchUp users. | They are free today and can be changed (D022-6). |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D025-1 | The checker in the gate, with a shrinking list of exceptions; page zoom allowed | 3 | S | D005-2, D006-6 | A control without a name fails the gate, and the page has no zoom limit. |
| D025-2 | Names, roles, states, visible labels and 24 px controls | 3 | M | D025-1, D018-2, D022-4 | In the browser's accessibility tree tools, paints and the view have names and states, every action runs by key, and no exception for a name remains. |
| D025-3 | Announcer and its table; Describe | 3 | M | D025-2, D004-4, D009-4, D012-5 | A scenario hears a tool, a step, a refusal, a commit and an undo in order, and 100 pointer moves add nothing. |
| D025-4 | `keyOf`, in the dispatcher and the measurements box | 3 | S | D013-6, D022-2 | On recorded key events every row of A11Y-6 acts, and French and German layouts follow the printed letter. |
| D025-5 | System colors in the token table | 3 | S | D018-2, D024-9 | In emulated forced colors a picture shows the active tool, the selected row, the focus and every swatch. |
| D025-6 | Every interface text in the catalog; the type rule and the text test | 3 | L | D009-2, D015-3, D022-5 | A plain string given to an element fails the type check, and a second count or a missing `other` fails the test. |
| D025-7 | Region, dates, isolated values, start and end in style sheets, names from actions | 3 | M | D016-1, D024-9, D025-6 | A German browser shows "3 Dec 2026, 14:05", and on a page set right-to-left sizes read in order. |
| D025-8 | Text outline: function, query, and outliner rows for solids, faces and edges | 3 | L | D016-5, D018-3, D025-6, D029-1 | In the sample no two faces or edges of a definition share a description, and Node gives the same rows. |
| D025-9 | Keyboard target in every tool; Orbit and Pan by key | 3 | L | D013-8, D014-4, D015-4, D020-4, D025-3, D025-8 | By keys alone a test pushes a wall by a typed length, moves a post, cuts one solid with another, orbits in mid-line, and hears a lock. |
| D025-10 | The house without a pointer, the hand checks, two trials, and the accessibility page | 3 | M | D006-5, D018-5, D020-7, D025-4, D025-5, D025-7, D025-9, D027-5 | The scenario passes in three engines, a scene shown is announced, each hand check names its version, and every known gap is a limitation entry. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Which level is promised? | AA for the interface, best effort for the view. No promise. | The first. |
| 2 | Which screen readers are checked by hand? | NVDA on Windows and VoiceOver on a Mac. VoiceOver only. | Both. |
