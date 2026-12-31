# Build a direct 3D modeler for the browser

Build a complete, working 3D modeler for architects who know SketchUp. Interaction should feel familiar to them: draw on faces, push and pull, snap to geometry, type exact sizes. Give it its own name, icons and look. Do not copy SketchUp's branding or artwork.

Write the full code, not a plan or a mockup. If you can run code, test it against the acceptance checks at the end and fix what fails. If you cannot, say which checks you did not run.

## Stack

- `@commonplace-technologies/kernel@0.2.0` for all geometry. Never build or edit solids yourself.
- `@commonplace-technologies/kernel-step@0.2.0` for STEP export
- `three@0.181.2` for display, with `LineSegments2` for edges
- Plain JavaScript modules, no UI framework: `index.html`, `app.js`, and one bundled `vendor.js` made with esbuild. It must run as static files with no server code.

Docs: https://github.com/commonplace-technologies/kernel, folder `docs/kernel`. Start with `BUILD_A_MODELER.md`. If this prompt and the package's type declarations disagree, follow the declarations.

## Kernel essentials

Call `await loadKernel()` once at startup. Editing verbs are async and return `{ ok, value, created, removed, became, notices, error }`. A refused edit leaves the model unchanged; show `error.message` to the user.

```js
const model = new Model(), q = query(model);

// Edit
draw.line(model, { points, closed })
draw.rectangle(model, { corners })
draw.circle(model, { center, radius, normal, hostFaceId })
draw.arcTwoPoint(model, { start, end, bulge })
offset(model, { mode: 'push' | 'inset', faceIds: [id], distance }, { dryRun: true }) // preview: value.frame
transformEntities(model, { entityIds, matrix }, { bend: 'fold' })
planTransform(model, { entityIds, matrix }, { bend: 'fold' })  // synchronous; tessellate(plan.preview)
erase(model, { entityIds })
sweep(model, { profileFaceId, pathEdgeIds })                   // path edges must bound no face
unite | subtract | intersect (model, { other })
move(model, { matrix })
undo(model); redo(model); model.clone()                        // a clone keeps ids, has its own history

// Read
q.pickFace(origin, direction)      // { faceId, point } or null
q.face(id)                         // flat, normal, area, outline (vertex ids), holes, edgeIds
q.edge(id)                         // start, end, curve, faceIds, wire, soft
q.position(vertexId); q.edgeCurve(id); q.edgePointAt(id, 0.5); q.edgeIdOf(halfEdgeId)
q.bodies(); q.bodyOf(id); q.counts(); q.massProperties(); q.kindOf(id)
q.classifyPointOnFace(faceId, point); q.tangentPlane(faceId, point)
validate(model).problems

// Display
tessellate(model).frame({ curvature: false, faceDebug: false })
// faces: [{ face: { id }, positions, normals, triangleVertexCount }]
// edges: [{ id, points (flat xyz list), startId, endId, soft, curved }]

// Files
saveModel(model); loadModel(doc)                               // { ok, model }
writeStep([{ model, name }], { name }).text
paperPdf(paperModel(model, faceIds, { paper: { size: 'A3', orientation: 'landscape' } }), title)
```

Points are `[x, y, z]` arrays. `Matrix4` comes from `@commonplace-technologies/kernel/math`. Use Z up and store meters.

## Known kernel behavior to work around

These apply to 0.2.0. Check each one first if you use a later version.

1. **Walls beside a floor stay open.** Pushing a ring whose hole is filled by another flat face gives an open shell, and later window cuts are refused. Before that push, move the inner face into its own group, then tell the user.
2. **`sweep` moves the profile.** It centers the profile on the path, using the mean of the profile's corners. Offset the path to that mean point first, so the result stays where the profile was drawn.
3. **`sweep` refuses closed paths.** Split the loop at the profile and at a point on the far side, sweep each half in its own model, then `unite` them. First remove path points that lie on a straight run.
4. **Inset adds corner edges.** After `mode: 'inset'`, erase the new edges that join an old corner to a new one, so the border is one ring.
5. **Corner contact makes no face.** A closed outline that touches a solid at only one corner returns `ok` with no face. Detect this, erase the outline, and draw the shape in its own group.
6. **Nothing copies geometry between models.** To make a group, clone the model and erase everything else, then erase the selection from the original.
7. **No verb sets face color.** Keep a map from face id to color. When `became.faces` says a face came from a painted one, copy its color.
8. **Clones and loaded models have separate histories.** Keep your own undo list that records which model each step touched. Cap it at 48 steps.

## Architecture

- The document is a root model plus groups. A group has a definition (model, colors) and a matrix. Copies share one definition, so editing one edits all. "Make unique" separates them.
- Double-click enters a group: fade the rest, and convert points between world and group space. Escape leaves.
- Run all edits through one async queue. Wrap each user action in a transaction that may hold several kernel steps and app changes. If any step is refused, undo the ones before it.
- For previews, keep only the newest request and never run one alongside a commit.

## Tools and shortcuts

Select (Space), Line (L), Rectangle (R), Circle (C), Arc (A), Push/Pull (P), Move (M), Rotate (Q), Scale (S), Offset (F), Follow Me (W), Eraser (E), Paint (B), Tape measure (T), Orbit (O), Pan (H), Zoom to fit (Z), Make group (G).

- Tools accept click-move-click and press-drag-release.
- **Select:** Shift adds. Double-click a face to add its edges, triple-click for the whole body. Dragging right selects what is fully inside; dragging left selects anything crossed.
- **Line:** chain segments. End the chain when a face forms or splits.
- **Rectangle and circle:** take the drawing plane from the face under the cursor, else the ground. While the second point is loose, re-read the plane from the face now under the cursor. Snap to square.
- **Push/Pull:** live preview; snap level with other points and flush with parallel faces. Double-click repeats the last distance.
- **Move:** Ctrl or Option copies. After a copy, `5x` repeats it and `/5` divides the distance. Copied loose geometry becomes a group.
- **Rotate:** snap to 15 degrees. **Scale:** corner grips are uniform, side grips stretch one axis.
- **Follow Me:** select the path edges, or a face for its outline, then click the profile. Support flat, straight-edged paths, open or closed. Give a clear message for anything else.
- **Groups:** edit, rename, make unique, explode (`unite`, closed solids only), union, subtract, intersect.

## Inference

Snap in screen space, in this order: endpoint and origin, midpoint, center, edge meets axis, level with a remembered point, on axis, on edge, from point, on face, ground plane. Use about 11 px for points and 8 px for edges.

- Skip candidates hidden behind a face.
- Resting on a point for about 260 ms remembers it for alignment.
- Red, green and blue are the X, Y and Z axes. Right, Left and Up arrows lock them; Down clears the lock. Holding Shift locks the current axis. A locked point is projected onto the axis.
- Show a colored dot, a short label such as "Midpoint", and a rubber line in the axis color.

## Measurements

Typing a digit during any tool fills a measurements box; Enter applies it. Accept `12'6"`, `5' 3 1/2"`, `8,10`, `2.4m`, `300mm`. Offer feet and inches (a bare number means inches), meters and millimeters.

## Camera

The wheel zooms toward the cursor. Middle or right drag orbits around the point under the cursor; Shift pans. Offer Iso, Top, Front, Right, Back and Left views. On touch, one finger uses the tool and two fingers orbit and zoom.

## Interface

- File and view commands across the top, a two-column tool palette at the left, an info panel with paint colors at the right, and a hint line with the measurements box at the bottom.
- The info panel shows area, length, radius, size, volume, and whether a face unrolls flat.
- White front faces, blue-gray backs, dark edges, soft sun shadows on a pale ground, colored axes. Interface chrome follows light and dark themes.
- Open on a small sample building made with the kernel: a gabled studio with a door, windows, and a porch on four posts that share one definition.
- Save and open JSON, autosave to `localStorage` inside try/catch, and export STEP, STL and a flat-pattern PDF. "New" must be undoable.

## Out of scope

Guides, section planes, nested groups, and curved or non-flat Follow Me paths.

## Acceptance checks

Start each numbered check from an empty model. Volumes are in cubic feet and should match to two decimals, with no `validate` problems.

1. Draw a 20' by 14' rectangle, offset it 6" inward, push the ring up 9': **297.00**, closed. Cut a 4' by 4' window through one wall: **289.00**. Cut a 3' by 7' door from the ground through the same wall, clear of the window: **278.50**.
2. Push a 20' by 14' rectangle up 8': **2240.00**. Draw a ridge line across the top at mid-depth and move it up 5': **2940.00**. Push a circle of 1'-6" radius through the full 14' depth, below the eaves: **2841.04**.
3. Run a 1' by 1' profile, drawn against the outside of a 12' by 8' roof edge, all the way around it: **44.00**, one closed solid, entirely outside the roof.
4. Subtract a 4' by 4' by 8' group that overlaps a 2' by 4' strip of an 8' by 8' by 5' group: **280.00**.
5. Draw a rectangle touching a box at one corner: a usable face appears, in its own group.
6. Copy a group, type `4x`: five in total. Undo returns every step in order. Redo restores them.
7. Reload the page: the model comes back unchanged.

Finish with a short list of what you built, what you tested, and anything that does not work.