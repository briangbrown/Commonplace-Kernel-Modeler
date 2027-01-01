# Trial of the read model, and of the core in a worker

| | |
| --- | --- |
| Date | 2027-01-01 |
| Commit | `0f3a50d`, kernel 0.2.0 |
| Work item | D003-5, for [D003](../../designs/D003-kernel-boundary.md#the-read-model-and-its-spike) |
| Status | Frozen when published |

The *read model* is a copy of a model's faces, edges and points that the page can read without the kernel.
This trial asks whether pointer code can live on it, and whether the kernel can move to a browser worker.
The scripts are a trial: nothing imports them, and D003-8 writes the read model anew.

## Results

| Test | Result | What failed, and what happens instead |
| --- | --- | --- |
| Coverage | Passed | Nothing. Three calls are previews, which the core answers. |
| Agreement | Passed on flat faces, cylinders and cones, away from edges without an exact form | Beside a surface or an edge without an exact form, the read model can name another face. Such a pick is approximate, and a press asks the core. |
| Patching | Passed, with a wider rule than the design had, and a tolerance | The design's rule was wrong in 772 of 14,714 patches. An exact comparison sends records that did not change. |
| Worker | Passed in Chromium 159, Firefox 155 and WebKit 26.6 | Nothing. |

One of the limits that [D007](../../designs/D007-performance.md#the-worker) sets for moving the core to a worker was missed, the time added per change: see [Costs](#costs).

## Coverage

Method: the browser got `app.js` with a kernel that notes each call.
Each tool was moved over the sample building, a cylinder, an arc and a stretched group, before and within its step, and some also inside a group.
The names were compared with a list made by reading `infer`, `pickWorld`, the `move` handlers and what they call.
All 11 names on the list were seen, and no other.

| Runs while the pointer moves | For | Answered by |
| --- | --- | --- |
| `query.pickFace` | The face under the pointer | `faces`: `surface`, `edges`, and `positions` where the surface is sampled |
| `query.face` | The plane of a flat face | `faces`: `surface.normal` |
| `query.tangentPlane` | The plane on a curved face | `faces`: `surface`, with its side from `normals` |
| `query.classifyPointOnFace` | The distance of Offset | `faces`: `surface`, `edges` |
| `query.vertexIds`, `query.position` | Corners | `vertices`: `position` |
| `query.edgePointAt` | Middles of edges | `edges`: `curve`, with its middle where it is sampled |
| `query.edgeCurve` | Centers of arcs | `edges`: `curve.center` |
| `offset` with `dryRun` | The shape that Push/Pull or Offset would make | Core: a preview |
| `planTransform`, `tessellate().frame()` | The shape that Move, Rotate or Scale would make | Core: a preview |

The wheel, a press of the camera and each click also call `query.pickFace`, and a click calls `query.edgeIdOf`.
The read model answers both.

## Agreement

Method: eight shapes in four placements, with 1,000 seeded rays at the whole shape and 1,000 that pass within 2 mm of its exact edges.
Another 1,000 passed within 2 mm of the edges without an exact form, which only the cylinder through a cylinder has: where the two walls meet.
The four placements gave the same numbers, so the table has one line per shape.
The kernel refuses to mirror a shape itself, so a mirrored one was compared through the placement only.

| Shape | Same face, of 1,000 | Beside exact edges, of 1,000 | Beside exact edges, by display triangles | Points, farthest |
| --- | --- | --- | --- | --- |
| Box | 1,000 | 1,000 | 1,000 | Under 1e-9 m |
| Cylinder | 1,000 | 1,000 | 857 | Under 1e-9 m |
| Cone | 1,000 | 1,000 | 898 | Under 1e-9 m |
| Cone without its tip | 1,000 | 1,000 | 926 | Under 1e-9 m |
| Slab with arcs | 1,000 | 1,000 | 961 | Under 1e-9 m |
| Wall with holes | 1,000 | 1,000 | 998 | Under 1e-9 m |
| Cylinder through a cylinder | 1,000 | 1,000 | 921 | Under 1e-9 m |
| Cylinder stretched along one axis | 999 | 952 | 847 | 2.9e-2 m |

- Endpoints, midpoints, centers, and points on lines, arcs and ellipses were within 1e-9 m of the kernel's on every shape.
- A point on a flat face was inside or outside as the kernel says, in every case.
- Where two curved walls meet, the edge has no exact form. Its display line is up to 0.4 mm from the kernel's edge.
- Display triangles alone are not enough to pick beside a curved edge. The exact surface within its exact edges is.
- Beside the edges without an exact form, the read model named the kernel's face for 993, 998 and 995 of 1,000 rays (seeds 1, 2 and 3).
- On the cylinder through a cylinder, `tangentPlane` looked into the solid where 67 of the 1,000 rays met it. The display normals never did, so the read model takes the side from them.

Every pick of another face was on an exact surface, or was a miss, so the kind of surface that was hit does not show the doubt.
Another rule does: a pick is approximate if its ray, up to what it hits, passes as close to a sampled edge or surface as its display can be wrong.
The trial takes a thousandth of the size of that edge or face for this, as the kernel's chords do.

| With seed 1 | Cylinder through a cylinder | Cylinder stretched along one axis |
| --- | --- | --- |
| Another face, in all sets of rays | 7 of 3,000 | 49 of 2,000 |
| Of these, not marked when only a hit on a sampled surface is approximate | 7 | 49 |
| Of these, not marked by the wider rule | 0 | 0 |
| Marked by the wider rule, of 1,000 rays at the whole shape | 0 | 534 |
| Marked by the wider rule, beside edges | 209 of 2,000 | 877 of 1,000 |

Seeds 2 and 3 gave 2 and 5 such picks on the first shape, 51 and 47 on the second, and none that the wider rule missed.

## Patching

Method: 100 random sequences of [D005-5](../../architecture/testing.md#random-edits), on the operations of the application.
They made 2,317 edits, 2,084 undos and 1,974 redos.
After each, every definition was patched in four ways, and compared with one built afresh.

| What is read again | Wrong patches, of 14,714 | Records read |
| --- | --- | --- |
| Only what the frame lists, as the design had it | 772 | 307,919 |
| Also what touches that, or touched what went away | 0 | 317,014 |
| The same, but a surface is kept where its triangles are as they were | 6 | 317,014 |
| Everything | 0 | 737,321 |

- The second way is the one to build. A copy that was patched through a structured clone never differed.
- Its patches named 123,636 records, and each of them had changed. 9,275 patches were empty.
- The third way is cheaper, but it can keep another origin for the same plane, so the copy is not equal.
- Undo and redo brought back the same ids with the same data, in all 9,545 comparisons.
- A frame lists what was drawn again only to the first who asks, so one place must take all frames.
- At the seam of a cylinder a face meets itself, and the kernel names that face once. A rule for a closed body must count the seam as joined.
- With that rule, 80 of 21,952 bodies were closed where the kernel said open, and none the other way.
- Numbers were compared within 1e-12 m, because the kernel can draw a full circle again with other last digits.
- An exact comparison sends records that did not change: 38 in these sequences, and 54 in the patches of 60 others (seeds 5001 to 5060). With the tolerance there were none in either, and no copy was wrong.

## Worker

Method: a worker of type module, served with the site's own headers, ran sections 1 to 5 and 13 of `app.js` with the kernel.
The page kept the copies and patched them.
It compared each copy with one built afresh in the worker, for 17 edits, undos and redos asked for one by one, and for 20 random sequences.

| | Chromium 159 | Firefox 155 | WebKit 26.6 |
| --- | --- | --- | --- |
| Random edits that were made | 430 | 430 | 430 |
| Patches | 2,705 | 2,705 | 2,705 |
| Copies compared, and different | 2,918, none | 2,918, none | 2,918, none |
| A preview changed the model | No | No | No |
| The preview looked like the edit | Yes | Yes | Yes |
| Refusals by the security policy, on the page and in the worker | None | None | None that WebKit tells |

The browser tells the worker, and not the page, what it refused there, so the worker listens too.
To prove that, the worker then tried `new Function` and a request to another origin.
All three engines refused both. Chromium and Firefox told the worker of both.
WebKit told it of neither: the first threw an error, and the second was named in the browser's console, which held nothing before.
Firefox's console also named the site icon, which the trial page does not have.

With one table of a copy emptied on purpose, the comparison reported the missing points.

## Costs

The machine has 4 cores of an Intel Xeon at 2.30 GHz and runs Linux. Other work ran beside the trial: most figures repeat within a third, and a busy time can double them.
Each figure is a median: of 5 first read models, of 15 edits, of 7 previews and of 15 starts. Only the starts waited for a quiet processor. Memory was measured once.
Firefox and WebKit give whole milliseconds only.

The first read model, in Chromium:

| Model | Faces | First frame | Records | Arrival | Size |
| --- | --- | --- | --- | --- | --- |
| Sample | 64 | Not measured | Not measured | Not measured | 0.02 MB of arrays, 0.06 MB of text |
| Boxes | 600 | 52 ms | 41 ms | 6 ms | 0.14 MB, 0.48 MB |
| Boxes | 2,400 | 118 ms | 106 ms | 47 ms | 0.58 MB, 1.9 MB |
| Cylinders | 900 | 486 ms | 233 ms | 19 ms | 7.1 MB, 0.49 MB |

What one change adds, in milliseconds:

| | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| 2,400 flat faces, a push: comparison and patch | 5.3 | 13 | 8 |
| 2,400 flat faces, the undo of a line: the same | 66 | 157 | 84 |
| 900 faces of cylinders, a push: the same | 1.6 | 7 | 3 |
| 900 faces of cylinders, the undo of a line: the same | 156 | 333 | 151 |
| Arrival of a patch | 0.3 | Under 1 | 1 |
| Applying it on the page | Under 0.1 | Under 1 | Under 1 |

- After the undo of a line the frame lists every face, and the comparison reads them all to find four changed records. The frame itself then takes 55 ms of 2,400 flat faces in Chromium.
- About half of the 5.3 ms is the kernel's list of bodies, which goes through the whole model.
- Keeping a surface whose triangles are as they were took the 66 ms to 31 ms, but failed the Patching test as written.
- A preview of a push takes 151 ms in the kernel and 43 ms for its frame, at 2,400 flat faces in Chromium.

Starting, in milliseconds from the address to the sample's read model on the page:

| The core | Chromium, twice | Firefox | WebKit, twice |
| --- | --- | --- | --- |
| On the page | 687, 706 | 1,059 | 960, 1,035 |
| In a worker | 692, 711 | 1,075 | 1,005, 1,091 |
| In a worker, and the page loads `vendor.js` too | 738, 761 | 1,143 | 1,022, 1,208 |
| Added by the third way | 51, 54 | 84 | 62, 173 |

- Each start waited up to half a minute until the processor was idle. In WebKit's run with 173 ms, 6 of 48 starts began on a busy one, and the fastest starts differed by 100 ms.
- While other programs kept the processor busy, the same measurement gave up to 307 ms. An earlier result of 248 ms came from such a time.
- Loading the kernel in the worker ended 204 ms after the address in Chromium, against 194 ms on the page, and 249 ms when the page loads `vendor.js` too.

Memory held after a collection, in MB, in Chromium:

| Model | Core on the page | Worker, and a page with `vendor.js` | Added | Of that, the copy on the page |
| --- | --- | --- | --- | --- |
| None | 11.3 | 21.5 | 10.3 | None |
| 600 flat faces | 17.8 | 29.0 | 11.2 | 1.3 |
| 2,400 flat faces | 32.8 | 46.6 | 13.8 | 5.1 |
| 900 faces of cylinders | 49.7 | 67.3 | 17.7 | 7.9 |

Against the limits of D007:

| Limit | Measured | Met |
| --- | --- | --- |
| Passes in every engine | Three of three | Yes |
| 5 ms added per change, at 2,400 flat faces | 5.3 to 13 ms, and 66 to 157 ms when an undo lists every face | No |
| A quarter of the heap budget added: 62.5 MB | 13.8 MB at 2,400 flat faces | Yes, in Chromium |
| 100 ms added until ready | On a quiet machine 51 to 84 ms, while the page loads `vendor.js` too. At most 56 ms when it does not. Up to 307 ms on a busy one. | Yes, on a quiet machine |

## Not verified

- Instances, hidden faces and sections: the trial picks in one definition at a time.
- A model with many definitions, or one of the size of a house with its furniture.
- Memory in Firefox and WebKit, and any engine on a phone.
- STEP output, files and autosave from a worker.
- What the wider rule for approximate picks costs. The trial checks every sampled edge and surface for it.
- Spheres, tori and ruled surfaces. They count as sampled.

## Running the scripts

They need the files of commit `0f3a50d`: the application has since moved to `src/`.
So run them in a checkout of that commit, with this folder copied into it, and with the browsers of Playwright.

```sh
git worktree add ../plumbline-trial 0f3a50d
cp -r docs/reviews/2027-01-read-model-spike ../plumbline-trial/docs/reviews/
cd ../plumbline-trial
npm ci
```

```sh
cd docs/reviews/2027-01-read-model-spike/evidence
node coverage.mjs
node agreement.mjs 1000 1
node patching.mjs 100
node patching.mjs 60 5001
node worker/bundle.mjs
node worker/run.mjs chromium check
node worker/run.mjs chromium costs
node worker/run.mjs chromium start
node worker/run.mjs chromium memory
```

`firefox` and `webkit` take the place of `chromium`, except for `memory`.
Firefox opens a window, so a computer without a screen needs `xvfb-run`.
Playwright sometimes does not report that Firefox opened a page, even an empty one. The trial then opens another and says so.
Some scripts find places in `app.js` by their text, and stop with a message when that text has changed.

| File | Holds |
| --- | --- |
| `read-model.mjs` | The records, the patch and the comparison |
| `pick.mjs` | Picking and snapping without the kernel |
| `shapes.mjs` | The shapes, the placements and the large models |
| `coverage.mjs`, `agreement.mjs`, `patching.mjs` | The first three tests |
| `worker/` | The fourth test and the costs |
| `results/` | What the runs printed. The costs, except for the starts, and the memory ran on `1252d7d`, from which `0f3a50d` differs in the format of `app.js` only, and before the comparison had its tolerance. The rest ran on `0f3a50d`. |
