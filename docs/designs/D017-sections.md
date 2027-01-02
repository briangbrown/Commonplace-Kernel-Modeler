# D017 Section planes and working inside

| | |
| --- | --- |
| Status | Proposed |
| Area | Modeling |
| Phase | 4 to 7 |
| Depends on | D003, D004, D007, D008, D010, D011, D012, D014, D015, D016, D018, D020, D022, D024, D028 |
| Addresses | 2026-12 review: FEAT-1 |
| Tracking issue | [#22](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/22) |

## Summary

A section plane cuts the building open: one side disappears, and what the plane cuts through is filled.
Clicks, snaps and selection follow what is shown, so a room can be worked on as if the roof were off, and the model does not change.
The fill is computed from data the client already holds, because the kernel has no section cut and its nearest substitute takes seconds.
Planes are saved, named and kept by scenes, and one action makes a floor plan for each level.
Drawings receive an exact cut, made by the kernel.

## Problem

- **The inside is out of reach (FEAT-1).** Sixty wheel steps at the sample's front wall left the eye 0.095 m outside it. To reach a room, the user must move the roof or pass the camera through a window.
- **Hiding is half the answer.** It removes a roof, but not half a wall.
- **No plan or section** can be shown or drawn, although architects hand over both (FEAT-2).
- **The kernel has no verb for it** (KA-10). Subtracting a large box from copies of the sample's nine bodies worked, in 0.4 to 0.6 s (FEAT-1).

## Goals

1. One plane opens any room of the sample, and its floor and walls can be drawn on, pushed and snapped to.
2. A moving plane keeps D007's orbit budget, and cut solids look solid.
3. At the House size the computed fill appears within 0.5 s after the plane stops.
4. What is cut away is never clicked, snapped to or selected by accident.
5. A scene brings a plan or section back, and a drawing shows it exactly.

## Non-goals

- Hiding, isolating and tags: [D016](D016-objects.md). Walking inside: [D020](D020-views-scenes.md). Display styles: [D024](D024-visual-design-rendering.md).
- Sheets, line weights and drawing files: [D021](D021-drawings-output.md). Review mode on tablets: [D023](D023-touch-pen-trackpad.md).
- Planes that cut one component only (Decision 4), stepped cuts, hatch patterns, and turning a cut into lines and faces of the model.

## Design

### What stays the same

A plane never splits a face or changes a volume, and model exports write the whole model.

### The plane

**Decision: a section plane is a document object that belongs to the root and cuts the whole model. Which planes cut now is session state.**

```ts
// Envelope (D010): type "section-plane", name, parent = the root always.
// matrix, rigid, reads like a scene's (D020): origin on the plane, X to the right, Y up, Z toward the viewer.
// What lies on the Z side is cut away.
interface SectionData {
  level?: { tag: Id; above: number }   // a floor plan: meters above that level's elevation (D016)
}
// Commands: addSection { name, matrix, data }, changeSection { section, name?, data? }.
// transform and erase already take placed objects (D014-7).

// client/session
interface SectionState {
  active: Id[]          // the planes that cut now: none to six
  trial?: { matrix: Matrix; replaces?: Id }   // a plane being placed, dragged, or tried in review mode (D023):
                        // not in the document. While a saved plane is dragged, it stands in for that plane
  frames: boolean       // whether the planes' own frames are drawn
}
```

- Elsewhere a document therefore opens uncut, unless its first scene cuts it (D020). Each browser remembers its active planes with the camera (D012-10).
- Erasing a plane takes its id out of the session and every scene, in the same step.

### Placing and moving one

**Decision: the Section Plane tool takes two clicks, for direction and position, and the model opens as the pointer moves.**

| Step | Pointer | Keys |
| --- | --- | --- |
| Direction | The plane lies on the face under the pointer. In open space it is level. | An arrow key sets it square to that axis ([D014](D014-inference-guides.md)'s lock) |
| Position | It slides along its own direction and takes every snap. | A typed length measures from the face, or from the ground in open space |

- The side toward the viewer is cut away. **Reverse Section** swaps the sides.
- A new plane is named "Section A", then "Section B", and becomes the only active one.
- Its frame surrounds the visible model, and a handle on it slides the plane with the Select tool. Hiding the plane hides the frame, not the cut.
- **Look at Section** faces the plane: in parallel projection a true section or plan. **Section Cuts** switches the active planes off and on.

### Showing the cut

**Decision: the graphics card clips the model while a plane moves, and the fill is computed when it stops.**

```mermaid
flowchart LR
    active[Active planes<br/>and visible objects] --> clip[Clip the model<br/>every frame]
    active --> kept[Test what is kept]
    active -->|"when at rest"| outline[Outlines from<br/>the read model]
    kept --> pick[Clicks, snaps,<br/>selection]
    outline --> fill[Fill and cut line]
    outline --> snaps[Snaps on the cut]
    active -->|"for a drawing"| exact[Kernel cuts<br/>throwaway copies]
    exact --> sheets[Drawings, D021]
```

**While it moves.** A look into a clipped solid meets the back of a face first.
So the backs of closed solids, drawn flat in the fill color, look like a filled cut.
Measured for this design ([measurements](../reviews/2026-12/measurements.md)) on the sample, in 36 views, 0.3% to 1.7% of the fill's pixels differed from the computed fill.
In the X-ray style, which leaves backs out, the fill appears only at rest.
Shadows wait until the plane stops, and then what is cut away casts none.

**At rest,** 100 ms after the last movement, computed outlines give the fill, a heavy cut line and points to snap to.
The work runs in idle time ([D007](D007-performance.md)), and after an edit only for what changed.
Fills are merged across objects, so they add a few draw calls, not one each.

| Rule | Why |
| --- | --- |
| A point on the plane, within 0.001 mm, counts as kept. | A plane at floor level shows the floor and cuts the walls that stand on it. |
| Only closed solids are filled: those whose every face edge joins two faces. An open one shows its cut line alone. | It has no inside. The kernel's own answer turns to "open" when a loose line touches a corner (measured). |
| Objects that D016's `visible` hides leave no cut. Reference content is cut. The ground, axes, guides and marks are not. | The cut shows what the view shows. |

### Where the outline comes from

**Decision: on screen the outline is computed from the read model, not by the kernel. For drawings the kernel cuts.**

```ts
// core/document/section: pure, loads in Node
interface CutPlane { section: Id | null; normal: Vec3; offset: number }   // cut away: where normal · p > offset
interface CutOutline {
  body: Id; closed: boolean
  loops: { points: Vec3[]; edges: (Id | null)[]; exact: boolean }[]       // edges: the edge each point lies on, if any
}
function cutOutlines(read: ReadModel, plane: CutPlane): CutOutline[]      // plane in the definition's own frame
```

A flat face gives straight pieces between the points where its edges meet the plane, and a curved face gives a path through its display triangles.
The pieces close into loops, one set for each solid.

| Measured | On screen, from the read model | For drawings, the kernel's `subtract` |
| --- | --- | --- |
| Solids with flat faces only | Equal to the kernel, to rounding | Exact |
| Solids with a curved face | Area within 0.6%, marked approximate | Exact |
| One definition of 99 faces | 0.7 ms | 0.41 s |
| 2,400 faces, 400 solids cut | 6 ms | 16.6 s |
| House, plan of one of four levels, 500 placements crossed | 42 to 357 ms | 21 s to 3.5 minutes (calculated) |
| Building, one of eight levels, 2,500 crossed | Up to 1.6 s | Up to 17 minutes (calculated) |

Copies at the same height share one cut, which gives the lower House time.
Seven shapes were compared in 31 cuts, and 2,000 random planes through five of them left every outline closed.
Outlines never enter the model, so the kernel still makes all geometry (D000 rule 4).
Not verified: a browser at House size, nested placements and spline surfaces.

### How a cut looks

**Decision: the display style fills cuts dark at first, as on a drawn plan, or in the solid's own material.**

- D024's `StyleLook` gains `cuts: "dark" | "material"`, which scenes and pictures keep.
- Its token table gains `section.fill`, at least 3:1 from a white face, `section.line` and `section.frame`.
- "Material" is the one that covers most of the solid's area, by [D018](D018-materials.md)'s `materialOf`.

### Working inside

**Decision: pointing sees only what is kept. Edits and measures take whole solids.**

| | With an active plane |
| --- | --- |
| Click and hover | Pass through what is cut away. On a cut surface they take the solid that is cut |
| Tools that need a face | Refuse a cut surface, and say to use a side of the solid |
| Snaps | None from what is cut away, and none behind a cut surface |
| Marquee, Select All, Fit | Leave out objects wholly cut away, and take one partly cut whole |
| Edits | Reach the part cut away too: a pushed wall moves at full height |
| Walk (D020) | Passes where walls are cut away |
| Sizes, model health, model exports | The whole model |

A line of sight crosses the kept space in one piece, however many planes cut.
D007's `pick`, `near` and `occluded` gain an optional argument, `cut: CutPlane[]`, and look only at that piece.
If that piece begins at a plane and the first face met is the back of a closed solid, the hit is on the cut surface, and `Hit` names the plane in a new field, `section`.

Three rows join D014's snap table:

| Snap | Rank | Shape | Exact |
| --- | --- | --- | --- |
| Corner of Cut: an edge passes through the plane | 2 | Cross | On straight edges and arcs |
| On Cut Line | 9 | Diamond | On flat faces |
| On Cut | 11 | Dot | Always |

`Snap.on` gains `{ section: Id }`.

**Decision: a shape begun on a cut surface is drawn in its plane, apart from the solid and in no group ([ADR-0051](../decisions/0051-no-automatic-groups.md)).**
Drawn into the solid, two of four rectangles left it open or with a wrong volume when they were pushed (measured).
So `insert` puts it beside the solid.

### Several planes and scenes

**Decision: choosing a plane makes it the only active one, and Ctrl (Command on a Mac) adds it, up to six.**
Two facing planes show a slice, and six box in one room.

- **Sections panel,** a row of [D022](D022-interface-shell.md)'s table: each plane with its switch, Rename, Reverse, Look at and Erase.
- **Scenes** keep the active planes in D020's `sections`.

### Floor plans from levels

**Decision: "Make Floor Plans" gives each level a plane 1.2 m above it and a scene that looks down on it, in one undo step.**

- In feet or inches the height is 4'.
- The scene, such as "Ground floor plan", is in parallel projection.
- **The link holds.** A command that changes a level's elevation moves its plan's plane in the same step, and sliding the plane changes `above`. Turning the plane or deleting the level ends the link.
- Levels that already have a plan are skipped.

### Drawings

**Decision: a section drawing takes its planes from a scene, and the adapter trims the solids they cross.**

The kernel's `viewDrawing` removes hidden lines, but accepts only kernel models.
So a new adapter function, `cutAway`, subtracts a large box from a throwaway copy of each crossed definition, with `exactOnly`, and names the faces in the plane for D021 to fill.

- Objects wholly on either side need no kernel call.
- Loose edges come off the copy first, because with one the kernel refused the cut (measured). Their kept parts go to the drawing as a model of their own.
- It runs in [D008](D008-security-privacy.md)'s runner with Cancel, because a large plan can take minutes.
- If the kernel refuses a definition, the drawing shows only its on-screen outline and fill, and the loss report ([D028](D028-interoperability.md)) names it.

## Decisions

Not verified: what these rows say about SketchUp.

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Section planes join Plumbline. Follows [ADR-0036](../decisions/0036-beyond-the-founding-brief.md), which added them (owner decision 8). | Interiors, plans and sections depend on them. | Hiding only. |
| 2 | On screen the outline comes from the read model. | Milliseconds, not seconds. | The kernel's `subtract` at rest, as FEAT-1 proposes. The graphics card alone (VIS report, O11): no outline to snap to. |
| 3 | Drawings use `subtract`. | `viewDrawing` needs models, and arcs stay arcs. | Waiting for a section verb. |
| 4 | Planes belong to the root. Departs from SketchUp, where a plane in a group cuts that group (D000 rule 3). | One set of planes serves every draw call. | A plane in any definition. |
| 5 | Which planes cut is session state. | Looking is no edit, and works in read-only documents. | A saved "active" mark. |
| 6 | Several planes may cut together. Departs from SketchUp's single one (D000 rule 3). | A slice, or a box for one room. | One at a time. |
| 7 | Floor plans stay tied to their level. | A changed level must not leave a wrong plan. | A plane made once and left. |
| 8 | A shape on a cut surface stays loose, apart. | The solid stays whole. | A group. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | One object type in [D011](D011-file-format.md)'s open places, which earlier releases keep. `cuts` is added to D024's style data. |
| Performance | D007's benchmark gains two House cases: the drag within the orbit budget, and the fill within 0.5 s with no task over 50 ms. |
| Security and privacy | A cut hides nothing from whoever receives the file or a review copy ([D032](D032-sharing-history.md)), and the guide says so. |
| Accessibility | The tool works by arrow keys, typed length and Enter. A heavy line marks a cut, not color alone. [D025](D025-accessibility-i18n.md) announces the active planes. |
| Help and documentation | A guide page, "See and work inside". The [glossary](../glossary.md) gains active plane, trial plane and cut surface. |
| Tests | Outlines against the kernel's cut, random planes in [D005](D005-quality-engineering.md)'s nightly run, reference pictures of a plan and a section. |
| Kernel | On screen: none beyond D003's read model. Drawings: `subtract` with `exactOnly`, `draw.cuboid`, `erase` and `Model.clone`, experimental, stable by 2027-Q2, verified for this design at 2,400 flat faces and on five shapes with curved faces. Without them, drawings show outlines only. Missing: a section verb, on [D003](D003-kernel-boundary.md)'s request list. |

## Risks

| Risk | Response |
| --- | --- |
| Not verified: how two overlapping solids look when cut. | At rest, fills are drawn in a fixed order. |
| Not verified: the cost of clipping on a real graphics card, or a pause at the first plane. | A hand check on D007's reference device. |
| Display triangles and edge points of a torus lay 2.3 mm apart, so an outline might not close. | Ends join within 5 mm. An outline still open is drawn as a line and logged. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D017-1 | The section plane, its tool, frame and handle; the clipped view with the moving fill; clicks, snaps, selection and shadows that follow the cut | 4 | L | D007-9, D012-10, D014-7, D015-4, D016-3, D020-4, D024-5 | With the sample cut at a typed 4' and no group entered, each of FEAT-20's 25 clicks from Top selects the floor, no point above the cut is offered, Select All leaves out the roof, and a drag of the plane calls no kernel verb. |
| D017-2 | Outlines and fill at rest, the cut line, the three snaps, and `cuts` in the display style | 4 | L | D017-1, D007-8, D018-3, D024-6 | Outline areas match the kernel's within 1e-9 on flat shapes and 1% on curved ones, a rectangle drawn and pushed on a cut wall leaves the wall closed, and the House cases meet their budgets. |
| D017-3 | Several planes, the Sections panel, scenes that keep planes, and floor plans from levels | 4 | L | D017-2, D016-4, D020-7, D022-4 | Six planes box in one room, a scene opened in another browser shows the same cut, and raising a level by 0.5 m moves its plan in one undo step. |
| D017-4 | `cutAway` for drawings, in the runner, with its register row and probe | 7 | L | D017-3, D003-9, D008-7, D028-1 | The sample cut at y = 1.8 m gives the three areas of the FEAT report, a round wall's cut has true arcs, a loose line in the root does not stop the drawing, and Cancel ends a House plan. |

D021's section drawings need D017-4.

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | How high do floor plans cut? | 1.2 m, or 4' in feet. 1.0 m. Ask each time. | 1.2 m, or 4'. |
| 2 | How are cuts filled at first? | Dark. In the material. | Dark: it reads as a drawn plan. |
| 3 | May several planes cut at once? | Up to six. One. | Up to six, with one as the default. |
