# D030 Extensions

| | |
| --- | --- |
| Status | Proposed |
| Area | Platform |
| Phase | 5 |
| Depends on | D002, D004, D008, D009, D010, D011, D012, D014, D015, D022, D024, D028, D029, D031, D034 |
| Addresses | 2026-12 review: API-11, API-14 |
| Tracking issue | [#35](https://github.com/briangbrown/Commonplace-Kernel-Modeler/issues/35) |

## Summary

Users will be able to let other people's code run on their models ([ADR-0041](../decisions/0041-own-scripts-agents-and-extensions.md)).
This direction design fixes the approach.
An extension will be one file that the user installs, adding actions, tools, panels, file formats or display styles.
It is a caller of [D029](D029-scripting-headless.md)'s, with a grant, limits and a Stop.
Its code runs in a *sealed frame*, which the browser treats as another site, without network.
A document made with an extension opens complete without it.
Seven rules must hold from now on, because files and promises cannot be changed later.

## Problem

- **Every addition means editing `app.js`.** Snapping, the info panel and export are single functions there. A tool added at run time had no button, key or overlay (API-11).
- **Nothing would separate foreign code from the user's work.** Code in the page could rewrite the autosave (API-14).

## Goals

1. An extension adds an action, tool, panel, format or style without a change to Plumbline.
2. It reaches the open document, within its powers, and nothing else.
3. A document that used it opens, edits and saves without it, and loses nothing.
4. Nothing built earlier has to be undone for it.

## Non-goals

- The API, callers, and the user's own scripts: D029.
- The tables through which built-in features are added (API-11): [D014](D014-inference-guides.md), [D015](D015-modeling-tools.md), [D022](D022-interface-shell.md), [D024](D024-visual-design-rendering.md), [D028](D028-interoperability.md).
- A store ([D000](D000-overview.md#not-planned)), and updates unseen.
- **Snap providers from extensions,** which API-11 asks for. A provider reads the client's own records at every pointer move. A tool can steer the built-in snaps instead.
- Extensions on the command line, though D029's interpreter could run them.

## Design

### What must stay open now

**Decision: only what is stored, published or promised must be right before the full design.**

| # | Rule | Kept by |
| --- | --- | --- |
| 1 | A colon marks an extension's name, `<namespace>:<name>`. Plumbline's own ids never hold one. | [D002](D002-architecture.md), D010-7, D010-8 |
| 2 | An unknown object type, attribute, preference, style or `ext` entry (an extension's slot in a document) is kept and written back. | D010-7, D011-8, D022-5, D024-6 |
| 3 | When a face or edge is split or joined, an attribute whose key has a colon follows it (`source` in D010), even without its extension. | D010-8 |
| 4 | An asset, such as a picture, stays in the file while any text in the document record equals its name. | D011-7 |
| 5 | A program must accept an unknown `source` (D004), and a version that changes under it. | D029-2 |
| 6 | Only plain data crosses the API, and a tool's `on` stays a pure function over plain data. | D002, D015-3, D029-2 |
| 7 | Foreign code never runs as a program of the page or of a plain worker. | [D008](D008-security-privacy.md), D029-5 |

The tables need no change now, because only our own code reads them.

### What an extension is

**Decision: an extension is one JavaScript file with a header, installed by the user from the device.**

```ts
// The header: JSON at the top of the file, read without running it, as a script's is (D029).
interface ExtensionHeader {
  id: string                            // its namespace: "org.example.stairs". Never renamed; "plumbline" is ours (D010).
                                        // Lower-case letters, digits, dots and hyphens
  title: string; author: string; release: string
  api: string                           // the API version it was written for: "1.0". Checked as a script's is
  key?: string                          // the author's public key, which signs the file. Without one, any changed file asks again
  may: ("read" | "edit" | "export")[]   // "read" gives it an Api (D029). Without it, it sees only what a call hands it
  rows: {                               // rows for the tables; ids are given without the namespace
    actions?: object[]; tools?: object[]; panels?: object[]
    formats?: object[]; styles?: DisplayStyle[]; preferences?: object[]   // schemas in them are JSON Schema
  }
  texts: Record<string, Record<string, string>>   // by language, then by text code (D009)
}
```

- **Installing** shows the title, the author ("not checked") and the powers.
- **Updating** is installing a newer file. It asks again if the powers grew or the author's key changed, because elsewhere the harm came with an update.
- **Settings** lists installed extensions, to turn off or remove. They are kept in [D012](D012-storage.md)'s database, never in a document.

A library of components is a document ([D016-10](D016-objects.md)), and needs no extension.

### What it can add

**Decision: an added row is plain data; where a built-in row has a function, Plumbline sends the extension a call and checks its answer.**

The *registry* is the run-time form of the tables: built-in rows, then those of extensions.

| Table | In the header | Answered by its code |
| --- | --- | --- |
| Actions | Title, summary, menu, icon by name, keys not yet in use | Queries and commands, as a script sends. One undo step. |
| Tools | The row without `on`. No camera tools. | `on` (D015). It reads a copy of what lies under the pointer, and what it runs is commands only. |
| Panels | Title, icon | A list of texts, fields, choices and buttons, which Plumbline draws under the extension's name |
| Formats | Title, file name endings, options | A converter: one file in, one file out |
| Styles, preferences | The whole row | Nothing. An extension reads only its own preferences. |
| Commands, queries, events, snaps | Not open to extensions | |

**A converter** translates between its format and one that Plumbline knows, such as glTF or STEP.
On import, Plumbline's own reader then applies its limits and loss report.

### How it runs

**Decision: each extension runs in a worker inside a sealed frame of its own, started at first use, and edits only in answer to the user.**

```mermaid
flowchart LR
    file["Extension file"] -->|user installs| registry["Registry: menus, tools,<br/>panels, styles"]
    user["Click, key or field"] --> registry
    registry -->|call| frame["Its own sealed frame"]
    frame -->|answer| registry
    frame -->|queries, commands| api["Api with its powers"]
    api --> core["Core"]
```

- **Edits** are accepted only while a call is open, and the user's Undo takes them back. Long work goes into a draft ([D031](D031-agents.md)).
- **Identity.** D029's `Caller` and D004's requests gain the source `extension`, and the `Caller` its namespace.
- **Agents** use what it adds only with the same powers, and get its texts as data.
- **Failure.** Each run needs D029's limit inside its own engine, because a full memory can end every sealed frame, and the page too ([study](../reviews/2027-01-history-and-sharing/README.md)). An error cancels the step and names the extension. One that was running when the tab died stays off until turned on again.

### Its data in a document

**Decision: what an extension makes is ordinary geometry; its own data only helps it edit that geometry again.**

It may keep objects and attributes under its namespace, and one `ext` entry of `{ title, release, data }`.
Plumbline will gain commands that write these, and the `Api` refuses another namespace.
Its objects are never drawn, so the model looks the same without it.
A notice says: "This document holds data from the extension “Stairs”, which is not installed. The model is complete."

### When the full design starts

**Decision: it waits for no other decision of the owner (ADR-0041), only for two facts.**

1. API 1.0 is declared (D029-9).
2. The isolation and limits that D029-5 tests hold in each browser. Where they do not, no foreign code runs.

## Decisions

| # | Decision | Why | Rejected alternative |
| --- | --- | --- | --- |
| 1 | One file, from the device. SketchUp's extensions, in Ruby (not verified here), will not run: departs from D000 rule 3. | Code changes only when the user changes it. | Loading from a web address. |
| 2 | Rows are data, and code answers calls. | Foreign code never enters the page. | A plug-in object in the page (API-14). |
| 3 | An extension issues Plumbline's commands and adds none. | History, macros and files never depend on it. | Its own handlers: the core's queue would wait on foreign code. |
| 4 | A format is a converter between files. | Checks and limits stay in one place. | D028's modules: they get the kernel's stored form, in a worker that can read stored documents. |
| 5 | Plumbline draws its panels. | They show whose they are, and keyboard rules hold. | A visible frame of its own. |

## Cross-cutting effects

| Concern | Effect |
| --- | --- |
| File format | None: D011's open places hold its data. Storing extensions makes that release a `barrier` (D012). |
| Performance | A small call took under 0.1 ms ([measured](../reviews/2026-12/measurements.md) for D029, in Chromium); a pointer move may take 4 ms at the House model ([D007](D007-performance.md)). Not verified: with a tool's real input. |
| Security and privacy | No policy exception beyond D029-5's, whose frame script it shares. |
| Accessibility | Plumbline draws everything, so [D025](D025-accessibility-i18n.md)'s rules hold. |
| Help and documentation | A guide for authors. The [glossary](../glossary.md) gains extension, namespace, registry and converter. |
| Tests | Sample extensions in each browser, some misbehaving. |
| Kernel | None: no extension reaches the kernel. |

## Risks

| Risk | Response |
| --- | --- |
| An extension fills the memory and the tab closes (D008). | Each step is already stored (D012), and D030-1 tries the limits. |
| A user installs a harmful file. | It can send nothing, and its edits undo. |
| It hides what it read in a document that is later shared. | An action removes its data. Names and geometry could still hold some. |

## Work items

| ID | Deliverable | Phase | Size | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| D030-1 | The full design, with a trial of an action, a tool and a converter | 5 | L | D029-9 | The owner has accepted the design, which cites the trial's results in each supported browser at the House model. |
| D030-2 | Installing, powers, frames, registry and own data; actions, styles and preferences | 5 | XL | D030-1, D012-8, D022-5, D024-6 | A sample extension adds one of each, and once it is removed, a document it edited still saves its data byte-equal. |
| D030-3 | Tools, panels and converters, with the guide for authors | 5 | XL | D030-2, D015-3, D022-4, D028-7 | A sample tool keeps the pointer budget at the House model, a panel works by keyboard alone, and a converter's import gives a loss report. |

## Open questions

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | May an extension ever contact a web address? | Never. One named address, granted for each extension. | Never at first: what it reads then cannot be sent. An address opened for one would open for the page too, whose policy binds the frame (measured for D029). |
