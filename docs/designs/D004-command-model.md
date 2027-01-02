# D004 Command model: one write path, transactions, undo and events

| | |
| --- | --- |
| Status | Accepted |
| Area | Foundations |
| Phase | 1 |
| Depends on | D001, D002, D003, D009, D010, D034 |
| Addresses | 2026-12 review: API-2, API-5, API-6, API-8, API-10, API-15, API-16, API-17, ARCH-10, ARCH-11, COLLAB-2, COLLAB-3, COLLAB-19, DOCS-19, KA-15, PERF-13, UX-15, ARCH-2, ARCH-5, ARCH-7, ARCH-16, ARCH-20, ARCH-23, BUG-4, BUG-5, API-7, API-9, API-18, API-19, API-20, COLLAB-4, COLLAB-9, COLLAB-10, COLLAB-18, A11Y-14, DATA-15, DATA-16, DOCS-9 |
| Tracking issue | [#9](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/9) |

## Summary

Every change to a document becomes a *command*: plain data, declared in one table and checked before it runs.
One executor runs commands in transactions on one queue, and takes a refused transaction back on every definition it touched.
Every transition emits one change record, which display, storage and scripts follow.
Undo takes back the newest *step* of the *actor* (person or agent) who asks, by putting back what the step changed ([ADR-0047](../decisions/0047-undo-follows-stored-changes.md)).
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
- Time and memory budgets: [D007](D007-performance.md). Undo across a reload: [D034](D034-history.md).
- Undoing what another actor has changed since: refused here; see [D033](D033-realtime-collaboration.md).
- Recording the kernel verbs behind each command (COLLAB-2): sharing sends state.

## Design

### What stays the same

One queue, one transaction per user action, refusals that change nothing, and no preview beside a commit.
Phase 1 changes one behavior: undo reaches 48 actions in every model, an opened one too (UX-15).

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
  actor: Id                  // who makes the change: a person, an agent, a script or an extension
  for?: Id                   // the person a program works for. The step of a script or an extension joins that person's
                             // undo list, because it answers their click. An agent's stays in its own
  source: "user" | "script" | "agent" | "stored" | "remote"   // D030 adds "extension"
  label?: Label              // default: the first command's
  batch?: Id                 // consecutive transactions of one actor that share it are one undo step. After an undo took some of
                             // them back, a later one with the same id is refused as history.overtaken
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
  undo(actor: Id, past?: boolean): Promise<Result<Moved>>      // past, from D034-2: the key was pressed again at the opening.
                                                               // Without it Undo answers history.opening there, and changes
                                                               // nothing. D031-1 adds batch?: only its newest transaction
  redo(actor: Id): Promise<Result<Moved>>
  goTo(version: Id): Promise<Result<Moved>>                    // from D034-2: a row of the History list. Its record has origin
                                                               // "undo" if it takes any step back, else "redo", and carries
                                                               // the lineage of each step on the way
  history(actor: Id): Promise<Result<{ undo: StepSummary[]; redo: StepSummary[] }>>    // the steps in memory, which from D034-2
                                                               // `restore` fills with the newest of its place
  log(): Promise<Result<LogEntry[]>>
  restore(document: Opened, place?: Place): Promise<Result<Moved>>     // a document as D011's reader returns it, put in
                                                               // place. Its history is empty, as at start-up today, or from
                                                               // D034-2 goes on at a place in a stored one
  // D032-7 adds receive(...): a document version that another tab or person committed, put in place as "remote".
  attach(versions: VersionSource): void                        // stored steps, for undo beyond those in memory (D012)
  forget(): Promise<Result<void>>                              // from D034-3: drops the steps in memory and parked definitions,
                                                               // for "Clear history"
  on<E extends keyof CoreEvents>(event: E, listener: (payload: CoreEvents[E]) => void): () => void
  idle(): Promise<void>                                        // resolves when the queue is empty: for tests
}
interface Moved { transaction: Id; version: Id }               // the document version reached
interface Ran extends Moved { values: unknown[] }              // one value per command
interface StepSummary { transaction: Id; batch?: Id; label: Label; source: TransactionRequest["source"] }
interface LogEntry { transaction: Id; actor: Id; label: Label; commands: Command[]; values: unknown[] }
interface Place {                                              // document versions in a stored history
  head: Id                                                     // the one on screen: what `document` holds
  ahead: Id                                                    // the end that Redo leads to
  opened: { version: Id; time: number }                        // the newest opening, where Undo stops once (D034)
}
interface VersionSource {                                      // what storage gives the core (D012); null: it holds none. It rejects
                                                               // where stored bytes cannot be read. Then, and where a step does not
                                                               // fit, Undo answers history.broken and changes nothing. Earlier whole
                                                               // versions stay in reach by goTo
  step(version: Id): Promise<HistoryEntry | null>              // the step that made a document version
  read(definition: Id, version: Id): Promise<unknown | null>   // a definition's records, rebuilt from the nearest whole version
}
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
//   unavailable:  history.empty, history.opening (D034-2), transaction.too-long
//   fault:        command.failed, history.broken
//   notices:      command.unchanged, subscriber.failed; and until D004-10 history.shortened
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
        E->>E: commit draft, new labels, the step
        E->>S: change record, patches, records
        E-->>I: ok: transaction id and values
    end
```

- **Records.** Handlers write to a draft, a working copy of the plain document. Commit swaps it in after D010's commit rules and checker, and rollback drops it.
- **Geometry.** Each adapter call is atomic (D003). After a refusal `Geometry.undo` takes each back, newest first. On two loaded models this left both byte-equal ([measured](../reviews/2026-12/measurements.md)). It ends the kernel's redo there and can drop its oldest steps (measured for D031), so `undoable` is read again.
- **Reach.** A transaction makes at most 48 kernel steps on one definition, within the room that its history keeps (ARCH-23): 16 commands of 3 steps (D001), or one long copy (D016). Longer work uses a batch.
- **Fault.** If a kernel answer contradicts the journal, or the records after a rollback are not the stored ones, those are loaded again. The history stays, the client rebuilds its copies and the user is told ([ADR-0047](../decisions/0047-undo-follows-stored-changes.md)).

### Change record and events

**Decision: every transition emits one change record, sent with the state the client's copies need, and the core announces four events.**

```ts
interface ChangeRecord {               // names what changed; carries no state
  sequence: number                     // +1 at each transition; after a gap a subscriber reads again from the core
  origin: "commit" | "undo" | "redo" | "restore" | "remote"    // remote: state received from another client (D033)
  transaction: Id; actor: Id; source: TransactionRequest["source"]; label: Label
  document: Id                         // the open document: a new id means that another one took its place
  version: { from: Id; to: Id }        // document versions. Undo returns to the step's earlier label when nobody else's step
                                       // came after it; otherwise it makes a new step, with a new label. Its definitions
                                       // return to their earlier labels in both cases.
  definitions: Ids & { versions: Record<Id, { from: Id | null; to: Id | null }> }   // null: not in the document
  instances: Ids; objects: Ids
  settings: string[]                   // the keys that changed
  lineage: { step: LineageStep; direction: "forward" | "backward" }[]   // D010: what each entity became
  detached: { object: Id; anchor: number }[]                            // anchors that lost their entity (D010)
}
interface Ids { added: Id[]; changed: Id[]; removed: Id[] }

interface ChangeMessage {              // what the change event carries
  record: ChangeRecord
  step?: HistoryEntry                  // the step this transition made, for storage. None when Undo or Redo only moved the head
  ahead?: Id                           // from D034-2: the end that Redo now leads to, for storage (D012)
  assets?: Part[]                      // pictures and other binary content that the step brings, for storage (D011, D012)
  patches: ReadModelPatch[]            // D003's, collected during the job and stamped with the versions, in order
  records: {                           // the new value of every record named as added or changed, for the
    definitions: Definition[]          // document mirror (D002); attribute tables: changed entries only, {} for one
                                       // that was emptied
    instances: Instance[]; objects: DocumentObject[]; settings: Partial<Settings>
  }
}

interface CoreEvents {
  change: ChangeMessage                                // every transition
  history: { actor: Id; undo: StepSummary[]; redo: StepSummary[] }   // an actor's lists changed
  notice: Notice                                       // something to say that is no caller's result
  activity: { busy: boolean; label?: Label }           // the queue turned busy or idle
}
```

The client applies the whole message, storage keeps its step, and scripts read its record and ask the core for the rest.
`change` replaces D002-3's interim events and the full rebuild in `syncView` (API-8, ARCH-16, COLLAB-9).

### History and undo

**Decision: a step holds each record that a transaction changed, before and after. Undo puts the earlier records back, and the kernel's own undo is a shortcut whose result is compared ([ADR-0047](../decisions/0047-undo-follows-stored-changes.md)).**

```ts
interface HistoryEntry {               // one step: made inside the job, before the next one runs, and never changed.
                                       // It replaces the closures of Tx
  transaction: Id; batch?: Id; label: Label
  actor: Id; for?: Id; source: TransactionRequest["source"]   // who made it, and for whom
  time: number                         // from the host's clock (D002)
  document: Id
  version: Id                          // the document version it made
  parents: Id[]                        // the document versions it was made on: one, or two after a merge or a kept draft (D032,
                                       // D034). `before` and Undo always mean the first, which was the head
  commands: Command[]                  // as run, with minted ids and the version of each reference filled in
  values: unknown[]                    // what each command returned
  replaces?: Id                        // the transaction whose place it took, after a typed correction. No list shows that one
  undoes?: Id[]                        // the transactions it takes back, because somebody else's step came after them. The next
                                       // Undo passes over them and over this one, and Redo puts them back by one more such step
  definitions: { id: Id; before: Id | null; after: Id | null; change: RecordChange }[]
                                       // each definition whose content changed, with its labels; null: not in the document.
                                       // D034-1 adds `change`
  records: { kind: "document" | "definition" | "instance" | "object" | "setting"; id: string; before: unknown; after: unknown }[]
                                       // what changed outside that content, such as a name or a placement; a setting by its key
  lineage: LineageStep[]               // what became of each face and edge (D010)
}
interface RecordChange {               // one definition's content, compared record by record: the kernel's records, which
                                       // Geometry.changed gives (D003), and the attributes of its faces and edges
  tables: Record<string, Record<string, { before?: unknown; after?: unknown }>>   // those that differ, −0 and 0 too. The core's own
                                       // two are "attributes.faces" and "attributes.edges", and never reach `put`
  order?: Record<string, unknown>      // what moved within a table: the kernel reads that order, and a hash covers it
}
// Beside each step, in memory only: how many adapter calls the shortcut takes back in each definition.

// The limits, each named once in core/commands.
const UNDO_STEPS = 48                  // the newest steps, which memory holds; a batch counts as one
const KERNEL_STEPS_PER_DEFINITION = 48 // kernel steps of one transaction on one definition, so that it can be rolled back
const KERNEL_STEPS_PER_COMMAND = 3     // D001; two more in a stretched copy (D010); a copy of loose geometry (D016-6) may use all 48.
                                       // Each definition's kernel history, also a loaded or cloned one's (workaround 8), holds
                                       // UNDO_STEPS × 3 steps and those of a refused transaction, for the shortcut (KA-15).
```

```mermaid
flowchart TD
    ask["An actor asks for undo"] --> step["The newest step that counts for them: their own,<br/>or that of a script or an extension in their name"]
    step --> since{"What have others<br/>changed since?"}
    since -- "the same definition or record" --> overtaken["Refused: history.overtaken"]
    since -- "something else" --> beneath["A new step<br/>takes it back"]
    since -- "nothing" --> behind["The head, which is the version<br/>on screen, goes back before it"]
    beneath --> short{"The kernel's undo: does it hold the step,<br/>and give the stored records?"}
    behind --> short
    short -- yes --> done["One change record<br/>with origin undo"]
    short -- no --> load["The stored records<br/>are loaded"] --> done
```

- **Steps of others.** Undo is refused where another actor has since changed the same definition or record, so Ana's undo cannot remove Bob's push (COLLAB-3). Elsewhere a new step takes the old one back.
- **Shortcut.** While `undoable` covers a step's calls, `Geometry.undo` takes them back, each answer read (ARCH-10). Only equal records count: after a loose line that ended inside a hole of a face they differed ([study](../reviews/2027-01-history-and-sharing/README.md)).
- **Stored records.** Otherwise `Geometry.put` loads the records that the step holds. No command runs again, so ids and labels return (D010).
- **Redo** mirrors undo. An edit empties its own actor's Redo, and takes from another's only the steps whose things it changed (COLLAB-19).
- **How far.** In Phase 1 memory alone holds the steps, the newest 48 (DOCS-19): a reload ends undo, and an edit drops what its actor had undone. From D034-2 storage keeps every step, and Undo goes on past a reload and, after one stop, past the opening ([ADR-0046](../decisions/0046-undo-goes-back-past-the-opening.md)).
- **Until D004-10** undo and redo use the kernel's history alone. Where it ends, the list ends with a notice, and a fault clears it.
- **Parked definitions.** For the shortcut, a removed definition stays in the adapter while a step in memory names it. New and Open park the whole `Geometry` (D003).
- **Memory.** What history keeps in memory counts against D007's budget (PERF-13).

### Corrections and batches

**Decision: a typed correction names the transaction it replaces, and a *batch* id joins transactions into one undo step.**

- `replaces` is accepted only while undo would take back that transaction (ARCH-2, BUG-4, API-6).
- The old step is undone and the new commands run, as one transition with one change record.
- If they are refused, the old step returns from its stored records, with its ids. After an accepted call the kernel's redo would replay that call instead (measured, BUG-5).
- Consecutive transactions of one actor with one `batch` undo as one step, whatever their number (API-7). That is refused if another actor has changed one of their definitions since the first.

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
| 3 | Undo puts back the records that a step changed. The kernel's undo is a compared shortcut ([ADR-0047](../decisions/0047-undo-follows-stored-changes.md)). | It is exact, in an opened model too, and can be stored. At 2,400 faces the shortcut takes 62 ms, about 86 with the comparison, and loading 308 ([study](../reviews/2027-01-history-and-sharing/README.md), headless Chromium). | The kernel's history first: it ends at a reload. Commands run again. Whole definitions at each step. Inverse commands: geometry has no exact inverse. |
| 4 | Undo is per actor. It is refused where another has since changed the same thing; elsewhere a new step takes the old one back ([ADR-0047](../decisions/0047-undo-follows-stored-changes.md)). | It cannot remove another's work, and labels still name content. | One shared list. |
| 5 | One `change` event with its `origin`, and three others. | One record drives every subscriber (D000 rule 6). | An event per kind of transition. |
| 6 | A correction names its transaction, whose step returns from its records after a refusal ([ADR-0047](../decisions/0047-undo-follows-stored-changes.md)). | It is bound to a step, not a label. | A clone before each correction: 42 ms at 2,400 faces (D000). |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None. |
| Performance | Each edit compares records: 4 ms at 500 faces, 21 to 26 at 2,400 (headless Chromium, [study](../reviews/2027-01-history-and-sharing/README.md)). |
| Security and privacy | Every command passes its schema first, whatever its source. |
| Accessibility | Entries and notices carry codes that [D025](D025-accessibility-i18n.md) can translate and announce (A11Y-14). |
| Help and documentation | D027-7 generates the command reference from the table (DOCS-9). |
| Tests | The queue contract on a yielding stub. Random commands, undo and redo against D010's checker. History cases join D003-1's suite. |
| Kernel | All experimental, stable by 2027-Q2: `undo`, `redo`, one history per `Model`, `MeshHistory({ maxStackSize })`, `saveModel`, `loadModel`, and dry runs and `canRun` through D003's modes. Largest cases verified: undo, redo, save and load at 2,400 faces (D000); Booleans rolled back on small solids (this design). Without kernel history, rollback and undo load stored records. |

## Risks

| Risk | Response |
| --- | --- |
| Rollback trusts kernel history, tested only on small models. | Every answer is checked. After a mismatch the stored records are loaded. |
| A wave changes untested behavior. | Each wave is one pull request under [D005](D005-quality-engineering.md)'s suite. |
| Not verified: the contract in a worker, two actors in practice. | D003-5's spike runs edits, undo and previews in a worker, and D004-9 tests two actors. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D004-1 | The queue and its contract, with previews per drag | 1 | M | D002-5, D003-6 | With an adapter stub that yields, one test per rule passes, and another actor's commit cancels no waiting preview. |
| D004-2 | Command table, schemas, `check`, results; tools and actions issue commands only. Replaces D001's target checks. | 1 | L | D004-1, D010-2, D010-4 | API-2's two headless calls succeed in Node, and the bad operation calls of API-15 and API-19 are refused naming the argument. |
| D004-3 | Journal, draft, steps as data, but for `change` (D034-1); wave 1. Replaces D001's transaction ids. | 1 | M | D004-2, D010-3, D009-1 | A call refused after two accepted ones leaves both definitions unchanged, and undoing `setSetting` restores the units. |
| D004-4 | Change record, change message, events, `restore` | 1 | M | D004-3, D002-7, D003-8 | Each transition emits one record with the next sequence number, and painting one face names one definition. |
| D004-5 | Undo by the kernel, parked definitions, the limits; wave 2. Replaces D001's trim. | 1 | M | D004-3, D003-7 | On a new and on a loaded definition 48 Offsets undo, and the README states the rule. |
| D004-6 | `replaces`; wave 3. Replaces D001's tool memory. | 1 | M | D004-5, D034-1 | The replacing sequences of API-6 and BUG-5 end in a refusal with shape and undo list as they were, and BUG-4's typed value changes only its own object. |
| D004-7 | Wave 4: commands that make or join definitions | 1 | M | D004-6 | With each command's last call refused in turn, every definition is byte-equal to before. |
| D004-8 | `replaceDocument` and the sample; the old write path deleted | 1 | M | D004-7, D004-4, D013-3 | `ops`, `Tx`, `transact`, interim events and the baseline entries for live objects are gone, and undo reverses New and Open. |
| D004-9 | Actors and batches | 1 | M | D004-8 | With two actors in Node, undo is refused where the other changed the same definition since, and elsewhere makes a new step, a commit elsewhere keeps a redo list, and a batch undoes as one. |
| D004-10 | Undo and redo from stored records, faults that keep the history, the log | 1 | M | D004-9, D034-1 | On a loaded definition 48 steps, a batch of 60 and a loose line that ended inside a hole of a face undo and redo to equal records, and a fault keeps the history. |

## Open questions

The owner accepted both recommendations on 1 January 2027, and changed the second on 2 January ([ADR-0047](../decisions/0047-undo-follows-stored-changes.md)).

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | How many actions should undo keep? | 48, as today. More, within a memory budget. | 48, in memory; D007 raises it once the House model is measured. |
| 2 | Is a message enough when undo ends early on an opened model? | A message. Automatic restore points. No early end. | No early end: undo loads stored records. |

## Changes after acceptance

| Date | Change | Agreed |
| --- | --- | --- |
| 2027-01-01 | Both open questions are marked as answered. A sentence that repeated the dependency of D004-3 on D009-1 is gone, to stay within the word limit. | The owner answered "Yes, go straight on", which accepts the recommendations. The shorter text changes no meaning. |
| 2027-01-01 | "Or 25 Offsets" is gone from Limits: since kernel 0.2.1 an offset costs one kernel step. | A correction found in the upgrade to kernel 0.2.1. |
| 2027-01-01 | A command can name the copy it is made in (`at`), and may use two more kernel steps in a stretched one. Entering a stretched instance is no longer a command. | Follows from [ADR-0043](../decisions/0043-a-stretched-copy-is-edited-as-it-looks.md), the owner's answer on stretched copies. |
| 2027-01-02 | Undo puts back the records that each step holds, and the kernel's undo is a shortcut whose result is compared. Before, the kernel's history came first, then stored definition versions, then the end of the list. Changes the Summary, "Atomic transactions", "History and undo", "Corrections and batches", decisions 3, 4 and 6, question 2, and D004-3, D004-5, D004-6, D004-9 and D004-10. `HistoryEntry` holds the whole step of [D034](D034-history.md). A fault keeps the history, where it cleared it. A refused correction returns with its ids, where its commands could run again. A batch needs no `restorePoint`, and its undo is refused if another actor changed one of its definitions meanwhile. Undo beneath another actor's step is a step of its own. The codes `history.unreachable` and `history.rerun` are gone, and `history.shortened` goes with D004-10. D004-6 now waits for D034-1 too. Four sentences that D003, D005, the glossary and the measurements repeat are gone, to stay within the word limit. | The owner answered "Yes" to changing D000, D003, D004, D005 and D010 for it. [ADR-0047](../decisions/0047-undo-follows-stored-changes.md). |
| 2027-01-02 | From D034-2 undo goes on past a reload and past the opening of a model, where it stops once. Before, both ended it. So `undo` gains `past`, `restore` a place in a history, and `VersionSource` the steps, and `goTo` is new. | The owner answered "Yes" to the question whether Undo may go back past the moment the model was opened, with one stop there that says so. [ADR-0046](../decisions/0046-undo-goes-back-past-the-opening.md). |
