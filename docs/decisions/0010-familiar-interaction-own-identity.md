# ADR-0010 Interaction is familiar to SketchUp users, and the identity is Plumbline's own

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-29 |
| Source | Founding brief, 29 December 2026 (held by the owner) |

## Context

Plumbline is for architects who already know SketchUp.
Their habits of hand decide whether a new modeler feels usable.
Another product's branding and artwork are not ours to use.

## Decision

- **D1.** Interaction follows what these users know: draw on faces, push and pull, snap to geometry, type exact sizes, and the same kind of single-key shortcuts.
- **D2.** Tools accept both click-move-click and press-drag-release.
- **D3.** Plumbline has its own name, icons and look. It does not copy SketchUp's branding or artwork.

## Consequences

- A SketchUp user can start drawing without instruction.
- Each departure from habit is felt as a defect. Known ones: holding Ctrl can move instead of copy (UX-7), choosing Orbit drops the step in progress (UX-25), a copy of loose geometry becomes a group (FEAT-6), and Explode unites instead of ungrouping (FEAT-11).
- New users who do not know SketchUp get little help, because the application has none (UX-11).
- Some tool names, such as Push/Pull and Follow Me, are also used by the other product. Owner decision 11 in [D000](../designs/D000-overview.md) asks whether to keep them.

## Rejected alternatives

The brief records no alternatives.
The rule excludes these, and the reasons are inferred.

- **A new way of interacting.** The intended users would have to relearn basic drawing.
- **A look-alike.** The brief forbids copying branding and artwork.

## In the code

- `src/app.js`: `SHORTCUTS` and the key handler; `tools`, with each tool's name, key and hint; `infer` for snapping; `buildInterface` for the toolbar. `index.html`: the template `#icons` for the drawn icons.
- `index.html`: the name and the plumb-bob mark. `app.css`: the color tokens.
- `tests/scenarios/`: `tools.spec.mjs` drives each tool with keys, clicks and typed sizes. No test covers the identity.
