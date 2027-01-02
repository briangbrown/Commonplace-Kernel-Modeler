# Decision records

A decision record states one rule the project has adopted, on one page: the situation, the decision, its costs, and what was rejected.
An accepted record is not edited. A later record supersedes it.
The [documentation standard](../standards/documentation.md#decision-records) says when to write one.

Records 0002 to 0012 write down rules that were already in force when the documentation system was set up, so that later work does not undo them unknowingly.
A record can be in force before its rule is built.
Its "In the code" then says which work item builds it, and which older rule the code follows until then, even if that older record is superseded.
Where no older record covers it, today's behavior stays until that work item.
A design can propose to replace or narrow a record.
The record stays in force until that design is accepted and a later record says so.

| Record | Decision | Status | Date |
| --- | --- | --- | --- |
| [ADR-0001](0001-documentation-lives-in-the-repository.md) | Documentation lives in the repository, one home per fact | Proposed | 2026-12-30 |
| [ADR-0002](0002-the-kernel-makes-all-geometry.md) | The kernel makes all geometry | Accepted, in part superseded by [ADR-0028](0028-messages-travel-as-codes.md): the text that the user sees when an edit is refused | 2026-12-29 |
| [ADR-0003](0003-static-files-no-server-code.md) | Plumbline is static files with no server code | Accepted | 2026-12-29 |
| [ADR-0004](0004-meters-and-z-up.md) | Models are stored in meters with Z up | Accepted | 2026-12-29 |
| [ADR-0005](0005-plain-javascript-modules-no-interface-framework.md) | Plain JavaScript modules, with no interface framework | Accepted, in part superseded by [ADR-0024](0024-typescript-sources-and-a-two-stage-build.md): the language and the single bundle | 2026-12-29 |
| [ADR-0006](0006-root-model-plus-groups-sharing-definitions.md) | A document is a root model plus groups that share definitions | Superseded by [ADR-0031](0031-definitions-and-instances-that-nest.md) | 2026-12-29 |
| [ADR-0007](0007-one-edit-queue-with-transactions.md) | Every edit is a transaction on one queue | Superseded by [ADR-0026](0026-transactions-taken-back-call-by-call.md) | 2026-12-29 |
| [ADR-0008](0008-application-undo-list-capped-at-48.md) | The application keeps its own undo list, capped at 48 steps | Superseded by [ADR-0027](0027-undo-by-kernel-history-then-stored-versions.md) | 2026-12-29 |
| [ADR-0009](0009-face-colors-kept-by-the-application.md) | Face colors are kept by the application | Superseded by [ADR-0033](0033-attribute-tables-and-one-object-envelope.md) | 2026-12-29 |
| [ADR-0010](0010-familiar-interaction-own-identity.md) | Interaction is familiar to SketchUp users, and the identity is Plumbline's own | Accepted | 2026-12-29 |
| [ADR-0011](0011-first-version-exclusions.md) | The first version leaves out guides, section planes, nested groups and curved Follow Me paths | Accepted, in part superseded by [ADR-0036](0036-beyond-the-founding-brief.md): guides, section planes and groups inside groups | 2026-12-29 |
| [ADR-0012](0012-static-hosting-with-a-content-security-policy.md) | Cloudflare Pages serves the site with a content security policy | Accepted, in part superseded by [ADR-0013](0013-each-version-has-its-own-address.md): what a push to `main` does, and the number of files | 2026-12-30 |
| [ADR-0013](0013-each-version-has-its-own-address.md) | The front address opens the current release, and each earlier version has an address of its own | Accepted | 2026-12-31 |
| [ADR-0014](0014-work-stays-on-the-device.md) | What a user makes stays on their device unless they choose to send it | Accepted | 2026-12-31 |
| [ADR-0015](0015-apache-license-and-sign-off.md) | Plumbline is licensed under Apache-2.0, and contributions carry a sign-off | Accepted | 2026-12-31 |
| [ADR-0016](0016-four-desktop-browsers.md) | Plumbline works in current desktop Chrome, Edge, Firefox and Safari | Accepted | 2026-12-31 |
| [ADR-0017](0017-units-follow-the-region.md) | A new user starts in the units of their region | Accepted | 2026-12-31 |
| [ADR-0018](0018-one-kernel-adapter-plain-data.md) | One adapter holds every kernel call and exchanges only plain data | Accepted | 2026-12-31 |
| [ADR-0019](0019-take-every-kernel-release.md) | Plumbline takes every kernel release, and a failing contract test or probe blocks the upgrade | Accepted | 2026-12-31 |
| [ADR-0020](0020-push-groups-faces-in-its-plane.md) | A push moves the other faces in its plane into a group of their own | Superseded by [ADR-0050](0050-a-push-keeps-the-faces-beside-it.md) | 2026-12-31 |
| [ADR-0021](0021-nothing-reaches-main-without-the-gate.md) | Nothing reaches `main` without the gate, and nobody bypasses it | Accepted | 2026-12-31 |
| [ADR-0022](0022-versions-and-one-build-for-every-channel.md) | Release versions stay at 0.x until the file format is stable, and one set of bytes serves every channel | Accepted | 2026-12-31 |
| [ADR-0023](0023-undo-list-shorter-on-loaded-and-cloned-models.md) | The undo list holds at most 42 kernel steps on a loaded or cloned model | Superseded by [ADR-0027](0027-undo-by-kernel-history-then-stored-versions.md) | 2026-12-31 |
| [ADR-0024](0024-typescript-sources-and-a-two-stage-build.md) | The sources are TypeScript with erasable syntax, schemas use the library already shipped, and the build has two stages | Accepted | 2027-01-01 |
| [ADR-0025](0025-layers-and-a-core-of-plain-data.md) | One package in layers that our own check holds, with a core that exchanges plain data at one entry | Accepted | 2027-01-01 |
| [ADR-0026](0026-transactions-taken-back-call-by-call.md) | An edit is a transaction on one queue, taken back call by call if refused, and every change gives one event | Accepted | 2027-01-01 |
| [ADR-0027](0027-undo-by-kernel-history-then-stored-versions.md) | Undo takes back an actor's own newest step, by kernel history, then stored versions, or ends visibly | Superseded by [ADR-0047](0047-undo-follows-stored-changes.md) | 2027-01-01 |
| [ADR-0028](0028-messages-travel-as-codes.md) | Messages travel as codes, get their text where they are shown, and never leave on a timer | Accepted | 2027-01-01 |
| [ADR-0029](0029-drawing-never-undoes-an-edit.md) | A failure to draw never undoes an edit, and a start that failed is followed by a safe one | Accepted | 2027-01-01 |
| [ADR-0030](0030-self-crossing-transform-refused.md) | A transform that pushes a solid through itself is refused | Accepted | 2027-01-01 |
| [ADR-0031](0031-definitions-and-instances-that-nest.md) | A document is definitions and instances with random ids, the root is a definition, and definitions nest | Accepted, in part superseded by [ADR-0042](0042-a-group-is-placed-once.md): copied groups, [ADR-0043](0043-a-stretched-copy-is-edited-as-it-looks.md): stretched copies, and [ADR-0044](0044-ids-are-a-session-name-and-a-count.md): ids | 2027-01-01 |
| [ADR-0032](0032-version-labels-and-one-resolver.md) | A definition version is named by a label that undo brings back, and one resolver follows faces and edges between versions | Accepted | 2027-01-01 |
| [ADR-0033](0033-attribute-tables-and-one-object-envelope.md) | Attributes live in Plumbline's own tables, and one envelope holds the position of every document object | Accepted, in part superseded by [ADR-0045](0045-the-largest-face-decides.md): merged faces | 2027-01-01 |
| [ADR-0034](0034-stretch-applied-on-entry.md) | A stretch is applied when an object is entered, and a stretched copy of a component then becomes independent | Superseded by [ADR-0043](0043-a-stretched-copy-is-edited-as-it-looks.md) | 2027-01-01 |
| [ADR-0035](0035-smooth-at-20000-faces.md) | Plumbline stays smooth at 20,000 faces and workable at 100,000 | Accepted | 2027-01-01 |
| [ADR-0036](0036-beyond-the-founding-brief.md) | Plumbline leaves the founding brief in five places: guides, section planes, nested groups, loose copies and New | Accepted, in part superseded by [ADR-0051](0051-no-automatic-groups.md): copies of loose shapes stay loose, where D4 allowed it | 2027-01-01 |
| [ADR-0037](0037-models-and-pictures-first.md) | Plumbline makes models and pictures for now, and printed drawings come later | Accepted | 2027-01-01 |
| [ADR-0038](0038-a-converter-for-each-foreign-format.md) | SketchUp, DWG and IFC get a converter each, in a later phase | Accepted | 2027-01-01 |
| [ADR-0039](0039-tool-names-stay.md) | The tools keep the names that SketchUp users know | Accepted | 2027-01-01 |
| [ADR-0040](0040-editing-together-is-a-goal.md) | Editing together is a goal, and nothing built before it may rule it out | Accepted | 2027-01-01 |
| [ADR-0041](0041-own-scripts-agents-and-extensions.md) | Users run their own scripts and agents, several at once, and can let in other people's code | Accepted | 2027-01-01 |
| [ADR-0042](0042-a-group-is-placed-once.md) | A group is placed once, and a copy of it is a group of its own | Accepted | 2027-01-01 |
| [ADR-0043](0043-a-stretched-copy-is-edited-as-it-looks.md) | A stretched copy is edited as it looks, and only Make Unique separates a copy | Accepted | 2027-01-01 |
| [ADR-0044](0044-ids-are-a-session-name-and-a-count.md) | Ids are the session's random name and a count | Accepted | 2027-01-01 |
| [ADR-0045](0045-the-largest-face-decides.md) | Where faces merge, the largest decides what the new one carries | Accepted | 2027-01-01 |
| [ADR-0046](0046-undo-goes-back-past-the-opening.md) | Undo goes back past the opening of a model, and stops there once | Accepted | 2027-01-02 |
| [ADR-0047](0047-undo-follows-stored-changes.md) | Undo follows stored changes, and the kernel's own undo is a checked shortcut | Accepted | 2027-01-02 |
| [ADR-0048](0048-the-web-address-may-change.md) | The web address may change, so no design may depend on it | Accepted | 2027-01-02 |
| [ADR-0049](0049-no-copy-of-the-kernel-source.md) | Plumbline keeps no copy of the kernel's source | Accepted | 2027-01-02 |
| [ADR-0050](0050-a-push-keeps-the-faces-beside-it.md) | A push leaves the faces beside it in place, and joins solids | Accepted, in part superseded by [ADR-0051](0051-no-automatic-groups.md): the group of a floor inside a ring | 2027-01-02 |
| [ADR-0051](0051-no-automatic-groups.md) | A tool makes a group only when the user asks for one | Accepted | 2027-01-02 |

## Adding a record

1. Copy [`TEMPLATE.md`](TEMPLATE.md) to `nnnn-short-slug.md` with the next free number.
2. State the decision as a sentence in the title.
3. Run `npm run update:docs`, which adds it to the table above.
