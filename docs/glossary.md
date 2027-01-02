# Glossary

One meaning per term.
Designs, code comments, messages and the interface use these words in these senses.
Many of them name what a design will add, so a row here does not say that the thing exists today.
A new term is added here first, and when a term changes, it changes here first.
The last column names the document that defines the term in full.

## The product

| Term | Meaning | Source |
| --- | --- | --- |
| Plumbline | The application: a direct 3D modeler for architects that runs in a browser. | [D000](designs/D000-overview.md) |
| Kernel | The geometry kernel, `@commonplace-technologies/kernel`. It makes and edits all solids. | [D003](designs/D003-kernel-boundary.md) |
| Owner | The person who decides what Plumbline becomes and who accepts designs. | [Standard](standards/documentation.md) |
| Reference model | One of the two models that budgets are stated for, House and Building. | [D000](designs/D000-overview.md) |
| Supported size | The largest model Plumbline promises to handle within its budgets: House. | [D007](designs/D007-performance.md) |
| Recipe | The numbered description a reference model is built from, so that every run measures the same model. | [D007](designs/D007-performance.md) |
| Placed faces | The faces of each instance's definition, added up over all instances. | [D007](designs/D007-performance.md) |
| BIM | Building information modeling: modeling with building elements and their data. | [D000](designs/D000-overview.md) |

## Documents and geometry

| Term | Meaning | Source |
| --- | --- | --- |
| Document | One project: identity, settings, definitions, instances and document objects. | [D010](designs/D010-document-model.md) |
| Definition | One kernel model plus its attributes. The root is a definition. | [D010](designs/D010-document-model.md) |
| Root | The top definition of a document. It holds ungrouped geometry, and the top-level instances are placed in it. | [D010](designs/D010-document-model.md) |
| Instance | A placement of a definition inside another: matrix, parent, name, attributes. Instances nest, and are records of their own. | [D010](designs/D010-document-model.md) |
| Instance path | The chain of instances from the root down to one placement. | [D010](designs/D010-document-model.md) |
| Placement class | What an instance's matrix does to its definition: rigid, scaled, mirrored or stretched. | [D010](designs/D010-document-model.md) |
| Component | What the user sees: a named definition whose copies always change together. | [D016](designs/D016-objects.md) |
| Group | What the user sees: an object of its own. A copy of it is a group of its own. Today's "group" behaves as a component. | [D016](designs/D016-objects.md) |
| Opening | A component that cuts its own hole in the flat wall it sits on, such as a window. | [D016](designs/D016-objects.md) |
| Fragment | What is copied: a small document of its own, with the definitions, tags and materials it uses. | [D016](designs/D016-objects.md) |
| Document object | Anything in a document that is not geometry: tag, material, scene, guide, section plane, annotation, schedule, sheet, placed view, comment, reference content. | [D010](designs/D010-document-model.md) |
| Attribute | A named value on a face, an edge, a definition, an instance or a document object. One table declares every key, and how it follows edits. | [D010](designs/D010-document-model.md) |
| Material | A named color, opacity and optional picture that faces and objects refer to. | [D018](designs/D018-materials.md) |
| Bare face | A face with no material of its own. It shows the material of the object it belongs to. | [D018](designs/D018-materials.md) |
| Tag | A label on objects that can hide them together. An object may carry several. | [D016](designs/D016-objects.md) |
| Level | A tag with an elevation, such as "First floor". | [D016](designs/D016-objects.md) |
| Reference content | Imported material that is placed and snapped to but not edited: a picture, linework or a mesh. | [D028](designs/D028-interoperability.md) |
| Annotation | A dimension, a label or a named area. It is attached to the model, and shows the present value of what it measures. | [D019](designs/D019-annotations-quantities.md) |
| Named area | An annotation that names a room or another area and adds up its size, such as "Kitchen, 14.2 m²". | [D019](designs/D019-annotations-quantities.md) |
| Schedule | A saved question about the model, answered as a table: a list of doors, for example. | [D019](designs/D019-annotations-quantities.md) |
| Reading | What an annotation says now: its values and text, worked out on demand and never stored. | [D019](designs/D019-annotations-quantities.md) |
| Linework | Imported lines, arcs, curves and texts, with their layers. | [D028](designs/D028-interoperability.md) |
| Document setting | A value that belongs to the project and travels in the file, such as its units. It changes by command. | [D010](designs/D010-document-model.md) |
| Survey origin | The survey coordinates of the model's origin. Files from the same survey then line up. | [D020](designs/D020-views-scenes.md) |
| Body | One connected set of faces in a definition: a solid when it is closed, an open body when it is not. | [D003](designs/D003-kernel-boundary.md) |
| Facet | One of the small flat pieces that stand in for a curved face. | [D003](designs/D003-kernel-boundary.md) |
| Property | A named value a user gives an object: on the component for all its instances, or on one instance. | [D016](designs/D016-objects.md) |
| Envelope | What every document object has in common: id, type, name, parent, matrix, anchors and attributes. A feature design fixes only its `data`. | [D010](designs/D010-document-model.md) |
| Document record | The document without the geometry of its definitions: identity, settings, each definition's kind, name and version, instances and document objects. | [D010](designs/D010-document-model.md) |
| Saved form | The kernel's own stored form of one definition. | [D003](designs/D003-kernel-boundary.md) |
| Sample | The small house that a first visit opens. | [D012](designs/D012-storage.md) |

## Naming things that change

| Term | Meaning | Source |
| --- | --- | --- |
| Entity | A face, edge or vertex of a kernel model. | [D010](designs/D010-document-model.md) |
| Entity reference | An entity named by definition id, entity id and the definition version it was read at, plus an instance path where placement matters. | [D010](designs/D010-document-model.md) |
| Lineage | The kernel's report of what each touched face and edge became after an edit. | [D010](designs/D010-document-model.md) |
| Anchor | A document object's hold on the model: an entity reference and a point, brought up to date after each commit. | [D010](designs/D010-document-model.md) |
| Definition version | A label a definition receives at each commit that changes it. Undo returns it to the earlier label, with equal records. | [D010](designs/D010-document-model.md) |
| Document version | One version of each definition, plus the instances, document objects and settings. | [D010](designs/D010-document-model.md) |
| Common version | The newest document version that two copies, or a draft and its document, both grew from. | [D032](designs/D032-sharing-history.md) |
| Revision | An issued change to a drawing, shown in its title block. Used for nothing else. | [D021](designs/D021-drawings-output.md) |
| Resolver | The one function that carries an entity reference forward through recorded lineage, or refuses it as stale. | [D010](designs/D010-document-model.md) |
| Lineage step | The lineage of one commit, folded into one record for each changed definition. It is read both ways, so a reference still resolves after an undo. Each step carries it. | [D010](designs/D010-document-model.md) |
| Step | One transaction, kept as data: each record that changed, before and after, who made it and for whom. It never changes. | [D004](designs/D004-command-model.md) |
| Line | The steps that follow one another from a document's first version to one end. Undo and Redo walk along it. | [D034](designs/D034-history.md) |
| Head | The document version on screen: where Undo and Redo stand on the line. A draft has a head of its own. | [D034](designs/D034-history.md) |
| Set aside | Said of steps that were undone before a new edit. They stand in the History list, and Redo no longer leads to them. | [D034](designs/D034-history.md) |
| History list | The list of all steps of a document, in which a click goes to any of them. | [D034](designs/D034-history.md) |
| Opening, of a document | The moment a user opened a document: from the library, by a file or a link, or in a new tab. A reload is none. Undo stops there once. | [D034](designs/D034-history.md) |
| Whole version | A document version that storage also keeps whole, after it was rebuilt from the steps and compared. A named one stays until the user removes it. | [D012](designs/D012-storage.md) |
| Stored model | The one model the browser keeps, until D012's document storage takes its place. The next visit restores it. | [D001](designs/D001-stabilization.md) |
| Previous copy | The stored model that was last replaced, by New, Open or a choice in the notice bar, kept beside the one that replaced it. Never an empty model. | [D001](designs/D001-stabilization.md) |

## Changing a document

| Term | Meaning | Source |
| --- | --- | --- |
| Command | Plain data that names a change to a document. The only way to change one. It never reads the session. | [D004](designs/D004-command-model.md) |
| Action | What a user invokes by key, button or name. It may read the session, and it issues commands or changes the session. | [D022](designs/D022-interface-shell.md) |
| Transaction | Commands that succeed or fail together, and are one step. | [D004](designs/D004-command-model.md) |
| Batch | Consecutive transactions of one actor that undo together, and are one row of the History list. | [D004](designs/D004-command-model.md) |
| Actor | The person or program a command comes from. Each undoes only its own steps. The step of a script or an extension counts for the person whose click it answered. | [D004](designs/D004-command-model.md) |
| Change record | What one transition changed: the ids added, changed and removed, what each touched entity became, and which kind of transition it was. It carries no state. | [D004](designs/D004-command-model.md) |
| Parked definition | A definition that has left the document but stays in the adapter while a step in memory names it. | [D004](designs/D004-command-model.md) |
| Preview | A display of what a command would do, made without committing it. | [D004](designs/D004-command-model.md) |
| Refusal | An edit that a command or the kernel declined. The document is unchanged, and the caller gets a code with its values. | [D009](designs/D009-errors-recovery.md) |
| Notice | Something the user should know that is not a refusal: a warning that comes with a result, or a condition that lasts. | [D009](designs/D009-errors-recovery.md) |
| Fault | A failure nobody expected. It is logged and reported, never shown as a refusal. | [D009](designs/D009-errors-recovery.md) |
| Executor | The one part of the core that checks commands and runs them in transactions on the queue. | [D004](designs/D004-command-model.md) |
| Handler | The function of a command that does its work, by calling kernel verbs through the adapter. | [D004](designs/D004-command-model.md) |
| Queue | The core's one line of work. Commands, undo, redo and queries run on it one at a time. | [D004](designs/D004-command-model.md) |
| Commit | The moment a transaction takes effect. | [D004](designs/D004-command-model.md) |
| Transition | One change of a document from one document version to the next: a commit, an undo, a redo, a restore or a remote change. Each emits one change record. | [D004](designs/D004-command-model.md) |
| Catalog | The one table of messages and other texts, by code. Text is made from it at the moment it is shown. | [D009](designs/D009-errors-recovery.md) |
| Notice bar | The region over the viewport that shows warnings, faults and conditions that last, until each ends or is dismissed. | [D009](designs/D009-errors-recovery.md) |

## The kernel boundary

| Term | Meaning | Source |
| --- | --- | --- |
| Adapter | The one part of the core that calls the kernel. | [D003](designs/D003-kernel-boundary.md) |
| Verb | An editing function of the kernel, such as `offset` or `sweep`. | [D003](designs/D003-kernel-boundary.md) |
| Workaround | Code that exists only because of a kernel behavior, listed in the register. | [Register](architecture/kernel-workarounds.md) |
| Contract suite | Tests of every kernel behavior Plumbline relies on. | [D003](designs/D003-kernel-boundary.md) |
| Probe | The test of one workaround. It fails when the kernel behavior behind it is gone. | [D003](designs/D003-kernel-boundary.md) |
| Frame | The kernel's display output: triangles and lines by entity id. | [D003](designs/D003-kernel-boundary.md) |
| Read model | Per definition, the plain data the client draws, picks and snaps against: display mesh, exact points, curves and planes, and what adjoins what. | [D003](designs/D003-kernel-boundary.md) |
| Writer | A session's random name, new at each start. It begins every id made in that session, the kernel's included. | [D010](designs/D010-document-model.md) |

## How the code is arranged

| Term | Meaning | Source |
| --- | --- | --- |
| Core | The part of Plumbline that runs without a page: adapter, document model, commands and formats. | [D002](designs/D002-architecture.md) |
| Client | The interactive part that runs only in a browser: session, view, tools and shell. | [D002](designs/D002-architecture.md) |
| Host | What runs the core and supplies clock, ids and storage: a page, a worker, the command line or an agent server. | [D002](designs/D002-architecture.md) |
| Worker | A second thread of the browser. Long work there does not freeze the page, and it can be stopped. | [D008](designs/D008-security-privacy.md) |
| Content security policy | Rules sent with the page that tell the browser what it may load, run and contact. | [D008](designs/D008-security-privacy.md) |
| Layer list | The list, kept as data, of which folder may import which. | [D002](designs/D002-architecture.md) |
| Document mirror | The client's read-only copy of the document's records. | [D002](designs/D002-architecture.md) |
| Session | One user's working state on one open document: selection, edit context, camera, active tool. Never written to the file. | [D002](designs/D002-architecture.md) |
| Device preference | A choice that belongs to one browser, such as the theme. Never written to the file. | [D022](designs/D022-interface-shell.md) |
| Declaration table | A typed table in code, one for each kind, where every command, query, event, action, tool, gesture, snap, format, panel, preference or message is declared. | [D000](designs/D000-overview.md) |
| Runner | The worker, which can be stopped, in which files from outside are read and long jobs such as imports, exports and merges run. | [D008](designs/D008-security-privacy.md) |
| Sealed frame | The hidden frame in which scripts run, cut off from the page and from the network. | [D008](designs/D008-security-privacy.md) |
| Test hook | The few functions through which browser tests read and drive the page. | [D005](designs/D005-quality-engineering.md) |
| Seam | The one function through which Node tests reach the core. Until the core is its own module, it loads the code from `src/app.js`. | [D005](designs/D005-quality-engineering.md) |
| Hosting service | The outside service that builds and serves the site's files. Never "the host". | [D006](designs/D006-release-delivery.md) |
| Structure check | The project's own check that each layer imports only what the layer list allows. | [D002](designs/D002-architecture.md) |
| Baseline | The list of rule violations still tolerated, each with the work item that removes it. | [D002](designs/D002-architecture.md) |
| Presenter | The one part of the shell that puts each message on its surface: status line, notice bar or dialog. | [D009](designs/D009-errors-recovery.md) |
| Spike | A short trial that must pass stated tests before other work depends on its result. | [D003](designs/D003-kernel-boundary.md) |

## Drawing and editing on screen

| Term | Meaning | Source |
| --- | --- | --- |
| Viewport | The 3D view. | [D022](designs/D022-interface-shell.md) |
| Shell | The interface around the viewport: menus, panels, command palette, help and settings. | [D022](designs/D022-interface-shell.md) |
| Tool | An interactive way of issuing commands with a pointer, such as Line or Push/Pull. | [D015](designs/D015-modeling-tools.md) |
| Tool runner | The code that does what every tool needs: it feeds a tool its input and carries out its answer. | [D015](designs/D015-modeling-tools.md) |
| Input layer | The code that turns mouse, trackpad, finger and pen events into a few plain inputs for tools and camera. | [D023](designs/D023-touch-pen-trackpad.md) |
| Gesture | What a user does with a pointer or a held key, declared in one table. | [D026](designs/D026-help-onboarding.md) |
| Loupe | A circle above the finger that shows, enlarged, what the finger covers. | [D023](designs/D023-touch-pen-trackpad.md) |
| Touch bar | The row of buttons that stands in for the keyboard on a tablet. | [D023](designs/D023-touch-pen-trackpad.md) |
| Keyboard target | The face, edge, point or object chosen by key, which a tool receives as if it were clicked. | [D025](designs/D025-accessibility-i18n.md) |
| Edit context | The instance path the user has entered. Edits apply to its definition. | [D016](designs/D016-objects.md) |
| Stand-in | An outline or moved copy drawn during a drag, until the kernel's exact preview arrives. | [D007](designs/D007-performance.md) |
| Snap | A point the pointer is drawn to, with its reason, such as "Midpoint". | [D014](designs/D014-inference-guides.md) |
| Inference | Suggesting snaps from the geometry near the pointer. | [D014](designs/D014-inference-guides.md) |
| Axis lock | Keeping the next point to a direction or a plane, by an arrow key or Shift. A design may say "lock" where no other lock is meant. | [D014](designs/D014-inference-guides.md) |
| Locked object | An object that can be seen, snapped to and selected, but not changed. | [D016](designs/D016-objects.md) |
| Document lock | What lets one tab at a time edit a stored document. | [D012](designs/D012-storage.md) |
| Remembered edge | An edge the pointer rested on, so that new lines can follow its direction. | [D014](designs/D014-inference-guides.md) |
| Guide | An endless line or a point that is snapped to but is not geometry. | [D014](designs/D014-inference-guides.md) |
| Drawing axes | The red, green and blue directions that drawing follows. They can be turned, for example to a building's walls. | [D014](designs/D014-inference-guides.md) |
| Number format | Whether the point or the comma is the decimal mark. A device preference. | [D013](designs/D013-units-typed-input.md) |
| Read-back | The value as Plumbline understood it, shown beside the measurements box before Enter. | [D013](designs/D013-units-typed-input.md) |
| Correction | A value typed after a shape is finished, which resizes that shape in the same undo step. | [D013](designs/D013-units-typed-input.md) |
| Status line | The line that shows the result of the last action: today in the bar below the viewport, later over the viewport. | [D022](designs/D022-interface-shell.md) |
| Panel dock | The place at the side of the window where panels are shown. | [D022](designs/D022-interface-shell.md) |
| Command palette | A search box that finds and runs any action. | [D022](designs/D022-interface-shell.md) |
| Text outline | The model described in words, row by row, for people who cannot see it and for agents. | [D025](designs/D025-accessibility-i18n.md) |
| Instructor | The panel that explains the active tool, step by step. | [D026](designs/D026-help-onboarding.md) |
| Walk-through | Seven short steps on the sample, offered to a newcomer. | [D026](designs/D026-help-onboarding.md) |
| Help topic | A help page, or a heading on it, that a tool or a message leads to. | [D026](designs/D026-help-onboarding.md) |
| Mark | What a tool asks the view to draw over the model: a snap, a path, a dimension or an angle. The tool says what it means, and the view decides how it looks. | [D024](designs/D024-visual-design-rendering.md) |
| Measurements box | The field in which a size, an angle or a count is typed. | [D013](designs/D013-units-typed-input.md) |
| Exact preview | The kernel's own preview of an edit. It replaces the stand-in when it arrives. | [D007](designs/D007-performance.md) |
| Soft edge | An edge drawn only where it is an outline. Its two faces are picked together. | [D015](designs/D015-modeling-tools.md) |
| Outliner | The panel that lists every object, at any depth. | [D016](designs/D016-objects.md) |
| Path bar | The line that names the edit context, such as "Model › House › Window", and the scene in use. A click on a name leaves to that level. | [D016](designs/D016-objects.md) |
| Region | One of the nine parts of the window. What does not fit in one folds into a labeled button. | [D022](designs/D022-interface-shell.md) |
| Drawer | The form the panel dock takes in a narrow window, and in the layouts of review mode. | [D022](designs/D022-interface-shell.md) |
| Keypad | The keys on screen that fill the measurements box on a tablet. | [D023](designs/D023-touch-pen-trackpad.md) |
| Announcer | The one part of the shell that turns events into speech for screen readers. | [D025](designs/D025-accessibility-i18n.md) |
| Shortcut sheet | The screen that lists every key and gesture as they are set now. | [D026](designs/D026-help-onboarding.md) |

## Views and appearance

| Term | Meaning | Source |
| --- | --- | --- |
| Parallel projection | A view without vanishing points: equal lengths draw equal at any depth, so it has a scale. | [D020](designs/D020-views-scenes.md) |
| Two-point perspective | A perspective in which upright lines stay upright, as in an architect's street view. | [D020](designs/D020-views-scenes.md) |
| Backdrop | Sky and ground, painted behind the model. It hides nothing. | [D024](designs/D024-visual-design-rendering.md) |
| Scene | A saved view, with its visible tags, display style, sections and sun. | [D020](designs/D020-views-scenes.md) |
| Active plane | A section plane that cuts the view now. Which planes are active belongs to the session. | [D017](designs/D017-sections.md) |
| Trial plane | A section plane that is being placed, dragged or tried, and is not in the document. | [D017](designs/D017-sections.md) |
| Cut surface | The filled area where an active plane passes through a solid. It is shown, never part of the model. | [D017](designs/D017-sections.md) |
| Display style | How the model is drawn, such as Shaded, Hidden line or X-ray. | [D024](designs/D024-visual-design-rendering.md) |
| Token | A named color with one meaning, used by the interface and the view alike. | [D024](designs/D024-visual-design-rendering.md) |
| Casing | The contrasting edge around a mark or outline, so that it shows on any paint. | [D024](designs/D024-visual-design-rendering.md) |
| Shader | A small program that runs on the graphics card. | [D024](designs/D024-visual-design-rendering.md) |
| Draw call | One instruction to the graphics card to draw something. Many of them make a frame slow. | [D007](designs/D007-performance.md) |
| Sheet | A page of a drawing set, with placed views and a title block. | [D021](designs/D021-drawings-output.md) |
| Placed view | A scene shown on a sheet at a stated scale. | [D021](designs/D021-drawings-output.md) |
| Line drawing | A view worked out as lines at full size, with hidden lines removed. | [D021](designs/D021-drawings-output.md) |

## Files and storage

| Term | Meaning | Source |
| --- | --- | --- |
| Strict reader | The one reader for documents. It checks everything, and refuses what it does not understand. | [D011](designs/D011-file-format.md) |
| Archive | A version 2 file: one ZIP file with an entry for each content, its display part beside it. | [D011](designs/D011-file-format.md) |
| Manifest | An archive's first list: the versions needed to read it, the hash of the document record, and the entries that the record does not name. | [D011](designs/D011-file-format.md) |
| Content | The exact form of one definition version in an archive: the kernel's records and the attributes of its faces and edges. | [D011](designs/D011-file-format.md) |
| Table, in a file | Many records of one kind, written as one column for each of their members. | [D011](designs/D011-file-format.md) |
| Display part | What a content looks like when drawn, kept beside it. It shows a model before the kernel has read it, and nobody trusts it. | [D011](designs/D011-file-format.md) |
| Text twin | A document written as one JSON text, for people and agents. Read back, it has the same hashes. | [D011](designs/D011-file-format.md) |
| CBOR | A standard for writing data as bytes, with one fixed spelling for each value ([RFC 8949](https://www.rfc-editor.org/rfc/rfc8949.html)). | [D011](designs/D011-file-format.md) |
| Canonical form | The one way an entry is written, so that equal content gives equal bytes. | [D011](designs/D011-file-format.md) |
| Open place | A place in the format where data an older release does not know is kept and written back. | [D011](designs/D011-file-format.md) |
| Kernel floor | The oldest kernel version that reads a file without loss. | [D011](designs/D011-file-format.md) |
| Fixture | A file that a release wrote, kept unedited to test every later reader. | [D011](designs/D011-file-format.md) |
| Library | The documents kept in this browser. | [D012](designs/D012-storage.md) |
| Quarantine | Where a stored document waits after it failed to open. It is never opened by itself, written or shortened. | [D012](designs/D012-storage.md) |
| Loss report | The notices an import or export returns, listing what was left out, changed or assumed. | [D028](designs/D028-interoperability.md) |
| STEP, DXF, glTF, IFC | Exchange formats: for exact solids, for drawings, for display meshes with materials, and for building models with their classes. | [D028](designs/D028-interoperability.md) |
| Salvage | Reading a damaged file again and leaving out, and listing, what cannot be read. The result is a new document. | [D011](designs/D011-file-format.md) |

## Releases and recovery

| Term | Meaning | Source |
| --- | --- | --- |
| Build stamp | The release version, Git commit and kernel version that a page and every saved file carry. | [D006](designs/D006-release-delivery.md) |
| Channel | Which build a page belongs to: a preview or production. | [D006](designs/D006-release-delivery.md) |
| Origin | The web address that browser storage belongs to. | [D006](designs/D006-release-delivery.md) |
| Barrier | A release that production cannot be rolled back past. | [D006](designs/D006-release-delivery.md) |
| Flag | A switch for an unfinished feature, declared in one table and removed when the feature ships. | [D006](designs/D006-release-delivery.md) |
| Diagnostic log | The newest actions, message codes and faults, in memory only. | [D009](designs/D009-errors-recovery.md) |
| Safe start | Opening nothing and asking the user, because the last start did not finish. | [D009](designs/D009-errors-recovery.md) |
| Gate | The one required check that every pull request must pass. | [D005](designs/D005-quality-engineering.md) |
| CI | Continuous integration: the checks that run by themselves on each pull request. | [D005](designs/D005-quality-engineering.md) |
| Ruleset | The repository's own rules for a branch, such as "no merge without the gate". | [D005](designs/D005-quality-engineering.md) |
| Core set | The browser scenarios that run in Chromium, Firefox and WebKit on every pull request. | [D005](designs/D005-quality-engineering.md) |
| Seeded defect | A known breakage that the suite must catch on every pull request. | [D005](designs/D005-quality-engineering.md) |
| Random edits | A sequence of edits made from a seed and played in Node, to find an order that breaks the model or undo. | [D005](designs/D005-quality-engineering.md) |
| Test quarantine | The list of at most five unreliable tests that only the nightly run plays. | [D005](designs/D005-quality-engineering.md) |
| Scenario | A browser test in which a task is done through the real interface, by pointer and keyboard. | [D005](designs/D005-quality-engineering.md) |
| Direct scenario | A scenario that acts through the test hook instead of the pointer. Its title says so. | [D005](designs/D005-quality-engineering.md) |
| Smoke test | A short check of the live site after each deployment: file hashes, response headers and a clean start. | [D006](designs/D006-release-delivery.md) |
| Failure screen | What is shown when Plumbline cannot start: the state's text and code, the build stamp and "Copy details". | [D009](designs/D009-errors-recovery.md) |
| Reference device | The machine on which frame rates are checked by hand before a release. | [D007](designs/D007-performance.md) |
| Runbook | A step-by-step procedure, with commands and expected results. | [D027](designs/D027-documentation-system.md) |
| Limitation | A known limit of what works today, recorded in one file with the test that shows it. | [D027](designs/D027-documentation-system.md) |

## Programs, agents and people

| Term | Meaning | Source |
| --- | --- | --- |
| API | What scripts, agents and other programs may call. | [D029](designs/D029-scripting-headless.md) |
| Caller | One program with an API of its own, and what it may do: a script, an agent or an extension. | [D029](designs/D029-scripting-headless.md) |
| Script | JavaScript text that runs against the API. | [D029](designs/D029-scripting-headless.md) |
| Macro | A script that Plumbline wrote from what the user did. | [D029](designs/D029-scripting-headless.md) |
| Surface | The committed list of everything the API offers. CI compares each change with it. | [D029](designs/D029-scripting-headless.md) |
| Agent | A program that works for a person from plain requests, such as an AI assistant. | [D031](designs/D031-agents.md) |
| Agent program | The application in which a person talks to an agent. | [D031](designs/D031-agents.md) |
| Turn | All changes an agent makes for one request. They are taken back together. | [D031](designs/D031-agents.md) |
| Handle | The name by which an agent's calls say which document or turn they belong to. A connection says neither. | [D031](designs/D031-agents.md) |
| Draft | A copy beside the model in which an agent or a script works, while the user goes on. Keeping it is one step. | [D031](designs/D031-agents.md) |
| Draft, of a transaction | The working copy of the document's records that a transaction's handlers write to. Commit swaps it in, and rollback drops it. | [D004](designs/D004-command-model.md) |
| Trial | Commands run on copies to report what they would do, then dropped. | [D031](designs/D031-agents.md) |
| Grant | What the user lets a caller do. An agent may look, suggest or edit. | [D031](designs/D031-agents.md) |
| Bridge | The first agent server on a computer, which later ones join to reach the same tabs. | [D031](designs/D031-agents.md) |
| Short name | A brief name, such as `f7`, that an agent uses for a face, edge or object of one document. | [D031](designs/D031-agents.md) |
| Extension | One file of other people's code, installed by the user, that adds actions, tools, panels, formats or styles. | [D030](designs/D030-extensions.md) |
| Namespace | The part before the colon in an extension's ids. Plumbline's own ids hold no colon. | [D030](designs/D030-extensions.md) |
| Registry | The run-time form of the declaration tables: built-in rows, then those of extensions. | [D030](designs/D030-extensions.md) |
| Converter | The part of an extension that turns a file of its own format into one Plumbline reads, or the reverse. | [D030](designs/D030-extensions.md) |
| Review mode | The application with editing switched off, for tablets, phones and shared links. | [D023](designs/D023-touch-pen-trackpad.md) |
| Review copy | A new document without what the sender leaves out. Only its comments come back. | [D032](designs/D032-sharing-history.md) |
| Share link | An address that opens an encrypted review copy, until its sender ends it. | [D032](designs/D032-sharing-history.md) |
| CRDT | Conflict-free replicated data type: data that merges by itself, and so must accept every change. Plumbline uses none for the model. | [D033](designs/D033-realtime-collaboration.md) |
| Relay | A service that puts the steps of several people in one order, and cannot read them. | [D033](designs/D033-realtime-collaboration.md) |
| Agent server | The local server that an agent program starts, through which an agent works on files or on a connected tab. | [D031](designs/D031-agents.md) |
| Share service | The optional service that stores encrypted review copies it cannot read. | [D032](designs/D032-sharing-history.md) |

## Work

| Term | Meaning | Source |
| --- | --- | --- |
| Finding | One numbered result of a review, such as `PERF-3`. | [Standard](standards/documentation.md) |
| Design | A document that proposes a change, such as `D007`. | [Standard](standards/documentation.md) |
| Direction design | A design that fixes an approach and what earlier work must keep open. Its detail waits for a trigger. | [Standard](standards/documentation.md) |
| Work item | One deliverable of a design, such as `D007-2`. It becomes one issue. | [Standard](standards/documentation.md) |
| Decision record | One adopted rule, such as `ADR-0012`. | [Standard](standards/documentation.md) |
| Living page | A document that describes the present and is kept true, such as this glossary. The standard also says "living document". | [Standard](standards/documentation.md) |
| Truth pass | The work before a release in which every living page is compared with what is true, and corrected. One issue tracks it. | [D027](designs/D027-documentation-system.md) |
| Phase | A stage of the roadmap that ends in a state worth shipping. | [D000](designs/D000-overview.md) |

## Words to avoid

| Avoid | Say instead |
| --- | --- |
| "version" alone | Definition version, document version, release version, API version, or the version of the file format or kernel |
| "Revision" for a saved state | Document version |
| "Kept version", "marked version", "local history" | Step, whole version, History list |
| "File", "scene" or "project" for what is being edited | Document |
| "Part" for a definition. Today's code and the 2026-12 review do so | Definition |
| "Copy" for a placement, in data shapes and code | Instance. In text for users, "copy" stays |
| "Reference" alone | Entity reference, or reference content |
| "Storey" | Level |
| "Command" for a menu entry | Action |
| "Operation" for the new model. It names today's functions `ops` | Command |
| "Diff" or "patch" for what an edit changed | Change record. A read-model patch is the display data that travels with it |
| "Error" for an expected refusal | Refusal |
| "Runner" for what runs a tool | Tool runner |
| "Document store" | Document storage for what persists, document mirror for the client's copy |
| "Registry" for a table in code | Declaration table |
| "Host" for the service that serves the site | Hosting service |
| "Text store" | Catalog |
| "Write queue" | Queue: queries run on it too. "Edit queue" names only today's code |
| "Sheet" for a panel, or for geometry that is not closed | Drawer; open body. A shortcut sheet keeps its name |
| "Lock" where two kinds could be meant | Axis lock, locked object or document lock |
| "Runner" alone for what runs tests or CI | Test runner; CI's runner |
