# D019 Dimensions, text and quantities

| | |
| --- | --- |
| Status | Proposed |
| Area | Modeling |
| Phase | 3 to 4 |
| Depends on | D003, D004, D007, D009, D010, D011, D013, D014, D015, D016, D018, D020, D022, D024, D028, D029 |
| Addresses | 2026-12 review: FEAT-7, UX-19 |
| Tracking issue | [#24](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/24) |

## Summary

Dimensions, labels and named areas become part of the document, attached to corners, edges and faces, and follow edits.
Their numbers are read from the model each time they are shown, never typed or stored.
One set of rules counts volumes, areas and objects, so the info panel, schedules, scripts and exports agree.
A schedule is saved as a question, answered from the current model, and exported as CSV.
Whatever cannot be counted or followed is named, not hidden.

## Problem

- **Nothing stays.** `tools.tape` writes a distance to the status line, and the saved file has no place for a dimension or a note. Areas and volumes show only for the selection. Drawings without dimensions and room names cannot be issued (FEAT-7).
- **The panel misreports.** With nothing selected, `updatePanel` shows "Model", 174.38 ft³ and 16' by 12' by 8' for the sample (UX-19). Those are the loose walls: the whole model holds 888.54 ft³ ([measurements](../reviews/2026-12/measurements.md), D005).
- **It omits** floor area, height above ground and level (UX-19).

## Goals

1. After any edit, undo or redo, an annotation shows the true value of what it measures, or says that it lost it.
2. The rows of a schedule of objects, components or materials add up to the model's total.
3. Every total names what it leaves out.
4. The info panel, a script and a CSV file give the same number for the same thing.
5. At the House size, totals are right within 100 ms of the frame that shows an edit.

## Non-goals

- Sheets, and annotations on them: [D021](D021-drawings-output.md). This design supplies their content.
- Properties as data: [D016](D016-objects.md). Editable size, position and radius (UX-19): D022-9 in [D022](D022-interface-shell.md). The `~` on rounded values (UX-19): D013-4 in [D013](D013-units-typed-input.md).
- A floor area found unasked (UX-19): Plumbline cannot tell a floor from a table or a flat roof.
- Formulas, prices and spreadsheet files: a spreadsheet makes them from the CSV.

## Design

"Measured" means measured for this design ([measurements](../reviews/2026-12/measurements.md)).

### Annotations in the document

**Decision: every dimension, label and named area is one document object of type `annotation`, attached by D010's anchors.**

| Kind | Attached to | Shows |
| --- | --- | --- |
| Linear | Two points | The distance between them, or its part along a locked direction |
| Angle | A corner and a point on each arm | The angle on the side where the text stands |
| Radius | An arc or circle | Radius; for a full circle, diameter |
| Label | A corner, edge or face | Text, and values of that thing or of the object that holds it |
| Area | One flat face, or three or more corners in one plane | Name, number and area |

```ts
// `data` of a document object of type "annotation" (D010). The envelope holds:
//   parent:  the definition that was open, so a component's dimensions come with every copy
//   anchors: what is measured, in the table's order
//   matrix:  rigid; the annotation's plane, with X along its text. Only its directions count
//   name:    an area's name
type AnnotationData = {
  at: ("center" | number | null)[]     // one per anchor: an arc's center, how far along an edge (0 to 1),
                                       // or null for a corner or face
  stand: [number, number]              // where the line or text stands: meters from the first anchor, along X and Y
} & (
  | { kind: "linear"; alongX?: boolean; before?: string; after?: string }    // words beside the value
  | { kind: "angle" | "radius"; before?: string; after?: string }
  | { kind: "label"; parts: LabelPart[] }
  | { kind: "area"; number?: string; use?: string }    // use: "Living", "Circulation": what totals are grouped by
)
type LabelPart = { text: string } | { property: string }     // property: D016
  | { shows: "name" | "area" | "length" | "slope" | "height" | "level" | "material" }

{ type: "addAnnotation", parent, matrix, anchors, name?, data }
{ type: "changeAnnotation", object, matrix?, anchors?, name?, data? }    // D004's erase takes them too
```

- **An anchor names a face, edge or vertex, never an object** (D010). "The object" is the innermost one on its path.
- **The value cannot be typed over.** `before` and `after` add words, such as "2.400 m clear".
- **`stand` counts from the first anchor,** so a dimension line moves with its wall or group.

### Following an edit

**Decision: when a commit changes an entity, its place on the entity decides; when the entity was divided or replaced, the anchor's last point decides.**
D010 updates anchors at each commit, and D019-2 gives it this rule for annotations.

| The edit | The anchor | Measured |
| --- | --- | --- |
| Moves a corner | Goes with it | A 4 m box pushed by 1 m read 5 m, 4 after undo and 5 after redo |
| Lengthens an edge | Keeps its fraction | The middle stayed the middle |
| Changes an arc | Reads center and radius again | A round wall pushed 0.5 m read 1.5 m |
| Moves a face | Takes the matrix of a move. After any other edit, goes to the nearest point of the face | A point on a raised top rose with it. The surface's nearest point fell outside a face moved sideways or shortened |
| Divides an edge or face | Takes the piece at its last point, and a new fraction. A center takes any piece | The old id named only the first half, so the fraction alone would jump to the quarter point. Half circles kept the center |
| Replaces a corner | Takes the new one at its last point | A window pushed through a wall got new corner ids at the same points |
| Removes the entity | Detaches (D010) | A union that covered a corner removed its id |

A detached annotation stays, dashed, with "?" for its value.
One notice (`annotation.detached`) counts them and offers Show and Undo.
Dragging an end to a new snap attaches it again.

### Readings

**Decision: one pure function works out what an annotation says, for the view, drawings, scripts and the text outline.**

```ts
// core/document. Also the query `readings` (D029). Derived on demand, never stored.
interface Reading {
  object: Id; path: Id[]               // the placement it is read at
  value: Quantity | null               // D013's; null: lost, or without a single value
  points: Vec3[]; stand: Vec3; normal: Vec3     // in the model's frame
}
```

- **Measured where it stands,** through every placement on the path. A 2 m door in a copy at half size reads 1 m. A curve that is not round where it stands has no single radius, and shows "?".
- **Exact.** Points come from the read model's exact data (D003), areas from the core's measures (below), text from D013's `formatQuantity`.

### Showing them

**Decision: annotations are [D024](D024-visual-design-rendering.md)'s marks, with text of one size on screen and one style for each document.**

- **Marks.** Linear and radius use the kind `dimension`, angles `angle`. D019-3 adds to `dimension` the two lines back to the measured points, and a kind `label`: text with a leader line.
- **Hidden.** An annotation disappears with its tags, with what it measures (`visible`, D016), behind the model, and when its line is under 12 px on screen. "Show dimensions and text" in the View menu hides all, for the session.
- **In drawings,** a dimension or angle shows in the parallel views its plane faces, an area in plans, a label in any. D021 applies this and sets paper sizes.
- **Style** is the document setting `annotations.style`: line ends (tick, dot or arrow), text height on paper, and whether lengths show their unit. `formatQuantity` gains options to leave out the unit and the `~`, and to write an angle as a slope, `6:12`.

### Tools

**Decision: four tools, rows of [D015](D015-modeling-tools.md)'s table, each ending with a click for the text's place.**

| Tool | Clicks |
| --- | --- |
| Dimension | Two points, or one straight edge, arc or circle. Arrow keys lock the direction ([D014](D014-inference-guides.md)). Then Shift+click adds the next point of a string, on the same line |
| Angle Dimension | A corner and two directions, or two edges that meet |
| Text | What it points at. It suggests a face's area, an edge's length or an object's name |
| Area | A flat face, or corners until the first is clicked again. Then the name |

Dragging a finished annotation's text moves its `stand`.

### Named areas

**Decision: a named area stands on a face where one exists, and otherwise on corners, without drawing anything into the model.**
Walls are often groups on one floor slab, so no face has the room's shape.

- It counts the face without its holes, or the outline through the corners.
- If its face is divided, it keeps the piece at its last point, and a notice (`annotation.divided`) says "“Living” is now 18.200 m², from 30.000 m²".
- An outline that crosses itself is refused (`annotation.self-crossing`).

### How things are counted

**Decision: one module measures each definition once, and every total is made from those measures.**

| Number | Rule |
| --- | --- |
| Volume | Closed bodies only, scaled as each copy is. A closed hollow is subtracted, not counted as a solid. Open bodies are counted beside the total |
| Area | Every face. In a stretched copy flat faces stay exact (measured); curved ones come from triangles within 0.1 mm, marked `~` |
| Area by material | The faces that show the material, by `materialOf` ([D018](D018-materials.md)). A thin pane counts both its large faces |
| Count | Placements, nested ones included |
| Tag, level | From the object, else from what holds it. A named area without its own takes those of what it stands on. The nearest level wins |
| Size, height | The box around everything counted. Height is measured from the model's zero |

- **Each object counts only its own geometry.** What is nested in it has its own row, so rows add up. An object with two tags is in both tag rows, but once in the total.
- **Hidden objects** (`visible`) are left out and their number shown, unless a switch includes them. A hidden face of a shown object still counts.
- **Overlapping solids** each count in full.
- **Cost.** Measures are kept by definition version, and an edit measures only the definitions it changed, at idle, after its frame ([D007](D007-performance.md)). Measuring 2,400 flat faces took 37 ms, and areas by material over 2,000 copies under 1 ms. The House model would take about 0.3 s once, at opening (calculated, flat faces).

[D029](D029-scripting-headless.md)'s queries `summary` and `measure` answer from the same module.

### The info panel

**Decision: with nothing selected the panel describes the whole visible model, and with a selection exactly the selection.**

| Row | The sample, with nothing selected |
| --- | --- |
| Size, Height | The box of everything visible, and its lowest and highest points above zero |
| Volume | `~888.54 ft³` in 9 solids. An open body would add "1 open body not counted" |
| Objects | 8; with the roof hidden 7, and "1 hidden object left out" |
| Areas | Totals of named areas by use, once there are any |

A selected object also shows its level.
This replaces D022-9's remark about groups.
An old total is dimmed until the new one is ready.

### Schedules

**Decision: a schedule is a document object that stores what to list, never the numbers.**

```ts
interface ScheduleData {               // `data` of type "schedule"; not placed. Commands: addSchedule, changeSchedule, eraseSchedule
  rows: "object" | "component" | "material" | "tag" | "level" | "area"
  columns: (Column | { property: string })[]
  only?: { tags?: Id[]; use?: string[] }
  group?: "level" | "use"              // with a subtotal each
  hidden?: boolean                     // true: hidden objects count too
}
type Column = "name" | "number" | "use" | "level" | "tags" | "count" | "volume" | "area" | "perimeter" | "width" | "depth" | "height"

// The answer: the query `quantities` (D029), whose argument is a ScheduleData. SI values.
interface Table {
  columns: { id: string; title: string; kind: "text" | "count" | "length" | "area" | "volume" }[]
  rows: { cells: (string | number | null)[]; approximate: boolean; of: Id[][] }[]    // null: cannot be known. of: the paths counted
  totals: (number | null)[]
  leftOut: { hidden: number; open: number; lost: number }
}
```

The Schedules panel, a row of D022's table, starts with four: objects, components, materials and areas.
Choosing a row selects what it counts.
Loose geometry has a row, so the total is the model's.

### CSV

**Decision: CSV is a row of [D028](D028-interoperability.md)'s format table, fed by the same `Table`.**
The export's options name the schedule, and `ExportInput` gains an optional `table`.

- **Numbers** have four decimals, in meters or decimal feet. The heading holds the unit, "Area (m²)".
- **Form.** UTF-8 with a byte-order mark. In the comma number format, decimals use a comma and columns a semicolon. Not verified: how spreadsheets open both.
- **Text** that a spreadsheet would take for a formula stays text: names can come from someone else's file.
- **What was left out** goes to D028's loss report.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | A dimension's value cannot be typed over. Departs from D000 rule 3: SketchUp allows it (not verified). | A false number on an issued drawing is worse than none. | Free text in place of the value. |
| 2 | An anchor stores its place on the entity as well as a point. | Neither alone survives a stretch and a divide (measured). | The nearest point. A fraction alone. |
| 3 | A lost annotation stays, with "?". | The user decides what to do with it. | Erasing it. Keeping its last number. |
| 4 | One style for each document. | One change reaches all. | A style on each dimension. |
| 5 | Floor area comes from named areas. | A guess could be wrong unseen. | Adding all level faces that look up. |
| 6 | Nested objects have rows of their own. | Rows add up (goal 2). | Totals that include what is inside. |
| 7 | A schedule stores its question. | It cannot go stale. | A saved table. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | Types `annotation` and `schedule`, and the setting `annotations.style`, in D011's open places. An older release keeps them but updates only their points. On opening, a fraction that disagrees with its point is worked out again. |
| Performance | Targets, not measured: goal 5, and 500 annotations adding at most 4 draw calls and 1 ms a frame. Both join D007's benchmark. |
| Security and privacy | Text is drawn as text, within D016's length limit. CSV cells never become formulas. |
| Accessibility | Each reading is a sentence in [D025](D025-accessibility-i18n.md)'s text outline. Every tool works with typed points (D013-8). |
| Help and documentation | Guide pages "Dimension a plan" and "Areas and schedules", which mentions overlaps. The [glossary](../glossary.md) gains annotation, reading, named area and schedule. |
| Tests | [D005](D005-quality-engineering.md)'s random edits check goals 1 and 2. "Following an edit" becomes cases of the kernel contract suite. |
| Kernel | `massProperties`, `face`, `edgePointAt`, `edgeCurve`, and, new to the adapter, `projectToFace`, `classifyPointOnFace` and `faceTriangles`: all experimental, stable by 2027-Q2. Largest verified, here: 2,400 flat faces for measures; one box and one cylinder for following. Without the new ones, display triangles serve, and their areas carry `~`. |

## Risks

| Risk | Response |
| --- | --- |
| Not verified: following on curved faces, after Follow Me, and through Make Group, Explode and Make Unique. | D019-2 tests each. What fails detaches, with the notice. |
| Not verified: the cost of many curved faces, each a kernel call of its own. | The benchmark holds curved faces, and measuring stops for the next edit. |
| Not verified: drawing hundreds of texts in the view. | D019-3 starts with a trial. Fallback: only those nearest the pointer. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D019-1 | The measuring module behind `summary` and `measure`, and the corrected info panel | 3 | M | D029-1, D007-8, D010-9, D013-4, D016-4, D022-9 | With nothing selected the sample reads 888.54 ft³ in 9 solids and its whole size, a hidden roof is reported as left out, and goal 5's case passes. |
| D019-2 | The `annotation` type, its commands, the following rule, the `readings` query and the notice | 4 | L | D010-7, D011-8, D003-8, D029-1, D009-4, D014-7, D016-1 | Every row of "Following an edit" passes, also through Make Group, Explode and `separate`, and annotations survive save and open. |
| D019-3 | Dimension tool with radius, diameter and strings; drawing, style and visibility | 4 | L | D019-2, D024-5, D015-4, D014-4, D016-4 | A dimensioned wall pushed 1 m reads 1 m more, undo restores it, and 500 dimensions meet their target. |
| D019-4 | Angle Dimension, and slopes as `6:12` | 4 | M | D019-3, D013-8 | A roof of 6 in 12 reads `~26.6°` or `6:12`, and follows a change of its ridge. |
| D019-5 | Text tool, with values and properties in labels | 4 | M | D019-3, D016-8, D018-3 | A label on a painted face shows its area and material, and both change with it. |
| D019-6 | Area tool, on faces and on corners, with totals in the panel | 4 | M | D019-1, D019-5 | A room between four separate walls is named and totaled by level, and dividing a named face gives the notice. |
| D019-7 | Schedules: object, `quantities` query, panel | 4 | L | D019-6, D022-4 | The rows of the objects, components and materials schedules each add up to the model's total, and choosing a row selects what it counts. |
| D019-8 | CSV export of a schedule | 4 | M | D019-7, D028-1 | The file read back equals the table in both number formats, and a name that begins like a formula stays text when opened by hand in two spreadsheet programs. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | How do sheets show that dimensions are rounded? | `~` before each, as on screen. One line, "Dimensions rounded to 1 mm". | One line, printed by D021. |
| 2 | Do hidden objects count in a schedule? | No, with their number shown. Yes. | No, as in exports. One switch counts them. |
