# ADR-0034 A stretch is applied when an object is entered, and a stretched copy of a component then becomes independent

| | |
| --- | --- |
| Status | Superseded by [ADR-0043](0043-a-stretched-copy-is-edited-as-it-looks.md) |
| Date | 2027-01-01 |
| Source | [D010](../designs/D010-document-model.md) decision 7 and open question 1, accepted by the owner's answer "Yes, go straight on" of 1 January 2027 |

## Context

The side grips of the Scale tool stretch a group along one axis.
Only the group's matrix changes, so the geometry inside keeps its old size.
In a 4' cube stretched to 8', a face of 32 ft² reads 16 ft², an 8' edge reads 4', and a circle comes out as an ellipse (BUG-6).
A stretch does not keep right angles: a push on a sloped face would come out skewed, and no correction makes it true.
The kernel can change a whole model: on six small shapes it accepted 22 of 24 scales, stretches and skews, and kept every id.
It refused every mirror.

## Decision

- **D1.** Scaling, stretching or mirroring a component or group changes its matrix, not its geometry.
- **D2.** Geometry is never edited in a stretched frame. Entering a stretched object first applies the stretch to its definition, as one undoable step. Rotation, mirroring and position stay in the matrix.
- **D3.** Objects placed inside take the stretch in their own matrices and points. One that is skewed by this counts as stretched.
- **D4.** If the definition is shared, the entered object first gets one of its own. So a stretched copy of a component becomes independent, and a notice says so.
- **D5.** If undo restores the stretch, the user is taken out of the object.
- **D6.** An evenly scaled or mirrored object is edited as it is. Inside it, sizes read at their scaled value. Explode and Booleans are refused while they would have to mirror geometry.

## Consequences

- Sizes read true inside every object, and what is drawn there has the intended shape.
- After it is entered, a stretched copy no longer follows its component. Only the notice tells the user.
- Entering can be slow: about 2.5 s for 2,400 faces, once.
- The kernel refuses a stretch that moves no vertex. Adding a shift and taking it back worked on one cylinder, and needs a row in the [workaround register](../architecture/kernel-workarounds.md) and a probe ([ADR-0019](0019-take-every-kernel-release.md)).
- If a kernel release stops applying stretches, a stretched object cannot be entered.
- SketchUp keeps a stretched object editable as it is (not verified), so this departs from a habit that Plumbline otherwise follows ([ADR-0010](0010-familiar-interaction-own-identity.md)).
- Not verified: nested or painted models, and large curved ones.

## Rejected alternatives

- **Editing in the stretched frame.** Some sizes and shapes would stay untrue.
- **Applying the stretch at once, each time.** Each stretch would take that long, and copies would leave their component unedited.
- **Opening the unstretched definition, apart from the model.** Offered in the design and not recommended.
- **Applying mirrors too.** No kernel verb does it, and mirrored copies are daily work (FEAT-10).

## In the code

- Never built: D2 to D5. ADR-0043 replaced them first.
- Until then `enterGroup` in `src/app.js` opens a stretched group as it is, as [ADR-0006](0006-root-model-plus-groups-sharing-definitions.md) D4 says, with the errors of BUG-6. A warning until then: not yet built (D001-10).
- D1 holds: `ops.transform` changes the matrix of a group. No tool mirrors, and `tools.scale` takes only factors above 0.
- `bake` already applies a matrix to a copied model, for Explode, Booleans and STEP export. The kernel's refusal stops it when the matrix mirrors.
