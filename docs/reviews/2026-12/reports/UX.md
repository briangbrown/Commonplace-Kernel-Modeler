# UX: Ease of use and interaction design

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

## Summary

The drawing core feels right: single-letter keys, click-move-click or drag, colored axis inference, live previews and typed distances all work. What surrounds the core is weak. Work lives in one unnamed browser slot that ordinary actions overwrite without warning. The standard notation `12'-6"` is rejected. Push/Pull and Offset on a grouped face answer "Click a face", which is what the user just did. A length typed after leaving a group can change a different object. There is no clipboard, context menu, in-app help, layer or parallel view. On touch there is no way to type a size, copy or lock an axis, and a two-finger orbit commits the active tool. Messages share one line that truncates, goes stale, and disappears below 760 px. Most fixes are small; files, touch and help need design.

## Strengths

- **Familiar shortcuts**, shown on each palette button: Space, L, R, C, A, P, M, Q, S, F, E, B, T, O, H, Z, G (`app.js:2327`, `2374-2376`).
- **Click-move-click and press-drag-release both work**, also with synthetic touch for rectangle, push, line, move and scale.
- **A middle-button orbit does not interrupt drawing**: the line start point survives it.
- **Push/Pull, Move and Rotate accept a corrected value after the fact** as one undo step, as long as the user stays in the same group (see UX-24).
- **Group editing is clearly signaled**: the rest fades, a "Done (Esc)" bar appears, and the outline says "(editing)".
- **Refusals leave the model intact.** A push through the far side left the solid at 640 ft³ and said why.
- **Most refusals written by the app name the cause**, and often the remedy (table under UX-8).
- **New and Open are undoable** within the session (`app.js:583-589`).

## Findings

### UX-1: Ordinary actions silently destroy the only copy of the user's work

Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:2599-2609`, `2734-2763`. Every row below was reproduced twice in Chromium, by independent scripts, except `?empty`, which was run once in verification.

| Action | Result |
|---|---|
| Click New, then reload | No dialog; the model is gone, Undo is disabled, and the status reads "Restored your last model." over an empty model |
| Open a link ending `?sample`, then the plain address | The saved 640 ft³ model has been replaced by the sample |
| Open a link ending `?empty`, then the plain address | The saved model has been replaced by an empty one |
| Two tabs; close the idle one | The active tab's newer lines are overwritten by the idle tab's older state |
| The stored model cannot be read | The sample appears with no message, then overwrites the stored model |
| Storage is full | Saving stops; only a console warning, nothing on screen |

Detail: Autosave has one `localStorage` slot and no history, and it writes whenever a page is left or hidden, whether or not anything changed.

Recommendation: Keep several named documents with recovery snapshots, detect a second tab, and show save state and failures. Until then, do not autosave under `?sample` and `?empty`, and copy an unreadable save aside.

### UX-2: Nobody can tell where the work lives or whether it is saved

Severity: high · Kind: gap · Verified: yes

Evidence: `app.js:2408`, `2611-2619`; two saves in a row both suggested `model.plumbline.json`. The page title never changes, and the code has no drop handler and no Ctrl+O binding.

Detail: There is no document name, unsaved mark, recent list or Save As. The interface mentions autosave only through "Restored your last model." after a reload. "Saved model.plumbline.json." appears as soon as the download is triggered, so it does not prove that a file was written.

Recommendation: Put an editable document name and a save state in the top bar, and name every export from it. Write back to the same file where the browser allows.

### UX-3: Touch users cannot type a size, copy, or lock an axis

Severity: high · Kind: gap · Verified: yes

Evidence: `index.html:185` (the measurements box is a `div`); `app.js:2335-2377` (keys are its only input). Tapping the box left focus on the page body.

| Capability | Touch equivalent today |
|---|---|
| Draw, push, move, rotate, scale, arc, tape, paint, erase | Yes; the first seven were exercised with synthetic touch |
| Aim before the first point | None: the first point is placed where the finger lands |
| Aim before the second point | By dragging |
| Orbit and zoom | Two fingers, but this ends the tool step (UX-4) |
| Pan | Pan tool only |
| Typed sizes, copy, array, axis lock, Shift-add, Escape | None |

Detail: The gaps apply to a tablet or phone without a hardware keyboard. Exact sizes are the product's core promise, so touch today is a viewer with rough sketching.

Recommendation: Make the measurements box a real input with an on-screen keypad for feet, inches and fractions. Add a contextual bar for Copy, axis lock, Add, Cancel and Delete.

### UX-4: Starting a two-finger orbit commits the active tool

Severity: high · Kind: bug · Verified: yes

Evidence: `app.js:2280` runs `tool.click` on pointer down; `2258-2267` cancels only when the second finger lands. Synthetic pinches, with 30 ms and with 0 ms between the fingers.

Detail: A pinch in mid-line added an edge and ended the chain. A pinch in mid-rectangle created the rectangle, and one with Paint active painted the face. The result is the same when both fingers land together, because the browser reports them one after the other. So the view cannot be turned while a shape is half drawn.

Recommendation: Commit touch input on release, and let a two-finger gesture suspend the tool instead of cancelling it.

### UX-5: `12'-6"` and other everyday lengths are rejected, and one form is misread

Severity: high · Kind: bug · Verified: yes

Evidence: `app.js:37-55`, `1659-1666`, `2328-2333`; 25 strings passed to the parser, three also typed into tools.

| Accepted | Rejected |
|---|---|
| `12'6"`, `5' 3 1/2"`, `5'3`, `1.5'`, `6 1/2`, `1/2`, `12ft`, `6 in`, `2.4m`, `300mm` | `12'-6"`, `12'-6 1/2"`, `6-1/2"`, `10'+6"`, `12 ft 6 in`, `12ft 6in`, `12’6”` (curly quotes), `2,4m`, `3m 20cm`, `8'x10'` |

Detail: The brief itself writes a radius as `1'-6"`. The error, "“12'-6"” is not a value this tool can use right now.", blames the moment rather than the format, and the typed text is discarded. In the Rectangle tool `2,4m` is not rejected: it silently drew a 2" by 4 m rectangle, because the comma separates two sizes.

Recommendation: Extend the parser to the rejected forms and settle how decimal commas and size pairs coexist. On failure keep the text, mark the box, and show an example valid for the tool and units.

### UX-6: Tools deny that a grouped face is a face

Severity: high · Kind: bug · Verified: yes

Evidence: `app.js:1811`, `1882`. Clicking the sample's roof with Push/Pull and with Offset, by mouse.

Detail: The answers are "Click a face to push or pull." and "Click a face to offset." Neither says that the face is inside a group or how to enter it. Five of the sample's six object types are groups, so a newcomer's first push probably fails this way. The app also creates groups itself (copies of loose geometry, Follow Me results), so users meet this without pressing G.

Recommendation: Say "This face is in the group “Roof”. Double-click the group to edit it.", with a button that enters it.

### UX-7: Holding Ctrl to copy can produce a move

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:2344`, `2347`, `1963`, `2045`; no code checks for repeated key events. Four Ctrl key-downs, a release, then the second click: the original moved and no copy was made. One tap copied correctly.

Detail: Copy is a toggle, and keyboard auto-repeat toggles it again. Keeping Ctrl down through the final click still copies (`app.js:1961`), so only a hold released early is a gamble. The repeats came from the test driver. The result is visible and one undo reverses it.

Recommendation: Ignore repeated key events and show a persistent copy badge at the cursor.

### UX-8: Messages truncate, go stale, drop their units, or never appear

Severity: high · Kind: bug · Verified: yes

Evidence: `index.html:98-110`; `app.js:155`, `1377-1393`, `2621`; texts collected by triggering each case.

| Message | What happened | What to do | Judgment |
|---|---|---|---|
| "Frame inset of 1.524 would make the face cross itself. The most this face allows is about 1.2192." | Partly | Yes, in unlabeled meters | Bad: 5' and 4' were meant |
| "“4” is not a value this tool can use right now." | No | No | Bad |
| "Select faces or edges to group first." (group selected, G pressed) | Wrong | No | Bad: nesting is unsupported; say that |
| "Click a face to push or pull." (on a grouped face) | Wrong | No | Bad (UX-6) |
| "That face is no longer there." | Internal wording | No | Weak; seen after leaving a group and typing a value |
| "Something went wrong: …" with raw exception text | No | No | Bad, but only reached by misusing operations from a script |
| "That file is not valid JSON." | Developer wording; the code also uses it for some damaged Plumbline files | No | Weak |
| "The file could not be read: A mesh needs vertices, halfEdges and faces arrays." | Kernel wording | No | Weak |
| "Too far: that push would remove the whole solid." | Yes | Implied | Good |
| "The two solids do not overlap, so their intersection is empty. The model was left unchanged." | Yes | Yes | Good |
| "Explode unites the group with the model, and the model must be closed solids for that. Group or erase its loose faces first." | Yes | Yes | Good, but too long for the line |
| Failed autosave; unreadable autosave | Nothing shown | - | Silent (UX-1) |

Detail: One line at the bottom carries results, notes and errors, limited to 46% of the width. Changing tools does not clear it: "Too far: …" was still red after switching to Select. Below 760 px it is hidden, so every error is silent there. Kernel text is passed through unchanged, so a feet-and-inches user reads meters without a unit.

Recommendation: Show errors near the cursor or as a dismissible notice at every width, and clear them on the next action. The kernel returns a `code` and `kind` with each refusal, which the app drops; map them to app text with formatted lengths.

### UX-9: Subtract deletes the second group when nothing overlaps, and says nothing

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:553-568`. With the sample's Roof and Porch deck selected, Subtract took the groups from 8 to 7 with an empty status line. The kernel's result was `ok` with no notice and no face created or removed.

Detail: The app removes the cutter whether or not it cut anything, so an object vanishes without explanation. One undo restores it. Which group is kept depends on selection order, which the panel neither shows nor lets the user swap; only a tooltip explains it.

Recommendation: Refuse a cut that changes nothing, name the groups in the action ("Cut Porch deck out of Roof"), and preview the result.

### UX-10: No clipboard, duplicate or context menu

Severity: medium · Kind: gap · Verified: yes

Evidence: `app.js:2254` suppresses the context menu; `2339-2345` handles only Ctrl+Z, Y, S and A. Ctrl+C then Ctrl+V on a group left the count at 8.

Detail: The only way to copy is the Ctrl or Option modifier inside Move and Rotate, which their hint lines mention. A right-click without a drag does nothing. Edit, Make unique and Explode are in the side panel only, and that panel is absent below 760 px.

Recommendation: Add cut, copy, paste, paste in place and duplicate. Add a context menu on a right-click without drag and on long press.

### UX-11: There is no help inside the application

Severity: high · Kind: gap · Verified: yes

Evidence: the page has no links, and `?` and F1 are not handled. Hint widths are under Measurements.

Detail: The only teaching is one hint line per tool, and it is the first thing cut; any status message shortens it further. Tool tooltips give only a name and key. First run shows a finished building with no suggestion of a first action.

| Only in the README | In a hint, if it is not cut | In neither |
|---|---|---|
| Accepted length formats; what a bare number means; which arrow is which axis; Shift holds the current axis | Copy modifier; `5x` and `/5`; double-click to repeat a push; typed values; group entry; right-drag orbit and wheel zoom (only while Orbit or Pan is active) | Resting on a point to remember it; Ctrl+A; Shift+Ctrl+Z |

Recommendation: Add a `?` shortcut sheet, richer tooltips, a short dismissible first-run guide built around the sample, and a help panel that follows the active tool. Generate all of them from one source.

### UX-12: Backspace while correcting a number deletes geometry

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:2350`, `2372`. With a face selected, typing `5`, Backspace, Backspace erased the face and opened the solid (volume 640 to 0 ft³) with an empty status line.

Detail: Backspace edits the box until it is empty, then deletes the selection. One extra press, common when correcting, changes the model.

Recommendation: Once typing has begun, swallow Backspace until another action occurs. Confirm deletions in the status ("Deleted 1 face").

### UX-13: A stray digit or a focused menu turns shortcuts into something else

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:2337`, `2349-2353`, `2459`. Typing `4` then `p` gave a box reading `4p` with Select still active; with the Units menu focused, `m` changed the units to meters.

Detail: Once a digit is typed, every letter goes into the measurements box, even with Select active, which uses no measurements. Tool keys then appear dead until Escape or Enter. The stray text also survives choosing a tool from the palette: `4p` was still in the box with Line active. That a menu closed without a change keeps focus was read from the code, not tested.

Recommendation: Accept only characters that can form a value, clear the box on a tool change, and ignore digits for tools without a measurement. Return focus to the model whenever a menu closes.

### UX-14: Shapes cannot be corrected by typing after they are drawn

Severity: medium · Kind: gap · Verified: yes

Evidence: the `value()` methods at `app.js:1659`, `1704`, `1761`, `1897`, `2138`. Typed after the shape existed: refused for Rectangle, Circle, Arc, Offset and Scale; accepted for Push/Pull, Move and Rotate.

Detail: For Line the value goes to the next segment. The refusal does not explain that sizes must be typed before the second click. Scale also refuses a length such as `10'`.

Recommendation: Extend the replace-last mechanism to every sized tool, after fixing UX-24. Accept a target length in Scale.

### UX-15: Undo holds as few as 24 actions

Severity: medium · Kind: fact · Verified: yes

Evidence: `app.js:198-207` limits kernel steps per model to 48, as well as actions. Forty offsets left 24 undo entries; 60 lines left 48.

Detail: An offset can cost two kernel steps, so the README's "48 steps" is a maximum. Nothing says when old entries are dropped. New is itself one entry, so its safety net expires after further work, and always at reload.

Recommendation: Count user actions, raise the limit substantially, and show a named history list.

### UX-16: Axis lock claims to act where it does nothing

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:1476`, `1782`, `1994` pass `noLock`; `2363-2370` always reports "Locked to the … axis". Pressing Up during a rectangle reported a blue lock while the rectangle stayed on the ground.

Detail: If the arrow set the drawing plane, it would allow a vertical rectangle in open space; today that needs a face or an off-plane point to snap to. Changing tools clears the lock but leaves the message.

Recommendation: Make the arrows choose the plane for Rectangle and Circle, and report nothing where a lock has no effect. Show an active lock as a persistent indicator.

### UX-17: Phone and small-tablet layouts hide needed controls without a cue

Severity: medium · Kind: gap · Verified: yes

Evidence: `index.html:106-110`; bounding boxes at five sizes, re-measured at 390x844.

| Viewport | Model area | Top controls in view | Lost |
|---|---|---|---|
| 1360x860 | 1032 wide | 17 of 17 | End of the Select hint |
| 1024x768 | 696x696 | 15 of 17 | Units and theme; hints cut |
| 768x1024 | 440x952 | 10 of 17 | Fit, four views, units, theme; panels take 43% of the width |
| 844x390 | 516x318 | 11 of 17 | Three views, Fit, units, theme; the palette scrolls |
| 390x844 | 298x772 | 4 of 17 | Undo and all views; no side panel, so no paint colors, group actions or entity info; no status or errors |

Detail: The top bar scrolls sideways with no visible cue.

Recommendation: Decide which sizes are supported for editing. For those, use a collapsible panel or bottom sheet, keep Undo visible, and move view and export commands into menus.

### UX-18: Top, Front and side views are perspective only

Severity: medium · Kind: gap · Verified: yes

Evidence: `app.js:782`, `1215-1216`. In Top view of the sample the ridge is drawn visibly longer than the eaves of the same roof.

Detail: Equal lengths differ and vertical walls splay. There is no bottom view, hide, X-ray or saved view, so working inside the sample means moving or deleting its roof.

Recommendation: Add a parallel projection, used by default for the straight-on views. Add hide or isolate for groups.

### UX-19: The info panel misreports the model and cannot be edited

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:2551-2561`. With nothing selected, the sample's panel reads "Model", 174.38 ft³ and 16' × 12' × 8'.

Detail: Those figures cover the ungrouped walls only; the roof group alone is 18' × 14' and 630 ft³. All dimensions are read-only, and nothing gives total floor area, position, height above ground or layers. Lengths are rounded to 1/16" with no sign that they are approximate (1/64" displays as `0"`).

Recommendation: Report whole-model totals, label partial ones, and mark rounded values. Make group size, position and circle radius editable.

### UX-20: The Groups list looks like an outliner but is not

Severity: medium · Kind: gap · Verified: yes

Evidence: `app.js:2467`, `2576-2590`. Double-clicking a row did not enter the group; typing a new name and pressing Escape renamed it.

Detail: The code intends double-click to edit, but the first click rebuilds the list and replaces the row. Four rows read "Post" with no way to tell copies apart, and hovering highlights nothing in the model. Rows cannot be hidden, locked or reordered. Nested groups are refused, so a window cannot sit inside a wall assembly.

Recommendation: Fix double-click and Escape now. Design a real outliner with hierarchy, visibility and lock alongside nesting and tags.

### UX-21: Some commands do less than they say

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:511-522`, `2657-2662`; `index.html:126`. With two groups, no loose geometry and nothing selected, the flat PDF was byte-identical to the PDF of the first group alone.

Detail: With faces and a group selected together, G groups only the faces and says nothing about the group. The Flat PDF tooltip promises "the whole model" but the export uses only loose geometry, or only the first group. Painting one post repaints every copy, which suits shared definitions but is not announced.

Recommendation: Report what was left out or shared ("Painted 4 copies"), and make exports match their label.

### UX-22: Targets are not highlighted before a click

Severity: low · Kind: gap · Verified: yes

Evidence: `app.js:1511-1523`, `2181-2198`; `setHover` is called only by Push/Pull, Offset, Follow Me and Paint.

Detail: Select, Eraser, Move and Rotate do not show which edge, face or group a click will take. Eraser is the costly case: a near miss of an edge removes the face, or a whole group.

Recommendation: Highlight the exact target in every tool that acts on one, in a warning color for Eraser.

### UX-23: Small expectations that break the rhythm

Severity: low · Kind: gap · Verified: partly

Evidence: `app.js:1533`, `2353-2361`, `249`, `2150-2170`; each was seen once in the first review, and the code agrees.

Detail: Small interruptions:

- One click outside a group does not leave it; a double-click or Escape is required.
- Escape with Line active and idle inside a group leaves the group and keeps Line.
- Undo in the middle of a line chain ends the chain rather than stepping back one point.
- Follow Me without a path stays active and repeats its message until the user returns to Select.
- View buttons other than Fit, and Make unique, have no tooltip.

Recommendation: Handle these together in one interaction-consistency pass, each with a test.

### UX-24: A length typed after leaving a group can change a different object [added in verification]

Severity: high · Kind: bug · Verified: yes

Evidence: `app.js:218`, `1402-1409`, `1835`. By mouse and keyboard: copy a loose 4' cube with Move, enter the copy, push its top 2' (64 to 96 ft³), press Escape twice, type `3'` and Enter.

Detail: The copy fell back to 64 ft³ and the original grew to 112 ft³, with an empty status line. Undo restored the original but not the copy's push, which was lost. Push/Pull remembers the last face by an id that the copy shares with the original, and leaving a group does not forget it. When no such face exists in the new place, the answer is "That face is no longer there."

Recommendation: Forget the last operation whenever the edit context changes, and tie it to its object. Make this a precondition for extending after-the-fact typing (UX-14).

### UX-25: Choosing Orbit or Pan throws away the step in progress [added in verification]

Severity: medium · Kind: gap · Verified: yes

Evidence: `app.js:1383-1393` (changing tools always cancels), `2271`. A rectangle's first corner was gone after pressing R, clicking, then O and R; a line chain ended on O.

Detail: Only a middle or right drag turns the view without losing the step, and the hint says so only while Orbit is already active. Trackpad users are likely to reach for the Orbit tool.

Recommendation: Make camera tools temporary: suspend the active tool and return to it afterward.

### UX-26: Double-tap enters a group only if both taps land within 6 px [added in verification]

Severity: medium · Kind: gap · Verified: partly

Evidence: `app.js:2276-2277`. Synthetic double-taps on the sample's roof: 0 and 4 px apart entered the group; 8 and 12 px apart only selected it.

Detail: The distance limit is the mouse limit, and fingers are less precise. Below 760 px the side panel with its Edit button is hidden, so double-tap is the only way into a group.

Recommendation: Use a larger distance limit for touch. Offer Edit in the contextual bar proposed in UX-3.

## Measurements

| Metric | Value | Method |
|---|---|---|
| Undo entries after 40 offsets / 60 lines | 24 / 48 | Length of the undo list; offsets re-measured |
| Kernel steps per offset | 2 | Steps recorded in the last undo entry |
| Select hint: needed / available at 1360, 1024, 768, 390 px | 1087 / 1073, 737, 481, 113 px | `scrollWidth` and `clientWidth`; 1360 and 390 re-measured |
| Length formats tried / rejected | 25 / 12, of which 11 are plausible user input | Parser called with feet and inches set |
| Tools accepting a value after the fact | 3 of 8 sized tools, not counting Line | Mouse and keyboard |

## Opportunities

In order of value to an architect. S to XL is a rough effort estimate.

1. **Named documents with recovery (L)**: projects, thumbnails, snapshots.
2. **Components and nested groups (XL)**: doors, windows, furniture.
3. **Dimensions and text notes (L).**
4. **Section planes and parallel plan and elevation views (L).** The brief excludes sections.
5. **Tags or layers with visibility, and hide or isolate (M).**
6. **Guides from Tape Measure (M).** The brief excludes them.
7. **Command search (M).** Every command with its key, from one list shared with touch, scripting and agents.
8. **Touch input kit (L).** Length keypad, offset cursor for precise snapping, contextual action bar.
9. **Editable properties (M).**
10. **Guided first model (S).** Five steps on the sample: enter a group, push a wall, type a size, copy a post, save.
11. **Saved views (M).**
12. **Reference underlay (M).** An image or DXF plan at scale.

## Questions for the owner

1. Is touch a full editing target, tablet-only, or review only? This decides the cost of UX-3, UX-4, UX-17 and UX-26.
2. Should work live in the browser, in the user's own files, or in an account? UX-1 and UX-2 depend on it.
3. Where habits conflict, should Plumbline follow SketchUp exactly (Escape, click outside a group, arrow planes) or its own rules?
4. May the brief's exclusions (guides, section planes, nested groups) be reopened?
5. Which unit markets come first? Decimal commas conflict with the rectangle's `a,b` syntax.
6. Should Push/Pull and Offset enter a group automatically, or only explain?

## Not verified

- Behavior with real architects: severity reflects judgment, not observed sessions.
- Statements about SketchUp habits: they come from general knowledge and were not checked against the current product.
- Real touch hardware, stylus and palm contact.
- Firefox, Safari and macOS modifier behavior, and which keyboards repeat a held Ctrl.
- Real file dialogs, and what users see when a download is blocked.

## Appendix: tool-by-tool check

"After the fact" means typing a value once the shape exists. Escape cancels a step in progress in every tool that has one (read from the code; Line was also run).

| Tool | Feedback while working | Typed value | After the fact | Main gap |
|---|---|---|---|---|
| Select | Marquee, solid or dashed | n/a | n/a | No hover highlight |
| Line | Rubber line, snap label, length | Yes | Next segment | Undo ends the chain |
| Rectangle | Outline, "Square" | `8,10` | No | No plane lock |
| Circle | Outline, radius | Yes | No | No diameter |
| Arc | Chord, bulge | Both | No | One arc type |
| Push/Pull | Live solid, "Level with", "Flush" | Yes | Yes | Grouped faces (UX-6); UX-24 |
| Offset | Live ring | Yes | No | Grouped faces; meters in errors |
| Move | Live, axis colors | Yes, `5x`, `/5` | Yes | Copy toggle (UX-7) |
| Rotate | Protractor, 15° snap | Degrees | Yes | Same toggle; arrows act only before the center is set (`app.js:2030`) |
| Scale | Grips, factor | Factor only | No | No target length |
| Follow Me | Profile highlight only | n/a | n/a | No preview; needs preselection |
| Eraser | Red after contact, edges only | n/a | n/a | No hover; no soften or hide |
| Paint | Face highlight | n/a | n/a | No sampler; 11 fixed colors |
| Tape | Line, length | No | No | Red, green and blue parts appear only in the status line, so not below 760 px |

## Refuted in verification

No whole finding was refuted. These claims were removed or corrected:

- UX-4: the fault does not depend on a delay between the two fingers; it also happens at 0 ms.
- UX-5: `2,4m` is rejected as a single length but is accepted, wrongly, by the Rectangle tool.
- UX-7, from high to medium: it needs Ctrl to be held and then released before the second click, and the result is visible and undoable.
- UX-8: the raw exception text came from a script acting on a group that no longer existed; no way to reach it through the interface was found.
- UX-9, from high to medium: one undo restores the deleted group.
- UX-10, from high to medium: copying is possible with a modifier that the hint line names.
- Two strengths were narrowed: the camera interrupts drawing when the Orbit or Pan tool is used (UX-25), and after-the-fact values are safe only within one group (UX-24).
