# What does not work today

What you may try in Plumbline today that does not do what you expect, and what to do instead.
Each entry links to a page with the cause, and with the work that will end the limit, if any is planned.

| What does not work | What to do instead |
| --- | --- |
| [Deleting a shape can take the wall along, if an arc or a circle is involved](live/arched-shape-on-a-single-face.md) | Undo. Then draw a short line away from the circle, or from a straight side of what has the arc, the shape or the wall. Delete the shape, and delete the line. |
| [A busy tab can close without asking in Safari and Firefox](live/busy-tab-closes-without-asking.md) | Save a file before you close a tab that says it is not saved. |
| [Union, Subtract and Intersect need a solid in both groups](live/combining-needs-solids.md) | Close the open shape first. Double-click its group, then push its flat face into a solid, or draw the face that is missing. |
| [A circle cannot be copied to where it just touches another shape](live/copied-circle-touches-another-shape.md) | Leave a small gap between the two, or let them overlap. In the open, where no face lies under them, circles may touch. Delete the copy of an ellipse once, and push what is left. |
| [An outline closed with an arc makes no face at the corner of a solid](live/curve-at-a-corner-makes-no-face.md) | Draw the outline away from the solid, make it a group with G, and move the group to the corner. |
| [Explode needs a solid in the group and in the model](live/explode-needs-closed-solids.md) | Close the shape in the group first, or double-click the group and edit it from inside. If the model holds only loose faces and lines, make them a group of their own, or erase them. |
| [A face drawn alone can turn over](live/face-alone-turns-over.md) | Go on working: only the side that you see has changed, not the shape, and a solid shows only the fronts of its faces. You can push the face into a solid with the line in place. |
| [Flat PDF holds one group, or only what is in no group](live/flat-pdf-holds-one-group.md) | Select one group, press Flat PDF, and do the same for each other group. |
| [Follow Me takes only a profile that is square to its path, fits around it and has no hole](live/follow-me-needs-a-fitting-profile.md) | Draw the profile square to an edge of the path and beside it, and small enough for the corners and gaps of the path. For a pipe along an open path, follow the outline alone, then draw the hole on the end of the result and follow the same path: that cuts it out. Around a closed path, follow the outline and make the result a group with G, do the same with the hole, then use Subtract. |
| [Follow Me takes only flat paths of straight edges](live/follow-me-needs-a-flat-straight-path.md) | Draw a curve as a run of short straight lines. Follow each flat part of any other path on its own. Draw a side with an almost straight corner as one straight line. |
| [Intersect is refused when two groups do not overlap](live/intersect-needs-an-overlap.md) | Move one group into the other first. |
| [The browser keeps only one model](live/one-model-in-the-browser.md) | Save every model that you want to keep as a file, and work in one tab. |
| [Paint is lost when solids are combined](live/paint-is-lost-when-solids-combine.md) | Combine the solids first, then paint. |
| [Painting one copy of a group paints them all](live/paint-reaches-every-copy.md) | Select the copy and press Make unique before you paint it. |
| [The title inside a PDF keeps only plain English letters](live/pdf-title-loses-letters.md) | Give the file a name that says what it holds. |
| [A shape drawn around a round solid gets no hole for it](live/shape-around-a-round-solid-covers-it.md) | Draw the rectangle first, and the circle on it. Pulling the ground up works either way. |
| [Union and Explode do not join a solid that fills the corner between two others](live/solid-in-a-corner-is-not-joined.md) | Draw the solid there and pull it up with Push/Pull, which joins it. |
| [Some openings are copied as bare faces, and leave a hole when they are deleted](live/some-openings-stay-bare-faces.md) | For a copy, draw the opening again at the new place and push it through. To close one, undo, or push its bottom or a side until the opening is gone. |
| [A STEP file holds no names and no colors](live/step-holds-no-names-or-colors.md) | Send a picture of the painted model beside the file, and name the parts in the other program. |
| [Inside a stretched group, sizes are not shown and some tools do not work](live/stretched-group-shows-no-sizes.md) | Measure with Tape Measure, which is right everywhere. Draw on sloped faces with Line. Draw circles and arcs outside the group. |
| [Undo goes back 48 steps at most](live/undo-reaches-48-steps.md) | Save a file before a long change that you may want to take back. |

Three things are not in this list:

- **Browsers and devices.** [Browsers and devices](browsers-and-devices.md) says where Plumbline was tested, and where it never was.
- **Features that do not exist yet.** They are on the [roadmap](../roadmap.md), for example [guides](../designs/D014-inference-guides.md#work-items), [section planes](../designs/D017-sections.md#work-items) and [groups inside groups](../designs/D016-objects.md#work-items).
- **Other faults.** The [review of December 2026](../reviews/2026-12/README.md) describes them. The [first phase of the roadmap](../roadmap.md#phase-0-safe-ground) repaired the most serious ones in release 0.1.0. Others wait for a later phase, for example [a site of several kilometers that is blank after Zoom to fit](../designs/D020-views-scenes.md#work-items).

## Retired

Limits that are gone:

- [A flat face stayed behind when the solid beside it moved](retired/flat-face-comes-loose.md)
- [Follow Me refused most profiles that are not square](retired/follow-me-refuses-most-profiles.md)
- [Joining a solid to walls was refused when it stood on their floor](retired/joining-on-a-floor-is-refused.md)

## For people who change Plumbline

- An entry is one file in the folder `live`, with the five rows of its neighbors. Its title says the limit in one sentence. `npm run update:docs` copies the title and what to do instead into the table above.
- The cause begins with "Kernel." or "Plumbline.". A workaround or a kernel request is linked, not repeated.
- The test asserts the limited behavior, so it fails when the limit moves. The line above the test is a comment, `// Limitation: explode-needs-closed-solids`, with the name of the entry's file.
- `npm run check:docs` fails when an entry names no test, when no test with that title stands below that comment at the left margin, when that test holds a `skip` or a `todo`, or when a test names an entry that is gone. It reads the tests and does not run them.
- When a limit moves, correct its entry. When it is gone, its entry moves to a folder `retired`, and its test then shows that the limit is gone. Link the retired entry by hand below a heading "Retired" on this page.
