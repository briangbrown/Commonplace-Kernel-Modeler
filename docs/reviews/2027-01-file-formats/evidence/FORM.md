# The form of a Plumbline file

A writer chooses only how well it packs and whether it adds display parts. A reader refuses everything that a writer would not have written.
"Record" means data as JSON has it: maps, lists, text, finite numbers, true, false, null. −0 and 0 differ. Maps and lists lie at most 32 deep in each other, the record itself counted.

## 1. Archive

A ZIP archive without comments, extra fields, encryption, data descriptors or 64-bit fields. Numbers are little endian.

- Local header: signature, version 20, flags `0x0800`, method 0 or 8, time 0, date `0x0021`, CRC-32, packed size, size, length of the name, 0, name. Then the packed bytes. Method 8 is raw deflate, used where it makes an entry smaller, but not for `mimetype` and the thumbnail.
- The directory follows the last entry. It repeats each header in the same order, with version 20 as its maker, the offset, and zeros for all other fields. Then the end record. Nothing stands before, between or after.
- A name has 1 to 200 characters: parts of letters, digits, `.`, `_`, `-`, joined by `/`. No part is empty, `.`, `..` or `__proto__`. No name stands twice.

| Order | Entry | Content |
| --- | --- | --- |
| 1 | `mimetype` | `application/vnd.plumbline+zip` |
| 2 | `manifest.json` | See below |
| 3 | `thumbnail.png` | Optional |
| 4 | `document` | The document record of D010. Each definition in it also has `sha256`, the SHA-256 (hexadecimal) of its content |
| 5 | `content/<version label>` | `{ kernelFormat, mesh, faces, edges }` of a definition, once for each label |
|   | `display/<version label>` | Optional, right after its content. Section 4 |
| 6 | `assets/<SHA-256>` | Bytes whose hash is a text in the document record |
| 7 | others | As the manifest lists them |

A writer keeps this order. Contents come by how often they are shown, counted from the root, for each byte of content and display part before packing; equal ones by label. A reader takes any order after the first entry.

The manifest is JSON with `entries`, `ext`, `format` ("plumbline"), `generator`, `requires` (`kernel`, `read`, `write`) and `schema`. Names are sorted by code unit, there are no spaces, and each member of the manifest, and of a list or map in it, has a line of its own. `entries` lists the document record, the thumbnail and the others, each with `path`, `role`, `sha256`, and others possibly with more members. The thumbnail has `derived: true` and `type: "image/png"`. A file with an entry that nothing names is refused, and one that lacks a named entry. A missing asset gives a notice.

## 2. CBOR

`document`, `content/…` and `display/…` are each one CBOR item (RFC 8949) in the deterministic form of its section 4.2.1: definite lengths, the shortest head, the names of a map in the bytewise order of their encoding.
Only maps with text names, lists, text, byte strings, numbers, true, false and null occur, and no tag. The name `__proto__` is refused. Text is well-formed UTF-8.
A whole number from −(2^53 − 1) to 2^53 − 1 is an integer. Any other number, and −0, is the shortest float that keeps it.

## 3. Tables

`document` and `content/…` are `[heads, places, counts, column]`. `column` has one row: the record.

**Texts.** Each text in the columns stands once, in the order of first use. Text *i* begins with a head: its place in `heads` is the sum of `places[0…i]`. Heads too stand in the order of first use.

- An *id* is a head of up to 64 letters, digits, `_` or `-` that ends with `_` or `-`, and a count from 0 to 36^10 − 1 in base 36, in lower case. `counts[i]` is the difference to the last count with the same head, or to 0.
- Any other text is its own head, and `counts[i]` is null.

**Columns.** A column has *n* rows, and is a list that starts with its kind. The first kind that fits is taken. Members that are not there are left out; they differ from null.

| Kind | When all rows are | Form |
| --- | --- | --- |
| `t` | text | `["t", places]`: the place of each row's text, as the difference to the row before, or to 0 |
| `v` | of several types, or no text, list or map; also `{}` in all rows, or `[]` in all rows | `["v", rows]`, as they are. Texts in it do not count as used |
| `w` | lists of one length *w* | `["w", w, column]` with *w·n* rows: the first item of every list, then the second of every list, … |
| `l` | lists | `["l", lengths, column]`: all items, list by list |
| `m` | maps whose members are all maps | `["m", lengths, column of names, column of members]`. The names of a map stand in the order of section 2 |
| `s` | maps | `["s", { name: column, … }]`, a column for each name that occurs |

Only in `s`, a column may lack rows: `["g", bits, column]`. Bit *i* mod 8 of byte *i* div 8 says whether row *i* has a value. Unused bits are 0. The inner column has the rows that do.

**Order of use.** Texts are used column by column: in `m`, names before members; in `s`, the columns with more values first, equal ones in the order of their names. For `w` and `l` the values are the items, for other kinds the rows; for `g`, those of the inner column.

**Limits.** Few bytes can claim many rows. So a reader counts the rows of all columns, and the letters of all texts in rows, before it makes them, and refuses a file above its limits (D008).

## 4. Display parts

`[hash, kernel, 1, part]`: the 32 bytes of the SHA-256 of its content, the release of the kernel that drew it, the version of these rules, and a list of 18 lists. A part that does not fit is dropped; the file is still good. "Steps" are differences to the value before, or to 0. Places are those in the tables of `mesh`.

| # | List | Meaning |
| --- | --- | --- |
| 0 | steps | the half-edge of each edge that is drawn. It runs from its twin's `vertex` to its own |
| 1, 2 | steps | which of those are soft, and which are drawn with more than two points |
| 3, 4 | numbers | of each of the latter, the number of points, and the way: 0 stored, 1 computed, 2 computed from end to start |
| 5 | numbers | x, y, z of the points between the ends of edges with way 0, then of points on no edge |
| 6, 7, 8 | numbers | of each pattern, its triangles and its lag (0: 1, 1: 6); then the corners of all patterns, each as the difference to the corner one lag before it in the pattern, or to 0 |
| 9, 10, 11 | steps, numbers | faces that follow a pattern: the face, the pattern, and the way of its normals |
| 12, 13, 14 | steps, numbers | other faces: the face, its vertices, its triangles |
| 15, 16, 17 | steps | of each vertex of those the corner, and its normal as two numbers; the three vertices of each triangle. They start again at 0 in each face |

**Points.** First the vertices, then the points between the ends of the edges of list 2, in the direction of each edge, then the rest of list 5. Point *i* of *c* on a computed edge lies at *t* = *i*/(*c* − 1) on the `curve` of the half-edge or else of its twin: a `bezier-cubic` with its four `controls` at *t*, an `arc` or `ellipse` at the angle `startAngle + t·sweepAngle`. Angle 0 is `refAxis` and 90° is `normal` × `refAxis`, both times `radius`; for an ellipse they are `axisU` and `axisV`. List 3 has at most 2^20 points.

**Corners.** The outline of a face is its `outerLoop`, then its `innerLoops`. From the named half-edge along `next`, each half-edge gives its points between the ends, then its `vertex`. A corner below the length of the outline is a place in it. Otherwise it is that length plus the place of a point. A pattern has at most twice as many triangles as the outline has points.

**Normals.** Way 0: one normal for the face, the sum of the cross products of its triangles in 32-bit floats, made one long. Ways 1 and 2: away from the center of the corner's arc, and towards it. Ways 3 and 4: the same, but at an end of an arc for the middle between it and the point beside it on that arc. An end belongs to the arc that ends there, or else to the one that begins there. Stored normals are octahedral, in steps of 1/32767.

The writer reads back each part and compares it with the kernel's frame: triangles equal in 32-bit floats, normals within 0.0002, points of edges within 1e-9 m. If they differ, it leaves the part out.

## 5. Text twin

One JSON text: `format` ("plumbline-text"), `schema`, `requires`, `generator`, `ext`, `document` (without `sha256`), `contents` by version label, `others` (not the derived ones) with `data` in base64, and `assets` by hash in base64. Names are sorted, each record has one line, and −0 is `-0`. Spaces and order are free for a reader, but no name may stand twice in a map.
