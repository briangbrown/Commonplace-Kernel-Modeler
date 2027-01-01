# D015 Modeling tools: tool contract and new tools

| | |
| --- | --- |
| Status | Proposed |
| Area | Modeling |
| Phase | 0 to 4 |
| Depends on | D001, D002, D003, D004, D007, D009, D010, D013, D014, D016, D022, D024 |
| Addresses | 2026-12 review: BUG-3, KA-1, UX-6, ARCH-15, BUG-10, BUG-16, BUG-17, FEAT-10, FEAT-11, FEAT-12, KA-11, KA-19, UX-21, UX-25, VIS-25, FEAT-19, UX-22, UX-23, A11Y-12, A11Y-26, API-11, DOCS-9, KA-10, BUG-21 |
| Tracking issue | [#20](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/20) |

## Summary

Every modeling tool becomes one table row and one function, and a shared *tool runner* does what all tools do alike.
Follow Me is repaired in Phase 0: a rebuilt method gave no wrong solid in 6,408 measured cases.
Phase 3 brings the contract, mirroring, better Booleans, Explode for any group, and new tools.
Phase 4 adds curved paths, arrays along a path, reversed faces and soft edges.

## Problem

- **Follow Me makes wrong solids.** 80 of 210 L-shaped paths came out wrong (BUG-3), and with profiles that are not square only 20 of 168 cases came out right (KA-1). D001-10 refuses the rest.
- **The tool protocol is unwritten.** 16 objects share up to 18 members, some read from outside (ARCH-15).
- **Tools surprise.** Orbit discards the step in progress (UX-25). A double-click with 1 px of travel makes a small push (BUG-10). Only four tools highlight, and never a group (VIS-25, UX-22).
- **Work is blocked.** Mirror, revolve, rounds and wall offsets are missing (FEAT-10, FEAT-12, KA-11). Explode takes closed solids only (FEAT-11). Booleans take two groups and consume the second (FEAT-19).

## Goals

1. A new tool is one module and one table row.
2. A change of view never costs a step, and a tool's error never damages the document or the next gesture.
3. In every tool, the highlight shows exactly what a click will take.
4. Every shape command, Follow Me first, makes the intended shape or refuses with a reason.

## Non-goals

- Typed values ([D013](D013-units-typed-input.md)), snaps and locks ([D014](D014-inference-guides.md)), copies and openings ([D016](D016-objects.md)), camera tools ([D020](D020-views-scenes.md)), touch and pen ([D023](D023-touch-pen-trackpad.md)), the look of highlights ([D024](D024-visual-design-rendering.md)).
- Follow Me paths that leave a plane, profiles with holes, rounds on curved edges: unproven.
- Ellipse, pie, freehand and Bezier shapes, lofts and ruled surfaces (FEAT-12, KA-11): until users ask.
- Resizing a drawn circle: D013 and [D022](D022-interface-shell.md).

## Design

### What stays the same

The 16 tools keep their names (owner decision 11) and keys, and their gestures unless this design says otherwise.

### The tool contract

**Decision: a tool is a table row plus a pure function: state and input in, new state and at most one transaction out.**
It touches no page, camera or core, so Node can test it with a list of inputs.

```ts
// client/tools: one module per tool. Loads in Node (D002).
interface ToolDeclaration<S> {
  id: string; title: string; summary: string     // "push" gives the action `tool.push` (D022). Never renamed.
  also?: string[]                                // words it is found by: "extrude"
  group: "select" | "draw" | "modify" | "solids" | "measure" | "paint" | "camera"
  key?: string; icon: string; panel?: string; help?: string; flag?: string
  start: S                                       // plain data
  steps: Record<string, ToolStep>
  on(state: S, input: ToolInput, read: ToolRead): ToolAnswer<S>
}
interface ToolStep {
  hint: string                                   // text code (D009)
  picks: ("face" | "edge" | "object" | "point")[]    // what a click takes, and so what is highlighted
  look?: "hover" | "danger"                      // "danger": Eraser
  // D023-6 adds holds: the keys that mean something in this step, for the touch bar.
}
// Made from the inputs of D023's layer. A press that is withdrawn there never reaches a tool.
type Target = EntityRef | { path: Id[] }         // a face or edge (D010), or an object by its instance path (D016)
interface ToolRead { /* read-only: committed read models (D003), selection, edit context */ }
type ToolInput =
  | { type: "move" | "click" | "repeat"; snap: Snap; on: Target | null; keys: HeldKeys; drag: boolean     // Snap: D014
      count: number }                            // of a repeat: 2, then 3 for a triple-click
  | { type: "value"; value: Typed }              // D013
  | { type: "finish" }                           // Enter
  | { type: "done"; result: Result<unknown> }    // the answer to the last `run`
interface HeldKeys { shift: boolean; mod: boolean; alt: boolean }   // mod: Command on a Mac, Ctrl elsewhere.
                                                                    // alt: Option on a Mac. A step that copies
                                                                    // takes either, as today
interface ToolAnswer<S> {
  state: S; step: string
  aim?: Aim                                      // D014: what this step asks inference for
  measure?: Omit<Measure, "apply">               // D013: the tool runner's `apply` sends the value in as an input
  marks?: Mark[]                                 // D024. Until D024-5, today's overlay draws them
  moved?: { targets: Target[]; matrix: Matrix }  // D007's stand-in: this geometry, drawn elsewhere
  would?: Command                                // what a click would run now
  run?: TransactionRequest
  select?: Target[]
  camera?: Camera                                // D020: from camera tools only
  say?: Message                                  // D009
}
```

Buttons, shortcuts, tooltips, hints and the reference page come from the rows (DOCS-9, D027-11).

### The tool runner

**Decision: one tool runner does what every tool needs.**

| Event | The tool runner |
| --- | --- |
| Press, drag, release | Sends two clicks, as click-move-click does |
| Second click within the double-click time and radius | Sends `repeat`, whatever the travel. Push/Pull and Offset repeat the last distance, if any (BUG-10), unless the first click ended a step |
| `run` | Commits. Later clicks wait. A refusal returns the tool to before the click |
| `would` | Asks for D007's exact preview, or for `Core.check` when the pointer rests 100 ms. A refusal shows before the click, as advice (KA-7) |
| Undo during a step | Goes back one step, such as one segment of a line, and takes back what it committed (UX-23) |
| Orbit, Pan or another camera tool | Pauses the active tool. Escape, or the same key again, returns to its step (UX-25, A11Y-12) |
| Pointer lost, document replaced, target gone | Cancels the step |
| `on` throws | Cancels the step and reports one fault (D009) |

**Escape takes back one thing at a time:** typed text, a camera tool, the step, the active tool (Select returns), the selection, then one level of the edit context (D016).

### What a tool takes and says

**Decision: a tool highlights only what its step takes, and a click it cannot use says why.**

- **One highlight** serves faces, edges and objects (VIS-25), as a warning for the Eraser (UX-22).
- **A grouped face,** where a loose one is needed, is not highlighted. A click says: "This face is in the group “Post”. Double-click to edit it." The tool stays active (UX-6).
- **Follow Me asks for its path** if none is selected: an edge, which brings its connected chain, or a face for its outline (UX-23).
- **What was left out or shared** is reported: "Grouped 3 faces. 1 locked object was left out." (UX-21) D016-1 groups groups, D018-3 paints one copy, and [D021](D021-drawings-output.md) corrects the flat pattern's label.
- **Select Whole Solid** becomes an action, with no triple-click needed (A11Y-26).

### Results are proven

**Decision: every shape command states what its result must satisfy, tests it before commit, and refuses on failure.**
The kernel's `ok` is no proof.
It turned a face that crosses its own axis into two overlapping solids, and a sweep round a corner between a line and an arc lost over a quarter of the volume ([measured](../reviews/2026-12/measurements.md)).

### Follow Me

**Decision: the profile keeps its drawn position and orientation; what cannot be made so is refused.**

1. The profile is read alone and the path drawn clear of it, so neither adds a corner to the other.
2. The sweep is made in a turned position, where the kernel's placement gives the drawn one, then turned back.
3. An open path takes one sweep, no join.
4. A closed path starts inside its longest straight stretch clear of corners. One long sweep and one short straight piece are united there.
5. D001-10's volume and position tests stay as the final check.

[Measured](../reviews/2026-12/measurements.md), with an independent check:

| Paths, with 2 to 4 profiles each | Right | Refused | Wrong |
| --- | --- | --- | --- |
| 4 open paths, level, upright and tilted | 4,608 | 0 | 0 |
| The 210 closed outlines of BUG-3 | 840 | 0 | 0 |
| Gable, triangle, hexagon and notch, closed | 840 | 120 | 0 |

Refused: a profile with a hole, not square to its path (BUG-16), past its end, or meeting itself at corners (the 120) or beside another run.
Round profiles work.

**Curves** (Phase 4): straight runs are swept, and each arc is a `revolve` about its own axis.
All 120 cases of line, arc, line were exact, upright ones included, where `sweep` alone is wrong (KA-19).
A line and an arc must meet smoothly.

### New tools

**Decision: these tools join in this order, on kernel verbs tried for this design.**

| Tool | Steps | Kernel | While dragging | Limits |
| --- | --- | --- | --- | --- |
| Polygon | Sides, center, corner | `draw.line` | Outline | 3 to 100 sides. D015-5 adds plain whole numbers to D013's grammar |
| Three-point Arc | Start, a point on it, end | `draw.arc` | Outline | Not in one line |
| Rotated Rectangle | One side, then the width | `draw.line` | Outline | |
| Divide | Edge, number of parts | `draw.line`, in pieces | Marks | Straight edges. A later erase nearby can join the parts again |
| Offset, on lines | Connected lines, side, distance | `offset`, chain | Exact preview | Gives a strip to push into a wall. A single line, which the kernel refuses, gets a rectangle |
| Thickness | Open body, distance | `offset`, wall | Exact preview | |
| Revolve | Face, axis, angle | `revolve` | Outline, then exact | The face may not cross the axis |
| Round | Straight edges, radius | `fillet` | Exact preview | The refusal names the largest radius |
| Push/Pull to the next face | As today | `offset`, push | As today | Snaps to parallel faces ahead, from the read model |
| Array Along Path | Object, path, count or spacing | None: placements | Moved outlines | Copies may turn with the path |

New verbs are rows of D004's command table.
Outlines with arcs that touch a solid at a corner close once D003-7 covers `drawArc` (BUG-17).

### Mirror

**Decision: mirror in two steps: placements now, solids when the kernel can.**
The user picks a face or an axis plane.
The key that copies in Move keeps the original.

1. **Phase 3.** An object gets a mirrored placement (D010). Loose lines and flat open faces are redrawn, as D016-6 does for copies. Other loose geometry first becomes a group.
2. **Phase 4.** When the kernel has a mirror verb (requested in [D003](D003-kernel-boundary.md)), loose solids mirror in place, and Explode and Booleans take mirrored objects. Until then both refuse them (D010-9, BUG-21).

STEP export fails today on a mirrored object, because `bake` rewrites its geometry (FEAT-10).
The kernel's writer accepts the matrix (IO-5), so step 1 passes it for these objects, and [D028](D028-interoperability.md) does for all.

### Booleans and Explode

**Decision: a Boolean asks which solid is kept, takes several others and previews its result; Explode takes any group.**

| Action | Result | The others |
| --- | --- | --- |
| Union, Intersect | One solid of all, or what all share | Used up |
| Subtract, Trim | The first less the others | Used up in Subtract, kept in Trim |
| Split | Two objects: the first inside the others, and outside them | Kept |

- **Steps.** "Click the solid to keep", "Click each solid that cuts it", Enter. A selection fills them in, and the hint names the groups.
- **Loose geometry** can come first, as a whole, except in Intersect and Split, so a window cuts loose walls. Loose open bodies and lines stay untouched (measured).
- **Facets.** If a curved wall would come back in flat facets, the command is refused, and the message names the action that allows them.
- **A cutter that misses** (the kernel accepts it, measured) commits nothing and says so (UX-9).

**Explode** moves everything in a group one level up, in place.

- If both sides hold a solid, one `unite` brings lines and open bodies along (measured).
- Otherwise the edges and flat faces of a side without a solid are drawn again into the other. Curved open faces are refused.
- Solids that touch join, and a notice says so.

### Reverse a face, soften an edge

**Decision: both are attributes kept above the kernel, which has a verb for neither (KA-10).**

| Attribute (D010) | On | Effect |
| --- | --- | --- |
| `reversed` (reserved) | A face of an open body | Its other side is the front. A solid's faces look outward |
| `soft` (reserved) | An edge | Drawn as an outline only, like a seam (D003, D024). Its faces are picked together |

A line drawn upward from the edge of a lone face turned the face over, unreported (measured).
So after a commit the core compares normals of open faces, and changes `reversed` where one flipped.

## Decisions

Not verified: what these rows say about SketchUp.

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | A tool is a pure function, and the tool runner acts. | One guard and undo rule, tests in Node. | Today's 18 members, written down (ARCH-15). |
| 2 | Follow Me is rebuilt. | Proven on closed paths. | Moving the split point (BUG-3): leaves KA-1. |
| 3 | Escape puts an idle tool away. SketchUp keeps it (departs from D000 rule 3). | Escape left the group with Line in hand (UX-23). | Keep the tool. |
| 4 | Explode keeps its name and takes any group. | SketchUp's word, and scripts keep the command. | A separate Ungroup (FEAT-11). |
| 5 | A Boolean asks for the kept solid first. SketchUp's Subtract asks for the cutter (departs from rule 3). | Today's order. Allows several cutters. | Selection order. |
| 6 | Facets only on request. | No curved wall degrades silently (D003). | Always. |
| 7 | Follow Me takes arcs. Narrows [ADR-0011](../decisions/0011-first-version-exclusions.md), D4. | Railings and moldings turn in arcs. | Keep refusing them. |
| 8 | A double-click enters a group in any tool that needs a face. | Known from Select. | A button in the message (UX-6): the status line lets clicks through (D022). |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | Attributes `reversed` and `soft`. Older readers keep them unread (D011). |
| Performance | A tool's function: under 1 ms of the 4 ms D007 allows a pointer move. Follow Me on a closed path took 0.1 s (measured). |
| Security and privacy | None. |
| Accessibility | Every step has a hint and a typed value or key. |
| Help and documentation | The tool reference. The [glossary](../glossary.md) gains tool runner. |
| Tests | Each tool: input lists in Node, one browser scenario. Follow Me's cases join the contract suite. |
| Kernel | All experimental, stable by 2027-Q2: `sweep`, `revolve`, `fillet`, `offset`, `move`, `draw.line`, `draw.arc`, `unite`, `subtract`, `intersect` (the last three with `exactOnly`). Largest cases, by this design: 48 faces. Not verified: large models. Fallback: a flag hides the tool. Missing: a mirror. |

## Risks

| Risk | Response |
| --- | --- |
| A kernel release changes how `sweep` places a profile. | Probes find it. The final tests refuse. |
| Moving 16 tools breaks gestures. | They move in small groups, with unchanged browser scenarios. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D015-1 | Follow Me keeps a profile's position and orientation on open and closed straight paths. Replaces the refusal of D001-10, whose tests stay. | 0 | M | D001-10, D003-1 | Every case of BUG-3, KA-1 and the table above gives the drawn shape or a named refusal, and curved paths stay refused. |
| D015-2 | A double-click repeats the last push or offset, or does nothing | 0 | S | D001-8 | With 0 to 5 px between clicks, BUG-10's block goes from 80 to 96 ft³, and stays at 64 with no last distance. |
| D015-3 | Contract, tool runner and table, for today's 16 tools. Replaces D001-8's drag and copy rules. | 3 | L | D002-10, D004-8, D009-5, D013-6, D014-1, D022-2 | Every tool passes its input lists in Node, one made to throw works again, and Orbit keeps a rectangle's first corner. |
| D015-4 | One highlight, grouped faces, Escape, the path step, partly used selections, Select Whole Solid. Replaces D001-9's grouped-face message. | 3 | M | D015-3, D016-2 | In every tool the click takes what was highlighted, and each case of UX-6 and UX-23 passes. |
| D015-5 | Polygon, Three-point Arc, Rotated Rectangle, Divide | 3 | M | D015-4, D003-7 | Each works by pointer and by typed values, and BUG-17's outline closes. |
| D015-6 | Booleans with several operands, Trim, Split, facets on request; Explode for any group | 3 | L | D015-4, D007-7, D010-9, D016-6 | Three cutters leave the calculated volume in one undo step, Split's parts add up, and a group with a line, an open body and a solid explodes. |
| D015-7 | Offset on lines, Thickness, Revolve, Round, Push/Pull to the next face | 3 | L | D015-4, D003-7, D007-7, D021-5 | Each result has the calculated volume, and a face across its axis is refused before the click. |
| D015-8 | Mirror, first step | 3 | M | D015-4, D010-9, D016-6, D028-4 | A mirrored door keeps its component, its STEP file opens mirrored, and exploding it is refused. |
| D015-9 | Follow Me on arcs and circles | 4 | L | D015-1, D015-7 | The 120 measured cases pass, and a line and an arc that meet at a corner are refused. |
| D015-10 | Array Along Path | 4 | L | D015-4, D016-6 | Posts follow a curved path at equal spacing, turned or not, in one undo step. |
| D015-11 | Reversed faces and soft edges | 4 | L | D015-4, D010-8, D024-3 | A reversed face keeps its side through edits, undo, save and open. |
| D015-12 | Mirror, second step, once a kernel release has the verb | 4 | L | D015-6, D015-8 | A loose solid mirrors in place, and mirrored objects explode and take part in Booleans. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | May Escape put an idle tool away, unlike SketchUp? | Yes. Keep the tool. | Yes. |
| 2 | May mirrored objects ship before they can be cut or exploded? | Yes. Wait for the kernel. | Yes: left- and right-hand doors are daily work. |
