# VIS: Visual design and rendering quality

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

## Summary

Plumbline looks clean and has the start of an identity: warm paper-toned chrome, one burnt-orange accent, a coherent icon set, crisp edges and a soft sun shadow. The interface is ahead of the viewport, which has one fixed, flat look: the two walls seen in the Iso view differ by 3 levels out of 255. One cause is a mistake: the fill light points along the green axis instead of up, so the sunlit south wall is the darkest of the four. Curved bodies have no outline, the standard views are in perspective, and there are no display styles, textures, sections or picture export. Shadows break down on a large site, thin slabs flicker at distance, and a lost graphics context leaves a blank view. Relighting, parallel projection, silhouettes and highlights that work on paint would raise perceived quality most.

## Strengths

- **Edges are good at normal range.** `LineSegments2` at 1.5 CSS px over faces pushed back by a polygon offset (`app.js:818`, `app.js:824`), with 4-sample anti-aliasing, gives clean lines and tidy corners.
- **Shadows at the sample's scale are convincing.** One shadow texel is 12 mm; no false stripes or detached shadows are visible.
- **Paint colors are faithful.** `#a8482e` renders as `#a3462c` on the sunlit roof. Output is sRGB with no tone mapping, which suits a design tool.
- **The icon set is original and consistent**: one 24-unit grid, one 1.6 stroke, round joins, and the accent kept for what the tool acts on (`app.js:2383-2402`, `index.html:51-54`).
- **The chrome has a real token set** (`index.html:8-28`). Body text contrast is 15:1 in light and 14:1 in dark; secondary text is 5.6:1 and 6.3:1.
- **The dark theme is warm rather than inverted gray**, and holds together.
- **Inference feedback is readable**: dot, dark label, rubber line in the axis color.
- **Rendering is on demand** (`app.js:1083-1091`): an idle view costs nothing. Any new effect must keep this.

## Findings

"Checked in the browser" means a headless Chromium with software rendering.

### VIS-1: Lighting barely separates white faces

Severity: high · Kind: gap · Verified: yes (cause corrected)

Evidence: `app.js:785-787`. Pixels read from a white box in the Iso view: top `#fcfcfc`, south wall `#e3e3e3`, east wall `#e6e6e6`, so 1.03:1 between the walls. On the sample, a lit wall against its own shadow is 1.15:1.

Detail: The fill light supplies most of the light and the sun adds little. The fill is also misdirected (VIS-24), and that nearly cancels the sun on the south wall. Correcting only the direction raises the wall contrast to 1.13:1 but clips the top to pure white. A side of a cylinder spans about 17 gray levels. Edge lines do nearly all the work of describing form.

Recommendation: Fix VIS-24, then retune against a numeric target, for example at least 1.2:1 between adjacent walls in Iso with the brightest white near `#fafafa`, and lock it with pixel tests. A trial with the fill pointing up at 2.15 and the sun at 1.25 gave 1.31:1 at no run-time cost, though the top still clipped.

### VIS-2: Standard views are perspective, not true elevations

Severity: high · Kind: gap · Verified: yes

Evidence: `app.js:782` is the only camera; the view commands only turn it (`app.js:1215-1216`); no orthographic camera appears in `app.js`. In the sample's Front view the top of the deck shows.

Detail: An architect reads "Front" as an elevation: parallel, measurable and printable to scale. Scaled images and plan views are blocked too.

Recommendation: Add a parallel projection with a visible toggle. Picking, panning, zooming and fitting all assume perspective (`app.js:1122-1126`, `app.js:1190-1213`), so put projection behind one camera module.

### VIS-3: Curved and soft-edged bodies have no outline

Severity: medium · Kind: gap · Verified: yes (severity lowered: limited to curved bodies)

Evidence: Soft edges are skipped (`app.js:858`) and nothing draws silhouettes. A circle pushed into a cylinder shows two rims and one vertical seam, with no line where its sides meet the background.

Detail: The body looks unfinished, and the seam, which has no design meaning, is the only strong line on its side. There is no heavier profile line either.

Recommendation: Draw view-dependent silhouettes and hide or lighten seams (O2). Decide the method together with profiles and hidden line, because they need the same data.

### VIS-4: Highlights fail on painted faces

Severity: medium · Kind: bug · Verified: yes (severity lowered; figures recomputed)

Evidence: `app.js:826-827`. Contrast between a sunlit horizontal face and its highlighted state, computed; the terracotta row was also read from rendered pixels.

| Surface | Hover | Selected |
| --- | --- | --- |
| White | 1.23 | 1.58 |
| Brick | 1.20 | 1.04 |
| Sky blue | 1.11 | 1.34 |
| Terracotta | 1.06 | 1.19 |
| Tan | 1.04 | 1.30 |

Detail: Hover is a translucent orange and the default paint is terracotta (`app.js:30`), so the cue for "this is the face you will push" changes `#c66d49` to `#cd7146`: practically invisible. Selection is visible as a change of hue, but it mixes blue into the paint, so brick turns plum and reads as another paint. Selected faces get no outline.

Recommendation: Signal state with something paint cannot imitate, such as an outline in the state color plus a screen-space dot or hatch pattern. Test it against every palette color.

### VIS-5: One fixed look, with no display styles

Severity: medium · Kind: gap · Verified: yes (severity lowered: not in the brief, and nothing is broken)

Evidence: No style, shadow, edge or axis switch in `index.html:115-150` or in `commands`; materials are module constants (`app.js:819-830`).

Detail: Architects expect hidden line, monochrome, x-ray and textured styles. Here even shadows and axes cannot be turned off. Each new style would add branches to `setPlacementGeo` (`app.js:898-906`).

Recommendation: Define a style as data (faces, edges, light, ground, background), saved in the document and applied in one place.

### VIS-6: Shadows break down on a large site

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:1066-1076`. With an 8 by 6 m house and one block about 360 m away, the shadow box became 1,069 m wide, or 0.52 m per texel. The house shadow is a blur without corners, and false stripes cross the sunlit wall.

Detail: One 2048² map covers 4.4 times an already padded bounding sphere of the whole model, wherever the camera is, so one distant object spoils every shadow. `sun.shadow.radius = 5` has no effect: renders at 1, 5 and 25 were identical, because the library's soft-shadow branch never reads it.

Recommendation: Fit the shadow box to the visible part of the model, snap it to whole texels, and scale the biases with texel size.

### VIS-7: The view stays blank after a graphics context loss

Severity: medium · Kind: bug · Verified: yes

Evidence: No `contextlost` or `contextrestored` handling in `app.js`. After losing and restoring the context through the browser's test extension, the canvas was still one flat color 5 seconds later and after moving the pointer with Select; one turn of the wheel brought the picture back.

Detail: Browsers can drop a graphics context, for example after a driver reset. The library restores its resources, but the app draws only on demand and nothing asks for a frame. The user sees an empty view, though the model is intact.

Recommendation: Request a render on restore, and show a short message while the context is lost.

### VIS-8: The canvas does not follow a change of display density

Severity: medium · Kind: bug · Verified: yes

Evidence: `setPixelRatio` is called once (`app.js:773`) and not in `resize()` (`app.js:1092-1098`). After changing the density from 1 to 2, a 1,032 CSS px view kept a 1,032 px canvas; resizing the window did not correct it.

Detail: Moving the window to a sharper monitor, or zooming the browser, leaves the model blurred until a reload (also A11Y-13).

Recommendation: Re-read the ratio in `resize()` and watch a resolution media query.

### VIS-9: Geometry below ground looks as if it stands on the ground

Severity: medium · Kind: bug · Verified: yes

Evidence: The ground is drawn first and writes no depth (`app.js:795-799`). A basement from -3 m to 0 with a box on top is drawn in full over the ground.

Detail: Nothing shows that the basement is buried, so the picture reads as a two-tier building. Seen from below, the ground is absent.

Recommendation: Let the ground hide what is below it and show buried parts as a faint tint or dashed lines. Add a ground on/off setting.

### VIS-10: Thin slabs flicker at distance

Severity: medium · Kind: bug · Verified: yes

Evidence: The near plane is fixed at 0.05 m (`app.js:782`). With slabs 10 to 50 mm thick and the camera about 170 m away, the 10 mm slab shows blue stripes where its underside shows through its top.

Detail: With a 24-bit depth buffer the smallest depth step is distance² ÷ (near × 2²⁴): about 12 mm at 100 m, 34 mm at 170 m and 107 mm at 300 m. Finishes and glazing fall below that on an ordinary site view.

Recommendation: Move the near plane out with the camera's distance from the model. The library's `reversedDepthBuffer` option is an alternative; it needs the `EXT_clip_control` extension.

### VIS-11: Selected edges and group boxes draw through everything

Severity: medium · Kind: gap · Verified: yes

Evidence: `depthTest: false` at `app.js:828`; group boxes at `app.js:959-964`. Screenshots of a window selection and of the selected roof group.

Detail: A window selection that catches part of the walls produces a tangle of blue lines across the roof, with no distinction between visible and hidden. A group is shown only by its bounding box, which extends well beyond a sloping roof; the shape itself does not change.

Recommendation: Draw hidden parts thinner, dashed or faint, and outline a group's real shape. `OutlinePass` exists in the package, but an object-id buffer would also serve VIS-3 and VIS-4.

### VIS-12: Editing a group turns the rest into a muddy x-ray

Severity: medium · Kind: gap · Verified: yes

Evidence: `app.js:822-825`, `app.js:898-906`, and a screenshot of the roof being edited.

Detail: The surroundings become translucent front and back faces that write no depth, so every layer shows through and the blue-gray back color tints them all. The context also stops casting shadows.

Recommendation: Keep the context opaque but desaturated and lightened, with lighter edges and its shadows. Offer x-ray as a separate choice.

### VIS-13: No way to export a picture

Severity: medium · Kind: gap · Verified: yes

Evidence: No `toBlob` or `toDataURL` in `app.js`; the only visual output is the flat-pattern PDF. `preserveDrawingBuffer: true` (`app.js:772`) has no user in the app.

Detail: Today the only answer is a screenshot. The bundled kernel can already draw hidden-line vector views in four styles (`viewDrawing`, `viewStyles`), marked experimental in its type declarations. It takes a view direction and a scale, so it covers parallel views only.

Recommendation: Add image export (size, transparent background, style) and vector view export as two commands. Render images off screen, in tiles above the device limit, and scale line widths with output size.

### VIS-14: Sky, ground and horizon read as two flat bands

Severity: low · Kind: gap · Verified: yes (severity lowered: polish)

Evidence: `app.js:781`, `app.js:795`, `app.js:1077-1079`. Ground against sky is 1.14:1.

Detail: At low angles there is a hard line between two flat colors. Zoomed far out, the ground is plainly a disc with an edge. No grid or fading gives scale.

Recommendation: Use a vertical sky gradient, fade the ground into the horizon with distance, and offer an optional grid that adapts to zoom.

### VIS-15: The axes are too faint

Severity: medium · Kind: gap · Verified: yes

Evidence: Plain one-pixel lines (`app.js:811`), so half a CSS pixel at density 2. Contrast on the ground: red 3.6:1, green 2.6:1, blue 3.5:1. The negative red half samples as `#ded7d1` on `#dcdfd6`.

Detail: In an empty model the axes are the only content. In the Iso view the negative red and blue halves face the viewer and are nearly invisible, while the strong halves run mostly out of view.

Recommendation: Draw axes with the same wide-line material as edges at about 1.25 CSS px, dash the negative halves instead of fading them, and mark the origin.

### VIS-16: Previews look like finished geometry and show no dimension

Severity: medium · Kind: gap · Verified: yes

Evidence: Previews use the normal materials (`app.js:1001-1011`); a push adds one orange line (`app.js:1795`).

Detail: While pushing, the solid is drawn as if the change were done, and the distance appears far away in the bottom right corner. A rectangle in progress is an unfilled dark outline, much like a finished edge. The protractor is a bare ring without ticks or a swept angle.

Recommendation: Tint the moving faces, show the value beside the cursor on a dimension line, and give shapes in progress a light fill. Reserve one "in progress" color.

### VIS-17: Color meanings collide and values are scattered

Severity: medium · Kind: debt · Verified: yes

Evidence: 35 lines of `app.js` hold hex color literals, against 11 color tokens in `index.html:10-12`. Blues alone: `#2f6fed`, `#1d5bea`, `#1d4ed8`, `#2563eb`, `#2b6fdb` (`app.js:14`, `app.js:826`, `app.js:828`, `app.js:1221`, `index.html:62`).

Detail: Blue means selected, on a face, Z axis and enclosing marquee. Green means Y axis, endpoint, scale grip and crossing marquee. Orange means brand, hover, push distance and the default paint. Nothing in the viewport uses the theme tokens.

Recommendation: Define one semantic palette (axis, snap, select, hover, preview, danger) that both the CSS and the renderer read. Reserve red, green and blue for axes.

### VIS-18: The viewport ignores the dark theme

Severity: low · Kind: gap · Verified: yes (severity lowered: matches the brief)

Evidence: `index.html:60`, `index.html:74`, `app.js:781`, `app.js:795`.

Detail: In dark mode a large pale panel sits inside dark chrome, and the first thing shown is a bright rectangle reading "Loading the kernel…". The brief asked only for the chrome to follow the theme, so this is a decision to revisit, not a fault.

Recommendation: Theme the loading screen now. Add a dark viewport style (dark ground and sky, light edges, dimmed whites) through VIS-5.

### VIS-19: The top bar is a flat row of words

Severity: medium · Kind: gap · Verified: yes

Evidence: `index.html:115-150`. The bar needs 1,236 px. At 900 px wide, Left, Fit, Units and Theme are off screen; at 390 px everything after STEP is.

Detail: Fifteen text buttons share one weight, so Save looks the same as STL and Left, and file formats mix with actions. On a phone the palette takes 92 of 390 px, and paint, entity info and group actions are gone (`index.html:106-110`).

Recommendation: Group into menus (File, Export), an undo pair with icons, and a compact view control. Collapse by priority, and turn the side panel into a drawer on narrow screens.

### VIS-20: Icon and text details in the palette and panel

Severity: low · Kind: debt · Verified: yes (icon readings are a judgment)

Evidence: `index.html:57`, `app.js:2383-2402`, `app.js:2442`, and screenshots of the palette, panel and bottom bar.

Detail: Orbit reads as an eye, which in most tools means show or hide; Tape Measure reads as a camera. The Space glyph is cut off, and shortcut letters are 9 px and crowd some icons. The panel breaks a size inside a number, and the Select hint is cut off at 1,360 px. Five font sizes from 9 to 14 px are used without a scale, and four groups in a row are called "Post".

Recommendation: Redraw Orbit and Tape, give shortcuts room or move them to tooltips, put each dimension on its own line, and show copies as one row with a count.

### VIS-21: Weak borders, no motion, an anonymous browser tab

Severity: low · Kind: gap · Verified: yes

Evidence: Computed contrast against the light panel: dividers 1.42:1, field fill 1.13:1, hover 1.21:1. No `transition` in either file; no icon link or theme color in `index.html:1-7`; `setView` jumps (`app.js:1216`).

Detail: The measurements box, a central input of the product, is a faint empty rectangle that does not look like somewhere to type. View changes are instant, so the user loses track of which side is in view.

Recommendation: Strengthen field borders to 3:1, move the camera between views in about 250 ms (respecting reduced-motion settings), and add a tab icon from the existing mark.

### VIS-22: Edges keep their width at any distance

Severity: low · Kind: gap · Verified: yes

Evidence: `worldUnits: false` (`app.js:817`); screenshots at two far zoom levels.

Detail: A distant building turns into a black blob because its lines stay 1.5 px wide while the gaps shrink. The porch posts are already mostly black at a moderate distance.

Recommendation: Thin and lighten edges as their projected spacing drops.

### VIS-23: The snap dot stays behind when the view changes

Severity: low · Kind: bug · Verified: yes (trigger corrected)

Evidence: The dot is an HTML element placed only by `showSnap` (`app.js:1353-1360`), and camera drags return before the tool runs (`app.js:2296-2301`). After a pan the dot stayed at (509, 395) while its point had moved to (693, 279); Zoom to fit also left it behind.

Detail: The marker claims a location that is no longer true until the next pointer move.

Recommendation: Hide the marker while the camera moves, or place it again on each frame.

### VIS-24: The fill light points along the green axis, not up [added in verification]

Severity: medium · Kind: bug · Verified: yes

Evidence: `app.js:785` never sets the light's direction, so it keeps the library's default of +Y, while the app is Z up. The live light's position read (0, 1, 0). White walls rendered as south `#e3e3e3`, east `#e6e6e6`, west `#efefef`, north `#f6f6f6`.

Detail: The sun comes from the south-west (`app.js:787`), so shading contradicts the shadows: the sunlit south wall is the darkest and the north wall, in shade, is the brightest. Undersides get the same fill as tops. Pointing the light up turned the south wall to `#f4f4f4` and left the east wall unchanged.

Recommendation: Set the light's position to (0, 0, 1) and lower the intensities in the same change, because the top face then clips. Cover it with a pixel test on all four walls.

### VIS-25: Most tools show no hover, and groups never do [added in verification]

Severity: medium · Kind: gap · Verified: yes

Evidence: `setHover` is called with a face only by Push/Pull, Offset, Follow Me and Paint (`app.js:1781`, `1864`, `2162`, `2207`), and it accepts only faces of the current context (`app.js:977`). With Select and with Eraser over a face its pixel color did not change; with Select and with Move over a grouped part the picture was identical.

Detail: The user learns what a click will take only after clicking. For Eraser that click is destructive.

Recommendation: Give every picking tool one shared hover for edges, faces and groups, in the paint-proof form of VIS-4.

### VIS-26: No translucent finish, so glass cannot be shown [added in verification]

Severity: low · Kind: gap · Verified: yes (code)

Evidence: A paint is one opaque hex color per face (`app.js:30`, `app.js:843-845`); the front material has no opacity except in the faded state (`app.js:820-822`).

Detail: Windows are either holes or opaque panels. Interiors cannot be seen through glazing.

Recommendation: Include opacity in the material model of O10 from the start, and draw translucent faces in a separate sorted pass.

## Measurements

Rendering was in software, so frame times show only relative cost and vary between runs.

| Metric | Value | How measured |
| --- | --- | --- |
| Draw calls, triangles, sample | 30 calls, 1,810 triangles, shadow pass included | the renderer's own counters, re-read |
| Anti-aliasing, depth | 4 samples, 24 bits | context parameters, re-read |
| Shadow texel, sample / large site | 11.8 mm / 522 mm | shadow box width ÷ 2048, re-measured |
| Cylinder shading range | gray 220 to 236 | one pixel row of a screenshot |
| Frame at 2,064 × 1,576, as shipped | 300 ms and 442 ms in two runs | median of 6 renders, each with a pixel read |
| Same, with ambient occlusion | 2,812 ms and 2,478 ms, so 6 to 9 times | `GTAOPass`, 16 samples, in a multisampled composer |
| Bundle growth for the composer and occlusion passes | 39 KB on 4.69 MB, minified | file sizes of two bundles |

## Opportunities

Sizes S, M and L are rough and relative. "Relative cost" below is against today's shaded view.

| # | Opportunity | Size | Serves | Technical notes (three.js 0.181) |
| --- | --- | --- | --- | --- |
| O1 | Relight | S | VIS-1, 24 | Largest gain for the least work |
| O2 | Silhouettes and profiles | M | VIS-3 | (a) A screen-space pass over id, normal and depth buffers: one extra geometry pass and one full-screen pass; also gives group and hover outlines. (b) Conditional lines computed from the mesh: exact, and usable in vector output. `LDrawConditionalLineMaterial` has the test but no wide lines. Start with (a) |
| O3 | Parallel projection, true elevations | M | VIS-2 | One camera module |
| O4 | Highlights for any paint and every tool | S to M | VIS-4, 11, 25 | Shares the id buffer with O2 |
| O5 | Shadow fitting, then sun position by place, date and time | M | VIS-6 | Basis for shading studies |
| O6 | Ambient occlusion, only when the camera stops | M | depth | See the traps below |
| O7 | Style system | L | VIS-5, 12, 18 | See the style table |
| O8 | Image and vector view export | M | VIS-13 | `camera.setViewOffset` allows tiles; the largest texture here is 8,192 px |
| O9 | Sky, ground, fade and grid | S | VIS-9, 14 | `jsm/objects/Sky.js` exists; a simple gradient suits this look better |
| O10 | Materials, textures and glass | L | VIS-26 | Only position, normal and color buffers exist (`app.js:849-852`); project texture coordinates from each face's plane at real scale. Adds draw calls, file size and security questions |
| O11 | Section planes and fills | L | plans, sections | Clipping is built in; filled cuts need a stencil buffer (off by default) or section geometry from the kernel. Out of scope in the brief |
| O12 | Chrome design system | M | VIS-17, 19-21 | See below |

Traps found in the ambient occlusion trial:

- `GTAOPass` hides only `isLine`, `isLine2` and `isPoints` objects. This app's edges are `LineSegments2`, so they became large black shapes. Hiding them during the pass fixed it.
- The composer blends transparent layers differently; the ground shadow became visibly lighter.

### Styles architects expect

| Style | What it needs | Relative cost |
| --- | --- | --- |
| Shaded with textures | O10 | more draw calls and memory |
| Monochrome | ignore vertex color | none |
| Hidden line | unlit faces in the paper color, edges as now | cheaper than today |
| X-ray | reduced opacity, sorted, or a depth-first pass | about one more pass |
| Back edges | a second edge draw with the depth test reversed and dashes (`LineMaterial` supports them) | one more edge draw per part |
| Profiles | O2 | one or two passes |
| Sketchy edges | jitter and overshoot in the line shader, seeded per edge so it does not shimmer; the kernel's `sketching` style covers vector output | expected small |
| Ambient occlusion | O6 | high; only when still |

### Design system for the chrome

- **Tokens:** semantic colors shared with the renderer, a spacing scale based on 4 px, four type sizes (11, 12, 13, 15), radii, elevation and motion durations.
- **Components:** button, icon button, menu, field, swatch, list row, panel section, tooltip, message, dialog, drawer; each with hover, pressed, on, disabled and focus states in both themes.
- **Icons:** keep the 24-unit grid and 1.6 stroke, and write down the accent rule. Add File, Undo, View and style icons, and move them out of `app.js` into one SVG source folder.
- **Checks:** a reference page showing every component in both themes, compared by screenshot in the test suite.
- **Identity:** the plumb-bob mark, paper tones and burnt orange are recognizable. Carry them into ground color, edge ink, snap markers, the loading screen and the tab icon.

## Questions for the owner

1. Should Front, Top and the other standard views switch to parallel projection automatically, or only through a toggle?
2. Should the viewport follow the dark theme, stay pale, or be a separate setting?
3. Which matters first: a crisp drawing look (hidden line, profiles, sketchy) or a more realistic one (occlusion, textures, sky)?
4. Are section planes and textures now in scope? The brief excluded the first.
5. Is a phone a real target for editing, or for viewing only?
6. Should orange stay the hover color, given that the default palette is built on the same hues?

## Not verified

- Appearance and speed on a real graphics card, on Firefox and Safari, and on real high-density or wide-gamut screens.
- Whether ambient occlusion is affordable on integrated graphics.
- `reversedDepthBuffer` together with this app's hand-written camera matrices (`app.js:1110-1119`).
- `viewDrawing` output; its type declarations were read, but no view was drawn for this report.
- Chrome text on Windows and macOS, where the system fonts differ.
- How the interface looks with several hundred groups in the list.

## Appendix: rendering settings as built

| Item | Setting | `app.js` line |
| --- | --- | --- |
| Renderer | WebGL, anti-aliased, 24-bit depth, `preserveDrawingBuffer: true`, pixel ratio capped at 2 and read once | 772-773 |
| Color | sRGB output, no tone mapping (library defaults) | - |
| Camera | perspective only, 35° vertical, near 0.05 m, far 4,000 m, both fixed | 782 |
| Fill light | hemisphere, white over `#dcdcdc`, intensity 2.9, pointing along +Y (VIS-24) | 785 |
| Sun | directional, white, 0.7, fixed direction (-0.42, -0.62, 1) | 786-787 |
| Shadow | PCF soft, 2048², bias -0.0004, normal bias 0.02; "radius" 5 is ignored; box 4.4 × 1.25 × the model's radius wide | 775, 788-792, 1066-1076 |
| Faces | Lambert, vertex color; backs drawn as a second `#8fa2bc` mesh that receives no shadow | 820-821, 891-892 |
| Edges | 1.5 px `#1c1c21`; faded 1 px at 22% | 824-825 |
| Selection | face `#2f6fed` at 34%; edges 3.2 px `#1d5bea`, drawn through everything | 826, 828 |
| Hover | face `#e8813a` at 22% | 827 |
| Ground and sky | flat disc `#dcdfd6`; shadow layer at 20%; background `#e8ecef`; no fog or gradient | 781, 795-799 |
| Axes | one device pixel; negative halves blended 60% toward the background | 801-814 |

## Refuted in verification

No finding was refuted as a whole. These claims inside findings were removed or corrected:

- **VIS-1:** "the fill depends only on how far a face tilts up, so every vertical wall gets nearly the same value" is wrong; the light points along +Y and the four walls differ (VIS-24). The two walls compared were not both sunlit: the east wall faces away from the sun. The gable matching the wall below it is no defect; both face the same way.
- **VIS-3:** "a white column in front of a white wall nearly disappears" was not demonstrated.
- **VIS-4:** hover contrast on back faces was given as 1.00; recomputed, it is 1.04.
- **VIS-23:** the original trigger, orbiting, did not reproduce when orbiting around the snapped point; panning and Zoom to fit do.
- **Ambient occlusion** "about 9 times" the frame cost became 6 to 9 times after a second run.
- **Severity:** VIS-3, VIS-4 and VIS-5 went from high to medium; VIS-14 and VIS-18 from medium to low.
