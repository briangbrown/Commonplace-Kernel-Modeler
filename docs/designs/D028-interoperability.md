# D028 Interoperability: import, export and reference content

| | |
| --- | --- |
| Status | Proposed |
| Area | Platform |
| Phase | 3 to 7 |
| Depends on | D002, D003, D004, D005, D006, D007, D008, D009, D010, D011, D013, D014, D016, D018, D020, D022, D029 |
| Addresses | 2026-12 review: FEAT-5, IO-2, IO-3, IO-10, KB-2, IO-5, IO-6, IO-7, IO-11, IO-17, KA-16, KB-4, KB-5, KB-6, KB-8, KB-9, KB-16, KB-17, IO-15, IO-16, IO-18, IO-20, KB-11, KB-12, KB-13, KB-18, KA-12, IO-14, BUG-21 |
| Tracking issue | [#33](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/33) |

## Summary

An architect can start from what they are given: a picture or PDF page to trace, then a DXF survey, a STEP part, a mesh or an IFC model.
Solids arrive as editable components, and everything else as reference content, which is snapped to but not edited.
Exports write the model or a selection, each placement as it stands.
Every import and export says what was left out.
Format code runs in a worker that the user can stop.
Converters for SketchUp, DWG and IFC follow in Phase 7, in the same frame.

## Problem

- **Nothing can come in.** Open accepts only Plumbline's files, and a survey or a scan has no place (FEAT-5, IO-10). Kernel packages read four more formats (KB-2).
- **Exports are one function.** `exportText` in `app.js` returns text from three branches, so binary formats have no path (IO-2).
- **STEP loses things.** One mirrored group stops the file (IO-5). Names, sharing and colors are dropped (IO-3, KA-16, KB-6).
- **STL comes from display triangles,** up to 49 mm off a curve of 50 m radius, and open faces go out unannounced (IO-6, IO-7).
- **Losses are silent.** The message is "Saved" even for a STEP file with no geometry (IO-17, IO-20).
- **Readers trust their input.** Some cut-off files read as complete (KB-4), and a DXF of under 300 bytes gave 90,000 entities (KB-16).

## Goals

1. A plan is placed at true size from its known scale, or from two points and a typed distance.
2. An import changes nothing until its content is read and placed.
3. Every import and export reports by count what was left out, changed or assumed.
4. Each export, read back, has the model's size and volume, and its solid count unless bodies merge.
5. A new format is one table row and one module, loaded on first use.

## Non-goals

- Drawings and pictures as output, KB-12's export half included: [D021](D021-drawings-output.md). Schedules: [D019](D019-annotations-quantities.md).
- FBX and USD, SVG as input, and OBJ as output: glTF and DXF serve instead.
- Editing meshes and IFC elements in place, and lines from a PDF.
- The kernel's files (IO-10): STEP serves instead.

## Design

"Measured" means measured for this design ([measurements](../reviews/2026-12/measurements.md)).

### The formats

**Decision: exact solids come in as components, and everything else as reference content.**

| Format | Comes in as | Goes out | Phase in, out |
| --- | --- | --- | --- |
| PNG, JPEG | Picture | D021 | 3 |
| PDF | Picture of one page | D021 | 3, 7 |
| STEP | Components with exact solids | Exact solids with colors | 4, 3 |
| STL | Mesh | Bodies for printing | 4, 3 |
| DXF | Linework by layer | D021's views | 4, 7 |
| OBJ, Collada | Mesh | No | 4 |
| glTF (`.glb`) | Mesh | Named, shared parts with materials | 4, 4 |
| IFC | Mesh by level and class | Building elements | 4, 7 |
| 3MF | No | Separate, named, colored bodies | 4 |
| SketchUp | Components, tags, materials | No | 7 |
| DWG | Linework by layer | No | 7 |

Until the last two are there, Import advises saving such a file as Collada, glTF or DXF.

### One table, run in the worker

**Decision: each format is a row of a declaration table, and its code, for imports and exports, runs only in the runner, [D008](D008-security-privacy.md)'s worker.**

```ts
// core/formats. The file dialog, drop, paste, D022's menus and D029's entries read it.
interface FormatDeclaration {
  id: string; title: string; summary: string        // "step"; never renamed
  extensions: string[]; mediaType?: string
  import?: { yields: ("solids" | "picture" | "linework" | "mesh")[]; options: Schema }
  export?: { options: Schema; leavesOut: string[] }  // message codes (D009), shown beforehand
  advice?: string                                    // for a format that is not read: "import.advice.dwg"
}
// The module behind a row, loaded by the runner's worker on first use.
interface FormatModule {
  look?(file: Blob, control: Control): Promise<Result<Facts>>       // cheap, builds nothing
  read?(file: Blob, options: object, control: Control): Promise<Result<Imported>>
  write?(input: ExportInput, options: object, control: Control): Promise<Result<Blob>>
}
interface Control { signal: AbortSignal; limits: ImportLimits             // the table under Limits
                    progress(stage: string, done: number, total: number | null): void }
interface Facts { unit?: string; size?: Vec3; pages?: { size: [number, number] }[]
                  parts?: { id: string; title: string; count: number }[] }   // layers, levels, classes
interface Imported {
  solids?: Fragment                                  // D016: components in one group named after the file
  reference?: { data: ReferenceData; matrix: Matrix }
  assets: Part[]                                     // D011: converted content
}
interface ExportInput {                              // built by the core; plain data
  name: string; time: number                         // the document's name; the host's clock
  geometry: Record<Id, unknown>                      // saved form of each definition used (D003)
  placed: { path: Id[]; definition: Id; matrix: Matrix; name?: string; materials: Record<string, MaterialUse | null> }[]
  materials: Record<Id, MaterialData>                // D018, by face above
  assets: Part[]                                     // the materials' pictures
  // D021 adds the view to draw, and D019-8 a `table`. A picture's pixels are drawn by the page, not the runner (D021).
}
// Core (D029) gains look(file), import(file, options) and convert(object, parts, as).
// RunnerJob (D008) gains the kinds look, import, convert and export.
```

- **Why exports.** A STEP file of 192,000 placed faces took 6 to 8 s and 1.7 GB of memory (measured), and can be stopped there.
- **Where code lives.** Kernel packages are wrapped beside D003-9's code. glTF, OBJ, Collada and 3MF get small modules of our own, because three.js's Collada loader and glTF exporter need features that Node lacks (measured).
- **PDF** is drawn by `pdfjs-dist` (Apache-2.0) behind `Host.images`, in the browser only. It is 0.42 MB compressed, with its fonts bundled, and needed no policy change (measured).
- **Loading.** The page loads only the STEP package, which shares the kernel's file (D002).

### An import, end to end

**Decision: an import enters the document by one command, when the user places it.**

```mermaid
flowchart LR
    file["File > Import,<br/>drop or paste"] --> look["Look:<br/>unit, size, pages, parts"]
    look --> ask["Dialog: unit, scale,<br/>page and area, parts"]
    ask --> read["Read, check, convert"]
    read --> place["Follows the pointer<br/>until a click"]
    place --> command["One command,<br/>one undo step"]
    command --> report["Loss report"]
    read -.-> stop["Refused or canceled:<br/>nothing changes"]
```

- **Units.** The dialog says "Survey.dxf is 84.2 m by 59.4 m". If the file states no unit or up direction, the user chooses.
- **Survey coordinates** follow the site origin of [D020](D020-views-scenes.md), so two files from one survey line up.
- **Pasted pictures** go this way too (IO-14).

### Reference content

**Decision: reference content is a document object that holds converted content, never the foreign file.**

```ts
// `data` of a document object of type "reference-content" (D010).
// The envelope holds name, parent, tags and the pose; its matrix may turn, move and scale evenly, nothing else.
interface ReferenceData {
  kind: "picture" | "linework" | "mesh"
  asset: string              // named by its hash (D011)
  size?: [number, number]    // a picture's width and height in meters, before the matrix
  opacity: number            // 0.1 to 1
  off: string[]              // layers, levels or classes switched off
  source: { format: string; file: string; part?: string }   // the file's name without its folder; page or area
}
// Assets. picture:  PNG or JPEG, encoded afresh by Host.images, which drops hidden data.
//         linework: lines, arcs, ellipses, splines and texts with their layers, in meters, as tables in D011's encoding.
//         mesh:     glTF binary with triangles, sharp edges as lines, and per part a name, class, id and level.

{ type: "addReference", parent, matrix, name, data }             // an asset is held by the core until a command names it
{ type: "changeReference", object, opacity?, off? }
{ type: "scaleReference", object, from, to, length }             // evenly, about `from`
{ type: "replaceReference", object, data }                       // a newer issue of the file; the pose stays
```

- **Snapping.** The client gives an asset the shape of D003's read model, so [D014](D014-inference-guides.md)'s snaps find it. A mesh offers its corners and sharp edges, a picture only its plane. At equal rank the model wins, and the marker names the source: "Endpoint in Survey".
- **Set Scale.** The user clicks two points and types their distance. For a PDF page, choosing 1:100 is enough.
- **Tracing.** A picture is drawn over bare faces in its plane and under their edges, so tracing does not hide it.
- **As an object** it can be tagged and hidden, and is locked when placed (from D016-3). The commands above unlock and relock it in the same step. Model exports leave it out.
- **Sharpness.** A picture keeps at most 8,192 pixels on its longer side.

### Solids, and turning reference content into geometry

**Decision: STEP makes solids directly; linework and small meshes become geometry when the user asks.**

- **STEP.** Each body becomes a component named as in the file and each placement an instance, pasted in one group as a D016 fragment. An assembly of 18 placements took 0.3 s (measured; KA-12).
- **Make Edges** draws chosen layers into a new group. Closed outlines become faces.
- **Make Solid** passes a mesh through the kernel's STL reader. The result is labeled "fitted", because corners may move (KB-13), or the user keeps the triangles. Limits: 20,000 triangles (IO-11) and 2,400 resulting faces.
- **Both** run in the runner and paste a fragment, so the many kernel steps of `drawDxf` are one undo step (KB-5). The reference content stays.
- **IFC** is context: the user picks levels and classes before anything is built, and an element shows its class, name and GlobalId.

### Exports

**Decision: an export writes the visible model or the selection, each placement by its matrix, and no copy is transformed.**

| Format | Carries | Leaves out |
| --- | --- | --- |
| STEP | Exact surfaces, face colors ([D018-6](D018-materials.md)), the document's name | Names and sharing of parts, opacity, pictures |
| STL | Triangles within a tolerance | Colors, names; touching bodies merge |
| 3MF | The same, with bodies kept apart, named and colored | Pictures |
| glTF | Names, nesting, shared copies, materials with opacity and pictures | Exact surfaces |

Assumption: the last two rows; D028-10 tests them.

- **Hidden objects** are left out and counted, unless asked for. A solid's hidden faces are written, so it stays closed.
- **Every placement,** nested, mirrored or stretched, keeps its matrix. The STEP writer took all ten kinds tried (IO-5, BUG-21).
- **Empty items** are skipped and named. An empty export is refused (IO-20). Open bodies are written, with a warning.
- **Options.** A unit: meters for STEP, millimeters for prints. Prints take a scale and a tolerance (0.1 mm). Files take the document's name (IO-15).
- **Too large.** STEP is refused above 100,000 placed faces, until the kernel can write a shared part once: 96,000 took 0.9 GB of memory (measured).

### Converters that come later

**Decision: SketchUp in, DWG in and IFC out are three converters of their own, in Phase 7 ([ADR-0038](../decisions/0038-a-converter-for-each-foreign-format.md)).**

- **For the user** they are rows like the others: Import offers what can be read, and Save As what can be written. Save As makes a converted copy with its loss report, and the open document stays as it is.
- **What exists.** Young readers for SketchUp and DWG under the MIT license. No kernel package writes IFC. Looked up on 1 January 2027, not tried.
- **Each begins** with a trial, a look at licenses and the maker's terms, and a design of its own.

### The loss report

**Decision: a loss report is the list of notices an import or export returns, made from the kernel's ledger, its list of what it kept, changed or lost, and Plumbline's count.**

The ledger omits loose edges, dropped names and missing content (KB-17), so each wrapper compares what it handed over with what came back.

```ts
// Notice (D003). A ledger entry with no code yet shows the kernel's own sentence.
{ code: "export.left-out", level: "warning",
  data: { effect: "left-out" /* or "changed", "assumed" */, what: "names", count: 4, names: ["Post", …] } }
```

The status line says "House.step: 9 solids", and a notice, "4 names left out", offers Details.

### Limits and cut-off files

**Decision: a file that lacks its end is refused as cut off, and limits apply before a reader runs and to what it returns.**

| Check | Rule | Basis |
| --- | --- | --- |
| End of file | STEP, IFC, DXF, Collada and text STL need their end marker, binary STL and glTF their stated length. OBJ has neither, so its dialog shows counts. The user may import the rest, reported as incomplete. An empty result is a failure. | KB-4 |
| File size | 128 MB; STEP and IFC 30 MB | A full worker takes the tab down (D008), and upstream reports 2.6 GB for a 74 MB IFC file (IO report). |
| Drawing | 500,000 entities, counted before `readDxf` runs | KB-16; 50,000 lines took 0.2 s (measured) |
| Mesh | 1,000,000 triangles | Assumption; D028-7 measures it |
| Pictures in a document | 100 million pixels, D008's `pixels` | 400 MB of graphics memory (computed) |

Every failure is a refusal with a code, even when a reader throws or is canceled (KB-18).

### Kernel packages and requests

**Decision: the four format packages share the kernel's exact version and move with it (KB-9), each behind one wrapper written from its declarations.**

A misspelled unit option is ignored and gives lengths 1,000 times too small (IO-18, KB-11), so wrappers are type-checked and round trips assert a size.
Requests for [D003](D003-kernel-boundary.md)'s page: names and shared parts in `writeStep` (IO-3, KA-16), colors and nesting in `readStep` (KB-6), a missing end marker reported (KB-4), loose edges and dropped names in the ledger (KB-17), `drawDxf` as one history step (KB-5).

### Tests

**Decision: exports are read back on every pull request, and files from other programs are read each night.**

- **Round trip:** solid count, whether each is closed, unit, size, volume and, where readable, names and colors (IO-16).
- **Cut-off:** fixtures cut inside and between records are refused, OBJ excepted.
- **Exchange files:** `tests/exchange/` records each file's source, license and expected counts.
- **By hand:** two other programs open each writer's file before it ships.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Pictures and PDF first, then DXF, meshes, STEP, IFC | Tracing needs no kernel work. | STEP and DXF first (KB-2). |
| 2 | Meshes and drawings stay reference content until converted | A 20,000-triangle terrain took 16.5 MB as faces (IO-11). Five of 194 drawings did not finish (KB-12). | Everything as kernel faces. |
| 3 | Store converted content only | No reader is needed later. | Keeping the original file. |
| 4 | Set Scale is its own action. SketchUp users resize with Tape Measure (not verified). | It scales one object only. | Tape Measure for both. |
| 5 | SketchUp, DWG and IFC get converters, in Phase 7 | The owner's answer ([ADR-0038](../decisions/0038-a-converter-for-each-foreign-format.md)). | A conversion service: not local first. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | Object type `reference-content` and its assets, in D011's open places. |
| Performance | No start-up cost. D028-2 and D028-7 add cases to [D007](D007-performance.md)'s benchmark. |
| Security and privacy | Foreign files are read only in the runner. D008's privacy page lists the file name that a document keeps. |
| Accessibility | Everything works from the keyboard, placing by typed position. |
| Help and documentation | Guide pages on tracing and formats. The STEP limits join the limitations register. The [glossary](../glossary.md) gains loss report and linework. |
| Tests | See Tests. |
| Kernel | `readStep`, `writeStep`, `readStl`, `writeStl`, `readDxf`, `drawDxf`, `readIfc`, `readIfcDocument`: experimental, stable by 2027-Q2. Largest verified: writers 192,000 placed faces, `readDxf` 50,000 lines, `readStep` 18 placements, `readIfc` 4 elements, `readStl` 20,000 triangles, `drawDxf` 60 lines. Without one, its row is off. |

## Risks

| Risk | Response |
| --- | --- |
| Not verified: PDF scans, embedded fonts, and PDF in Firefox and Safari. | D028-3 tests them. If one fails, a message advises a picture. |
| Not verified: other programs accept our files (IO report). | The check by hand. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D028-1 | Format table, the runner's new jobs, loss reports, today's exports as rows, wrapper checks with probes, requests | 3 | L | D008-7, D009-4, D029-1, D003-9 | Today's exports run in the worker with unchanged geometry, Cancel stops one, and a model of loose edges is refused. |
| D028-2 | Reference content: object, commands, drawing, snaps, Set Scale; pictures by dialog, drop and paste | 3 | L | D028-1, D010-7, D010-8, D011-8, D014-1 | The sample's plan is scaled from two points and traced, shows through the traced faces, and survives save and open. |
| D028-3 | PDF pages: page, area and drawing scale | 3 | M | D028-2, D006-6 | An A1 page at 1:100 is placed 84.1 m wide in each supported browser. |
| D028-4 | STEP and STL exports rebuilt, with round-trip tests | 3 | L | D028-1, D010-6, D016-3, D018-6, D009-8 | Nested, mirrored and stretched copies read back with their count, size and volume, and the report names a hidden object. |
| D028-5 | Exchange files with records, the end-of-file checks with their cut-off cases, the nightly run | 4 | M | D028-1, D005-9 | Every importable format has files from three programs, or the gap is listed, and each cut copy is refused. |
| D028-6 | DXF as linework: layers, units, survey origin, entity limit | 4 | L | D028-2, D028-5, D020-5 | Two drawings of one survey line up, snaps find arc centers, and a file past the limit is refused. |
| D028-7 | Meshes: STL, OBJ, Collada and glTF | 4 | L | D028-2, D028-5, D007-9 | One chair in four formats arrives upright at one size, and the triangle limit is set by D007's frame budget. |
| D028-8 | STEP as components | 4 | L | D028-1, D028-5, D016-7 | The assembly arrives as 5 components and 18 instances in one undo step. |
| D028-9 | Make Edges and Make Solid | 4 | L | D028-6, D028-7, D016-7 | A DXF outline is pushed into a wall, and a holed block becomes a closed solid. |
| D028-10 | glTF and 3MF exports | 4 | L | D028-4, D018-7 | Names, materials and shared copies read back. |
| D028-11 | IFC as context, by level and class | 4 | L | D028-7, D016-4, D020-5 | One level of a real building file is placed, and an element shows its GlobalId. |
| D028-12 | Read SketchUp files: trial, design, converter | 7 | XL | D028-5, D016-7, D018-7 | Ten real files arrive with their size, components and tags. |
| D028-13 | Read DWG files: trial, design, converter | 7 | L | D028-6 | Ten real drawings arrive as their DXF copies do. |
| D028-14 | Write IFC files: trial, design, converter | 7 | L | D028-4, D016-4 | A checker finds no error, and another program shows the sample's levels and volumes. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Is a PDF library worth its upkeep? | Yes. No: users save pages as pictures. | Yes: its size gives the scale. |
| 2 | Which consultant's format follows pictures? | DXF. STEP. IFC. | DXF: surveys come first (IO, Appendix A). |
| 3 | Which real files may be published as tests? | Files made or openly licensed for it. Project files, with consent. | The first. |
