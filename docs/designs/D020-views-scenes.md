# D020 Views: projection, scenes and sun

| | |
| --- | --- |
| Status | Proposed |
| Area | Modeling |
| Phase | 3 to 4 |
| Depends on | D002, D004, D007, D009, D010, D011, D012, D013, D014, D015, D016, D022, D024 |
| Addresses | 2026-12 review: VIS-2, BUG-12, FEAT-15, FEAT-16, UX-18, VIS-10, FEAT-2, FEAT-14, KA-17, VIS-21 |
| Tracking issue | [#25](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/25) |

## Summary

In parallel projection, one click away, Front, Top and the other straight-on views are true elevations and plans.
In two-point perspective, upright lines stay upright.
One camera module serves drawing, picking and snapping in all three projections, for models from 20 mm to several kilometers.
A person can stand in a room, look around and walk through the building.
A *scene* saves a view with its visible tags and display style, later its section and sun, and one key brings it back.
The site gets a position and a north angle, which place imported files and, with a date and time, the sun.

## Problem

- **No true elevation.** The only camera is a perspective one. In Front view the top of the deck shows (VIS-2), in Top view the ridge is longer than the eaves (UX-18), and no view prints to scale (FEAT-2).
- **Fixed limits.** The camera draws from 0.05 m to 4,000 m. A fitted site of 3 by 2 km is blank, and a 20 mm cube fits to 25 px (BUG-12). A 10 mm slab shows its underside through its top from 170 m (VIS-10).
- **Nothing to come back to.** There is no saved view, previous view, change of field of view or walking (FEAT-15).
- **No site.** A wall 5,200 km from the origin is drawn with no thickness (FEAT-16, KA-17), and the sun's direction is a constant, `SUN_DIR` (FEAT-14).

## Goals

1. In parallel projection, equal lengths across the view draw equal at any depth.
2. Every tool, snap and camera gesture works the same in every projection.
3. A 20 mm part and a 3 by 2 km site each fill the view, and a 10 mm slab does not flicker when seen from outside the model.
4. A person can stand in a room and walk to the next, by pointer or by keyboard.
5. A scene returns the same view on another machine.

## Non-goals

- Shadow quality, sky, ground, light strength, x-ray (UX-18) and other display styles: [D024](D024-visual-design-rendering.md).
- Hiding and isolating (UX-18): D016-3. Section planes: [D017](D017-sections.md). Scaled output and sheets: [D021](D021-drawings-output.md). Trackpad and touch: [D023](D023-touch-pen-trackpad.md).
- Film export, sun-hours analysis and maps.

## Design

### What stays the same

Orbit, pan and zoom act on the point under the pointer.
Fit and the 35° field of view stay, and a new document opens in perspective.

### One camera

**Decision: the camera is one plain value in the session, the same in every projection, and one module turns it into rays and pixels.**

```mermaid
flowchart LR
    actions[View actions] --> camera
    tools[Orbit, Pan, Walk] --> camera
    scenes[(Scenes in the document)] -->|show| camera[Camera<br/>in the session]
    camera -->|save| scenes
    camera --> mapping[Camera module]
    mapping --> draw[Drawing]
    mapping --> pick[Picking]
    mapping --> snap[Snapping, D014]
    scenes --> sheets[Sheets, D021]
```

```ts
// client/session
interface Camera {
  target: Vec3                 // the point looked at, at the middle of the view: meters, in the root's frame
  yaw: number; pitch: number   // radians: heading about Z, and tilt down from level, which is 0 in two-point
  height: number               // meters of model from the top to the bottom of the view, at the target
  projection: "perspective" | "two-point" | "parallel"
  fieldOfView: number          // radians, top to bottom; kept while the view is parallel
  shift?: [number, number]     // two-point only: how far the target lies right of and above the level line of sight, in heights
}
// The eye stands height / (2 · tan(fieldOfView / 2)) in front of the target, in two-point also off to the side by the shift.

// client/view/camera: pure functions of a Camera, a viewport size and the model's box. Loads in Node.
interface ViewMapping {
  ray(x: number, y: number): Ray                                // parallel: one direction, starting before the model
  project(p: Vec3): { x: number; y: number; behind: boolean }
  eye(p: Vec3): Vec3                                            // where p is seen from
  metersPerPixel(p: Vec3): number
  depth: { near: number; far: number }
}
```

- `ray`, `project` and `eye` are the `view` that [D014](D014-inference-guides.md)'s snaps read, and `eye` feeds `occluded` in [D007](D007-performance.md). No other module knows the projection.
- Into and out of parallel, what lies at the target keeps its size on screen.
- After each gesture the target takes the depth of the point that was under the pointer.
- [D012](D012-storage.md) remembers the camera per browser, and one in the earlier form is converted.

### Projection and standard views

**Decision: a standard view turns the camera and fits the model. The projection is a choice of its own, as in SketchUp.**

| Action | Looks | In parallel |
| --- | --- | --- |
| Front, Back, Left, Right, Top, and a new Bottom | Square to the model's axes | A true elevation or plan |
| Look at Face | Square to the selected flat face | The true elevation of a wall at any angle |
| Iso | From the nearest of the model's eight corners, the right one of two equally near, at a tilt of 19.5° | A tilt of 35.3°: a true isometric, with one scale on all axes |

- A button always shows the projection and offers all three. Going to parallel and back never turns the camera, and Iso again gives the other tilt.
- **Two-point.** Upright lines stay upright. The eye looks level from where it is, and the picture moves to keep its middle. From a tilt above 30° the eye first comes down to 30°, since steeper views look stretched. Pan moves the picture, and turning the view returns to perspective.
- A parallel view cuts nothing away. Looking inside takes Hide (D016) or a section plane (D017).
- Where the ground is seen edge-on, as in Front, a click in empty space lands on an upright plane facing the viewer (D014's last rank), where Rectangle and Circle draw.
- The view's name stands at the top left until the camera turns. Once north is set, an elevation adds its side, as in "Front (south)" (D021).

### Range and limits

**Decision: the depth range and the zoom limits follow the model, never a constant.**

| | Today | Rule |
| --- | --- | --- |
| Near plane, perspective | 0.05 m | Half the distance from the eye to the model's box or down to the ground, whichever is nearer, and less in a wide view. At least a tenth of the distance to the target, or 0.1 m if that is less. |
| Far plane, perspective | 4,000 m | None, so nothing is cut off |
| Range, parallel | None | The visible model |
| Closest zoom | Eye 0.08 m from a surface | A view 2 mm high, or 1,000 steps of single precision where that is more: 6 cm at 1 km from the origin, 1 m at 10 km |
| Farthest zoom | 3,000 m | 50 times the size of the visible model |
| Fit | A sphere of at least 0.5 m | The corners of the visible model's box, at any size |

Measured ([measurements](../reviews/2026-12/measurements.md)) on thin slabs from 170 m to 6.2 km: today's near plane drew 21% to 77% of the pixels wrong, these rules 0.3%, the least the test can show.

### Moving between views

**Decision: a jump to another view moves the camera in 250 ms, and at once when the system asks for reduced motion.**

- Any key or click ends the move at its goal.
- **Previous View and Next View** step through the last 32 views of the session. A jump, a drag, or a run of wheel turns less than half a second apart is one step. Undo never moves the camera.
- **Zoom to Selection** fits what is selected, or the model when nothing is. **Zoom In** and **Zoom Out** act about the middle of the view.
- **Field of View** takes an angle from 10° to 100°, in both perspectives.

### Inside a building

**Decision: three camera tools stand, turn and walk the eye, under the names SketchUp uses.**

| Tool | Does | Keyboard |
| --- | --- | --- |
| Position Camera | A click on a floor puts the eye 1.6 m above it. A drag also sets where to look. | Enter: at the middle of the view |
| Look Around | A drag turns the view about the eye. | Arrows |
| Walk | A drag walks: farther is faster. The eye follows floors, ramps and stairs, up steps of at most 0.5 m. | Up and Down walk, Left and Right turn |

- Walk stops 0.3 m from a surface. Alt walks through it.
- Three picks a step, at the knee, the eye and the floor, find walls and floors, at 0.02 ms each (D007).
- A typed length sets the eye's height, and an angle typed with its mark, `60°`, the field of view.
- Position Camera uses perspective and at least 60°: at 35° only 2.5 m of a wall's height shows from 4 m away.
- They pause the active tool, as [D015](D015-modeling-tools.md)'s other camera tools do.

### Site: origin and north

**Decision: geometry stays within 10 km of the origin, and two document settings say where on Earth the origin is and where north lies.**

```ts
// Settings keys reserved by D010, changed only by setSetting. Absent until the user or an import sets them.
"site.origin": {
  place?: Place                                                     // under "Sun"
  survey?: { east: number; north: number; height: number            // the origin's survey coordinates, meters
             turn: number                                           // radians: from the survey's north to the model's
                                                                    // green axis, clockwise seen from above
             system?: string }                                      // the survey's name, kept as text and never read
}
"site.north": number   // radians: true north, clockwise from the green axis seen from above. Absent: 0
```

- **Why 10 km.** Display positions are single precision, with steps of 1 mm at 10 km. The kernel is not the limit: a wall kept its volume within 4e-9 m³ at 5,200 km (measured).
- **Imports.** [D028](D028-interoperability.md)'s readers place content by `survey`. If a file lies beyond 10 km and no survey is set, its lower corner, rounded down to 100 m, becomes the survey origin, with a notice, so a second file lines up.
- **Models already far away.** A notice, `view.far-from-origin`, offers Move Near Origin. A new command, `moveModel { by }`, moves everything in the root by whole meters, locked objects included, and corrects `survey`, in one undo step. The kernel's `move` took 0.2 s on 2,400 faces and kept every id (measured).
- **North** is typed, or taken from two clicked points. It can differ from the survey's north.

### Scenes

**Decision: a scene is a document object that names a view. Showing one changes the session, never the document.**

```ts
// Envelope (D010): type "scene", name, parent = the root.
// matrix, rigid: origin at the camera's target, X to the right, Y up the view, Z toward the viewer.
interface SceneData {
  place: string                // where it stands in the list: a text that sorts between its neighbors' ("a0", "a0V",
                               // "a1"), so moving one scene changes no other, and two people can both add one (D032).
                               // Equal texts sort by id
  view?: Pick<Camera, "height" | "projection" | "fieldOfView" | "shift">
  hiddenTags?: Id[]            // every other tag shows. A set, like `sections`: members merge one by one
  style?: StyleChoice          // D024
  sections?: Id[]              // the active section planes, D017
  sun?: Sun
}
// An absent field leaves that part of the view as it is. Without `view` there is no matrix.
// Commands: addScene, changeScene, eraseScene. The last is refused while a sheet shows the scene (D021).
```

- **Panel.** A row of [D022](D022-interface-shell.md)'s panel table: add, show, update, rename, reorder, erase, and choose what a scene keeps. Page Up and Page Down show the previous and next scene.
- **Tags.** `hiddenTags` becomes [D016](D016-objects.md)'s `ViewFilter`. While it applies, the Tags panel changes this filter, not the tags. A button in the path bar, "Scene: Ground floor", leaves the scene.
- **Update.** Only Update changes a scene. It is marked when the view has moved on.
- **References.** Erasing a tag or a section plane takes its id out of every scene, in the same step. A tag made later shows in earlier scenes until they are updated.
- **Opening a document** shows the view this browser remembers, else the first scene, else Iso, fitted.
- **Sheets.** D021 can place a scene on a sheet at a scale, which replaces `height`.

### Sun

**Decision: the sun stands where it is at the site on a chosen date and time. Until a place is set, D024's fixed light stays.**

```ts
type Sun = { mode: "fixed" } | { mode: "real"; date: string; time: string }   // "2026-06-21", "10:00"
// Clock time at the site, summer time included. Session state, like the camera; a scene may keep it.
// base/sun: runs anywhere.
interface Place { latitude: number; longitude: number; zone: string }
// Radians, north and east positive; zone: "Europe/Berlin". The panel shows degrees.
function sunAt(place: Place, north: number, date: string, time: string):
  { azimuth: number; altitude: number; direction: Vec3 }   // radians; direction in the model's axes, toward the sun
```

- **Own formula, about 15 lines.** Over 100,000 random places and times from 1950 to 2100 it stayed within 0.015° of an astronomy library (measured).
- **Place.** The user picks a city from the public-domain time-zone list (312 rows, 3.6 kB compressed), or types latitude, longitude and a zone. No service is asked, and `_headers` switches the browser's own location off.
- **Panel "Sun and site".** Place, north with a compass, date with buttons for the 21st of March, June, September and December, and a slider from sunrise to sunset. It shows the clock's offset, "UTC+2", and says when the sun is down.

## Decisions

Rows 2 and 7 follow SketchUp's own web viewer ([measurements](../reviews/2026-12/measurements.md#d024-a-backdrop-for-three-projections)).
Not verified: what the other rows assume about SketchUp.

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | One camera value, a target and a height, for every projection | Scenes store the same numbers. | Two cameras kept in step. |
| 2 | No standard view goes to or from parallel, and Iso takes SketchUp's corners and tilts. | The owner chose SketchUp's behavior (D000 rule 3). | Straight-on views that switch to parallel by themselves (VIS-2). One tilt for both. |
| 3 | The depth range follows the model. | It needs nothing special of the device. | A reversed depth buffer (VIS-10): it passed the same test, but needs a browser extension. |
| 4 | Geometry stays near the origin, and the survey position is a setting. | Display is single precision (FEAT-16). | Survey coordinates in the geometry, with the display shifted to hide it. |
| 5 | Showing a scene changes only the session. A scene keeps hidden tags, not hidden objects. Departs from SketchUp, where it changes the model's tags. | Scenes work in read-only documents, and undo holds only edits. | Changing the tags' own state. |
| 6 | Our own sun formula and a city list | Small, exact enough and offline. | A library. A place search over the network (owner decision 2). |
| 7 | Two-point moves the picture. | The model stays in view. | Only leveling the eye, as SketchUp does: from above, the model leaves the picture. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | The type `scene` and the two `site` settings go into [D011](D011-file-format.md)'s open places, so earlier releases keep them. |
| Performance | A camera change does no work on the model, so D007's orbit budget holds. |
| Security and privacy | A place and survey coordinates tell where a project is. The privacy page ([D008](D008-security-privacy.md)) names them. |
| Accessibility | Every view and walk works from the keyboard. [D025](D025-accessibility-i18n.md) announces the scene shown. |
| Help and documentation | The user guide explains views, walking, scenes and sun. The [glossary](../glossary.md) gains scene and survey origin. |
| Tests | The camera module and the sun run in Node, the sun against stored reference values. Each tool's scenario also runs in the other two projections, and the test hook's `session()` gains the camera. |
| Kernel | `move`: experimental, stable by 2027-Q2. Without it, the notice offers no move. |

## Risks

| Risk | Response |
| --- | --- |
| Not verified: depth on a real graphics processor. | D006-5's hand check gains the thin slab. |
| Time-zone answers are checked in Node only. | The panel shows the offset it used. |
| Not verified: how walking feels, and its cost in a browser. | D020-6 is tried on the sample house before it ships. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D020-1 | The camera value and the camera module, for all three projections; drawing, picking, snapping and gestures use it | 3 | M | D002-8, D002-9, D012-10 | In Node 1,000 points pass through `project` and `ray` and return in each projection, and every camera scenario passes unchanged. |
| D020-2 | Parallel and two-point: button, Iso at the nearest corner, Bottom, Look at Face, the view's name, drawing in an upright view | 3 | M | D020-1, D002-10, D024-12 | In parallel, the sample's ridge and eaves have equal length in Top view, and the axes one scale in Iso from each corner. In two-point every upright edge is upright to a tenth of a pixel. Each tool's scenario passes in both, and a rectangle drawn in empty space in Front stands upright. |
| D020-3 | Depth range, zoom limits and fit from the model's size | 3 | M | D020-1, D024-12 | BUG-12's site and 20 mm cube each fill the view, and VIS-10's slab shows no blue pixel at 170 m. |
| D020-4 | Moves between views, Previous and Next View, Zoom to Selection, Field of View | 3 | M | D020-2, D020-3 | Previous View returns the exact camera after a jump, a drag and a run of wheel turns, and with reduced motion a jump takes one frame. |
| D020-5 | Site settings, the far-from-origin notice, `moveModel`, north from two points | 3 | M | D004-6, D009-4, D010-7, D011-8, D022-5 | FEAT-16's wall, moved near the origin, shows its thickness, its corners keep their survey coordinates, and undo restores it. |
| D020-6 | Position Camera, Look Around and Walk | 3 | M | D020-4, D007-4, D013-6, D015-3 | By keyboard alone a test climbs the sample's porch, enters by the door and stops at the back wall. |
| D020-7 | Scenes: object, commands, panel, keys; view, tags and style; the opening rule | 3 | L | D020-4, D010-7, D011-8, D012-10, D016-4, D022-4, D024-6 | A scene saved in one browser opens in another with the same camera, tags and style, and showing it leaves the document version unchanged. |
| D020-8 | Sun by place, date and time, its panel, and scenes that keep it | 4 | L | D020-5, D020-7, D007-9, D024-2 | For ten stored places and times the shadow of a post falls within 0.1° of the reference, and a scene returns its sun. |

## Open questions

None. The owner answered the only one (decision 2).
