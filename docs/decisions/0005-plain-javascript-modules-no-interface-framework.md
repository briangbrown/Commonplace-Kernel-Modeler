# ADR-0005 Plain JavaScript modules, with no interface framework

| | |
| --- | --- |
| Status | Accepted, in part superseded by [ADR-0024](0024-typescript-sources-and-a-two-stage-build.md): the language and the single bundle |
| Date | 2026-12-29 |
| Source | Founding brief, 29 December 2026 (held by the owner) |

## Context

The brief asks for a small, complete application that runs as static files ([ADR-0003](0003-static-files-no-server-code.md)).
Most of its interface is one drawing canvas, with few ordinary controls around it.

## Decision

- **D1.** Application code is plain JavaScript modules that the browser runs as written.
- **D2.** The interface uses the browser's own elements, with no interface framework.
- **D3.** Third-party code is bundled by esbuild into one file, `vendor.js`.

## Consequences

- The application can be read, changed and run without a build. Only a dependency change needs one.
- There are no types and no written contracts between parts (ARCH-14), and no lint or type check runs (OPS-9).
- All application code is one module with 190 shared names, so nothing enforces its layers (ARCH-4).
- Interface updates are called by hand after each change of state (ARCH-16), and some of the page is built from text, which let file content become markup (ARCH-3).
- `vendor.js` is committed as well as built, so the two could differ unnoticed (OPS-14).

[D002](../designs/D002-architecture.md) proposes to replace the language part of this rule.

## Rejected alternatives

The brief records no alternatives.
The rule excludes these, and the reasons are inferred.

- **TypeScript.** It adds a build step to application code.
- **An interface framework.** It adds a dependency for a small set of controls.

## In the code

- `index.html`: the page, and one script tag for the built `src/hosts/browser/boot.ts`, which loads `src/app.js`. `app.css`: its styles.
- The single bundle is gone: `build/libraries.mjs` makes a file for each library ([ADR-0024](0024-typescript-sources-and-a-two-stage-build.md)). The language changes file by file: `src/packages.ts`, `src/base/schema/library.ts` and `src/hosts/browser/boot.ts` are TypeScript, and the others are JavaScript until D002-4 to D002-10 move them.
- `src/app.js`: one import from `src/packages.ts`, and its others from `src/core/formats/` and `src/hosts/browser/`; `buildInterface` and `updatePanel` build the controls.
- `src/packages.ts` lists what the application takes from npm.
- No test holds this rule.
