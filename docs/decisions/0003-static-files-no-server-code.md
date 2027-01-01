# ADR-0003 Plumbline is static files with no server code

| | |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-29 |
| Source | Founding brief, 29 December 2026 (held by the owner) |

## Context

One person edits one model in one browser tab.
Nothing in that needs a server.
A server would add cost, operation and a place where users' models could leak.

## Decision

- **D1.** Plumbline is a set of static files that any web server can deliver.
- **D2.** There is no server code. Modeling, saving and exporting all happen in the browser.

## Consequences

- Hosting is simple, and no model data leaves the page (SEC-14).
- Work lives in one browser's storage unless the user saves a file. That storage belongs to one web address and can be cleared (DATA-13). Today it is also one slot that a second tab or a link can overwrite (DATA-1).
- Sharing and live editing need a service that this rule excludes, unless it stays optional and separate (COLLAB-15).
- Security headers exist only where the host sends them (SEC-8).
- A file server is still needed for local use, because browsers do not load modules from `file://`.

## Rejected alternatives

The brief records no alternatives.
The rule excludes these, and the reasons are inferred.

- **A server that stores models.** It needs accounts, operation and trust that single-user modeling does not.
- **A desktop application.** It must be installed, and the brief asks for the browser.

## In the code

- `index.html`, `app.css` and `src/`: the whole application, with the packages that `build/library-list.mjs` names. The one request that the code makes is for `build.json`, a static file, in `src/hosts/browser/update.ts`.
- `src/app.js`: `autosaveNow` writes to `localStorage`; `download` and `openText` handle files.
- `build/site.mjs`: makes the deployed files, in `dist/`.
- `tests/scenarios/app.mjs`: serves the files from a plain file server. No check asserts that no request is made.
