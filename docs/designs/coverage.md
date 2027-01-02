# Coverage: which design addresses each review finding

`npm run update:docs` fills the tables of findings from the designs' "Addresses" lines.
It covers the [application review of December 2026](../reviews/2026-12/README.md): 356 findings in 18 reports.
The first design listed owns the finding. Others take it into account.

| | Findings |
| --- | --- |
| Addressed by a design | 354 |
| No action needed | 1 |
| Not planned | 1 |

## Where a design departs from the review

These findings are addressed, but not in the way the review recommended.

| Finding | Design | What the design does instead |
| --- | --- | --- |
| COLLAB-5 | [D010](D010-document-model.md) | The root gets a random id, not a reserved one, so that a command queued for a replaced document finds no root to change (decision 1). |
| BUG-6 | [D010](D010-document-model.md) | A stretch stays in the placement, and each edit is made true in the stretched copy (decision 7). |
| UX-8 | [D009](D009-errors-recovery.md) | Errors appear in a status line that wraps and is never hidden, not beside the cursor (decision 3). |
| OPS-13 | [D009](D009-errors-recovery.md) | An opt-in count of crashes is recommended against, because it needs a service (decision 7). |
| ARCH-20 | [D009](D009-errors-recovery.md) | A result carries a code and data only. The sentence is made where it is shown (decision 1). |
| SEC-4 | [D008](D008-security-privacy.md) | A browser worker cannot be given a memory limit, so size and count limits bound memory there. Only Node sets a cap. |
| SEC-13 | [D008](D008-security-privacy.md) | Policy violations are not collected, because that needs a service. Tests fail on one instead. |
| IO-12 | [D008](D008-security-privacy.md) | The page's policy stays closed to blob addresses: pictures are decoded from their bytes. |
| ECO-7 | [D008](D008-security-privacy.md) | WebAssembly is allowed only in the runner's worker, never in the page. |
| A11Y-15 | [D013](D013-units-typed-input.md) | Units stay a document setting without a personal override, one notice replaces the first-run question, and digits are never grouped (decisions 3 and 7). |
| FEAT-13 | [D013](D013-units-typed-input.md) | No settings for angle and area, and no arithmetic in typed values (decision 6). |
| DATA-15 | [D013](D013-units-typed-input.md) | No unit stamp inside the file: the published schema says that lengths are meters. |
| UX-14 | [D013](D013-units-typed-input.md) | A finished chain of lines takes no typed correction, because that would open the face it closed. |
| BUG-20 | [D014](D014-inference-guides.md) | Hidden points are found by exact distance, not by face identity, which changed no result (decision 3). |
| BUG-23 | [D014](D014-inference-guides.md) | Near the line of sight the pointer gives no distance, instead of a capped one (decision 4). |
| FEAT-4 | [D014](D014-inference-guides.md) | The drawing axes are session state. They reach the file only as the axes of a group made while they are turned (decision 5). |
| BUG-3 | [D015](D015-modeling-tools.md) | Follow Me is rebuilt, instead of moving the split point (decision 2). |
| BUG-16 | [D015](D015-modeling-tools.md) | A profile more than 1 degree off square is refused, never projected. |
| UX-6 | [D015](D015-modeling-tools.md) | The message names the group and a double-click enters it, instead of a button in the message (decision 8). |
| FEAT-11 | [D015](D015-modeling-tools.md) | Explode itself takes any group, instead of a separate Ungroup command (decision 4). |
| FEAT-12 | [D015](D015-modeling-tools.md) | Ellipses, freehand curves, lofts and similar shapes wait until users ask. |
| KA-11 | [D015](D015-modeling-tools.md) | Bridges, domes and lofts wait until users ask. |
| ARCH-15 | [D015](D015-modeling-tools.md) | Today's tool protocol is replaced by one function per tool, not written down as it stands (decision 1). |
| UX-20 | [D016](D016-objects.md) | Outliner rows sort by name and cannot be reordered by hand. |
| IO-14 | [D016](D016-objects.md) | The clipboard carries a small document in the file format's written form, not plain JSON (decision 7). |
| FEAT-6 | [D016](D016-objects.md) | Loose copies always stay loose, not only on the same body, and none becomes a group (decision 8, [ADR-0051](../decisions/0051-no-automatic-groups.md)). |
| KA-5 | [D018](D018-materials.md) | Plumbline's tables stay the store of paint, even if the kernel gains a verb that sets it (decision 2). |
| VIS-26 | [D018](D018-materials.md) | Translucent faces are sorted by object and material, not one by one (decision 7). |
| ARCH-8 | [D018](D018-materials.md) | One attribute rule carries paint through every command, instead of a color function beside each one. |
| VIS-10 | [D020](D020-views-scenes.md) | The depth range follows the model's size, instead of a reversed depth buffer (decision 3). |
| FEAT-15 | [D020](D020-views-scenes.md) | The last camera is not written to the file. A document opens on the browser's remembered view, else its first scene. |
| A11Y-17 | [D022](D022-interface-shell.md) | Letter shortcuts keep working outside text fields and lists. An editor and an off switch meet the rule (decision 6). |
| VIS-19 | [D022](D022-interface-shell.md) | The layout folds by what fits, not at fixed widths, and there are eight menus with familiar names (decisions 3 and 5). |
| API-10 | [D022](D022-interface-shell.md) | Actions have a table of their own beside the command table, because a command never reads the session (decision 1). |
| A11Y-9 | [D024](D024-visual-design-rendering.md) | One axis palette with letters, and no alternative palette (decision 5). |
| VIS-1 | [D024](D024-visual-design-rendering.md) | Three lights replace the suggested values, which would have left two walls equal. |
| VIS-5 | [D024](D024-visual-design-rendering.md) | The style in use is session state. A scene saves it. |
| VIS-9 | [D024](D024-visual-design-rendering.md) | The ground hides nothing, as in SketchUp, so buried parts stay in full view (decision 6). |
| VIS-11 | [D024](D024-visual-design-rendering.md) | Outlines come from the line shader, not from a second drawing pass (decision 2). |
| VIS-17 | [D024](D024-visual-design-rendering.md) | Blue marks both the Z axis and selection. Form tells them apart. |
| KB-2 | [D028](D028-interoperability.md) | Pictures and PDF come first, because tracing needs no kernel work (decision 1). |
| KB-8 | [D028](D028-interoperability.md) | IFC is read as context and never written, and SketchUp and DWG files come in by conversion (decision 7). |
| IO-7 | [D028](D028-interoperability.md) | Separate printed bodies go out as 3MF or by selection, not as one STL file per body. |
| IO-10 | [D028](D028-interoperability.md) | The kernel's own files are not accepted: STEP carries the same shapes. |
| KB-6 | [D028](D028-interoperability.md) | Missing IFC colors are listed in the loss report, not looked up in the source file. |
| API-13 | [D029](D029-scripting-headless.md) | Programs get no kernel access at all, not even marked unstable. A missing verb becomes a command. |
| COLLAB-11 | [D032](D032-sharing-history.md) | Merged edits are never run again. A solid both people changed is merged from its records, and a question is asked when a check fails (decisions 1 and 2). |
| KA-14 | [D032](D032-sharing-history.md) | Document versions rest on Plumbline's own labels, not on the kernel's version numbers. |
| KC-12 | [D031](D031-agents.md) | Agents get Plumbline's own codes and sentences, as scripts and users do, not the kernel's. |
| KB-7 | [D031](D031-agents.md) | One option runs any command on copies and reports what it would do, instead of a dry run in each command. |
| FEAT-1 | [D017](D017-sections.md) | On screen a cut is worked out from the display data, in milliseconds. The kernel cuts only for drawings, where it is exact and slow. |
| UX-19 | [D019](D019-annotations-quantities.md) | No automatic floor area, because Plumbline cannot tell a floor from a flat roof. The total comes from areas the user names. |
| FEAT-7 | [D019](D019-annotations-quantities.md) | A list exported by group and tag becomes a saved schedule of objects, components, materials, tags, levels or named areas. Any schedule exports as CSV. |
| UX-17 | [D023](D023-touch-pen-trackpad.md) | Phones are for review only, with one bar and a sheet. No Undo is shown there, because nothing can be edited. |
| A11Y-26 | [D023](D023-touch-pen-trackpad.md) | The browser's own click count is used for a mouse only. The input layer counts taps itself. |
| UX-3 | [D023](D023-touch-pen-trackpad.md) | The keypad and touch bar are designed as recommended, but built for tablets only, and only if owner decision 6 chooses touch editing. |
| A11Y-3 | [D023](D023-touch-pen-trackpad.md) | The keypad and touch bar are designed as recommended, but built for tablets only, and only if owner decision 6 chooses touch editing. |
| A11Y-5 | [D025](D025-accessibility-i18n.md) | One announcer speaks for every message, instead of the visible status line being read out, so that nothing is spoken twice. |
| A11Y-14 | [D025](D025-accessibility-i18n.md) | Messages and loose texts live in one catalog. Titles and summaries stay in the rows of their tables, which give them ids. |
| API-11 | [D030](D030-extensions.md) | Extensions cannot add snap providers, which run at every pointer move. For file formats they supply a converter to or from a format Plumbline knows. |
| IO-9 | [D021](D021-drawings-output.md) | PNG, SVG, PDF and DXF do not come together: PNG in Phase 0, PDF and SVG in Phase 3, DXF in Phase 4. PDF and SVG are written by a small module of our own, because the kernel's writer cannot print accented letters. |
| FEAT-2 | [D021](D021-drawings-output.md) | The export formats are spread over three phases, as for IO-9. |
| VIS-13 | [D021](D021-drawings-output.md) | Phase 0 exports a picture at the size of the view on screen. Size, style and transparency come in Phase 4. |
| KA-12 | [D021](D021-drawings-output.md) | Only its drawing part is taken up here. STEP import is D028-8, and checks for fabrication are not planned. |
| COLLAB-7 | [D033](D033-realtime-collaboration.md) | Edits are not replayed at all, not even as an optimization, until one log gives equal results in three browsers and Node. |
| COLLAB-13 | [D033](D033-realtime-collaboration.md) | People on different releases may edit together, because state is sent and not commands. The versions a file names as required decide who may. |
| COLLAB-14 | [D033](D033-realtime-collaboration.md) | Each browser checks a commit as it checks a file, but a corner that lies off its face gives a notice, not a refusal. |
| COLLAB-17 | [D033](D033-realtime-collaboration.md) | Tolerances are a document setting that travels with the document, not part of a session handshake. |
| UX-11 | [D026](D026-help-onboarding.md) | Short help comes from the declaration tables and long help from the user guide: two sources, not one. |
| DOCS-4 | [D026](D026-help-onboarding.md) | Short help comes from the declaration tables and long help from the user guide: two sources, not one. |
| DOCS-9 | [D026](D026-help-onboarding.md) | Bindings stand in three tables (actions, tools, gestures), not one. A test finds a held key, double-click or camera gesture without a row. |
| A11Y-21 | [D026](D026-help-onboarding.md) | Help is opened in two ways: the instructor panel for short help, F1 for the full page. |

## ARCH: Architecture and maintainability

[Report](../reviews/2026-12/reports/ARCH.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| ARCH-1 | critical | The single autosave slot is overwritten by whichever document is open | [D001](D001-stabilization.md), [D012](D012-storage.md) |
| ARCH-2 | high | A typed value after a commit can revert the step or edit a different object | [D001](D001-stabilization.md), [D004](D004-command-model.md), [D013](D013-units-typed-input.md) |
| ARCH-3 | high | Data read from a file is not validated, and one field reaches `innerHTML` | [D001](D001-stabilization.md), [D011](D011-file-format.md), [D008](D008-security-privacy.md) |
| ARCH-4 | high | The application is one module that wires the page while it is imported | [D002](D002-architecture.md), [D005](D005-quality-engineering.md) |
| ARCH-5 | high | The document layer calls the interface, and a display error can fail a committed edit | [D002](D002-architecture.md), [D004](D004-command-model.md), [D009](D009-errors-recovery.md) |
| ARCH-6 | high | There is no boundary around a kernel whose whole API is experimental | [D003](D003-kernel-boundary.md), [D002](D002-architecture.md) |
| ARCH-7 | high | Entities are named by bare ids, and the context is read when an operation is called | [D010](D010-document-model.md), [D004](D004-command-model.md) |
| ARCH-8 | medium | Paint is lost in Booleans, Explode and Follow Me | [D018](D018-materials.md), [D003](D003-kernel-boundary.md) |
| ARCH-9 | medium | A start-up failure leaves "Loading the kernel…" on screen for good | [D001](D001-stabilization.md), [D009](D009-errors-recovery.md) |
| ARCH-10 | medium | Undo depth rests on unwritten kernel behavior and is not what the README says | [D004](D004-command-model.md), [D003](D003-kernel-boundary.md) |
| ARCH-11 | medium | The edit queue's rules are never exercised, and misuse succeeds silently | [D004](D004-command-model.md), [D002](D002-architecture.md), [D005](D005-quality-engineering.md) |
| ARCH-12 | medium | Display buffers are rebuilt whole on every commit and read back as model data | [D007](D007-performance.md), [D003](D003-kernel-boundary.md), [D002](D002-architecture.md) |
| ARCH-13 | medium | The eight workarounds are marked but not isolated, and two are written three times | [D003](D003-kernel-boundary.md), [D002](D002-architecture.md) |
| ARCH-14 | medium | There are no types and no written contracts for shared shapes | [D002](D002-architecture.md), [D005](D005-quality-engineering.md) |
| ARCH-15 | medium | Tools follow an unwritten protocol and reach into the framework | [D015](D015-modeling-tools.md), [D002](D002-architecture.md) |
| ARCH-16 | medium | Shared mutable state has no owner and no change notification | [D002](D002-architecture.md), [D004](D004-command-model.md) |
| ARCH-17 | medium | `window.plumbline` exposes live internals and is the only programmatic surface | [D029](D029-scripting-headless.md), [D002](D002-architecture.md), [D008](D008-security-privacy.md) |
| ARCH-18 | medium | Five functions carry most of the branching, and the style is dense | [D002](D002-architecture.md), [D005](D005-quality-engineering.md) |
| ARCH-19 | medium | The build ships source as written, and there is no pipeline around it | [D002](D002-architecture.md), [D006](D006-release-delivery.md), [D005](D005-quality-engineering.md) |
| ARCH-20 | low | Errors lose their code and are handled in several ways | [D009](D009-errors-recovery.md), [D003](D003-kernel-boundary.md), [D004](D004-command-model.md) |
| ARCH-21 | low | Tolerances and scene colors are inline literals | [D002](D002-architecture.md), [D024](D024-visual-design-rendering.md) |
| ARCH-22 | low | Small leftovers mislead a reader | [D002](D002-architecture.md), [D003](D003-kernel-boundary.md) |
| ARCH-23 | medium | A refused multi-step edit can leave the undo list out of step with the model | [D001](D001-stabilization.md), [D004](D004-command-model.md), [D003](D003-kernel-boundary.md) |
| ARCH-24 | low | Group definitions are never removed | [D010](D010-document-model.md), [D007](D007-performance.md) |

## BUG: Correctness and robustness

[Report](../reviews/2026-12/reports/BUG.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| BUG-1 | critical | A link, a second tab, New or an unreadable autosave destroys the saved model | [D001](D001-stabilization.md), [D012](D012-storage.md) |
| BUG-2 | high | Typing a copy count after the copy was undone, or after New, freezes the display | [D001](D001-stabilization.md), [D013](D013-units-typed-input.md), [D004](D004-command-model.md) |
| BUG-3 | high | Follow Me returns a wrong solid when its hidden join is near a corner | [D015](D015-modeling-tools.md), [D001](D001-stabilization.md), [D003](D003-kernel-boundary.md) |
| BUG-4 | high | A number typed after leaving a group edits a different object | [D001](D001-stabilization.md), [D004](D004-command-model.md), [D013](D013-units-typed-input.md) |
| BUG-5 | medium | A refused correction can lose the edit it was correcting and skew undo | [D001](D001-stabilization.md), [D004](D004-command-model.md) |
| BUG-6 | high | Groups stretched on one axis give wrong measurements and off-face drawing | [D010](D010-document-model.md), [D001](D001-stabilization.md), [D016](D016-objects.md) |
| BUG-7 | critical | Autosave fails without telling the user | [D001](D001-stabilization.md), [D012](D012-storage.md) |
| BUG-8 | high | Starting a two-finger orbit commits the edit in progress | [D001](D001-stabilization.md), [D023](D023-touch-pen-trackpad.md) |
| BUG-9 | high | Pushing a face beside another flat face leaves an open shell, unexplained | [D003](D003-kernel-boundary.md), [D001](D001-stabilization.md), [D009](D009-errors-recovery.md) |
| BUG-10 | medium | A double-click with one pixel of travel makes a small unwanted push | [D015](D015-modeling-tools.md), [D023](D023-touch-pen-trackpad.md) |
| BUG-11 | medium | Holding Ctrl switches copy on and off | [D001](D001-stabilization.md), [D015](D015-modeling-tools.md) |
| BUG-12 | medium | The camera cannot show very large or very small models | [D020](D020-views-scenes.md), [D024](D024-visual-design-rendering.md) |
| BUG-13 | medium | Common ways of writing a length are refused | [D013](D013-units-typed-input.md) |
| BUG-14 | critical | File contents are not checked, and one field is written into the page as markup | [D001](D001-stabilization.md), [D011](D011-file-format.md), [D008](D008-security-privacy.md) |
| BUG-15 | medium | Deleted groups keep their graphics buffers | [D007](D007-performance.md) |
| BUG-16 | medium | Follow Me accepts a slanted profile and changes its size | [D015](D015-modeling-tools.md), [D001](D001-stabilization.md), [D003](D003-kernel-boundary.md) |
| BUG-17 | medium | Shapes closed with arcs that touch a solid at a corner make no face | [D015](D015-modeling-tools.md), [D003](D003-kernel-boundary.md) |
| BUG-18 | medium | Delete, pressed while typing a number, deletes the selection | [D001](D001-stabilization.md), [D013](D013-units-typed-input.md) |
| BUG-19 | medium | Paint is lost in union, subtract, explode and Follow Me | [D018](D018-materials.md), [D003](D003-kernel-boundary.md) |
| BUG-20 | low | Snapping reaches through thin walls when the camera is far away | [D014](D014-inference-guides.md) |
| BUG-21 | low | Mirrored groups open and edit, but cannot be exported or combined | [D010](D010-document-model.md), [D015](D015-modeling-tools.md), [D028](D028-interoperability.md) |
| BUG-22 | low | Smaller defects | [D001](D001-stabilization.md), [D003](D003-kernel-boundary.md), [D009](D009-errors-recovery.md), [D015](D015-modeling-tools.md), [D016](D016-objects.md) |
| BUG-23 | medium | Looking along an axis, tiny movements make huge distances [added in verification] | [D014](D014-inference-guides.md), [D015](D015-modeling-tools.md) |
| BUG-24 | medium | One action with 48 or more filled holes empties the undo list [added in verification] | [D001](D001-stabilization.md), [D004](D004-command-model.md) |

## PERF: Performance baseline

[Report](../reviews/2026-12/reports/PERF.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| PERF-1 | critical | Autosave stops silently at about 900 boxes, and a reload restores an older model | [D001](D001-stabilization.md), [D012](D012-storage.md) |
| PERF-2 | critical | Visiting `?empty` or `?sample` replaces the autosaved model without any edit | [D001](D001-stabilization.md), [D012](D012-storage.md) |
| PERF-3 | high | Every push/pull preview re-runs the full edit on a copy and re-tessellates the whole part | [D007](D007-performance.md), [D004](D004-command-model.md) |
| PERF-4 | high | Snapping examines every point and edge on every pointer move, and mostly re-reads the view size | [D007](D007-performance.md), [D001](D001-stabilization.md), [D014](D014-inference-guides.md) |
| PERF-5 | medium | Kernel edit time grows with the whole part, so one large ungrouped model is the slowest way to work | [D007](D007-performance.md), [D003](D003-kernel-boundary.md) |
| PERF-6 | medium | Every commit rebuilds the display of every part, even when no geometry changed | [D007](D007-performance.md), [D004](D004-command-model.md) |
| PERF-7 | medium | Display buffers of groups that leave the document are never released | [D007](D007-performance.md) |
| PERF-8 | medium | The info panel recomputes whole-model volume before each edit is shown | [D007](D007-performance.md), [D001](D001-stabilization.md), [D019](D019-annotations-quantities.md) |
| PERF-9 | medium | Each placed group costs four draw calls, with no culling or instancing | [D007](D007-performance.md) |
| PERF-10 | medium | The file format costs about 5.6 KB per box and grows with editing history | [D011](D011-file-format.md), [D012](D012-storage.md) |
| PERF-11 | medium | The first visit spends two thirds of its start-up building the sample | [D007](D007-performance.md) |
| PERF-12 | low | The bundle holds the whole kernel, and named exports alone would not shrink it much | [D007](D007-performance.md), [D002](D002-architecture.md), [D028](D028-interoperability.md) |
| PERF-13 | low | Undo keeps whole documents, and the kernel keeps more history than the app can use | [D004](D004-command-model.md), [D007](D007-performance.md) |
| PERF-14 | medium | Undoing several steps in a row is slower than the edits were | [D007](D007-performance.md), [D004](D004-command-model.md), [D003](D003-kernel-boundary.md) |
| PERF-15 | low | The first use of each operation is much slower than later uses | [D007](D007-performance.md) |
| PERF-16 | medium | Every edit leaks memory through a chain of old display records in the kernel [added in verification] | [D007](D007-performance.md), [D003](D003-kernel-boundary.md) |

## SEC: Security and privacy

[Report](../reviews/2026-12/reports/SEC.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| SEC-1 | critical | A face color in an opened file becomes markup in the page | [D001](D001-stabilization.md), [D008](D008-security-privacy.md), [D011](D011-file-format.md) |
| SEC-2 | critical | One bad file can stop the app from starting on every later visit | [D001](D001-stabilization.md), [D009](D009-errors-recovery.md), [D012](D012-storage.md) |
| SEC-3 | critical | Following a link can destroy the saved model | [D001](D001-stabilization.md), [D012](D012-storage.md) |
| SEC-4 | high | A very small file freezes the tab | [D008](D008-security-privacy.md), [D003](D003-kernel-boundary.md), [D011](D011-file-format.md) |
| SEC-5 | critical | Documents are accepted without a schema, and some switch autosave off | [D011](D011-file-format.md), [D001](D001-stabilization.md), [D008](D008-security-privacy.md) |
| SEC-6 | medium | Whatever reaches `main` goes live unchecked | [D005](D005-quality-engineering.md), [D006](D006-release-delivery.md), [D008](D008-security-privacy.md) |
| SEC-7 | medium | The policy is good, but leaves navigation, styles and inline frames open | [D008](D008-security-privacy.md) |
| SEC-8 | medium | The policy exists only where the host sends it | [D008](D008-security-privacy.md), [D006](D006-release-delivery.md) |
| SEC-9 | medium | `window.plumbline` gives any script on the page full control | [D029](D029-scripting-headless.md), [D008](D008-security-privacy.md), [D002](D002-architecture.md) |
| SEC-10 | medium | Models sit unencrypted in storage shared by the whole origin | [D008](D008-security-privacy.md), [D012](D012-storage.md) |
| SEC-11 | medium | Licenses and a security contact are missing | [D006](D006-release-delivery.md), [D008](D008-security-privacy.md) |
| SEC-12 | low | No routine for dependency updates | [D006](D006-release-delivery.md) |
| SEC-13 | low | The bundle trips the policy at every start | [D008](D008-security-privacy.md), [D006](D006-release-delivery.md), [D003](D003-kernel-boundary.md) |
| SEC-14 | low | The app sends nothing to anyone | [D008](D008-security-privacy.md) |
| SEC-15 | low | Exports do not carry injected text | [D008](D008-security-privacy.md), [D028](D028-interoperability.md) |
| SEC-16 | medium | No test covers a hostile file or any security property [added in verification] | [D008](D008-security-privacy.md), [D005](D005-quality-engineering.md) |

## UX: Ease of use and interaction design

[Report](../reviews/2026-12/reports/UX.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| UX-1 | critical | Ordinary actions silently destroy the only copy of the user's work | [D001](D001-stabilization.md), [D012](D012-storage.md) |
| UX-2 | high | Nobody can tell where the work lives or whether it is saved | [D012](D012-storage.md), [D022](D022-interface-shell.md) |
| UX-3 | high | Touch users cannot type a size, copy, or lock an axis | [D023](D023-touch-pen-trackpad.md), [D013](D013-units-typed-input.md) |
| UX-4 | high | Starting a two-finger orbit commits the active tool | [D001](D001-stabilization.md), [D023](D023-touch-pen-trackpad.md) |
| UX-5 | high | `12'-6"` and other everyday lengths are rejected, and one form is misread | [D013](D013-units-typed-input.md) |
| UX-6 | high | Tools deny that a grouped face is a face | [D015](D015-modeling-tools.md), [D001](D001-stabilization.md), [D016](D016-objects.md), [D009](D009-errors-recovery.md) |
| UX-7 | medium | Holding Ctrl to copy can produce a move | [D001](D001-stabilization.md), [D015](D015-modeling-tools.md) |
| UX-8 | high | Messages truncate, go stale, drop their units, or never appear | [D009](D009-errors-recovery.md), [D022](D022-interface-shell.md), [D013](D013-units-typed-input.md) |
| UX-9 | medium | Subtract deletes the second group when nothing overlaps, and says nothing | [D001](D001-stabilization.md), [D015](D015-modeling-tools.md) |
| UX-10 | medium | No clipboard, duplicate or context menu | [D016](D016-objects.md), [D022](D022-interface-shell.md) |
| UX-11 | high | There is no help inside the application | [D026](D026-help-onboarding.md) |
| UX-12 | medium | Backspace while correcting a number deletes geometry | [D001](D001-stabilization.md), [D013](D013-units-typed-input.md) |
| UX-13 | medium | A stray digit or a focused menu turns shortcuts into something else | [D001](D001-stabilization.md), [D013](D013-units-typed-input.md), [D022](D022-interface-shell.md) |
| UX-14 | medium | Shapes cannot be corrected by typing after they are drawn | [D013](D013-units-typed-input.md), [D004](D004-command-model.md), [D015](D015-modeling-tools.md) |
| UX-15 | medium | Undo holds as few as 24 actions | [D004](D004-command-model.md), [D034](D034-history.md) |
| UX-16 | medium | Axis lock claims to act where it does nothing | [D014](D014-inference-guides.md), [D015](D015-modeling-tools.md) |
| UX-17 | medium | Phone and small-tablet layouts hide needed controls without a cue | [D023](D023-touch-pen-trackpad.md), [D022](D022-interface-shell.md) |
| UX-18 | medium | Top, Front and side views are perspective only | [D020](D020-views-scenes.md) |
| UX-19 | medium | The info panel misreports the model and cannot be edited | [D019](D019-annotations-quantities.md), [D022](D022-interface-shell.md), [D013](D013-units-typed-input.md) |
| UX-20 | medium | The Groups list looks like an outliner but is not | [D016](D016-objects.md), [D022](D022-interface-shell.md) |
| UX-21 | medium | Some commands do less than they say | [D015](D015-modeling-tools.md), [D016](D016-objects.md), [D021](D021-drawings-output.md), [D009](D009-errors-recovery.md) |
| UX-22 | low | Targets are not highlighted before a click | [D015](D015-modeling-tools.md), [D024](D024-visual-design-rendering.md) |
| UX-23 | low | Small expectations that break the rhythm | [D015](D015-modeling-tools.md), [D016](D016-objects.md), [D022](D022-interface-shell.md), [D026](D026-help-onboarding.md) |
| UX-24 | high | A length typed after leaving a group can change a different object [added in verification] | [D001](D001-stabilization.md), [D013](D013-units-typed-input.md), [D004](D004-command-model.md) |
| UX-25 | medium | Choosing Orbit or Pan throws away the step in progress [added in verification] | [D015](D015-modeling-tools.md), [D023](D023-touch-pen-trackpad.md) |
| UX-26 | medium | Double-tap enters a group only if both taps land within 6 px [added in verification] | [D023](D023-touch-pen-trackpad.md), [D016](D016-objects.md) |

## A11Y: Accessibility, internationalization and device support

[Report](../reviews/2026-12/reports/A11Y.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| A11Y-1 | high | No button works from the keyboard | [D001](D001-stabilization.md), [D025](D025-accessibility-i18n.md), [D022](D022-interface-shell.md) |
| A11Y-2 | high | A decimal comma silently draws the wrong size | [D013](D013-units-typed-input.md), [D025](D025-accessibility-i18n.md) |
| A11Y-3 | high | On touch, essential operations are impossible | [D023](D023-touch-pen-trackpad.md), [D013](D013-units-typed-input.md) |
| A11Y-4 | high | Narrow windows and 200 percent zoom hide errors, paint and group commands | [D022](D022-interface-shell.md), [D009](D009-errors-recovery.md), [D023](D023-touch-pen-trackpad.md) |
| A11Y-5 | high | Screen readers get letters for tool names and no announcements | [D025](D025-accessibility-i18n.md), [D022](D022-interface-shell.md) |
| A11Y-6 | medium | Shortcuts and typing depend on a US-like keyboard | [D025](D025-accessibility-i18n.md), [D013](D013-units-typed-input.md), [D022](D022-interface-shell.md) |
| A11Y-7 | medium | Keyboard focus is taken away or lost | [D022](D022-interface-shell.md), [D025](D025-accessibility-i18n.md) |
| A11Y-8 | medium | Modeling requires a pointer | [D025](D025-accessibility-i18n.md), [D013](D013-units-typed-input.md) |
| A11Y-9 | medium | Red and green axes are hard to tell apart with color vision deficiency | [D024](D024-visual-design-rendering.md), [D014](D014-inference-guides.md), [D025](D025-accessibility-i18n.md) |
| A11Y-10 | medium | Several viewport marks and control borders are too faint | [D024](D024-visual-design-rendering.md), [D025](D025-accessibility-i18n.md) |
| A11Y-11 | medium | Forced-colors mode hides the active tool and every paint color | [D025](D025-accessibility-i18n.md), [D024](D024-visual-design-rendering.md) |
| A11Y-12 | medium | Switching to Orbit cancels the drawing, and trackpad gestures are weak | [D023](D023-touch-pen-trackpad.md), [D015](D015-modeling-tools.md), [D020](D020-views-scenes.md) |
| A11Y-13 | medium | The view is blurred after zooming or moving to a sharper display | [D024](D024-visual-design-rendering.md) |
| A11Y-14 | medium | All text is hard-coded English, and some logic depends on it | [D025](D025-accessibility-i18n.md), [D004](D004-command-model.md), [D009](D009-errors-recovery.md) |
| A11Y-15 | medium | Every new user starts in feet and inches, with A3 paper | [D013](D013-units-typed-input.md), [D021](D021-drawings-output.md), [D025](D025-accessibility-i18n.md) |
| A11Y-16 | medium | If WebGL is unavailable, the page says "Loading" forever | [D001](D001-stabilization.md), [D009](D009-errors-recovery.md) |
| A11Y-17 | medium | Single-letter shortcuts cannot be turned off or changed | [D022](D022-interface-shell.md), [D025](D025-accessibility-i18n.md) |
| A11Y-18 | medium | No offline start and no installation | [D006](D006-release-delivery.md), [D012](D012-storage.md) |
| A11Y-19 | low | Pen input has no palm protection | [D023](D023-touch-pen-trackpad.md) |
| A11Y-20 | low | The page forbids pinch-zoom, and text ignores the browser's text size | [D025](D025-accessibility-i18n.md), [D023](D023-touch-pen-trackpad.md), [D024](D024-visual-design-rendering.md) |
| A11Y-21 | low | Tool hints are cut off | [D022](D022-interface-shell.md), [D026](D026-help-onboarding.md), [D009](D009-errors-recovery.md) |
| A11Y-22 | low | Right-to-left display garbles dimensions | [D025](D025-accessibility-i18n.md), [D013](D013-units-typed-input.md) |
| A11Y-23 | low | Targets are small for fingers | [D023](D023-touch-pen-trackpad.md), [D024](D024-visual-design-rendering.md) |
| A11Y-24 | low | Structure and labels are thin | [D025](D025-accessibility-i18n.md), [D022](D022-interface-shell.md) |
| A11Y-25 | medium | A second click on an axis ends in silence for rectangles [added in verification] | [D014](D014-inference-guides.md), [D015](D015-modeling-tools.md), [D009](D009-errors-recovery.md) |
| A11Y-26 | low | Double and triple clicks use a fixed, short time limit [added in verification] | [D023](D023-touch-pen-trackpad.md), [D015](D015-modeling-tools.md), [D025](D025-accessibility-i18n.md) |
| A11Y-27 | medium | Browser support is neither stated nor tested [added in verification] | [D005](D005-quality-engineering.md), [D006](D006-release-delivery.md) |

## VIS: Visual design and rendering quality

[Report](../reviews/2026-12/reports/VIS.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| VIS-1 | high | Lighting barely separates white faces | [D024](D024-visual-design-rendering.md) |
| VIS-2 | high | Standard views are perspective, not true elevations | [D020](D020-views-scenes.md), [D021](D021-drawings-output.md) |
| VIS-3 | medium | Curved and soft-edged bodies have no outline | [D024](D024-visual-design-rendering.md) |
| VIS-4 | medium | Highlights fail on painted faces | [D024](D024-visual-design-rendering.md), [D018](D018-materials.md) |
| VIS-5 | medium | One fixed look, with no display styles | [D024](D024-visual-design-rendering.md), [D020](D020-views-scenes.md) |
| VIS-6 | medium | Shadows break down on a large site | [D024](D024-visual-design-rendering.md), [D020](D020-views-scenes.md) |
| VIS-7 | medium | The view stays blank after a graphics context loss | [D009](D009-errors-recovery.md), [D001](D001-stabilization.md), [D024](D024-visual-design-rendering.md) |
| VIS-8 | medium | The canvas does not follow a change of display density | [D001](D001-stabilization.md), [D024](D024-visual-design-rendering.md) |
| VIS-9 | medium | Geometry below ground looks as if it stands on the ground | [D024](D024-visual-design-rendering.md) |
| VIS-10 | medium | Thin slabs flicker at distance | [D020](D020-views-scenes.md), [D024](D024-visual-design-rendering.md) |
| VIS-11 | medium | Selected edges and group boxes draw through everything | [D024](D024-visual-design-rendering.md) |
| VIS-12 | medium | Editing a group turns the rest into a muddy x-ray | [D024](D024-visual-design-rendering.md), [D016](D016-objects.md) |
| VIS-13 | medium | No way to export a picture | [D021](D021-drawings-output.md), [D024](D024-visual-design-rendering.md) |
| VIS-14 | low | Sky, ground and horizon read as two flat bands | [D024](D024-visual-design-rendering.md) |
| VIS-15 | medium | The axes are too faint | [D024](D024-visual-design-rendering.md) |
| VIS-16 | medium | Previews look like finished geometry and show no dimension | [D024](D024-visual-design-rendering.md), [D015](D015-modeling-tools.md) |
| VIS-17 | medium | Color meanings collide and values are scattered | [D024](D024-visual-design-rendering.md) |
| VIS-18 | low | The viewport ignores the dark theme | [D024](D024-visual-design-rendering.md) |
| VIS-19 | medium | The top bar is a flat row of words | [D022](D022-interface-shell.md), [D024](D024-visual-design-rendering.md) |
| VIS-20 | low | Icon and text details in the palette and panel | [D024](D024-visual-design-rendering.md), [D016](D016-objects.md), [D022](D022-interface-shell.md) |
| VIS-21 | low | Weak borders, no motion, an anonymous browser tab | [D024](D024-visual-design-rendering.md), [D020](D020-views-scenes.md), [D006](D006-release-delivery.md) |
| VIS-22 | low | Edges keep their width at any distance | [D024](D024-visual-design-rendering.md) |
| VIS-23 | low | The snap dot stays behind when the view changes | [D014](D014-inference-guides.md) |
| VIS-24 | medium | The fill light points along the green axis, not up [added in verification] | [D001](D001-stabilization.md), [D024](D024-visual-design-rendering.md) |
| VIS-25 | medium | Most tools show no hover, and groups never do [added in verification] | [D015](D015-modeling-tools.md), [D024](D024-visual-design-rendering.md) |
| VIS-26 | low | No translucent finish, so glass cannot be shown [added in verification] | [D018](D018-materials.md), [D024](D024-visual-design-rendering.md) |

## FEAT: Feature completeness for architects

[Report](../reviews/2026-12/reports/FEAT.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| FEAT-1 | high | The inside of a building cannot be seen or worked on | [D017](D017-sections.md), [D016](D016-objects.md) |
| FEAT-2 | high | There is no scaled drawing output, and every view is in perspective | [D021](D021-drawings-output.md), [D020](D020-views-scenes.md) |
| FEAT-3 | high | Groups are one level deep, and work inside a group leaks out of it | [D016](D016-objects.md), [D010](D010-document-model.md) |
| FEAT-4 | high | Buildings that are not square to the axes are hard to draw | [D014](D014-inference-guides.md), [D015](D015-modeling-tools.md) |
| FEAT-5 | high | Work cannot start from anything an architect is given | [D028](D028-interoperability.md), [D010](D010-document-model.md) |
| FEAT-6 | high | Openings cannot be copied or repeated | [D016](D016-objects.md), [D015](D015-modeling-tools.md), [D003](D003-kernel-boundary.md) |
| FEAT-7 | high | No dimensions, notes or take-offs stay in the model | [D019](D019-annotations-quantities.md), [D010](D010-document-model.md) |
| FEAT-8 | high | Most missing features wait on one document decision | [D010](D010-document-model.md) |
| FEAT-9 | medium | There is no component library or reuse between files | [D016](D016-objects.md) |
| FEAT-10 | medium | Mirror is missing, and the kernel's edit verbs refuse reflection | [D015](D015-modeling-tools.md), [D003](D003-kernel-boundary.md), [D010](D010-document-model.md) |
| FEAT-11 | medium | "Explode" is a union, not an ungroup | [D015](D015-modeling-tools.md), [D016](D016-objects.md) |
| FEAT-12 | medium | Useful kernel verbs have no tool, and shapes cannot be edited after drawing | [D015](D015-modeling-tools.md), [D013](D013-units-typed-input.md) |
| FEAT-13 | medium | Typed input rejects common notation and misreads decimal commas | [D013](D013-units-typed-input.md) |
| FEAT-14 | medium | Appearance is limited to eleven flat colors and one fixed sun | [D018](D018-materials.md), [D020](D020-views-scenes.md) |
| FEAT-15 | medium | No saved views, field of view, walk or previous view | [D020](D020-views-scenes.md) |
| FEAT-16 | medium | Models at survey coordinates display wrongly | [D020](D020-views-scenes.md), [D010](D010-document-model.md), [D028](D028-interoperability.md) |
| FEAT-17 | medium | Objects carry no information | [D016](D016-objects.md), [D010](D010-document-model.md), [D019](D019-annotations-quantities.md) |
| FEAT-18 | medium | Sharing, commenting, phone viewing and automation are absent | [D032](D032-sharing-history.md), [D023](D023-touch-pen-trackpad.md), [D029](D029-scripting-headless.md) |
| FEAT-19 | low | Booleans take exactly two groups and always consume the cutter | [D015](D015-modeling-tools.md) |
| FEAT-20 | high | Faded parts still block clicks while a group is edited [added in verification] | [D001](D001-stabilization.md), [D016](D016-objects.md) |
| FEAT-21 | medium | Painting one copy paints every copy [added in verification] | [D018](D018-materials.md), [D016](D016-objects.md), [D010](D010-document-model.md) |

## DATA: Document model, file format, persistence and versioning

[Report](../reviews/2026-12/reports/DATA.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| DATA-1 | critical | A stale tab, a `?sample` or `?empty` link, or New overwrites the only saved copy | [D001](D001-stabilization.md), [D012](D012-storage.md) |
| DATA-2 | critical | Autosave stops silently when storage is full or unavailable | [D001](D001-stabilization.md), [D012](D012-storage.md) |
| DATA-3 | critical | An autosave this build cannot read is replaced by the sample building | [D001](D001-stabilization.md), [D012](D012-storage.md) |
| DATA-4 | critical | Text from a file is written into the page as markup | [D001](D001-stabilization.md), [D011](D011-file-format.md), [D008](D008-security-privacy.md) |
| DATA-5 | high | The version stamp is written and never read; there is no schema, migration or fixture | [D011](D011-file-format.md), [D001](D001-stabilization.md) |
| DATA-6 | medium | Saved files grow with editing, not only with the model | [D011](D011-file-format.md), [D003](D003-kernel-boundary.md) |
| DATA-7 | high | The document model cannot express structure the product will need | [D010](D010-document-model.md), [D016](D016-objects.md) |
| DATA-8 | medium | Paint lives outside the kernel record, so some operations lose it and STEP omits it | [D018](D018-materials.md), [D001](D001-stabilization.md), [D010](D010-document-model.md) |
| DATA-9 | medium | A loaded document is not validated | [D011](D011-file-format.md), [D001](D001-stabilization.md), [D008](D008-security-privacy.md) |
| DATA-10 | medium | A saved or shared file discloses edit history, including erased geometry | [D011](D011-file-format.md), [D032](D032-sharing-history.md), [D008](D008-security-privacy.md) |
| DATA-11 | medium | Undo history and working state do not survive a reload | [D012](D012-storage.md), [D004](D004-command-model.md), [D034](D034-history.md) |
| DATA-12 | medium | Save and Open are a fixed-name download and a file input | [D012](D012-storage.md), [D022](D022-interface-shell.md) |
| DATA-13 | medium | Local work is tied to one origin and to storage the browser may clear | [D012](D012-storage.md), [D006](D006-release-delivery.md) |
| DATA-14 | low | Saving the same model twice gives different bytes | [D011](D011-file-format.md) |
| DATA-15 | low | Display units have three homes, and Open changes them outside undo | [D013](D013-units-typed-input.md), [D004](D004-command-model.md), [D010](D010-document-model.md) |
| DATA-16 | low | Autosave and Save read the document outside the edit queue | [D012](D012-storage.md), [D004](D004-command-model.md) |
| DATA-17 | low | Load and save time is small; capacity, not speed, is the limit | [D012](D012-storage.md), [D011](D011-file-format.md) |
| DATA-18 | low | What a version 1 file contains | [D011](D011-file-format.md) |
| DATA-19 | low | What the kernel's saved model contains and what upstream promises | [D011](D011-file-format.md), [D003](D003-kernel-boundary.md) |
| DATA-20 | high | One loaded value the interface cannot display stops the app at every later visit [added in verification] | [D001](D001-stabilization.md), [D009](D009-errors-recovery.md), [D012](D012-storage.md) |

## IO: Interoperability: import and export

[Report](../reviews/2026-12/reports/IO.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| IO-1 | critical | Text from an opened file is inserted into the page as markup | [D001](D001-stabilization.md), [D011](D011-file-format.md), [D008](D008-security-privacy.md) |
| IO-2 | high | There is no format layer: one function, text only, everything bundled up front | [D028](D028-interoperability.md), [D007](D007-performance.md) |
| IO-3 | high | STEP export flattens the document: one product, no names, no assembly, no colors | [D028](D028-interoperability.md), [D018](D018-materials.md), [D003](D003-kernel-boundary.md) |
| IO-4 | medium | Opened documents are not checked beyond the kernel's own load | [D011](D011-file-format.md), [D001](D001-stabilization.md), [D008](D008-security-privacy.md) |
| IO-5 | medium | One group the kernel cannot bake stops the whole STEP export | [D028](D028-interoperability.md), [D010](D010-document-model.md) |
| IO-6 | medium | STL is written by the app from display triangles, not by the kernel's writer | [D028](D028-interoperability.md) |
| IO-7 | medium | STL puts every body in one shell, writes open faces silently, and cannot export a selection | [D028](D028-interoperability.md) |
| IO-8 | medium | "Flat PDF" is a paper-craft pattern of one part, with fixed options and a misleading label | [D021](D021-drawings-output.md) |
| IO-9 | medium | No drawing or image output, although most of the code is shipped | [D021](D021-drawings-output.md), [D020](D020-views-scenes.md) |
| IO-10 | high | The only import is Plumbline's own JSON, and the document has no place for reference geometry | [D028](D028-interoperability.md), [D010](D010-document-model.md) |
| IO-11 | medium | Turning an imported mesh into kernel faces does not scale | [D028](D028-interoperability.md) |
| IO-12 | medium | The content security policy blocks what several import libraries need | [D008](D008-security-privacy.md), [D028](D028-interoperability.md) |
| IO-13 | medium | Paint is kept outside the kernel, so no kernel writer sees it, and there are no materials | [D018](D018-materials.md), [D010](D010-document-model.md), [D028](D028-interoperability.md) |
| IO-14 | medium | There is no clipboard support | [D016](D016-objects.md), [D028](D028-interoperability.md), [D008](D008-security-privacy.md) |
| IO-15 | low | Exports ignore the document's name, unit and scale, and STEP output is not reproducible | [D028](D028-interoperability.md), [D010](D010-document-model.md) |
| IO-16 | low | Export tests check only the first bytes and a minimum length | [D028](D028-interoperability.md), [D005](D005-quality-engineering.md) |
| IO-17 | medium | Exports never tell the user what was left out | [D028](D028-interoperability.md), [D009](D009-errors-recovery.md) |
| IO-18 | low | The kernel's format packages are experimental, and a README example does not match the code | [D028](D028-interoperability.md), [D003](D003-kernel-boundary.md) |
| IO-19 | low | Drawings are in paper millimeters, so a naive DXF export has the wrong size | [D021](D021-drawings-output.md) |
| IO-20 | low | A group holding only loose edges exports as an empty STEP file reported as saved | [D028](D028-interoperability.md) |
| IO-21 | medium | The file and autosave containers cannot hold imported content | [D011](D011-file-format.md), [D012](D012-storage.md), [D028](D028-interoperability.md) |

## API: Extensibility, scripting and agent readiness

[Report](../reviews/2026-12/reports/API.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| API-1 | critical | A paint value from a script or a file is inserted into the page as HTML | [D001](D001-stabilization.md), [D008](D008-security-privacy.md), [D029](D029-scripting-headless.md) |
| API-2 | high | There is no command model: operations need live objects and ambient state | [D004](D004-command-model.md), [D002](D002-architecture.md) |
| API-3 | high | The document and its operations cannot run outside the page | [D002](D002-architecture.md), [D029](D029-scripting-headless.md), [D004](D004-command-model.md) |
| API-4 | medium | `window.plumbline` exposes mutable internals, and writing through it bypasses undo | [D029](D029-scripting-headless.md), [D002](D002-architecture.md), [D008](D008-security-privacy.md) |
| API-5 | medium | A failed operation returns `null` and leaves a sentence in the status bar | [D004](D004-command-model.md), [D009](D009-errors-recovery.md) |
| API-6 | high | The undo list is built for a single actor, and "replace last" can destroy the wrong step | [D004](D004-command-model.md), [D001](D001-stabilization.md), [D033](D033-realtime-collaboration.md) |
| API-7 | high | One action with more than 48 kernel steps on a model empties the undo list | [D001](D001-stabilization.md), [D004](D004-command-model.md) |
| API-8 | high | Nothing announces a change | [D004](D004-command-model.md) |
| API-9 | medium | Names do not survive between runs, and groups have no usable handle | [D010](D010-document-model.md), [D004](D004-command-model.md), [D029](D029-scripting-headless.md) |
| API-10 | medium | Actions are registered in five places, none complete | [D004](D004-command-model.md), [D022](D022-interface-shell.md), [D015](D015-modeling-tools.md), [D026](D026-help-onboarding.md) |
| API-11 | medium | Tools, snapping, panels and file formats have no extension seam | [D030](D030-extensions.md), [D015](D015-modeling-tools.md), [D014](D014-inference-guides.md), [D022](D022-interface-shell.md) |
| API-12 | medium | Agents have no entry point, and the kernel's agent server cannot work on a Plumbline document | [D031](D031-agents.md), [D029](D029-scripting-headless.md) |
| API-13 | medium | The de-facto script surface includes an experimental third-party API | [D029](D029-scripting-headless.md), [D003](D003-kernel-boundary.md) |
| API-14 | medium | Page code can reach everything; there is no boundary for an extension | [D030](D030-extensions.md), [D008](D008-security-privacy.md) |
| API-15 | low | Entry points do not check their arguments consistently | [D004](D004-command-model.md), [D029](D029-scripting-headless.md) |
| API-16 | low | Some document state changes outside transactions, and measurement is fixed to cubic feet | [D004](D004-command-model.md), [D013](D013-units-typed-input.md), [D010](D010-document-model.md) |
| API-17 | medium | The kernel keeps a replayable edit list in each loaded model; the app neither uses nor bounds it | [D004](D004-command-model.md), [D011](D011-file-format.md), [D032](D032-sharing-history.md) |
| API-18 | medium | An entity id does not identify an entity in the document [added in verification] | [D010](D010-document-model.md), [D004](D004-command-model.md) |
| API-19 | medium | Operations accept removed groups and non-finite placements [added in verification] | [D001](D001-stabilization.md), [D004](D004-command-model.md), [D010](D010-document-model.md) |
| API-20 | medium | An operation's outcome can contradict the document [added in verification] | [D001](D001-stabilization.md), [D004](D004-command-model.md) |

## OPS: Testing, delivery and repository hygiene

[Report](../reviews/2026-12/reports/OPS.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| OPS-1 | high | Nothing stands between a push and production | [D005](D005-quality-engineering.md), [D006](D006-release-delivery.md) |
| OPS-2 | high | The suite runs most of the code but misses obvious breakage | [D005](D005-quality-engineering.md) |
| OPS-3 | medium | Uncaught page errors do not fail the suite | [D005](D005-quality-engineering.md) |
| OPS-4 | high | The kernel changes fast, promises little, and no test guards an upgrade | [D003](D003-kernel-boundary.md), [D005](D005-quality-engineering.md) |
| OPS-5 | medium | No release identity and no safe way back | [D006](D006-release-delivery.md), [D011](D011-file-format.md), [D026](D026-help-onboarding.md) |
| OPS-6 | medium | What is tested is not what is deployed | [D006](D006-release-delivery.md), [D005](D005-quality-engineering.md) |
| OPS-7 | medium | Fixed file names make updates fragile, and a mismatch hangs the application | [D006](D006-release-delivery.md), [D009](D009-errors-recovery.md) |
| OPS-8 | medium | No unit tests, and the code cannot be loaded without a page | [D005](D005-quality-engineering.md), [D002](D002-architecture.md) |
| OPS-9 | medium | No lint, formatter or type check, though a type check is within reach | [D005](D005-quality-engineering.md), [D002](D002-architecture.md) |
| OPS-10 | medium | The test tool is an undeclared dependency | [D005](D005-quality-engineering.md) |
| OPS-11 | medium | Checks depend on window size and fixed delays, and cover one browser | [D005](D005-quality-engineering.md) |
| OPS-12 | medium | No license, and required notices may be missing from the site | [D006](D006-release-delivery.md) |
| OPS-13 | medium | When something fails for a user, nobody can find out | [D009](D009-errors-recovery.md), [D008](D008-security-privacy.md) |
| OPS-14 | low | The committed bundle duplicates the build | [D006](D006-release-delivery.md), [D005](D005-quality-engineering.md) |
| OPS-15 | low | Dependency updates have no owner or routine | [D006](D006-release-delivery.md) |
| OPS-16 | low | Standard repository files are missing | [D006](D006-release-delivery.md), [D027](D027-documentation-system.md) |
| OPS-17 | medium | No check looks at the picture | [D005](D005-quality-engineering.md), [D024](D024-visual-design-rendering.md) |

## DOCS: Documentation and documentation structure

[Report](../reviews/2026-12/reports/DOCS.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| DOCS-1 | high | There is no documentation system; one README is the whole written record | [D027](D027-documentation-system.md) |
| DOCS-2 | high | Three failure paths tell the user nothing | [D009](D009-errors-recovery.md), [D001](D001-stabilization.md), [D012](D012-storage.md) |
| DOCS-3 | high | There are no instructions for coding agents | [D027](D027-documentation-system.md) |
| DOCS-4 | high | The application has no help: no shortcut list, onboarding, documentation link or version | [D026](D026-help-onboarding.md) |
| DOCS-5 | high | The hint line is cut off and the status line is hidden on narrow screens | [D022](D022-interface-shell.md), [D001](D001-stabilization.md), [D026](D026-help-onboarding.md), [D009](D009-errors-recovery.md) |
| DOCS-6 | medium | The kernel workaround list is not in the repository, and there is no upgrade or release procedure | [D027](D027-documentation-system.md), [D003](D003-kernel-boundary.md), [D006](D006-release-delivery.md) |
| DOCS-7 | medium | Known limitations are scattered over the README, a closed pull request and a test log line | [D027](D027-documentation-system.md) |
| DOCS-8 | medium | User-visible messages are literals at 72 sites with no codes, and the kernel's codes and notices are dropped | [D009](D009-errors-recovery.md), [D003](D003-kernel-boundary.md), [D025](D025-accessibility-i18n.md) |
| DOCS-9 | medium | Shortcut and tool text has five sources, and eight bindings are documented nowhere | [D026](D026-help-onboarding.md), [D004](D004-command-model.md), [D015](D015-modeling-tools.md), [D022](D022-interface-shell.md) |
| DOCS-10 | medium | Nothing programmable has a reference or a stability statement | [D029](D029-scripting-headless.md), [D011](D011-file-format.md), [D027](D027-documentation-system.md) |
| DOCS-11 | medium | On a clean machine the documented test command fails | [D005](D005-quality-engineering.md), [D027](D027-documentation-system.md) |
| DOCS-12 | medium | No license, no notices for the bundled kernel, and no security policy | [D006](D006-release-delivery.md), [D008](D008-security-privacy.md) |
| DOCS-13 | medium | No version, release or change history that a user or maintainer can read | [D006](D006-release-delivery.md), [D026](D026-help-onboarding.md) |
| DOCS-14 | medium | The founding brief is untracked, and review evidence needs a permanent home | [D027](D027-documentation-system.md) |
| DOCS-15 | medium | Comments are good where they exist, but the densest code has the fewest, and nothing is typed | [D002](D002-architecture.md), [D027](D027-documentation-system.md) |
| DOCS-16 | medium | An agent using the product has nothing to read | [D031](D031-agents.md), [D027](D027-documentation-system.md) |
| DOCS-17 | low | README gaps, four names for one product, and small inconsistencies | [D027](D027-documentation-system.md), [D006](D006-release-delivery.md) |
| DOCS-18 | medium | A damaged Plumbline file is reported as "not valid JSON" [added in verification] | [D009](D009-errors-recovery.md), [D011](D011-file-format.md) |
| DOCS-19 | low | The README's "48 steps" of undo is a maximum, not a promise [added in verification] | [D004](D004-command-model.md), [D027](D027-documentation-system.md) |

## COLLAB: Real-time collaboration readiness

[Report](../reviews/2026-12/reports/COLLAB.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| COLLAB-1 | critical | Two tabs overwrite each other's autosaved model | [D001](D001-stabilization.md), [D012](D012-storage.md) |
| COLLAB-2 | high | Operations are closures, and a transaction records nothing that can be sent or replayed | [D004](D004-command-model.md), [D033](D033-realtime-collaboration.md) |
| COLLAB-3 | high | Undo is one list, and it takes back the model's last step whoever made it | [D004](D004-command-model.md), [D033](D033-realtime-collaboration.md), [D034](D034-history.md) |
| COLLAB-4 | high | Per-user state is global, decides where an edit goes, and is changed inside the write path | [D002](D002-architecture.md), [D004](D004-command-model.md), [D033](D033-realtime-collaboration.md) |
| COLLAB-5 | high | The document has no identity, revision or author, and its ids are not safe to share | [D010](D010-document-model.md), [D032](D032-sharing-history.md), [D033](D033-realtime-collaboration.md) |
| COLLAB-6 | medium | Entity ids are not reproducible between replicas with the public API | [D033](D033-realtime-collaboration.md), [D003](D003-kernel-boundary.md), [D010](D010-document-model.md) |
| COLLAB-7 | medium | Replay needs one total order, one kernel build and identical arithmetic in every engine | [D033](D033-realtime-collaboration.md), [D003](D003-kernel-boundary.md) |
| COLLAB-8 | medium | A long log is far slower to replay than its snapshot is to load | [D033](D033-realtime-collaboration.md), [D012](D012-storage.md) |
| COLLAB-9 | medium | Every commit costs work proportional to the whole document | [D007](D007-performance.md), [D004](D004-command-model.md), [D033](D033-realtime-collaboration.md) |
| COLLAB-10 | medium | A definition is a natural lock, but the root holds most of the model and most operations cross parts | [D033](D033-realtime-collaboration.md), [D004](D004-command-model.md), [D010](D010-document-model.md), [D016](D016-objects.md) |
| COLLAB-11 | medium | Merging composes edits, sometimes cannot be settled, and depends on who merges | [D032](D032-sharing-history.md), [D033](D033-realtime-collaboration.md) |
| COLLAB-12 | medium | Saves are never byte-identical and carry a growing edit record | [D011](D011-file-format.md), [D032](D032-sharing-history.md), [D033](D033-realtime-collaboration.md) |
| COLLAB-13 | medium | The design rests on experimental kernel API, and participants need compatible builds | [D033](D033-realtime-collaboration.md), [D011](D011-file-format.md), [D003](D003-kernel-boundary.md) |
| COLLAB-14 | medium | Nothing checks what arrives from another replica | [D033](D033-realtime-collaboration.md), [D008](D008-security-privacy.md) |
| COLLAB-15 | medium | There is no transport or back end, and only the site's own origin may be contacted | [D033](D033-realtime-collaboration.md), [D008](D008-security-privacy.md) |
| COLLAB-16 | medium | Face colors are kept beside the geometry, keyed by face id and replaced as a whole | [D010](D010-document-model.md), [D018](D018-materials.md), [D033](D033-realtime-collaboration.md) |
| COLLAB-17 | low | Tolerances and the writer name belong to the process, not the document | [D033](D033-realtime-collaboration.md), [D003](D003-kernel-boundary.md), [D010](D010-document-model.md) |
| COLLAB-18 | medium | An operation does not check that its target group still exists when it runs [added in verification] | [D001](D001-stabilization.md), [D004](D004-command-model.md) |
| COLLAB-19 | medium | Any commit cancels the local preview and clears the local redo list [added in verification] | [D004](D004-command-model.md), [D033](D033-realtime-collaboration.md) |
| COLLAB-20 | medium | New and Open replace the contents of the current document [added in verification] | [D012](D012-storage.md), [D010](D010-document-model.md) |

## KA: Kernel survey A: verbs, queries and what the app leaves unused

[Report](../reviews/2026-12/reports/KA.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| KA-1 | high | Follow Me turns, mirrors or shifts profiles that are not square | [D015](D015-modeling-tools.md), [D001](D001-stabilization.md), [D003](D003-kernel-boundary.md) |
| KA-2 | high | The whole kernel API is experimental until 2027-Q2 and the app calls it directly | [D003](D003-kernel-boundary.md) |
| KA-3 | high | Edits and previews block the calling thread for a tenth of a second or more on models of a few thousand faces | [D007](D007-performance.md) |
| KA-4 | medium | Paint is lost from the second operand of every Boolean and from exploded groups | [D018](D018-materials.md), [D003](D003-kernel-boundary.md) |
| KA-5 | medium | The kernel stores and carries face color but offers no public verb to set it | [D018](D018-materials.md), [D003](D003-kernel-boundary.md), [D010](D010-document-model.md) |
| KA-6 | medium | All eight workarounds are still needed at 0.2.0, and none is removed at HEAD | [D003](D003-kernel-boundary.md) |
| KA-7 | medium | Refusals are shown as one sentence; notices, codes, stops and `canRun` are unused | [D003](D003-kernel-boundary.md), [D009](D009-errors-recovery.md), [D015](D015-modeling-tools.md) |
| KA-8 | medium | Frames are incremental, but the app rebuilds every part after every edit | [D007](D007-performance.md) |
| KA-9 | medium | Picking scans every face, and there is no public spatial index | [D007](D007-performance.md), [D014](D014-inference-guides.md) |
| KA-10 | medium | Many expected features must be built above the kernel | [D003](D003-kernel-boundary.md), [D015](D015-modeling-tools.md), [D010](D010-document-model.md), [D014](D014-inference-guides.md), [D017](D017-sections.md) |
| KA-11 | medium | Useful modeling verbs are unused | [D015](D015-modeling-tools.md) |
| KA-12 | medium | Drawing output, import and fabrication capabilities are unused | [D021](D021-drawings-output.md), [D028](D028-interoperability.md) |
| KA-13 | medium | The kernel is single-threaded, looks worker-capable, and a Model cannot be posted between threads | [D007](D007-performance.md), [D003](D003-kernel-boundary.md), [D033](D033-realtime-collaboration.md) |
| KA-14 | medium | Versioning and merge primitives exist and work on small cases | [D032](D032-sharing-history.md), [D033](D033-realtime-collaboration.md) |
| KA-15 | low | The kernel keeps 400 undo steps per new model while the app can reach 48 | [D004](D004-command-model.md), [D003](D003-kernel-boundary.md), [D007](D007-performance.md) |
| KA-16 | medium | STEP export drops group names, and export code repeats what the writers do | [D028](D028-interoperability.md), [D003](D003-kernel-boundary.md) |
| KA-17 | low | No host-controlled level of detail, and frames are single precision | [D007](D007-performance.md), [D020](D020-views-scenes.md), [D003](D003-kernel-boundary.md) |
| KA-18 | low | Small API behaviors the adapter must guard | [D003](D003-kernel-boundary.md) |
| KA-19 | medium | `sweep` reports success with wrong geometry on upright arcs [added in verification] | [D015](D015-modeling-tools.md), [D001](D001-stabilization.md), [D003](D003-kernel-boundary.md) |

## KB: Kernel survey B: the format packages and the MCP server

[Report](../reviews/2026-12/reports/KB.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| KB-1 | medium | The MCP server cannot work on the document open in the user's tab | [D031](D031-agents.md) |
| KB-2 | high | Four import formats are within reach by wiring; the missing part is where to put the result | [D028](D028-interoperability.md), [D010](D010-document-model.md) |
| KB-3 | medium | Embedding the server over Plumbline's live models would bypass the app's undo | [D031](D031-agents.md), [D004](D004-command-model.md) |
| KB-4 | medium | A cut-off STEP, IFC, DXF or STL file can import as if it were complete | [D028](D028-interoperability.md), [D008](D008-security-privacy.md) |
| KB-5 | medium | `drawDxf` is many history steps, although its documentation says one | [D028](D028-interoperability.md), [D003](D003-kernel-boundary.md) |
| KB-6 | medium | Names, assemblies and colors are lost at different points | [D028](D028-interoperability.md), [D003](D003-kernel-boundary.md), [D018](D018-materials.md) |
| KB-7 | medium | `dryRun: true` is ignored by three MCP tools, and the edit is made | [D031](D031-agents.md) |
| KB-8 | medium | Formats architects are likely to expect have no kernel package | [D028](D028-interoperability.md) |
| KB-9 | medium | The packages are experimental and locked to one kernel version | [D028](D028-interoperability.md), [D003](D003-kernel-boundary.md) |
| KB-10 | low | The MCP server's safety model covers one local user and one folder | [D031](D031-agents.md), [D008](D008-security-privacy.md) |
| KB-11 | low | Several README examples do not match the code | [D028](D028-interoperability.md), [D003](D003-kernel-boundary.md), [D031](D031-agents.md) |
| KB-12 | low | DXF carries drawings, not models | [D028](D028-interoperability.md), [D021](D021-drawings-output.md) |
| KB-13 | low | The STL reader returns an interpretation of the mesh by default | [D028](D028-interoperability.md) |
| KB-14 | low | MCP replies and edits grow with the model | [D031](D031-agents.md) |
| KB-15 | low | FOLD and civil have no near-term use in Plumbline | None needed: FOLD and civil packages have no use in the product today; terrain is already under Not planned. |
| KB-16 | medium | A very small DXF file can expand without limit | [D028](D028-interoperability.md), [D008](D008-security-privacy.md) |
| KB-17 | medium | The ledger does not report every loss | [D028](D028-interoperability.md) |
| KB-18 | low | Failures arrive in three different ways | [D028](D028-interoperability.md), [D009](D009-errors-recovery.md) |

## KC: Kernel survey C: guarantees, limits and upstream trajectory

[Report](../reviews/2026-12/reports/KC.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| KC-1 | high | The validity check misses a solid that passes through itself, and Move can make one | [D009](D009-errors-recovery.md), [D003](D003-kernel-boundary.md), [D015](D015-modeling-tools.md) |
| KC-2 | high | There is no API stability promise, and the largest change was never previewed | [D003](D003-kernel-boundary.md) |
| KC-3 | medium | `formatVersion` does not say which kernel wrote a file, and an older kernel drops newer records silently | [D011](D011-file-format.md), [D003](D003-kernel-boundary.md) |
| KC-4 | medium | "No wrong answers" holds for flat geometry; curved results can be valid but wrong | [D003](D003-kernel-boundary.md), [D009](D009-errors-recovery.md) |
| KC-5 | low | No supported model size is stated, and the check changes method on large models | [D007](D007-performance.md), [D009](D009-errors-recovery.md), [D003](D003-kernel-boundary.md) |
| KC-6 | medium | Seven of the eight workarounds are not on the kernel's list of known limitations | [D003](D003-kernel-boundary.md), [D027](D027-documentation-system.md) |
| KC-7 | medium | One maintainer, one vendor, and a very high rate of change | [D003](D003-kernel-boundary.md), [D006](D006-release-delivery.md) |
| KC-8 | medium | Security fixes arrive only in the newest release | [D003](D003-kernel-boundary.md), [D008](D008-security-privacy.md), [D006](D006-release-delivery.md) |
| KC-9 | medium | Browser support is asserted, not specified, and only Chromium is tested | [D005](D005-quality-engineering.md), [D003](D003-kernel-boundary.md), [D033](D033-realtime-collaboration.md) |
| KC-10 | medium | Kernel "materials" are fabrication limits, not appearance | [D018](D018-materials.md), [D010](D010-document-model.md) |
| KC-11 | low | The flat-pattern PDF does not mark approximate pieces | [D021](D021-drawings-output.md) |
| KC-12 | low | The agent decision fits Plumbline as a pattern; the server is not a drop-in | [D031](D031-agents.md) |
| KC-13 | low | Upgrades are lockstep, and upstream prose lags its code | [D003](D003-kernel-boundary.md), [D006](D006-release-delivery.md) |
| KC-14 | low | Ids and stamps differ per session, so equal models do not save to equal bytes | [D011](D011-file-format.md), [D010](D010-document-model.md) |
| KC-15 | medium | Doubly curved modeling and general fillets are outside the kernel's scope by decision [added in verification] | Not planned: Not planned table: freeform surfaces, sculpting and general fillets are outside the kernel's scope. |

## ECO: Ecosystem scan: candidate building blocks

[Report](../reviews/2026-12/reports/ECO.md)

| Finding | Severity | Title | Design |
| --- | --- | --- | --- |
| ECO-1 | medium | The deployed bundle omits required license notices | [D006](D006-release-delivery.md) |
| ECO-2 | medium | The kernel dependency is very young and has a single publisher account | [D003](D003-kernel-boundary.md), [D006](D006-release-delivery.md) |
| ECO-3 | medium | Some candidates are copyleft or not open source | [D006](D006-release-delivery.md), [D028](D028-interoperability.md) |
| ECO-4 | low | Several candidates have not released in over two years | [D006](D006-release-delivery.md), [D028](D028-interoperability.md) |
| ECO-5 | low | Some well-known names are no longer the current line | [D006](D006-release-delivery.md), [D031](D031-agents.md), [D033](D033-realtime-collaboration.md) |
| ECO-6 | low | TypeScript 7 is current, but tools that read TypeScript have not caught up | [D002](D002-architecture.md), [D005](D005-quality-engineering.md) |
| ECO-7 | low | The current security policy rules out WebAssembly and eval-based libraries [added in verification] | [D008](D008-security-privacy.md), [D028](D028-interoperability.md) |
