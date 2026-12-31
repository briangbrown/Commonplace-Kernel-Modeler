# KC: Kernel survey C: guarantees, limits and upstream trajectory

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

Terms: "0.2.0" is the installed kernel. "Upstream source" is its repository at `dccf108` (version 0.2.1-pre.0). "Decision n" is the numbered record under `docs/decisions` there; other upstream documents are named by path. "Script" means a Node 22 script run on small models. KA, KB, DATA, ECO and PERF are companion reports.

## Summary

The kernel promises much about each edit (all or nothing, checked, undoable, ids kept) and firmly promises that newer versions read older files. It promises almost nothing about its API: 1 of 556 exports is public-tier. Release 0.2.0, 25 days after the first, removed or moved a fifth of the exports and replaced the central data model. "Valid" is also narrower than it sounds: Plumbline's Move tool can pass one part of a solid through another, with no warning and a wrong volume. Exact decisions cover flat geometry; curved results can be valid but wrong. Doubly curved modeling and general fillets are outside the kernel's scope by decision. All eight workarounds are still needed. The project is well tested and openly licensed, but depends on one maintainer. An adapter, exact pins, a kernel contract suite and stored files make this manageable.

## Strengths

- **A refused edit costs nothing.** "A refused verb leaves the model, its history and its ids exactly as they were" (decision 300). Plumbline's transactions rest on this.
- **Saved files have crossed every kernel version tried.** One solid (13 faces, one round boss) saved by 0.1.1, 0.1.6, 0.2.0 and the upstream source loads in all four with the same counts and volume and no validation problems.
- **Scale is not a concern on flat geometry.** Box, window cut and Boolean succeed from 1e-5 to 1e6 units, at the origin and 1e6 units away.
- **Limits are published and pinned.** 9 live and 139 retired limitations; a live entry must name its regression test (`docs/limitations/README.md`).
- **Good test discipline.** Seeded fuzzing is the main quality discipline (decision 018), with nightly fuzz, public-model and reference-kernel runs and a speed check on pull requests.
- **Plumbline already pins exactly** (`package.json:14-15`) and loads with `tolerances: 'keep'` (app.js:116), so a file cannot change process-wide tolerances.

## Findings

### KC-1: The validity check misses a solid that passes through itself, and Move can make one

Severity: high · Kind: bug · Verified: yes

Evidence: In the running app, two posts stood on one base with an arm on the first pointing at the second. Moving the arm's end face 4 m with the Move tool (axis lock, typed distance) committed with no message. Volume read 70.00 m³ (true value 69.00), the body reported closed, and `validate` reported 0 problems. A script gives the same on 0.2.0 and the upstream source. Call: app.js:479. `docs/limitations/live/adr-100-*.md`: "Geometric self-intersection with a non-adjacent face is not checked".

Detail: The check covers about forty structural rules. It refuses outlines that cross within one plane, but not a wall passing through another wall. The overlap is counted twice in volume, exports receive the crossed faces, and a later subtract also committed. Push by the same distance resolves the crossing and gives 69.00.

Recommendation: Treat `validate` as structural only, test moved faces against the rest of the body in the adapter, and warn or refuse. Report the case upstream and add an acceptance check that compares volume.

### KC-2: There is no API stability promise, and the largest change was never previewed

Severity: high · Kind: risk · Verified: yes (figures corrected)

Evidence: Decision 306: "early users get no stability promise beyond the release notes until names are promoted". The upstream export list at 0.2.0 has 556 entries across eight packages: 524 experimental, 31 untagged (the agent server), 1 public (a type). From 0.1.0 to 0.1.6 nothing was removed. From 0.1.6 to 0.2.0, 121 of 598 entries (20.2%) left their entry point: 62 are still exported elsewhere, and 51 distinct names disappeared. The 0.2.0 preview contained none of these removals.

Detail: Old names were marked deprecated from 13 December, 15 days before 0.2.0. The central change, a `Model` handle in place of the mesh class, had no overlap: "`Model` arrives in 0.2.0 itself" (`docs/kernel/MIGRATING_0.2.md`). The npm `next` tag still points at 0.2.0-pre.0, older than `latest`. Declarations mostly say "stable-by target: 2027-Q2".

Recommendation: Route every kernel call through one adapter module, and test weekly against a build of upstream `main` rather than relying on `next`. Plan for further breaks before 1.0.

### KC-3: `formatVersion` does not say which kernel wrote a file, and an older kernel drops newer records silently

Severity: medium · Kind: risk · Verified: yes

Evidence: Decision 301: "A new optional key ... is added without a change, and an older kernel reading it ignores the key." 0.2.0 writes three record tables (`carriers`, `carrierOfFace`, `carrierOfHalfEdge`) unknown to 0.1.6, yet both stamp `2026-05-06`. A 0.2.0 file opened and re-saved by 0.1.6 shrinks from 14,602 to 12,178 characters of records, with no refusal.

Detail: A newer kernel reads every older file. The reverse is half guarded: `newer-format` fires only when the date changes. For a web app the reverse case is real: a stale tab, a rollback, or two people on different builds. In the test the counts and volume survived; only the newer records were lost.

Recommendation: Write the kernel version and an app schema version into every Plumbline file. Refuse, or open read-only, a file written by a newer kernel than the running one.

### KC-4: "No wrong answers" holds for flat geometry; curved results can be valid but wrong

Severity: medium · Kind: risk · Verified: yes (documents and counts); user-visible frequency unknown

Evidence: `docs/kernel/HOW_IT_WORKS.md` promises "No wrong answers". Decision 083 D3 says curved decisions "can be wrong near a tangency or where two curved faces nearly coincide ... a valid but wrong one is possible". Upstream's committed record of public test models holds 11 `wrong` steps of 11,811 (9,211 `ok`, 2,020 `unchecked`, 483 `refused`, 86 other). app.js never reads `engine`, `faceted` or `notices`.

Detail: When the exact Boolean refuses, a triangle engine may answer instead, and the result says so (`engine: 'bsp'`, `faceted`). Plumbline drops that, so a round wall could become facets unannounced. Six Booleans of crossing cylinders stayed exact and three near-coincident ones were refused; none came back faceted. The public models are largely imported parts, so their rate does not predict Plumbline's.

Recommendation: Have the adapter surface `engine`, `faceted` and notices, and tell the user when a curved face became facets. Consider `exactOnly: true` with an explicit choice to accept facets.

### KC-5: No supported model size is stated, and the check changes method on large models

Severity: low · Kind: risk · Verified: partly (source read; the change of method was seen in PERF-5)

Evidence: `packages/kernel/src/core/commands/MeshPostconditionGate.ts:443-455`: from 12,500 vertices an edit is checked only where it wrote. `docs/kernel/LOADING.md`: a model too large to check "commits, and its result carries the warning notice `postcondition-skipped`". Decision 122: about 2,167 bytes per flat face after loading, caches capped at 128 MB.

Detail: The narrower check still refuses new violations. An unchecked commit is a fallback for models the kernel cannot track, and no run here produced one, but Plumbline would not notice it. Decision 122 says "a host can set" the cache cap; no such setting is exported in 0.2.0. Edit time (PERF-5) limits models well before memory does.

Recommendation: Show `postcondition-skipped` if it ever appears, and run a full `validate` before export. State a supported size for Plumbline from its own measurements.

### KC-6: Seven of the eight workarounds are not on the kernel's list of known limitations

Severity: medium · Kind: gap · Verified: yes (probe outputs compared; issue tracker not reachable)

Evidence: Appendix B. Probes for all eight give the same results on 0.2.0 and the upstream source, apart from random ids. Upstream commit `ced97dc` (29 December, after `dccf108`) adds a `point-touch` warning when an outline meets a solid only at a corner.

Detail: Only corner contact (5) is listed, as intended behavior, and its commit cites an agreed upstream issue. The others are missing options (2, 3, 6, 7), design choices (4, 8), or an unrecorded gap (1: a ring pushed beside a floor stays open). The next release should let the app replace its corner detection with a notice code.

Recommendation: Check the upstream tracker, then file one issue per unreported workaround with a runnable script. Keep each workaround behind a test that fails when the kernel stops needing it.

### KC-7: One maintainer, one vendor, and a very high rate of change

Severity: medium · Kind: risk · Verified: yes

Evidence: npm lists one maintainer account for each package (also ECO-2). The history holds 1,296 commits across all branches: one person (1,137) and one automated coding agent (159). 132 commits landed between the 0.2.0 tag and 30 December. `README.md`: "Development before publication was private". No governance, code-owner or roadmap file was found.

Detail: The rate brings fast fixes and frequent behavior change. The vendor also has its own host application, whose needs probably come first. In its favor: Apache-2.0, contributions under a sign-off rather than a rights assignment (`CONTRIBUTING.md`), published decision records, and pure TypeScript a third party could build.

Recommendation: Keep a mirror of the source at the pinned tag and prove once that Plumbline builds from it. Agree a contact route with the maintainer, and reassess at 1.0.

### KC-8: Security fixes arrive only in the newest release

Severity: medium · Kind: risk · Verified: yes (damaged-file run repeated)

Evidence: `SECURITY.md`: "Security fixes go into the latest release." `docs/RELEASING.md` describes patch branches only while a breaking release is pending. Of 16 damaged documents loaded in 0.2.0, 12 were refused with a code and 4 loaded with problems that `validate` then reported; none threw or hung.

Detail: A pinned host that falls behind must accept API changes to get a security fix. Upstream supports reading untrusted documents, but tells hosts that serve others to use a separate worker or process "with a memory limit and a time limit". Plumbline does not call `validate` on open (DATA-9).

Recommendation: Stay within one release of upstream so a fix is a small step. Validate every opened document, and open files in a worker that can be ended.

### KC-9: Browser support is asserted, not specified, and only Chromium is tested

Severity: medium · Kind: gap · Verified: yes (documents and workflows; no second engine run)

Evidence: `packages/kernel/README.md`: "runs in a browser and in Node"; `engines` is `node >=20`. No browser version list was found. The install check runs headless Chromium, and no workflow or script mentions Firefox or WebKit. `docs/PORTABILITY.md`: Safari's and Chrome's engines disagreed on 4.8% of sampled function results, which "reached decisions"; the kernel now carries its own versions. "Not yet covered: `Math.pow`".

Detail: Cross-browser determinism is well engineered, but proved by a nightly simulation in Node, not by running in Safari or Firefox. Decision 304 still says results "can still differ between platforms".

Recommendation: Run the kernel contract suite in Chromium, Firefox and WebKit. Do not design collaboration that needs bit-identical replay: exchange results, not only operations.

### KC-10: Kernel "materials" are fabrication limits, not appearance

Severity: medium · Kind: fact · Verified: yes

Evidence: Decision 303: "The kernel holds a material schema, not materials". Its fields cover stretch, bend radius, stock size, thickness, kerf, seams and source. Six example libraries ship in `materials/`. Decision 301 leaves "materials beyond a face's color and tags" to the host.

Detail: The schema has nothing for textures, their placement, reflectance or transparency. A face can store a color and tags, but no public verb sets the color (KA-5). The decision and every library's `units` line say angles are in radians, yet the shear field in 0.2.0 is `maxShearDegrees`, holding degrees.

Recommendation: Design one Plumbline material with an id, an appearance block and an optional kernel `MaterialSpec`, assigned by face id and carried through `became`. Read units from field names, not from prose.

### KC-11: The flat-pattern PDF does not mark approximate pieces

Severity: low · Kind: bug · Verified: yes (kernel output); not reached with today's tools

Evidence: app.js:2664-2666 calls `paperModel` without `exactOnly` and reads only `pages`. In a script, a twisted face produced a piece with `exact: false`, method `strips` and a strain of 0.1%; the PDF text held only the piece number and page number. With `exactOnly: true` the same face gave no pages.

Detail: The information is available in `paper.pattern`, but neither the app nor the kernel's page shows it. The info panel does test exactness (app.js:2495), so it can say a face does not unroll while the export prints a pattern. Cylinders, slid or scaled caps and crossing-cylinder Booleans all stayed exact, so this needs an opened file or a future curved tool. It then becomes a cutting error.

Recommendation: Read `exact` and `strain` from the pattern, and mark approximate pieces or ask first. Do this before adding any tool that makes twisted or curved panels.

### KC-12: The agent decision fits Plumbline as a pattern; the server is not a drop-in

Severity: low · Kind: fact · Verified: yes

Evidence: Decision 307: "The agent gets the verbs, nothing below them". Edits answer with ids, refusals are tool errors, and one history of 100 steps spans named bodies. The shipped server cannot work on the open tab's document and would bypass the app's undo (KB-1, KB-3).

Detail: The principles carry over: typed operations, a validity check, ids in replies, a picture to check against, no file access outside one folder. The scene model does not: it has named bodies, but nothing like Plumbline's shared definitions and placements. "The agent cannot leave a broken model behind" is true only structurally (KC-1).

Recommendation: Expose Plumbline's own operations as agent tools under these rules, and reuse the kernel's refusal codes and sentences.

### KC-13: Upgrades are lockstep, and upstream prose lags its code

Severity: low · Kind: debt · Verified: yes

Evidence: `kernel-step@0.2.0` needs exactly `kernel` 0.2.0; the kernel's optional `three` peer is `>=0.181.2 <0.189.0`. For 0.1.6, the DXF, civil and agent-server packages reached npm 19 hours after the kernel. Decisions 300 and 301 still name `ctx` and `saveMesh`, which 0.2.0 replaced. There is no changelog file; notes live in GitHub releases.

Detail: Every add-on moves with the kernel in one commit, and the type declarations are the most reliable contract.

Recommendation: Upgrade all kernel packages together after checking that each is published. Read the migration guide and a declaration diff, not the decision records.

### KC-14: Ids and stamps differ per session, so equal models do not save to equal bytes

Severity: low · Kind: fact · Verified: yes

Evidence: Decision 304: "Two sessions that build the same model give it different ids." Two script runs match only after renaming ids and removing `operationId`. `saveModel` in 0.2.0 also writes a fresh `version` value.

Detail: Hashing or diffing files directly will not work (also DATA-14). Within one document and its descendants, ids are kept and safe to use as keys.

Recommendation: Key app data by kernel id inside a document. Never compare documents by bytes; put them in a canonical form first.

### KC-15: Doubly curved modeling and general fillets are outside the kernel's scope by decision [added in verification]

Severity: medium · Kind: fact · Verified: yes (documents)

Evidence: Decision 132: "not a mechanical CAD kernel"; it is for "architecture built from sheet". Decision 002: "Doubly curved patches are admitted, not encouraged: carried, not guaranteed." Decision 038: they arrive "by import rather than by drawing". Decision 125 D1: "No general blends", and no vertex blends of any kind.

Detail: These are rulings, not gaps, so they are absent from the limitations list and unlikely to change. Flat, ruled and developable faces are the supported vocabulary. Sculpted roofs, smooth terrain and rounded corners need another source.

Recommendation: State this scope in Plumbline's product vision, and check each curved feature proposal against decisions 002, 038 and 125 before designing it.

## Measurements

Node 22 on the review machine, small models, except the first row.

| Metric | Value | Method |
| --- | --- | --- |
| Self-crossing Move | 70.00 against 69.00; 0 problems | Real Move tool in headless Chromium, and a script on both kernel versions |
| Exports, 0.1.6 to 0.2.0 | 598 to 556: 121 left their entry, 79 added; 51 names gone entirely | Export lists compared at both tags, entry paths normalized |
| Verb and refusal-code pairs, 0.1.6 to 0.2.0 | 384 to 412: 60 gone, 88 new | Run-time refusal lists compared |
| Save and load across four versions | 16 of 16 pairs load, same counts, 0 problems | One solid saved and loaded by each |
| Repeated run | Same records once ids are renamed | Two processes, and 0.2.0 against the upstream source |
| Scale | 16 of 16 combinations succeed; worst relative volume error 1.6e-6 | Unit size 1e-5 to 1e6, offset 0 or 1e6 |
| Damaged documents | 12 refused, 4 loaded and flagged by `validate` | 16 documents, one process each |

## Opportunities

- **Read-only viewer from the light entry (M).** Upstream reports 0.28 MB for `Model` from `./core` against 2.64 MB from the main entry under Rollup or Vite; under esbuild the gain is small (`docs/kernel/LOADING.md`).
- **Fabrication mode (L).** Certificate, material limits and bend checks together answer "can this be cut from this sheet?".
- **Clear refusals (S).** Codes and user-ready sentences already exist; add a "why" link per code.
- **Send models upstream (S).** The project asks for real models as tests; donated files would be guarded nightly.
- **Version merging (L).** `diff` and `reconcile` exist at 0.2.0. They suit offline merging better than live co-editing.

## Questions for the owner

1. Is there a relationship with the kernel's maintainer, or can one be made? It decides whether workarounds are temporary.
2. How far behind upstream may Plumbline fall: every release, or monthly?
3. When an edit makes a solid cross itself, should Plumbline refuse, warn, or resolve it as Push does?
4. Is fabrication (materials, cutting, folding) part of the product, or only flat-pattern export?
5. Should a faceted fallback Boolean be accepted silently, with a notice, or only on request?
6. Is a product without freeform surfaces and general fillets acceptable?

## Not verified

- GitHub release notes, quality reports, issues and stars: the kernel's GitHub API was not reachable.
- Behavior in Safari or Firefox, and the kernel running in a worker.
- Upstream commits after `dccf108`: read in part, not run.
- An unchecked commit on a large model (KC-5).
- Legal or commercial commitments behind the project.

## Appendix A: What the kernel promises a host

| Area | Promise | Where | Reading for Plumbline |
| --- | --- | --- | --- |
| API stability | "Everything in 0.2 is experimental: names and signatures can change between releases" | `docs/kernel/index.md` | No promise; target 2027-Q2 |
| Deprecation | No policy. 0.1.x marked names, 0.2.0 removed them. Refusal-code changes are "called out in the release notes" | Decisions 300, 306 | 15 days' notice at best so far |
| Saved format | Reads "the current version and every earlier one"; migrations kept "for as long as documents in that shape may exist"; a newer format is refused | Decision 301 | Strongest long-term promise; weak in reverse (KC-3) |
| Ids | "Every vertex, half-edge and face keeps its id across a save and load" | Decision 301 | Safe as keys inside one document |
| Determinism, one engine | "Same path, same answer"; no random draws; ids never decide order | Decision 304 | Confirmed on one model |
| Determinism, across engines | Flat topology the same "on every machine"; own trigonometry; `Math.pow` open | Decision 083, `docs/PORTABILITY.md` | Not proven in Safari or Firefox (KC-9) |
| A successful edit | Introduces no new violation of about forty rules; one undo step; reports what each touched face became | Decision 300 | Structural only (KC-1). An already invalid model stays editable |
| A refused edit | Model, history and ids untouched; a code and a sentence | Decision 300 | Safe to show and branch on; codes can change between releases |
| Preview | "A preview and the commit cannot disagree" | Decision 300 | Reliable; costs a full edit |
| Loading | Never throws; checks that records make a mesh, "not that the mesh is a valid model" | Decision 301 | The host must call `validate` |
| Units and scale | "Units do not matter to the kernel." Computed points join within a billionth of the edited thing, drawn points within a millionth of the model | Decision 083, `HOW_IT_WORKS.md` | Millimeters to kilometers is fine; record the unit in the file. STEP reads and writes in meters by default |
| Memory | About 2,167 bytes per flat face; caches capped at 128 MB | Decision 122 | No stated size limit (KC-5) |
| Speed | None: "The kernel is not fast" | `HOW_IT_WORKS.md` | See PERF-5 |
| Runtimes | Node 20 or later; "a browser"; one thread, no WebAssembly | `package.json`, `docs/KERNEL_ARCHITECTURE.md` | A source comment also names workers; no browser versions (KC-9, KA-13) |
| Hostile input | "Reading untrusted files and documents is supported"; no network, file access or evaluation; writers escape text | `SECURITY.md` | The host supplies time and memory limits; settings and caches are shared across the process |

## Appendix B: Live limitations and the workarounds

Nine are live, both at `dccf108` and on 30 December.

| Limitation (`docs/limitations/live/`) | Effect on a modeler | Workaround |
| --- | --- | --- |
| `a-rail-pair-with-no-developable-chain-...` | A surface between two strongly twisting edges becomes one face that does not lie flat, with a notice. Matters for a skin tool | None |
| `a-sweep-whose-frame-turns-off-a-flat-curve-...` | Some sweeps on curves are faceted or refused. Matters if Follow Me gains curved paths | None; near 2 and 3 but a different limit |
| `adr-100-what-the-bend-re-solve-still-refuses` | Moving, rotating or scaling part of a solid is refused where most curved neighbors would have to move, or faces cannot stay flat and joined. **Probably the entry users meet most.** Also states that self-intersection is unchecked (KC-1) | None |
| `adr-108-k9-row-3-fillet-...` | Rounding works on one straight edge between two flat faces; crowded corners and ends that are not square are refused | None |
| `an-imported-surface-that-cannot-be-oriented-...` | A one-sided imported sheet is left out and listed | None |
| `bsp-boolean-inner-loops-on-curved-faces-...` | The fallback Boolean refuses a few curved walls with openings | None |
| `offset-of-a-trimmed-rail-wall-...` | Pushing a curved wall already cut by a Boolean can be refused, depending on what is drawn on it | None |
| `offset-sweep-beside-a-curved-neighbor-...` | Pushing a curved wall far beside another is refused in two narrow cases | None |
| `two-solids-touching-only-at-a-vertex-stay-apart` | A closed outline meeting a solid at one corner stays as lines. "Ruled, not a defect" | **5**, permanent |

**Direction of travel.** Live and retired counts: 15 and 129 at 0.1.0; 10 and 138 at 0.1.6 and 0.2.0; 9 and 139 now. Entries move from refused to built, mostly on curved geometry:

- `sweep-is-faceted-and-takes-line-profile-edges-only`: sweeps on lines and arcs became exact.
- `a-boolean-whose-result-would-share-an-edge-between-its-shells-is-refused`: a refusal became a result.
- `a-closed-result-that-crosses-itself-is-named-not-resolved`: loft, revolve and sweep now resolve self-crossings, machinery KC-1 could use.
- `the-exact-predicates-hold-only-within-a-range-of-magnitudes`: scale limit removed.

## Appendix C: The 0.1 to 0.2 migration as a sample

| What changed | Extent |
| --- | --- |
| Data model | `HalfEdgeMesh`, `Face`, `HalfEdge` and `Vertex` gone; a `Model` handle with `query`, `undo`, `saveModel`. No version offered both |
| Exports | 121 left their entry point (62 moved, the rest gone), 79 added |
| Operands | `ids` became `entityIds`, `sweep` became `sweepDegrees`, and others; settings moved to a third argument |
| Units | Returned angles changed from radians to degrees, under new names |
| Refusal codes | 60 of 384 verb and code pairs gone, 88 new |
| Same name, new answer | `readFold`, `readDxf` and `readIfcDocument` now return promises |

Seven names the brief uses were not on the 0.1.6 main entry: `Model`, `query`, `undo`, `redo`, `tessellate`, `saveModel` and `loadModel`. In plain JavaScript an old operand name is refused as `invalid-operands`, but a renamed result field silently reads as `undefined`.

## Appendix D: Release history and process

| Version | Published (UTC, 2026) | Days since previous | Exports removed or moved |
| --- | --- | --- | --- |
| 0.1.1 | Thu 3 Dec | | |
| 0.1.2 | Mon 7 Dec | 3.1 | 0 |
| 0.1.3 | Tue 8 Dec | 1.1 | 0 |
| 0.1.4 | Fri 11 Dec | 3.7 | 0 |
| 0.1.5 | Sun 13 Dec | 2.0 | 0 |
| 0.1.6 | Fri 18 Dec | 4.9 | 0 |
| 0.2.0-pre.0 (`next`) | Sat 19 Dec | 0.8 | 0 |
| 0.2.0 | Mon 28 Dec | 9.0 | 121 |

- **Stated process** (`docs/RELEASING.md`): all eight packages share one version, released "once a week, on Friday"; a person approves each publish; previews go to `next`. Only two of the eight publishes fell on a Friday.
- **Provenance**: every release carries an npm attestation; since 0.1.3 the kernel is published by the workflow, not a personal account.
- **Next**: `main` is at 0.2.1-pre.0; its export list at `dccf108` is identical to 0.2.0.

## Appendix E: Living on a 0.x kernel

| Practice | Why | Size |
| --- | --- | --- |
| **One adapter module** owning every kernel call, workaround, refusal code and notice | Confines the next break (KC-2) | L |
| **Exact pins, lockstep upgrades**, one release at a time, in a commit that changes nothing else | KC-13 | S |
| **Kernel contract suite** in Node: one test per behavior relied on, compared by volume, counts and refusal code | Shows upstream changes before users do | M |
| **"Still needed" tests**: one per workaround, failing when the kernel closes the gap | Workarounds are removed, not fossilized (KC-6) | S |
| **Weekly early warning**: bundle upstream `main`, run the contract suite, report only | The preview did not contain the last break | S |
| **File fixtures** saved by each shipped kernel version, all loaded in tests | Holds upstream to decision 301 on Plumbline's data | S |
| **Version stamps and a neutral layer**: keep names, placements, materials and units outside the kernel record | KC-3; the building survives a change of kernel | M |
| **Escape copy**: include a STEP export in archive files | Geometry stays readable without this kernel | S |
| **Upstream first**: report gaps with a runnable script. Small fixes can go "straight to a pull request"; API changes need an agreed issue | A private fork would not keep up | S, ongoing |

**Upgrade procedure**: read the migration guide and declaration diff; bump all packages; run the contract, fixture and acceptance suites; review "still needed" failures; compare timings; ship alone; keep the previous build deployable (a rollback is subject to KC-3).

## Refuted in verification

No finding was removed. These claims in the draft were corrected or dropped:

- "0.2.0 removed 20% of the exported names": 62 of the 121 had only moved to another entry point; 51 names disappeared.
- "The guarantee weakens where a mistake costs most" (KC-5): the narrower check still refuses new violations, and an unchecked commit was not seen. Lowered from medium to low.
- "When the exact Boolean refuses, a triangle engine runs instead" (KC-4): not always; near-coincident cylinders were refused outright.
- "Nothing indicates that upstream knows" about the workarounds (KC-6): the corner-contact change cites an agreed issue.
- KC-11 was lowered from medium to low: no current tool tried produced an approximate piece. The missing mark in the PDF, unknown in the draft, is confirmed.
- "A worker is supported" as a promise: only a source comment says so.
