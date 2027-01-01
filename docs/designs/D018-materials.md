# D018 Materials and appearance

| | |
| --- | --- |
| Status | Proposed |
| Area | Modeling |
| Phase | 2 to 4 |
| Depends on | D003, D004, D007, D010, D011, D015, D016, D022. Phase 4 also: D008. |
| Addresses | 2026-12 review: ARCH-8, BUG-19, DATA-8, FEAT-14, FEAT-21, IO-13, KA-4, KA-5, KC-10, VIS-26, IO-3 |
| Tracking issue | [#23](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/23) |

## Summary

Paint survives every edit, Booleans, Explode and Follow Me included.
A material becomes a named thing in the document, with a color, an opacity and an optional picture at real size, and faces refer to it.
One copy of a component can be painted without changing the others.
Glass looks like glass.
Every exporter receives the same materials from one function.

## Problem

Today a paint is one hex color, kept in `Part.colors`, a map from face id to color beside each kernel model.

- **It gets lost.** `Tx.followColors` reads only the receiving model's map. A union of two painted boxes left the second box's face white, and Follow Me gave 0 of 16 painted faces (ARCH-8, BUG-19, KA-4). Explode lost all 6 too, until January 2027.
- **It reaches no output.** STEP files have no color, although the kernel's writer can carry one (DATA-8, IO-13, IO-3).
- **It paints every copy.** Painting one of the sample's four posts painted all four (FEAT-21).
- **It says little.** There are eleven fixed colors, without a name, opacity or picture. Glass is an opaque panel, and nothing can report "area of brick" (FEAT-14, VIS-26).

The kernel stores and carries a face color, but has no public verb that sets one (KA-5).
Its own "materials" are fabrication limits (KC-10).

## Goals

1. A face that shows a material still shows it after any modeling command.
2. Each copy of a component can have its own material.
3. Changing a material changes everything that uses it, as one undo step.
4. What the view shows, exporters receive, as far as their format allows.
5. A brick picture measures true on a flat wall.

## Non-goals

- Light, shadows, display styles, and highlights on painted faces (VIS-4): [D024](D024-visual-design-rendering.md). The sun half of FEAT-14: [D020](D020-views-scenes.md).
- File formats and loss reports: [D028](D028-interoperability.md). Areas by material: [D019](D019-annotations-quantities.md).
- Gloss, bumps and reflections: D000 leaves photorealistic rendering out.
- The kernel's fabrication limits (KC-10). No feature reads them. A material's open attributes can hold them later.
- A second material for the back of a face. Closed solids never show one.
- Pictures on curved faces, which show the material's color.

## Design

### Materials in the document

**Decision: a material is a document object, and faces and objects refer to it by id.**

```ts
// `data` of a document object of type "material" (D010). Its name is the envelope's, unique among materials.
interface MaterialData {
  color: string                    // "#rrggbb", sRGB: the part every output can show
  opacity: number                  // 0.1 to 1
  picture?: {
    asset: string                  // a JPEG or PNG in the file, named by the hash of its bytes (D011)
    size: [number, number]         // width and height of one repeat, in meters
  }
}
// The attribute `material`, carried "first-source". It replaces `paint`.
interface MaterialUse {
  id: Id                           // must exist: D010's checker and D011's reader refuse any other
  shift?: [number, number]         // on faces only: meters along the picture's own axes
  turn?: number                    // on faces only: radians
}
```

- **The whole shape is fixed in Phase 2,** before the first version 2 file is written, so pictures change no schema in Phase 4.
- **Old files.** Migration makes one material for each color a version 1 file uses, with an id derived from the file's bytes (D011). Today's eleven colors get names, such as "Terracotta", and any other color is named by its code. Until D011-8 writes version 2, a save still writes each face's color.
- **A change to a material** touches one record and no definition version (D010). The view then rewrites colors, not geometry.
- **Removing a material in use** asks for a replacement or none, and updates every use in the same transaction.

```ts
{ type: "paint", faces?: EntityRef[], instances?: Id[], definitions?: Id[], material: MaterialUse | null }   // definitions: never the root
{ type: "addMaterial", name, data }
{ type: "changeMaterial", material, name?, data? }
{ type: "eraseMaterial", material, replaceWith: Id | null }
```

### Which material shows

**Decision: the nearest material wins: the face's own, then the copy's, then the component's, then those of the objects around it.**

```mermaid
flowchart LR
    face{"Face has<br/>its own?"} -- no --> copy{"This copy<br/>has one?"}
    copy -- no --> comp{"Its component<br/>or group has one?"}
    comp -- no --> outer{"Inside another<br/>object?"}
    outer -- "yes: ask that object" --> copy
    outer -- no --> none["Default white"]
    face -- yes --> show["That material shows"]
    copy -- yes --> show
    comp -- yes --> show
```

A face without a material of its own is called *bare*.
One pure function in `core/document` answers for the view, exporters, drawings and schedules:

```ts
materialOf(document: Document, path: Id[], definition: Id, face: string): MaterialUse | null
```

**Painting an object paints that copy only,** not every copy as today.

The sample's posts have one color on every face, which would hide a new material on the copy.
In such a case `paint` first moves the shared material from the faces to the component, in the same transaction.
No copy looks different, so a shared group allows this without `separate`: one exception to [D016](D016-objects.md)'s core rule.
Otherwise, faces with a material of their own keep it, and the status line says how many.

### Paint survives every edit

**Decision: three rules cover every command, and each has a test.**

1. **From its source.** A new face takes the material of the face it came from, in either operand of a Boolean. This is D010-8's carry rule, and it replaces `followColors`.
2. **From the face acted on.** A face made from nothing takes the material of the face the command worked on. A lone rectangle pushed into a box gives five faces without a source, and `sweep` gives only such faces ([measured](../reviews/2026-12/measurements.md)). The command's handler therefore writes the material itself, and lineage does not change.
3. **When objects join or move.** Explode and the Booleans first write on each incoming face the material it shows. A face that shows none takes the look of the object it joins. A face or object moved or pasted out of a painted object keeps its look the same way.

So a hole cut by a painted solid has walls in that solid's material.
A window pushed into a brick wall gets brick reveals.

Pasted fragments (D016) carry the materials they use.
One whose id is known but whose content differs arrives as "Brick 2".

### The paint tool and the materials panel

**Decision: the panel lists materials by name, and the tool uses the keys SketchUp users know.**
Assumption: SketchUp gives these keys the same meaning on faces.

| Paint tool | On a face | On an object |
| --- | --- | --- |
| Click | Paints the face | Paints this copy |
| Shift+click | Paints every face of the open definition that has the same material | On a component, paints it and clears the material of each copy. On a group, as Click |
| Ctrl+click (Command on a Mac) | Paints the connected faces that have the same material | None |
| Alt+click | Picks up the material | Picks up the material |

- **The panel** (a row of [D022](D022-interface-shell.md)'s table) has two lists. "In this document" shows a swatch and name for each material. "Starter materials" holds today's eleven colors and a clear glass.
- A starter material joins the document at its first use, in the same undo step.
- Actions: New, Edit, Duplicate, Replace with, Remove, Remove unused, No material.
- Choosing a material while something is selected paints the selection, as today.
- The opacity slider previews in the view and commits once, on release.

### Translucent faces

**Decision: faces under full opacity are drawn after all opaque ones, sorted from far to near by object and material, not face by face.**
Two panes of one material look almost the same in either order.
A wrong order shows only where objects overlap in depth, or one definition holds panes of different materials.

- They show their material on both sides, never the blue-gray back.
- Under 0.7 opacity a face casts no shadow (Assumption: a fitting limit for glass).
- A click still selects them. Opacity stops at 0.1, because hiding is D016's.

**Cost.** Plain colors stay in D007's one call per definition: each vertex records whether its face is bare, and a bare one takes its copy's color.
Not verified: the small shader addition this needs, because three.js 0.181.2 multiplies every face by its instance's color.
Each picture in a definition adds one call.
Translucent faces add one for each run of neighbors, in sorted order, that share a definition and a material.
At the House size D007's budget of 500 calls leaves about 100 for both (computed).

### Pictures at real size

**Decision: a picture is placed by rule from the face's plane, and nothing is stored per corner.**

- **The rule.** On a wall or a slope, the picture runs level and upright. On a floor or ceiling it follows the definition's X axis. It starts at the definition's origin.
- Faces in one plane therefore line up, and a face that is cut or united keeps its picture in place.
- **Adjusting.** `shift` and `turn` move the picture on one face, and pieces of that face inherit them. Make Group and Explode set them so that the picture does not slide.
- **Moving loose faces** slides them under the picture, so walls stay aligned.
- A copy that is scaled or mirrored scales or mirrors its picture. Once D010 applies a stretch, the picture is true again.

```ts
// core/document: used by the view and by exporters that write texture coordinates. Null when the face is not flat.
pictureFrame(surface: FaceRead["surface"], use: MaterialUse, data: MaterialData): { origin: Vec3; u: Vec3; v: Vec3 } | null
```

**Bringing one in.** The user chooses a JPEG or PNG file and types the real width of one repeat.
The host's image service (D002) decodes it, reduces it to 1,024 pixels on its longer side, fills clear parts with white, and encodes it again.
That drops hidden data, such as the place a photo was taken.
The material's color becomes the picture's average.

**Limits.** 32 pictures in a document, each at most 1,024 pixels a side and 2 MB.
Together they take about 180 MB of graphics memory (computed).
[D008](D008-security-privacy.md) sets the reader's limits.

### What exporters receive

**Decision: exporters ask `materialOf`. For kernel writers, the adapter puts plain colors on a throwaway copy of the model.**

| Output | Carries | Lost |
| --- | --- | --- |
| STEP | Color of each face | Name, opacity, picture |
| Flat-pattern PDF | Color printed on each part, unless switched off ([D021](D021-drawings-output.md)) | The same |
| View drawings | Color, through `viewDrawing`'s `faceColors`, in a style that fills faces with it | The same |
| glTF, 3MF (D028 decides) | Not verified: name, color and opacity in both, and the picture in glTF | 3MF: picture |
| STL | Nothing | Everything |

The adapter saves the definition, sets `color` on the saved face records, loads them as a new model and gives that to the writer.
Measured at 2,400 flat faces: 60 to 95 ms before writing, with every face colored and the open model unchanged.
Copies whose bare faces differ in material need one throwaway copy each.
This is a new workaround, with its own register row and probe (D003).

## Decisions

Not verified: what these rows say about SketchUp.

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Materials are document objects that faces refer to. Replaces the color of [ADR-0033](../decisions/0033-attribute-tables-and-one-object-envelope.md) D5. | One change reaches every use, and a name has a home. | A color on each face, as today. |
| 2 | Plumbline's tables stay the store of paint, even if the kernel gains a setter. A setter would only replace the throwaway copy. | A kernel face holds one color: no material id, and nothing for a copy. | Moving paint into the kernel's face record (KA-5). |
| 3 | A material can sit on a face, a copy or a component, and the nearest wins. | A copy can differ, and an evenly painted component stores one entry. | Faces and copies only: painting one evenly painted post would show nothing. |
| 4 | A click on an object paints that copy. | FEAT-21, and SketchUp's habit. | All copies, as today. |
| 5 | New faces without a source take the material of the face acted on. | One rule for Push/Pull, Follow Me and later tools. | Bare, as today: a painted rectangle becomes a box with one painted face. |
| 6 | Pictures are placed by rule. A moved loose face slides under its picture, which may differ from SketchUp. | Nothing has to be carried through edits, and walls line up. | Texture coordinates for each corner. |
| 7 | Translucent faces are sorted by object and material. | The cost follows objects, not faces. | Sorting every face in every frame. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | Type `material` and attribute `material`, both in D011's open places. `paint` is mapped in the migration from version 1. Pictures are assets. |
| Performance | Painting calls no kernel verb and must stay within D007's 10 ms for a transition. D018-4 adds materials to D007's next recipe. |
| Security and privacy | A picture is always bytes in the file, never a web address. Only JPEG and PNG are read, inside D008's limits. |
| Accessibility | Every material has a name, so no choice depends on seeing a color. A selection can be painted from the keyboard. |
| Help and documentation | The [glossary](../glossary.md) gains material and bare face. The user guide gains a page. |
| Tests | [D005](D005-quality-engineering.md)'s random edits check goal 1. Reference pictures check glass and a brick wall. |
| Kernel | `saveModel`, `loadModel`, `writeStep`, `viewDrawing`, `paperModel`: experimental, stable by 2027-Q2. Verified for this design: the color route at 2,400 flat faces with `writeStep`, and on one box with `paperModel`; `faceColors` on two boxes. Without them, files have no color, and the loss report says so. Missing: a verb that sets face attributes, on [D003](D003-kernel-boundary.md)'s request list. |

## Risks

| Risk | Response |
| --- | --- |
| Version 2 documents are stored before D018-2 lands. | A further migration would turn `paint` into materials. D012-8 therefore waits for D018-2. |
| The House model with materials exceeds 500 calls. | Pictures share one array texture, and translucent copies are drawn by definition, unsorted. Not verified. |
| A kernel release changes the saved face record. | The probe fails and the upgrade waits. |
| An older release shows a painted copy as bare. | It keeps the data, and the next save writes it back (D011). |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D018-1 | Paint follows rules 1 and 2; `followColors` and workaround 7 retired, with its register row and probe | 2 | M | D010-8, D015-1, D027-4 | After union, subtract, intersect and explode of painted boxes each face has its source's paint, and a pushed painted rectangle and a painted Follow Me profile give bodies painted all over. |
| D018-2 | Materials as document objects, their commands, and the mapping of version 1 colors; today's swatches choose materials | 2 | M | D018-1, D010-7, D011-6 | Every version 1 fixture opens with the colors it had, changing a material repaints all its faces in one undo step, and a face that names a missing material is refused. |
| D018-3 | Materials on copies and components, `materialOf`, and the look kept when objects join or move | 3 | M | D018-2, D016-1, D007-9 | Painting one of the sample's four posts changes that post only, and it keeps its look when exploded. |
| D018-4 | Translucent faces | 3 | M | D018-3 | A room is seen through a glass pane from both sides, reference pictures hold it, and the House case with materials stays within 500 calls. |
| D018-5 | Materials panel, starter materials and the paint tool's keys | 3 | M | D018-4, D022-4 | Each row of the paint tool's table works, and a material is made, edited, replaced and removed from the keyboard. |
| D018-6 | Colors handed to kernel writers, with the new register row and probe | 3 | S | D018-3, D003-9 | A STEP file of the sample has a styled item for every painted face, two copies with different materials differ in it, and the open model has no color. |
| D018-7 | Pictures on flat faces: import, limits, drawing, `shift` and `turn` | 4 | L | D018-5, D011-8, D008-7 | A 1 m picture repeats four times along a 4 m wall, still does after a window is cut, and survives save and open. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Do the walls made by pushing a painted face take its material? | Yes. No, they stay white, as today. | Yes: repainting one wrong face is less work than painting five. |
| 2 | Does Plumbline ship pictures, such as brick and boards? | None. A small set drawn for Plumbline. Photographs under a license. | None in D018-7. Then a small set of its own, which needs no license. |
