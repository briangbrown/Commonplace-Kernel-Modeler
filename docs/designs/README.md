# Designs

A design proposes a change that is too large to settle in an issue: what will be built, and why this way.
The [documentation standard](../standards/documentation.md#designs) says how designs are written, accepted and changed.
Start with [D000](D000-overview.md): it holds the direction, the rules and the terms that every design follows.

Numbers are names, not an order. [The roadmap](../roadmap.md) gives the order.
A design's work items are its issues. Progress is tracked there, not here.

| ID | Design | Phase | Status | Proposes |
| --- | --- | --- | --- | --- |
| [D000](D000-overview.md) | Overview: product direction and target architecture | All | Accepted | Plumbline works: an architect can draw, push, pull, snap and type exact sizes, and the geometry is exact. |
| | **Foundations** | | | |
| [D001](D001-stabilization.md) | Stabilization: protect the user's work and fix known defects | 0 | Accepted | Plumbline first fixes what loses work, corrupts an edit or stops a newcomer. |
| [D002](D002-architecture.md) | Code architecture: modules, layering, language and build | 1 | Accepted | Plumbline's one 2,784-line module becomes typed modules in layers, checked in CI against one list. |
| [D003](D003-kernel-boundary.md) | Kernel boundary: adapter, contract tests and upgrades | 0 to 1 | Accepted | One module, the adapter, holds every kernel call and exchanges only plain data with the rest of Plumbline. |
| [D004](D004-command-model.md) | Command model: one write path, transactions, undo and events | 1 | Accepted | Every change to a document becomes a *command*: plain data, declared in one table and checked before it runs. |
| [D005](D005-quality-engineering.md) | Quality engineering: tests, types, lint and CI | 0 to 1 | Accepted | Nothing reaches `main` without passing one required check, the *gate*, which runs on every pull request. |
| [D006](D006-release-delivery.md) | Release, versioning and delivery | 0 to 2 | Accepted | Plumbline gets a release identity: a release version, a build stamp in the page and in saved files, a changelog, a license and complete third-party notices. |
| [D007](D007-performance.md) | Performance architecture and budgets | 1 to 3 | Proposed | Plumbline gets performance budgets, a benchmark on two reference models, and one rule: work follows what changed, not the size of the document. |
| [D008](D008-security-privacy.md) | Security and privacy | 0 to 2 | Proposed | Everything that reaches Plumbline from outside is untrusted, and one table names the check for each entry point. |
| [D009](D009-errors-recovery.md) | Errors, messages and recovery | 1 | Accepted | Every message Plumbline shows gets a stable code, typed parameters and text in one catalog, and lengths appear in the document's units. |
| | **Data** | | | |
| [D010](D010-document-model.md) | Document model | 1 to 2 | Accepted | A document becomes plain data: identity, settings, definitions, instances and document objects, with the kernel's models held beside it by the adapter. |
| [D011](D011-file-format.md) | File format: strict reader, schema, container and compatibility | 0 to 2 | Proposed | One strict reader stands between every outside document and Plumbline: it yields a whole, checked document, or refuses with a code and changes nothing. |
| [D012](D012-storage.md) | Storage: documents, autosave and local history | 2 | Proposed | The single autosave slot becomes a library of documents in the browser's database. |
| | **Modeling** | | | |
| [D013](D013-units-typed-input.md) | Units and typed input | 0 to 3 | Proposed | One grammar reads every typed length, pair of sizes, point, angle, factor and count, and one formatter prints every measurement. |
| [D014](D014-inference-guides.md) | Inference, guides and drawing axes | 3 | Proposed | Each kind of snap becomes one row of a declared table, tested without a page. |
| [D015](D015-modeling-tools.md) | Modeling tools: tool contract and new tools | 0 to 4 | Proposed | Every modeling tool becomes one table row and one function, and a shared *tool runner* does what all tools do alike. |
| [D016](D016-objects.md) | Objects: components, nesting, outliner, tags and visibility | 3 to 4 | Proposed | Objects can be nested, entered, named, tagged, hidden and locked at any depth, and an outliner shows them all. |
| [D017](D017-sections.md) | Section planes and working inside | 4 | Proposed | A section plane cuts the building open: one side disappears, and what the plane cuts through is filled. |
| [D018](D018-materials.md) | Materials and appearance | 2 to 4 | Proposed | Paint survives every edit, Booleans, Explode and Follow Me included. |
| [D019](D019-annotations-quantities.md) | Dimensions, text and quantities | 3 to 4 | Proposed | Dimensions, labels and named areas become part of the document, attached to corners, edges and faces, and follow edits. |
| [D020](D020-views-scenes.md) | Views: projection, scenes and sun | 3 to 4 | Proposed | In parallel projection, one click away, Front, Top and the other straight-on views are true elevations and plans. |
| [D021](D021-drawings-output.md) | Drawings and presentation output | 0 to 4 | Proposed | Plumbline will turn a model into what an architect hands over: a picture, a scaled plan or elevation, and later a set of sheets. |
| | **Experience** | | | |
| [D022](D022-interface-shell.md) | Interface shell: actions, layout, panels, menus and settings | 3 | Proposed | Everything a user can do becomes a declared action, run by keys, menus, buttons and fields. |
| [D023](D023-touch-pen-trackpad.md) | Trackpad, touch and pen input, and review mode | 3 to 4 | Proposed | One *input layer* turns mouse, trackpad, finger and pen events into a few plain inputs for the tools and the camera. |
| [D024](D024-visual-design-rendering.md) | Visual design system and rendering styles | 3 | Proposed | One table of named colors, called *tokens*, feeds both the interface and the 3D view, and each token has one meaning. |
| [D025](D025-accessibility-i18n.md) | Accessibility and languages | 3 | Proposed | Every control gets a name, a role and a state, and results are announced to screen readers, which read a page aloud. |
| [D026](D026-help-onboarding.md) | In-app help and onboarding | 3 | Proposed | An *instructor* panel follows the active tool, `?` lists every key and gesture, and a short walk-through on the sample house shows a newcomer the first moves. |
| [D027](D027-documentation-system.md) | Documentation system: guides, reference and checks | 0 to 3 | Proposed | Plumbline gets a user guide, generated reference pages, a register of known limits, a lessons log and runbooks (step-by-step procedures). |
| | **Platform** | | | |
| [D028](D028-interoperability.md) | Interoperability: import, export and reference content | 3 to 4 | Proposed | An architect can start from what they are given: a picture or PDF page to trace, then a DXF survey, a STEP part, a mesh or an IFC model. |
| [D029](D029-scripting-headless.md) | Scripting API and headless runtime | 1 to 5 | Proposed | Programs get one documented interface to a document: commands, queries and events as plain data, with its own API version. |
| [D030](D030-extensions.md) | Extensions | 5 | Proposed | This direction design fixes the approach to other people's code and leaves the detail to a full design. |
| [D031](D031-agents.md) | Agent integration | 2 to 5 | Proposed | An *agent* is a program that works for a person from plain requests, such as an AI assistant the user already runs. |
| | **Collaboration** | | | |
| [D032](D032-sharing-history.md) | Sharing, comments and version history | 6 | Proposed | A model can be sent as a file, as a review copy without its hidden objects, or as a link that opens in a browser. |
| [D033](D033-realtime-collaboration.md) | Real-time collaboration | 6 | Proposed | This direction design settles how several people will edit one document at once. |

## Adding a design

1. Copy [`TEMPLATE.md`](TEMPLATE.md) to `Dnnn-short-slug.md` with the next free number.
2. Write it to the [documentation standard](../standards/documentation.md).
3. Run `npm run update:docs`, which adds it to the table above, to [the roadmap](../roadmap.md) and to the [coverage page](coverage.md). In the roadmap, move its rows to where they should be built.
4. Open issues for its work items once the owner accepts it.

## Other pages

- [`coverage.md`](coverage.md): the design that addresses each review finding.
- [`TEMPLATE.md`](TEMPLATE.md): the template for a new design.
