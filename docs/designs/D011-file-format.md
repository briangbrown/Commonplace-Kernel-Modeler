# D011 File format: strict reader, compact archive and compatibility

| | |
| --- | --- |
| Status | Proposed |
| Area | Data |
| Phase | 0 to 2 |
| Depends on | D002, D003, D005, D006, D007, D008, D010 |
| Addresses | 2026-12 review: SEC-5, DATA-5, COLLAB-12, DATA-6, DATA-9, DATA-10, IO-4, IO-21, KC-3, PERF-10, DATA-14, DATA-18, DATA-19, KC-14, ARCH-3, BUG-14, DATA-4, IO-1, SEC-1, SEC-4, API-17, COLLAB-13, DATA-17, DOCS-10, DOCS-18, OPS-5 |
| Tracking issue | [#16](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/16) |

## Summary

One strict reader yields a whole, checked document, or refuses with a code and changes nothing.
Today's files are frozen as version 1 and stay readable.
Version 2 is an archive of binary tables: for a large model two fifths of compressed JSON, and no slower to read.
Each definition's display triangles lie beside its exact content, so a model shows before the kernel has read it, while the file arrives.
A text twin holds the same document as JSON, for people and agents.
No existing format can be the base, so this one is made from standards.

## Problem

Phase 0 made files safe. Three problems are left.

- **Large.** JSON repeats every name and id: House, a test model of 20,606 faces, takes 28 MB, 3.4 compressed (PERF-10).
- **Slow to show.** Nothing shows until the kernel has loaded, checked and drawn everything: 4 s for House.
- **One text.** An image has no place (IO-21), and a change to one definition writes all of them.

## Goals

1. No outside document reaches the model, the page or storage unchecked.
2. Every release opens every file an earlier release wrote, proved in CI.
3. An older release never damages a newer file.
4. Equal content gives one hash, and a file holds no edit history.
5. A House file is at most 2 MB, and shows within 1 s.
6. Every document can be written as text and read back without loss.

## Non-goals

- Where documents are kept: [D012](D012-storage.md). Undo past saving: [D034](D034-history.md). Compare and merge: [D032](D032-sharing-history.md).
- The reader's limit values, its isolation, and hostile test files: [D008](D008-security-privacy.md).
- Other programs' formats: [D028](D028-interoperability.md)'s converters. Refusal wording: [D009](D009-errors-recovery.md).
- Signing and encryption.
- Removing unused surface records, which keep an erased face's plane and edges (DATA-6): upstream offers no supported way.

## Design

### The promise

**Decision: four sentences are the contract (D000 rule 9), and every release is tested against them.**

1. **Old files always open:** every release opens every file that any earlier release wrote.
2. **Newer files are refused cleanly.** A release that cannot read a file in full says what is needed and changes nothing.
3. **Unknown data is preserved,** in every place that the schema declares open.
4. **A document that was not fully read is never rewritten.** It can only be saved as a new document.

Sentence 3 stops at the kernel's records: it drops keys it does not know (measured), so a stamp guards them.

### The strict reader

**Decision: one function in `core/formats` reads every document, from any source, in six stages.**

```mermaid
flowchart LR
    src["File or stored text"] --> c["1 Container<br/>size, list of entries"]
    c --> s["2 Stamps<br/>format, schema, requires"]
    s --> v["3 Schema<br/>hashes, types, ranges, counts,<br/>depth, unknown keys"]
    v --> m["4 Migration<br/>older shapes, in memory"]
    m --> i["5 Invariants<br/>the checker of D010"]
    i --> g["6 Geometry<br/>records walked, kernel load"]
    g --> ok["Candidate document<br/>with notices"]
    c -.-> no["Refusal with a code:<br/>nothing changes"]
    s -.-> no
    v -.-> no
    i -.-> no
    g -.-> no
```

Its types and calls stand [below](#types-and-calls).

- **A candidate.** The reader builds beside the open document, which Open replaces only once the candidate passed and was displayed (D001-4).
- **No silent repair.** Anything outside the schema refuses the file.
- **`validate` problems are notices.** A refusal would lock users out of models they can still edit.
- **Salvage.** After `file.damaged` or `file.geometry` a host may read again, leaving out and listing what is unreadable. A new id keeps it from overwriting its source.

### Version 1, frozen

**Decision: version 1 is the shape that Phase 0 left, published as [Appendix A of the DATA report](../reviews/2026-12/reports/DATA.md) (DATA-18).**

### Why a format of our own

**Decision: Plumbline keeps a format of its own, made from published standards. Other formats are for import and export.**

A file must return the kernel's records exactly, keep what a release does not know, spell equal content in one way, and let one definition be read and written alone.
[The study](../reviews/2027-01-file-formats/README.md) looked at about fifty formats.

- **None does all four.** OpenUSD and glTF carry our records as private data, which their tools drop or cannot show. 3DM has no ids on edges and vertices. Building formats hold meshes. SQLite can give equal content other bytes.
- **Their best ideas are here:** the scene before its geometry (OpenUSD), triangles beside the exact shape (3DM), stamps to read and to write (iModel), hashed shapes and columns (Speckle). Members go by name: by place, Fragments broke.

### Version 2: the archive

**Decision: a version 2 file is one ZIP archive with the extension `.plumbline`, written in an order that can be drawn while it arrives.**

```text
mimetype                 first and uncompressed: application/vnd.plumbline+zip
manifest.json            stamps, the hash of the document record, and the entries that it does not name.
                         Display parts are not listed: they would stand in front of the first picture
thumbnail.png            optional, derived; supplied by the host
document                 the document record of D010: names, tags, instances, and each definition's version and hash
content/<version label>  one definition version: the kernel's records and the entity attributes, written once
                         however many definitions carry the label
display/<version label>  derived: that content as it is drawn. Follows its content. Names that content's hash, the kernel
                         release and the version of its rules, and has no hash of its own
assets/<SHA-256>         binary content of document objects, named by the hash of its bytes;
                         kept while any text in the document record equals that name. A listed asset that is missing
                         gives a notice, and the document opens without it
copies/model.step        optional, derived; supplied by the adapter
```

Contents whose instances show most for their bytes come first. A reader takes any order.

- **Nothing is appended.** A save writes a whole file, and copies compressed entries that did not change. An appended file would keep erased work.
- **Open places,** where unknown data is kept: `ext`, attribute keys, setting keys, unknown object types whole, unknown keys in a known type's `data`, and entry roles. Elsewhere an unknown key refuses the file.
- **No history.** A file holds one document version: no kernel edit record, undo steps or lineage steps (D010).
- **STEP copy.** It keeps geometry readable without this kernel. Never read back, and off by default (IO-3). D028's size limit applies.

### Tables in CBOR

**Decision: contents and the document record are written as tables, in the one spelling that the CBOR standard fixes ([RFC 8949](https://www.rfc-editor.org/rfc/rfc8949.html)).**

```text
as JSON records                                          as a table
{ "id": "kq3v_a0", "point": [0, 0, 0] }                  texts    kq3v_ with the counts a0 a1 a2    once in the entry
{ "id": "kq3v_a1", "point": [6.1, 0, 0] }                id       0  1  2                           places in that list
{ "id": "kq3v_a2", "point": [6.1, 4.3, 0], "x": true }   point    0 6.1 6.1   0 0 4.3   0 0 0       every x, every y, every z
                                                         x        0 0 1, true                       a bit for each row

Texts are numbered as they are used, column by column. Of a table's columns, the one with the most values goes first.
Places and counts are stored as the difference to the one before.
Lists of one length are turned, as `point` is. Other lists stand one after the other, with their lengths.
A column that some rows lack has a bit for each row.
Each column names its kind. The first kind that fits is taken, so a writer has no choice.
```

- **A member is a column,** under its own name. No list of known members exists, so a new one needs no change here.
- **Numbers are exact,** the sign of zero too.
- **One spelling.** Equal records give equal bytes and hashes. A reader refuses any other spelling and any unused byte, so nothing can hide in an entry.
- **Few bytes can claim many rows,** so a reader counts rows and their letters against D008's limits before it makes them.
- **The gain is size,** not speed. CBOR alone saves 3 to 4%, the tables the rest.

Hashes cover entries before compression, which differs between browsers, so equal documents need not be equal files.
Unequal hashes prove nothing: ids and orders differ between sessions (KC-14, COLLAB-12).
An entry leaves out the kernel's save stamp, edit record, merge record and tolerances.
D027-10 publishes the exact rules.

### Display triangles beside the content

**Decision: each content has a *display part*, which shows the model before the kernel does, and which nobody trusts.**

- **Small:** 109 KB for House. Corners are places in a face's outline, like faces share triangles, and points on curves are computed.
- **Checked when written** against the kernel's triangles. An edge that its rules miss by over a billionth of a meter is stored in full.
- **Derived.** A reader drops it when its content, kernel release or rules differ.
- **For looking only.** It has no hash, so nothing is picked, measured, snapped to, exported or saved from it. The kernel's triangles replace it.
- **Shown before the file ends.** If the file proves cut or altered, the picture goes, and the user is told.

### Opening in three steps

**Decision: a document is seen, then checked, then edited, and a budget holds for each step.**

Measured in Chromium, three engines in brackets ([study](../reviews/2027-01-file-formats/README.md#the-chosen-form-measured)):

| | House | Budget | Building | Budget |
| --- | --- | --- | --- | --- |
| File size | 1.37 MB | 2 MB | 6.90 MB | 10 MB |
| Seen: everything can be drawn | 0.35 s (0.35–0.50) | 1 s | 1.7 s (1.5–2.9) | 4.5 s |
| Checked: records read, kernel started, loaded, validated | 2.4 s (2.4–4.4) | 6.5 s | 11.3 s | 30 s |
| Saved, 2,400 faces changed | 34 ms (34–47) | 200 ms | 116 ms (116–138) | 400 ms |
| Saved, everything new | 0.8 s (0.8–1.1) | 1.7 s | 3.6 s | 12 s |

- **"Checked" and the last row are sums.** The kernel takes nine tenths of the first. Its triangles, 1.5 and 8.0 s more, come before editing.
- **Saving leaves out** the kernel's own save and, for one definition, its display part, about 40 ms (computed).
- **Once is enough.** A device remembers by hash which contents passed with this kernel release (D012). A file never says so itself.
- **At 5 Mbit/s** the first definition shows after 0.34 and 1.1 s, and everything after 2.3 and 11 s.

### The text twin

**Decision: every document can be written as one JSON text and read back with the same hashes.**

Names are sorted, each record has its own line, assets stand as base64, and derived entries are left out.
"Save a copy" and `plumbline convert` (D029) write it as `.plumbline.json`. Open takes it.

### Stamps, migrations and fixtures

**Decision: a reader refuses on the `requires` stamps alone, and every schema change ships with a migration and a fixture.**

1. **An addition that older releases can carry without understanding** goes in an open place and raises `schema` only. A rollback stays `safe`.
2. **Any other change**, version 2 itself included, raises `requires`, and its release is a `barrier` (D006).
3. **A writer never lowers a stamp it read.**
4. **A migration** is a pure function over plain data, from one schema to the next.
5. **A fixture** is a file a release wrote, kept unedited with its expected counts, volumes and notices: one per schema, kernel release and refusal code. CI opens them all, also under each new kernel (D003, DATA-19).

**The kernel floor.** On each pull request the kernel named by `requires.kernel` loads and re-saves what the installed one wrote.
If the records differ, the floor rises, and the release is a `barrier`.

The schema is declared once (D002), and its JSON Schema is generated and committed (DOCS-10).

### When the format is stable

**Decision: the owner declares the format stable, which lets D006 leave 0.x, when all four hold.**

1. Releases write version 2 only, every fixture passes, and the House budgets hold.
2. A later release has added to the schema without raising `requires`.
3. The schema, the exact rules and the promise are published (D027-10).
4. The kernel no longer tags `saveModel` and `loadModel` experimental.

After that, raising `requires.read` needs a major release.

### Types and calls

```ts
read(source: Blob | ReadableStream | string, options: ReadOptions): Promise<Result<Opened>>   // notices travel in the Result (D003)
interface ReadOptions {
  limits: ReadLimits
  geometry: Geometry      // D003: a new one, which holds the candidate's models beside the open document's.
                          //   Phase 0: the kernel's release, loadModel and validate,
                          //   and `z` beside them.
  onPicture?(picture: Picture): void   // D011-10: the instances, then each display part as it arrives, unchecked.
                          //   For the view alone: nothing can be picked or saved from it
  passed?: ReadonlySet<string>   // from D012-3: hashes of contents that passed here with this kernel release, loaded as checked
  salvage?: boolean
}
interface Opened {        // what D004's restore takes. Plain data, so it may cross core/api (D002)
  document: Document      // D010; in Phase 0, today's { units, root, defs, insts }
  saved: Record<Id, unknown>   // from D011-4: each definition's kernel records, as Geometry.save gives them (D003)
  display: ReadModel[]    // from D011-4: one per definition (D003), from the kernel. Only a document that was drawn
                          //   replaces the open one. restore and replaceDocument (D004) then take the candidate's
                          //   Geometry if the core still holds it, or load `saved` as checked
  parts: Part[]           // assets, and entries of an unknown role: handed back to write
  ignored: string[]       // entries that nothing names: never written back, and a notice
  source: Pick<Manifest, "schema" | "requires" | "ext" | "name" | "ancestors" | "document">   // the first three go back to
                          //   write, which lowers no stamp. The others decide about a file that returns (D034)
  complete: boolean       // false only under salvage: the host saves it as a new document
}
interface Part { entry: Entry; data: Blob }   // Entry: see the manifest, below
type Picture =            // what onPicture gets, one at a time
  | { document: Document }   // first: what stands where, without geometry
  | { version: Id;        // then a display part, for every definition that carries this label. Types: D003
      faces: Map<Id, Pick<FaceRead, "positions" | "normals">>; edges: Map<Id, Pick<EdgeRead, "points" | "soft">> }
type FileRefusal =        // Refusal codes, all of kind "input" (D003); D009 words each one (DOCS-18)
  | "file.not-plumbline"  // stage 1: not JSON, not an archive, or another format name
  | "file.too-large"      // any stage: over a limit, which the data names
  | "file.damaged"        // stages 1 and 3: the text, archive or an entry is cut off, missing or fails its hash.
                          //   A missing asset or display part is none
  | "file.newer"          // stage 2: the data names the schema or kernel release needed;
                          //   stage 6: the definition with newer records
  | "file.invalid"        // stages 3 and 5: a value or a rule, with its path
  | "file.geometry"       // stage 6: the kernel refused a definition's records; its code is kept.
                          //   It is given { format, formatVersion, mesh } and nothing else.
interface ReadLimits {    // D008 owns the values. A release may raise one, never lower it. For D011-1:
  bytes: number           // 128 MB of version 1's JSON text. A Building-size document has up to 143 MB (measured),
                          //   so the text twin gets more
  depth: number           // 32; today's files nest up to 12 deep (measured)
  definitions: number     // 10,000
  instances: number       // 100,000
  nameLength: number      // 256 characters; version 1 cuts a longer name
  magnitude: number       // 1e9, for any coordinate or matrix entry
  // Version 2 adds entries, entryBytes, totalBytes, rows, values, letters, stringLength and objects; D008 adds ranges and pixels.
}
// Ids: Plumbline's are 1 to 64 letters, digits, "_" or "-". Tables keyed by ids have no prototype.

write(document: Document, from: { geometry: Geometry; source?: Opened["source"]; parts: Part[]; thumbnail?: Blob;
      name?: string; ancestors?: Id[] },   // the last two from D012's library: D010's document holds neither
      options?: { stepCopy?: boolean; text?: boolean }): Promise<Result<Blob>>   // text: the text twin. Refuses a document past
                          //   a limit, unwritten (D008-7)
```

```ts
interface FileV1 {             // as serializeDoc writes it: every member is required unless marked
  app: "plumbline"
  version: 1                 // a higher number, or an archive, is refused as file.newer
  units: "ftin" | "m" | "mm"
  root: PartV1
  defs: ({ id: Id; name: string } & PartV1)[]
  insts: { id: Id; defId: Id; matrix: Matrix }[]  // defId exists; the matrix meets D010's invariant 3
                                                  // No id repeats, and none is "root".
  generator?: BuildInfo      // ignored (D006)
  requires?: { kernel: string }   // obeyed: the oldest kernel release that reads the records in full
}
interface PartV1 {
  mesh: unknown              // the kernel's save, since D011-2 as { format, formatVersion, mesh } alone
  colors: [face: string, color: string][]   // "#rrggbb" (SEC-1); no face repeats
}
// Older builds could write paint for a face that no longer exists (D010), and a name over the limit.
// The reader drops the first and cuts the second.
```

```ts
interface Manifest {
  format: "plumbline"
  schema: number          // the file's version: 2 for the first archive, one more at each published change;
                          //   the newest whose data it may hold
  requires: {             // a release that has less refuses the file as newer
    read: number          //   the oldest schema whose reader understands this file in full
    write: number         //   the oldest that may also save it. Until a release can show a file that it may not save,
                          //   it treats `write` as `read`
    kernel: string        //   the oldest kernel release that reads its records in full: "0.2.0";
                          //   compared with Geometry.stamps().kernel (D003)
  }
  generator: BuildInfo    // the build that wrote the file (D006, OPS-5); no reader branches on it
  name?: string           // what the user calls this version (D032)
  ancestors?: Id[]        // up to 64 document versions before it that were opened, named or written to a file, newest first (D032). Both can be given later,
                          //   so no hash covers them (D034)
  document: string        // SHA-256 of the entry `document` before compression. It names every content by hash, so this one hash
                          //   stands for everything that is not derived
  entries: Entry[]        // the thumbnail, assets, copies and unknown roles
  ext: Record<string, unknown>
}
interface Entry {         // in a plain ZIP: no encryption, parts or 64-bit fields, stored or deflated, one fixed date,
                          //   sizes and checksum before the bytes, UTF-8 names that are keys, never file paths, none twice
  path: string
  role: string            // "thumbnail" | "asset" | "copy"; an unknown role is kept
  sha256: string          // of its bytes before compression
  type?: string           // media type
  derived?: true          // made from the rest: a writer that cannot remake it after a change drops it
}
interface Content {       // one definition version, never rewritten
  kernelFormat: string    // the records' format date, passed to the kernel's loader, which refuses a newer one
  mesh: unknown           // the kernel's records, from Geometry.save (D003). The upgrade gate fails when a save
                          //   has a member beyond format, formatVersion, tolerances, version, since and merged
  faces: Record<string, Attributes>   // D010
  edges: Record<string, Attributes>
}
// `document` is D010's Document, with each definition as
// { kind, name?, version, content, attributes, ext? }.
// `content` is the SHA-256 of its entry before compression. One label with two hashes refuses the file.
// Lengths are meters (D010).
// In a file of a newer schema, an object whose `data` holds a value this release cannot read is kept unread,
// as an unknown type is, with a notice. In any other file such a value is file.invalid.
// A version 1 file maps onto it, in memory from D011-4 and in files from D011-8:
//   root      the root definition
//   defs      components with the same ids; from D010-5 a repeated name gains a number, with a notice
//   insts     instances with the same ids, placed in the root
//   colors    the attribute "paint" of each face (D010); from D018-2, one material per color
//             and the attribute "material"
//   units     units.length, with the default precision of D013
//   absent    document id, root id and version labels, derived from the SHA-256 of the file's bytes;
//             the time is 0, and the name is empty until the host sets it
```

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | A format of our own, from ZIP, CBOR and JSON. | The four needs above, and each part has tools. | Our records as private data in another format. |
| 2 | Tables in deterministic CBOR. | Two fifths of the size, exact, one spelling. | JSON tables: 3 to 4% larger, no sign of zero, no standard spelling. Our own columns: larger with several authors. |
| 3 | A display part beside each content. | The model shows before the kernel has read it. | Waiting for the kernel. |
| 4 | A text twin with the same hashes. | A readable form is a step away. | JSON as the stored form. |
| 5 | Refuse a newer file whole; preserve unknown data only in open places. | A half-read file is how data was lost (DATA-5). | Keeping unknown keys everywhere: the kernel drops them. |
| 6 | No silent repair; `validate` problems are notices. | Repair code lasts for years. | Refusing on any problem. Ignoring problems (DATA-9). |
| 7 | No edit history in a file. | It disclosed erased work and grew without limit (DATA-10, DATA-6). | History in every file. |
| 8 | Readers obey `requires`. | The kernel's format date stayed the same when records were added (KC-3). | The format date alone. |
| 9 | Our own small modules for ZIP and CBOR. | A cap at every step. | Libraries, which check ours in CI. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | This design. Others add only in its open places. |
| Performance | The budgets above. |
| Security and privacy | D008's limits. Files list no edits, but unused surface records show erased faces, ids tie copies together, and records tell which edges one edit made. |
| Accessibility | None. |
| Help and documentation | D027-10 makes the reference. |
| Tests | Fixtures, round trips, a second reader written from those rules alone, a foreign CBOR library, equal entries in every engine, budget runs. |
| Kernel | `saveModel`, `loadModel`, `validate`, `MESH_FORMAT_VERSION`: experimental, stable by 2027-Q2, verified to 103,394 faces. No fallback stores exact geometry: the exact version stays pinned and on npm, and the STEP copy keeps the shapes. `writeStep`: same tag, about 400 instances (IO-3). Requests: typed arrays, releasing unused surface records, leaving out which edit made an edge, the oldest kernel that reads a save. |

## Risks

| Risk | Response |
| --- | --- |
| A new kernel stops reading an old format. | The upgrade gate fails, and the old kernel, still on npm, converts. |
| Our archive or table code has a flaw. | Caps, refusal fixtures, altered files at night (D008-6), and the second reader. |
| Not verified: files with years of edits, many splines, tablets, a picked file, the graphics card. | D011-7 measures the first two. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D011-1 | Strict reader for version 1, used by Open and autosave | 0 | M | D005-1, D003-1 | Every fixture opens with its counts, or is refused with its code. |
| D011-2 | Files and autosave without the kernel's stamp and edit record, with `requires.kernel` | 0 | S | D011-1 | A line drawn and erased on a reopened model leaves no trace in the saved text. |
| D011-3 | Fixtures and the kernel floor check in the upgrade gate | 0 | S | D011-2, D003-2 | The check reports KC-3's loss between kernels 0.1.6 and 0.2.0. |
| D011-4 | Version 1 codec in `core/formats` over the plain-data document, and its JSON Schema | 1 | M | D002-5, D010-1 | Every fixture gives its earlier outcome in Node, and the committed JSON Schema equals the generated one. |
| D011-5 | CBOR and tables, with the hashes of contents and document record | 2 | M | D011-4, D010-3 | Every record of every test model comes back bit for bit, bytes are equal in Node and three engines, and a second spelling is refused. |
| D011-6 | Version 2 schema, its JSON Schema, and the migration from version 1 | 2 | M | D011-5 | Every version 1 fixture migrates to a document that passes D010's checker, and CI fails on a schema change without a fixture. |
| D011-7 | Archive reader and writer, with assets, thumbnail, limits and salvage | 2 | L | D011-6 | A House-size document is written and read within budget, `unzip` accepts it, and a cut-off file is refused as damaged, then salvaged. |
| D011-8 | Save writes version 2, Open reads both; the flag hiding kinds, nesting and document objects is removed | 2 | M | D011-7, D010-5, D010-6, D010-7, D012-8, D018-2 | A nested component and an object of an unknown type survive save and open, and D011-1's reader refuses the new file as newer. |
| D011-9 | Optional STEP copy | 2 | S | D011-8, D003-9 | The kernel's STEP reader opens the copy. |
| D011-10 | Display parts in files and library, and the picture while a document opens | 2 | L | D011-8, D003-8, D008-7 | Every test model's part equals the kernel's drawing, House shows within budget, and a file without parts opens with the same records. |
| D011-11 | The text twin | 2 | S | D011-7 | Every fixture turns into text and back with equal hashes, and a pushed face changes only the lines of its records. |

## Open questions

The owner accepted both recommendations on 2 January 2027.

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Which extension and media type? They cannot change once version 2 ships. | `.plumbline` and `application/vnd.plumbline+zip`. A shorter extension. | The first. |
| 2 | Is the STEP copy written by default? | Only when asked. On every Save. | Only when asked. |

## Changes after acceptance

| Date | Change | Agreed |
| --- | --- | --- |
| 2027-01-01 | "Leaves no trace" in the row of D011-2 holds for a line that never bounded a face. A line that divided or closed a face, erased alone, leaves one unused surface record with a point and its direction, which survives save and open and adds to the size of the file (measured). Plumbline cannot drop such records: see the non-goals, which now name these lines, as do the privacy rows here and in D008. | A correction found while reviewing D011-2. The owner approved that work item with Phase 0, while this design is still Proposed. |
| 2027-01-01 | "The kernel floor" compares the kernel of the floor, not the previous one, because a floor can outlast several upgrades. While that kernel is older than the installed one, it is the development dependency `kernel-floor`, pinned by its hash and never in the bundle. | A correction found while building D011-3. |
| 2027-01-02 | Both open questions are marked as answered. The recommendation for the STEP copy says "Only when asked", without "until D028 writes instances as placements". | The question was: "I suggest that files end in .plumbline, which can't change once the format ships, and that a file holds a STEP copy for other programs only when you ask for one. All right?" The owner answered "Yes, both (Recommended)", while this design is still Proposed. |
