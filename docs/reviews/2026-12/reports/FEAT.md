# FEAT: Feature completeness for architects

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

## Summary

Plumbline is a sound massing tool. Drawing on faces, pushing, folding a roof, exact typed sizes, copies in line or in a circle, and solid operations work and give correct volumes.

It does not yet cover a real project. An architect cannot work inside the building without taking it apart, bring in a survey or plan, build an angled wing comfortably, nest parts, repeat windows by copying, or hand over a scaled drawing. Of the 102 capabilities listed below, 17 are present, 18 partial and 67 missing.

Most gaps are not geometry problems: the kernel already holds many of the needed verbs, unused. The common obstacle is the document model, which stores only shapes, colors and one level of placement. Design that first.

## Strengths

- **Exact geometry and quantities.** Pushing a cylinder wall from 1.0 m to 1.5 m radius gave 14.1371669 m³, equal to the formula to 14 digits. Curves are true arcs, not facets.
- **Folding works.** Raising one corner of a box left a creased, closed, valid solid (app.js:479).
- **Typed sizes work during and after an action.** A typed distance replaces the last push, move or rotation (app.js:1831, 1964, 2046).
- **Copies multiply in line and in a circle.** One copy rotated by 30°, then `11x`, gave 12 groups in a ring.
- **Refused edits are taken back** and explained in a sentence (app.js:214). ARCH-23 lists one exception.
- **Rectangles follow sloped and vertical faces.** Sides run level and up the slope (app.js:1467-1470). FEAT-4 covers horizontal faces.
- **Editing one copy edits all** (app.js:1396-1399).
- **Unusually strong for a browser modeler:** STEP export with exact curves, live volume and area of a selection, a check that a face unrolls flat, a flat-pattern PDF, and no installation or account.

## Findings

"Kernel probe" means a verb run directly, not through a tool. Identifiers such as KA-4 refer to other reports of this review.

### FEAT-1: The inside of a building cannot be seen or worked on
Severity: high · Kind: gap · Verified: yes

Evidence: No hide, isolate, tag, transparency or section command exists in the commands (app.js:2405-2429), the tools (app.js:2438) or the saved file (app.js:101-110). Sixty wheel steps at the front wall of the sample left the eye 0.095 m outside it (app.js:1201).

Detail: To reach a room, the user must move the roof, pass the camera through an opening, or enter a group, which has its own problem (FEAT-20). A section is feasible with current verbs: subtracting a half-space from clones of the nine bodies in the sample cut three, removed six, and gave cut areas that match hand calculation in 0.4 to 0.6 s.

Recommendation: Add hide, isolate and tags first, because they are small. Then add section planes: a display clip while moving, exact cut faces at rest.

### FEAT-2: There is no scaled drawing output, and every view is in perspective
Severity: high · Kind: gap · Verified: yes

Evidence: The only camera is a 35° perspective camera (app.js:782); "Front" and "Top" only turn it (app.js:1215-1216). The only paper output is an unfolding pattern (app.js:2664). `viewDrawing` is in the bundled kernel, takes placed bodies and a paper scale, and drew the sample section at 1:50 on an A4 page.

Detail: Scaled plans, elevations and sections are what an architect hands over. The kernel does the projection; it does not do sheets, line weights, cut fills or title blocks.

Recommendation: Add parallel projection, then "export this view at 1:50" as PDF, SVG and DXF, then sheets. IO-9 and IO-19 cover formats and scale.

### FEAT-3: Groups are one level deep, and work inside a group leaks out of it
Severity: high · Kind: gap · Verified: yes

Evidence: Instances are one flat list (app.js:83). Making a group inside a group is refused (app.js:513), and so is grouping two groups (app.js:515). Copying a face while editing a group with two copies put a separate object at the top level and left the group's definition unchanged (app.js:269-272, 308-316).

Detail: Buildings are nested: building, storey, bay, window, frame. The leak also applies to Follow Me (app.js:571), a shape touching at one corner (app.js:346) and a floor split off by a push (app.js:428).

Recommendation: Let a definition hold geometry and child instances. This changes the file format, picking, inference, export and undo, so do it before features that attach to the hierarchy.

### FEAT-4: Buildings that are not square to the axes are hard to draw
Severity: high · Kind: gap · Verified: yes

Evidence: Axis inference uses the world axes only (app.js:1290-1306). On top of a box turned 30°, the Rectangle tool drew sides at 0° and 90° (app.js:1468). Moving the cursor square to that box's edge gave "On Blue Axis", "On Face" and "On Edge", never "perpendicular". The tape measure leaves nothing behind (app.js:2228-2234).

Detail: There are also no guides, no way to turn the drawing axes and no rotated rectangle. An angled wing or splayed wall must be drawn square and rotated by a typed angle, and later drawing on its horizontal faces is misaligned again.

Recommendation: Let the drawing axes follow a chosen face or the edited group. Add parallel and perpendicular snaps to a remembered edge, and make tape-measure guides saved objects.

### FEAT-5: Work cannot start from anything an architect is given
Severity: high · Kind: gap · Verified: yes

Evidence: Open accepts Plumbline JSON only (app.js:115; index.html:150) and replaces the whole document (app.js:584, 2623).

Detail: A survey, a DXF plan, an engineer's STEP or IFC, or a scan to trace cannot be placed in the scene. Kernel packages can read STEP, DXF, IFC and STL (KB-2), but the document has nowhere to put reference material (IO-10).

Recommendation: Add "Insert" beside "Open", a locked reference object, and an image underlay scaled by two points. The underlay needs no kernel work.

### FEAT-6: Openings cannot be copied or repeated
Severity: high · Kind: gap · Verified: yes

Evidence: Copying a window outline 2 m along a wall made a separate group lying on the wall; the wall kept 7 faces and was not divided. Every copy of loose geometry becomes a group (app.js:471-476), as the brief required.

Detail: A row of eight equal windows must be drawn and pushed eight times, or cut with eight separate subtractions. Nothing links them afterwards, so a change of sill height is eight edits. This choice in the brief should be revisited.

Recommendation: Copy loose faces and edges as loose geometry when they land on the same body. Then add an opening component that cuts its host wall and recuts it when moved.

### FEAT-7: No dimensions, notes or take-offs stay in the model
Severity: high · Kind: gap · Verified: yes

Evidence: A measured distance appears only in the status line (app.js:2232). The saved file has no place for annotation (app.js:101-110). Areas and volumes show for the current selection only (app.js:2496-2571).

Detail: Drawings without dimensions and room names cannot be issued. The numbers that schedules need are already computed exactly but cannot be named, kept or exported.

Recommendation: Add linear dimensions and leader text anchored to geometry, using the kernel's record of what each face or edge became to keep the anchors. Add a CSV of areas and volumes by group and tag.

### FEAT-8: Most missing features wait on one document decision
Severity: high · Kind: fact · Verified: partly (counts re-run; the "Needs" column is a judgment)

Evidence: In the matrix, 32 of the 85 capabilities that are not fully present need a document change, including 15 of the 30 rated essential. The file holds a unit setting, geometry, colors, names and placements only (app.js:101-110). DATA-7 reached the same conclusion.

Detail: Tags, nesting, materials, guides, sections, views, dimensions, properties, references and site origin each need saved data, visibility rules, undo and export. Adding them singly would mean many format versions and repeated changes to picking and inference.

Recommendation: Design one object model for all of them first, then release features on it in small steps.

### FEAT-9: There is no component library or reuse between files
Severity: medium · Kind: gap · Verified: yes

Evidence: There is no insert, copy or paste command; Ctrl+C then Ctrl+V left the document unchanged (app.js:2339-2346). New and Open only replace the document.

Detail: Doors, furniture and trees must be modeled again in each file. A definition is already self-contained, so saving one alone is a short step.

Recommendation: Add copy and paste between files, then "Save component" and "Insert component".

### FEAT-10: Mirror is missing, and the kernel's edit verbs refuse reflection
Severity: medium · Kind: gap · Verified: yes

Evidence: Mirroring loose geometry is refused: "Transform does not mirror." A mirrored placement set by script is accepted, but the group cannot be exploded and STEP export of the whole model then fails. The Scale tool accepts only positive factors (app.js:2140).

Detail: Mirrored flats and handed doors are daily work. The STEP failure comes from the app's `bake` step (app.js:329): the kernel's STEP writer accepts a mirrored matrix (IO-5). Explode and Booleans still need reflected geometry.

Recommendation: Request a mirrored-copy verb in the kernel. Mirrored placements could ship earlier if STEP stops baking and the other operations refuse clearly.

### FEAT-11: "Explode" is a union, not an ungroup
Severity: medium · Kind: gap · Verified: yes

Evidence: A group of one flat face: "Only groups that are closed solids can be exploded." With one loose line elsewhere in the model, a valid solid is refused too (app.js:541, 548).

Detail: Grouping is one-way for anything that is not solid. A shape that Plumbline itself grouped (FEAT-6, or corner contact) cannot be taken out.

Recommendation: Offer "Ungroup" for all contents and keep "Union with model" as its own command.

### FEAT-12: Useful kernel verbs have no tool, and shapes cannot be edited after drawing
Severity: medium · Kind: opportunity · Verified: yes

Evidence: Kernel probes that succeeded: ellipse, Bezier curve, edge fillet, full revolve, sweep along a line and an arc, a surface between two edges, and offset of an open three-segment line into a strip that pushed into a closed 8.4 m³ wall. Follow Me refuses any curved edge (app.js:600).

Detail: Offsetting a wall line and pushing it up is a normal start to a plan, but only face outlines can be offset. Polygon, pie, freehand and rotated rectangle need app code only. A circle's radius is shown but cannot be edited (app.js:2535).

Recommendation: Add offset of lines, polygon, rotated rectangle, revolve, fillet and curved paths, in that order. Read KA-19 before allowing upright arcs as paths.

### FEAT-13: Typed input rejects common notation and misreads decimal commas
Severity: medium · Kind: gap · Verified: yes

Evidence: `12'-6"`, `12-6`, `6:12`, `2+3`, `1,5m` and `[1,2,3]` all fail to parse as a length (app.js:37-54). In the Rectangle tool, set to meters, `3,5` drew 3 × 5 m, `1,5m` drew 1 × 5 m, and `3,5,2` drew 3 × 5 m and ignored the 2, all without a message (app.js:1661).

Detail: `12'-6"` is the usual US form, and roof pitch is a ratio. Where the decimal sign is a comma, the Rectangle tool silently draws the wrong size. Display precision is fixed at 1/16 inch, 1 mm or 0.1 mm by unit (app.js:56-68), with no setting for angle, area or decimal feet.

Recommendation: Accept the dash form now and refuse extra values. Specify one input grammar covering pitch, coordinates and decimal commas, with precision settings saved in the document.

### FEAT-14: Appearance is limited to eleven flat colors and one fixed sun
Severity: medium · Kind: gap · Verified: yes

Evidence: The palette is 11 fixed colors plus none (app.js:2403), the sun direction is a constant (app.js:787), and the file has no opacity or texture (app.js:101-110).

Detail: Glass cannot be shown as glass. Planning often needs shadow studies by date and place. A color has no name or meaning, so nothing can report "area of brick".

Recommendation: Introduce named materials with color, opacity and an optional image at real-world size, stored once and referred to. Then add sun by location, date and time.

### FEAT-15: No saved views, field of view, walk or previous view
Severity: medium · Kind: gap · Verified: yes

Evidence: There are six fixed views and Fit (app.js:2412-2414), the field of view is fixed (app.js:782), and the camera is not in the saved file (app.js:101-110). A reload returns to Iso (app.js:2759); Open keeps the current direction and refits (app.js:2623).

Detail: Design reviews run on prepared views.

Recommendation: Save named views with camera, projection, visible tags, section and sun. They later define what goes on each sheet.

### FEAT-16: Models at survey coordinates display wrongly
Severity: medium · Kind: risk · Verified: yes

Evidence: A wall 0.2 m thick placed 400 km east and 5,200 km north had the right kernel volume (6.000 m³), but both long sides had the same Y coordinate in the display buffer (app.js:837).

Detail: This will appear once DXF, IFC or terrain import exists, because survey files often use national grid coordinates. Display positions are single precision, so their spacing at that distance is half a meter.

Recommendation: Decide the site origin and true north as document data before writing any importer, and keep geometry near a local origin.

### FEAT-17: Objects carry no information
Severity: medium · Kind: gap · Verified: yes

Evidence: An instance is an id, a definition and a matrix; the name belongs to the definition, so renaming one copy renames all (app.js:107-108, 531-535).

Detail: The sample's four posts are four identical rows in the Groups list. There is no tag, description, classification, material code or lock. Schedules, IFC export and reports depend on such data.

Recommendation: Add instance names, tags and a small open set of key and value properties, tied to an id that is safe to share (COLLAB-5).

### FEAT-18: Sharing, commenting, phone viewing and automation are absent
Severity: medium · Kind: gap · Verified: yes

Evidence: Save is a file download (app.js:2408, 2611). At 390 pixels wide, the side panel and status line are hidden and the top bar needs 1,236 pixels of sideways scrolling (index.html:106-110). Scripts have only a test object (app.js:2767).

Detail: A client or builder needs to open a link and look, on a phone. That need is more frequent than simultaneous editing and smaller to build.

Recommendation: Ship a view-only link and viewer first, then comments, then live editing. See the COLLAB and API reports.

### FEAT-19: Booleans take exactly two groups and always consume the cutter
Severity: low · Kind: gap · Verified: yes

Evidence: Three selected groups give "Select exactly two groups" (app.js:2430-2433). The second is removed (app.js:567).

Detail: Trim (keep the cutter) and split are missing, and the loose model cannot take part. Which group is cut depends on selection order. Colors of the second group are lost (KA-4).

Recommendation: Allow several operands, show which is kept, and add trim and split from existing verbs.

### FEAT-20: Faded parts still block clicks while a group is edited [added in verification]
Severity: high · Kind: bug · Verified: yes

Evidence: In the sample, the "Floor" group was entered and Push/Pull was clicked at 25 evenly spaced points on its top face. From Iso, 4 clicks reached the floor; from Top, none did. Picking takes the nearest face of any part and gives up when it is not in the edited group (app.js:1148-1159, 1418-1422).

Detail: The target is plainly visible through parts drawn at 20% opacity, but the message is "Click a face to push or pull." Edge picking and point snaps use the same test (app.js:1227-1232). This undermines the only way to work inside a closed building.

Recommendation: While a group is edited, pick the edited group first and use faded parts for snapping only. Apply the same rule to hidden and clipped geometry when FEAT-1 is built.

### FEAT-21: Painting one copy paints every copy [added in verification]
Severity: medium · Kind: gap · Verified: yes

Evidence: Painting one of the sample's four posts colored all four. Paint is written to the shared definition (app.js:508), and the hint says only that clicking a group "paints all of it" (app.js:2206).

Detail: One door in another color needs "Make unique" first, which breaks the shared definition. Nothing warns that other copies will change.

Recommendation: When materials are designed (FEAT-14), let an instance carry its own material for faces that have none.

## Measurements

Shared machine, headless Chromium, one or two runs; times are indicative.

| Metric | Value | How measured |
|---|---|---|
| Capabilities present / partial / missing | 17 / 18 / 67 of 102 | Count of the matrix rows |
| Section of the sample | cut 376 and 579 ms; draw 32 and 66 ms | Half-space subtracted from clones of 9 bodies, then `viewDrawing` |
| Section areas | walls 0.418, roof 7.598, floor 0.348 m² | Faces in the cut plane; walls and floor match hand calculation |
| Wall strip from an open line, pushed 3 m | 8.4 m³, closed | Kernel probe; expected 8.4 |
| 0.2 m wall at 5,200 km north, displayed | 0 m thick | Display buffer |

## Opportunities

- **Opening component (large):** a window that cuts its host and recuts when moved. It solves FEAT-6.
- **Live section with exact fills (large):** cut areas are true, so they can be filled, dimensioned and exported.
- **Sheets as views of the model (very large):** saved views at scale on a page, updating with the model.
- **Tags with storey heights (medium):** these make plan cuts and "show storey 2" simple.
- **Wall-line tool (small):** draw a line, give a thickness, get a strip ready to push.
- **Area schedule (small):** named floor faces with areas, exported as CSV.
- **Script-made components (large):** stairs, railings and facade grids with a few parameters.
- **Fabrication route (medium):** flat patterns and unroll checks for model making and sheet facades.

Suggested order: object model; hide, tags and nesting; guides and axes; parallel views, sections and drawings; import and underlays; materials and sun; library and sharing.

## Questions for the owner

1. Which comes first: a design tool that hands over to drafting software, or one that also produces issued drawing sets?
2. May the brief's rule that copied loose geometry becomes a group be changed (FEAT-6)?
3. Is feet and inches the primary market? It affects notation, paper sizes and formats.
4. Is IFC data a goal, or are tags and properties enough?
5. Are paper and sheet fabrication part of the product or a side benefit of the kernel?
6. Should tool names that closely match another product's, such as "Follow Me", be replaced?
7. Will the owner request kernel features (mirror, softening, copying between models), or must the app work around them?

## Not verified

- Importance ratings come from general knowledge of architectural practice. No architect was interviewed; five short interviews would test the top ten.
- Sections were tried only on the small sample. Time on a large model, and cuts through open or curved parts, are unknown.
- Whether mirrored geometry can be made another way in the kernel, such as by editing a saved model, was not explored.
- Findings from other reports were not repeated here.

## Appendix A: capability matrix

**Status:** ● present, ◐ partial, ○ missing. Bare numbers are lines in app.js. "Missing" means absent from the tools (2438), the commands (2405-2429) and the saved file (101-110).
**Importance:** E essential, I important, N nice to have.
**Needs:** A app work only, D document model change, K kernel feature, K✓ a kernel verb or package exists and is unused.

| Capability | Status and evidence | Importance and reason | Needs |
|---|---|---|---|
| **Drawing** | | | |
| Line, chained | ● 1580 | E: basis of drawing | - |
| Rectangle | ● 1622; exact sizes, but see FEAT-13 for commas | E: rooms, walls, openings | - |
| Rotated rectangle | ○ FEAT-4 | I: angled wings | A |
| Circle | ● 1677 | E: columns, ducts | - |
| Polygon | ○ | I: bays, turrets | A |
| Arc, two ends and bulge | ● 1728 | E: curved walls, arches | - |
| Arc through three points; by center; pie | ○ | N: surveyed curves | A, K✓ |
| Freehand | ○ | N: planting beds | A |
| Smooth curves, ellipse | ○ | I: landscape, canopies | A, K✓ |
| Typed lengths and sizes | ◐ no dash form, pitch or coordinates (FEAT-13) | E: exact work | A |
| Edit radius or segments later | ○ FEAT-12 | I: designs change | D |
| **Modifying** | | | |
| Push/pull, through cuts, repeat | ● 1775, brief checks 1-2 | E: main action | - |
| Push leaving the original face | ○ Ctrl is not read (1775-1840) | I: stacking storeys | A |
| Push several faces | ○ one face (432) | N: thickening walls | A, K✓ |
| Move, stretch, fold | ● 479 | E: roofs, adjusting walls | - |
| Rotate; radial copies | ◐ plane from face or locked axis only (2030) | E: angled wings, struts | A |
| Copies in line, multiply, divide | ◐ copies become groups (476) | E: posts, bays, windows | A |
| Scale from grips | ◐ 14 grips, factor only (2076) | I: fitting a length | A |
| Scale about center | ○ | N: adjusting openings | A |
| Mirror, flip | ○ FEAT-10 | E: handed units | A for STEP, K for edits |
| Offset a face outline | ● 1842 | E: wall thickness | - |
| Offset edges or an open line | ○ | E: walls from a plan line | A, K✓ |
| Follow Me, straight flat path | ◐ square profiles only (KA-1) | I: gutters, cornices | A |
| Follow Me, curved path or lathe | ○ refused (600) | I: handrails, domes | A, K✓ |
| Erase | ● 2174 | E: cleaning up | - |
| Soften or smooth edges | ○ no kernel verb | I: curved forms | D or K |
| Hide geometry | ○ | E: see FEAT-1 | D |
| Intersect faces | ◐ solids only | I: roof junctions | A, K✓ |
| Align objects | ○ | N: snaps mostly suffice | A |
| Divide an edge | ○ midpoint snap only | I: setting out bays | A |
| Join edges into one curve | ○ | I: paths, offsets | D |
| Fillet and chamfer | ○ fillet verb unused | N: joinery, furniture | A, K✓ |
| Array along a path | ○ | I: balusters, fences | A |
| **Solids** | | | |
| Union, subtract, intersect | ◐ two groups only (FEAT-19) | I: complex massing | A |
| Trim, split, outer shell | ○ | I: junctions | A |
| Solid check | ◐ "not a closed solid" shown (2509) | I: volumes, printing | - |
| Repair hints | ○ no place shown | I: finding gaps | A |
| **Construction aids** | | | |
| Point, edge and axis inference | ● 1265 | E: accurate drawing | - |
| Axis lock | ● 2363 | E: accurate drawing | - |
| Remembered point alignment | ● 1296-1312 | E: lining up openings | - |
| Lock to a plane | ○ | I: drawing in space | A |
| Parallel, perpendicular | ○ FEAT-4 | E: anything off-axis | A |
| Tangent | ○ | N: curved walls | A |
| Guide lines and points | ○ tape only measures (2216) | E: setting out | D |
| Angular guides | ○ | I: pitches, sight lines | D |
| Change drawing axes | ○ | E: angled buildings | D |
| **Organization** | | | |
| Groups sharing a definition | ● 83, 107 | E: repeated parts | - |
| Nested hierarchy | ○ FEAT-3 | E: storeys and assemblies | D |
| Library, reuse across files | ○ FEAT-9 | E: doors, furniture | D |
| Tags with visibility | ○ | E: storeys, options | D |
| Outliner tree | ◐ flat list (2575) | I: navigation | D |
| Lock | ○ | I: protecting context | D |
| Isolate | ◐ others fade on entry (900) but still block clicks (FEAT-20) | I: working inside | A |
| **Sections** | | | |
| Section planes | ○ FEAT-1 | E: see FEAT-1 | D |
| Cuts with fills | ○ cut faces feasible (FEAT-1) | E: readable sections | A, K✓ |
| Exported section drawings | ○ | E: main deliverable | A, K✓ |
| **Annotation** | | | |
| Linear dimensions | ○ FEAT-7 | E: issued drawings | D |
| Angular, radial dimensions | ○ | I: roofs, curves | D |
| Leader text, 3D text | ○ | E notes; N 3D text | D |
| Area, length and volume of a selection | ● 2497 | E: quick checks | - |
| Saved take-offs, schedules | ○ | I: cost reports | D |
| **Appearance** | | | |
| Face color | ◐ 11 colors, shared by all copies (FEAT-21), lost in some edits (KA-4) | I: options studies | D |
| Textures with positioning | ○ | I: client presentation | D |
| Opacity | ○ | E: glass | D |
| Edge and face styles | ○ one style | I: line, x-ray views | A |
| Shadows by place, date, time | ◐ fixed sun (787) | I: planning studies | D |
| Fog, sky | ○ | N: atmosphere | A |
| **Views** | | | |
| Perspective | ● 782 | E: design view | - |
| Parallel projection | ○ | E: plans, elevations | A |
| Field of view | ○ | I: interiors | A |
| Standard views, fit | ● 1215 | E: orientation | - |
| Saved views | ○ FEAT-15 | E: reviews, sheets | D |
| Walk, look around | ○ | I: interiors | A |
| Zoom window, previous view | ○ | I: large models | A |
| **Site** | | | |
| Location, north angle | ○ | I: sun, permits | D |
| Terrain from contours | ○ | I: sloping sites | D or K |
| Image underlay | ○ FEAT-5 | E: tracing a plan | D |
| **Documentation** | | | |
| Scaled plans, elevations | ○ FEAT-2 | E: main deliverable | A, K✓ |
| Sheets, title blocks | ○ | I: drawing sets | D |
| Vector PDF | ◐ flat patterns only (2664) | E: issuing drawings | A, K✓ |
| Image export | ○ | E: presentations | A |
| Print to scale | ○ | I: desk review | A |
| **Information** | | | |
| Entity info | ◐ read only except group name (2497) | E: correcting | A |
| Model statistics | ◐ faces, edges and volume of loose geometry only; groups are just counted (2552) | N: file health | A |
| Units | ◐ three; fixed precision | E: local practice | D |
| Classification, simple BIM data | ○ FEAT-17 | I: IFC exchange | D |
| Reports | ○ | I: schedules | A |
| **Files and exchange** | | | |
| STEP export | ● 2630; names and assembly dropped (IO-3) | I: fabricators | - |
| STL export | ● 2639 | I: 3D printing | - |
| DXF or DWG in and out | ○ DXF package exists | E: surveys | D, K✓ |
| IFC in; IFC out | ○ reader only (KB-8) | E in, I out: coordination | D, K |
| SKP in | ○ no package | I: existing libraries | K |
| glTF, OBJ out | ○ | I: rendering | A |
| Templates | ○ | I: office standards | A |
| Autosave | ◐ one slot (DATA-1) | E: protecting work | A |
| Named versions | ○ | I: design options | A |
| **Automation** | | | |
| Scripting | ◐ test object only (2767) | I: stairs, facades | A |
| Extensions | ○ | I: specialist needs | A |
| AI assistance | ○ | N: setup and checking | A |
| **Collaboration** | | | |
| Share by link, view on phone | ○ FEAT-18 | E: client review | A, plus a hosted service |
| Comments | ○ | I: review record | D, plus a hosted service |
| Simultaneous editing | ○ | N: teams take turns | D, plus a hosted service |

Appendix A of the IO report lists the formats architects receive and send.

## Appendix B: the ten gaps that most limit real work

1. **Working inside** (FEAT-1, FEAT-20): detailing stops at the closed roof.
2. **Scaled drawings, parallel views** (FEAT-2): the paid deliverable cannot be made.
3. **Nested parts** (FEAT-3): nothing can be managed as a storey, unit or window.
4. **Guides, turned axes, perpendiculars** (FEAT-4): needed for angled sites and all setting out.
5. **Underlays and import** (FEAT-5): projects start from retyped numbers.
6. **Repeated openings** (FEAT-6): each window is manual work.
7. **Dimensions and notes** (FEAT-7): drawings without them cannot be issued.
8. **Components reused between files** (FEAT-9): every door is remodeled.
9. **Transparent materials, real sun** (FEAT-14): client and planning talks depend on both.
10. **Saved views and a view-only link** (FEAT-15, FEAT-18): reviews need the same views, opened anywhere.

## Appendix C: what not to build

- **A photorealistic renderer.** Export glTF with materials instead.
- **Full BIM authoring.** It replaces direct modeling with forms; offer tags, properties and IFC exchange.
- **A general 2D drafting program.** Generate drawings from the model and export DXF for finishing elsewhere.
- **Structural, energy or code-compliance analysis.** It carries liability and needs specialist data.
- **A paid extension store.** It needs review, payments and support staff; start with installable files.
- **A home-grown reader for undocumented proprietary formats.** Upkeep never ends.
- **Sculpting and dense mesh editing.** It conflicts with an exact solid kernel; show scans and meshes as locked references.
- **Virtual reality.** Revisit after the phone viewer.

## Refuted in verification

No finding was refuted. Corrected claims:

- The STEP failure with a mirrored group was blamed on the kernel; the app's own bake step causes it (FEAT-10).
- "After reopening a file the view returns to Iso" is true of a reload, not of Open (FEAT-15).
- The line offset in the kernel probe had three segments, not an L shape (FEAT-12).
- Display precision was given as 1 mm for all metric units; millimeters show one decimal (FEAT-13).
- Model statistics were rated present; they leave out the contents of groups.
- Link sharing needs a hosted service, not a document change; softening and terrain could be held by the app. The counts in FEAT-8 changed accordingly.
