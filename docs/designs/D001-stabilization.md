# D001 Stabilization: protect the user's work and fix known defects

| | |
| --- | --- |
| Status | Accepted |
| Area | Foundations |
| Phase | 0 |
| Depends on | D003, D005, D011 |
| Addresses | 2026-12 review: API-1, ARCH-1, BUG-1, BUG-7, BUG-14, COLLAB-1, DATA-1, DATA-2, DATA-3, DATA-4, IO-1, PERF-1, PERF-2, SEC-1, SEC-2, SEC-3, UX-1, A11Y-1, API-7, ARCH-2, ARCH-3, BUG-2, BUG-4, BUG-8, DATA-20, FEAT-20, UX-4, UX-24, A11Y-16, API-19, API-20, ARCH-9, ARCH-23, BUG-5, BUG-11, BUG-18, BUG-24, COLLAB-18, UX-7, UX-9, UX-12, UX-13, VIS-8, VIS-24, BUG-22, BUG-3, BUG-6, BUG-9, BUG-16, DOCS-2, DOCS-5, KA-1, PERF-4, PERF-8, UX-6, VIS-7 |
| Tracking issue | [#6](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/6) |

## Summary

Plumbline first fixes what loses work, corrupts an edit or stops a newcomer.
A tab autosaves only when it holds the stored model's newest state, and never over a model it did not open.
Every failure to save, start or open is shown, with an action.
Undo, typed corrections and queued operations are bound to the step and object they were made for.

## Problem

Four of the review's five critical defects are fixed here.
The strict reader (D011-1) fixes the fifth.

- An unedited tab, a `?sample` or `?empty` link, New, or an unreadable stored model overwrites the one storage slot (BUG-1).
- Autosave stops silently when storage fills, at about 900 boxes (PERF-1).
- A paint value from a file reaches the info panel as markup (SEC-1).
- A file whose display fails blocks every later start (SEC-2).

A typed length can change a different object (BUG-4), and Follow Me returned a wrong solid on 80 of 210 L-shaped paths (BUG-3).

## Goals

1. No route of BUG-1, UX-1 or SEC-2 loses or blocks the stored model.
2. Every failed save, start or open shows a lasting message with an action, at any window width.
3. Undo returns only to states that existed, and a typed value changes only its own edit.
4. No operation runs on a missing target, or reports success for a result it can show to be wrong.

## Non-goals

- Other Phase 0 work: the strict reader ([D011-1](D011-file-format.md)), the test suite and CI ([D005-1](D005-quality-engineering.md)), the tighter content security policy ([D008-1](D008-security-privacy.md)), length notation ([D013-1](D013-units-typed-input.md)), license and notices ([D006](D006-release-delivery.md)).
- The storage redesign: [D012](D012-storage.md).
- Repairs: Follow Me ([D015-1](D015-modeling-tools.md), Phase 0), the open shell ([D003](D003-kernel-boundary.md)), stretched groups ([D010](D010-document-model.md)), paint lost in Booleans ([D018](D018-materials.md)), unreleased graphics buffers ([D007](D007-performance.md)).
- Raw meters in kernel messages (BUG-22): D003 and [D009](D009-errors-recovery.md) map and word them.

## Design

Fixes are built in work-item order, after D005-1 and D003-1, each with a regression test.

### The autosave rule

**Until D012, the single `localStorage` slot stays, and a tab writes it only when all three conditions hold.**

1. **The tab is attached to the slot.** It opened at the plain address and restored the slot or found it empty, or the user chose "Keep".
2. **Its document changed** since its last write. Hiding or leaving the page writes only a pending change. Today it always writes.
3. **Nobody else has written the slot.** Its stamp equals the one this tab last read or wrote.

| Never overwritten | How |
| --- | --- |
| A stored model this tab did not open (SEC-3) | A `?sample` or `?empty` tab starts detached from the slot. |
| A stored model this build cannot read or display (DATA-3) | It stays in place and can be downloaded. |
| A newer save from another tab (COLLAB-1) | Autosave pauses here until the user chooses. |
| The model before New or Open (UX-1) | Pending changes are saved. The next write copies the slot to a previous-copy key, or is not made. |

```text
plumbline.autosave.v1            document text, still readable by earlier builds
plumbline.autosave.v1.meta       {
    stamp,                       random, new at each write
    savedAt,
    size, checksum,              of the text: reveals a write by an older cached build
    previous: { savedAt, replacedBy: "new" | "open" | "keep" | "restore" } | null
}
plumbline.autosave.v1.previous   the one model last replaced; never an empty one

Order of a write: the previous copy, the text, the record.
Undo of New or Open copies nothing: the previous copy may be all that holds the model it goes back to.
Restoring the previous model, and undoing that, changes the two texts over.
A model replaced while its last change could not be stored blocks later writes, until undo returns to it.
```

**A notice bar over the viewport shows the save state at every window width, and narrow windows no longer hide the status line (DOCS-5).**

| State | Notice | Actions |
| --- | --- | --- |
| Saved | After a restore, the age of the copy | Restore the previous model, if kept |
| Detached | Opened from a link; not autosaved | Save a file. Keep this model here. |
| Paused | Changed or removed elsewhere | Save a file. Keep this copy. Load the other. |
| Unreadable | Could not be opened; left untouched | Download it. Restore the previous one. Start a new model. |
| Failed | Storage is full or off (BUG-7) | Save a file. Remove the previous copy. Replace the stored model, keeping no copy. |

"Keep" and "Start a new model" also copy the slot first.
Except in Saved, leaving with unsaved changes asks the browser to confirm.

### File text, start and open

**No document text becomes markup, and a document replaces the open one only after it is checked and displayed.**
[D006-4](D006-release-delivery.md), D009 and D012 replace these stopgaps.

- **Markup.** `ops.paint` accepts `#rrggbb` or no color. `updatePanel`, the one place where document data reaches `innerHTML`, uses text nodes.
- **Start.** The renderer is created inside `start()`, under its error handler, after a WebGL 2 check (ARCH-9). A failed start names its cause. If no script runs, delayed CSS adds a hint to the loading text, because `_headers` allows no inline script.
- **Restore and Open.** D011-1's reader checks the text. Open displays inside its transaction, so any display error rolls it back like a refusal (DATA-20). Undo also restores the units (BUG-22). A failed restore starts empty, in the Unreadable state.
- **Lost graphics context.** A notice shows until the view returns and redraws (VIS-7).

### Edits stay bound to their target

**Every transaction gets an id, and nothing acts on a step, object or document that is no longer current, until [D004](D004-command-model.md) replaces these rules.**

| Rule | Fix |
| --- | --- |
| The newest step is never dropped (API-7) | `trimHistory` stops at it and says when it shortens the list. Push/Pull moves all filled holes into one group, in one kernel step. |
| A refused edit cannot outrun kernel history (ARCH-23) | Loaded and cloned models keep only 50 kernel steps (KA-15). For them the list is trimmed to 42 after each transaction. No operation needs more than 3. |
| The kernel's answer is read (BUG-5) | A `false` from `undo` or `redo` clears both lists and tells the user. |
| A refused correction restores the step it replaced (BUG-5) | If kernel redo is gone, the step's function runs again and the redo list is cleared. |
| A typed value corrects only its own edit (ARCH-2, BUG-4) | A tool remembers its transaction's id, not a label. A replacement needs that id to be the newest step, in the same definition and context. |
| Tool memory ends with its context (BUG-2, BUG-22) | Every tool forgets on undo, redo, New, Open, and entering or leaving a group. |
| An operation checks its targets when it runs (API-19, COLLAB-18) | It checks its document, edit context, instances, definitions and placements (16 finite numbers, non-zero determinant). |
| The display cannot change an outcome (API-20) | `syncView` skips and reports an instance it cannot draw. After an edit, a display error is a notice, not a failure. |

An operation run again gives new entities new ids (measured), so its test compares geometry and paint.

### Input and first-session fixes

**Each defect gets the smallest fix that stops it; final behavior belongs to D013, D015, [D016](D016-objects.md), [D022](D022-interface-shell.md), [D023](D023-touch-pen-trackpad.md) and [D025](D025-accessibility-i18n.md).**

| Defect | Fix |
| --- | --- |
| A two-finger orbit commits the edit in progress (BUG-8) | On touch, a tool commits only when the finger lifts; a drag starts after 6 px. A second finger moves the camera; the tool keeps its step. |
| Holding Ctrl flips copy on and off (BUG-11) | Repeated key-downs are ignored, for arrows too. |
| Delete or Backspace while typing removes geometry (BUG-18) | Both keys edit only the value, even an empty or refused one, until Enter, Escape, a shortcut, or a press that does not move the view. |
| A stray digit swallows shortcuts (UX-13) | Digits start a value only in a tool that takes one. The box clears on a tool change. A closed menu returns focus to the model. |
| No button works from the keyboard (A11Y-1) | Enter and Space reach a focused button, which then keeps the focus. |
| Faded parts block clicks in an edited group (FEAT-20) | Picking and its visibility test use the edited group only; `pickWorld` already takes that filter. Faded parts still give snaps. |
| Subtract deletes the second group when nothing overlaps (UX-9) | A Subtract whose result reports nothing created, removed or changed is refused with "Nothing changed". |
| Redrawing an existing line adds an empty undo step (BUG-22) | The same test drops the step, in the kernel too. Line carries on: a chain may follow an existing edge. |
| Tools deny that a grouped face is a face (UX-6) | The message names the group and says to double-click it. |

### Wrong results: refuse or warn

**Follow Me refuses a result it can show to be wrong; an open shell and a stretched group warn, until D015-1, D003 and D010 repair them.**
Curved paths, wrong in the kernel on upright arcs (KA-19), stay refused as today.

| Case | Phase 0 | Test applied |
| --- | --- | --- |
| Follow Me: wrong solid near a corner (BUG-3) | Refuse | Volume equals profile area times the length of the path through its centroid, within 1e-6. |
| Follow Me: profile turned, mirrored or shifted (KA-1) | Refuse | The profile's corners and points between them, moved half-way along its run, lie on the result (`classifyPointInBody`). |
| Follow Me: a slanted profile changes size (BUG-16) | Refuse | The profile is within 1 degree of square to the path. |
| A push beside a flat face leaves an open shell (BUG-9) | Warn | Walls rose, but the body is not closed (`bodyOf`). The message gives the remedy. |
| A group stretched on one axis (BUG-6) | Warn | Its axes are scaled unequally. Inside it, the panel shows no sizes and says why; Circle and Arc refuse; other tools warn. |

Measured ([measurements](../reviews/2026-12/measurements.md)): on 426 cases from KA-1 and BUG-3 (6 refused today), the first two tests refused all 228 wrong solids and none of the 192 right.
Sections along every run confirm this (`tests/core/wrong-results.test.mjs`).

### Small defects

| Defect | Fix |
| --- | --- |
| Double-clicking a listed group does not open it (BUG-22) | A click updates the rows instead of rebuilding them. |
| An emptied group stays listed (BUG-22) | Leaving a group with no geometry removes it and its copies, as one undoable step. |
| A marquee stays after lost pointer capture (BUG-22) | Lost capture cancels the press. |
| The fill light points along green, not up (VIS-24) | It points up, weaker. |
| The canvas ignores a change of display density (VIS-8) | `resize()` re-reads the pixel ratio, on a resolution media query too. |
| Volume is computed before each edit is shown (PERF-8) | The volume is filled in after the frame. |
| Every snap call re-reads the view size (PERF-4) | View size and camera basis are cached. |

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Keep the one `localStorage` slot, guarded by a stamp, until D012. | It closes every route of BUG-1, and earlier builds still read it. | IndexedDB or a lock now: D012's work, done twice. |
| 2 | New and Open keep the replaced model as one previous copy. | It survives a reload; Undo does not. | A confirmation dialog. |
| 3 | Follow Me refuses results that fail its tests, until D015-1. Open shells and stretched groups warn. | A wrong solid is worse than a refusal. The other two are valid geometry. | Warn for all. Wait for the repair: KA-1's remedy is untried on closed paths. |
| 4 | A refused correction is restored by running the replaced operation again. | A new kernel step clears kernel redo. | A clone before each correction: 42 ms at 2,400 faces ([measurements](../reviews/2026-12/measurements.md)). |
| 5 | Before each action, the undo list holds at most 42 kernel steps on a loaded or cloned model. This narrows [ADR-0008](../decisions/0008-application-undo-list-capped-at-48.md) (48) until D004. | A refused transaction then stays inside the kernel's 50. | Keep 48 (ARCH-23). |
| 6 | New messages are plain strings. | D009's catalog (D000 rule 12) comes in Phase 1. | Catalog first: delays critical fixes. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. |
| Performance | PERF-8 is fixed and PERF-4 eased. Autosave reads the slot before each write. |
| Security and privacy | Document data no longer becomes markup. The previous copy is unencrypted, like the slot. |
| Accessibility | Buttons work from the keyboard. Announcements are D025's. |
| Help and documentation | `README.md` describes the new autosave, link and Follow Me behavior. |
| Tests | Two-tab tests and recorded input join D005's suite, now opened at the plain address on empty storage: `?sample` stops autosaving. |
| Kernel | `undo` and `redo` results, verb results (`created`, `removed`, `became`), and the queries `classifyPointInBody`, `massProperties` and `bodyOf`: all experimental, stable by 2027-Q2. Largest cases verified: a push with 60 filled holes, and 426 Follow Me cases with straight edges. Without a query, Follow Me refuses what it cannot test, and an open shell goes unflagged. |

## Risks

| Risk | Response |
| --- | --- |
| Until D015-1, Follow Me refuses most non-square profiles: 138 of 168 measured. | The message says why. D015-1 is also in Phase 0. |
| The previous copy is one generation and halves the room in storage. | The Failed notice can remove it. D012 adds history. |
| Two tabs pass the stamp check at once. | D012 uses a lock. |
| Not verified: touch screens, Firefox, Safari, leave confirmations on mobile. | D005's browser coverage. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D001-1 | Paint is a color; the info panel is built from text | 0 | S | D005-1, D003-1 | `ops.paint` refuses markup, and a stored paint value shows as text. |
| D001-2 | Autosave writes only this tab's own, newest work | 0 | M | D001-1 | Every overwriting route of BUG-1 and UX-1 leaves the earlier model in the slot or the previous copy, and a tab that does not save says so in the status line. |
| D001-3 | Save state is always visible | 0 | M | D001-2 | A failed write shows a lasting warning with a Save action, even at 600 px width. |
| D001-4 | Safe start, restore and open | 0 | M | D011-1, D001-3 | A start without WebGL names its cause, SEC-2's files change neither the open model nor the slot, and a lost view returns. |
| D001-5 | Undo integrity | 0 | M | D001-1 | A push with 60 filled holes undoes, and the cases of BUG-5 and ARCH-23 end in states that existed. |
| D001-6 | Typed values bound to their edit | 0 | M | D001-5 | The input sequences of BUG-2, BUG-4 and UX-24 end in a refusal with the model unchanged. |
| D001-7 | Operations check their targets when they run | 0 | S | D001-6 | The bad targets of API-19, API-20 and COLLAB-18 are refused without an undo step, and a display error no longer fails a finished edit. |
| D001-8 | Input slips | 0 | M | D001-6 | With recorded input, the cases of BUG-8, BUG-18 and UX-13 leave the model unchanged, and a held Ctrl always copies. |
| D001-9 | First-session failures | 0 | M | D001-3 | All 51 buttons of A11Y-1 and all 25 clicks of FEAT-20 work, and the cases of UX-9 and UX-6 show their messages. |
| D001-10 | Wrong results are refused or flagged | 0 | M | D001-7, D027-3 | The cases of BUG-3, BUG-16 and KA-1 yield no wrong solid, and those of BUG-9 and BUG-6 warn. |
| D001-11 | Small defects in the group list and marquee | 0 | S | D001-9 | Rows 1 to 3 of the small-defects table pass tests. |
| D001-12 | Small defects in the display, and two slow paths | 0 | M | D001-4 | Rows 4 to 7 of the small-defects table pass tests. |

## Open questions

The owner accepted the recommendation on 31 December 2026.

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | May `?sample` and `?empty` links stop autosaving until the user chooses? | Yes. A slot per link, in the same 5 MB (DATA-2). | Yes: a link must never replace a stored model (SEC-3). |

## Changes after acceptance

| Date | Change | Agreed |
| --- | --- | --- |
| 2026-12-31 | The open question is marked as answered. Two sentences lost four words between them, to stay within the word limit. | The owner answered "Build all of it", which accepts the recommendation. The shorter wording changes no meaning. |
| 2026-12-31 | The list is trimmed after each transaction, not before: the next one starts from the same 42 steps, and a refused edit shortens nothing. An edit refused after a kernel step also clears the redo list, because the kernel would redo the refused step instead. Three rows are shorter, to stay within the word limit. | Corrections found while building D001-5. |
| 2026-12-31 | The sketch of the storage keys gives the order of the writes, and says that Undo of New or Open copies nothing, and that a model whose last change was not stored blocks later writes. Either write would overwrite the earlier model before it is stored. | A correction found while building and reviewing D001-2. |
| 2026-12-31 | The transaction, not the tool, keeps the definition and the edit context. A correction keeps the id of the edit it replaces, so the next value finds it after a refusal. A count such as `5x` needs its copy to be the newest step. | Details settled while building D001-6. |
| 2026-12-31 | `replacedBy` can also be `"restore"`, and the notice bar's action "Restore the previous model" changes the two kept models over, as its undo does. A stored model that was removed from the browser also pauses a tab. The notice bar shows an action only when it can change something, and offers the replacement without a copy, beside "Keep", in any state where a copy did not fit. Once something is drawn beside a model that could not be opened, "Save a file" and "Keep this model here" take the place of "Start a new model". Unsaved changes are those of this tab that are in no file and no longer in storage, in any model that undo leads back to. | Corrections found while building D001-3. |
| 2027-01-01 | An operation whose group got another definition since runs on that one. Nothing is stored in the middle of an edit. | Details settled while building D001-7. |
| 2027-01-01 | A refused digit also keeps Delete from the selection: BUG-18 types `12` in Select. The row names all that ends a value; turning, panning or zooming does not. Repeats of the arrow keys, which switched the axis lock, and of Escape, G and Ctrl+S are ignored too. Focus after a closed menu is now tested, in Chromium. | Details settled while building and reviewing D001-8. |
| 2027-01-01 | The volume must agree within 1e-6: 0.1% passed a 6" fascia with a wrong mitre. Points between corners are tested too: a mirrored channel holds every corner. The outline is tested along its run, whose start the next run can cover, and in both halves: one can turn alone. Pushing an open shape warns only when walls rise. The profile's mean is read where it is alone: 10 of the 228 wrong solids now come out right. Other tools warn in a stretched group. Sections judge closed paths too. | Corrections found while building D001-10. |
| 2027-01-01 | "Restore the previous model" and "Load the other" refuse a model that cannot be shown too. The hint for a page without scripts comes after 10 seconds. Redo of New and Open brings the units back as well. | Details settled while building D001-4. |
| 2027-01-01 | A Union, Intersect or Explode that changes nothing is refused like a Subtract. A drawn line that changes nothing clears the redo list, as a refused edit does. A chain of lines around a face that is there ends, and makes no second face in a group. The double-click that the message about a grouped face speaks of works in Push/Pull, Offset and Follow Me too. Faded corners and edges give snaps, and so does a faded face to end a push flush with or to draw on from its edge. A plain point on a face is taken from the edited group where a faded face covers it, because that is what the click works on. A circle drawn again over itself adds no step either. A menu that the keyboard changes keeps the focus. Only Tab, and no press of the pointer, leaves the focus on a button. | Details settled while building D001-9. |
| 2027-01-01 | In the group list, the second click of a double-click counts for the row that got the first. The first click moves the list by about 50 px, so stable rows alone still opened another group, or painted the group. Undo of the removal of an empty group leads back into it. A group that an undo emptied goes too when it is left, and one in an opened file stays until then. Losing the pointer while the view turns ends only the turning. | Details settled while building D001-11. |
| 2027-01-01 | Only the fill light is weaker: 2.4, not 2.9. No face clips then. The area of several faces waits too: one measurement gives both. Unreadable offers the previous copy, which "Start a new model" replaces. | Details settled while building D001-12. |
| 2027-01-01 | The profile is tested half-way along its run, no longer in both halves. A closed path had two parts that could turn alone, and since kernel 0.2.1 it is one sweep. | A correction found in the upgrade to kernel 0.2.1. |
