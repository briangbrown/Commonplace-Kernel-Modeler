# D014 Inference, guides and drawing axes

| | |
| --- | --- |
| Status | Proposed |
| Area | Modeling |
| Phase | 3 |
| Depends on | D002, D003, D004, D007, D009, D010, D011, D013, D016, D022, D029 |
| Addresses | 2026-12 review: FEAT-4, A11Y-25, BUG-23, UX-16, BUG-20, VIS-23 |
| Tracking issue | [#19](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/19) |

## Summary

Each kind of snap becomes one row of a declared table, tested without a page.
New snaps find parallels, perpendiculars, tangents, extensions and intersections.
The drawing axes turn to a face, an edge or the open group, so an angled building is drawn as easily as a square one.
Tape Measure and a new Protractor leave guides: construction lines and points that are saved, snapped to, and hidden or erased together.
Axis locks act wherever they claim to, and a click that cannot place a point says why.

## Problem

- **Angled buildings (FEAT-4).** `infer` knows only the model's three axes. On a box turned 30°, Rectangle drew sides at 0° and 90°. No snap says "perpendicular", and Tape Measure leaves nothing behind.
- **Locks that do nothing (UX-16).** Rectangle, Circle and Push/Pull ignore an axis lock, as does Rotate once its center is set. The arrow keys report one all the same.
- **Dead clicks (A11Y-25).** A rectangle's second corner snaps onto an axis through the first, one side is zero, and the click is ignored without a word.
- **Runaway distances (BUG-23).** Seen from Top, one pixel of movement put a line's end 24' higher.
- **Hidden points (BUG-20).** `isVisible` forgives 0.2% of the distance, so from 90 m the back corner of a 6" wall is offered through the wall.
- **A stale marker (VIS-23).** `showSnap` places the marker once, and a pan or Zoom to fit leaves it behind.

## Goals

1. On a box turned 30°, lines, rectangles and typed points follow its sides after one extra action at most.
2. Every snap is one table row with a test in Node.
3. Every drawing click places a point or says why not.
4. A lock is reported only where it acts.
5. Guides are saved with the document, and can be hidden or erased in one action.

## Non-goals

- The index: [D007](D007-performance.md). The read model: [D003](D003-kernel-boundary.md). The tool contract and a rotated-rectangle tool: [D015](D015-modeling-tools.md).
- The look of markers, axes and guides: [D024](D024-visual-design-rendering.md). Views: [D020](D020-views-scenes.md). Reach for fingers and pens: [D023](D023-touch-pen-trackpad.md).
- Snaps to section cuts: [D017](D017-sections.md) adds rows. Reference content has the read model's shape ([D028](D028-interoperability.md)), so these rows find it.
- Lasting relations, such as staying parallel after an edit.

## Design

### What stays the same

Today's snaps keep their names, order and reach: 11 px for points, 8 px for lines.
Resting on a point for 260 ms remembers it. One taken by key ([D025](D025-accessibility-i18n.md)) is remembered at once.

### One table, one engine

**Decision: a row of the snap table proposes points, lines or surfaces; one engine crosses, filters and ranks them.**

```mermaid
flowchart LR
    pointer[Pointer] --> index[Spatial index, D007]
    index -->|"near points, edges, face"| rows[Snap rows]
    axes[Drawing axes] --> rows
    guides[Guides] --> rows
    memory[Remembered points<br/>and edges] --> rows
    rows --> cross[Cross the lines<br/>within reach]
    cross --> trust[Drop hidden and<br/>end-on points]
    trust --> rank[Rank, then<br/>apply the lock]
    rank --> snap[Snap]
    snap --> tool[Tool]
    snap --> marker[Marker]
```

```ts
// client/tools/snaps: loads in Node. World coordinates, meters.
interface SnapDeclaration {
  id: string; title: string; summary: string   // "edge.midpoint", "Midpoint". Ids are never renamed.
  rank: number                                 // lower wins; at equal rank, the nearest on screen
  reach: number                                // CSS px for a mouse; D023 may widen it
  shape: SnapShape                             // the marker's shape, drawn by D024
  propose(input: SnapInput): SnapProposal[]    // each a point, a line, an arc or a plane, as plain data
}
interface SnapInput {
  pointer: { x: number; y: number }
  // All a row knows of the camera, so snaps work the same in perspective and in parallel projection.
  view: { ray(x: number, y: number): Ray; project(p: Vec3): { x: number; y: number }; eye(p: Vec3): Vec3 }
  near: Near[]                                 // what the index found within reach, with its read-model records;
                                               // asked once per pointer move, and the model is never scanned
  guides: Guide[]
  axes: Axes
  remembered: { points: Vec3[]; edges: Line[] }    // at most four points and two straight edges
  aim: Aim
}
// What a tool's step asks for. D015's tool contract carries it, beside D013's Measure.
interface Aim {
  start?: Vec3                                 // where a line, move or measurement begins; a rectangle has none
  within?: { point: Vec3; normal: Vec3 }       // the answer is put on this plane: Rectangle, Circle, Rotate
  along?: { point: Vec3; direction: Vec3 }     // the answer is put on this line: Push/Pull
  lock: "direction" | "plane" | "none"         // what an arrow key means in this step
}
interface Snap {
  id: string                                   // the row that won
  point: Vec3 | null                           // null: nothing can be placed here, and `why` says so
  why?: Message                                // D009
  on?: EntityRef | { guide: Id } | { axis: "x" | "y" | "z" }   // what the point lies on, for the tool (D010)
     | { section: Id }                         // from D017-2: the cut surface of that plane
  lean: Vec3[]                                 // where the dashed helper lines start
  exact: boolean
}
```

- Formulas in `base` cross lines and arcs, because the kernel's `intersectEdges` reads one model and cannot cross two groups. They find points only.
- Assumption: the read model gives lines, arcs, planes, cylinders and cones exactly. The [trial of D003-5](../reviews/2027-01-read-model-spike/README.md) confirmed it.

### Snaps and their order

**Decision: the new snaps join today's order without changing it.**

| Rank | Snap | New |
| --- | --- | --- |
| 1 | Endpoint, the axes' origin, a guide point | Guide point |
| 2 | Intersection of two edges or guides | Yes |
| 3 | Midpoint | |
| 4 | Center of a circle or arc | |
| 5 | Where a line from the start meets a near edge squarely, or touches a near arc | Yes |
| 6 | Where a direction of rank 8 crosses an edge or a guide | For the new directions |
| 7 | On an axis from the start, level with a remembered point | |
| 8 | A direction from the start: an axis; parallel or perpendicular to a remembered edge; square to the face it stands on; straight on from an arc's end | All but the axes |
| 9 | On an edge, on a guide | Guide |
| 10 | On an axis through a remembered point; on the extension of a remembered edge | Extension |
| 11 | On a face | |
| 12 | On the axes' red-green plane, today the ground. Seen edge-on, the upright plane facing the viewer (D020). Out of its reach, a plane facing the viewer | |

A straight edge is remembered when the pointer rests on it or the step starts on it, until the tool changes.
Parallels and perpendiculars lie in the plane being drawn on.
The new snaps use shapes [D024](D024-visual-design-rendering.md) draws: a square for a guide point, a cross where two lines meet, else a diamond (today's dot until D024-5).

### Points the user can trust

**Decision: a hidden or badly defined point is not offered, and a click that places nothing says why.**

| Case | Rule |
| --- | --- |
| A point behind a face (BUG-20) | Hidden when a face is nearer to the eye by more than 0.01 mm, or a millionth of the distance if that is more. |
| A line seen end-on (BUG-23) | Within 15° of the line of sight, at its start or at the pointer, the pointer gives no distance along it. The message `snap.end-on` ([D009](D009-errors-recovery.md)) asks for a typed distance, a snap or another view. |
| A rectangle without area (A11Y-25) | The second corner takes no snap measured from the first, even if that corner is remembered. If a snapped point leaves a side at zero, `snap.no-area` says so. |
| A surface or curve without an exact form in the read model, such as a sphere | The marker says "approximate" until the pointer rests for 100 ms and the core gives the exact point. A click waits for it. |

- **Hidden.** The rule goes into D007's `occluded`, with distances from exact surfaces. A face known only by its display mesh keeps today's tolerance. Measured for this design ([measurements](../reviews/2026-12/measurements.md)): in 160,000 tests on two thin walls this rule made no error, and today's made 15,343. Not verified: curved faces.
- **Exact.** One query is new, a row of [D029](D029-scripting-headless.md)'s query table: `{ type: "pointOn", ref, near }` gives the exact point nearest to one on the display mesh. Display points up to 5.3 mm off came within 1e-14 m of a sphere and a torus (measured).

### Locks

**Decision: each step of a tool declares what a lock means, and an active lock is always shown.**

| Step | Arrow keys: Right red, Left green, Up blue | Shift, while held |
| --- | --- | --- |
| The next point of Line, Arc, Move or Tape Measure | Keep to that axis | Keeps the direction now shown |
| Rectangle, Circle, Protractor, and Rotate before it turns | Draw in the plane square to that axis | Keeps the plane of the face under the pointer |
| Any other | The tool's own meaning, as in Walk, or nothing | The tool's own meaning |

- **Down** locks parallel to the remembered edge, then perpendicular, then nothing. With no remembered edge it clears the lock, as today.
- With no lock, the plane of a rectangle or circle is chosen as today.
- A lock ends as today: the same arrow again, Escape, or a change of tool.
- While a value is typed, the arrow keys edit it (D013).
- An indicator before the hint, such as "Locked: X (red)", has a button that clears it.

### The marker

**Decision: the marker belongs to a point in the model, and is drawn again with every frame (VIS-23).**
Inference runs again when the camera stops, after a commit or undo, and when the lock or axes change.

### Drawing axes

**Decision: the drawing axes are session state, kept for each definition in its own frame, and start as the definition's own axes.**

```ts
interface Axes { origin: Vec3; x: Vec3; y: Vec3; z: Vec3 }   // unit vectors at right angles: red, green, blue
// session.axes: Record<Id, Axes>, in the frame of that definition. No entry: its own axes.
```

| Action | Result |
| --- | --- |
| Enter a group or component | Its own axes, turned as it is turned. Leaving restores the outer ones. |
| Align Axes, on a level or upright face | Blue stays up. Red follows the face's longest straight edge, or runs level along an upright face. |
| Align Axes, on a sloped face | Blue is square to the face, and red runs level in it. |
| Align Axes, on a straight edge | Red follows the edge, and blue stays as near to its direction as it can. |
| Axes, a new tool in D015's table | Three clicks: the origin, the red direction, the green side. |
| Reset Axes | The definition's own axes. |

- **What follows them:** axis snaps, locks, the plane used in open space, Tape Measure's red, green and blue parts, and D013's typed points.
- **Rectangle and Circle** follow the edge of the face on which they start, else the drawing axes. At a corner, an edge along a drawing axis wins, then the longer one. After an arrow key they follow the axes.
- **Turned axes show** at their origin, and the indicator says "Axes turned", with Reset.
- **Not in the file.** They are remembered per browser, with the camera (D012-10).
- **Groups keep them.** A group or component made while the axes are turned takes their directions, for whoever enters it. The command carries them. [D016](D016-objects.md) sets the origin.

### Guides

**Decision: a guide is a document object of type `guide`: an endless line or a point, placed by its matrix alone.**

```ts
interface GuideData { shape: "line" | "point" }
// Envelope (D010): parent is the open definition; matrix must be rigid, and is made so again after a stretch.
// A line runs through the matrix's origin along its first axis. A point lies at the origin.
// Commands: addGuide { parent, shape, matrix } and eraseGuides { parent }.
// erase, transform and arrayCopies also accept placed document objects, of any type.
```

| Tape Measure: first click | Leaves after the second click |
| --- | --- |
| On a straight edge away from its ends, on a guide line or on an axis | A guide line parallel to it, through the second point or at the typed distance |
| On a point | A guide point, unless the second click is on an existing point |
| On a face or in open space | Nothing |

- With Ctrl or Option it only measures.
- **Protractor,** also new, takes a center, a base direction and an angle, in steps of 15° or typed, and leaves a guide line. A slope such as `6:12` is an angle too.
- A value typed right after either tool corrects the guide just made (D013).
- Guides can be selected, moved, copied, erased and tagged. They move with geometry that is grouped or exploded (D010).
- **Show guides** in the View menu is session state. **Erase guides** removes every guide of the open definition in one undo step.
- Guides show, and are snapped to, only in the open definition and those around it. They need no index: testing 1,000 took 0.14 ms (measured).
- Drawings and exports leave them out.

## Decisions

Not verified: what these rows say about SketchUp.

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Rows propose, one engine crosses and ranks. | A new line crosses all others without more code. | A function per combination, as in `infer`. |
| 2 | The client computes snaps from exact definitions; the core is asked only for the rest. | One `pickFace` took 1 ms at 2,400 faces (measured for D003), and no query crosses two groups. | The kernel's exact queries for every snap (KA report, Opportunities). |
| 3 | Hidden points by exact distance with a small tolerance. | No error (measured). | Face identity (BUG-20): it changed no result. |
| 4 | No pointer distance within 15° of the line of sight. | There one pixel already counts four times what it does on a line seen square. | A cap on length per pixel (BUG-23): still a guess. |
| 5 | Drawing axes are session state. | Turning them is no edit, so it needs no undo step and two people cannot clash. | A document object or setting. |
| 6 | Rectangle and Circle follow the edge they start on. Departs from SketchUp (D000 rule 3). | No new gesture. A square building draws as before. | Turning the axes first, every time. |
| 7 | Guides are saved objects, and do not follow the edge they were measured from. Follows [ADR-0036](../decisions/0036-beyond-the-founding-brief.md), which added guides (owner decision 8). | Setting out needs them (FEAT-4). One that moves by itself would surprise. | Guides that follow. Temporary guides. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | One object type, `guide`, in D011's version 2. Readers that do not know it keep it. |
| Performance | Snapping must stay inside D007's 4 ms for a pointer move at the House size. |
| Security and privacy | None: guides pass the file's schema like any object. |
| Accessibility | Snaps and locks are named in words, never by color alone. [D025](D025-accessibility-i18n.md) announces locks. |
| Help and documentation | [D027](D027-documentation-system.md)'s generator can list the snap table's rows. The [glossary](../glossary.md) gains drawing axes, guide, lock, remembered edge and snap. |
| Tests | Each row in Node, against closed formulas; scenarios for locks, axes and guides. |
| Kernel | All experimental, stable by 2027-Q2. `projectToFace` and `edgePointAt`, for D014-9: verified for this design on a sphere of 4 faces, a torus of 16 and one Bezier edge; without them points stay approximate. `move`, for D014-6: verified for this design at 2,400 flat faces, turned in 0.3 s; without it a new group keeps the outer axes. |

## Risks

| Risk | Response |
| --- | --- |
| More snaps compete, and the marker jumps. | Most new directions come only from remembered edges. |
| Not verified: that 15° suits every view. | One constant, tried on real models in D014-2. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D014-1 | Snap table and engine, with today's snaps as rows | 3 | L | D002-9, D007-4 | Each row passes its test in Node, and 1,000 seeded pointer positions on the sample give the same snaps as before. |
| D014-2 | Hidden points, end-on lines, rectangles without area, and the marker | 3 | M | D014-1, D009-4 | BUG-20's corner is offered at none of its four distances, each move of BUG-23 places nothing and says why, two corners in line give a message, and after a pan or Zoom to fit the marker is on its point. |
| D014-3 | Remembered edges and the new snaps | 3 | L | D014-2 | Square to an edge of a box turned 30° the marker says "Perpendicular to Edge", and D007's pointer cases stay in budget. |
| D014-4 | Locks per step, the Down arrow, and the indicator | 3 | M | D014-3, D015-3, D022-3 | In open space Right draws a rectangle upright and Up level, a step without locks reports none, and the indicator goes when the tool changes. |
| D014-5 | Drawing axes: Align, the Axes tool, Reset, and shapes that follow the edge they start on | 3 | L | D014-4, D016-2, D013-8 | On FEAT-4's box a rectangle, a locked line and a typed point follow its sides, entering a turned group turns the axes, and a reload keeps them. |
| D014-6 | Groups and components made while the axes are turned keep them | 3 | S | D014-5, D016-1 | A wing grouped at 30° keeps its shape and place, and shows its own axes when entered in another browser. |
| D014-7 | Guides and Tape Measure | 3 | L | D014-3, D010-7, D011-8, D013-7, D022-2 | A guide at a typed 3' from an edge survives save and open, is snapped to, moves with its group and is in no export, and one undo step brings back all erased guides. |
| D014-8 | Protractor | 3 | M | D014-4, D014-7, D013-8 | A typed `6:12` leaves a guide at 26.565°, and a line snaps along it. |
| D014-9 | Exact points where the read model has none | 3 | S | D014-2, D029-1 | On a sphere, a torus and a Bezier edge a clicked point lies within 1e-6 m of the true one. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Does Tape Measure leave guides by default? | Yes. No, only with Ctrl or Option. | Yes. Assumption: it is SketchUp's habit. |
| 2 | May a rectangle follow the edge it starts on? | Yes. No, only the drawing axes. | Yes. An arrow key returns to the axes. |
