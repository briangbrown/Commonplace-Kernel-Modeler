# ADR-0042 A group is placed once, and a copy of it is a group of its own

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | Owner's answer of 1 January 2027; [D010](../designs/D010-document-model.md), [D016](../designs/D016-objects.md) decision 1 |

## Context

Groups and components are one record, a definition, with a different kind.
Copies of a component share their definition, so a change to one reaches them all.
Copies of a group are expected to change one at a time.
The designs let them share a definition too, until one was edited.
Every tool, script and agent then had to separate the copy before its edit, and the core had to refuse an edit that came without this.
Editing by several people adds more such cases: one person deletes a group while another copies it.
The owner answered the proposal to end this: "yes change D010 and D016 as you suggest".

## Decision

- **D1.** Groups and components stay one record with a kind.
- **D2.** A group's definition has exactly one instance. Copying a group makes a new definition. Groups nested in it are copied too, and components in it stay shared.
- **D3.** The copy starts with the version label of its original. Content with one label is kept, drawn and saved once. The kernel model is cloned when one of them is first edited.
- **D4.** Make Unique copies a component by the same rule.

This replaces what [ADR-0031](0031-definitions-and-instances-that-nest.md) says about copies of a group.

## Consequences

- No command separates copies, and no edit is refused because its group was copied.
- A copy costs a few records. The first edit of one of two copies costs a clone: 42 ms at 2,400 faces.
- Whoever wants copies that change together makes a component.
- Drawing, storage and files must find equal content by its label, not by the id of a definition.

## Rejected alternatives

- **Sharing until the first edit.** One more rule that every tool, script and agent must follow.
- **Cloning the kernel model at every copy.** It costs the 42 ms each time, for copies that may never be edited.
- **Two kinds of record.** They differ in three rules only, and one can be turned into the other.

## In the code

- Not yet built: D016-1. Until then a copied group becomes a component (D010-5), and before that the code follows [ADR-0006](0006-root-model-plus-groups-sharing-definitions.md): copies share one definition until "Make unique" (`ops.makeUnique` in `src/app.js`).
