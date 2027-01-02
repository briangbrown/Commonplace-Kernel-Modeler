# D010 Document model

| | |
| --- | --- |
| Status | Accepted |
| Area | Data |
| Phase | 1 to 2 |
| Depends on | Phase 1: D002, D003. Phase 2: D004, D006. |
| Addresses | 2026-12 review: ARCH-7, BUG-6, COLLAB-5, DATA-7, FEAT-8, API-9, API-18, COLLAB-16, ARCH-24, BUG-21, FEAT-3, FEAT-17, DATA-15, COLLAB-6, COLLAB-10 |
| Tracking issue | [#15](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/15) |

## Summary

A document becomes plain data: identity, settings, definitions, instances and document objects, with the kernel's models held beside it by the adapter.
The root is a definition, and instances are records of their own that can nest.
One resolver carries a reference to a face, edge or vertex through later edits, or refuses it as stale.
One attribute mechanism and one object envelope serve tags, materials, scenes, guides, section planes and annotations.
Ids are safe across sessions and people.

## Problem

Today's document is `{ root, defs, insts }` in `app.js`, and each `Part` mixes saved data with a live kernel model and a display cache (DATA-7).

- **Ids.** Clones keep ids, so one `push` call changed a box or its copy, whichever was open (API-18, ARCH-7).
- **Sharing.** `newId` uses the clock, and a document has no identity, document version or author (COLLAB-5, API-9).
- **Structure.** Nothing nests, and 32 of the 85 capabilities not fully present wait on a place in the document (FEAT-8).
- **Side data.** Face colors sit in a map that is replaced whole (COLLAB-16), and unused definitions are dropped at save (ARCH-24).
- **Placements.** In a cube stretched to twice its length a 32 ft² face reads 16 ft² (BUG-6), and a mirrored group cannot be exploded (BUG-21).

## Goals

1. A document is plain data, checked without a kernel or a page, and its invariants hold after every transaction.
2. A reference reaches the entity it was made for, or is refused.
3. Ids are unique across sessions and people, and a test can supply them.
4. Nesting, components, groups and every document object of D000 fit without another structural change.
5. The four sizes of BUG-6 read true.

## Non-goals

- Files: [D011](D011-file-format.md). Storage: [D012](D012-storage.md). Commands and undo: [D004](D004-command-model.md). The session: [D002](D002-architecture.md). Merging document versions: [D032](D032-sharing-history.md).
- The behavior of each feature: [D013](D013-units-typed-input.md), [D016](D016-objects.md) to [D020](D020-views-scenes.md), [D028](D028-interoperability.md).
- Mirroring geometry: no kernel verb does it, and [D003](D003-kernel-boundary.md) holds the request.

## Design

### The document is plain data

**A document is one record of plain values: no kernel object, display cache or session state.**
This replaces [ADR-0006](../decisions/0006-root-model-plus-groups-sharing-definitions.md), and the comments marked "today" map `{ root, defs, insts }` onto it.
It drops only the colors of faces that no longer exist, which today's code keeps after two faces merge (measured).
In Phase 1 nothing a user sees changes, and version 1 ids stay valid.

```mermaid
flowchart LR
    doc[Document<br/>id, name, settings,<br/>document version]
    doc --> defs[Definitions<br/>root, components, groups]
    doc --> insts[Instances<br/>parent, definition, matrix]
    doc --> objs[Document objects<br/>tags, materials, scenes, guides]
    insts -- placed in, places --> defs
    defs --> attrs[Attributes<br/>by face and edge id]
    objs -- anchors --> refs[Entity references]
    refs --> defs
    defs -. definition id .-> models[(Kernel models<br/>in the adapter)]
```

```ts
type Id = string         // opaque: no reader parses one
type Matrix = number[]   // 16 numbers, column-major, meters: as today, and as the kernel's PlacedModel
type Vec3 = [number, number, number]

interface Document {
  id: Id                                 // kept by save, open and autosave; a duplicate gets a new one (D012),
                                         // and a version 1 file gets one when it is migrated (D011)
  name: string
  settings: Settings
  root: Id                               // the root definition; today: doc.root
  definitions: Record<Id, Definition>    // today: doc.defs, as components that keep their ids
  instances: Record<Id, Instance>        // today: doc.insts, each with the root as parent
  objects: Record<Id, DocumentObject>
  version: {                             // the current document version
    id: Id; parents: Id[]                // two parents after a merge (D032)
    time: number                         // from the host's clock (D002)
    author?: string                      // only when the user has set a display name
  }                                      // A version's name and its `ancestors` are not here but in a file's manifest (D011):
                                         // a name that is given later must not change a hash
  ext: Record<string, unknown>           // one entry per extension namespace (D030), and "plumbline" for our own marks (D032);
                                         // every record below may carry one too
}
interface Definition {
  id: Id
  kind: "root" | "component" | "group"   // a group is placed exactly once
  name?: string                          // components only
  version: Id                            // the current definition version
  faces: Record<string, Attributes>      // by kernel face id; today: Part.colors, under the key "paint"
  edges: Record<string, Attributes>      // by kernel edge id
  attributes: Attributes
}
interface Instance {
  id: Id
  parent: Id                             // the definition it is placed in
  definition: Id                         // the definition it places
  matrix: Matrix                         // in the parent's frame
  name?: string
  attributes: Attributes
}
interface DocumentObject {
  id: Id
  type: string                           // "tag", "material", "scene", "guide", "section-plane", "annotation",
                                         // "schedule", "sheet", "placed-view", "reference-content", "comment",
                                         // or "<namespace>:<type>". Ours hold no colon. A namespace holds
                                         // lower-case letters, digits, dots and hyphens (D030)
  name?: string
  parent?: Id                            // a placed object: the definition whose frame it uses
  matrix?: Matrix                        // its pose in that frame; a type may require a rigid one
  anchors?: Anchor[]
  attributes: Attributes
  data: unknown                          // the type's own fields; binary content by asset id (D011).
                                         // An id in it that names nothing is read as absent, with a notice.
                                         // It never refuses a file: an older release, which kept the object
                                         // without reading it, may have erased the record it names
}
type Attributes = Record<string, unknown>
interface Anchor {
  ref?: EntityRef                        // absent: a free or detached point
  point: Vec3                            // in the frame of ref.definition; with no ref, of the object's parent
}
interface EntityRef {
  definition: Id
  kind: "face" | "edge" | "vertex"
  id: string                             // the kernel's id
  version?: Id                           // the definition version it was read at
  path?: Id[]                            // instances from the root, or from an object's parent, down to the placement
}
interface Settings {                     // declared keys, changed only by command
  "units.length": string                 // today: doc.units; values and behavior: D013
  "units.precision": number
  // reserved: "site.origin", "site.north" (D020); "annotations.style" (D019); "drawings.title-block" (D021); "kernel.tolerances", the only way to change the kernel's
  // tolerances (COLLAB-17, D033)
}
// Leaving the document: Part.model goes to the adapter and Part.geo to the read model (D003);
// state.editInst and selection go to the session, as an instance path and entity references (D002).
```

### Ids

**Whoever creates something gives it its id, without asking anyone, and no reader takes an id apart.**

| Id | Form |
| --- | --- |
| The session's name, new at each start (D002) | A lowercase letter `a` to `y`, then 11 random lowercase letters or digits. As the kernel's *writer* it begins every entity id (D003). |
| Every record and version label | That name, a hyphen and a count: `kq3v9x0a7m2c-1f`. |
| The document | 20 random characters. |

An entity id is unique only within its definition, because `Model.clone()` keeps ids.
Two runs given the same ids and writer made the same entity ids (API-9, measured).

### Entity references and the resolver

**Nothing names an entity by a bare id: selections hold references (D002) and commands take them (D004).**
One core function, `resolve`, carries a reference forward to the current definition version, or refuses it.

```ts
resolve(ref: EntityRef): Result<EntityRef[]>
// Answers the entity itself, or its successors: the pieces of a split, or the entity that absorbed it.
// The command's schema says whether several are accepted (D004).
// Refused with kind "stale" (D003), the reason as data: the entity is gone with no successor,
// or its definition version, definition or path is not known here.

interface LineageStep {                  // one per definition version; the step and the change record carry it (D004)
  definition: Id; version: Id; parent: Id | null
  from: { definition: Id; version: Id }[]
  // other definitions whose entities this definition version took in, ids kept unless an entry below says otherwise:
  // a Boolean, Explode, Make Group, Make Unique
  faces: Record<string, Source[]>        // a face made or changed in this definition version, and what it came from;
  edges: Record<string, Source[]>        // an entity that only moved has no entry
  removed: { faces: string[]; edges: string[]; vertices: string[] }   // no longer in this definition
}
type Source = string | { definition: Id; id: string }   // an id in the parent definition version, or in one of `from`
```

- **Lineage** is the kernel's report of what each face and edge became. At each commit the core folds it into one *lineage step* per changed definition. It names what came from another definition, so a reference follows a face into a new group. It is read both ways, so a reference survives an undo.
- **Vertices.** The kernel reports no lineage for a vertex (`VerbBecame`) or a healed edge (D003): both resolve by id alone. On flat shapes a vertex kept its id unless the edit removed it (measured).
- **Omitted definition version.** It means "the entity with this id now". A stored reference, or one from an agent or another session, is refused without one.
- **Retention.** Memory keeps each definition's last 256 lineage steps, and all that undo can reach there. Storage keeps them with each step (D034).

### Definition versions and document versions

**A definition version is a label that names content: the kernel model and its entity attributes.**
A commit that changes either gives a new label.
Undo and redo return to a label only with equal records ([ADR-0047](../decisions/0047-undo-follows-stored-changes.md)), and a file's label counts only once its hash matches (D011).
So equal labels mean equal content, which answers "did this change?" without a save (API-9).
A copied group or a component made unique starts with its original's label, and equal content is kept, drawn and saved once.

A document version is the document record as it was, labeled the same way, with one label per definition.
Moving an instance changes the document version and no definition version (COLLAB-10).
No code assumes one newest version: a draft, or another person, can go on from an older one.

### Kinds, nesting and removal

**A definition may hold instances of any other definition, 32 deep at most, and never of itself, directly or through others.**

| Kind | Name | Lives until |
| --- | --- | --- |
| Component | On the definition, unique among components | A purge command removes it. It may have no instance. |
| Group | On its instance | Its instance is removed, in the same transaction. |

A copied group gets new ids throughout, nested groups included. Components in it stay shared.
No save drops a definition, and new names are chosen among those present (ARCH-24).
An instance made inside a definition is placed in it, never at the top (DATA-7).
Version 1 files cannot hold kinds, nesting or document objects: a flag hides them (D006-7) until D011 writes version 2.

### Attributes and document objects

**Data on faces, edges, instances and objects lives in Plumbline's tables, under keys declared once.**

```ts
interface AttributeKey {                 // one row of the attribute table, in the schema source (D002)
  key: string                            // "paint"; an extension's is "<namespace>:<key>"
  on: ("face" | "edge" | "definition" | "instance" | "object")[]
  value: Schema
  carry: "source" | "none"               // whether a face or edge takes the value of what it came from;
                                         // a key with a colon always does, with or without a row
  owner: string                          // the design that owns its meaning
}
// First key: paint, today's color; D018 moves its carry onto this rule.
// Reserved: material (D018); tags, hidden, locked, properties (D016); soft, reversed (D015).
```

A change to one face's entry gives a new definition version (COLLAB-16).
At commit, a new face or edge takes a carried key from its source, in either operand of a Boolean.
Where several became one, the largest decides, also when it has no value ([ADR-0045](../decisions/0045-the-largest-face-decides.md)).

Every document object shares one envelope, and its feature design fixes only its `data`.
Positions live only in `matrix` and `anchors`, so the core can move any object when geometry is grouped, exploded or stretched.
Unknown types, keys, members of `data` and `ext` entries are kept and written back ([D030](D030-extensions.md)).

After each commit the resolver updates every anchor.
Of several successors it takes the one at the anchor's `point`, unless the object's type sets another rule (D019).
With none, it takes one created there, or detaches.
A detached anchor keeps its point, loses its `ref` and is named in the change record.

### Placements

**An instance's matrix may scale, mirror or stretch, and an edit is true in the copy where it is made.**

- **Rigid, or scaled** by one factor *s*: lengths, areas and volumes inside read times *s*, *s*² and *s*³.
- **Mirrored:** edited like any other. Explode and Booleans are refused while they would have to mirror geometry.
- **Stretched,** by the Scale tool's side grips, or skewed by a stretched parent: edited as it looks ([ADR-0043](../decisions/0043-a-stretched-copy-is-edited-as-it-looks.md)).

A command names the copy it is made in (`at`, D004), and its points and lengths are true there.
The transaction stretches the definition as that copy is (`transformEntities`), edits it and takes the stretch back, which was exact on six shapes (measured). What it places there takes the inverse in its matrix.
So results are true (BUG-6), entering changes nothing, and every copy follows at its own stretch.
While a stretched copy is open, the adapter keeps a stretched model for previews and sizes.

### Invariants

**A checker, and D011's reader, enforce these.**

1. No id is used twice, and no instance places the root.
2. Every `parent` and `definition` exists, and no definition contains itself or nests deeper than 32.
3. A matrix is 16 finite numbers with the last row 0, 0, 0, 1, and does not flatten: its determinant is not zero.
4. Every group definition has exactly one instance, and component names are unique (from D010-5).
5. Every face or edge with attributes exists, and a known key holds a valid value.
6. Every stored reference carries the current definition version, or its anchor is detached.

Assumption: 32 levels and 256 lineage steps suffice.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | The root is an ordinary definition with a random id; instances are records in one table. | A command queued for a replaced document finds no root to change (ARCH-7). | A reserved root id (COLLAB-5). Instances kept inside geometry. |
| 2 | Ids are the session's random name and a count ([ADR-0044](../decisions/0044-ids-are-a-session-name-and-a-count.md)). | No coordination, no clock in a file, and half the size ([measured](../reviews/2026-12/measurements.md)). | A random id for each record. Clock and counter. The kernel's own tag: too short (ADR-0031). |
| 3 | A definition version's label names content; bytes and a hash are made later. Undo returns to the earlier label. | A label is free at commit; saving and hashing 2,400 faces takes about 17 ms (D000's measurement). | A content hash. A counter, which two people would both advance. |
| 4 | One resolver, over lineage kept for 256 steps. | The lineage of a local edit took 0.5 to 2.1 kB (measured). | Bare ids with the edit context. Matching by shape. |
| 5 | Attributes live in Plumbline's tables; the kernel record holds geometry and ids only. | No public verb sets the kernel's face `color` or `tags`, and the internal one lost a color on redo (KA-5). | The kernel's face record now. A map replaced whole ([ADR-0009](../decisions/0009-face-colors-kept-by-the-application.md)). |
| 6 | One envelope holds every object's positions; `data` waits for each feature design. | One mechanism serves ten features (FEAT-8). | A table per feature. Fixing every shape now. |
| 7 | A stretched copy is edited as it looks, and every copy follows ([ADR-0043](../decisions/0043-a-stretched-copy-is-edited-as-it-looks.md)). Mirrored placements stay. | Nothing jumps, results are true, and no copy is separated unasked. Mirrored copies are daily work (FEAT-10). | Applying the stretch on entry, in a definition of its own. Edits in the unstretched geometry: skewed. |
| 8 | Any definition nests any other. Components stay until purged; a group's definition leaves with its instance. | Real projects nest (owner decision 8). Nothing lingers unseen or is lost at save (ARCH-24, COLLAB-5). | One level, as today. Dropping unused definitions at save. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | This design fixes what version 2 must hold, and D011 writes it. |
| Performance | The resolver and the attribute and anchor passes read only what a commit reported. |
| Security and privacy | Ids hold no clock, device or personal data. The depth limit and the caps of [D008](D008-security-privacy.md) bound nested files. |
| Accessibility | Instance and component names label the text outline of [D025](D025-accessibility-i18n.md). |
| Help and documentation | None. |
| Tests | The checker runs after every transaction in the suite ([D005](D005-quality-engineering.md)). Tests take references through random edits and undo. |
| Kernel | Lineage on verb results, `loadKernel({ writer })` and `transformEntities` with a stretch: all experimental, stable by 2027-Q2, each verified for this design at 2,400 flat faces. Fallbacks: resolve by id only; the kernel's own tag; a stretched instance stays closed. Kept ids: kernel decision 301. Missing, and requested through D003: vertex lineage, a mirror verb, a face attribute setter. |

## Risks

| Risk | Response |
| --- | --- |
| Kernel lineage has gaps, such as a face that only gained a hole (measured). | Kept ids carry identity, and D010-3 tests each case. |
| Not verified: lineage on curved faces and after Follow Me; costs above 2,400 faces. | D010-3 probes them first. |
| An edit in a stretched copy takes longer: under 0.1 s at 96 faces, 6 to 7 s at 2,400 (measured). | If the benchmark needs it, the adapter keeps the model stretched until the copy is left. |
| The model is fixed before most features that use it are designed. | Only the envelope is fixed, and D011 migrates. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D010-1 | Plain-data document: schemas, mapping from `doc` and `Part`, invariant checker | 1 | M | D002-6, D003-6 | The suite passes unchanged, `structuredClone` copies the open document, and the checker passes after every scenario, one of which merges a painted face. |
| D010-2 | Ids from the host replace `newId`; the session's name; document id and name | 1 | S | D010-1 | With supplied ids two runs of a script give the same ids, and no new id holds a clock value. |
| D010-3 | Definition and document version labels; lineage steps; this design's lineage cases in the kernel contract suite | 1 | M | D010-1, D003-1 | After commit, undo and redo, each label is the one the commit gave, and a divided face's step names both pieces. |
| D010-4 | Entity references and the resolver; selection and edit context hold them | 1 | M | D010-3, D002-7 | For API-18's box and copy a selected face names its definition, a reference read before a split resolves to both pieces, and one to an erased face is refused. |
| D010-5 | Component and group kinds; unused group definitions removed; purge; unique component names; until D016-1 a copied group becomes a component | 2 | M | D010-1, D004, D006-7 | After three groups are made and erased (ARCH-24) no group definition remains, undo restores each, and two group copies still change together. |
| D010-6 | Nesting: any definition as `parent`, cycle and depth checks, nested instances drawn, picked, and entered by today's double-click ([D016](D016-objects.md) completes entering) | 2 | L | D010-5 | A document three levels deep passes the checker and draws every level, the Groups list shows what the open group holds, exports include nested instances, a copy made inside a group stays in it, and closing a cycle is refused. |
| D010-7 | Document objects: envelope, kept unknown data, anchors updated at commit | 2 | M | D010-4, D004, D006-7 | An object of an unknown type survives edits unchanged, and an anchor follows a split and a replaced corner, moves with an exploded group and detaches at an erase. |
| D010-8 | Attribute table and carry rule, across both operands of a Boolean, the largest face deciding | 2 | M | D010-4, D004 | With a test key on every face of both operands, union, subtract, intersect and explode leave each face its source's value, also for a key with a colon and no row, and a merged face has the larger one's. |
| D010-9 | Placement classes: edits true in a stretched copy; mirrored instances refused in Explode and Booleans | 2 | M | D010-6, D010-7 | Inside the stretched cube of BUG-6 sizes read 32 ft², 8' and 128 ft³, a circle drawn there is round, its other copy follows, and entering alone changes nothing. Exploding a mirrored instance is refused with its own code. |

## Open questions

The owner accepted both recommendations on 1 January 2027, and changed the first the same day (ADR-0043).

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | What happens when a stretched copy is entered? | It becomes independent. It opens unstretched. It stays as it looks. | It stays as it looks. |
| 2 | Should a file record who made each document version? | Never. When a display name is set. Always. | When a name is set (owner decision 2). |

## Changes after acceptance

| Date | Change | Agreed |
| --- | --- | --- |
| 2027-01-01 | Both open questions are marked as answered. Three sentences lost five words between them, to stay within the word limit. | The owner answered "Yes, go straight on", which accepts the recommendations. The shorter wording changes no meaning. |
| 2027-01-01 | The units are part of `doc`, and no longer of `state`. | A correction found while building D002-3. |
| 2027-01-01 | A group is placed exactly once. A copy gets a definition of its own at once, and shares the stored content by its version label until one is edited. Before, copies shared the definition until the first edit. | The owner answered "yes change D010 and D016 as you suggest". [ADR-0042](../decisions/0042-a-group-is-placed-once.md). |
| 2027-01-01 | A stretched copy is edited as it looks, and every copy follows. Before, entering it applied the stretch and made a shared copy independent. Changes decision 7, "Placements", question 1 and D010-9. | The owner answered "It seems like keeping it scaled while editing would be the most intuitive and not creating an independent instance unless an explicit make independent or whatever the command name would be is called." [ADR-0043](../decisions/0043-a-stretched-copy-is-edited-as-it-looks.md). |
| 2027-01-01 | Records and version labels get the session's name and a count, where they had 20 random characters. Changes the Summary, decision 2 and "Ids". Where faces or edges merge, the largest decides, where the first with a value did. | The owner answered "The paint and short id recommendations seem reasonable." [ADR-0044](../decisions/0044-ids-are-a-session-name-and-a-count.md), [ADR-0045](../decisions/0045-the-largest-face-decides.md). |
| 2027-01-02 | A label returns only with equal records, and a file's label counts only once its hash matches. Before, undo returned to it "with byte-equal content", and nothing was said of files. No code assumes one newest version. The record of a version no longer holds its name and `ancestors`, which are in the file's manifest. Each step keeps its lineage steps. Changes the record `version`, "Definition versions and document versions" and "Retention". Three sentences that D004-2, D011 and the glossary repeat are gone, to stay within the word limit. | The owner answered "Yes" to changing D000, D003, D004, D005 and D010 for the new undo. [ADR-0047](../decisions/0047-undo-follows-stored-changes.md). |
