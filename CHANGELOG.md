# Changelog

What changed for the people who use Plumbline, newest first.
A pull request that changes what they see adds its line under Unreleased, in the same pull request.
A release has a heading such as `0.1.0 (2027-01-31)`, then a few sentences for users, then its lists.
Its last line says what happens to your work if the site has to go back to the release before it.
`Rollback: safe` means that the earlier release opens what you saved with this one.
`Rollback: barrier` means that it could not open it, or would lose work, so the site never goes back past this release.
[D006](docs/designs/D006-release-delivery.md#release-identity) has the rules, and `build/release.mjs` checks them.

## Unreleased

### Changed

- Push/Pull leaves the faces beside the pushed one where they are, and no longer moves them into a group. Divide a rectangle with a line and pull one side up: you get a box with the other side still attached at the bottom. Pull that side up too, and both are one solid, without a wall inside. At the same height the line between them goes, and one plain box is left. A floor inside a ring of walls stays in place too, joined to the walls. You can divide it, cut a door down to it, and pull it up, also under a roof or an upper floor.
- Plumbline no longer makes a group for a shape that touches a solid at one corner. You draw it and pull it up like any other shape.
- A rectangle drawn around solids, such as the ground around a house, gets a hole for each of them, as when you draw it first. It used to lie under them in a group of its own.
- Follow Me no longer makes a group. When the profile is a face of a solid, the result becomes a part of that solid, or cuts a groove where the path goes into it. A profile of its own gives a solid of its own, which stays selected: press G if you want it as a group.
- A copy of loose shapes stays loose, and is no longer put into a group. Draw a window on a wall, copy it along the wall with Ctrl or Option in Move, and type `5x`: each copy divides the wall, and you can push each one through. It works for faces, lines, circles and whole solids, with Move and Rotate, `5x` and `/5`, also inside a group. The copies are selected afterwards, so you can move them on, or press G to group them. A count that is too large for one undo is refused, and the message says how many copies fit.
- A copied window or door cuts the wall. Push a window through, drag a box around it, copy it along the wall with Ctrl or Option in Move, and type `5x`: you get five more openings. A copy through a thicker wall makes a recess. What stands out of a wall, such as a block or a sill, is copied as a part of the wall that it lands on. The copies used to lie in the wall as bare faces, and cut nothing.
- Deleting a window, a door or what stands out of a wall leaves the wall whole. Drag a box around it and press Delete. It left a hole in the wall, which was then no solid any more. [A few kinds of openings](docs/limitations/live/some-openings-stay-bare-faces.md) still do that.
- After `5x` of loose shapes, another count such as `3x` takes its place, in one step of undo.
- A solid that has flat faces or lines attached counts as a solid. The info panel shows its volume, and Explode, Union, Subtract and Intersect take it.
- Explode and Union join a solid to what it stands on: a cupboard at a wall on the floor of a room, a bay that goes through a wall, a garage beside a house on one ground, or several columns at once. They were refused, or left a piece of the floor under the solid. The floor ends at the solid afterwards, and a line from it across the floor divides that.
- A flat face beside a solid is joined to it, and goes along when you move the solid. To move the solid alone, press G first.

### Fixed

- Follow Me with a face of a solid as its profile keeps that solid closed. It took the face away and left an open shape.
- Explode, Union, Subtract and Push/Pull keep the loose lines that lie elsewhere in the model. Lines that you had drawn for later could vanish without a word.
- A door that is wider than a step behind its wall no longer cuts a piece out of that step.
- A loose shape that you move onto a wall divides the wall, and you can push it through. It lay there twice, and a push cut nothing.
- A face with an opening keeps the opening when you delete, group or copy another shape on the same plane. A new face could fill it.
- A room that is closed on all sides no longer counts as a solid of its own.
- When a floor is pushed down through to the ground, the status line says that an opening is left. Drawing a rectangle over an outline without a face now makes the face.
- After you pull up a part of a floor at a wall, a line that you draw across the rest of the floor divides it, also from an arc. It was refused or divided nothing.
- Follow Me around the corner of a solid that stands on a flat ground is joined to that solid. It was refused.
- Union and Explode refuse a solid that fills the corner between two solids which touch only along a line, and say what to do. The kernel lost it there, or left it apart with double walls.
- Moving a face, or drawing over an older shape, could leave a point behind that nobody sees and that counted as an open shape.
- Pushing one part of a divided face that is connected to a wall or to another solid gives a closed solid. It left an open shape, with a warning.
- After you type a size, the measurements box shows that size. It went back to the size that the pointer had.

## 0.1.3 (2027-01-02)

This release brings version 0.2.2 of the geometry kernel, and changes nothing else.
[What does not work today](docs/limitations/README.md) lists the known limits.

### Changed

- Plumbline uses version 0.2.2 of its geometry kernel. It opens damaged files with less work, and refuses more of them.

Rollback: safe

## 0.1.2 (2027-01-02)

This release repairs faults of 0.1.1.
A window or a door that you drew on a wall can be deleted, and the wall stays whole.
Delete and Make Group take exactly what you selected.
A selected face shows its own color between small blue dots.
[What does not work today](docs/limitations/README.md) lists the known limits.

### Fixed

- A selected face shows its own color between small blue dots. Its pale blue tint looked like the back of a face.
- Offset no longer selects the face that it makes. What is selected stays marked while you drag, as long as it is still there.
- Deleting a shape that you drew on a wall, such as a window or a door, leaves the wall whole, with its own paint. A double click on the shape and then Delete could take the whole wall along. It still can when the shape takes up a whole side of the wall where no other face meets it, when it is as wide and as high as the wall and has most of its outline, and [in two cases with an arc or a circle](docs/limitations/live/arched-shape-on-a-single-face.md).
- Deleting one line of a painted window or door leaves the wall in its own color. The whole wall could take the color of the shape.
- Delete takes every line that you selected, and no other. Only a part of the wall's own side stays, such as the lower line of a door. Where several faces met, some lines could stay, and a neighboring one could go.
- A group holds only what you selected. Some lines of a neighboring shape could come along.
- Undo goes back 48 edits everywhere. In an opened model and in most groups it was 42, and some edits counted as two, such as a push that first moves other faces into a group.

Rollback: safe

## 0.1.1 (2027-01-01)

This release repairs faults of 0.1.0.
Follow Me goes around more closed paths, and what it makes counts as one solid.
Explode keeps the paint of a group, and no longer refuses a solid because of a point that nobody sees.
When a newer version of Plumbline is there, the page says so, and waits until you choose to reload.
[What does not work today](docs/limitations/README.md) lists the known limits.

### Added

- When a newer version of Plumbline is there, a bar over the view says "Update available". Nothing else changes until you choose Reload. Your model is saved first, and where a reload would lose work, the bar says so and offers to save a file.

### Changed

- Plumbline uses version 0.2.1 of its geometry kernel, which refuses more damaged files when it opens them.
- Follow Me takes a profile around a closed path whose sides are short for it, such as a star. It now refuses a closed path that has an almost straight corner, one that bends by less than a tenth of a degree, and says so.
- An offset takes one of the steps that Undo goes back, where it took two.

### Fixed

- What Follow Me makes counts as one solid, also where the path runs through the middle of the profile. A point that nobody sees could stay in it, and then Explode refused the group.
- Explode keeps the paint of the group. It was lost when the model held something else outside its groups.
- Erasing faces that go through each other leaves no point behind that nobody sees. With one, a closed group showed "not a closed solid", and Explode refused it. Models that hold one from before are right again.
- When Move, Rotate or Scale cannot read a typed value, the reason stays on the status line while the pointer moves, as with Push/Pull and Offset. It went away when faces or lines were moved.
- The button Flat PDF says what the file holds: the selected faces, one selected group, the group you are editing, or what is in no group.
- After an update, Back no longer opens a page that says that it could not start, or that mixes two versions. A page of 0.1.0 can still do so once, and Reload repairs it.

Rollback: safe

## 0.1.0 (2027-01-01)

The first release with a number.
It makes Plumbline safer to work with: New, Open, a second tab or full storage no longer cost you work without a word, a damaged file leaves your model alone, and undo always leads back to where you were.
Lengths can be typed the way people write them.
A tool that would make a wrong shape now makes the right one, refuses, or says so: Follow Me keeps a profile as you drew it, and the parts of a divided floor push up to solids.
[What does not work today](docs/limitations/README.md) lists the known limits, and [Browsers and devices](docs/limitations/browsers-and-devices.md) says where it was tested.

### Added

- A bar over the view says when a tab is not saved in the browser, why, and what you can do: save a file, keep this model, load the one of another tab, or make room. It stays until the tab is saved again, in a narrow window too.
- After a reload, "Restore the previous model" brings back the model that New or Open replaced. Undo changes the two back.
- A stored model that cannot be opened can be downloaded as a file.
- The browser asks before you leave a tab if something you drew in it is saved nowhere.
- "Erase this browser's data", under the tools, removes the models and settings that Plumbline keeps in the browser. It first offers to save what exists only there, and asks again.
- [Privacy](docs/guide/explanation/privacy.md) says where your work is kept and what you can send. The application links to it, under the tools.
- PNG, beside the other exports, saves a picture of the view as it looks when nothing is selected.
- The page names its release, commit and kernel at the bottom of the panel on the right. Saved files name them too, so a problem can be traced to one build.
- The original modeler stays at [/v0/](https://cpk-model.pages.dev/v0/). It never changes.
- A link to the licenses of the software that Plumbline includes, below the tools.
- An unknown address says so. It used to open a copy of the application that did not work.
- Lengths can be typed as people write them: `12'-6"`, `12 ft 6 in`, `3m 20cm`, `2,4m`, `6½"`, with curly quotes too. Two sizes can be separated by `x` or `;`, as in `8'x10'` and `2,4;3,5`.
- Firefox and Safari are supported, beside Chrome and Edge. Each change is tested in Firefox and in WebKit, the engine of Safari. Nobody has tried it in Safari itself yet.
- Beside a stored model that cannot be opened, the bar over the view offers the previous model, if the browser still keeps it.
- A file is checked beside the page before it opens, and you can go on drawing meanwhile. If that takes longer than a second, a message shows how far it is, with a Cancel button.

### Fixed

- Autosave no longer replaces work that the browser keeps: not from an older tab, not when a stored model cannot be opened, and not when storage is full. New and Open keep the model they replace as a previous copy.
- A damaged file could replace your model with a broken one. A file is now checked completely before it opens. One that is damaged, too large or from a newer Plumbline is refused, with the reason, and your model stays.
- Undo and redo always lead back to a state the model was in. After a refused edit they could skip a step, or lead to a state that never existed.
- A push of a face with many filled openings can be undone. With 48 or more, it used to empty the undo list.
- After a refused height, distance or angle, the next typed value corrects the same edit and goes the same way as before.
- A typed length, angle or count changes only the edit just made. After an undo, New, Open, or entering or leaving a group, it could change another object, or add copies of one that was gone. Now it is refused, with a message.
- Values typed faster than the model changes all reach the edit they are for, in the order they were typed.
- Undo while Scale shows its grips on a new group no longer stops the view from following the model.
- A line, a measurement or a drag of the Eraser that was begun before an undo, New or Open is not continued after it.
- After an undo, Follow Me asks for the path again. It used to keep a path that was gone, and then said that it was curved.
- An edit asked for while a file opens or a picture is made can find that its group or face is gone by then. It is refused now, with a message. It used to add an empty undo step, or to bring deleted geometry back.
- When a part of the model cannot be shown, the rest stays in the view, every edit is kept, and the bar over the view says so until all of it is shown again.
- A group can no longer be made so flat, or named so long, that its file does not open again as it was.
- After Delete, Scale no longer shows its grips around what is gone, and Follow Me asks for another path.
- Two fingers that turn the view no longer finish the shape, paint the face or move the object that you had begun. On touch, a tool now acts when the finger lifts.
- Holding Ctrl or Option while moving or turning always copies, and holding an arrow key locks the axis. Both used to switch on and off for as long as the key was down.
- Delete and Backspace no longer erase the selection while you type a value. Enter, Escape, the key of a tool or a click ends the typing. Turning the view does not.
- A double-click with Push/Pull repeats the last distance, or does nothing if there is none, also when the hand moves a little between the clicks. It used to push the face by a fraction of an inch.
- A stray digit no longer stops the keys of the tools from working, and choosing a tool empties the measurements box. After you close Units or Theme without a choice, the keys go to the model again.
- When Plumbline cannot start, the page says why and what to do: the browser draws no 3D because WebGL 2 is off or missing, a part did not load, or JavaScript is off. It used to stay on "Loading the kernel…" without a word.
- A model that cannot be shown no longer replaces yours when you open it, and no longer stops Plumbline at every later visit. The model in the browser stays as it is, and you can download it.
- When the browser takes the 3D view away, for example after the graphics driver restarts, a message says so and the view comes back by itself. It used to stay blank until you moved it.
- Undo of Open brings back the units of the model as well.
- The line at the bottom that says what an edit did, or why it was refused, shows in narrow windows too, and long messages show whole.
- A typed text with two possible meanings no longer draws a wrong size. In Rectangle, `2,4;3,5` drew 2 by 4, `1,5m` drew 1 by 5 and `3,5,2` ignored the last number. Text that cannot be read, or has two meanings, now stays in the box, marked, and the message says why, with an example.
- A color in a file could put content of its own into the page. Now only a color is accepted as paint.
- Follow Me keeps a profile as you drew it, such as a molding, a gutter or a round rail, along open and closed paths with straight edges. It used to turn, mirror or move most profiles that are not square, and to spoil a corner of some closed paths, without a word. What it cannot do right it now refuses, and says why: a profile that has a hole, is not square to its path, stands past its end, or is too large for its corners and gaps.
- Inside a group that was stretched along one axis, the panel showed wrong sizes, and circles came out as ellipses. Now the panel shows none and says why, Circle and Arc are refused, and a message says when another tool gives a different size than you asked for.
- Every button works from the keyboard: Enter and Space press the one that has the focus, and it keeps the focus. The arrow keys step through Units and Theme. After a click with the mouse, the keys go to the model as before.
- While you edit a group, clicks reach it through the faded parts in front of it. The corners and edges of faded parts still give points to snap to, and Push/Pull still ends flush with their faces. Where a faded face covers the group, "On Face" now means the face of the group.
- Push/Pull, Offset and Follow Me name the group when you click a face inside one, and a double-click there opens the group. They used to say "Click a face".
- Subtract no longer deletes the second group when the two do not overlap. It is refused, with the names of the groups, and so are a Union, an Intersect and an Explode that would change nothing.
- Drawing a line, an arc, a rectangle or a circle again over itself adds no step to undo.
- Pushing one part of a divided face, or walls around a divided floor, makes a solid. It used to leave an open shape that no window could be cut into. The other parts move into a group of their own, with the loose lines on them, and a message names it.
- When a push still leaves an open shape, for example because the face is joined to a wall or to a solid, a message says so, and how to get a solid.
- Grouping both halves of a divided floor leaves no extra face behind, and grouping or copying the ring around it takes none along.
- A double-click in the list of groups opens that group. It used to open nothing, open another group or paint the group.
- When you erase everything in a group and leave it, the group and its copies go from the list. Undo brings them back.
- The selection window no longer stays on the screen when the browser takes the pointer away while you drag.
- A double-click counts by when you clicked. On a slow computer, the work on the first click could hold up the second, and then both counted as single clicks.
- The red, green and blue axes are drawn in full. Parts of an axis, or all of it, were missing in many views, for example after zooming.
- Walls in the sun are lighter than walls in the shade. It was the other way round, because part of the light came from the side and not from above.
- The view stays sharp when you move the window to another screen or zoom the browser. It used to stay blurred until a reload.
- In a large model, an edit shows before its volume is worked out, and the drawing tools follow the pointer faster.
- A file or a stored model whose check never comes to an end can be canceled, and is given up by itself after 30 seconds without progress. It used to freeze the tab. Your model and the one in the browser stay as they are.

### Changed

- A double-click with Offset repeats the last distance too.
- In a browser whose language writes a decimal comma, `8,10` is refused in Rectangle. Type `8;10` for two sizes, or `8.10` for one.
- In meters and millimeters, a fraction needs its unit, as in `1/2"`. Without one it was read as inches.
- A typed length is at most 10 km.
- A saved file holds the model and not the steps that led to it, so it is smaller. The place of an erased face, and of an erased line that divided or closed a face, can still be in it. Saving a model that did not change gives the same file again, byte for byte.
- A count such as `5x` or `/5` is for the copy just made. After another edit it is refused.
- A tab opened by the link `?sample` or `?empty` is no longer autosaved. It never replaces the model that the browser keeps, unless you choose "Keep this model here".
- An edit that would reach more than 1,000,000 km from the origin is refused, because a model that large could not be opened again.
- In a model that was opened or restored, and in most groups, 42 steps can be undone. A new model keeps 48.

Rollback: safe

## The original modeler

The first Plumbline, as it was on 31 December 2026, before releases had numbers.
It has the tools of the [first prompt](docs/reviews/2026-12/founding-brief.md) and the [known defects](docs/reviews/2026-12/README.md) that the review found.
