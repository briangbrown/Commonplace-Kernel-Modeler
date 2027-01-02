# ADR-0037 Plumbline makes models and pictures for now, and printed drawings come later

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | Owner's answers of 1 and 2 January 2027; [D000](../designs/D000-overview.md) owner decision 1 |

## Context

Plumbline gives out a model, as a file or an export, and a picture of the view (D021-1).
It prints one thing, a flat pattern to cut and fold.
The overview asked whether Plumbline should stop at a model and pictures, or also print the scaled drawings that a planning or permit application needs.
It recommended printing them, from Phase 3 on.
The owner answered: "Stop at model and images for now. Printing drawings is future work."
Asked whether dimensions, labels and quantities stay in the plan and only printed drawings move, the owner answered: "Yes."

## Decision

- **D1.** Plumbline gives out models and pictures.
- **D2.** Scaled drawings on paper, sheets, and drawings as PDF, SVG or DXF are later work. They wait in Phase 7.
- **D3.** The flat pattern stays, because it exists and works.
- **D4.** Earlier work keeps the way to drawings open, and builds nothing for them alone.
- **D5.** Dimensions, labels and quantities keep their place in the plan, as parts of the model.

## Consequences

- Until Phase 7, an architect who needs a scaled plan draws it in another program, from an export or a picture.
- Phases 3 and 4 become shorter, and pictures get the care that drawings would have taken.
- Section planes, parallel views and scenes keep their place, because they serve the model on screen and its pictures.

## Rejected alternatives

- **Print drawings from Phase 3 on.** Recommended by the overview, and not chosen for now.

## In the code

- `src/app.js`: `exportPicture` makes the picture, and `exportText` the flat pattern.
- Pictures of any size, style and scale: not yet built (D021-9).
