# ADR-0024 The sources are TypeScript with erasable syntax, schemas use the library already shipped, and the build has two stages

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | [D002](../designs/D002-architecture.md) decisions 1, 5 and 6, accepted by the owner's answers "Yes, go straight on" and "Yes, TypeScript" of 1 January 2027 |

## Context

[ADR-0005](0005-plain-javascript-modules-no-interface-framework.md) asked for plain JavaScript that the browser runs as written, and one bundle for third-party code.
Nothing declares the shapes that parts of the code share (ARCH-14).
Node runs TypeScript without a build if its types only need deleting (measured).
The kernel already brings the schema library zod into the bundle.
By default zod tries to make code from text, which the content security policy blocks (SEC-13, [ADR-0012](0012-static-hosting-with-a-content-security-policy.md)).

## Decision

- **D1.** Application code is TypeScript, limited to erasable syntax: deleting the types leaves the JavaScript that runs. The compiler, version 7.x, only checks. The bundler removes the types for the page, and Node runs the sources as written.
- **D2.** Each command, query, result, event, file and message is declared once, as a zod schema in TypeScript. It gives the type, the check at run time and the published JSON Schema. The check refuses unknown keys, except where the schema of a file must preserve them.
- **D3.** Of our modules, only `base/schema` imports zod. It switches zod's code generation off as it loads, and the kernel loads after it.
- **D4.** esbuild builds in two stages: first one file for each library, then the application code, split where a part loads on demand. The kernel and its format packages share one file. Every script gets a source map.

D1 and D4 replace D1 and D3 of ADR-0005.
Its D2 stays in force: the interface uses the browser's own elements, with no interface framework.
The result is still static files ([ADR-0003](0003-static-files-no-server-code.md)).

## Consequences

- Shapes are checked where they are written, Node tests need no build, and schemas add no library to the page.
- A release with the same kernel leaves the 3.5 MB file of the kernel and its STEP package unchanged, so browsers can keep it once D006-8 sets file names and cache rules.
- Running the application will need a build. `vendor.js` leaves the repository.
- Syntax that produces code, such as `enum`, is not available, nor are lint rules that read types (ECO-6).
- Over 830 strict type errors, as first counted, must be cleared as `app.js` moves.
- If the kernel stops using zod, Plumbline ships its own copy.
- Not verified: the build of the whole application, and browsers other than Chromium.

## Rejected alternatives

- **JavaScript with type comments.** It is wordier, and the code is bundled anyway.
- **All of TypeScript.** Tests would need a compile step.
- **JSON Schema written by hand.** The usual validator makes code from text (ECO-7).
- **Types as the source.** They vanish at run time, so each check would have to be generated.
- **One bundle.** Each release would make users download the kernel again.
- **One build pass.** It split a trial tree into 239 files, two stages into six.
- **Another bundler now.** [D007](../designs/D007-performance.md) may try one.

## In the code

- D1: built for the `.ts` files in `src/`. The rest is JavaScript until D002-4 to D002-11 move it.
- D4: `build/libraries.mjs` makes the library files, by `build/library-list.mjs`, and `build/site.mjs` the scripts of the application. `tests/site.test.mjs` compares two builds.
- `npm run check:code` checks `.ts` files with `strict` (`src/tsconfig.json`), and the rest without (`tsconfig.json`). It refuses syntax that makes code. `tests/check-code.test.mjs` seeds the faults.
- `base/schema`: not yet built (D002-5). Today `src/core/formats/version-1.js` holds the first zod schema. `src/base/schema/library.ts`, the source of `zod.js`, switches code generation off.
- `tests/scenarios/app.mjs` fails a browser test in which the page breaks the policy.
