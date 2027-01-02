# D004 Command model: one write path, transactions, undo and events

| | |
| --- | --- |
| Status | Accepted |
| Area | Foundations |
| Phase | 1 |
| Depends on | D001, D002, D003, D009, D010 |
| Addresses | 2026-12 review: API-2, API-5, API-6, API-8, API-10, API-15, API-16, API-17, ARCH-10, ARCH-11, COLLAB-2, COLLAB-3, COLLAB-19, DOCS-19, KA-15, PERF-13, UX-15, ARCH-2, ARCH-5, ARCH-7, ARCH-16, ARCH-20, ARCH-23, BUG-4, BUG-5, API-7, API-9, API-18, API-19, API-20, COLLAB-4, COLLAB-9, COLLAB-10, COLLAB-18, A11Y-14, DATA-15, DATA-16, DOCS-9 |
| Tracking issue | [#9](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/9) |

## Summary

Every change to a document becomes a *command*: plain data, declared in one table and checked before it runs.
One executor runs commands in transactions on one queue, and takes a refused transaction back on every definition it touched.
Every transition emits one change record, which display, storage and scripts follow.
Undo takes back the newest step of the *actor* (person or agent) who asks, from kernel history first and stored definition versions second.
Today's 18 operations move over in four waves.

## Problem

- 12 of the 18 `ops` read the edit context and 7 take live instances (API-2, COLLAB-2). A finished step (`Tx`) holds functions, so it cannot be logged, sent or checked.
- `transact` resolves `null` for a refusal and a crash alike (API-5), and checks arguments unevenly (API-15).
- A tool finds its step by display label, so a replacing push undid a script's edit (API-6). Kernel `undo` answers are ignored (ARCH-10). The promised 48 steps were 24 after Offsets (UX-15, DOCS-19), yet new models keep 400 kernel steps (KA-15, PERF-13). One person's undo removed another's (COLLAB-3).
- No event exists (API-8). Any commit cancels every preview and clears redo (COLLAB-19), and units change outside transactions (API-16).
- Kernel verbs never yield, so the queue's rules go untested (ARCH-11).

## Goals

1. Every change to a document goes through `Core.run`, as plain data that survives `structuredClone`.
2. A refused or failed transaction leaves every shape and record unchanged.
3. Every transition emits exactly one change record, and no subscriber rereads the whole document.
4. Undo takes back the actor's newest step or refuses with a code.
5. `ops`, `Tx` and `transact` are deleted, and the acceptance suite passes.

## Non-goals

- Ids, references, definition and document version labels: [D010](D010-document-model.md). The adapter: [D003](D003-kernel-boundary.md). Message text: [D009](D009-errors-recovery.md).
- The public API and macros: [D029](D029-scripting-headless.md). Agents: [D031](D031-agents.md). Actions, views and a history panel: [D022](D022-interface-shell.md). Tools: [D015](D015-modeling-tools.md). Exports: [D028](D028-interoperability.md). Typed input: [D013](D013-units-typed-input.md).
- Time and memory budgets: [D007](D007-performance.md). History across a reload: [D012](D012-storage.md).
- Undoing a step beneath another actor's: refused here; see [D033](D033-realtime-collaboration.md).
- Recording the kernel verbs behind each command (COLLAB-2): sharing sends state.

## Design

### What stays the same

One queue, one transaction per user action, refusals that change nothing, and no preview beside a commit.
Phase 1 changes one behavior: undo reaches 48 actions wherever the kernel holds them (UX-15).

### Commands

**Decision: a command is plain data whose `type` names a row of one declaration table (API-10), and it names everything it acts on.**

```ts
// core/commands: one row per command. The table loads in Node, and D027-7 generates the reference from it.
interface CommandDeclaration<A, V> {
  id: string                 // the command's type: "push". Never renamed, never reused with another meaning.
                             // A type of document object has addScene, changeScene and eraseScene.
                             // A placed type needs no eraseX, since `erase` takes placed objects (D014-7),
                             // and one that never changes has no changeX.
                             // Any other verb, such as replaceReference or eraseGuides, does something else.
  title: string
  summary: string            // one sentence
  args: Schema<A>            // base/schema (D002): unknown keys are refused. A reference argument declares the
                             // entity kinds it takes and whether several successors are accepted (D010).
  value: Schema<V>           // what the command made: ids and entity references
  label: string              // message code of its undo entry (D009)
  preview: boolean
  flag?: string              // D006's flag table: while the flag is off the command is refused as unknown
  // D029-1 adds level, since and deprecated.
  run(context: HandlerContext, args: A): Promise<Result<V>>
}

// All a handler may touch. It reads no session, page, storage or clock, keeps no kernel object, emits no
// event, runs no other command, and returns an expected failure as a refusal instead of throwing.
interface HandlerContext {
  mode: "commit" | "preview" | "check"
  document: Draft            // reads see this transaction's earlier changes; writes go to the draft
  geometry: GeometryEdits    // D003's create, load, edit calls and exact queries only, journaled, on definitions
                             // the command names or creates
  resolve(ref: EntityRef): Result<EntityRef[]>            // D010
  newId(): Id                // the next id the command supplied, else one from host.ids; kept with the command
}

interface Command { type: string; ids?: Id[]; at?: Id[]; [argument: string]: unknown }
// ids: for the records it creates. at: the copy it is made in, as an instance path, which the page always fills inside
// an object: points and lengths are true there (D010). Without it, they are in the definition's own coordinates.
// { type: "push", face: { definition, kind: "face", id, version }, distance: 0.9144 }
// From D014-7, erase, transform and arrayCopies also take placed document objects, of any type.

interface TransactionRequest {
  commands: Command[]        // run in order; all commit or none
  actor: Id                  // the person or agent whose undo list the step joins
  source: "user" | "script" | "agent" | "stored" | "remote"   // D030 adds "extension"
  label?: Label              // default: the first command's
  batch?: Id                 // consecutive transactions of one actor that share it are one undo step
  restorePoint?: boolean     // with a batch: keep each definition's saved form from before the batch
  replaces?: Id              // a typed correction: this transaction takes the place of that one
  trial?: boolean            // from D031-1: run on copies, report, and drop them
}
interface Label { code: string; data?: Record<string, unknown> }

// core/api: the members of Core that this design defines. Queries, formats, API versions and the list of commands
// as plain data: D029.
interface Core {
  run(request: TransactionRequest): Promise<Result<Ran>>
  check(request: TransactionRequest): Promise<Result<void>>
  preview(request: PreviewRequest): Promise<Result<Previewed>>
  undo(actor: Id): Promise<Result<Moved>>                      // D031-1 adds batch?: only the newest transaction of it
  redo(actor: Id): Promise<Result<Moved>>
  history(actor: Id): Promise<Result<{ undo: Step[]; redo: Step[] }>>
  log(): Promise<Result<LogEntry[]>>
  restore(document: Opened): Promise<Result<Moved>>    // a document as D011's reader returns it, put in
                                                               // place with an empty history, as start-up does today
  // D032-7 adds receive(...): a document version that another tab or person committed, put in place as "remote".
  attach(versions: VersionSource): void                        // stored definition versions, for undo (D012)
  on<E extends keyof CoreEvents>(event: E, listener: (payload: CoreEvents[E]) => void): () => void
  idle(): Promise<void>                                        // resolves when the queue is empty: for tests
}
interface Moved { transaction: Id; version: Id }               // the document version reached
interface Ran extends Moved { values: unknown[] }              // one value per command
interface Step { transaction: Id; batch?: Id; label: Label; source: TransactionRequest["source"] }
interface LogEntry { transaction: Id; actor: Id; label: Label; commands: Command[]; values: unknown[] }
interface VersionSource { read(definition: Id, version: Id): Promise<unknown | null> }   // the adapter's saved form
interface PreviewRequest { drag: Id; actor: Id; command: Command }                       // drag: one drag of one tool
interface Previewed { previews: Preview[]; base: Record<Id, Id> }                        // base: the definition versions read
```

- **Targets.** A command names its definition, and entities by reference (D010, API-18). A stored, agent or remote source must give the definition version.
- **Frames.** Points are in the frame of the named definition. The tool converts, as `toLocal` does today.
- **Ids.** The issuer may supply the ids of the records a command creates. The core mints the rest, and the value returns them all, in a fixed order (API-9).
- **Actions.** A command never touches the session. The action that issues it then selects what was made. Undo therefore restores no selection (API-16).
- **Log.** `log()` serves macros and tests only: nothing recovers or synchronizes by replay (D000). The kernel's own edit list is unused (API-17).

### Checks and results

**Decision: every call resolves to one result shape, after three checks: the schema, the references, then the handler's own conditions.**

```ts
type Result<T> =             // D000's shape, with Refusal and Notice as D003 fixed them
  | { ok: true; value: T; notices: Notice[] }
  | { ok: false; error: Refusal; notices: Notice[] }

// Codes the executor adds to D003's table, worded by D009:
//   input:        command.unknown, command.invalid
//   stale:        reference.stale, replace.stale, history.overtaken, preview.superseded
//   unavailable:  history.empty, history.unreachable, transaction.too-long
//   fault:        command.failed, history.broken
//   notices:      command.unchanged, history.shortened, history.rerun, subscriber.failed
```

- A wrong argument is refused as `input`, naming the argument (API-15). A target that is gone, or became several where one is needed, is `stale` (API-19, COLLAB-18).
- A handler that throws is a `fault`: rolled back and reported, never shown as a refusal (API-5, ARCH-20).
- A transaction that changes nothing records no step.
- `check` tests each command against the document as it stands. A pass is advice (KA-7).

### The executor

**Decision: one queue per core runs one job at a time, under a written contract tested with an adapter stub that yields (ARCH-11).**

1. A job is a transaction, an undo, a redo, a restore, a preview or a read, such as for saving. Jobs never overlap (DATA-16).
2. Jobs that change the document run in the order issued, and a preview runs only when none of them waits.
3. Each command's targets are resolved inside the job, when its turn comes (ARCH-7, COLLAB-4).
4. A job leaves the document unchanged, or advanced by one transition.
5. A transition is announced before its caller's promise resolves. A subscriber that throws is reported and changes no result (ARCH-5, API-20).
6. A job that throws is rolled back as a fault, and the queue goes on.

Each preview belongs to a drag, and only its newest waiting request runs.
Another actor's commit no longer cancels it.
A client discards a drawn preview once a change record changes a definition version it read (COLLAB-19).

### Atomic transactions

**Decision: a transaction is atomic across definitions (COLLAB-10): record changes go to a draft, and kernel calls are listed in a journal and taken back from it.**

```mermaid
sequenceDiagram
    participant I as Tool, script or agent
    participant E as Executor
    participant H as Handler
    participant G as Adapter
    participant S as Subscribers
    I->>E: run(request)
    E->>E: check schema, resolve references
    E->>H: run(context, args)
    H->>G: edits, each journaled
    G-->>H: result or refusal
    alt a refusal
        E->>G: undo each journaled call, newest first
        E-->>I: refusal, nothing changed
    else all accepted
        E->>E: commit draft, new labels, history entry
        E->>S: change record, patches, records
        E-->>I: ok: transaction id and values
    end
```

- **Records.** Handlers write to a draft, a working copy of the plain document. Commit swaps it in after D010's commit rules and checker, and rollback drops it.
- **Geometry.** Each adapter call is atomic (D003). After a refusal `Geometry.undo` takes each back, newest first. On two loaded models this left both byte-equal ([measured](../reviews/2026-12/measurements.md)). It ends the kernel's redo there and can drop its oldest steps (measured for D031): a waiting redo entry then reruns its commands, and `undoable` is read again.
- **Reach.** A transaction makes at most 48 kernel steps on one definition, within the 50 a loaded one keeps (ARCH-23): 16 commands of 3 steps (D001), or one long copy (D016). Longer work uses a batch.
- **Fault.** If a kernel answer contradicts the journal, history is cleared, the client rebuilds its copies and the user is told ([D001](D001-stabilization.md)).

### Change record and events

**Decision: every transition emits one change record, sent with the state the client's copies need, and the core announces four events.**

```ts
interface ChangeRecord {               // names what changed; carries no state
  sequence: number                     // +1 at each transition; after a gap a subscriber reads again from the core
  origin: "commit" | "undo" | "redo" | "restore" | "remote"    // remote: state received from another client (D033)
  transaction: Id; actor: Id; source: TransactionRequest["source"]; label: Label
  document: Id                         // the open document: a new id means that another one took its place
  version: { from: Id; to: Id }        // document versions. Undo returns to the step's earlier label only when the
                                       // document stands at its later one; otherwise the state gets a new label.
  definitions: Ids & { versions: Record<Id, { from: Id | null; to: Id | null }> }   // null: not in the document
  instances: Ids; objects: Ids
  settings: string[]                   // the keys that changed
  lineage: { step: LineageStep; direction: "forward" | "backward" }[]   // D010: what each entity became
  detached: { object: Id; anchor: number }[]                            // anchors that lost their entity (D010)
}
interface Ids { added: Id[]; changed: Id[]; removed: Id[] }

interface ChangeMessage {              // what the change event carries
  record: ChangeRecord
  patches: ReadModelPatch[]            // D003's, collected during the job and stamped with the versions, in order
  records: {                           // the new value of every record named as added or changed, for the
    definitions: Definition[]          // document mirror (D002); attribute tables: changed entries only, {} for one
                                       // that was emptied
    instances: Instance[]; objects: DocumentObject[]; settings: Partial<Settings>
  }
}

interface CoreEvents {
  change: ChangeMessage                                // every transition
  history: { actor: Id; undo: Step[]; redo: Step[] }   // an actor's lists changed or were shortened
  notice: Notice                                       // something to say that is no caller's result
  activity: { busy: boolean; label?: Label }           // the queue turned busy or idle
}
```

The client applies the whole message; storage and scripts read its record and ask the core for the rest.
`change` replaces D002-3's interim events and the full rebuild in `syncView` (API-8, ARCH-16, COLLAB-9).

### History and undo

**Decision: a history entry is plain data, and undo uses kernel history while it holds the step, and stored definition versions when it does not.**

```ts
interface HistoryEntry {               // replaces the closures of Tx
  transaction: Id; actor: Id; source: TransactionRequest["source"]; batch?: Id; label: Label
  commands: Command[]                  // as run, with minted ids filled in
  definitions: { id: Id; before: Id | null; after: Id | null; calls: number }[]   // labels; adapter calls to take back
  records: { kind: "document" | "definition" | "instance" | "object" | "setting"; id: string; before: unknown; after: unknown }[]
                                       // per key: painting one face stores one entry
  version: { before: Id; after: Id }   // document versions
}

// The limits, each named once in core/commands.
const UNDO_STEPS = 48                  // steps in one actor's undo list; a batch counts as one
const KERNEL_STEPS_PER_DEFINITION = 48 // kernel steps of one transaction on one definition
const KERNEL_STEPS_PER_COMMAND = 3     // D001; two more in a stretched copy (D010); a copy of loose geometry (D016-6) may use all 48.
                                       // A new definition's kernel history holds UNDO_STEPS × 3 steps.
```

```mermaid
flowchart TD
    ask["An actor asks for undo"] --> newest{"Is the actor's newest step still the newest<br/>change to everything it changed?"}
    newest -- no --> overtaken["Refused: history.overtaken"]
    newest -- yes --> held{"Does the kernel still hold<br/>the step's calls?"}
    held -- yes --> kpath["Kernel path: undo call by call,<br/>each answer checked"]
    held -- no --> stored{"Is a stored definition version<br/>at hand for each earlier label?"}
    stored -- yes --> spath["Stored path: load them"]
    stored -- no --> ended["Refused: history.unreachable.<br/>The list ends here, with a notice"]
    kpath --> done["Records put back, labels return,<br/>one change record with origin undo"]
    spath --> done
```

- **Whose step.** Each actor has an undo and a redo list. A commit clears its own actor's redo list, and in other actors' only the entries that touch what it changed (COLLAB-19).
- **Newest change only.** A step is undone only while it is the newest change to everything it changed, so Ana's undo cannot remove Bob's push (COLLAB-3). With one actor it never refuses.
- **Kernel path.** While `undoable` covers a step's calls, `Geometry.undo` takes each back, each answer checked (ARCH-10). Records and labels return to their `before` values (D010).
- **Stored path.** The core loads the definition version each `before` label names, from a restore point or a source the host attached (D012), keeping the one it replaces for redo.
- **Parked definitions.** A removed definition stays in the adapter, with its kernel history, while a history entry names it. New and Open park the whole `Geometry` (D003), so undo still works.
- **End of reach.** A step neither path can serve leaves the list with every older one, with a notice. One transaction always fits (Reach); a longer batch needs a restore point.
- **Limits.** The undo limit counts user actions (DOCS-19) and sets the kernel history of new definitions, in place of 400 (KA-15). A loaded or cloned definition keeps 50 kernel steps (workaround 8). The memory that history keeps in use counts against D007's budget (PERF-13).

Redo mirrors undo.

### Corrections and batches

**Decision: a typed correction names the transaction it replaces, and a *batch* id joins transactions into one undo step.**

- `replaces` is accepted only while undo would take back that transaction (ARCH-2, BUG-4, API-6).
- The old step is undone and the new commands run, as one transition with one change record.
- If they are refused before any of their kernel calls commits, `Geometry.redo` restores the old step (measured on the kernel's `redo`).
- After such a call, kernel `redo` would replay that call instead (measured, BUG-5). The journal shows this, so the old step's commands are rerun as a transition of its own. A notice says that its entities have new ids.
- Consecutive transactions of one actor with one `batch` undo as one step. With `restorePoint` the core first saves each definition the batch changes, so a script run undoes whatever its length (API-7). Of 60 pushes on a loaded box, kernel undo took back 50, and the saved form all (measured).

### Migration

**Decision: a facade, a thin layer over today's code, first makes every operation callable as a command; then handlers move onto the journal in four waves.**

| Wave | Commands |
| --- | --- |
| 1 Records only | `rename`, `paint` and a new `setSetting` |
| 2 Draw and erase | `line`, `arc`, `rectangle`, `circle`, `closeChainAsGroup`, `erase` |
| 3 Corrected edits | `push`, `inset`, `transform`, `arrayCopies`, with their previews |
| 4 Definitions and documents | `makeGroup`, `makeUnique`, `explode`, `boolean`, `followMe`, then `replaceDocument` and the sample |

Until its wave an operation keeps its `Tx`, which shares the undo list and names the definitions it touched for the change record.
Units become a document setting (D010); D013 moves the units control onto `setSetting` (API-16, DATA-15).
`replaceDocument` takes a whole document as data, units included, as one undo step; D012 opens documents through `restore`, and D032 merges through `applyMerge`.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | A facade, then four waves. | Tools switch once, and each wave stays small. | Rewriting the 18 operations in one change. |
| 2 | A draft for records, and kernel calls taken back one by one, on one queue. Replaces [ADR-0007](../decisions/0007-one-edit-queue-with-transactions.md). | It works for loaded and new definitions. | One kernel history shared through `groupTop`: loaded models cannot join one (D000), and a commit on one definition cleared another's redo (measured). |
| 3 | Undo by kernel history, then stored definition versions, then a visible end. Replaces [ADR-0008](../decisions/0008-application-undo-list-capped-at-48.md). | The kernel path takes 5 ms and the stored path 160 ms at 2,400 faces (D000). | A stored definition version at every commit: 8 ms and 2 to 3 MB at 2,400 faces (D000). Inverse commands: geometry has no exact inverse. |
| 4 | Undo is per actor, newest change only. | It cannot remove another's work, and labels still name content. | One shared list. Removal by merge (D033). |
| 5 | One `change` event with its `origin`, and three others. | One record drives every subscriber (D000 rule 6). | An event per kind of transition. |
| 6 | A correction names its transaction, restored by kernel redo, else by a rerun. | It is bound to a step, not a label. | A clone before each correction: 42 ms at 2,400 faces (D000). |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. |
| Performance | A restore point costs one save per definition: 8 ms at 2,400 faces (D000). |
| Security and privacy | Every command passes its schema first, whatever its source. |
| Accessibility | Entries and notices carry codes that [D025](D025-accessibility-i18n.md) can translate and announce (A11Y-14). |
| Help and documentation | D027-7 generates the command reference from the table (DOCS-9). The [glossary](../glossary.md) gains actor, batch, restore point and parked definition. |
| Tests | The queue contract on a yielding stub. Random commands, undo and redo against D010's checker. History cases join D003-1's suite. |
| Kernel | All experimental, stable by 2027-Q2: `undo`, `redo`, one history per `Model`, `MeshHistory({ maxStackSize })`, `saveModel`, `loadModel`, and dry runs and `canRun` through D003's modes. Largest cases verified: undo, redo, save and load at 2,400 faces (D000); 118 random edits undone (BUG report); Booleans rolled back on small solids, one round (this design). Without kernel history every step needs a stored definition version. Missing: a history option on `clone` and `loadModel` (D003 requests it). |

## Risks

| Risk | Response |
| --- | --- |
| Rollback and undo trust kernel history, tested only on small models. | Every answer is checked, and a mismatch clears history. |
| A wave changes untested behavior. | Each wave is one pull request under [D005](D005-quality-engineering.md)'s suite. |
| Not verified: the contract in a worker, two actors in practice. | D003-5's spike runs edits, undo and previews in a worker, and D004-9 tests two actors. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D004-1 | The queue and its contract, with previews per drag | 1 | M | D002-5, D003-6 | With an adapter stub that yields, one test per rule passes, and another actor's commit cancels no waiting preview. |
| D004-2 | Command table, schemas, `check`, results; tools and actions issue commands only. Replaces D001's target checks. | 1 | L | D004-1, D010-2, D010-4 | API-2's two headless calls succeed in Node, and the bad operation calls of API-15 and API-19 are refused naming the argument. |
| D004-3 | Journal, draft, entries as data; wave 1. Replaces D001's transaction ids. | 1 | M | D004-2, D010-3, D009-1 | A call refused after two accepted ones leaves both definitions unchanged, and undoing `setSetting` restores the units. |
| D004-4 | Change record, change message, events, `restore` | 1 | M | D004-3, D002-7, D003-8 | Each transition emits one record with the next sequence number, and painting one face names one definition. |
| D004-5 | Kernel path, parked definitions, the limits; wave 2. Replaces D001's trim to 42. | 1 | M | D004-3, D003-7 | On a new definition 48 Offsets undo, on a loaded one the list ends with a notice, and the README states the rule. |
| D004-6 | `replaces`; wave 3. Replaces D001's tool memory. | 1 | M | D004-5 | The replacing sequences of API-6 and BUG-5 end in a refusal with shape and undo list as they were, and BUG-4's typed value changes only its own object. |
| D004-7 | Wave 4: commands that make or join definitions | 1 | M | D004-6 | With each command's last call refused in turn, every definition is byte-equal to before. |
| D004-8 | `replaceDocument` and the sample; the old write path deleted | 1 | M | D004-7, D004-4, D013-3 | `ops`, `Tx`, `transact`, interim events and the baseline entries for live objects are gone, and undo reverses New and Open. |
| D004-9 | Actors and batches | 1 | M | D004-8 | With two actors in Node, undo under another's step is refused, a commit elsewhere keeps a redo list, and a batch undoes as one. |
| D004-10 | Stored path, restore points, the log | 1 | M | D004-9 | A batch of 60 steps on a loaded definition undoes to byte-equal content, and a step past kernel depth undoes from an attached source. |

## Open questions

The owner accepted both recommendations on 1 January 2027.

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | How many actions should undo keep? | 48, as today. More, within a memory budget. | 48 in Phase 1; D007 raises it once the House model is measured. |
| 2 | Is a message enough when undo ends early on an opened model? | A message. Automatic restore points. | A message; D012's local history goes further back. |

## Changes after acceptance

| Date | Change | Agreed |
| --- | --- | --- |
| 2027-01-01 | Both open questions are marked as answered. A sentence that repeated the dependency of D004-3 on D009-1 is gone, to stay within the word limit. | The owner answered "Yes, go straight on", which accepts the recommendations. The shorter text changes no meaning. |
| 2027-01-01 | "Or 25 Offsets" is gone from Limits: since kernel 0.2.1 an offset costs one kernel step. | A correction found in the upgrade to kernel 0.2.1. |
| 2027-01-01 | A command can name the copy it is made in (`at`), and may use two more kernel steps in a stretched one. Entering a stretched instance is no longer a command. | Follows from [ADR-0043](../decisions/0043-a-stretched-copy-is-edited-as-it-looks.md), the owner's answer on stretched copies. |
