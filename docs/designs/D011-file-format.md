# D011 File format: strict reader, schema, container and compatibility

| | |
| --- | --- |
| Status | Proposed |
| Area | Data |
| Phase | 0 to 2 |
| Depends on | D002, D003, D005, D006, D008, D010 |
| Addresses | 2026-12 review: SEC-5, DATA-5, COLLAB-12, DATA-6, DATA-9, DATA-10, IO-4, IO-21, KC-3, PERF-10, DATA-14, DATA-18, DATA-19, KC-14, ARCH-3, BUG-14, DATA-4, IO-1, SEC-1, SEC-4, API-17, COLLAB-13, DATA-17, DOCS-10, DOCS-18, OPS-5 |
| Tracking issue | [#16](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/16) |

## Summary

One strict reader stands between every outside document and Plumbline: it yields a whole, checked document, or refuses with a code and changes nothing.
It ships in Phase 0 for today's files, which are frozen as version 1 and stay readable for good.
Version 2, in Phase 2, is an archive: one compressed entry per definition, binary assets, hashes, and no edit history.
Two stamps and a four-sentence promise govern compatibility, and stored files from every release prove it in CI.

## Problem

`deserializeDoc` in `app.js` checks only `app` and `root`, then hands each part to the kernel.

- **Unchecked.** 448 altered documents loaded with problems, one altered file made every later autosave fail, and repeated instance ids hid geometry (SEC-5, DATA-9, IO-4).
- **Unversioned.** `version` is never read, unknown data is dropped at the next save, and no earlier file is kept as a test (DATA-5).
- **Leaky and growing.** A file lists each edit since a reload: an erased line's coordinates stayed in it (DATA-10), and 400 pushes grew a box from 5,480 to 41,405 bytes (DATA-6).
- **Not comparable.** The kernel stamps each save, so two saves of one model differ (DATA-14, KC-14, COLLAB-12).
- **One text.** 1,000 boxes make at least 5.6 MB of JSON (PERF-10), with no place for an image (IO-21).
- **Kernel-blind.** Kernel 0.1.6 opened a 0.2.0 file and silently dropped three tables, under one format date (KC-3).

## Goals

1. No outside document reaches the model, the page or storage unchecked.
2. Every release opens every file an earlier release wrote, proved in CI on stored files.
3. An older release never damages a newer file.
4. A file holds no edit history and no per-save stamp, so an unchanged definition keeps its hash.
5. A file of the House reference model is at most 4 MB, opens in 2 s and saves in 1.5 s.

## Non-goals

- Where documents are kept, autosave and quarantine: [D012](D012-storage.md).
- The reader's limit values, its isolation, and hostile test files: [D008](D008-security-privacy.md).
- Foreign formats and the kernel's scene file: [D028](D028-interoperability.md).
- Refusal wording: [D009](D009-errors-recovery.md). The reference page: [D027](D027-documentation-system.md).
- Earlier document versions in a file, compare and merge: [D032](D032-sharing-history.md).
- Signing, encryption, and a binary geometry codec (DATA-17).
- Removing unused surface records, which keep an erased face's plane and edges, and erased lines that bounded a face (measured, DATA-6): upstream offers no supported way.

## Design

### The promise

**Decision: four sentences are the contract (D000 rule 9), and every release is tested against them.**

1. **Old files always open.** Every release opens every file that any earlier release wrote, back to version 1.
2. **Newer files are refused cleanly.** A release that cannot read a file in full says what is needed and changes nothing: not the open document, not storage, not the file.
3. **Unknown data is preserved.** What a release does not understand, in a place the schema declares open, it keeps and writes back.
4. **A document that was not fully read is never rewritten.** It can be saved only as a new document.

Sentence 1 rests on kernel decision 301.
Sentence 3 stops at the kernel's records: the kernel drops keys it does not know (measured), so a kernel stamp guards them.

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

```ts
read(source: Blob | string, options: ReadOptions): Promise<Result<Opened>>   // notices travel in the Result (D003)
interface ReadOptions {
  limits: ReadLimits
  geometry: Geometry      // D003: a new one, which holds the candidate's models beside the open document's.
                          //   Phase 0: the kernel's release, loadModel and validate,
                          //   and `z` beside them.
  salvage?: boolean
}
interface Opened {        // what D004's restore takes. Plain data, so it may cross core/api (D002)
  document: Document      // D010; in Phase 0, today's { units, root, defs, insts }
  saved: Record<Id, unknown>   // from D011-4: each definition's kernel records, as Geometry.save gives them (D003)
  display: ReadModel[]    // from D011-4: one per definition (D003). The client draws these first, and only a document
                          //   that was drawn replaces the open one. restore and replaceDocument (D004) then take
                          //   the candidate's Geometry if the core still holds it, or load `saved` as checked
  parts: Part[]           // assets, and entries of an unknown role: handed back to write
  source: Pick<Manifest, "schema" | "requires" | "ext">   // handed back to write, which lowers no stamp
  complete: boolean       // false only under salvage: the host saves it as a new document
}
interface Part { entry: Entry; data: Blob }   // Entry: see the manifest below
type FileRefusal =        // Refusal codes, all of kind "input" (D003); D009 words each one (DOCS-18)
  | "file.not-plumbline"  // stage 1: not JSON, not an archive, or another format name
  | "file.too-large"      // any stage: over a limit, which the data names
  | "file.damaged"        // stages 1 and 3: the text, archive or an entry is cut off, missing or fails its hash
  | "file.newer"          // stage 2: the data names the schema or kernel release needed;
                          //   stage 6: the definition with newer records
  | "file.invalid"        // stages 3 and 5: a value or a rule, with its path
  | "file.geometry"       // stage 6: the kernel refused a definition's records; its code is kept.
                          //   It is given { format, formatVersion, mesh } and nothing else.
interface ReadLimits {    // D008 owns the values. A release may raise one, never lower it. For D011-1:
  bytes: number           // 128 MB of JSON text, summed after inflating; a Building-size document is 85 MB (measured)
  depth: number           // 32; today's files nest up to 12 deep (measured)
  definitions: number     // 10,000
  instances: number       // 100,000
  nameLength: number      // 256 characters; version 1 cuts a longer name
  magnitude: number       // 1e9, for any coordinate or matrix entry
  // Version 2 adds entries, entryBytes, totalBytes, values, stringLength and objects; D008 adds ranges and pixels.
}
// Ids: Plumbline's are 1 to 64 letters, digits, "_" or "-". Tables keyed by ids have no prototype.

write(document: Document, from: { geometry: Geometry; source?: Opened["source"]; parts: Part[]; thumbnail?: Blob },
      options?: { stepCopy?: boolean }): Promise<Result<Blob>>   // refuses a document past a limit, unwritten (D008-7)
```

- **A candidate.** The reader builds beside the open document. Open replaces that only with a candidate that passed and was displayed (D001-4).
- **No silent repair.** Anything outside the schema refuses the file. The reader's few changes are listed below, each with a notice.
- **`validate` problems are notices.** The kernel keeps a model with problems editable (KC Appendix A), so a refusal would lock users out of their models.
- **Isolation.** The reader needs no page, so D008 chooses where it runs. Range checks narrow SEC-4, but only D008's runner stops a load that hangs.
- **Salvage.** After `file.damaged` or `file.geometry` a host may read again with `salvage`. Unreadable definitions and their instances are left out and listed. The document gets a new id, so it cannot overwrite its source.

### Version 1, frozen

**Decision: version 1 is today's shape, published as [Appendix A of the DATA report](../reviews/2026-12/reports/DATA.md) (DATA-18). No release adds to it, and its reader is kept for good.**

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
  mesh: unknown              // the kernel's save
  colors: [face: string, color: string][]   // "#rrggbb" (SEC-1); no face repeats
}
```

Today's build can write paint for a face that no longer exists (D010), and a name over the limit.
The reader drops the first and cuts the second.

D011-1 checks this shape with the schema library in the bundle, code generation off (D002, D008).

D011-2 saves each `mesh` as `{ format, formatVersion, mesh }`, still as version 1.
It has no edit record or stamp, and a model opened from it starts none.
Two saves of an unchanged model are byte-equal.
Today's build opens it, stamps included (all measured).

### Version 2: the archive

**Decision: a version 2 file is one ZIP archive, with the extension `.plumbline`, whose entries are canonical JSON or binary assets.**

```text
mimetype                 first and uncompressed: application/vnd.plumbline+zip
manifest.json            stamps and the list of entries
document.json            the document record of D010, without definition content
definitions/<definition id>/<definition version>.json
assets/<SHA-256>         binary content of document objects, named by the hash of its bytes;
                         kept while any string in the document record equals that name
thumbnail.png            optional, derived; supplied by the host
copies/model.step        optional, derived; supplied by the adapter
Entries are stored or deflated, with UTF-8 names and one fixed date. No encryption, split or 64-bit archives.
Names are keys, never file paths, and none repeats. An entry the manifest does not list is ignored.
```

```ts
interface Manifest {
  format: "plumbline"
  schema: number          // the file's version: 2 for the first archive, one more at each published change;
                          //   the newest whose data it may hold
  requires: {             // a reader that has less refuses the file as newer
    schema: number        //   the oldest reader that reads this file in full
    kernel: string        //   the oldest kernel release that reads its records in full: "0.2.0";
                          //   compared with Geometry.stamps().kernel (D003); in Phase 0, with the vendored release
  }
  generator: BuildInfo    // the build that wrote the file (D006, OPS-5); no reader branches on it
  entries: Entry[]
  ext: Record<string, unknown>
}
interface Entry {
  path: string
  role: string            // "document" | "definition" | "asset" | "thumbnail" | "copy"; an unknown role is kept
  bytes: number           // before compression
  sha256: string          // of those bytes
  type?: string           // media type of an asset, thumbnail or copy
  derived?: true          // made from the rest: a writer that cannot remake it after a change drops it
}
interface DefinitionEntry { // one definition version, never rewritten
  kernelFormat: string    // the records' format date, passed to the kernel's loader, which refuses a newer one
  mesh: unknown           // the kernel's records, from Geometry.save (D003). The upgrade gate fails when a save
                          //   has a member beyond format, formatVersion, tolerances, version, since and merged
  faces: Record<string, Attributes>   // D010
  edges: Record<string, Attributes>
}
// document.json is D010's Document, with each definition as { kind, name?, version, attributes, ext? }.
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

- **Why an archive.** Each definition is written and compressed alone, so a save encodes only what changed, and storage can keep the same entries (D012). Images are stored as bytes (IO-21).
- **Compression** is deflate per entry, by `CompressionStream`, which Chromium and Node provide: text shrinks to an eighth (measured). Not verified: Firefox and Safari. Our own module reads the archive and caps every count and size.
- **Open places**, where unknown data is kept: `ext`, attribute keys, setting keys, unknown object types whole, unknown keys in a known type's `data`, and entry roles. Elsewhere an unknown key refuses the file.
- **STEP copy.** It keeps geometry readable without this kernel (KC Appendix E). It is never read back, and is off by default: 400 more posts took an export from 86 to 946 ms (IO-3). D028's size limit, half the House model, applies.
- **No history.** A file holds one document version: no kernel edit record, undo steps or lineage steps (D010).

Open tells the versions apart by content, never by name.

### Canonical writing and hashes

**Decision: every JSON entry is written in one canonical form, and a definition version's hash is the SHA-256 of its entry.**
The form is UTF-8, keys sorted by code unit, arrays in their given order, no whitespace, and numbers as JavaScript prints them.

An entry leaves out the kernel's save stamp, edit record, merge record and tolerances.
The record text stayed the same across two saves, a load and re-save, and an undo, and the kernel loads sorted records (measured).
Entries are cached by definition version, because equal labels mean equal content (D010).

Equal hashes mean equal content.
File bytes are never compared.
Unequal hashes prove nothing: ids differ between sessions (KC-14), and replicas order tables differently (COLLAB-12).

### Stamps, migrations and fixtures

**Decision: a reader refuses on the two `requires` stamps alone, and every schema change ships with a migration and a fixture.**

1. **An addition that older releases can carry without understanding** goes in an open place and raises `schema` only. A rollback stays `safe`.
2. **Any other change**, version 2 itself included, raises `requires.schema`, and its release is a `barrier` (D006).
3. **A writer never lowers a stamp it read.**
4. **A migration** is a pure function over plain data, from one schema to the next: no kernel, clock or random id.
5. **A fixture** is a file a release build wrote, kept unedited in `tests/fixtures/` with its expected counts, volumes and notices: one per schema, kernel release and refusal code. CI opens them all, also under each new kernel (D003, DATA-19).

**The kernel floor.** `requires.kernel` is a constant beside the kernel pin.
On each pull request, that kernel loads and re-saves what the installed one wrote for the fixture scenarios.
If the records differ, the floor rises and the release is a `barrier`: KC-3's pair of kernels is the first test.

The file schema is declared once, through `base/schema` (D002).
Its JSON Schema is generated and committed, beside the rules it cannot state (DOCS-10).

### Budgets

**Decision: each budget is about two to three times what was measured, and [D007](D007-performance.md)'s release gate holds it at the reference sizes.**
Measured for this design ([measurements](../reviews/2026-12/measurements.md)) in Node, on plain boxes, without display or D008's runner, whose cost D008-7 adds:

| | House | Building |
| --- | --- | --- |
| File size | 2.1 MB; budget 4 MB | 10.9 MB; budget 20 MB |
| Open, to checked geometry | 1.0 s; budget 2 s | 4.3 s; budget 9 s |
| Save, everything changed | 0.7 s; budget 1.5 s | 3.9 s; budget 8 s |
| Save, one definition changed | 30 ms, summed from parts; budget 100 ms | 150 ms; budget 400 ms |

Not verified: curved faces, a browser, definitions above 2,400 faces.

### When the format is stable

**Decision: the owner declares the format stable, which lets D006 leave 0.x, when all five hold.**

1. A production release writes version 2, and none writes version 1.
2. Every fixture passes, and the House budgets hold.
3. A later release has added to the schema without raising `requires.schema`.
4. The schema, the canonical form and the promise are published (D027-10).
5. The kernel no longer tags `saveModel` and `loadModel` experimental.

After that, raising `requires.schema` needs a major release.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | One ZIP archive of canonical JSON entries and binary assets. | Binary content fits, and a definition is read and written alone. | One JSON text, even compressed. A binary codec (DATA-17). |
| 2 | Refuse a newer file whole; preserve unknown data only in open places. | A half-read file is how data was lost (DATA-5), and the kernel drops unknown keys. | Opening newer files read-only. Keeping unknown keys everywhere. |
| 3 | No silent repair; `validate` problems are notices. | Repair code lasts for years, and a refusal locks users out of their own models. | Refusing on any problem. Ignoring problems, as today (DATA-9). |
| 4 | Sorted-key JSON, hashed per definition version. | Bytes do not depend on the kernel's key order, for 0.2 s of a 0.7 s save (measured). | The kernel's own order. |
| 5 | No edit history in a file, the kernel's edit list included. | It disclosed erased work and grew without limit (DATA-10, DATA-6). | Keeping the list for merging: stored history is never a log to replay (D000). |
| 6 | Readers obey `requires.schema` and `requires.kernel`. | The kernel's format date stayed the same when records were added (KC-3). | The format date alone. Refusing every newer kernel. |
| 7 | A migrated file takes its ids from its bytes. | One file opened twice is one document. | Random ids. |
| 8 | Our own archive module on the platform's compression. | No package in `core/formats` (D002), and a cap at every step. | A ZIP library. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | This design is the file format. Other designs add only in its open places. |
| Performance | The budgets above. Reading the Building-size document took 191 MB of memory (measured). |
| Security and privacy | One reader for every outside document. Files list no edits, but unused surface records show erased faces and face edges, and ids tie copies together. |
| Accessibility | None: refusals and notices are text from D009's catalog. |
| Help and documentation | D027-10 generates the reference. The [glossary](../glossary.md) gains archive, manifest, canonical form, fixture, kernel floor and open place. |
| Tests | Fixtures, round trips, the floor check and budget runs. |
| Kernel | `saveModel`, `loadModel`, `validate`, `MESH_FORMAT_VERSION`: experimental, stable by 2027-Q2, verified here to 100,500 flat faces in 250 definitions. No fallback stores exact geometry: D003's mirror keeps the pinned kernel, and the STEP copy the shapes. `writeStep`: same tag, verified with about 400 instances (IO-3); without it, no copy. Requested through D003: releasing unused surface records, and the oldest kernel that reads a save. |

## Risks

| Risk | Response |
| --- | --- |
| A new kernel stops reading an old format. | The upgrade gate fails, and the mirrored kernel can convert. |
| Our archive code has a flaw. | A small subset, caps, refusal fixtures, and tests on archives from other tools. |
| The floor check misses a record no scenario makes. | Each new edit adds a scenario. |
| Today's build wrote a file the strict reader refuses, or half-reads a newer one (DATA-5). | Fixtures come from every tool of today's build. It refuses version 2 as invalid JSON (measured). |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D011-1 | Strict reader for version 1 documents, used by Open and by autosave restore | 0 | M | D005-1, D003-1 | Every frozen fixture opens with its recorded counts, and every refusal fixture, one stamped version 2 among them, is refused with its code, by Open without changing model or slot. |
| D011-2 | Saved files and autosave without the kernel's stamp and edit record, with `requires.kernel` | 0 | S | D011-1 | A line drawn and erased on a reopened model leaves no trace in the saved text, two saves are byte-equal, and today's `deserializeDoc` opens the file. |
| D011-3 | Fixtures and the kernel floor check in the upgrade gate | 0 | S | D011-2, D003-2 | The check reports KC-3's loss between kernels 0.1.6 and 0.2.0, passes 0.2.0 against itself, and fails on a save with an unlisted member. |
| D011-4 | Version 1 codec in `core/formats` over the plain-data document, and its JSON Schema | 1 | M | D002-5, D010-1 | Every fixture gives its earlier outcome in Node, and the committed JSON Schema equals the generated one. |
| D011-5 | Canonical encoding and hashes of definition versions and the document record | 2 | M | D011-4, D010-3 | Two encodings of one definition version are byte-equal, and an undo returns the earlier hash. |
| D011-6 | Version 2 schema, its JSON Schema, and the migration from version 1 | 2 | M | D011-5 | Every version 1 fixture migrates, twice with equal results, to a document that passes D010's checker, and CI fails on a schema change without a fixture. |
| D011-7 | Archive reader and writer, with assets, thumbnail, limits and salvage | 2 | L | D011-6 | A House-size document is written and read within budget in a browser, `unzip` accepts it, a cut-off file is refused as damaged, and salvage opens it as a new document. |
| D011-8 | Save writes version 2, Open reads both, and the flag hiding kinds, nesting and document objects is removed | 2 | M | D011-7, D010-5, D010-6, D010-7, D012-8, D018-2 | A nested component, a group and an object of an unknown type survive save and open, and D011-1's reader refuses the new file as newer. |
| D011-9 | Optional STEP copy in the archive | 2 | S | D011-8, D003-9 | The kernel's STEP reader opens the copy, and a save without the option drops it. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Which extension and media type? They cannot change once version 2 ships. | `.plumbline` and `application/vnd.plumbline+zip`. A shorter extension. | As given; registration can wait. |
| 2 | Is the STEP copy written by default? | Only when asked. On every Save to a file. | Only when asked, until D028 writes instances as placements. |
| 3 | May the format be declared stable while the kernel's save functions are experimental? | Wait. Declare anyway. | Wait until stable. |

## Changes after acceptance

| Date | Change | Agreed |
| --- | --- | --- |
| 2027-01-01 | "Leaves no trace" in the row of D011-2 holds for a line that never bounded a face. A line that divided or closed a face, erased alone, leaves one unused surface record with a point and its direction, which survives save and open and adds to the size of the file (measured). Plumbline cannot drop such records: see the non-goals, which now name these lines, as do the privacy rows here and in D008. | A correction found while reviewing D011-2. The owner approved that work item with Phase 0, while this design is still Proposed. |
| 2027-01-01 | "The kernel floor" compares the kernel of the floor, not the previous one, because a floor can outlast several upgrades. While that kernel is older than the installed one, it is the development dependency `kernel-floor`, pinned by its hash and never in the bundle. | A correction found while building D011-3. |
