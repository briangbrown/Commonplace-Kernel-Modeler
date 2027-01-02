# ADR-0039 The tools keep the names that SketchUp users know

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | Owner's answer of 1 January 2027; [D000](../designs/D000-overview.md) owner decision 11 |

## Context

Three tools carry names that another product uses too: Push/Pull, Follow Me and Tape Measure.
[ADR-0010](0010-familiar-interaction-own-identity.md) keeps the interaction familiar and the identity our own, and left this question open.
The overview recommended keeping the names, because users look for these words, and said that the owner may want a legal view.
The owner answered: "Keep for now."

## Decision

- **D1.** The three tools keep their names.
- **D2.** "For now" leaves a change open. It takes a new record.

## Consequences

- Users find the tools by the words they know, also in help and search.
- No legal view was taken. If a name has to change, the change reaches buttons, messages, help and the guide, but not files or commands, whose names are internal.

## Rejected alternatives

- **New names from the start.** Every user would have to learn them.

## In the code

- `index.html` names the tools on their buttons. `src/app.js` names them in hints and undo steps.
