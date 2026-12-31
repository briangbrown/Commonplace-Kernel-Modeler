# BUG: Correctness and robustness

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

## Summary

The core is sound: undoing 118 random edits restored every recorded state, and kernel edits cannot interleave with input today. The defects surround it.

Three rate critical: an unedited page, link or second tab overwrites the only autosave; autosave fails silently when storage is full; and files are not checked, so one can put false content over the whole page.

Six rate high. Follow Me reports success with a wrong solid on 80 of 210 ordinary L-shaped outlines. Pushing one half of a divided rectangle leaves an open shell. Stretched groups show wrong areas and lengths. Typed numbers can change the wrong object, or freeze the display. On touch, starting an orbit commits the pending edit.

Common causes: tools remember bare ids, results are checked for validity but not for size, and saving ignores whether anything changed.

## Strengths

| What was attacked | Result |
| --- | --- |
| Undo and redo | Six runs of 45 random attempts, three on a reloaded model; vertex positions, counts, paint, groups and matrices compared. All 118 recorded steps undid to the exact earlier state, and redoing everything restored the final state. No `validate` problem. Booleans and Explode succeeded only once each, so they are thinly covered. |
| Refused edits | A refused edit left the model unchanged; refused kernel verbs left the kernel's redo list intact. The exception is a refused correction (BUG-5). |
| Races | No timer or input event ran during any kernel verb tried, so nothing can arrive between a preview and a commit. Escape and Ctrl+Z during a push behaved correctly. |
| Undoing a group's creation while editing it | Leaves the group, restores the model, redoes correctly. |
| Rotated and evenly scaled groups | Area, typed push distance and volume were right in a group turned 30° and scaled 2 times. |
| Selections mixing loose geometry and groups | Move, copy and undo were correct. |
| Paint | Follows a face split, push, undo, redo, save and load. |
| Workaround 5 (corner contact) | Holds for a rectangle at one corner, a rectangle touching two boxes, and a circle through a corner. |
| Workaround 4 (inset) | Holds for a face with a hole. |
| Repeated pushes | 200 pushes kept the WebGL buffer count at 70. |
| Event listeners | Registered once at start; per-row listeners go with their rows (from the code). |
| Drawing on a wall far from the origin | Correct plane from 0.1 m to 1,000 m out. |
| Truncated, empty or wrong-type files | Refused without touching the open model. |

## Findings

### BUG-1: A link, a second tab, New or an unreadable autosave destroys the saved model
Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:2599-2609` (one slot, written on leaving or hiding the page whether or not anything changed); `2749-2761`. All four routes below were reproduced in the browser.

| Route | Result |
| --- | --- |
| Draw a box, open `?sample`, return to the plain address | The sample is there, with "Restored your last model." `?empty` takes the same path in the code. |
| Two tabs; edit in the first and close it; then leave the untouched second | The store holds the older model. If the first tab is still open, its next save repairs this. |
| Choose New, then reload | An empty model, with no undo. |
| Store a document this build cannot read, then visit | The sample appears with no message, and leaving overwrites the stored document. |

Detail: There is one storage slot, no change flag and no backup. The README advertises both links.

Recommendation: Save only after an edit, give each document its own slot with earlier copies, and detect a newer save from another tab. Set an unreadable document aside instead of overwriting it.

### BUG-2: Typing a copy count after the copy was undone, or after New, freezes the display
Severity: high · Kind: bug · Verified: yes

Evidence: `app.js:1915-1930` (`repeat` uses the remembered copy unchecked), `238-249` (undo resets only the active tool), `584-589` (New resets no tool), `1030` (the throw). Reproduced with mouse and keys: select a box's top, Move with Ctrl to copy it, Space, Ctrl+Z, M, `3x`, Enter.

Detail: Three instances of a definition that no longer exists are added. `syncView` then throws after every edit, so the screen stops following the model with no message: a new rectangle was in the model (7 faces) but not on screen (6). Copying a group, choosing New and typing `3x` does the same. Undoing past the array recovers; until then the timed autosave is never scheduled (from the code, `1054`).

Recommendation: Clear every tool's memory on undo, redo, New, Open and group change. Refuse an instance whose definition is missing, and make `syncView` survive one bad instance.

### BUG-3: Follow Me returns a wrong solid when its hidden join is near a corner
Severity: high · Kind: bug · Verified: yes

Evidence: `app.js:726-747` (closed paths), `754-762` (open paths), `764` (`validate` is the only check). Volumes were compared with section area times path length plus mitred corners, and one case was run through the interface. All rows were re-run.

| Case (1' square profile unless stated) | Result, ft³ | Expected |
| --- | --- | --- |
| 12' by 8' L, notch at 6', 4' | 35.20, part of the ring skewed | 44.00 |
| 210 L-shapes in whole feet | 80 wrong, 6 refused | all right |
| the same, 6" profile | 53 wrong, 1 refused | all right |
| far point 0.1' to 0.5' from a corner | 34.16 to 35.20 | 42.40 to 44.00 |
| far point 0.6' to 1' from a corner | right | |
| far point on the apex of an isosceles triangle | 37.00, mitre missing | 37.33 |
| far point on the apex of a gabled "house" outline | 41.99, mitre missing | 42.16 |
| open path, profile 0.5' and 0.25' from the bend | 15.88, 15.94 | 18.00 |

Detail: Workaround 3 splits a loop at the middle of the profile's edge and at the point half-way round, and assumes both are clear of corners. In the 1' set, all 86 failures had the far point half the profile's width from a corner; the other 124 were right. `validate` reports nothing and the user sees success. Outlines symmetric about the profile's edge, such as gables, put the far point on the apex.

Recommendation: Choose split points at least one profile width from any corner, and refuse with an explanation when none exists. For profiles square to the path, check the volume against the formula.

### BUG-4: A number typed after leaving a group edits a different object
Severity: high · Kind: bug · Verified: yes

Evidence: `app.js:1831-1837`, `1974-1978`, `218`; `exitGroup` (`1402-1409`) calls `cancel()`, which keeps the remembered operation. Reproduced with mouse and keys.

Detail: Copy a 4' cube's faces to a new group, enter it, push its top up 1' (copy 80 ft³, original 64), press Escape, type `2'`, Enter. The copy goes back to 64 and the **original** becomes 96, with no message. The tool remembers a face id without its part, and copies share ids with their source. ARCH-2 lists related cases.

Recommendation: Remember the part and the exact transaction with the face. Replace only when both are still current.

### BUG-5: A refused correction can lose the edit it was correcting and skew undo
Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:217-227`, `189`, `194` (results of kernel undo and redo are ignored). Reproduced with mouse and keys: offset a 20' by 14' rectangle, push the ring up 9' (297.00 ft³; its floor becomes a group), type `0.001mm`, Enter.

Detail: The status reads "Offset needs a distance other than zero.", the walls drop to 0 ft³, and the undo list still shows Push/Pull. The replacement's first step succeeded and cleared the kernel's redo list, so the old push could not be restored. Undo is then out of step: the next undo gives a state that never existed (5 faces instead of 2), and the one after skips the original rectangle. A refusal at the first step restores correctly.

Severity was lowered from high: the only trigger found is a ring with a filled hole plus a value the kernel refuses.

Recommendation: Dry-run the new value before undoing the old step, or restore by re-running it. Treat `false` from kernel undo or redo as an error.

### BUG-6: Groups stretched on one axis give wrong measurements and off-face drawing
Severity: high · Kind: bug · Verified: yes

Evidence: `app.js:95-99` (`localLength` with no direction measures X only), used at `396`, `1885`, `2524`, `2534`, `2539`, `2557`; `1165` (normals transformed as directions). The Scale tool's side grips make such groups. Below, a 4' cube stretched to 8' along Y is edited.

| Shown or made | Expected | Actual |
| --- | --- | --- |
| top face area | 32 ft² | 16 ft² |
| edge along Y | 8' | 4' |
| volume in the panel | 128 ft³ (as shown from outside) | 64 ft³ |
| circle, radius 1' | 2' by 2' | 2' by 4' ellipse |

Detail: On a sloped face (3 in 4) of a group stretched 3 times, the computed normal is 52° off. A rectangle drawn there becomes a separate loose sheet instead of dividing the face, with no message.

Recommendation: Apply the scale to the geometry when stretching. Otherwise measure in world space, use the inverse-transpose for normals, and refuse circles in stretched groups.

### BUG-7: Autosave fails without telling the user
Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:2604` (the failure goes to the console only). Reproduced by making the storage write fail with a quota error; status line and page said nothing.

Detail: The user keeps working, and a reload restores the last version that fitted. PERF-1 measured the limit at about 900 boxes. Severity was raised from high because work is lost.

Recommendation: Show a lasting warning with a Save button on the first failure. Move autosave to storage without this limit.

### BUG-8: Starting a two-finger orbit commits the edit in progress
Severity: high · Kind: bug · Verified: yes

Evidence: `app.js:2255-2281` (the tool's `click` runs when the first finger lands; the second can only cancel what is still pending). Reproduced with browser-level touch events.

Detail: With one corner of a rectangle placed, two fingers put down to orbit committed the rectangle where the first finger landed. With Line it added a segment and ended the chain; with Paint it painted a face. The comment at `2261` says otherwise. A touch user cannot turn the view in the middle of an operation.

Recommendation: For touch, act on release or after a short movement or time threshold. Keep the tool's state while two fingers steer the camera.

### BUG-9: Pushing a face beside another flat face leaves an open shell, unexplained
Severity: high · Kind: bug · Verified: yes

Evidence: `app.js:417-431` (the floor is found only when one face has exactly the hole's outline). Reproduced with operations.

| Case | Result |
| --- | --- |
| 20' by 14' ring whose floor is divided by a line, pushed 9' | Open shell, volume 0; a window cut is then refused ("could not be cut into the solid") |
| 10' square divided by a line, one half pushed 3' | Open shell, volume 0 |

Detail: No message appears in either case. The app refuses Explode when the model contains an open shell (`548`). Severity was raised from medium because dividing a rectangle and pushing one part is a basic move for this audience.

Recommendation: Collect all faces that fill the hole, and cover the divided-face case. After any push that leaves an open shell, say so and offer to close it.

### BUG-10: A double-click with one pixel of travel makes a small unwanted push
Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:1820-1822`. Clicks count as double within 6 px (`2275`), but repeating requires under 0.000001 m of travel.

Detail: Double-clicking a cube's top with 1 px between clicks changed 64.00 to 63.85 ft³. With 1' as the last distance it changed 80.00 to 79.87 instead of adding a foot. The face ends about 1/8" off.

Recommendation: Treat a second click within the double-click radius as a repeat, whatever the travel, or do nothing when there is no last distance.

### BUG-11: Holding Ctrl switches copy on and off
Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:2344`, `2347`, `1963`, `2045`; no `e.repeat` check. Reproduced with repeated key-down events, as key auto-repeat sends them.

Detail: During a move, holding Ctrl made the status alternate Copy, Move, Copy, Move. Clicking while it is held still copies; releasing first leaves copy on or off by chance. Alt uses the same handler.

Recommendation: Ignore repeated key events.

### BUG-12: The camera cannot show very large or very small models
Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:782` (near 0.05 m, far 4,000 m), `1201-1202` (zoom limits), `1212` (fit assumes at least 0.5 m radius).

Detail: Zoom to fit on a 3 km by 2 km site put the camera 6.2 km from its center, beyond the far plane, so the view is blank. A 20 mm cube fitted to 25 px, and at the closest zoom a 20 mm edge covered 193 px.

Recommendation: Derive near, far and zoom limits from the model's size.

### BUG-13: Common ways of writing a length are refused
Severity: medium · Kind: gap · Verified: yes

Evidence: `app.js:37-53`, `1661`, `2328-2334`; 52 inputs in three unit settings, re-run.

| Input | Result |
| --- | --- |
| `5'-3 1/2"` (the usual drawing notation), `5 ft 3 in`, `8ft6in`, `1/2in`, `1 1/2 in`, `5’3”`, `5''`, `5.`, `+5`, `2,4m` | Refused |
| `1/2` or `3 1/2` with units in meters or millimeters | Silently read as inches |
| `2,4m` in Rectangle | Split at the comma into two sizes (from the code; A11Y-2 covers decimal commas) |
| A 400-digit number | Parses to Infinity; the kernel refuses it |
| `9999999999` in inches | Makes a block 833,333,337' tall |

Detail: The message, "is not a value this tool can use right now", does not say the format is the problem. All 12,000 random formatted lengths parsed back, within 0.8 mm (feet and inches) or 0.5 mm (metric), but the display does not mark a rounded value.

Recommendation: Replace the patterns with a small tokenizer and a test table, and report format errors as such. Cap absurd sizes and mark rounded values, for example with `~`.

### BUG-14: File contents are not checked, and one field is written into the page as markup
Severity: critical · Kind: bug · Verified: yes

Evidence: `app.js:113-127`; `2528` through `2498` into `2564`; `_headers`.

| File defect | Result |
| --- | --- |
| Version 99 | "Opened." |
| Matrix with 3 numbers, or all zeros | "Opened."; the group could not be picked |
| Two instances with one id | "Opened."; only one can be drawn, because placements are keyed by id |
| Instance without a definition | Dropped silently |
| Missing matrix | Refused as "not valid JSON" |
| Markup in a paint value | Reaches the page (SEC-1) |

Detail: With the deployed security policy, script did not run, but a file can imitate the interface (SEC-1). Severity was raised from medium because ordinary use of an opened file triggers it; the blocked script limits the harm. DATA-4 and API-1 agree; ARCH-3 rates it high.

Recommendation: Validate against a schema before replacing the document, refuse newer versions by name, and accept only `#rrggbb` colors. Build the panel with text nodes.

### BUG-15: Deleted groups keep their graphics buffers
Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:1030-1044` disposes only parts still in the document. WebGL buffers created and deleted were counted.

Detail: 100 cycles of copying a face to a group and deleting the group took live buffers from 70 to 771, about 7 per cycle, with no levelling off at the 48-step undo cap. All 100 definitions also stayed in `doc.defs`. PERF-7 measured the memory cost.

Recommendation: Dispose a part's geometry when its last instance goes; undo can rebuild it.

### BUG-16: Follow Me accepts a slanted profile and changes its size
Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:678` accepts any profile within about 78° of square (`facing` 0.2 or more).

Detail: A profile drawn at 45° to the path, 1' wide as seen along it and 1' high, gave 62.23 ft³ (44.00 if projected). It reached from 1.21' below to 0.21' above the edge instead of from 1' below to 0. KA-1 covers turning and mirroring of profiles that are not square.

Recommendation: Project the profile onto the plane square to the path, or refuse beyond a degree or two.

### BUG-17: Shapes closed with arcs that touch a solid at a corner make no face
Severity: medium · Kind: gap · Verified: yes

Evidence: `app.js:402-408` has no workaround 5; it exists only for shapes (`346`) and lines (`371`).

Detail: Two arcs forming a closed outline from a box's corner returned success with no face, no group and no message, leaving loose edges.

Recommendation: Put the corner check in one function that every drawing operation uses.

### BUG-18: Delete, pressed while typing a number, deletes the selection
Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:2349-2353` handles Backspace but not Delete; `2372` then runs.

Detail: With a face selected, typing `12` then Delete erased the face. By the code, one Backspace too many does the same once the box is empty.

Recommendation: While a value is being typed, let the measurements box own all editing keys.

### BUG-19: Paint is lost in union, subtract, explode and Follow Me
Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:549` and `566` pass only the other model, never its colors; `575` creates an unpainted part.

| Operation | Faces painted afterwards |
| --- | --- |
| Union of two painted boxes | 5 of 6; the face from the second box is white |
| Explode a painted box into an unpainted model | 0 of 12 |
| Follow Me with a painted profile | 0 of 16 |

Detail: Explode into an empty model keeps its colors (`545`), so the behavior looks random. Subtract was read from the code, not run.

Recommendation: Carry colors from both operands in one shared function.

### BUG-20: Snapping reaches through thin walls when the camera is far away
Severity: low · Kind: bug · Verified: yes

Evidence: `app.js:1231`: a point counts as visible within 0.2% of its distance or 2 mm, whichever is larger.

Detail: On a 6" wall seen from the front, aiming at the hidden back corner snapped to the front corner at 20 and 61 m, but to the hidden one at 90 and 151 m. The 2 mm floor lets a 1 mm plate do the same nearby.

Recommendation: Test visibility by face identity rather than by distance alone.

### BUG-21: Mirrored groups open and edit, but cannot be exported or combined
Severity: low · Kind: gap · Verified: yes

Evidence: `app.js:328-340`, `2633`; the kernel refuses reflections.

Detail: STEP export, Explode and Union all stop with "Transform does not mirror"; one mirrored group blocks STEP export of the whole document. No tool can mirror today (Scale refuses negative factors), so this needs a file or a script, but it will block a Mirror tool. Pushing and drawing inside a mirrored group worked.

Recommendation: Settle how reflections are baked before adding Mirror or accepting such files.

### BUG-22: Smaller defects
Severity: low · Kind: bug · Verified: yes

Evidence and detail: each is contained and recoverable.

| Defect | Evidence |
| --- | --- |
| Double-clicking a group in the list does not open it: the first click rebuilds the list | Reproduced; `app.js:2576-2588` |
| Erasing everything inside a group leaves an empty, unpickable group in the list | Reproduced |
| After the graphics context is lost and restored, the view stays blank until something redraws it | Reproduced; no handler in section 6 |
| Follow Me keeps its path after that path is undone, then says "this path has a curved edge" | Reproduced; `app.js:600` |
| Kernel messages show raw meters in any unit setting: "Frame inset of 0.9144000000000001" | Reproduced |
| A marquee stays drawn and follows the pointer after pointer capture is lost | Synthetic event only |
| Redrawing an existing line or rectangle adds an undo step that changes nothing visible | Reproduced in the kernel |
| Open changes the units, and Undo does not change them back | Reproduced; `app.js:2622` |

Recommendation: Fix these as a batch, each with a test.

### BUG-23: Looking along an axis, tiny movements make huge distances [added in verification]
Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:1140-1145` (the nearest point on a line to the view ray, guarded only when the two are exactly parallel), used at `1333` and `1792`. A 10' square block, 1' high, was seen from Top, with the camera at 25'.

| Action | Result |
| --- | --- |
| Line from the middle of the top, locked to blue, cursor moved 1 px | End point 24' higher, at the camera |
| Push from (4', 4'), cursor moved 60 px | Pushed about 4' |
| The same, 200 px | Pushed about 29', above the camera |

Detail: The distance and its sign depend on where the point lies relative to the view center, not on the gesture. Nothing warns the user, and from Top the change is hard to see.

Recommendation: When the line is within a few degrees of the view ray, ignore the cursor and ask for a typed distance or a snap. Otherwise cap the pixel-to-length ratio.

### BUG-24: One action with 48 or more filled holes empties the undo list [added in verification]
Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:198-208` drops transactions until no model holds more than 48 steps, without sparing the newest; `417-431` spends one step per filled hole.

Detail: With 48 undoable actions, pushing a face with 47 filled holes left 1; with 48 holes it left 0, and Ctrl+Z said "Nothing to undo." although the push had succeeded. There is no warning. It needs many outlines on one open flat face, such as a facade, so it is rated medium; API-7 rates it high.

Recommendation: Never drop the newest transaction, and tell the user when history is shortened. Move all filled holes in one kernel step.

## Measurements

| Metric | Value | How measured |
| --- | --- | --- |
| Random edits undone exactly | 118 of 118 | Six seeds, full state compared after each undo; redo compared at the end |
| Follow Me failures on L-shapes | 86 of 210 (1' profile), 54 of 210 (6") | Volume against formula; refusals counted as failures |
| Kernel undo depth at its default | 50 (the app asks for 400 on new models) | 60 lines drawn, then undone |
| Length round-trip error | up to 0.79 mm in feet and inches, 0.50 mm metric | 4,000 random values per unit |

JavaScript heap growth could not be measured this way; PERF has heap figures.

## Opportunities

| Opportunity | Size | Why |
| --- | --- | --- |
| Undo fuzzing in continuous integration | S | Add more Booleans, Explode and refused corrections. |
| Result checks beside `validate` | M | Each operation should state an expected volume change or bounding box and refuse when it is missed. |
| One tool-memory rule | M | BUG-2, BUG-4 and part of BUG-22 share a cause. A reference holding part, entity and transaction, cleared centrally, removes the class. |
| Recorded input tests | M | Double-click travel, key repeat and two-finger gestures are missed by perfect clicks. |
| A property test for transforms | S | Run each tool in rotated, scaled and stretched groups and compare in world space. |
| Crash containment | M | When display fails after an edit, roll the edit back, tell the user and keep a recovery copy. |

## Questions for the owner

1. Should stretching a group change its geometry (simple and exact, but copies stop sharing one definition), or stay a transform (sharing kept, circles become ellipses)?
2. When a push leaves an open shell, should the app close it automatically, ask, or only warn?
3. What size range must be supported: buildings only, or also joinery in millimeters and sites of several kilometers?
4. Is a decimal comma (`2,4m`) needed? It conflicts with the comma between two rectangle sizes.
5. Will Mirror be offered? It decides how much BUG-21 matters.

## Not verified

- Real touch screens and pens, Firefox, Safari and a real GPU. Pen input shares the mouse path; an eraser end or side button has no special handling (from the code).
- Whether browsers lose pointer capture without a cancel event often enough for the marquee defect to matter.
- Whether ordinary use can outrun the 50-step kernel history of loaded models. ARCH-23 shows it with a constructed case; the runs here stayed near 20 steps.
- The race-free result holds only while kernel verbs run on the page's own thread. In a worker, `previewTransform` (`app.js:1437`) would be exposed, because unlike push and offset it does not check that its operation is still active.

## Refuted in verification

No finding was refuted. These statements in the draft were corrected:

| Draft statement | Correction |
| --- | --- |
| Redo restored every recorded state | Only the final state after redoing everything was compared. |
| Closing an idle second tab destroys the autosave | Only if the edited tab does not save again afterwards. |
| BUG-4 and BUG-5 were shown only at operation level | Both now reproduced with mouse and keyboard. |
| BUG-19 and the units defect were not reproduced | Both now reproduced, except Subtract. |
| Severities of BUG-5, 7, 9 and 14 | Changed to medium, critical, high and critical, for the reasons given. |
