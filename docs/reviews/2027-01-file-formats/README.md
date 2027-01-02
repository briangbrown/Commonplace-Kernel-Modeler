# Which file format Plumbline should have

| | |
| --- | --- |
| Date | 2027-01-02, measured on 1 and 2 January |
| Commit | `9204d8d`, kernel 0.2.2 |
| For | Version 2 of the file format, [D011](../../designs/D011-file-format.md) |
| Status | Frozen when published |

## The question

The owner asked whether JSON is the right base, for a deep look at existing formats before we make our own, and for a debug form or a conversion to one.
A file must return the kernel's records bit for bit, with an id for every face, edge and vertex, and the document record.

## The answer

**JSON lists of records are the wrong base, and no existing format is a better one.**
**Plumbline gets a form of its own, built from two standards: a ZIP archive whose entries are tables in CBOR.**

1. **No format fits.** Each either has no place for the kernel's records and ids, or carries them as data that its own tools cannot read.
2. **Tables make the gain, not the encoding.** A table stores each member of all records as one column, and each id once. Deflated, House takes 37 to 43% of its JSON bytes, and the repository's small models 44% together, but most of them alone 50 to 85%. CBOR alone saves only 3 to 4%.
3. **CBOR is chosen all the same, because it makes the tables exact.** Its standard fixes one way to write each value, so a reader can refuse any other at little cost. It also keeps `-0`, which `JSON.stringify` loses.
4. **Decoding is not faster in Chromium.** No encoding clearly beat JSON at the first open there. In Firefox and WebKit the chosen form did at Building size, by a third. The kernel takes most of the time everywhere.
5. **So a file also carries a small display part** for each definition. It lets the page draw before the kernel has started, and while the file arrives.
6. **People and agents get a text twin:** one JSON text that turns into the same records and back.

How sure: very sure of 1 and 2, sure of 3, 4 and 5.

## How it was studied

Eight studies read specifications and source code, and tried libraries on our models.
A ninth, called check, ran the main claims again, and this page follows it where others disagreed.
A last trial then [built the chosen form](#the-chosen-form-measured).
A name in brackets is the study a number comes from.

| Model | Definitions | Faces | Instances |
| --- | --- | --- | --- |
| House, generated | 200, all different | 20,606 | 2,000 |
| Building, generated | 1,000, all different | 103,394 | 20,000 |
| Saved models of the repository | 25, in 15 files | | |

The computer had four cores and was shared, with Node 22.24 and headless Chromium 159.
Sizes are exact.
Times are medians, and differences under a fifth mean nothing.
Times of two studies cannot be compared.

## The formats

None should be the base.
"Seen" says how we know: **M** measured with our records, **S** read in the specification or source code, **R** only read about, not verified.

| Format | What it is | Why it is not the base | Idea worth taking | Seen |
| --- | --- | --- | --- | --- |
| **Scenes** | | | | |
| [OpenUSD](https://github.com/aousd/specifications-public/blob/83e25aceb11a9340db4778263bda5d5175875f49/core/1.1.0/core_spec.md) 26.11 | Layered scenes, binary or text | Can hold our records, as private attributes. One value of a newer type makes a file unreadable to older programs. No canonical form | The document record alone shows the tree; geometry follows | M |
| [UsdSolid](https://github.com/aousd/OpenUSD-proposals/blob/bd7149209ea6fd23d8621d6393f1c420aea6a50c/proposals/UsdSolid/README.md) | Draft of exact solids for USD | Only NURBS, no stable ids | Export, once stable | S |
| [glTF 2.0, GLB](https://github.com/KhronosGroup/glTF/blob/af88c0b9fedcdbf3357edf47b1155fa0d3a7c1e0/specification/2.0/Specification.adoc) | Meshes for display | Can hold our records, in an extension that another tool dropped. No sheared matrix. One change moves the whole file | Say which features a reader needs | M |
| [glTF 2.1, GLB 3](https://github.com/KhronosGroup/glTF/blob/8f63bfc62dd12d242f7c77944191725e4086785f/specification/2.1/Specification.adoc) | Draft: several chunks, 64-bit lengths | Unfinished, and our records stay unread | None yet | S |
| [KHR_brep](https://github.com/KhronosGroup/glTF/blob/57381bdfe8564b5aa5fe550c2b170266a471684f/extensions/2.0/Khronos/KHR_brep/README.md) | Draft of exact solids for glTF | Only NURBS, no ids | Export, once stable | S |
| [meshopt](https://github.com/KhronosGroup/glTF/blob/af88c0b9fedcdbf3357edf47b1155fa0d3a7c1e0/extensions/2.0/Khronos/KHR_meshopt_compression/README.md) | Compression of meshes | No gain for records that are deflated | None | M |
| [IFC 5](https://github.com/buildingSMART/IFC5-development/blob/1a63082ada967c683cfacee2005f8f749c8e1b79/schema/ifcx.tsp), alpha | JSON layers | Text, no exact solids in schema or examples | Layers, for design options later | S |
| **CAD** | | | | |
| [3DM](https://github.com/mcneel/opennurbs/blob/3f83e25d9f65bae2bf2a476ad73d7161796f2e6c/opennurbs_brep_io.cpp) | Rhino's file | No ids on edges and vertices, no half-edges. The npm package needs `eval` and 1.1 MB | Keep unknown data whole, with its version | M |
| [STEP](https://www.iso.org/standard/63141.html), also [in HDF5](https://www.iso.org/standard/50029.html) | Exchange of exact solids | Numbers local to a file in place of ids | Export only | R |
| [Parasolid XT](https://github.com/41Opty41/xtopen/blob/2a9ddd68bcd7ccb9c35f02f951343fed7d676d6f/docs/FORMAT.md) | One kernel's records | Bound to that kernel | The file describes its records | S |
| ACIS SAT | One kernel's records | Newer versions are not public | None | R |
| JT | Viewing of CAD data | It replaced its own solids by a kernel's | One exact form only: the kernel's | R |
| Open CASCADE BRep | One kernel's shapes | No ids. Its text form changed 64% of coordinates | Text must print every digit | M |
| [FreeCAD FCStd](https://github.com/FreeCAD/FreeCAD/blob/d95be81f18768de0d6573f20e8c8c571cd732362/src/App/Document.cpp) | ZIP of XML and BRep | Bound to Open CASCADE | ZIP | S |
| [DWG](https://github.com/LibreDWG/libredwg/blob/master/include/dwg.h) | AutoCAD's file | Closed | Unknown objects carry a picture of themselves | S |
| SketchUp SKP | SketchUp's file | Closed | None | R |
| [3MF](https://github.com/3MFConsortium/spec_core/blob/997b385e06f3181cf9aae0c578e0b45ccd48ccb2/3MF%20Core%20Specification.md) | ZIP for 3D printing | Triangles | Required and recommended extensions | S |
| [FBX](https://github.com/blender/blender/blob/c35d17966fd05539ba55575f70ab0ab8902bbff1/scripts/addons_core/io_scene_fbx/encode_bin.py) | Animated meshes | Closed, meshes | None | S |
| [Blender](https://github.com/blender/blender/blob/c35d17966fd05539ba55575f70ab0ab8902bbff1/source/blender/blenloader/intern/readfile.cc) | Dump of program memory | Triangles, bound to the program | The file names the oldest reader | S |
| **Buildings** | | | | |
| [IFC 4.3](https://github.com/buildingSMART/IFC4.3.x-development/blob/master/docs/schemas/resource/IfcGeometricModelResource/Entities/IfcAdvancedBrep.md) | Building elements | No ids on faces and edges | Export only | S |
| [ifcJSON](https://github.com/buildingSMART/ifcJSON/blob/6d9b961e343e329f29c007b92f58af2fa8d0bc40/README.md) | IFC as JSON | As IFC; unchanged since 2021 | None | S |
| [CityJSON](https://github.com/cityjson/specs/tree/877ee49e16c82a4bc7ab598926efcb9ba1075374/specs) | City models | Flat faces, rounded numbers | Marked names of extensions | S |
| [dotbim](https://github.com/paireks/dotbim/blob/c5f2c912819a07924e2e9637030bcf8a0779f57c/README.md) | Triangles in JSON | Triangles | One page of documentation | S |
| [Hypar Elements](https://github.com/hypar-io/Elements/blob/340910867f03b1dd0c9e359d2603f53f930ae3e0/README.md) | Building parts in JSON | Flat faces | None | S |
| [Fragments](https://github.com/ThatOpen/engine_fragment/blob/3c404b2980cf043aa9f78d1c16526384a2bac1fa/packages/fragments/flatbuffers/index.fbs) 3.6 | Display data for IFC | 32-bit numbers, outlines only. Releases misread each other's files | Never move a field | M |
| [Speckle](https://github.com/specklesystems/speckle-sharp-sdk/blob/139981b9cd36d416d018ffc1cb3008a5449a13c9/docs/adr/0004-bundle-writers-use-generated-spec-constants-and-fail-loud.md) | Parquet tables, hashed shapes | Meshes, and solids as foreign files | It left small JSON objects for columns | S |
| [iModel](https://github.com/iTwin/imodel-native/blob/4b5e366755d897dab253d85d7662b1a8e57485bc/iModelCore/iModelPlatform/DgnCore/ElementGraphics.fbs) | SQLite database | Needs its native engine | Separate stamps [to read and to write](https://github.com/iTwin/itwinjs-core/blob/c4c778c5741b8ffa08804195281138718842c204/docs/bis/guide/schema-evolution/schema-versioning-and-generations.md) | S |
| [BIM Open Schema](https://github.com/ara3d/bim-open-schema/blob/c369c32021c0930b54cb338253d82fce933846b2/README.md) | ZIP of Parquet | Rounded numbers | Columns in a ZIP | S |
| [VIM, BFAST](https://github.com/vimaec/vim-format/blob/066d14d16759793834af488b45ce8009db4e0cd0/docs/bfast.md) | Named arrays | A container only | None | S |
| [ifc-lite](https://github.com/louistrue/ifc-lite/blob/b22db5876c5c30b479a563f353c6d2b703b7b7b8/packages/cache/SPEC.md) | Cache of columns | No exact solids | Derived data may change freely | S |
| **Made for streaming** | | | | |
| [PMTiles](https://github.com/protomaps/PMTiles/blob/fb83b768c4f5e42c1c4f083cbee7157a8ad4918a/spec/v3/spec.md) | Map tiles | Written once | Keep the index small and first | S |
| Cloud-optimized GeoTIFF | Pictures, coarse first | Pictures | Promise an order, demand none | R |
| [COPC](https://github.com/copcio/copcio.github.io/blob/413978db8611af34fb2d7ad604b828b5bb6547e7/copc-specification-1.0.pdf) | Point clouds | Points | The same | S |
| [FlatGeobuf](https://github.com/flatgeobuf/flatgeobuf/blob/3f3ddc2b64283c3437347f41826e30906817d4e3/README.md), [FlatCityBuf](https://github.com/cityjson/flatcitybuf/blob/dc7066596c8acd901c785279a96b95d0f860157b/docs/specification.md) | Map and city features | Written once | The same | S |
| [3D Tiles](https://github.com/CesiumGS/3d-tiles/blob/e016c7eff7c252b3eb431306b07d8a2d35810abb/specification/Specification.adoc) | Tree of glTF files | Display only | None | S |
| [I3S, SLPK](https://github.com/Esri/i3s-spec/blob/6cfdef9024ca1abc6c9f3b408ce941abfe287f0e/docs/1.10/slpk_hashtable.cmn.md) | ZIP of scene parts | Display only | Each entry compressed alone | S |
| **Containers** | | | | |
| [EPUB](https://github.com/w3c/epub-specs/blob/main/epub33/core/index.html), [LibreOffice](https://github.com/LibreOffice/core/blob/master/package/source/zippackage/ZipPackage.cxx) | ZIP packages | Other content | `mimetype` first; write a file anew | S |
| [SQLite](https://www.npmjs.com/package/@sqlite.org/sqlite-wasm) | Database in a file | 420 KB in the page. Equal content can give other bytes | None | M |
| HDF5 | Scientific arrays | Not adopted for STEP or IFC | None | R |
| [MCAP](https://github.com/foxglove/mcap/blob/main/website/docs/spec/index.md) | Recorded messages | Needs its own tools to look inside | None | S |
| [Zarr 3](https://github.com/zarr-developers/zarr-specs/blob/main/docs/v3/codecs/sharding-indexed/index.rst) | Chunks of arrays by key | Arrays only | The same entries in a file, a database or a web folder | S |
| [Git packs](https://github.com/git/git/blob/master/Documentation/gitformat-pack.adoc) | Objects by hash | Needs a second file as its index | Name content by its hash | S |
| [PNG](https://github.com/w3c/png/blob/main/index.html), RIFF | Chunks | No common tool shows our chunks | Mark what may be ignored | S; RIFF R |
| Figma | ZIP with binary inside | Not published | The same choice as ours | R |
| [Yjs](https://www.npmjs.com/package/yjs), [Automerge](https://www.npmjs.com/package/@automerge/automerge), [Loro](https://www.npmjs.com/package/loro-crdt) | Data for editing together | Larger than deflated JSON; two keep erased text | None for the file | M |

## The encodings

All rows hold the definitions of House, deflated one by one (encodings; own columns: columnar).

| Encoding | Lists of records, MB | Tables, MB | Verdict |
| --- | --- | --- | --- |
| JSON | 3.11 | 1.13 | Second choice: loses `-0` |
| [CBOR](https://www.rfc-editor.org/rfc/rfc8949.html), RFC 8949 | 2.99 | 1.14 | **Chosen.** Of two libraries, cbor2 wrote the same bytes as our last trial, and cborg all but those with `-0` |
| [MessagePack](https://github.com/msgpack/msgpack/blob/master/spec.md) | 3.05 | 1.20 | No rule for equal bytes |
| [Protocol Buffers](https://github.com/protocolbuffers/protocolbuffers.github.io/blob/main/content/programming-guides/serialization-not-canonical.md) | 2.73 | 1.15 | "Not (and cannot be) canonical", says its own page |
| [FlatBuffers](https://github.com/google/flatbuffers/blob/master/docs/source/evolution.md) | 4.16 | 1.63 | No check of foreign files in JavaScript |
| [Cap'n Proto](https://github.com/capnproto/capnproto/blob/v2/doc/encoding.md) | 4.07 | 1.55 | Its JavaScript calls itself "alpha-quality" |
| [Arrow](https://github.com/apache/arrow/blob/main/docs/source/format/Columnar.rst) | 3.79 | 1.68 | Unfair to it: meant for a few large tables |
| [Ion](https://github.com/amazon-ion/ion-docs/blob/gh-pages/index.md) 1.0 | 3.02 | 1.29 | Larger, and its library rests |
| Our own columns | | 0.89 | Larger on realistic ids, and nobody else reads it |

Apache Fory, avsc and apache-arrow contain code that makes code, which the page's policy forbids.

## Sizes

An id begins with the name of the session that made it.
The generated models had one session, and real ones have many, so check gave House's definitions ids of five and twenty.
These sizes were measured again for this page, except Building's.

| Deflated, MB | JSON | JSON tables | CBOR tables | Own columns |
| --- | --- | --- | --- | --- |
| House, one session | 3.11 | 1.13 | 1.14 | 0.89 |
| House, five | 3.15 | 1.18 | 1.18 | 1.33 |
| House, twenty | 3.14 | 1.22 | 1.22 | 1.37 |
| Building, one (encodings, columnar) | 15.69 | 6.00 | 6.05 | 4.58 |
| Saved models | 0.083 | 0.038 | 0.037 | 0.036 |

- With ids mixed one by one, the worst case tried, CBOR tables take 1.35 MB for five sessions and 1.47 MB for twenty: 41 and 43% of JSON.
- The smallest saved model did not shrink.
- The document record adds 155 KB to House as JSON and 100 KB as CBOR tables, to Building 1,482 and 851 KB (encodings).
- Shorter ids, a session's name and a count, cut Building's from 822 to 448 KB in our own columns (check).

## Times

First open and first save of House in a new Chromium, without hashing and without the kernel, median of 9, in ms (check):

| | Open, one session | Open, five | Save, one | Save, five |
| --- | --- | --- | --- | --- |
| JSON | 158 | 196 | 440 | 535 |
| JSON tables | 172 | 247 | 388 | 643 |
| CBOR tables | 199 | 276 | 351 | 410 |
| Own columns | 155 | 242 | 387 | 656 |

CBOR tables open slowest and save fastest.

## The kernel and the first picture

Time of the working thread in Chromium, in ms, median of 5 for House and 3 for Building (kernel):

| | House | Building |
| --- | --- | --- |
| Inflate, hash and parse JSON | 245 | 1,152 |
| `loadModel` | 547 | 2,237 |
| `validate` | 1,627 | 7,460 |
| First drawing | 1,642 | 8,545 |

- **Display part.** It names triangles by places of vertices in the records, and took 284 KB for House, in the chosen form 109 KB. All triangles and edges were in memory after 0.56 s, and by way of the kernel after 3.8 s (gltf; Chromium, local server, median of 5, without hash and document record).
- **Its limits.** A spline slab needs 1.1 KB for display and 0.9 KB for its records (check).
- **Checked once.** `validate` gave the same answer for the same records in 120 definitions, so a device may remember it (kernel).

## Order and saving

- **Order.** With those entries first that show most for their bytes, 50 definitions of House arrived after 1.1 s, not 2.0 s (containers; JSON entries, 5 Mbit/s).
- **No ranges.** The hosting service [answers a request for part of a file with all of it](https://github.com/cloudflare/cloudflare-docs/blob/210b0049bf37704aa47e8f3b156f1bc121e2e11c/src/content/docs/pages/configuration/serving-pages.mdx), and [takes files up to 25 MiB](https://github.com/cloudflare/cloudflare-docs/blob/210b0049bf37704aa47e8f3b156f1bc121e2e11c/src/content/docs/pages/platform/limits.mdx). The live service was not tested.
- **No appending.** A page [writes a copy](https://github.com/whatwg/fs/blob/main/index.bs) of a file the user picked, and Chromium then [hashes all of it](https://github.com/chromium/chromium/blob/main/content/browser/file_system_access/file_system_access_safe_move_helper.cc) (both read, not timed). An appended file also keeps erased work, and with its entries ready, House was written anew in 50 ms, in the browser's private storage (containers).
- **Compression.** `deflate-raw` is the only dense codec that [all browsers offer](https://github.com/mdn/browser-compat-data/blob/main/api/CompressionStream.json).

## Mistakes of others that we avoid

1. **Fields by position.** Fragments 3.2 removed two fields from the middle. It then read older files as rubbish, without an error. [Later releases refuse them](https://github.com/ThatOpen/engine_fragment/blob/3c404b2980cf043aa9f78d1c16526384a2bac1fa/packages/fragments/src/FragmentsModels/src/virtual-model/legacy-layout.ts).
2. **Unknown data dropped on saving.** An older Fragments and a glTF tool did this.
3. **Lengths of 32 bits.** 3DM, FBX and Blender each had to break their format.
4. **Extra data that cannot tell that it is out of date.** openNURBS calls its own assumption ["silly"](https://github.com/mcneel/opennurbs/blob/3f83e25d9f65bae2bf2a476ad73d7161796f2e6c/opennurbs_userdata.h). Our display part names the hash of its records.
5. **Text and code that disagree.** USD's specification gives other widths for compressed blocks than [its code](https://github.com/PixarAnimationStudios/OpenUSD/blob/c90657089762f2031ee24a0f253b545c18c53840/pxr/base/tf/fastCompression.cpp). Ours needs test files and a reader written from its text alone.
6. **Saving into the old file.** USD's code first overwrites the old index, so a crash could destroy the file (read, not tried).

## Where our first results were wrong

- **The kernel looked fast,** because every definition held the same boxes and its caches answered. `validate` of House took 0.4 s then, and 1.6 s with different definitions (kernel).
- **Our own columns looked smallest,** because all ids came from one session.
- **CBOR looked faster than JSON.** Both went through `Blob` and `Response`, a path that is 2 to 10 times slower in Chromium and costs the longer JSON more (columnar, check).
- **The display part looked exact.** On the saved model `gable-with-round-cut` it turned a full circle around and was off by 0.91 m. The chosen form stores the direction, and its writer compares each part with the kernel's drawing.
- **The trials were too trusting.** They accepted two spellings of one table, and 68 bytes became 20 million rows and 1.3 GB (check). A reader needs limits and must refuse a second spelling.
- **Two comparisons were unfair.** 3DM was counted with our records as uncompressed text. Protocol Buffers lost an unknown member because of how we called it: another call refuses it.

## The chosen form, measured

The last trial built a writer and a reader in JavaScript, and a second reader in Python from [the form's exact rules](evidence/FORM.md).
It ran in Node, Chromium 159, Firefox 155 and WebKit 26.6.
House and Building here have the ids of several sessions.
The 31 saved files are the repository's 15 models and 16 test files of version 1.

### Exactness

- **Values.** 37 files with 2,489 contents came back with every value the same, through the file and through the text twin. All their display parts equaled the kernel's drawing.
- **Browsers.** Six models gave the same records, hashes and text in all three.
- **Python.** It read the same 524 records. One author wrote both readers, so this is no independent proof.
- **Whole files differ.** Firefox and WebKit compress up to 1.5% differently, so hashes cover entries before compression.

### Refusals

| Tried | Result |
| --- | --- |
| A file of 2,097 bytes, cut at every place, or with one byte put in, taken out or doubled (6,293 cases) | All refused |
| The same file with one byte changed (10,127 cases) | 10,122 refused. The other 5 changed unused bits |
| 69 files and 54 entries that each break one rule | All refused |
| About 407,000 changed entries | 320,829 refused. The others are the one spelling of another record |
| 60,000 changed display parts | 48,397 dropped. The others stay inside their tables |

- **One spelling.** No second one was found. The rules that refuse one cost 18 of 127 ms for House in Node. Reading it and writing it again to compare took 325 ms, and 546 ms with JSON tables.
- **Memory.** Few bytes can ask for much, so a reader counts rows and their letters against a limit first. Of ten files made to ask for much, the worst took 1.3 GB. Those files, and four of the 54 entries, are kept back.

### Size of a file

| KB, compressed | House | Building | 31 saved files |
| --- | ---: | ---: | ---: |
| Today's design | 3,376 | 17,130 | 187 |
| **Chosen form** | 1,369 | 6,901 | 140 |
| The same without display parts | 1,235 | 6,220 | 117 |
| Display parts | 109 | 557 | 13.8 |
| The document record | 61 | 519 | 13.9 |
| Records as tables in CBOR | 1,135 | 5,991 | 88.1 |
| The same tables in JSON | 1,172 | 6,228 | 92.5 |

The tables bring the gain. CBOR saves 3 to 4% of House and Building, and in the earlier trial of other tables it saved nothing.
With the ids of one session, Building's document record takes 872 KB.
As one JSON text House has 28 MB and Building 143, or 26 and 135 with the ids of one session.

### Time in three browsers

New browser, median of 5 to 9, in ms, House and then Building.
The four cores were not quite quiet: the spread is about 15%, for Building in Firefox 30%.

| | Chromium | Firefox | WebKit |
| --- | ---: | ---: | ---: |
| First definition can be drawn | 89, 381 | 127, 627 | 122, 380 |
| Everything can be drawn | 350, 1,663 | 501, 2,857 | 421, 1,544 |
| Records alone | 204, 936 | 333, 1,732 | 277, 925 |
| Records alone, today's design | 175, 894 | 379, 2,575 | 301, 1,350 |
| Save everything, without display parts | 396, 1,898 | 647, 5,403 | 395, 1,777 |
| Save one changed definition of 2,400 faces | 34, 116 | 47, 138 | 47, 132 |

- **The kernel** in Chromium started, loaded and validated House in 2.2 s and Building in 10.4 s. Its first drawing took 1.5 and 8.0 s more, and making display parts from it 365 and 1,729 ms. For House the first three took 3.5 s in Firefox and 4.1 s in WebKit, and the display parts 494 and 689 ms.
- **A line of 5 Mbit/s.** In Chromium House's first definition showed after 0.34 s and everything after 2.28 s, Building's after 1.14 and 10.95 s. The bytes of today's design alone need 5.5 and 27.5 s (computed).
- **Memory.** With Building ready to draw, the page's process had taken 404 MB in Chromium, 505 in Firefox and 805 in WebKit.

### What the trial changed

- **Texts** are numbered column by column, and the column with the most values goes first. House's contents, with the ids of one session, fell from 1,353 to 944 KB.
- **Lists** of equal length are turned: every x, then every y, then every z. Bits mark the rows that lack a member.
- **Display parts** name corners by their place in the face's outline, and faces share patterns of triangles: 91 KB in place of 284, before headers.
- **The manifest** does not list display parts, whose names would stand in front of the first picture.

D011 decides where it differs, and that was not tried: one hash named `document`, assets listed in the manifest, unknown entries ignored with a notice.

### What it could not show

All sessions were simulated.
Not tried: reading a damaged file in part, a picked file on disk, a real network, drawing on the graphics card, an edit while the file loads, and the kernel's own save.
Another kernel release may draw differently. Then display parts are dropped, and the first picture waits for the kernel.

## Not known

- Safari itself, a tablet, a phone and a slow laptop. Only the last trial ran in Firefox and WebKit.
- Files with years of editing. Ids of many sessions were simulated.
- Surfaces from STEP files, and models with many splines.
- Times with files the user picked.
- Whether a newer kernel changes every hash when it saves again.
- Parquet, Lance, Vortex, and CAR with DAG-CBOR were not tried. As far as we know, the last is close to our plan.

## Sources

The names in the tables link to what was read.
The links for STEP, SQLite, Yjs, Automerge and Loro only lead to the standard's page or the package.
Also read: [CBOR's text](https://github.com/cbor-wg/CBORbis/blob/master/draft-ietf-cbor-7049bis.md) and [USD's code](https://github.com/PixarAnimationStudios/OpenUSD/blob/c90657089762f2031ee24a0f253b545c18c53840/pxr/usd/sdf/crateFile.cpp).

## Scripts

| In [`evidence/`](evidence/FORM.md) | Shows |
| --- | --- |
| `models.mjs` | Makes the models |
| `check.mjs`, `refuse.mjs`, `rules.mjs` | Exactness, refusals, the cost of one spelling |
| `sizes.mjs`, `times.mjs`, `stream.mjs` | The tables above |
| `FORM.md`, `reader.py` | The form, and its reader in Python |
| `earlier/sessions.mjs`, `earlier/first-open.mjs` | Our own columns, and four encodings in Chromium |

The other files are their parts.
They need Node 22, and a checkout with its packages:

```sh
export PLUMBLINE=/path/to/checkout MODELS=/path/to/empty/folder
node models.mjs shapes mixed
ONLY=shapes,mixed node check.mjs
```

The numbers come from kernel 0.2.2, and 0.2.1 works too.
Sizes of `shapes` and `mixed` move by a few bytes, because the kernel names edits at random.
The scripts of the other studies are not filed.
