# ECO: Ecosystem scan: candidate building blocks, verified

Part of the application review of 30 December 2026, at commit 1ee354c. A second reviewer re-checked the findings; each finding says how far.

## Summary

All 100 candidate names, the eight kernel packages and `three` exist on the npm registry. Most are current and permissively licensed; no registry advisory affects any candidate's latest version or the installed `three`, `esbuild` or `earcut`. The risks: the published site omits license notices its bundled code requires; the kernel is under a month old on npm with one maintainer account; a few candidates are copyleft or non-open; several have not released in over two years; TypeScript 7 is ahead of lint and documentation tooling; and the current Content-Security-Policy would block WebAssembly and `eval`-based libraries. STEP import already exists in an installed dependency.

## Strengths

- Three direct runtime dependencies, exactly pinned (kernel 0.2.0, kernel-step 0.2.0, three 0.181.2), and one dev dependency (`package.json`). Every installed package in the lock file is Apache-2.0, MIT or ISC.
- The installed zod is 4.6.7, above the fix for advisory GHSA-mrhx-c7xc-m3w5 (versions below 4.6.6); the kernel requires `^4.6.7`.
- All eight kernel packages are Apache-2.0, ship type declarations and carry provenance attestations; the core ships `LICENSE` and `THIRD_PARTY_NOTICES.md`.
- The committed `vendor.js` is reproducible: rebuilding it from the installed packages gave a byte-identical file.
- The acceptance suite serves the app with the headers from `_headers` (tests/acceptance.mjs:18-20), so a policy violation can surface in tests.

## Findings

### ECO-1: The deployed bundle omits required license notices
Severity: medium · Kind: bug · Verified: yes

Evidence: `build/site.mjs` publishes `index.html`, `app.js`, `vendor.js`, `vendor.js.LEGAL.txt`, `_headers`. `vendor.js.LEGAL.txt` is 188 bytes and names only three.js (copyright line and SPDX tag). The esbuild metafile shows zod (461 KB), earcut (6 KB) and the kernel's fdlibm port inside `vendor.js`; the file contains no "Apache", "Sun Microsystems" or zod author notice.

Detail: Apache-2.0 (kernel, kernel-step) requires a copy of the license to reach recipients, and the MIT (three, zod) and ISC (earcut) licenses require their notices to travel with copies. The kernel's `THIRD_PARTY_NOTICES.md` also asks that the fdlibm notice be preserved and lists ported three.js math. `--legal-comments=linked` (`package.json`) keeps only comments marked as legal; this is a reading of the license texts, not legal advice.

Recommendation: Generate a third-party notices file from the bundled packages' license and notice files, publish it with the site and link it from the app.

### ECO-2: The kernel dependency is very young and has a single publisher account
Severity: medium · Kind: risk · Verified: yes

Evidence: registry: first real version 0.1.1 on 2026-12-03, 0.2.0 on 2026-12-28, one npm maintainer on each of the eight packages. Core unpacked size went 8.7 to 11.3 to 9.1 MB and kernel-step 0.65 to 0.15 MB in that period (Appendix B).

Detail: All geometry goes through this package, so its API and file stability decide the app's, and it is pre-1.0, so minor versions may break. Its optional `three` peer range is `>=0.181.2 <0.189.0`; `three` latest is 0.188.0, so the next `three` minor falls outside it until the kernel widens the range.

Recommendation: Keep exact pins, run the acceptance suite on every kernel upgrade, and have the owner state what continuity is assured.

### ECO-3: Some candidates are copyleft or not open source
Severity: medium · Kind: risk · Verified: yes

Evidence: registry license fields, and license files extracted from the package tarballs.

Detail: `replicache` 15.3.0 is under Rocicorp's Terms of Service, not an open license; `occt-import-js` 0.0.23 and `opencascade.js` 1.1.1 are LGPL-2.1, with relinking and source obligations; `web-ifc` 0.0.81 is MPL-2.0 (changes to its files must be published). `axe-core` and `@axe-core/playwright` are MPL-2.0, harmless as unshipped test tools, and `n8ao` is CC0-1.0, permissive but without a patent grant.

Recommendation: Decide the license policy, and the app's own license, before a design names any of the first four.

### ECO-4: Several candidates have not released in over two years
Severity: low · Kind: risk · Verified: yes

Evidence: publish date of the latest version: `localforage` 2021-08, `three-dxf` 2021-10, `pdf-lib` 2021-11, `dxf-parser` 2021-11, `dxf-writer` 2022-11, `y-indexeddb` 2023-11, `y-webrtc` 2023-12, `fzstd` 2024-03, `brotli-wasm` 2024-06, `rbush` 2024-08, `comlink` 2024-11, `occt-import-js` 2024-12-03, `opencascade.js` 2020-09 stable (beta 2023-03).

Detail: Small finished libraries (`rbush`, `comlink`) differ from `pdf-lib` or the DXF readers, which face changing formats. Abandonment is not established, since repository activity was not checked.

Recommendation: Where a design names one of these, name an alternative too or plan to own the code.

### ECO-5: Some well-known names are no longer the current line
Severity: low · Kind: risk · Verified: yes

Evidence: registry README and dist-tags.

Detail: `@modelcontextprotocol/sdk` 1.32.3 calls itself the v1 maintenance line, with no support planned for the 2026-07-28 spec; v2 is `@modelcontextprotocol/server`, `/client` and `/core` 2.6.0 (Apache-2.0; 8.6, 8.2 and 1.6 MB; typed). `y-websocket` is the client only, and its README points to `@y/websocket-server` 0.1.5 (MIT, no types field) for the server. `typebox` 1.4.13 exists beside `@sinclair/typebox` 0.34.52, and Yjs 14 is in beta.

Recommendation: Design documents should name the v2 protocol packages and state the major version of every library.

### ECO-6: TypeScript 7 is current, but tools that read TypeScript have not caught up
Severity: low · Kind: risk · Verified: yes

Evidence: registry: `typescript` latest 7.1.2; `typedoc` 0.28.20 peer range ends at `6.0.x`; `typescript-eslint` 8.79.0 requires `typescript >=4.8.4 <6.1.0`.

Detail: A project adopting type checking now cannot use the latest compiler with typed linting or typedoc without a second compiler version. Behavior was not tested.

Recommendation: If either tool is wanted, pin TypeScript 6.0.x and revisit.

### ECO-7: The current security policy rules out WebAssembly and eval-based libraries [added in verification]
Severity: low · Kind: risk · Verified: partly

Evidence: `_headers` sets `script-src 'self'`, with neither `'wasm-unsafe-eval'` nor `'unsafe-eval'`. Browser enforcement was not run for this report.

Detail: Under standard policy rules, WebAssembly compilation is blocked, which affects `brotli-wasm`, `@automerge/automerge`, `loro-crdt`, `web-ifc`, `occt-import-js`, `opencascade.js` and `quickjs-emscripten`. Runtime code generation is blocked too, which matters for `ajv` without precompilation and for in-page evaluation with `ses`.

Recommendation: Each design that names such a library should state the header change it needs and its security effect; for WebAssembly, the narrow `'wasm-unsafe-eval'` source is preferable to `'unsafe-eval'`.

## Measurements

| Metric | Value | How measured |
|---|---|---|
| `vendor.js` | 4,691,598 bytes; 1.48 MB gzip level 9; 1.15 MB Brotli | byte count and Node zlib; what the host actually sends was not measured |
| `vendor.js` by source (minified) | kernel 3.43 MB, three 0.74, zod 0.46, kernel-step 0.055, earcut 0.006 | esbuild metafile of an identical rebuild |
| `vendor.js.LEGAL.txt` | 188 bytes | byte count |
| WASM file sizes | brotli-wasm 1.06 MB; automerge 4.72; loro 2.54; web-ifc 1.72 (single thread); occt-import-js 7.60; quickjs release-sync 0.50 | tarball listings |
| Advisories | none for any candidate's latest version, `three@0.181.2`, `esbuild@0.25.12`, `earcut@3.0.2` | npm bulk advisory endpoint; other transitive dependencies not covered |

Three companion names that were also looked up do not exist: `@dxfjs/writer`, `@types/three-dxf`, `@types/markdown-link-check`. No candidate name from the list was missing.

## Opportunities

- Emit a third-party notices file in the build from the bundle's metafile; it closes ECO-1 and keeps it closed as libraries are added. Size S.
- Evaluate the first-party kernel packages before third-party exchange libraries: `readStep` is already in the installed `kernel-step`, and `kernel-stl`, `kernel-dxf` and `kernel-ifc` cover STL, DXF and IFC import (Appendix B). Behavior not tested. Size S to evaluate.
- Record a dependency policy (allowed licenses, maximum age, size budget) and check it in CI. Size S.
- Check built-ins (CompressionStream, IndexedDB, the private file system) in target browsers before adding a library for the same job. Size S.

## Questions for the owner

- Under what license should the app be released? The repository is public with no LICENSE file.
- Are weak-copyleft components (MPL `web-ifc`, LGPL OpenCascade builds) acceptable if loaded only on demand?
- Are hosted or paid services (Liveblocks, Sentry, a Workers backend) acceptable, or must the product stay static files?
- What assurance is there that the kernel packages stay maintained and published?

## Not verified

- Whether any candidate works in this app, under its Content-Security-Policy, or in Safari and Firefox.
- Minified and compressed bundle cost of each candidate.
- Repository health (issues, archived flags, commit activity).
- Trademark or patent terms, and whether license fields match every bundled file.
- Browser availability of the built-ins.

## Appendix A: candidate tables (registry, 30 December 2026)

Columns: MB is the unpacked size of the package alone (not dependencies, peers or per-platform binaries, so `esbuild`, `typescript`, `@biomejs/biome`, `@liveblocks/client`, `lit`, `@lingui/core`, `@playwright/test` understate the installed weight, and no figure is a shipped bundle size). Deps counts `dependencies` only. "Types" is a `types` field or typed `exports`, or `.d.ts` files found in the tarball; `@types/*` is noted separately. Flags: STALE = latest version before 2024-12-30; LICENCE = copyleft or non-open; LARGE = over 10 MB; 0.0.x. Fit notes are one-line judgements from general knowledge and package metadata; no candidate was run in a browser, and behavior claimed in a fit note is not verified. `troika-three-text` has `.d.ts` files for some internals but declares no types entry.

### Storage

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| idb | 8.0.4 | 2026-10-06 | ISC | 0.08 | 0 | yes |  | Small promise wrapper over IndexedDB; static-friendly. |
| idb-keyval | 6.3.0 | 2026-07-08 | Apache-2.0 | 0.06 | 0 | yes |  | Key-value only over IndexedDB. |
| dexie | 4.4.7 | 2026-10-19 | Apache-2.0 | 3.24 | 0 | yes |  | Larger query layer over IndexedDB; static-friendly. |
| localforage | 1.10.0 | 2021-08-18 | Apache-2.0 | 0.47 | 1 | yes | STALE | Key-value with fallbacks for old browsers. |

### Compression

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| fflate | 0.8.4 | 2026-12-07 | MIT | 0.84 | 0 | yes |  | Pure JS zip/gzip/deflate, sync and worker APIs. |
| pako | 3.0.3 | 2026-10-26 | (MIT AND Zlib) | 2.50 | 0 | yes |  | Pure JS zlib port. |
| fzstd | 0.1.1 | 2024-03-15 | MIT | 0.07 | 0 | yes | STALE | Zstandard decompression only; 0.x. |
| brotli-wasm | 3.0.1 | 2024-06-03 | Apache-2.0 | 3.25 | 0 | yes | STALE | Brotli in WASM (.wasm 1.06 MB); needs asset serving and a CSP that allows WASM. |

### Binary encodings

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| cbor-x | 1.6.12 | 2026-12-25 | MIT | 2.46 | 0 | yes |  | CBOR codec; native accelerator is optional. |
| msgpackr | 2.1.6 | 2026-12-25 | MIT | 2.78 | 0 | yes |  | MessagePack codec; native accelerator is optional. |
| @msgpack/msgpack | 3.1.3 | 2025-12-26 | ISC | 0.66 | 0 | yes |  | MessagePack, no dependencies. |
| flatbuffers | 25.9.23 | 2025-09-24 | Apache-2.0 | 0.29 | 0 | yes |  | Schema-first; needs the flatc generator (not in this package). |
| protobufjs | 8.8.1 | 2026-10-11 | BSD-3-Clause | 3.78 | 1 | yes |  | Protocol Buffers; some modes generate code at run time, which a strict CSP blocks (not tested). |
| @bufbuild/protobuf | 2.17.0 | 2026-11-05 | (Apache-2.0 AND BSD-3-Clause) | 1.99 | 0 | yes |  | Protocol Buffers runtime; code generator is a separate package. |

### Schema validation

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| zod | 4.6.7 | 2026-10-12 | MIT | 6.15 | 0 | yes |  | Already in vendor.js through the kernel (^4.6.7). |
| valibot | 1.6.0 | 2026-12-04 | MIT | 1.89 | 0 | yes |  | Modular, tree-shakeable validation. |
| ajv | 8.21.0 | 2026-12-26 | MIT | 1.05 | 4 | yes |  | JSON Schema; compiles with new Function unless precompiled, which matters under CSP. |
| @sinclair/typebox | 0.34.52 | 2026-07-11 | MIT | 1.91 | 0 | yes |  | JSON Schema builder, 0.x line; a separate package "typebox" 1.4.13 also exists from the same author. |

### Sync and replicated data

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| yjs | 13.6.33 | 2026-09-23 | MIT | 2.31 | 1 | yes |  | CRDT, pure JS; needs a transport. Version 14 is in beta. |
| y-websocket | 3.1.0 | 2026-08-06 | MIT | 0.09 | 2 | yes |  | Client provider only; needs a server (@y/websocket-server 0.1.5). Peer: yjs. |
| y-indexeddb | 9.0.12 | 2023-11-02 | MIT | 1.12 | 1 | yes | STALE | Local persistence for Yjs. Peer: yjs. |
| y-webrtc | 10.3.0 | 2023-12-28 | MIT | 1.89 | 4 | yes | STALE | Peer to peer; still needs a signalling server. Peer: yjs. |
| y-protocols | 1.0.7 | 2025-12-16 | MIT | 1.07 | 1 | yes |  | Sync and awareness protocols for Yjs. Peer: yjs. |
| @automerge/automerge | 3.6.0 | 2026-12-18 | MIT | 61.29 | 0 | yes | LARGE | CRDT in WASM (.wasm 4.72 MB). |
| @automerge/automerge-repo | 3.0.0 | 2026-12-18 | MIT | 1.01 | 5 | yes |  | Storage and network layer for Automerge. |
| loro-crdt | 1.21.4 | 2026-12-29 | MIT | 16.07 | 0 | yes | LARGE | CRDT in WASM (.wasm 2.54 MB). |
| partykit | 0.0.115 | 2025-05-21 | MIT | 9.92 | 7 | yes | 0.0.x | CLI and platform tooling, 0.0.x; not a browser library. |
| partyserver | 0.5.10 | 2026-08-03 | ISC | 0.14 | 1 | yes |  | Server library for Cloudflare Durable Objects (not static hosting). Peer: @cloudflare/workers-types. |
| y-partyserver | 2.2.0 | 2026-04-24 | ISC | 0.19 | 4 | yes |  | Yjs backend on partyserver; needs Workers. Peer: @cloudflare/workers-types, partyserver, yjs. |
| @liveblocks/client | 3.25.4 | 2026-12-22 | Apache-2.0 | 0.02 | 1 | yes |  | Client for a hosted paid service; real code is in @liveblocks/core (3.66 MB). |
| replicache | 15.3.0 | 2025-07-02 | Replicache Terms (not open) | 0.20 | 4 | yes | LICENCE | Client sync, needs own backend; non-open terms. |

### Workers

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| comlink | 4.4.2 | 2024-11-07 | Apache-2.0 | 0.25 | 0 | yes | STALE | Tiny RPC over postMessage; feature-complete but quiet. |

### Spatial indexes and picking

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| three-mesh-bvh | 0.10.1 | 2026-12-09 | MIT | 2.65 | 0 | yes |  | Accelerated raycast on three meshes; 0.x. Peer: three. |
| flatbush | 4.10.0 | 2026-12-12 | ISC | 0.06 | 0 | yes |  | Static packed R-tree; must rebuild on change. |
| rbush | 4.0.1 | 2024-08-21 | MIT | 0.05 | 1 | yes | STALE | Dynamic 2D R-tree; 2D only. |
| kdbush | 4.1.0 | 2026-05-19 | ISC | 0.04 | 0 | yes |  | Static 2D point index. |

### Rendering add-ons

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| postprocessing | 6.39.6 | 2026-11-01 | Zlib | 2.77 | 0 | yes |  | Effect composer for three (peer); WebGL. Peer: three. |
| n8ao | 2.1.2 | 2026-12-17 | CC0-1.0 | 1.04 | 0 | no |  | Ambient occlusion pass for three and postprocessing; no types. Peer: three, postprocessing. |
| three-gpu-pathtracer | 0.0.31 | 2026-12-09 | MIT | 0.75 | 0 | yes | 0.0.x | Path-traced stills; needs real GPU and three-mesh-bvh; 0.0.x. Peer: three, three-mesh-bvh. |
| troika-three-text | 0.54.0 | 2026-11-25 | MIT | 0.89 | 4 | partial |  | SDF text in three; no types; uses a worker. Peer: three. |
| camera-controls | 3.1.2 | 2025-11-17 | MIT | 0.38 | 0 | yes |  | Orbit/dolly controls with transitions for three. Peer: three. |

### Exchange formats

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| web-ifc | 0.0.81 | 2026-11-23 | MPL-2.0 | 25.90 | 0 | yes | LICENCE, LARGE, 0.0.x | IFC read/write in WASM (.wasm 1.7 MB); MPL-2.0 file-level copyleft; 0.0.x. |
| occt-import-js | 0.0.23 | 2024-12-03 | LGPL-2.1 | 11.61 | 0 | no | STALE, LICENCE, LARGE, 0.0.x | STEP/IGES/BREP import to meshes (.wasm 7.6 MB); LGPL-2.1. |
| opencascade.js | 1.1.1 | 2020-09-27 | LGPL-2.1-only | 66.69 | 0 | no | STALE, LICENCE, LARGE | Full OCCT in WASM; 66.7 MB unpacked; LGPL-2.1. |
| dxf-parser | 1.1.2 | 2021-11-12 | MIT | 0.19 | 1 | yes | STALE | DXF reader. |
| dxf-writer | 1.18.4 | 2022-11-07 | MIT | 0.06 | 0 | yes | STALE | DXF writer. |
| @tarikjabiri/dxf | 2.10.1 | 2026-11-14 | MIT | 0.44 | 0 | yes |  | Typed DXF writer; 3.0 in alpha. |
| dxf | 5.3.1 | 2025-09-01 | MIT | 0.53 | 3 | no |  | DXF parse and SVG output; no types (@types/dxf 4.6.10 exists). |
| three-dxf | 1.3.1 | 2021-10-22 | MIT | 0.39 | 2 | no | STALE | DXF viewer for three; no types. Peer: three. |
| @jscad/modeling | 2.13.0 | 2026-02-22 | MIT | 1.59 | 0 | yes |  | CSG mesh modeling; overlaps the kernel; 3.0 in alpha. |

### PDF and vector

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| pdf-lib | 1.17.1 | 2021-11-06 | MIT | 19.46 | 4 | yes | STALE, LARGE | Create and edit PDF in browser; a fork, @cantoo/pdf-lib 2.11.1 (MIT, 2026-09), is published. |
| jspdf | 4.2.1 | 2026-03-17 | MIT | 30.19 | 3 | yes | LARGE | Browser PDF generation; large package. |
| svg2pdf.js | 2.10.0 | 2026-12-21 | MIT | 2.72 | 3 | yes |  | SVG to PDF, on top of jspdf (peer). Peer: jspdf. |
| pdfjs-dist | 6.5.438 | 2026-11-01 | Apache-2.0 | 37.62 | 0 | yes | LARGE | PDF rendering/reading, with worker; large. |
| pdfkit | 0.21.0 | 2026-11-20 | MIT | 4.83 | 6 | no |  | PDF generation; Node-first, browser use needs bundling work; no bundled types (@types/pdfkit 0.17.7). |

### Scripting sandboxes

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| quickjs-emscripten | 0.32.0 | 2026-02-16 | MIT | 2.45 | 5 | yes |  | JS interpreter in WASM (release .wasm 0.50 MB); isolates user scripts. |
| @sebastianwessel/quickjs | 3.1.0 | 2026-06-08 | MIT | 0.72 | 3 | yes |  | Wrapper over quickjs-emscripten-core; includes Node-like shims. |
| ses | 2.4.1 | 2026-12-11 | Apache-2.0 | 4.85 | 3 | yes |  | Hardened JavaScript; lockdown() freezes the page globals; same thread. |
| @endo/init | 1.1.13 | 2026-02-26 | Apache-2.0 | 0.03 | 5 | yes |  | Entry shim that runs ses lockdown. |
| isolated-vm | 7.0.3 | 2026-12-12 | ISC | 21.39 | 1 | yes | LARGE | Native Node addon; cannot run in a browser. |

### Agent protocols

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| @modelcontextprotocol/sdk | 1.32.3 | 2026-12-17 | MIT | 4.51 | 17 | yes |  | v1 maintenance line; 17 dependencies; v2 is split (ECO-5). Peer: zod. |
| @mcp-b/transports | 7.1.2 | 2026-12-14 | MIT | 0.08 | 2 | yes |  | Browser transports (tab, extension) for MCP. |
| @mcp-b/global | 7.1.2 | 2026-12-14 | MIT | 0.38 | 4 | yes |  | Exposes page tools to agents in the browser; young, major 7 within a year. |
| mcp-remote | 0.21.1 | 2026-12-29 | MIT | 2.46 | 3 | yes |  | Node bridge from a local client to a remote server; not for the page. |

### Testing and quality

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| vitest | 5.1.2 | 2026-11-25 | MIT | 2.90 | 13 | yes |  | Test runner; peer vite. Peer: vite. |
| @playwright/test | 1.66.1 | 2026-12-17 | Apache-2.0 | 0.03 | 1 | yes |  | Browser test runner; dev only. |
| playwright | 1.66.1 | 2026-12-17 | Apache-2.0 | 5.11 | 1 | yes |  | Already used by tests/acceptance.mjs (not in package.json). |
| typescript | 7.1.2 | 2026-12-17 | Apache-2.0 | 4.30 | 21 | yes |  | 7.x is current; see ECO-6. |
| eslint | 10.17.0 | 2026-12-11 | MIT | 2.99 | 30 | yes |  | Linter; Node ^20.19, ^22.13 or >=24. |
| @biomejs/biome | 2.6.12 | 2026-12-22 | MIT OR Apache-2.0 | 1.24 | 0 | no |  | Lint and format, native binaries per platform. |
| prettier | 3.10.3 | 2026-12-14 | MIT | 11.49 | 0 | yes | LARGE | Formatter. |
| size-limit | 14.3.0 | 2026-10-22 | MIT | 0.05 | 2 | yes |  | Bundle budget; Node ^22.19 or newer. |
| axe-core | 4.14.1 | 2026-11-16 | MPL-2.0 | 3.44 | 0 | yes | LICENCE | Accessibility rules; dev only, MPL-2.0. |
| @axe-core/playwright | 4.14.1 | 2026-11-24 | MPL-2.0 | 0.05 | 1 | yes | LICENCE | axe in Playwright; dev only, MPL-2.0. Peer: playwright-core. |
| pixelmatch | 8.0.0 | 2026-10-06 | ISC | 0.04 | 1 | yes |  | Screenshot diffing. |
| c8 | 12.0.0 | 2026-07-14 | ISC | 0.04 | 11 | yes |  | Coverage from V8, Node side. |
| fast-check | 5.0.1 | 2026-12-17 | MIT | 0.48 | 1 | yes |  | Property-based testing. |
| lighthouse | 13.9.1 | 2026-12-19 | Apache-2.0 | 19.62 | 19 | yes | LARGE | Page audits; large, dev only. |
| knip | 6.59.0 | 2026-12-27 | ISC | 1.72 | 11 | yes |  | Finds unused files, exports, dependencies. |

### Documentation tooling

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| vitepress | 1.6.4 | 2025-08-05 | MIT | 2.75 | 18 | yes |  | Static docs site; latest is 2025-08, 2.0 in alpha. |
| typedoc | 0.28.20 | 2026-07-05 | Apache-2.0 | 2.18 | 5 | yes |  | API docs from TypeScript/JSDoc; see ECO-6. Peer: typescript. |
| markdownlint-cli2 | 0.25.0 | 2026-12-18 | MIT | 0.24 | 9 | no |  | Markdown lint. |
| cspell | 10.7.0 | 2026-12-02 | MIT | 0.24 | 21 | yes |  | Spell check. |
| markdown-link-check | 3.15.0 | 2026-07-28 | ISC | 0.04 | 9 | no |  | Checks links in Markdown. |

### Internationalization

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| i18next | 27.2.17 | 2026-12-25 | MIT | 0.64 | 0 | yes |  | Runtime i18n, no framework needed. |
| @formatjs/intl | 6.2.4 | 2026-12-29 | MIT | 0.12 | 3 | yes |  | ICU messages over Intl. |
| @lingui/core | 6.13.0 | 2026-12-11 | MIT | 0.04 | 2 | yes |  | Small runtime; workflow needs compile tooling. |
| @fluent/bundle | 0.19.1 | 2025-04-02 | Apache-2.0 | 0.14 | 0 | yes |  | Fluent message format runtime; 0.x. |

### Interface helpers

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| lit | 3.3.3 | 2026-05-14 | BSD-3-Clause | 0.11 | 3 | yes |  | Web components; no app framework imposed. |
| preact | 11.3.0 | 2026-12-05 | MIT | 0.63 | 0 | yes |  | Small view library; does impose a rendering model. |
| @floating-ui/dom | 1.8.1 | 2026-12-18 | MIT | 0.19 | 2 | yes |  | Popup and tooltip positioning. |
| tinykeys | 4.0.1 | 2026-09-25 | MIT | 0.08 | 0 | yes |  | Key binding, sequences. |
| hotkeys-js | 4.1.9 | 2026-12-30 | MIT | 5.29 | 0 | yes |  | Key binding. |

### Installable and offline

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| workbox-build | 7.4.1 | 2026-05-04 | MIT | 0.48 | 37 | yes |  | Generates a service worker at build time; 37 dependencies. |
| workbox-window | 7.4.1 | 2026-05-04 | MIT | 0.58 | 2 | yes |  | Page-side service worker registration. |

### Error reporting

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| @sentry/browser | 11.30.0 | 2026-12-29 | MIT | 2.63 | 6 | yes |  | Error reporting to a hosted or self-hosted server; needs CSP connect-src. |

### Build

| Package | Latest | Published | License | MB | Deps | Types | Flags | Fit |
|---|---|---|---|---|---|---|---|---|
| esbuild | 0.28.2 | 2026-08-08 | MIT | 0.15 | 0 | yes |  | In use (installed 0.25.12; latest 0.28.2). |
| vite | 8.4.6 | 2026-12-24 | MIT | 2.64 | 5 | yes |  | Dev server and build. |
| rollup | 5.2.1 | 2026-12-22 | MIT | 3.57 | 0 | yes |  | Bundler. |
| wrangler | 4.177.0 | 2026-12-22 | MIT OR Apache-2.0 | 9.53 | 13 | yes |  | Cloudflare deploy and local dev CLI. |

## Appendix B: the eight kernel packages

Dates are month-day, 2026. Runtime dependencies of 0.2.0: core `zod ^4.6.7`, `earcut 3.0.2`; `kernel-mcp` depends on zod, kernel, kernel-stl, kernel-step. Engines: Node >=20. `latest` is 0.2.0 and `next` 0.2.0-pre.0 for all. The other packages take the kernel as a peer dependency.

| Package | Does (registry description; STEP names from type declarations) | 0.0.0-stage (no license) | Published versions (date, unpacked MB) | License |
|---|---|---|---|---|
| kernel | Modeling core | 12-03 | 0.1.1 (12-03, 8.73); 0.1.2 (12-07, 8.95); 0.1.3 (12-08, 9.11); 0.1.4 (12-11, 9.60); 0.1.5 (12-13, 9.97); 0.1.6 (12-18, 11.22); 0.2.0-pre.0 (12-19, 11.33); 0.2.0 (12-28, 9.14) | Apache-2.0 |
| kernel-step | STEP read and write (`readStep`, `writeStep`) | 12-03 | 0.1.1 (12-03, 0.65); 0.1.2 (12-07, 0.65); 0.1.3 (12-08, 0.65); 0.1.4 (12-11, 0.68); 0.1.5 (12-13, 0.71); 0.1.6 (12-18, 0.15); 0.2.0-pre.0 (12-19, 0.15); 0.2.0 (12-28, 0.16) | Apache-2.0 |
| kernel-stl | STL import and export | 12-11 | 0.1.4 (12-11, 0.65); 0.1.5 (12-13, 0.72); 0.1.6 (12-18, 0.32); 0.2.0-pre.0 (12-19, 0.32); 0.2.0 (12-28, 0.45) | Apache-2.0 |
| kernel-dxf | DXF import and export | 12-13 | 0.1.5 (12-13, 0.08); 0.1.6 (12-19, 0.09); 0.2.0-pre.0 (12-19, 0.09); 0.2.0 (12-28, 0.09) | Apache-2.0 |
| kernel-ifc | IFC import only | 12-11 | 0.1.4 (12-11, 0.84); 0.1.5 (12-13, 0.96); 0.1.6 (12-18, 0.44); 0.2.0-pre.0 (12-19, 0.44); 0.2.0 (12-28, 0.44) | Apache-2.0 |
| kernel-mcp | MCP server for agents | 12-07 | 0.1.2 (12-07, 0.10); 0.1.3 (12-08, 0.10); 0.1.4 (12-11, 0.19); 0.1.5 (12-13, 0.19); 0.1.6 (12-19, 0.20); 0.2.0-pre.0 (12-19, 0.20); 0.2.0 (12-28, 0.21) | Apache-2.0 |
| kernel-fold | FOLD import and export | 12-11 | 0.1.4 (12-11, 0.22); 0.1.5 (12-13, 0.23); 0.1.6 (12-18, 0.10); 0.2.0-pre.0 (12-19, 0.10); 0.2.0 (12-28, 0.10) | Apache-2.0 |
| kernel-civil | IFC 4.3 alignment geometry | 12-13 | 0.1.5 (12-13, 0.02); 0.1.6 (12-19, 0.02); 0.2.0-pre.0 (12-19, 0.02); 0.2.0 (12-28, 0.02) | Apache-2.0 |


The 0.2.0 release of each carries an npm provenance attestation and was published through a trusted publisher.

## Appendix C: what three 0.181.2 contains

`three` itself ships no type declarations; `@types/three` (MIT) has 0.181.0 matching the pin; its latest is 0.188.0. Listed from `node_modules/three/examples/jsm` and `package.json` `exports`.

| Kind | Names |
|---|---|
| Exporters | DRACO, EXR, GLTF, KTX2, OBJ, PLY, STL, USDZ |
| Loaders | 3DM, 3MF, AMF, BVH, Collada, DDS, DRACO, EXR, FBX, Font, GCode, GLTF, HDRCubeTexture, HDR, IES, KMZ, KTX2, KTX, LDraw, LUT3dl, LUTCube, LUTImage, LWO, Lottie, MD2, MDD, MTL, MaterialX, NRRD, OBJ, PCD, PDB, PLY, PVR, RGBE, STL, SVG, TDS, TGA, TIFF, TTF, USD, USDZ, UltraHDR, VOX, VRML, VTK, XYZ |
| WebGL passes (`postprocessing/`) | Afterimage, Bloom, Bokeh, Clear, CubeTexture, DotScreen, EffectComposer, FXAA, Film, GTAO, Glitch, Halftone, LUT, Mask, Outline, Output, Pass, Render, RenderPixelated, RenderTransition, SAO, SMAA, SSAARender, SSAO, SSR, Save, Shader, TAARender, Texture, UnrealBloom |
| WebGPU/TSL nodes (`tsl/display/`, includes) | GTAO, Outline, FXAA, SMAA, TRAA, SSAA, SSR, SSGI, SSS, Denoise, Bloom, DepthOfField |
| Line classes | `lines/`: Line2, LineGeometry, LineMaterial, LineSegments2, LineSegmentsGeometry, Wireframe, WireframeGeometry2; `lines/webgpu/`: Line2, LineSegments2, Wireframe |
| Controls | Arcball, Drag, FirstPerson, Fly, Map, Orbit, PointerLock, Trackball, Transform |
| Renderers (`renderers/`) | CSS2D, CSS3D, Projector, SVG |
| WebGPU entry points | `three/webgpu` (`build/three.webgpu.js`), `three/tsl`; `capabilities/WebGPU.js` |

The app's bundle takes from the addons only `LineSegments2`, `LineSegmentsGeometry` and `LineMaterial` (`build/vendor-entry.js`). There is no DXF, IFC or STEP exporter in `three`.

## Appendix D: browser built-ins that can replace a library

All entries: built-in; availability not verified here.

| Built-in | What it gives | Could replace |
|---|---|---|
| CompressionStream / DecompressionStream | gzip and deflate streams (no zip container) | pako, part of fflate |
| Origin Private File System | per-origin files; synchronous access handles in workers | some storage wrappers |
| File System Access API | open and save real files with handles (mainly Chromium; needs a download fallback) | save-file helpers |
| IndexedDB | transactional object store | localforage |
| BroadcastChannel | messages between tabs of one origin | tab-sync helpers |
| Web Locks | cross-tab mutual exclusion | tab leader libraries |
| WebRTC data channels | peer-to-peer data (needs signalling) | transport libraries |
| WebSocket | duplex server connection | transport libraries |
| structuredClone | deep copy including typed arrays, maps | deep-clone helpers |
| Web Workers, OffscreenCanvas | background compute and rendering | comlink is only a wrapper |
| WebGPU | GPU rendering and compute | none; three has the entry point |
| View Transitions API | animated DOM state changes | transition helpers |
| Popover API | top-layer popups with light dismiss (positioning not included) | part of popup libraries |
| EyeDropper API | pick a screen color (mainly Chromium) | color-pick helpers |
| Async Clipboard API | read and write clipboard, permission-gated | clipboard helpers |

## Refuted in verification

No finding was refuted. Corrections to the draft:

- `hotkeys-js` had a newer release (4.1.9) by the time of re-checking; its row is updated. The other 99 rows matched the registry on version, date, size and dependency count.
- The draft could not confirm that earcut is in the bundle; the metafile shows it is (ECO-1).
