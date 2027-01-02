# D024 Visual design system and rendering styles

| | |
| --- | --- |
| Status | Proposed |
| Area | Experience |
| Phase | 3 |
| Depends on | D002, D003, D005, D007, D008, D013, D014, D016, D022 |
| Addresses | 2026-12 review: VIS-1, A11Y-9, A11Y-10, A11Y-13, VIS-3, VIS-4, VIS-5, VIS-6, VIS-9, VIS-11, VIS-12, VIS-15, VIS-16, VIS-17, VIS-14, VIS-18, VIS-20, VIS-21, VIS-22 |
| Tracking issue | [#29](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/29) |

## Summary

One table of named colors, called *tokens*, feeds both the interface and the 3D view, and each token has one meaning.
The model reads clearly: walls differ in tone, and round bodies have outlines.
Sky and ground are a backdrop that runs to the horizon and hides nothing, and the axes have no end.
Hovered, selected and unfinished things are marked in two tones that show on any paint.
The view gains five display styles, a few switches and a dark set.

## Problem

- **Form is hard to read.** White walls look alike (VIS-1), a cylinder's sides have no line (VIS-3), and distant buildings turn into black blobs (VIS-22).
- **State is hard to see.** Hovering hardly changes a painted face (VIS-4). Selected edges draw through everything, and a group shows only a box (VIS-11). A push in progress looks finished (VIS-16).
- **Colors collide.** Blue means selected, on a face, Z axis and marquee (VIS-17). Red and green axes look alike to some color-blind users (A11Y-9), and negative halves are nearly invisible (A11Y-10, VIS-15).
- **The setting misleads.** The ground is a disc with an edge, and the axes stop 2 km out (VIS-14). Seen from below, it is gone (VIS-9), and one distant block spoils every shadow (VIS-6).
- **There is one look** (VIS-5), never dark (VIS-18).

## Goals

1. Every target below holds in both themes.
2. No color stands outside the token table, except those a user picks.
3. Nothing is told by color alone.

## Non-goals

- Materials and glass: [D018](D018-materials.md). Section fills: [D017](D017-sections.md). Projection, camera moves and sun position: [D020](D020-views-scenes.md).
- What is highlighted, and when: [D015](D015-modeling-tools.md). Forced colors: [D025](D025-accessibility-i18n.md). Finger-sized controls: [D023](D023-touch-pen-trackpad.md).
- VIS-20's cut-off hint: [D022](D022-interface-shell.md). Its repeated names: [D016](D016-objects.md).
- Soft shading in corners: it cost 6 to 9 times a plain frame (VIS).
- Styles that users name and save.

## Design

Warm paper tones, burnt orange, the plumb-bob and white faces with dark edges stay. There are no full-screen effects.

### Targets

**Decision: appearance is agreed as numbers, and each row is a test.**

| What | Target | Today |
| --- | --- | --- |
| Adjacent walls of a white box, all four pairs, default sun | 1.2:1 | 1.03:1 in Iso (VIS-1) |
| A white face in any direction | Never clipped | Clips with a corrected fill light (VIS-1) |
| Hover, selection and other marks, on any paint | 3:1 | 1.04 to 1.58:1 (VIS-4) |
| Axes on the ground, both halves | 3:1 | 1.2 to 3.6:1 (A11Y-10) |
| Horizon, for a level eye at any height | Mid-view | 90 px lower from 30 m up (measured) |
| Any two axes, under red or green color blindness | 35 apart in Lab | 21 (A11Y-9) |
| Text; borders of fields | 4.5:1; 3:1 | 4.35:1; 1.25:1 (A11Y-10) |
| One cell of the shadow map, with VIS-6's house filling the view | At most 2 CSS px | 0.52 m on a large site (VIS-6) |

### Tokens

**Decision: one table in the view declares each color once, with its meaning and what it must stand out from.**

```ts
// client/view/tokens.ts: loads in Node. The shell imports it.
interface ColorToken {
  id: string                                   // "axis.x" is the CSS variable --axis-x
  title: string; summary: string
  light: string; dark: string
  casing?: string                              // the second tone of a two-tone mark: see States
  over?: { token: string; ratio: number }[]    // tested in both themes
  system?: string                              // from D025-5: the system color that replaces it in forced colors
}
// D017-2 adds the tokens section.fill, section.line and section.frame.
```

The site build writes it as CSS variables into the style sheet ([D008](D008-security-privacy.md) bars inline styles), so the first paint is themed.

| Token | Value (light; dark) | Means | Also told by |
| --- | --- | --- | --- |
| `axis.x`, `axis.y`, `axis.z` | `#e0230f`, `#007f68`, `#2f6bb0`; `#ff4d3d`, `#7ff0c4`, `#4f9bff` | A direction | Letters X, Y, Z; dashed negative halves |
| `select` | `#0b3ba8`, cased in white | Selected; marquee | Dots; a crossing marquee is dashed |
| `hover` | `#ffae6b`, cased in dark | What a click will act on | Outline without dots |
| `progress` | `#6a1b9a`, cased in white | Not done yet | Dashed outline, hatch |
| `danger` | `#8f1010`, cased in white | Will be erased | Crossed hatch |
| `locked` | `#404040`, cased in white | Selected, but locked | Dashes |
| `snap` | White, cased in dark | An inferred point | Shape and label |

- In simulation the axes stay at least 37 apart in the light set and 44 in the dark ([measured](../reviews/2026-12/measurements.md)).
- Blue still means both the Z axis and selection, as in SketchUp (not verified). Form separates them.
- Messages name an axis as "X (red)".

### Light

**Decision: three lights give all four walls their own tone, and no sun position washes out a face.**

| Light | Share of full white |
| --- | --- |
| Sky fill | 0.54 on faces looking up, 0.24 on faces looking down |
| Sun, by default from (-0.3, -0.75, 1), with shadows | 0.45 |
| Back light, from (1, 0, 0), without shadows | 0.11 |

Neighboring walls of a rendered white box differed by at least 1.23:1 (measured).
When D020 moves the sun, the back light turns with it. No white face clips (calculated), but the wall target holds only for the default sun.

### Edges and outlines

**Decision: one [shader](../glossary.md#views-and-appearance) draws edges, outlines and highlights, and finds the outlines itself.**
Each segment carries its two ends and the third corners of the two triangles beside it.
If both corners lie on the same side of it on screen, the surface turns away there: an outline.

| Segment | Drawn |
| --- | --- |
| An edge | 1.25 px wide, or 2.25 px where it is an outline |
| Inside a curved face, on its seam, or a soft edge | Only where it is an outline |

- **No second pass.** In a prototype one [draw call](../glossary.md#views-and-appearance) drew them all, and a cylinder showed two sides and no seam (measured).
- **The data exists.** All 298 edge segments of a model with curved walls found their triangles (measured).
- **Lines thin with distance** (VIS-22). Where a face beside a line is narrower than 6 px, the line thins to a third and pales.
- **Density.** Widths are in CSS pixels, and D001-12's repair for a change of density stays (A11Y-13).

### States

**Decision: every state is drawn in two tones, a core and a contrasting casing, and by a form no paint has.**
Of two tones whose contrast is *C*, one has at least √*C* against any third color.
Each pair above has at least 9.3:1, so every mark reaches 3:1.

| State | Outline | Faces |
| --- | --- | --- |
| Hover | 2 px | Unchanged |
| Selected | 2.5 px | Dots, with paint visible between them |
| Will be erased | 2 px | Crossed hatch |
| Selected but locked ([D016](D016-objects.md)) | 2.5 px, dashed | Unchanged |

- **An object is outlined by its real shape**, not a box. Pointing at a hidden object's outliner row shows its outline, dashed.
- **Hidden parts of a highlight** are thin, pale dashes, left out above 50 objects (VIS-11).
- **Around an edited object** the model stays solid and keeps its shadows, with gray, lighter paint and pale edges. A switch leaves only edges, to work indoors (VIS-12).
- State and fading are values per object, not materials.

### Marks that tools draw

**Decision: a tool says what a mark means, and the view decides how it looks.**

```ts
// client/view/marks.ts. World meters. Text comes from D013's formatQuantity.
type Mark =
  | { kind: "snap"; shape: SnapShape; at: Vec3; label: string; axis?: 0 | 1 | 2 }
  | { kind: "path"; role: "progress" | "guide" | "danger"; points: Vec3[]; closed?: boolean; axis?: 0 | 1 | 2 }
  | { kind: "dimension"; from: Vec3; to: Vec3; text: string }
  | { kind: "angle"; center: Vec3; normal: Vec3; from: Vec3; sweep: number; text: string }
// D019-3 adds extension lines and line ends to "dimension", and the kind "label": text with a leader line.
type SnapShape = "square" | "triangle" | "circle" | "diamond" | "cross" | "dot" | "ring"
```

| Mark | Look |
| --- | --- |
| Snap | Square: endpoint. Triangle: midpoint. Circle: center. Diamond: on an edge. Dot: on a face. Ring: origin. On an axis: the axis color. [D014](D014-inference-guides.md) assigns new shapes. |
| Helper line, or a saved guide (D014) | Thin and dashed, in the axis color along an axis |
| Shape being drawn, or a drag's stand-in (D007) | Dashed outline, hatched once closed |
| Exact preview (D007) | Normal faces, the changed ones hatched until the commit |
| Dimension | A line with end ticks, its value beside it and kept in view (VIS-16) |
| Angle | A ring with a tick each 15°, the swept part filled, and the value |

### Sky, ground, grid and axes

**Decision: sky and ground are a backdrop without an end, and they hide nothing, as in SketchUp.**
Each pixel takes its color from its direction of sight, and the model is drawn over it, a cellar included.

| Projection (D020) | Backdrop |
| --- | --- |
| Perspective | The horizon at eye level, from any height, also below the ground. The sky darkens upward. |
| Two-point | The same. The horizon moves with the picture. |
| Parallel | One tone: ground when looking down, sky when looking up. In a level view they meet at height zero. |

- **Shadow on the ground.** At height zero, seen only from above, and behind whatever lies below.
- **Axes.** Each half runs to its vanishing point, or out of the view. Only the model hides them. They are 1.25 px wide, with letters near the origin, or a small lettered compass when that is out of view. - **Grid.** Off at first. Its steps follow units and zoom, and it hides nothing either.

Both SketchUp's viewer and a trial showed this ([measurements](../reviews/2026-12/measurements.md#d024-a-backdrop-for-three-projections)).

### Display styles

**Decision: a style is a row of data, applied in one place.**
The style in use is session state, and a scene saves it in the document.

```ts
// client/view/styles.ts. D022's View menu gets one action per row, and one per switch.
interface DisplayStyle { id: string; title: string; summary: string; look: StyleLook }
// base/schema: D020's scenes store a StyleChoice, and D021's pictures take one.
interface StyleChoice { style: string; changes?: Partial<StyleLook> }
interface StyleLook {
  faces: "lit" | "paper"; paint: "own" | "none"; opacity: number
  edges: "ruled" | "sketched"; outlines: boolean; hiddenEdges: boolean
  shadows: boolean; groundShadow: boolean; sky: boolean; ground: boolean; grid: boolean; axes: boolean
  surroundings: "faded" | "edges"
  // D017-2 adds cuts: "dark" | "material".
}
```

| Style | Faces | Edges | Shadows, sky, ground |
| --- | --- | --- | --- |
| Shaded (default) | Lit, own paint | Ruled | On |
| Monochrome | Lit, white | Ruled | On |
| Hidden line | Paper color, unlit | Ruled | Off |
| X-ray | Lit at 45%, backs left out | Ruled, hidden ones dashed | Off |
| Sketch | Paper color, unlit | Slightly bent, running past their ends | Off |

- A sketched line's bend comes from its edge's id, so it holds still.
- An unknown style shows as Shaded, and its name is kept.

**Decision: the view follows the interface's theme, unless the user fixes it in a device preference (D022).**
In the dark set ground and sky are dark, white faces are dimmed to 70%, and loose edges turn light.
Exported pictures default to the light set ([D021](D021-drawings-output.md)).

### Shadows

**Decision: the shadow map covers what is on screen, and is refitted only when the view comes to rest.**
It moves in whole cells, so shadows do not crawl, and the offset against false stripes follows the cell size.
Besides D007's causes, shadows are redrawn when the visible part has left the map or a clearly tighter fit exists.

### Interface components

**Decision: `client/shell/ui` (D022-1) gets one style sheet built on tokens, and a test page shows every component in every state.**

| Item | Rule |
| --- | --- |
| Sizes | Text of 11, 12, 13 or 15 px, in `rem`. Spacing in multiples of 4 px. |
| States | Hover, pressed, on (border and fill), disabled, focus (a two-tone ring) |
| Fields | A 3:1 border, the measurements box included (VIS-21) |
| Values | A number and its unit never break across lines (VIS-20) |
| Motion | 120 ms for controls, 250 ms for panels and D020's camera moves, none under reduced motion |
| Icons | One SVG file each, on today's 24-unit grid with 1.6 strokes |
| Tooltips | Title, key and summary. Shortcut letters move here from the buttons. |

Orbit and Tape Measure, which read as an eye and a camera, are redrawn.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | One token table for CSS and view | 35 lines of `app.js` hold color literals (VIS-17). | CSS variables read at run time: no test in Node. |
| 2 | Outlines found in the line shader | One mechanism, sharp at any size. | A second pass: 600 draw calls at House, over D007's 500 (calculated). |
| 3 | Two-tone marks | Proven for any paint. | A tint, as today. |
| 4 | Snap marks differ by shape and share one color. Departs from D000 rule 3: SketchUp colors its dots (not verified). | Shapes need no color vision, and color then means direction. | Colored dots. |
| 5 | One axis palette, with letters | It meets the target. Letters cover green and blue under blue-yellow blindness, which it cannot. | A second palette to find and switch on. |
| 6 | A backdrop by direction, no ground surface | The owner chose SketchUp's look. Work below the ground stays in view, and no edge shows. | A ground over buried parts, solid or as a veil (VIS-9). A larger disc. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | `StyleChoice`, inside D020's scenes. |
| Performance | Within D007's draw calls: a highlighted object adds at most one. Matching triangles for 2,400 flat faces took 4 to 11 ms (measured). |
| Security and privacy | None. |
| Accessibility | Goal 3. D025 maps tokens to system colors. |
| Help and documentation | A guide page, "Change how the model looks". [Glossary](../glossary.md): token, casing, display style. |
| Tests | The targets as pixel checks. Pictures of each style, the dark set and the test page extend D005-7. |
| Kernel | Frames whose triangles and edge points meet, and `soft` on edges: experimental, stable by 2027-Q2. An edge that finds no triangles is drawn plain. |

## Risks

| Risk | Response |
| --- | --- |
| Not verified: a real graphics card, Firefox, Safari. | D005's engines, and a hand check on D007's reference device. |
| Not verified: one draw call of this shader for many instances. | D007-9 settles it, with one-pixel edges as its fallback. |
| X-ray draws edges twice: 600 calls at House (calculated). | Its dashes are left out above D007's budget. |
| A cellar can look like a lower floor (VIS-9). | The axes and the shadow lie at height zero. |
| Dark paint on dark ground loses its outline. | The view can stay light. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D024-1 | Token table in place of D002-11's colors, CSS variables, contrast test, lint pattern; axis, field and text colors corrected | 3 | M | D002-11, D005-7 | A color literal elsewhere fails the lint, and every `over` pair meets its ratio. |
| D024-2 | Three lights in place of D001-12's, grid, axis letters and compass | 3 | L | D024-1, D024-12 | The wall, white and axis targets hold, and a grid line crosses no face. |
| D024-3 | Line shader: outlines, no seams, thinning, density; the edge-point case in D003's contract suite | 3 | L | D024-1, D007-3 | A cylinder shows two side lines and no seam in each projection, and widths match at density 1 and 2. |
| D024-4 | States: two-tone outlines, dots, hatches, hidden parts, faded surroundings | 3 | L | D024-3 | Every state reaches 3:1 on each palette color, and a selected roof is outlined by its shape. |
| D024-5 | `Mark`, replacing `setOverlay`: snap shapes, dimensions, angles, stand-ins and previews | 3 | L | D024-4, D002-9, D013-2, D007-7 | No tool names a color, and a push shows its distance beside the moving face. |
| D024-6 | Style table with four styles, the switches, and their actions | 3 | M | D024-2, D024-3, D022-2 | Each style has a reference picture, and one added row appears in the View menu. |
| D024-7 | Fitted shadows | 3 | M | D024-2, D007-9 | On VIS-6's site the house's shadow meets the target, and orbiting redraws no shadow. |
| D024-8 | Dark view and its preference | 3 | M | D024-4, D024-6, D022-5 | All targets hold in the dark set, and the first paint is dark. |
| D024-9 | Component styles, sizes, focus ring, motion, and the test page | 3 | M | D024-1, D022-1 | The gate compares every component state in both themes, and reduced motion stops movement. |
| D024-10 | Icon files, redrawn and new icons, tooltips, the plumb-bob as tab icon | 3 | M | D024-9, D022-2 | Every named `icon` has a file, and no button text is under 11 px. |
| D024-11 | Sketch style | 3 | M | D024-6 | A turning view keeps each line's bend. |
| D024-12 | Sky and ground as a backdrop, axes without an end, and no far plane | 3 | M | D002-8 | The horizon target holds from 2 m under the ground to 3 km up, 5 km away no edge or end shows, and a cellar keeps its colors from above. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Should the view turn dark with the interface? | Follow the theme. Stay pale. | Follow, with a preference to fix it. |
| 2 | Give up SketchUp's colored snap dots? | One color. Shapes in the old colors. | One color. |
