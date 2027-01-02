# ADR-0041 Users run their own scripts and agents, several at once, and can let in other people's code

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | Owner's answer of 1 January 2027; [D000](../designs/D000-overview.md) owner decision 13 |

## Context

No program can drive Plumbline today.
The overview recommended scripts and one local agent at first, and left extensions by other people for a later decision.
The owner answered with more: "Users should be able to run their own scripts and agents.
Multiple agents should be able to work on models with the users permissions and while the user is also working on the model in a collaborative way.
Authorization should be able to be given to other users code to run as well, essentially third-party extensions."

## Decision

- **D1.** Users run their own scripts and their own agents on their models.
- **D2.** Several agents can work on one model at once, while the user works on it too.
- **D3.** A program acts with permissions that the user gave it, and with no others. The user can narrow them and take them back.
- **D4.** Code by other people runs once the user has authorized it, as an extension.
- **D5.** Every program changes a document only by commands, as the user's own tools do ([ADR-0026](0026-transactions-taken-back-call-by-call.md)).

## Consequences

- Agents are collaborators. What editing together needs ([ADR-0040](0040-editing-together-is-a-goal.md)), several agents need too, even for a user who works alone.
- The user must see who did what, and be able to stop it and undo it.
- Code from strangers runs near the user's work, so its isolation must be proven before it opens to them ([D030](../designs/D030-extensions.md)).
- An assistant built into the application was not part of the answer. It stays undecided.

## Rejected alternatives

- **One agent at a time, and extensions only after a later decision.** Recommended by the overview. The owner wants more.

## In the code

- Not yet built: the programming interface (D029-2), scripts (D029-5), agents (D031-1 and on), extensions (D030-1 and on).
