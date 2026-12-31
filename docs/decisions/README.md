# Decision records

A decision record states one rule the project has adopted, on one page: the situation, the decision, its costs, and what was rejected.
An accepted record is not edited. A later record supersedes it.
The [documentation standard](../standards/documentation.md#decision-records) says when to write one.

Records 0002 to 0012 write down rules that were already in force when the documentation system was set up, so that later work does not undo them unknowingly.
Several designs propose to replace or narrow one of them. The design's Decisions table says so, and the record stays in force until that design is accepted.

| Record | Decision | Status | Date |
| --- | --- | --- | --- |
| [ADR-0001](0001-documentation-lives-in-the-repository.md) | Documentation lives in the repository, one home per fact | Proposed | 2026-12-30 |
| [ADR-0002](0002-the-kernel-makes-all-geometry.md) | The kernel makes all geometry | Accepted | 2026-12-29 |
| [ADR-0003](0003-static-files-no-server-code.md) | Plumbline is static files with no server code | Accepted | 2026-12-29 |
| [ADR-0004](0004-meters-and-z-up.md) | Models are stored in meters with Z up | Accepted | 2026-12-29 |
| [ADR-0005](0005-plain-javascript-modules-no-interface-framework.md) | Plain JavaScript modules, with no interface framework | Accepted | 2026-12-29 |
| [ADR-0006](0006-root-model-plus-groups-sharing-definitions.md) | A document is a root model plus groups that share definitions | Accepted | 2026-12-29 |
| [ADR-0007](0007-one-edit-queue-with-transactions.md) | Every edit is a transaction on one queue | Accepted | 2026-12-29 |
| [ADR-0008](0008-application-undo-list-capped-at-48.md) | The application keeps its own undo list, capped at 48 steps | Accepted, in part superseded by [ADR-0023](0023-undo-list-shorter-on-loaded-and-cloned-models.md): the limit on a loaded or cloned model | 2026-12-29 |
| [ADR-0009](0009-face-colors-kept-by-the-application.md) | Face colors are kept by the application | Accepted | 2026-12-29 |
| [ADR-0010](0010-familiar-interaction-own-identity.md) | Interaction is familiar to SketchUp users, and the identity is Plumbline's own | Accepted | 2026-12-29 |
| [ADR-0011](0011-first-version-exclusions.md) | The first version leaves out guides, section planes, nested groups and curved Follow Me paths | Accepted | 2026-12-29 |
| [ADR-0012](0012-static-hosting-with-a-content-security-policy.md) | Cloudflare Pages serves the site with a content security policy | Accepted, in part superseded by [ADR-0013](0013-each-version-has-its-own-address.md): what a push to `main` does, and the number of files | 2026-12-30 |
| [ADR-0013](0013-each-version-has-its-own-address.md) | The front address opens the current release, and each earlier version has an address of its own | Accepted | 2026-12-31 |
| [ADR-0014](0014-work-stays-on-the-device.md) | What a user makes stays on their device unless they choose to send it | Accepted | 2026-12-31 |
| [ADR-0015](0015-apache-license-and-sign-off.md) | Plumbline is licensed under Apache-2.0, and contributions carry a sign-off | Accepted | 2026-12-31 |
| [ADR-0016](0016-four-desktop-browsers.md) | Plumbline works in current desktop Chrome, Edge, Firefox and Safari | Accepted | 2026-12-31 |
| [ADR-0017](0017-units-follow-the-region.md) | A new user starts in the units of their region | Accepted | 2026-12-31 |
| [ADR-0018](0018-one-kernel-adapter-plain-data.md) | One adapter holds every kernel call and exchanges only plain data | Accepted | 2026-12-31 |
| [ADR-0019](0019-take-every-kernel-release.md) | Plumbline takes every kernel release, and a failing contract test or probe blocks the upgrade | Accepted | 2026-12-31 |
| [ADR-0020](0020-push-groups-faces-in-its-plane.md) | A push moves the other faces in its plane into a group of their own | Accepted | 2026-12-31 |
| [ADR-0021](0021-nothing-reaches-main-without-the-gate.md) | Nothing reaches `main` without the gate, and nobody bypasses it | Accepted | 2026-12-31 |
| [ADR-0022](0022-versions-and-one-build-for-every-channel.md) | Release versions stay at 0.x until the file format is stable, and one set of bytes serves every channel | Accepted | 2026-12-31 |
| [ADR-0023](0023-undo-list-shorter-on-loaded-and-cloned-models.md) | The undo list holds at most 42 kernel steps on a loaded or cloned model | Accepted | 2026-12-31 |

## Adding a record

1. Copy [`TEMPLATE.md`](TEMPLATE.md) to `nnnn-short-slug.md` with the next free number.
2. State the decision as a sentence in the title.
3. Add it to the table above.
