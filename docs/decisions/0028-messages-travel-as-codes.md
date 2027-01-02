# ADR-0028 Messages travel as codes, get their text where they are shown, and never leave on a timer

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | [D009](../designs/D009-errors-recovery.md) decisions 1, 2 and 3, accepted by the owner's answer "Yes, go straight on" of 1 January 2027 |

## Context

The review found messages written as plain text at 72 places in `app.js` (DOCS-8).
Of a kernel refusal only the sentence was kept, so tests compare English text, and messages cannot be changed or translated in one place (ARCH-20).
Kernel sentences also give meters without a unit, whatever unit the user works in.
One status line carried every message: it was cut off, hidden in narrow windows, and still showed an old error after a change of tool (UX-8).

## Decision

- **D1.** A refusal, a notice and an undo label travel as a stable code with named values, never as a sentence. A code or a value's name is never renamed or reused.
- **D2.** One catalog turns a code into text at the moment it is shown, with lengths in the document's units. Each refusal that the user can act on says what to do. The text may change in any release.
- **D3.** The catalog uses a small text format of our own over the browser's `Intl`, and no library.
- **D4.** The kind of message decides its place:

| Message | Place | Stays until |
| --- | --- | --- |
| The result of the user's last action | Status line | The next action starts |
| A condition that lasts, such as a failed save | Notice bar | The condition ends |
| A warning about a committed edit | Notice bar | Dismissed, or the next commit |
| An unexpected error | Notice bar | Dismissed |
| A choice that cannot wait | Dialog | Chosen |

- **D5.** No message leaves on a timer alone, and none is cut off or hidden.

D2 replaces the end of [ADR-0002](0002-the-kernel-makes-all-geometry.md) D3, that the user sees the kernel's message.
A kernel refusal also carries the kernel's own sentence, which is shown only for a code without a text in the catalog.
A refused edit still changes nothing.

## Consequences

- Texts can be reviewed, translated and tested in one place, and scripts can act on a code.
- Every new message needs a row in the catalog, and a retired code keeps its row for good.
- The text format is ours to maintain.
- Every layout has to keep room for the status line and the notice bar.

## Rejected alternatives

- **Sentences made in the core, as today.** They cannot follow the user's units or language.
- **A message-format library.** One language does not need it.
- **One line for everything.** In the review its messages were cut off or out of date.
- **Notices that fade.** A message should leave when it stops being true.

## In the code

- The catalog: not yet built (D009-1 to D009-3, Phase 1). Until then `src/app.js` passes sentences to `Refusal`, `Tx.note` and `setStatus`, and shows the kernel's message, as ADR-0002 D3 says. A refusal of a verb that runs on a definition through `Tx.k` already carries its code (`src/core/kernel/codes.ts`). One of a verb on a clone or a new model does not, and no refusal has the values of its operands (D003-7).
- `src/core/formats/messages.js` already gives the file reader's codes their text, and `tests/reader.test.mjs` checks them.
- `setStatus` and `placeStatus`: the status line, which shows a long message whole. It also carries warnings about an edit, and a change of tool does not clear it.
- `showNotice`: the notice bar, without a timer. `tests/scenarios/notices.spec.mjs` checks both places in a window 600 pixels wide.
- The module that gives each message its place and clears it: not yet built (D009-4). Plumbline has no dialog of its own yet.
