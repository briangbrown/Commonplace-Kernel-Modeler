# D013 Units and typed input

| | |
| --- | --- |
| Status | Proposed |
| Area | Modeling |
| Phase | 0 to 3 |
| Depends on | D001, D002, D003, D004, D009, D010, D011 |
| Addresses | 2026-12 review: A11Y-2, UX-5, A11Y-15, BUG-13, FEAT-13, UX-14, DATA-15, A11Y-3, A11Y-6, A11Y-8, API-16, BUG-18, UX-3, UX-12, UX-13 |
| Tracking issue | [#18](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/18) |

## Summary

One grammar reads every typed length, pair of sizes, point, angle, factor and count, and one formatter prints every measurement.
Text with two possible meanings is refused with an example.
Units and precision belong to the document and change by undoable command; the decimal mark belongs to the person.
The measurements box becomes a real text field that shows, before Enter, how it understood the text.
Every sized tool takes a typed value while a shape is drawn, and all but Line also right after.

## Problem

- **Everyday notation is refused.** `12'-6"`, `12 ft 6 in`, curly quotes and `3m 20cm` fail, and the message does not blame the format (UX-5, BUG-13).
- **Wrong sizes are drawn silently.** In Rectangle, set to meters, `2,4;3,5` drew 2 by 4 m and `1,5m` drew 1 by 5 m (A11Y-2, FEAT-13). In a metric model `1/2` is read as inches (BUG-13).
- **Units have three homes.** A preference, the file and the autosave hold them, and a change cannot be undone (DATA-15).
- **One start for everybody:** feet and inches, a decimal point (A11Y-15).
- **Few tools take corrections.** Once the shape exists, Rectangle, Circle, Arc, Offset and Scale refuse a value (UX-14).
- **The box is not a field.** The page collects keys one by one, so Delete erases geometry (BUG-18) and dead keys, used for accents, are lost (A11Y-6).

## Goals

1. Every form in the tables of UX-5 and BUG-13 is read as written, or refused with a reason and an example.
2. No text with two readings draws anything.
3. Every printed length reads back to the same text.
4. Units and precision change only by undoable command, and travel in the file.
5. Every sized tool takes a typed value during its last step and, except Line, right after it.

## Non-goals

- The on-screen keypad: [D023](D023-touch-pen-trackpad.md). Editable values in the info panel: [D022](D022-interface-shell.md). Numbers inside sentences: [D025](D025-accessibility-i18n.md). The settings' shape: [D010](D010-document-model.md).
- Settings for area and angle (FEAT-13): areas follow the length unit, and angles stay in degrees.
- A unit stamp inside the file (DATA-15): the published schema says that lengths are meters ([D011](D011-file-format.md)).

## Design

### What stays the same

Models are stored in meters ([ADR-0004](../decisions/0004-meters-and-z-up.md)).
The pointer gives the direction and the typed value the size; a minus sign reverses it.

### The grammar

**Decision: a text is read against the kinds the active tool accepts, and it has exactly one reading or is refused.**

| Kind | Examples | Used by |
| --- | --- | --- |
| Length | `12'-6 1/2"`, `6 1/2`, `12 ft 6 in`, `5'3`, `2.4m`, `3m 20cm` | Line, Circle, Arc, Push/Pull, Offset, Move, Scale |
| Pair | `8,10`, `8;10`, `8'x10'`. One size may be left to the pointer: `,10` | Rectangle |
| Point | `[3,0,2]` from the origin, `<3,0,2>` from the last point | Any step that asks for a point |
| Angle | `22.5`, `22.5°`, or a slope as rise and run: `6:12` | Rotate |
| Factor | `1.5` | Scale |
| Count | `5x`, `x5`, `5*`, `*5` repeat. `/5`, `5/` divide. 1 to 500, as today | Move and Rotate, after a copy |

1. **Bare numbers** take the document's unit, and any unit can be typed in any document. A bare fraction does so only in feet or inches; elsewhere it needs a mark, as in `1/2"`.
2. **A dash or plus joins feet to inches.** `12'-6"` is 12 feet 6 inches. `12-6` is refused.
3. **Metric units chain** from large to small: `3m 20cm`. `3m20` is refused.
4. **In a pair or point, all sizes carry a unit or none does**, except zero. `1,5m`, `8x10'` and `8',10` are refused.
5. **Possible thousands are refused.** `1,200` as one length is refused where the decimal mark is a point, `1.200` where it is a comma.
6. **Typographic marks count as plain ones:** curly quotes, primes, `''`, `½`, `×`, long dashes, non-breaking spaces and, from D025-4, the digits of other scripts.
7. **Limits.** A text holds at most 64 characters. A length over 10 km is refused, because the display's numbers are about 1 mm apart there. A shape's size must be above zero.

**Decision: the number format, a device preference, is *point* or *comma*: the mark that is decimal.**

| Typed in Rectangle | Point format | Comma format |
| --- | --- | --- |
| `8,10` | 8 and 10 | 8.1, one size |
| `8;10` or `8x10` | 8 and 10 | 8 and 10 |
| `2,4;3,5` | 2.4 and 3.5 | 2.4 and 3.5 |
| `20',14'` | 20' and 14' | 20' and 14' |
| `1,5m` | Refused | 1.5 m, one size |
| `3,5,2` | Refused | Refused |

- A semicolon or `x` always separates sizes, and every comma beside it is a decimal mark. So is a comma where the tool takes one value, and a point in either format, subject to rule 5.
- In the comma format, a comma that is not between two digits still separates, as in `20',14'`. But `,10` has two readings and is refused: type `;10`. A point is typed `[3;0;2]`.

**The promise: under the same settings, an accepted text never changes its meaning. A refused text may gain one.**

Measured ([measurements](../reviews/2026-12/measurements.md)): none of the 40,384 generated texts that today's and the new parser both accept changed size.
The new one refuses 8,405 that today's accepts.
No text counted as two kinds for one tool, and all 168,000 printed lengths read back.

**In Phase 0** (D013-1) lengths, pairs, angles and factors follow these rules, in the point format for everyone.
But if the browser language writes decimal commas, `8,10`, `,10` or `1.200,50` in Rectangle is refused: "Type 8;10 for two sizes, or 8.10 for one."

### Refusals

**Decision: a refused text stays in the marked box, and the message says why, with an example for this tool, unit and format.**

In Phase 0 a comma also starts a value, Escape clears a refused text, and messages are plain strings; D009-2 moves them into the [catalog](D009-errors-recovery.md) under these codes.

### The units module

**Decision: `base/units` holds the only conversions between meters and what people read, and it takes its settings as arguments.**

```ts
// base/units: runs anywhere; keeps no state and reads no page. Lengths in meters, angles in radians.
type LengthUnit = "ftin" | "in" | "ft" | "m" | "cm" | "mm"
interface NumberFormat { decimal: "." | "," }
interface UnitContext {
  settings: Pick<Settings, "units.length" | "units.precision">    // D010
  numbers: NumberFormat
}
type ValueKind = "length" | "pair" | "point" | "angle" | "factor" | "count"
// D015-5 adds "whole": the sides of a polygon, the parts of a divided edge.
type Typed =
  | { kind: "length"; meters: number }
  | { kind: "pair"; meters: [number | null, number | null] }      // null: left out, so the pointer's size stays
  | { kind: "point"; from: "origin" | "last"; meters: [number, number, number] }
  | { kind: "angle"; radians: number }
  | { kind: "factor"; factor: number }
  | { kind: "count"; count: number; mode: "repeat" | "divide" }
interface Quantity { kind: "length" | "area" | "volume" | "angle"; value: number }   // m, m², m³, radians

// Refusal codes: value.format, value.ambiguous, value.needs-unit, value.too-many, value.too-large,
// value.not-positive; and, from the box, value.nothing-to-size.
function parseValue(text: string, accepts: ValueKind[], context: UnitContext): Result<Typed>
function formatQuantity(quantity: Quantity, context: UnitContext): string
// D019-3 and D019-4 add options: without the unit, without `~`, an angle as a slope.
function defaultsFor(locale: string): { settings: UnitContext["settings"]; numbers: NumberFormat; paper: "us" | "a" }
```

They replace `parseLength`, `formatLength`, `formatArea` and `formatVolume`, and D009's catalog calls the formatter, so D013-2 precedes D009-1.
Every core query reports SI values, where `stats()` reports cubic feet today (API-16).

### Units and precision

**Decision: units and precision are document settings with no personal override, and precision is one number from 0 to 6 that is valid in every unit.**

| `units.length` | Bare number | Precision *n* means | Default | Example |
| --- | --- | --- | --- | --- |
| `ftin` | Inches | 1/2ⁿ inch | 4 | `6' 3 1/2"` |
| `in` | Inches | 1/2ⁿ inch | 4 | `75 1/2"` |
| `ft` | Feet | *n* decimals | 2 | `6.25 ft` |
| `m` | Meters | *n* decimals | 3 | `2.400 m` |
| `cm` | Centimeters | *n* decimals | 1 | `240 cm` |
| `mm` | Millimeters | *n* decimals | 1 | `2400 mm` |

- **Changing units** is one transaction of two `setSetting` commands ([D004](D004-command-model.md)): the unit and its default precision.
- **Open** brings the document's units inside its undo step (D004-8), until D012-3.
- **New documents** start with the units last chosen, a device preference.
- **Trailing zeros** show only in meters and feet.
- **Rounded values** carry `~` when a length is off by more than a micrometer, or another value by more than a thousandth of its last digit: 1/64" reads `~0"` at the default precision. The parser ignores the mark.
- **Areas and volumes** are in ft² and ft³ or m² and m³. They and angles keep today's decimals.
- **Version 1 files** hold only `ftin`, `m` or `mm`, and no precision. Other units and precision are offered once Save writes version 2 (D011-8).

### Defaults by locale

**Decision: the browser's language sets the first defaults, and one notice offers a change.**

| Default | United States | Elsewhere |
| --- | --- | --- |
| Units ([ADR-0017](../decisions/0017-units-follow-the-region.md)) | Feet and inches | Meters |
| Number format | Point | The locale's decimal mark, from `Intl.NumberFormat` |
| Paper, for [D021](D021-drawings-output.md) | US sizes | A sizes; US sizes in Canada and Mexico |

At first start, the notice bar names the units in use and offers the others.
The number format is set beside the units, later in D022.
Assumption: the paper regions.

### The measurements box

**Decision: the box is a native text input, and while it has focus every editing key belongs to it.**

| Event | Result |
| --- | --- |
| A character that can start a value, in a tool that takes one | The box takes the focus and the character |
| Any key in the box | Edits the text, if a value can contain it. Only Ctrl or Command keys that do not edit text, such as Save, act elsewhere (D022) |
| Each change | A read-back beside the box shows the value as understood, such as `2.400 m × 3.500 m`, or why it cannot be read |
| Enter | Applies the value and returns the focus to the model, unless it is refused |
| Escape | Clears the text and returns the focus. A second Escape reaches the tool |
| A click in the model, a tool change, undo, New or Open | Clears the text |

Dead keys and touch keyboards then work (A11Y-6, UX-3, A11Y-3).

The active tool tells the box what it wants, and [D015](D015-modeling-tools.md)'s tool contract carries this shape:

```ts
interface Measure {
  label: string                            // text code: "Length", "Radius"
  accepts: ValueKind[]                     // empty: digits do nothing
  shown: Quantity[]                        // the live measurement
  sizes: "step" | { replaces: Id }         // what Enter would size: the step in progress or a finished transaction
  apply(value: Typed): Promise<Result<unknown>>    // issues the command
}
```

The tool converts a typed length, measured as the user sees it, to the definition's frame.

### Typed corrections

**Decision: after a tool commits, a typed value resizes that shape, until the next step, another commit, undo, redo, or a change of tool, group or document.**

The tool runs the new size with `replaces` and the transaction's id (D004), so one undo step remains and corrections can repeat.
D004-6 replaces D001-6's transaction memory; this design adds the missing tools.

| Tool | Kept from the drawn shape | The value sets |
| --- | --- | --- |
| Rectangle | First corner, plane, directions | Both sizes, or one |
| Circle | Center, plane | Radius |
| Arc | Both ends, side | Bulge |
| Offset, Push/Pull | Face, direction | Distance |
| Move, Rotate | Target, direction or axis | Distance or angle; after a copy also a count |
| Scale | Grip, opposite side | Factor, or the length to reach, always with a unit |
| Line | None | The next segment, as today |

- A count replaces the copy with one transaction that copies and repeats.
- With a corner grip, a target length sets the longest side, which the read-back names.
- A finished line chain is not corrected: that would open the face it closed.

### Typed points

**Decision: any step that asks for a point accepts typed coordinates, the first point included (A11Y-8).**

Coordinates follow the drawing axes of [D014](D014-inference-guides.md), and until then the axes of the edit context.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | Where the comma is the decimal mark, sizes are separated by `;` or `x`. Narrows the founding brief (owner decision 9). | No parser can tell the two meanings apart (A11Y-2). | The comma always separates. |
| 2 | Two readings mean a refusal. | A wrong size costs more than retyping. | The likelier reading, shown. |
| 3 | Units and precision belong to the document, with no personal override, pending open question 3. | One document reads the same to everyone (D000 rule 8). | A display unit per person (A11Y-15): a bare number would differ by reader. |
| 4 | Precision is one number, 0 to 6, for every unit. | The two settings cannot contradict each other. | A step in meters. A key per unit. |
| 5 | Rounded values carry `~`. | They look exact today (BUG-13). | More digits. |
| 6 | No arithmetic. | `10'-6"` means 10 feet 6 inches. | Expressions such as `2+3` (FEAT-13). |
| 7 | Digits are never grouped. | `1,200` could be a pair, a decimal or a thousand. | Grouping by locale (A11Y-15). |
| 8 | A native input takes the keys. | The browser supplies editing, paste and composition. | Collecting keys on the page, as today. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | Values for `units.length` and `units.precision`. A later unit is a schema change (D011). The number format is never saved. |
| Performance | None: one reading took about 2 microseconds. |
| Security and privacy | Typed text is short and never becomes markup. The browser's language stays on the device. |
| Accessibility | The box has a name, an invalid state and an attached message. Announcements: D025. |
| Help and documentation | Each item updates the README's typing rules. The [glossary](../glossary.md) gains number format, read-back and correction. |
| Tests | One table of texts and results, and generated lengths printed and read back, in Node. |
| Kernel | None: the adapter receives meters and radians (D003). |

## Risks

| Risk | Response |
| --- | --- |
| Not verified: that the first character lands in the box when the focus moves on key-down, in Firefox and Safari. | D005-8's engines test it. The fallback inserts that character by code. |
| In the comma format, `8,10` is meant as two sizes. | The read-back shows one before Enter, and the hint shows `;`. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D013-1 | Accept unambiguous everyday length notation; refuse ambiguous input instead of guessing | 0 | M | D005-1, D001-8 | Each form in the tables of UX-5 and BUG-13 gives its length or a refusal with an example. In Rectangle, `2,4;3,5` draws 2.4 by 3.5 m, and `3,5,2` and `1,5m` draw nothing and stay in the box, as does `8,10` with a German browser language. |
| D013-2 | `base/units`: unit table, `parseValue`, `formatQuantity`; the core reports SI values | 1 | M | D013-1, D002-4 | The table of texts passes in Node, no other module defines a foot or an inch, and the formatter runs without a page. |
| D013-3 | The units menu issues `setSetting`; a preference holds only the defaults for new documents | 1 | S | D013-2, D004-3, D002-10 | Undo takes back a change of units, and opening a file changes no preference. |
| D013-4 | Precision, the units `in`, `ft` and `cm`, and the `~` mark | 2 | M | D013-3, D011-8 | Every unit and precision survives save and open, 1/64" reads `~0"` at 1/16", and generated lengths read back to the same text in each. |
| D013-5 | Defaults by locale, the number-format preference, the first-start notice | 2 | M | D013-3, D009-4 | With a German browser language a new model is in meters, sizes show a decimal comma, and `2,4` in Rectangle is one size; with US English only the notice is new. |
| D013-6 | The measurements box as a text input with read-back. Replaces D001-8's rules for stray digits, Delete and Backspace. | 3 | M | D013-5, D002-10, D005-8 | The cases of BUG-18, UX-12 and UX-13 pass in three engines, a composed apostrophe is accepted, and refused text can be edited. |
| D013-7 | Typed corrections for Rectangle, Circle, Arc, Offset and Scale, counts included; Scale to a length | 3 | M | D013-6, D004-6 | Each row of the corrections table has a passing test that ends with one undo step, and after a change of tool, group or document a typed value alters nothing. |
| D013-8 | Points and slopes | 3 | M | D013-6 | A closed outline is drawn with typed points and no pointer, and `6:12` in Rotate turns 26.565°. |

## Open questions

With D013-1, the owner approved question 1's recommendation on 31 December 2026.

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | May `8,10` stop meaning two sizes for users whose locale writes a decimal comma? | Yes. No. | Yes. Phase 0 refuses it. |
| 2 | Which unit do new metric documents use? | Meters. Millimeters, as in many working drawings. | Meters; the notice offers millimeters. |
| 3 | May a person read another's document in their own units without changing it? | Never. In view-only links. Everywhere. | In view-only links, decided with [D032](D032-sharing-history.md). |
