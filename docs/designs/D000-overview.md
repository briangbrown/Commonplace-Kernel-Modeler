# D000 Overview: product direction and target architecture

| | |
| --- | --- |
| Status | Accepted |
| Area | Overview |
| Addresses | [2026-12 application review](../reviews/2026-12/README.md), all 18 reports |
| Sub-designs | D001 to D034, listed in [The designs](#the-designs) |
| Tracking issue | [#4](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/4), the design review |

## Summary

Plumbline works: an architect can draw, push, pull, snap and type exact sizes, and the geometry is exact.
It is also a prototype built in one pass, and the review found 356 problems, 18 of them critical.
This document sets the direction for a product that lasts: what it is for, the rules every part follows, the target structure, and the order of work.
The central proposal is that every change to a document becomes a *command*, a piece of plain data handled in one place, and that undo, saving, display, scripts, agents and collaboration are driven by the record each change leaves.

## Where Plumbline stood at the review

Its strengths were exact geometry with safe refusals, one write path in embryo, good layering inside one file, and a page that contacts nobody else.

The weaknesses, in eight clusters ([findings](../reviews/2026-12/README.md)):

| Cluster | What the review found |
| --- | --- |
| Work can be lost | One autosave slot is overwritten by a second tab, a link or New. Autosave stops silently when storage fills. |
| Files are trusted | No schema or version check. One field reaches the page as markup. One bad file can block every later start. |
| Nothing guards a release | No CI. Twelve deliberately broken copies passed the test suite. No version, license or notices. |
| One file, no boundaries | A 2,784-line module with no types. Ten of its 14 sections call the kernel. |
| Whole-model work per action | Preview, display, snapping and saving each touch the whole model. A push/pull preview takes 148 ms at 200 boxes. |
| A massing tool, not yet a project tool | 17 of 102 expected capabilities are present. Of the other 85, 32 wait on a document model change. |
| Built for one kind of user | No button works from the keyboard. There is no help. A decimal comma draws the wrong size. |
| No way in for programs or people | No programming interface, no events, no agent entry point, no sharing. |

The 18 critical findings describe five defects: the saved copy can be overwritten, autosave fails silently, file text becomes markup, a bad file blocks start-up, and files are accepted unchecked.
Phase 0 fixes them first ([D001](D001-stabilization.md), [D011](D011-file-format.md)).

## Product direction

**Plumbline is a direct 3D modeler for architects, from first massing to a dimensioned model and the pictures that present it.**
It runs in a browser tab, keeps work on the user's device, and exchanges files with the CAD and BIM tools around it.
Scaled drawings come later. Construction drawings are finished in other tools.

Plumbline will:

- model exactly, with familiar gestures, on a geometry kernel;
- organize a building: nested components, tags, levels;
- open it up: sections, hidden parts, interiors;
- make pictures of any view, also to scale;
- read and write STEP, STL and glTF, and read DXF and IFC;
- be driven by the user's scripts and agents, several at once, and by extensions the user lets in;
- let people share, comment and edit together;
- in the end, print drawings, read SketchUp and DWG files, and write IFC.

## Design rules

Every sub-design follows these rules, or says in its Decisions table why not.

1. **The user's work comes first.** No action loses work silently. Every failure to save is visible.
2. **Local first.** The application is static files and works offline. Anything that uses a network is optional, visible and deployed separately.
3. **Familiar first.** Where users of SketchUp have a habit (a key, a gesture, a word), Plumbline matches it, without copying branding or artwork.
4. **The kernel makes all geometry, behind one adapter.** Only the adapter imports the kernel.
5. **One write path.** Every change to a document is a command: plain data, checked, atomic, undoable and recorded. Tools, menus, scripts, agents and collaborators use it.
6. **One change record.** Every transition of a document (commit, undo, redo, restore, remote change) emits one record of what changed. Display, storage, history, events and collaboration follow the message that carries it.
7. **The core is headless.** Kernel adapter, document model, commands and formats run without a page, in Node or a worker. The client reaches them only through plain data and promises.
8. **Three kinds of state.** Document state travels in the file and changes only by command; units and precision are document settings. Device preferences persist per browser. Session state (selection, edit context, camera, active tool) never enters the file; a host may remember it per browser. A command names what it acts on and never reads the session.
9. **Files are a contract.** Every release opens every file an earlier release wrote. Unknown data is preserved. Nothing read from outside is trusted.
10. **Declared once.** Each command, query, event, action, tool, snap, format, panel, preference and message is declared in one typed table in code. Menus, help and the scripting and agent references are generated from the tables. Run-time registration arrives only with extensions ([D030](D030-extensions.md)).
11. **Measured and gated.** Each design states budgets and tests. Nothing reaches users without passing them.
12. **For everyone.** Every action is reachable by keyboard and name. Every text shown comes from one catalog.

## Target architecture

```mermaid
flowchart TB
    subgraph hosts[Hosts supply storage, clock and ids]
        app[Browser app]
        cli[Command line]
        agent[Agent server]
    end
    subgraph client[Interactive client, browser only]
        shell[Shell: actions, panels, help]
        tools[Tools and inference]
        view[View: scene, picking, styles]
        session[Session: selection, context, camera]
    end
    subgraph core[Headless core: page, worker or Node]
        api[Public API: commands, queries, events]
        commands[Commands: queue, transactions, history]
        formats[Formats: reader, writer, converters]
        document[Document model]
        adapter[Kernel adapter]
    end
    kernel[(Geometry kernel)]
    services([Optional services: share links, live editing])
    app --> client
    client --> api
    cli --> api
    agent --> api
    api --> commands
    api --> formats
    commands --> document
    formats --> document
    document --> adapter
    adapter --> kernel
    app -.-> services
```

Imports point downward only, and CI checks it ([D002](D002-architecture.md)).

| Layer | Holds | Design |
| --- | --- | --- |
| Kernel adapter | Every kernel call and workaround; the read model | D003 |
| Document model | Definitions, instances, document objects, settings | D010 |
| Formats | Strict reader, writer, migrations; importers and exporters | D011, D028 |
| Commands | Checking, queue, transactions, history, change records | D004 |
| Public API | Commands, queries and events, versioned | D029 |
| Session | Selection, edit context, camera, active tool | D002 |
| View | Scene, picking, styles | D007, D024 |
| Tools and inference | Tool state machines, snap providers, input devices | D014, D015, D023 |
| Shell | Actions, panels, menus, help, settings | D022, D026 |
| Hosts | Start-up, storage, clock, id source | D002, D012 |

### An edit, end to end

1. A tool, menu, script, agent or collaborator issues a command, such as `{ type: "push", face: { definition, kind, id, version }, distance }`.
2. The executor checks it against the command's schema and the document, then runs it on the core's one queue inside a transaction.
3. The command's handler calls kernel verbs through the adapter. If any step is refused, the transaction rolls back and the caller receives a coded refusal.
4. On success the transaction commits, becomes one step of the history, and emits one change record.
5. Subscribers act on the record: storage writes the step, the view redraws only what changed, and panels, scripts and sharing hosts receive an event.

### Core terms

The [glossary](../glossary.md) lists every term.

| Term | Meaning |
| --- | --- |
| Document | One project: identity, settings, definitions, instances and document objects. |
| Definition | One kernel model plus its attributes. The root is a definition. Today's code calls it a part. |
| Instance | A placement of a definition inside another: matrix, parent, name, attributes. Instances nest, and are records of their own, not part of a definition's geometry. |
| Component, group | What users see. A component is a named definition whose instances share it: editing one edits all. A group is placed once, and a copy of it is independent. Today's "group" behaves as a component. |
| Document object | Anything in a document that is not geometry, such as a tag, a scene or a dimension. |
| Entity reference | A face, edge or vertex named by definition id, entity id and the definition version it was read at, plus an instance path where placement matters. One resolver carries it forward through recorded lineage, or refuses it as stale. |
| Command | Plain data naming a change to a document and its arguments. |
| Action | What a user invokes by key, button or name. It may read the session. It issues commands or changes the session. |
| Transaction | One user-visible change: commands that succeed or fail together, and one undo step. |
| Change record | For each kind of thing (definition, instance, document object, setting), the ids added, changed and removed; what each touched entity became; and the kind of transition. It carries no state: patches for the client's copies travel with it (D003). |
| Definition version | A label a definition receives at each commit that changes it. Undo returns to the earlier label, so equal labels mean equal content. Stored bytes and a content hash are made later, when storage or sharing asks. |
| Document version | One version of each definition, plus the instances, document objects and settings. A named version is one the user labeled. "Revision" is kept for issued drawings. |
| Read model | Per definition, the plain data the client draws, picks and snaps against: display mesh, exact points, curves and planes, and what adjoins what. |

Three consequences:

- **The client holds no kernel object.** Code that runs at pointer rate reads only the read model, which the adapter patches from what each kernel frame re-emits. Every other read is a core query. Commands, queries and previews return promises, so the core can move to a worker when measurement says so ([D007](D007-performance.md)).
- **Undo puts back what a step changed.** Each transaction is kept as a *step*: each record that changed, before and after ([ADR-0047](../decisions/0047-undo-follows-stored-changes.md)). The kernel's own undo is a shortcut whose result is compared. On a 2,400-face definition it took 62 ms, about 86 with the comparison, and loading the stored records 308 ([study](../reviews/2027-01-history-and-sharing/README.md), headless Chromium).
- **Stored history is steps, never a log to replay.** Storage writes each step as it happens, and some versions whole ([D034](D034-history.md)). Replaying the edits of a 1,002-face model took 156 s; loading it, under 50 ms (COLLAB-8).

### Conventions

| Convention | Rule | Owner |
| --- | --- | --- |
| Units and frames | Meters, radians, Z up. A point is given in the frame of the definition it acts on. | D004 |
| Results | A command or query resolves to `{ ok, value, notices, error }`. An expected failure is a refusal with a code, never an exception, except in script text (D029). | D004, D009 |
| Identifiers | Random, minted by whoever creates the thing, never reused. Each session gives the kernel a unique writer. | D010 |
| Schemas | One schema source describes commands, files and messages. JSON Schema is the published form. | D002, D011 |
| Reference models | Budgets use two models. *House*: 20,000 faces in definitions, 2,000 instances. *Building*: 100,000 faces, 20,000 instances. Measured in Node (D007) and in browsers (D011). | D007 |

## The designs

[The roadmap](../roadmap.md) gives the order, the [documentation map](../README.md#designs-by-concern) the designs by concern.
D030 and D033 are *direction designs*, detailed only when their trigger is met.

| ID | Design | Phase | What it proposes |
| --- | --- | --- | --- |
| | **Foundations** | | |
| [D001](D001-stabilization.md) | Stabilization | 0 | Fix what loses work, corrupts edits or trips a newcomer, before restructuring. |
| [D002](D002-architecture.md) | Code architecture | 1 | Typed layers with a headless core. Language and build rules. |
| [D003](D003-kernel-boundary.md) | Kernel boundary | 0 to 1 | One adapter, contract tests, gated upgrades. |
| [D004](D004-command-model.md) | Command model | 1 | Every change is a checked, atomic, undoable command. |
| [D005](D005-quality-engineering.md) | Quality engineering | 0 to 1 | Tests that catch breakage, required before merge. |
| [D006](D006-release-delivery.md) | Release and delivery | 0 to 2 | Versions, license, gated deployment, offline install, safe updates. |
| [D007](D007-performance.md) | Performance | 1 to 3 | Budgets, benchmarks, work proportional to what changed. |
| [D008](D008-security-privacy.md) | Security and privacy | 0 to 2 | Threat model, rules for every input, isolation, a privacy promise. |
| [D009](D009-errors-recovery.md) | Errors, messages and recovery | 1 | One message catalog, visible failure, safe start, recovery. |
| | **Data** | | |
| [D010](D010-document-model.md) | Document model | 1 to 2 | Definitions, nested instances, document objects, references that survive edits. |
| [D011](D011-file-format.md) | File format | 0 to 2 | A strict reader, then a versioned, compact container with migrations. |
| [D012](D012-storage.md) | Storage | 2 | Document library, crash-safe autosave, save in place. |
| [D034](D034-history.md) | History | 1 to 2 | Undo past saving and opening. |
| | **Modeling** | | |
| [D013](D013-units-typed-input.md) | Units and typed input | 0 to 3 | One grammar for lengths, angles and counts. Typed values bound to their edit. |
| [D014](D014-inference-guides.md) | Inference, guides and axes | 3 | More inferences, guides as objects, drawing axes that turn. |
| [D015](D015-modeling-tools.md) | Modeling tools | 0 to 4 | A tool contract. Mirror, revolve, rounds, edge offset, walls. |
| [D016](D016-objects.md) | Objects | 3 to 4 | Nesting, outliner, tags and levels, hide and lock, clipboard, library. |
| [D017](D017-sections.md) | Section planes | 4 to 7 | Cut the model to work inside. Filled cuts. Level plans. |
| [D018](D018-materials.md) | Materials | 2 to 4 | Named materials that survive edits and travel in exports. |
| [D019](D019-annotations-quantities.md) | Dimensions, text and quantities | 3 to 4 | Annotations anchored to geometry. Schedules. |
| [D020](D020-views-scenes.md) | Views, scenes and sun | 3 to 4 | Parallel views, true elevations, walking inside, scenes, sun. |
| [D021](D021-drawings-output.md) | Drawings and output | 0 to 7 | Pictures, then scaled views and sheets. |
| | **Experience** | | |
| [D022](D022-interface-shell.md) | Interface shell | 3 | Actions, layout, panels, menus, command palette, settings. |
| [D023](D023-touch-pen-trackpad.md) | Trackpad, touch and pen | 3 to 4 | Trackpad first, then review on tablets and phones, then touch modeling. |
| [D024](D024-visual-design-rendering.md) | Visual design and rendering | 3 | Design tokens, lighting, outlines, highlights, display styles. |
| [D025](D025-accessibility-i18n.md) | Accessibility and languages | 3 | Keyboard and screen-reader access, contrast, one text catalog. |
| [D026](D026-help-onboarding.md) | Help and onboarding | 3 | Tool instructor, shortcut sheet, walk-through and help pages in the app. |
| [D027](D027-documentation-system.md) | Documentation system | 0 to 3 | User guide, registers, generated reference, checks in CI. |
| | **Platform** | | |
| [D028](D028-interoperability.md) | Interoperability | 3 to 7 | Reference content to trace over, imports, exports with loss reports. |
| [D029](D029-scripting-headless.md) | Scripting and headless runtime | 1 to 5 | A versioned public API, macros, a console, a command-line tool. |
| [D030](D030-extensions.md) | Extensions | 5 | Direction: what to keep open for third-party code. |
| [D031](D031-agents.md) | Agent integration | 2 to 5 | An agent server on files, and agents connected to the open document. |
| | **Collaboration** | | |
| [D032](D032-sharing-history.md) | Sharing and version history | 6 | Version history, compare and merge, view-only links, comments. |
| [D033](D033-realtime-collaboration.md) | Real-time collaboration | 6 | Direction: co-editing by steps in one order. |

## Order of work

Work falls into eight phases, each ending in a state worth shipping, with an exit test.
A design can span phases: each of its work items names one.

```mermaid
flowchart LR
    p0[0 Safe ground] --> p1[1 Foundations] --> p2[2 Durable documents]
    p2 --> p3[3 Fluent modeling] --> p4[4 Project work]
    p3 --> p5[5 Open platform]
    p4 --> p6[6 Working together]
    p4 --> p7[7 Paper and converters]
```

| Phase | Outcome | Exit test |
| --- | --- | --- |
| 0 Safe ground | No known way to lose work. Every merge is tested before it deploys. | The suite fails on page errors and on each seeded defect (D005). CI gates `main`. The five critical defects are fixed with regression tests. Every file passes a strict reader. License, notices and a version stamp ship. |
| 1 Foundations | A typed, layered codebase with one write path. Structure changes; behavior does not. | The core runs headless. Only the adapter imports the kernel. Every tool commits through commands that name their targets. Refusals show cataloged messages. |
| 2 Durable documents | Documents with identity, nesting and settings, a versioned format, safe storage. | Version 1 files migrate. Version 2 passes the same reader. A document library replaces the single slot, and two tabs cannot overwrite each other. |
| 3 Fluent modeling | Everyday modeling is precise, fast, organized, discoverable and accessible. | The sample house is traced from a scaled image, edited inside with nesting, hide and tags, and exported as a picture of its front at 1:100. Budgets hold at the House reference model, heap growth excepted (D007). Every action works from the keyboard. Help ships with the app. |
| 4 Project work | A real project can be modeled, documented, exchanged and reviewed. | A sample project is cut open, dimensioned and shown in pictures, round-trips its exchange formats, and can be reviewed on a tablet. |
| 5 Open platform | Programs drive Plumbline through a stable API. | Public API 1.0, a command-line tool and an agent server, each with tests. |
| 6 Working together | People share, comment and keep versions. | A reviewer opens a shared link and comments. Two versions are compared and merged. Live editing is built only after its full design is accepted. |
| 7 Paper and converters | Drawings on paper, and files of other programs. | The sample project yields dimensioned plans, sections and elevations on sheets. A SketchUp and a DWG file come in and an IFC file goes out, each with a loss report. |

- **Early items.** Fixes that need no foundation come in Phase 0, most in D001, a few from later designs (D008, D013, D015, D021). Phase 1 changes structure, messages, safe start and model health (D009), and undo (D004, D013).
- **Experimental before stable.** The headless command interface is experimental from Phase 1, because tests drive it. Phase 5 declares it stable.
- **Later phases stay coarse.** Work items from Phase 4 on are split when their design is accepted for building. One that waits for the owner or a kernel release (D015-12, D023-6, D023-7) does not hold its phase open.

## Decisions for the owner

Each sub-design lists its own narrower questions.

| # | Question | Recommendation | Answer | Shapes |
| --- | --- | --- | --- | --- |
| 1 | Should Plumbline stop at a model and pictures, or also print the scaled drawings a planning or permit application needs? | Print them, generated from the model. Not drafting, not BIM authoring. | Model and pictures for now, printing later, 2027-01-01. [ADR-0037](../decisions/0037-models-and-pictures-first.md) | D019, D021, D028 |
| 2 | Is "your work stays on your device unless you choose to send it" a written promise? | Yes. Optional services, such as share links, are then opt-in, deployed separately and never needed for single-user work. | Yes, 2026-12-31. [ADR-0014](../decisions/0014-work-stays-on-the-device.md) | D008 to D010, D020, D031 to D033 |
| 3 | TypeScript, or plain JavaScript with checked type comments? | TypeScript limited to syntax that can be erased, shipped as static files. The founding brief said plain JavaScript. | Yes, TypeScript, 2027-01-01. [ADR-0024](../decisions/0024-typescript-sources-and-a-two-stage-build.md) | D002, D005 |
| 4 | Which license, and are outside contributions wanted? | Apache-2.0, like the kernel, and contributions with a sign-off. | As recommended, 2026-12-31. [ADR-0015](../decisions/0015-apache-license-and-sign-off.md) | D006 |
| 5 | Is there a channel to the kernel's maintainers? | The designs assume gaps are reported upstream with runnable cases, and security gaps privately, SEC-4 and KB-16 first. | Yes, 2026-12-31 | D003 |
| 6 | Which browsers and devices are supported? | Current desktop Chrome, Edge, Firefox and Safari, with trackpads. Tablet and phone for review in Phase 4. Full touch editing is decided after that. | As recommended, 2026-12-31. [ADR-0016](../decisions/0016-four-desktop-browsers.md). Touch editing stays open. | D005, D006, D023, D025 |
| 7 | What model size must stay smooth? | Smooth at 20,000 faces (House), workable at 100,000 (Building). | As recommended, 2027-01-01. [ADR-0035](../decisions/0035-smooth-at-20000-faces.md) | D007, D011, D012 |
| 8 | May the founding brief be reopened: nested groups, guides, section planes, copies of loose geometry that become a group, and New as an undo step? | Yes, all five. Real projects need them. | As recommended, 2027-01-01. [ADR-0036](../decisions/0036-beyond-the-founding-brief.md) | D010, D012, D014, D016, D017 |
| 9 | Feet and inches first, or defaults by locale? | Defaults by locale, with both systems first-class. | By region, 2026-12-31. [ADR-0017](../decisions/0017-units-follow-the-region.md) | D013, D025 |
| 10 | How do SketchUp and DWG files get in, and must IFC go out? | By conversion outside Plumbline, to Collada or glTF and to DXF. IFC is read as context; no kernel package writes it. | A converter for each, later, 2027-01-01. [ADR-0038](../decisions/0038-a-converter-for-each-foreign-format.md) | D021, D028 |
| 11 | Keep the tool names Push/Pull, Follow Me and Tape Measure, which another product also uses? | Keep them: users look for these words. The owner may want a legal view. | Keep for now, 2027-01-01. [ADR-0039](../decisions/0039-tool-names-stay.md) | D015, D026 |
| 12 | Is sharing without simultaneous editing enough for the first years? | Yes. Build links, comments and version history first. Design live editing in full only when they are in use. | Later, but a goal that early work keeps open, 2027-01-01. [ADR-0040](../decisions/0040-editing-together-is-a-goal.md) | D032, D033 |
| 13 | How far are programs let in at first? | User scripts, and a local agent server driven by the user's own agent. An in-app assistant and third-party extensions wait for their own decisions. | More: several agents at once, and extensions that the user authorizes, 2027-01-01. [ADR-0041](../decisions/0041-own-scripts-agents-and-extensions.md) | D026, D029 to D031 |
| 14 | At which web address will Plumbline live for good? | Choose one the owner controls before Phase 2. Documents kept in the browser belong to the address. | None for good: the address may change, and work has to follow it, 2027-01-02. [ADR-0048](../decisions/0048-the-web-address-may-change.md) | D006, D012, D032 |

## Not planned

| Not planned | Why |
| --- | --- |
| Photorealistic rendering | Export glTF with materials to a renderer instead. |
| BIM authoring, analysis and compliance | They replace direct modeling with forms and carry liability. Tags, properties and reading IFC cover the need. |
| General 2D drafting | Drawings are generated from the model. Detail is added elsewhere through DXF. |
| Freeform surfaces, sculpting, general fillets | Outside the kernel's scope by its own decision (KC-15). |
| In-house readers for undocumented formats, except SketchUp and DWG | Upkeep never ends. Use exchange formats. |
| Extension store, accounts for single-user work, usage analytics | Each needs a service or breaks the privacy promise. |
| Native desktop and mobile applications, virtual reality | The installable web app is the one product. |
| Terrain from contours, point clouds | Import site context as reference content (D028). Revisit after Phase 4. |
| Fabrication checks and folding | No current use (KB-15). Flat-pattern export stays (D021). |
| Translation workflow, right-to-left layout | One text catalog from the start (D025). The rest waits for a second language. |

## Program risks

| Risk | Response |
| --- | --- |
| The kernel is experimental until 2027-Q2 and has one maintainer (KC-2, KC-7). | Adapter, contract tests, exact pins, early warning from the kernel's newest source, stored file fixtures and a STEP copy inside archive files (D003, D011). No copy of the source ([ADR-0049](../decisions/0049-no-copy-of-the-kernel-source.md)). |
| The plan is years of work for a small team. | Phases with exit tests. Designs accepted phase by phase. |
| Foundations starve visible progress. | Early items in Phase 0, pictures among them. Phase 3 opens with tracing. |
| Restructuring breaks working behavior. | The suite is hardened before the first fix (D005). Each step ships on its own. |
| The read model or a worker proves too costly. | A Phase 1 spike ([D003](D003-kernel-boundary.md)) decides before tools depend on it. The asynchronous interface holds either way. |

## Changes after acceptance

| Date | Change | Agreed |
| --- | --- | --- |
| 2027-01-01 | The owner's answers to questions 3, 7, 8 and 14 are filled in. Questions 1, 10, 11, 12 and 13 stay open: they shape only designs that are still proposed. This is a cautious reading and not the owner's words, which can also be read as accepting those recommendations. The owner is asked to confirm. Two sentences that the glossary and the designs index repeat are gone or shorter, to stay within the word limit. | The owner answered "Yes, go straight on", which accepts this overview with its recommendations, and "Yes, TypeScript". |
| 2027-01-01 | The owner's answers to questions 1, 10, 11, 12 and 13 are filled in, each with its decision record. What follows from them has changed: the product direction, the exit tests of Phases 3 and 4, the new Phase 7, and the row on undocumented formats under "Not planned". The section on the state at the review is shorter, to stay within the word limit, and the risk that only Chromium was tried is gone, because every change is now tested in Firefox and WebKit too. | The owner's answers of 1 January 2027, quoted in [ADR-0037](../decisions/0037-models-and-pictures-first.md) to [ADR-0041](../decisions/0041-own-scripts-agents-and-extensions.md). |
| 2027-01-01 | The row "Component, group" says that a copy of a group is independent, where it said that copies share until one is edited. | The owner answered "yes change D010 and D016 as you suggest". [ADR-0042](../decisions/0042-a-group-is-placed-once.md). |
| 2027-01-02 | The table of designs gains the row of [D034](D034-history.md), and the row of D012 no longer names local history, which is D034's. The row of D033 says "steps in one order", where it said "ordered commits". The header counts D034 too. | A correction of the table. Both designs are still Proposed, and only the owner accepts them. |
| 2027-01-02 | Undo puts back the records that a step changed, and the kernel's undo is a compared shortcut. Before, undo used the kernel's history first, and stored definition versions where that could not serve. Stored history is steps, with some versions whole, where it was document versions. Changes two consequences under "Core terms", two points of "An edit, end to end", and the end of rule 6, which said that display, storage and the others are driven by the change record alone. The step that storage keeps comes beside the record, in the same message (D004). The times are those of the new study, in a browser, and replace 5 and 160 ms, which were measured in Node. The row of D034 names its two phases. A sentence on the command log, which D004 repeats, is gone. | The owner answered "Yes" to changing D000, D003, D004, D005 and D010 for the new undo. [ADR-0047](../decisions/0047-undo-follows-stored-changes.md). |
| 2027-01-02 | The answer to question 14 has changed: no address is chosen for good. Before, the recommendation was accepted and the address was open. | The owner answered "Why does this matter? I may change the url in the future." [ADR-0048](../decisions/0048-the-web-address-may-change.md). |
| 2027-01-02 | The risk about the kernel's one maintainer no longer names a mirror of its source, but the early warning. | The owner answered "Why do you need a copy? You should have access to the full source history in the repo." [ADR-0049](../decisions/0049-no-copy-of-the-kernel-source.md). |
