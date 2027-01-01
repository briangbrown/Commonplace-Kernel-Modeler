# ADR-0004 Models are stored in meters with Z up

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-29 |
| Source | Founding brief, 29 December 2026 (held by the owner) |

## Context

Users work in feet and inches, meters or millimeters.
The kernel uses Z up and has no unit of its own, while three.js assumes Y up by default.
Without one rule, every operation, file and export would need to ask which unit and frame it holds.

## Decision

- **D1.** All stored and computed lengths are in meters.
- **D2.** Z is up. X, Y and Z are drawn red, green and blue.
- **D3.** Units are converted only where people type or read a length, and where a format requires another unit.

## Consequences

- Changing the display unit never changes the model.
- STEP needs no conversion, because the kernel's writer declares meters.
- Nothing enforces the rule: the kernel takes plain numbers, and the saved file does not state its length unit (DATA-15).
- Exports offer no choice of unit or scale: STEP is always in meters and STL always in millimeters (IO-15).
- Display positions are single precision, so a model at survey coordinates draws wrongly (FEAT-16).

## Rejected alternatives

The brief records no alternatives.
The rule excludes these, and the reasons are inferred.

- **Store the user's display unit.** Every operation and file would have to carry and check it.
- **Y up, as three.js assumes.** Every point would need turning between the kernel and the display.

## In the code

- `src/app.js`: `FT` and `IN` are in meters; `parseLength` returns meters; `formatLength`, `formatArea` and `formatVolume` convert for display.
- `src/app.js`: `AXES`, `VIEWS` and `camBasis` set the frame; `exportText` multiplies STL points by 1,000.
- `tests/scenarios/`: `units.spec.mjs` checks typed and shown lengths, and `solids.spec.mjs` checks volumes.
