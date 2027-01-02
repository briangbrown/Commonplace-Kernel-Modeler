# ADR-0040 Editing together is a goal, and nothing built before it may rule it out

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | Owner's answer of 1 January 2027; [D000](../designs/D000-overview.md) owner decision 12 |

## Context

Plumbline has one user at a time, and nothing in it is shared.
The overview recommended links, comments and version history first, and a full design for live editing only once those are in use.
The owner answered: "Collaborative editing can be a later addition, but we should know that this is a goal".
They want no early design that leaves the later work stuck, and see "everything is a command" as the key to it.

## Decision

- **D1.** Several people, and programs beside them, will edit one model at the same time.
- **D2.** It may come last. Links, comments and history can come before it.
- **D3.** A design that settles commands, ids, change records, undo, history or the file format says what it keeps open for editing together.
- **D4.** Commands are its base. A change that is not a command cannot be shared ([ADR-0026](0026-transactions-taken-back-call-by-call.md)).

## Consequences

- [D033](../designs/D033-realtime-collaboration.md) lists what must stay open, and each rule names the work item that keeps it.
- Early work costs a little more: ids that never clash, records that name who made a change, undo that takes back a person's own step.
- A model stays usable without any service ([ADR-0014](0014-work-stays-on-the-device.md)).

## Rejected alternatives

- **Decide about live editing when sharing is in use.** Recommended by the overview. Too late for choices that stored files carry for good.
- **Build it first.** Not asked for.

## In the code

- Not yet built: commands (D004-1 and on), ids that never clash (D010-2), change records (D004-4).
