# ADR-0038 SketchUp, DWG and IFC get a converter each, in a later phase

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | Owner's answer of 1 January 2027; [D000](../designs/D000-overview.md) owner decision 10 |

## Context

Architects receive SketchUp models and DWG drawings, and are asked for IFC files.
No kernel package reads the first two or writes the third (KB-8).
The overview recommended conversion outside Plumbline, to Collada, glTF or DXF, and no IFC output.
The owner answered: "Converters from SketchUp, DWG and to IFC are future work in interoperability.
Writing converters that allow Save As... Or Import functionality should be possible, but each file format will be significant work and should be added to a later phase."

## Decision

- **D1.** Plumbline will read SketchUp and DWG files, and write IFC files.
- **D2.** Each converter is a piece of work of its own, in Phase 7.
- **D3.** A converter is one row in the table of formats and one module behind it ([D028](../designs/D028-interoperability.md)). Import offers every row that can be read, and Save As every row that can be written. Another format can be added in the same way.
- **D4.** Until a converter is there, Import says how to convert such a file in another program.

## Consequences

- The makers of SketchUp and DWG publish no full description of their formats. A reader follows every new version, so its upkeep never ends.
- Some readers on offer have a license that Plumbline cannot take on ([ADR-0015](0015-apache-license-and-sign-off.md)). Each converter begins by settling this.
- A converted file loses something. The loss report says what.
- The formats that D028 already plans for Phases 3 and 4, among them DXF, STEP and glTF, keep their place.

## Rejected alternatives

- **Conversion in other programs for good.** Recommended by the overview. It stays as the way until each converter is there.
- **A conversion service.** The user's work would leave the device ([ADR-0014](0014-work-stays-on-the-device.md)).

## In the code

- Not yet built: the table of formats (D028-1), the three converters (D028-12 to D028-14).
