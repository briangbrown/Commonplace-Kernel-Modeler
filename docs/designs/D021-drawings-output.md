# D021 Drawings and presentation output

| | |
| --- | --- |
| Status | Proposed |
| Area | Modeling |
| Phase | 0 to 7 |
| Depends on | D002, D003, D004, D007, D008, D009, D010, D011, D013, D016, D017, D018, D019, D020, D022, D024, D028, D029, D034 |
| Addresses | 2026-12 review: FEAT-2, IO-8, IO-9, KA-12, VIS-13, IO-19, KC-11, A11Y-15, UX-21, KB-12 |
| Tracking issue | [#26](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/26) |

## Summary

Plumbline will turn a model into what an architect hands over.
For now that is a picture: any view, at the size or scale that the user asks for ([ADR-0037](../decisions/0037-models-and-pictures-first.md)).
Drawings on paper are later work, in Phase 7: a plan or elevation at a scale, then sheets with sections and dimensions.
They are designed here, so that nothing built before them stands in their way.
Each is made from the model when needed, and none is stored.

## Problem

- **Nothing can be handed over.** There is no scaled output (FEAT-2) and no picture export (VIS-13). The kernel's `viewDrawing` draws the sample's views in 12 to 74 ms (IO-9) and is unused (KA-12).
- **The one paper output misleads.** "Flat PDF" in `exportText` is a cut-and-glue pattern of one part. It ignores a selection of two groups and prints no scale (IO-8, UX-21).
- **Approximate pieces look exact.** A twisted face, today only from an opened file, prints as a normal piece and is cut wrong (KC-11).
- **Size can be wrong.** A drawing passed straight to DXF made a 5.486 m house 395.7 mm wide (IO-19). Paper is always A3 (A11Y-15).

## Goals

1. A picture has the size, scale and background that the user asked for.
2. A length measured on a printed PDF, times the scale, is the length in the model.
3. A DXF file opens at true size.
4. A sheet never shows an earlier state of the model without saying so.
5. A name in Latin, Greek or Cyrillic letters prints as typed.
6. A drawing names what it leaves out or approximates.

## Non-goals

- Drafting on sheets, which D000 leaves to other tools.
- Section planes: [D017](D017-sections.md). Dimensions, labels and schedules: [D019](D019-annotations-quantities.md). Parallel views, scenes and north: [D020](D020-views-scenes.md).
- KA-12's other parts: STEP import is D028-8.
- A print dialog: users print the PDF at 100%.
- DWG files as output, and DXF of a whole sheet: the kernel's writer has no scaled windows.

## Design

"Measured" means measured for this design ([measurements](../reviews/2026-12/measurements.md)).

### Pictures

**Decision: a picture is the view drawn again at the size asked for, without selection, tool marks, previews or faded groups.**

- **Phase 0:** a PNG at the view's resolution, with axes and ground.
- **Phase 3, Export Picture.** A dialog previews the picture, and sets the format (PNG or JPEG), the size, the style, and whether axes, ground and background show. It takes the view on screen, or each scene in turn.
- **Size** is in pixels, or in millimeters or inches with dots per inch, up to 100 million pixels. Large pictures are drawn in tiles, with wider lines.
- **Scale.** A parallel view can also be made to a scale of the list under [Paper and scale](#paper-and-scale). At 1:100 and 300 dots per inch, a wall of 10 m is 1,181 pixels wide. The file states its dots per inch, so that a program can place it at true size. Not verified: which programs do.
- The page draws the pixels and the runner writes the files. Node refuses them; D031's small renderer serves agents only.

### Flat patterns

**Decision: the pattern stays, is named for what it is, and says when it is not exact.**

- **Phase 3.** "Flat PDF" becomes "Export Flat Pattern". Each page prints its scale. A piece that must stretch prints "Approximate, stretched 0.1%". The dialog counts these and can leave them out. Revolve (D015-7) makes them (measured), so this cannot wait. The adapter adds both notes to the kernel's page, which is plain data, and the kernel's writer prints them (measured).
- **Phase 7.** Selected or visible objects share one scale, and equal copies one pattern marked "make 4". Each page names its part. Paper, scale, flaps, seam numbers, colors, board thickness and registration marks become options. SVG and DXF serve cutting machines.

### From model to paper

Everything from here to [Large models](#large-models) is Phase 7.

**Decision: a view is drawn at full size, then placed on a page, and only the page knows about paper.**

```mermaid
flowchart LR
    scene[Scene or camera<br/>D020] --> lines[Line drawing<br/>meters, full size]
    model[Visible objects<br/>D016, D018] --> lines
    cut[Solids cut open<br/>D017] --> lines
    lines -->|at a scale| page[Page<br/>paper millimeters]
    notes[Annotations<br/>D019] --> page
    title[Title block] --> page
    page --> screen[Sheet on screen]
    page --> pdf[PDF, SVG]
    lines -->|true size| dxf[DXF]
```

```ts
// core/kernel. One view with hidden lines removed.
// Vec2: [x, y]. Curve2: a straight line, an arc or a circle in two dimensions.
interface LineDrawing {
  lines: { role: LineRole; curve: Curve2 }[]     // meters, right and up from the camera's target. Arcs stay arcs.
  fills: { color: string; rings: Vec2[][] }[]
}
// core/formats. Paper millimeters, from the lower left corner. Box: x, y, width, height.
interface Page { width: number; height: number; title: string; items: PageItem[] }
type PageItem =
  | { kind: "path"; role: LineRole; curves: Curve2[]; fill?: string }
  | { kind: "text"; text: string; at: Vec2; height: number; align: "left" | "center" | "right"; angle?: number /* radians */ }
  | { kind: "picture"; asset: string; box: Box }
  | { kind: "window"; box: Box; items: PageItem[] }      // cuts its items off at its edges
type LineRole = "cut" | "outline" | "edge" | "hidden" | "annotation" | "reference" | "frame"
```

- **Kernel.** `LineDrawing` comes from `viewDrawing`, wrapped beside D003-9's code. At full size a view held the same lines as at 1:100 (measured).
- **Smoothness.** Curves other than arcs are drawn to 0.05 mm on paper.
- **Content** is what D016's `visible` allows, without guides (D014).
- **Where.** The core adds the view to [D028](D028-interoperability.md)'s `ExportInput`, and the runner draws it, so scripts get the same file ([D029](D029-scripting-headless.md)).

### Line weights and faces

**Decision: a line's weight follows from its role, and outlines are heavier than inner edges.**

| Role | Normal width | Drawn |
| --- | --- | --- |
| Cut | 0.70 mm | Solid, around a fill |
| Outline: the surface turns away there | 0.35 mm | Solid |
| Edge between two visible faces | 0.18 mm | Solid |
| Hidden, when the style shows it | 0.18 mm | Dashed |
| Annotation; reference content | 0.18 mm | Solid; gray |

Fine and Bold are one standard pen size down or up.
The kernel does not say which lines are outlines.
So the adapter also draws a throwaway copy (as in D018-6) with every edge marked soft, which leaves only outlines, and matches the two (measured on boxes and a cylinder).
Seams inside a smooth surface are marked soft in both.
This workaround has a register row and a probe.

A drawing takes a [D024](D024-visual-design-rendering.md) `StyleChoice`, in the light set unless chosen otherwise:

| Style | Faces of a line drawing |
| --- | --- |
| Hidden line, unless the scene names another | White |
| Monochrome | White, in steps of gray |
| Shaded | Flat material color, by [D018](D018-materials.md)'s rule |
| X-ray | None, with hidden edges dashed |
| Sketch | White. The hand-drawn look needs a picture. |

Glass is drawn opaque, and the loss report says so.

### Paper and scale

**Decision: scales come from a list that follows the document's units, and nothing is fitted at an odd one.**

- **Scales.** 1:1 to 1:1000 in the usual steps, or 3″ = 1′-0″ to 1/16″ = 1′-0″ for documents in feet and inches. The largest that fits is proposed. Others can be typed.
- **Paper.** A4 to A0, Letter, Tabloid, Arch C to E, or a typed size. A3 or Tabloid is proposed, by [D013](D013-units-typed-input.md)'s `defaultsFor(locale).paper`.

### Export View

**Decision: the first scaled output is the view on screen, on one page.**

The dialog previews the page and sets format, scale, paper, style and weight.
Below the drawing stand its name, scale, a scale bar and the document's name.
A perspective view has no scale: switch to parallel, or export a picture.

### Files

**Decision: each format is a row of D028's table. A small module of our own writes PDF and SVG, and the kernel's package writes DXF.**

| Format | Holds |
| --- | --- |
| PDF | One view, or any number of sheets |
| SVG | One view or sheet, with a layer for each role |
| DXF | One view at 1:1, with a layer for each role, without fills or pictures |

- **Why our own PDF writer.** The kernel's prints "?" for accented letters, embeds no font (measured), and holds one window a page. In a 5 KB trial of our own, a PDF reader found two windows' text in French, Czech, Greek and Russian intact (measured).
- **Font.** One openly licensed font loads at the first export, and a file holds only the letters it uses. Letters it lacks are reported.
- **DXF** is in millimeters, or inches for documents in feet and inches. A plan keeps the model's X and Y, so plans of two levels line up. An elevation keeps its heights.

### Sheets

**Decision: sheets and the views on them are document objects, and a view on a sheet always shows a scene.**

```ts
// `data` of document objects (D010). A sheet's name is its title.
interface SheetData {                       // type "sheet"
  place: string                             // in the list, as a scene's (D020)
  number: string                            // "A-101", as printed
  paper: { width: number; height: number }  // mm, as the sheet lies
  notes?: string                            // general notes, above the title block
  revisions: { mark: string; date: string; note: string }[]
}
interface PlacedViewData {                  // type "placed-view"
  sheet: Id; scene: Id                      // a placed view whose scene is gone stays, empty, with a notice (D010)
  box: Box                                  // mm on the sheet
  shift: [number, number]                   // meters, from the scene's target
  scale: number                             // 100 means 1:100; replaces the scene's height
  look: "lines" | "picture"
  weight: "fine" | "normal" | "bold"
  title?: string                            // absent: the scene's name
}
// The document setting "drawings.title-block", shared by all sheets.
interface TitleBlock { place: "right" | "bottom"; fields: { label: string; text: string }[]; logo?: string /* asset */ }
// Commands: addSheet, changeSheet, eraseSheet, addPlacedView, changePlacedView, erasePlacedView, issueSheets.
```

- **One source.** Changing a scene changes every sheet that shows it. Placing the view on screen first makes a scene, in the same undo step. `eraseScene` is refused while a sheet shows the scene.
- **On screen.** An open sheet replaces the 3D view. Its views are moved and resized by pointer or typed numbers.
- **As a picture** stand perspective scenes, marked "Not to scale", and models over the limit.
- **Title block.** It holds the user's fields and logo, and fills in title, number, scale and revisions. A plan can show a north point from `site.north`.
- **Sections.** D017-4 trims the solids that a scene's planes cross, and names the cut faces. They are filled by the style's `cuts`, and the lines around them take the role "cut".
- **Annotations** are made from D019's `readings`, in the views D019 names, with one text height at any scale.
- **Reference content** is drawn under the model, if it is linework or a picture square to the view. The rest is counted as left out.

### Keeping drawings current

**Decision: drawings are never stored in the file, and an export always draws the present model.**

- Results stay in memory, so undo finds them again.
- On an open sheet, a commit marks the views it touches "Out of date". They are redrawn when editing pauses, or on Update if the last drawing took over 2 s.
- **Issue** adds a revision to the chosen sheets, writes one PDF, and makes a whole version that stays ([D034](D034-history.md)).

### Large models

**Decision: a plan or elevation takes up to 200,000 placed faces, and a view at an angle 60,000. Beyond that a picture is offered.** Copies count.

| Placed faces | Plan or elevation | At an angle |
| --- | --- | --- |
| 12,000 | 0.7 s | 5.4 s |
| 60,000 | 4.3 s | 37 s |
| 201,000, about the House size | 23 s | 170 s |

Measured in Node with plain boxes, with up to 1.6 GB of memory.
Outlines take two to three times as long, and cutting a House plan can add minutes (D017).
The kernel reports no progress, so the dialog shows elapsed time, and Cancel ends the worker.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | A view is drawn at full size and scaled on the page | Paper and DXF share one mechanism (IO-19). Paper is in millimeters, an exception to D000's meters. | A drawing for each scale and format. |
| 2 | Sheets live in the document. Departs from SketchUp, which lays them out in a separate application (D000 rule 3). | They follow the model and share its undo. | A second application and file. |
| 3 | A placed view shows a scene | One place to change a view. | A camera for each view. |
| 4 | Drawings are not saved in the file | A stored one could fall behind the model. | Saving the last result. |
| 5 | Our own PDF and SVG module | Small, and runs in the worker and in Node. | `pdfkit`, with six dependencies of its own. The kernel's writer, which loses accents. |
| 6 | Pictures first, and every scaled drawing in Phase 7. Replaces this design's own order. | The owner's answer ([ADR-0037](../decisions/0037-models-and-pictures-first.md)). | Scaled views in Phase 3, sheets in Phase 4. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | Types `sheet` and `placed-view` and the setting `drawings.title-block`, all in [D011](D011-file-format.md)'s open places. |
| Performance | A plan and an axonometric join [D007](D007-performance.md)'s benchmark. |
| Security and privacy | Names and notes are written as text, never as markup. Files name the product, never a person. A logo is encoded afresh by `Host.images`. |
| Accessibility | Sheets can be laid out from the keyboard. PDF text can be searched. |
| Help and documentation | Guide pages on drawings and sheets. The [glossary](../glossary.md) gains sheet, placed view and line drawing. |
| Tests | Sizes are read back from PDF, SVG and DXF. Pages are compared as data. |
| Kernel | `viewDrawing`, `paperModel`, `saveModel`, `loadModel`, and `writeDxf` in `kernel-dxf`: experimental, stable by 2027-Q2. Verified up to 201,000 placed faces in `viewDrawing`, 16 in `paperModel`, 15 in `writeDxf`. Without `viewDrawing`, drawings are pictures. Without another, its format is off. Requests to [D003](D003-kernel-boundary.md): mark outlines and seams, name each line's edge, report progress, write DXF hatches. |

## Risks

| Risk | Response |
| --- | --- |
| Not verified: real models, and a browser, where a full worker can take the tab down (D008). | D021-2 sets the limits there from D007's cases. |
| Not verified: our files in other programs and printers. | A hand check in three viewers and on paper before D021-4 ships. |
| Not verified: matching outlines on curved faces other than cylinders. | D021-2's contract cases. An unmatched line is drawn as an edge. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D021-1 | Export a picture (PNG) of the current view | 0 | S | D005-1 | The file has the view's pixel size and shows a selected face in its own color, and `preserveDrawingBuffer` is off. |
| D021-9 | Export Picture: format, size, scale, style, axes, ground and background; one for each scene | 3 | M | D013-5, D020-2, D020-7, D022-3, D024-6, D028-1 | A picture at four times the size has the same proportions of line to model, and the sample's front at 1:100 and 300 dots per inch is 648 pixels wide. |
| D021-5 | Flat pattern renamed, its scale printed, approximate pieces marked | 3 | S | D028-1 | A twisted face's piece prints its stretch, and every page states its scale. |
| D021-2 | `LineDrawing`: full size, outlines, colors, limits, its register row and probe; requests filed | 7 | M | D018-6, D020-1, D028-1 | The contract suite finds every line's role on a box, a recess, a cylinder and a mirrored copy, and a ring shows no seam. |
| D021-3 | `Page`, the PDF and SVG module, and the font with its license | 7 | M | D021-2, D006-6 | A 10 m wall at 1:100 measures 100 mm in both files, and accented, Greek and Cyrillic text reads back as typed. |
| D021-4 | Export View: dialog, scales, paper, caption, scale bar | 7 | M | D021-3, D021-9, D016-3 | The sample's front elevation at 1:100 measures 54.9 mm wide on A4 and on Letter, without its hidden objects. |
| D021-6 | Sheets and placed views, as lines or pictures: objects, commands, panel, sheet on screen, redrawing | 7 | L | D021-4, D010-7, D011-8, D020-7, D022-4 | A sheet with a plan, two elevations and a perspective survives save and open, and moving a wall changes each view that shows it. |
| D021-7 | Title block, revisions, north point, Issue | 7 | M | D021-6, D034-3, D020-5, D028-2 | Issuing revision B adds its row to the chosen sheets, writes one PDF, and shows in the History list. |
| D021-8 | DXF of a view at true size | 7 | M | D021-4, D028-6 | A 10 m wall reads back as 10,000 mm, a circle as a circle, and plans of two levels line up. |
| D021-10 | Section views, annotations and reference content on drawings | 7 | L | D021-6, D021-8, D017-4, D019-4, D019-6 | A level plan prints heavy cut lines around filled walls, its dimensions, and the survey under it. |
| D021-11 | Flat patterns of several objects, with options, SVG and DXF | 7 | M | D021-3, D021-5, D021-8 | The sample's four posts give one pattern marked "make 4", and a part's DXF reads back at its size. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | What does a scaled drawing look like by default? | Black lines on white faces. The materials' colors. | Black on white. |
| 2 | Does Plumbline's name appear on drawings? | On the page. Only in the file's properties. None. | Only in the file's properties: the sheet is the architect's. |
