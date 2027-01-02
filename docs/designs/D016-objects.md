# D016 Objects: components, nesting, outliner, tags and visibility

| | |
| --- | --- |
| Status | Proposed |
| Area | Modeling |
| Phase | 3 to 4 |
| Depends on | D003, D004, D007, D009, D010, D011, D022, D034. Phase 4 also: D008, D012. |
| Addresses | 2026-12 review: FEAT-3, FEAT-6, FEAT-9, FEAT-17, IO-14, UX-10, UX-20, FEAT-1, FEAT-20, UX-21, UX-23, VIS-20 |
| Tracking issue | [#21](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/21) |

## Summary

Objects can be nested, entered, named, tagged, hidden and locked at any depth, and an outliner shows them all.
Copies of a component change together, and a copy of a group is independent from the start.
Copy and paste work inside a document, then between documents.
A copied outline stays loose, so a window repeats along a wall, and later an opening component cuts its wall by itself.

## Problem

- **Structure.** `ops.makeGroup` refuses a group inside a group, and what is copied there leaks to the top level (FEAT-3).
- **Identity.** The sample's four posts are four equal rows, and nothing has a tag, property or lock (FEAT-17, UX-20).
- **Visibility.** Nothing can be hidden, so rooms are out of reach (FEAT-1).
- **Reuse.** There is no clipboard (IO-14, UX-10), and each file needs its doors modeled again (FEAT-9).
- **Openings.** In December 2026 every copy of loose geometry became a group, so eight windows were drawn eight times (FEAT-6).

## Goals

1. An object at any depth can be entered, edited and left, and what is made there stays there.
2. Editing a component changes every copy. Editing a group changes that group only, whoever sends the command.
3. What is hidden is not drawn, picked, snapped to or selected.
4. One copy action repeats a window outline along a wall.

## Non-goals

- Data shapes: [D010](D010-document-model.md). Painting a copy: [D018](D018-materials.md). Section planes: [D017](D017-sections.md). Schedules: [D019](D019-annotations-quantities.md). Explode: [D015](D015-modeling-tools.md).
- Layout, the context menu (UX-10) and final keys: [D022](D022-interface-shell.md). How faded, hidden and locked objects look: [D024](D024-visual-design-rendering.md).
- Pasted pictures (IO-14) and other applications' formats: [D028](D028-interoperability.md).
- Reordering outliner rows by hand (UX-20): they sort by name. Tag folders. Components with parameters.

## Design

### Components and groups

**Decision: copies of a component always change together, and a copy of a group is a group of its own.**

| | Component | Group |
| --- | --- | --- |
| A copy | Shares the definition | Has a definition of its own, with equal content |
| An edit inside | Changes every copy | Changes this group only |
| Name | On the component; a copy may have its own too | On the group |
| Make Unique | The selected copies share a new component, "Post 2" | Not needed |
| Last one erased | Stays in the component list | Gone |

- **Making one.** Both commands take any mix of faces, edges and objects (UX-21). Make Component on a group converts it.
- **Origin.** The lowest corner of the box, unless the user picks another point. D014-6 sets the directions.
- **Cost of a copy.** Equal copies keep one geometry. The first edit of one clones it, with every entity id (D010).

**Stretched copies** stay as they look while they are edited, and every copy follows at its own stretch (D010). A round hole cut in a post stretched to twice its width is round there, and oval in the others.

**Until D016-1 ships,** the interface says "group" for both, and the Groups list shows what the open group holds.
In Phase 2 copying a group makes it a component (D010-5), so copies edit together as today, and no saved document behaves differently later.

### Entering and leaving

**Decision: the edit context is a path of instances, entered one level at a time.**
What lies outside it is faded: snapped to, never picked (FEAT-20).

| Gesture | Result |
| --- | --- |
| Double-click an object | Enter it. Again: enter the object inside it. |
| With Select, click empty space or a faded part, or press Escape with nothing selected | Leave one level (UX-23) |
| Click a name in the path bar, "Model › House › Window" | Leave to that level |
| Choose an outliner row | Open the level that holds the object, and select it |

- Inside a component the path bar says "4 copies change together".
- Every tool places its result in the open definition (FEAT-3).
- An object left with no geometry and no objects inside is removed, as after D001-11.

### Hide, isolate and lock

**Decision: hidden and locked are document state and can be undone. Isolate belongs to the session.**
One core function answers whether an object is visible, and the view, tools and drawings ask it.
[D028](D028-interoperability.md) decides whether exports omit hidden objects.

```ts
// core/document. The view's Filter (D007) is built on it.
interface ViewFilter { hiddenTags?: Id[]; only?: Id[][] }   // a scene's tags (D020), in place of the tags' own state; the isolated paths
// D023-5 adds hidden?: Id[][], what a reviewer hid without changing the document.
function visible(document: Document, path: Id[], filter?: ViewFilter): boolean
// path: instances from the root; its last id may be a document object's. A face or edge hidden by itself is not asked
// here: whoever draws, picks or snaps also reads its `hidden` attribute (D010).
// False when anything on the path is hidden or has a hidden tag, or when the path is not at or below one in `only`.
```

- **Hide** works on objects, faces and edges. A hidden face stays in its solid, its pieces stay hidden after a split, and the outliner lists hidden objects.
- **Lock** leaves an object visible, snapped to and selectable. The core refuses to change it (`object.locked`), or its content when every placement of that content is locked. D028's commands unlock reference content for one step.
- An action on a mixed selection skips locked objects and counts them.

### Tags and levels

**Decision: an object may carry several tags and is hidden when any of them is. A level is a tag with an elevation.**

```ts
interface TagData {                      // `data` of a document object of type "tag"
  visible: boolean
  color?: string
  level?: { elevation: number; height?: number }   // meters above the root's origin; without a height, up to the next level
}
// Commands: addTag, changeTag, eraseTag. Changing a level's elevation moves its floor plan's plane (D017) in the same
// step, and erasing the level ends that link, as does opening a file in which the level is gone (D010).
// Attribute `tags`: Id[], on instances and placed document objects. It is a set: no id twice, written in the order of
// the ids. In a merge (D032) each member is added or taken out by itself, so no side's tag is lost. At most one is a
// level: if the sides chose two, the merge asks.
// While a scene's tags apply, the Tags panel changes that session filter, not `visible` (D020).
```

- Faces and edges carry no tags: group them first.
- Deleting a tag takes it off every object in the same step.
- "Assign to levels" gives each selected object the level whose range holds its lowest point.

### Outliner

**Decision: a panel shows the tree of objects, and each row can rename, hide, lock, enter or move its object.**
It replaces the group list that D001-11 repairs.

- **Rows** show kind, name, visibility and lock, and pointing at one highlights its object. Unnamed copies of a component share a row that opens, "Post (4)" (VIS-20).
- **Move into:** a row dragged onto another puts the object inside it, unmoved and looking the same (D018).
- **Component list,** below the tree: every component with its count, Select copies, Remove unused and, from D016-7, Insert. A filter by name, tag or property covers both.
- **Cost:** a change may take 4 ms at the House size, a new case of [D007](D007-performance.md)'s benchmark.

### Properties

**Decision: an object carries a short open list of named values: on the component for all copies, on the instance for one.**
Each value is a text, a number or yes/no, and the instance's wins.
Limits: 100 an object, 64 characters a name, 1,000 a text.

### Copy and paste

**Decision: what is copied becomes a *fragment*, a small document.**

```ts
interface Fragment {
  document: Document               // its root holds what was copied; with the definitions, tags and materials it uses
  geometry: Record<Id, unknown>    // the adapter's saved form of each definition (D003)
  hold: [number, number, number]   // the point that follows the cursor
}
```

| Action | Proposed key | Does |
| --- | --- | --- |
| Copy, Cut | Ctrl+C, Ctrl+X | Makes a fragment of the selection |
| Paste | Ctrl+V | The copy follows the cursor, with snapping, until a click |
| Paste in place | Ctrl+Shift+V | Same position in the model, in the open definition |
| Duplicate | Ctrl+D | Pastes the selection, clipboard untouched |

What is pasted gets new ids, but a component the document holds is reused.

**Between documents (Phase 4)** the clipboard carries the fragment in D011's written form, and paste reads it as any foreign file, inside [D008](D008-security-privacy.md)'s isolation.
A component with a known id but other content comes in as "Post 2", and a notice offers to use it for all copies.
Not verified: which browsers carry a private clipboard type between tabs.
Where one does not, the fragment waits in the browser's storage.

**Component files are ordinary Plumbline files, and any Plumbline file can be inserted as a component.**
Save Component writes a document whose root holds one copy.
The library shelf lists the documents marked as components in [D012](D012-storage.md)'s library.

### Copies of loose geometry

**Decision: a copy of loose geometry always stays loose** ([ADR-0051](../decisions/0051-no-automatic-groups.md)).
What it lands on decides how it gets there, because the kernel lets one face lie on another ([workaround 17](../architecture/kernel-workarounds.md#workaround-17-a-face-that-is-put-in-or-moved-onto-a-face-in-its-plane-lies-there-twice)).

| What is copied | Route | Result |
| --- | --- | --- |
| Closed solids | Put in | Solids of their own, also where they touch or overlap others |
| A flat shape or a line that lands on something | Drawn there again | It divides the face, and windows push through |
| An opening, or what stands out, that meets something | Closed to a solid, cut out or united | It cuts the wall, or stands out |
| Any other open shape that meets something | Moved in | It cuts what it crosses |
| What meets nothing | Put in, in one step | It keeps its front |

- Move, Rotate and counts share `bringIn`. Paste and Duplicate will.
- A count adds to the first copy, and another count replaces it. One beyond the kernel steps of a transaction (144 today, 48 from [D004-5](D004-command-model.md#work-items)) is refused, with the number that fits.
- **Delete** of one makes the wall whole. [A few kinds](../limitations/live/some-openings-stay-bare-faces.md) stay bare faces.
- A copied face keeps its paint, or takes that of the face below. The copies are selected.
- Where the kernel cannot divide the face, the copy is refused.

### Openings

**Decision: an opening is a component with one face marked as its cutting outline. On a flat wall it cuts the wall, and when moved it fills the old hole and cuts a new one.**

Today [copies and Delete](#copies-of-loose-geometry) cut and fill plain openings.

- **Repeats.** It sits inside the wall's definition, so every copy of the wall has it, and an array of openings is a row of windows (FEAT-6).
- **Cut and fill.** As copies and Delete do. A mirrored outline works, so handed doors need no mirror verb (measured).
- **Edit.** Leaving an edited opening recuts every wall that holds it. D016-11's breakdown settles the same for programs.

## Decisions

Not verified: what these rows say about SketchUp.

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Component copies change together. A copied group is its own from the start. Follows [ADR-0042](../decisions/0042-a-group-is-placed-once.md). | Users of SketchUp expect it, and no command has to ask first. | Sharing until the first edit, which every tool and agent must handle. |
| 2 | Version 1 groups open, and are listed, as components. | Their copies edit together today. | As groups: copies would silently stop changing together. |
| 3 | Copying a group and Make Unique are one core function: new ids, nested groups copied, nested components shared. | One rule for the user, scripts and agents. | A rule for each command. |
| 4 | Objects nest and are entered level by level. Follows [ADR-0031](../decisions/0031-definitions-and-instances-that-nest.md) and [ADR-0036](../decisions/0036-beyond-the-founding-brief.md). | Buildings are nested (owner decision 8, FEAT-3). | One level, as today. |
| 5 | Hidden, locked and tag visibility are document state. | They travel with the file. | Session state, lost at a reload. |
| 6 | Several tags for each object, none on faces. Departs from SketchUp's single tag (D000 rule 3). | A window belongs to "Level 2" and to "Windows". | One tag. |
| 7 | Fragments and component files are documents. | One format to keep safe. | A second format. |
| 8 | Loose copies stay loose. Replaces the brief's rule (owner decision 8). Follows [ADR-0051](../decisions/0051-no-automatic-groups.md). | Openings can be repeated. | A group where a copy cannot be drawn. Uniting solids: a copy could not be picked any more. |
| 9 | An opening is a real cut. | Volumes, sections and exports are right. | A hole on screen only. A solid cutter: handed doors would need a mirror verb. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | All new data goes into D011's open places. An older release edits copied groups rightly too, because each is placed once. |
| Performance | Hiding, tags and locks call no kernel verb. The first edit of a copied group costs one clone. A copied outline takes as long as one drawn there: among 2,400 faces 0.5 s, seven more 1.5 s; with 200 edges 4 s, four more 49 s. D004's activity shows. |
| Security and privacy | Pasted and inserted content is checked like any file. Names and properties show as text. |
| Accessibility | The outliner works from the keyboard. [D025](D025-accessibility-i18n.md)'s text outline reads the same data. |
| Help and documentation | The user guide explains components and groups (D027-12). The [glossary](../glossary.md) gains fragment and opening. |
| Tests | [D005](D005-quality-engineering.md)'s random edits gain nesting, copied groups and locks. The copy routes join the kernel contract suite. |
| Kernel | `draw`, `offset`, `unite`, `move`, `erase` and `Model.clone`: experimental, stable by 2027-Q2. Verified for this design: copies among 2,400 flat faces; cut and fill. Without them: hand-cut openings. Missing, requested through D003: that a face divides the one it lands on. |

## Risks

| Risk | Response |
| --- | --- |
| A copy of many outlines uses up a loaded definition's kernel history. | Undo goes on from stored steps (D034). |
| The kernel refuses a fill, perhaps in a wall edited beside the hole. | The move is refused. D016-11 tests such walls first. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D016-1 | Components and groups at any depth, independent copies of groups, Make Unique, instance names; both made from any mix of faces, edges and objects | 3 | L | D010-6, D011-8, D009-3 | Editing one of two copied groups leaves the other byte-equal, also when a script sends the edit, and a group copied 100 times is kept, drawn and saved once. |
| D016-2 | Edit context as a path: path bar, entering, leaving, fading | 3 | M | D016-1, D010-9, D009-4, D007-4 | Three levels deep every gesture works, and a Follow Me result stays at its level. |
| D016-3 | Hide, isolate and lock, with `visible` behind drawing, picking, snapping and selection | 3 | M | D016-2, D010-8 | A hidden roof is not drawn, picked, snapped to or taken by Select All, and moving a locked object is refused. |
| D016-4 | Tags and levels, with their panel | 3 | M | D016-3, D010-7, D022-4 | Hiding one of an object's two tags hides it, and Assign to levels sorts a two-level model. |
| D016-5 | Outliner and component list | 3 | L | D016-4, D007-2 | The four posts are one row that opens to four, every row action works from the keyboard, and the benchmark case meets its budget. |
| D016-6 | Copies of loose geometry stay loose, with their register row, probe and kernel request | 3 | L | D004-6, D010-8, D003-3 | Seven copies of a window outline push through with it, one undo removes them, and no copy makes a group. A copied window cuts, a deleted one fills. |
| D016-7 | Fragments: copy, cut, paste, paste in place and duplicate inside a document; Insert from the component list | 3 | M | D016-2, D016-6, D007-7 | Each action works on faces, a group and a nested component, and two pastes of a group edit apart. |
| D016-8 | Properties on components and instances | 3 | S | D016-5 | A property of "Post" shows on four copies, one copy overrides it, and both survive save and open. |
| D016-9 | Copy and paste between documents and tabs | 4 | L | D016-7, D011-8, D008-7 | A nested component pasted into another tab keeps its names and tags, and a damaged fragment is refused. |
| D016-10 | Save and insert components, and the library shelf | 4 | L | D016-9, D012-7 | A door saved from one document is inserted into another, and its file also opens as a document. |
| D016-11 | Openings that cut their wall and repeat with it, beginning with a breakdown | 4 | XL | D016-6, D016-10 | A window in a wall component cuts every copy, an array of five makes five holes, and moving one is one undo step and leaves the right volume. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | What does the G key make? | A component, named in place, with Shift+G for a group. A group, as today. | A component: its copies change together, as today. |
| 2 | What if a pasted component differs from the one here? | Keep both and offer to replace. Always replace. Always ask. | Keep both and offer. |
