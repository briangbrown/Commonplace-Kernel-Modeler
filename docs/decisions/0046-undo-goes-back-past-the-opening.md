# ADR-0046 Undo goes back past the opening of a model, and stops there once

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-02 |
| Source | Owner's answers of 2 January 2027; [D034](../designs/D034-history.md), open questions 1 to 3 |

## Context

Undo ends today at a reload, at an opened file and after 48 actions (DATA-11, UX-15).
The owner asked what "would be needed to make unbounded undo possible even past file load/save boundaries".
A [study](../reviews/2027-01-history-and-sharing/README.md) found that it is possible, because each change can be kept as a small record.
Three questions were left:

- May Undo go back past the moment the model was opened, with one stop there that says so? "Yes."
- How much history may the browser keep for a model, with 500 MB recommended? "OK."
- May a file carry its history? "Only as a separate copy."

## Decision

- **D1.** Undo and Redo reach every change that a model's history holds: across a reload, a save, an update of Plumbline, and the opening of a file.
- **D2.** Where the user opened the model, Undo stops once and says so. The next press goes on.
- **D3.** The browser keeps up to 500 MB of history for each model. Then the oldest goes first.
- **D4.** A saved file holds no earlier change. Only a separate copy does, which the user asks for, and which warns that erased work goes along.

## Consequences

- Erased work stays on the user's device until its history is cleared.
- Nobody receives a file with earlier steps, unless the sender chose the copy. Traces of erased faces can remain in any file (D011).
- Several large histories can need more room than a browser gives. D012 and D034 say what goes first.
- Nobody has tested whether people understand the stop. No other product was found to have one.

## Rejected alternatives

- **A hard end at the opening**, as most programs have.
- **No stop.** A key that is held down would reach last week's work unseen.
- **No limit.** The browser would then decide what goes.
- **History in every file.** Erased work would leave with it.

## In the code

- Not yet built: D034-1 to D034-6. Until then a reload ends undo ([ADR-0047](0047-undo-follows-stored-changes.md)).
