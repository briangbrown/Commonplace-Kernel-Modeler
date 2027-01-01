# ADR-0012 Cloudflare Pages serves the site with a content security policy

| | |
| --- | --- |
| Status | Accepted, in part superseded by [ADR-0013](0013-each-version-has-its-own-address.md): what a push to `main` does, and the number of files |
| Date | 2026-12-30 |
| Source | Owner's instruction and pull request #2 |

## Context

Plumbline is static files ([ADR-0003](0003-static-files-no-server-code.md)) and needs a host.
It opens files that other people wrote, so the page needs a defense if a file's content reaches it as code.

## Decision

- **D1.** The Cloudflare Pages project `cpk-model` builds each push with `npm run build:site` and serves `dist/`. A push to `main` goes live; other branches get a preview.
- **D2.** `dist/` holds five named files and nothing else.
- **D3.** `_headers` sends a content security policy. Scripts and connections are limited to the site's own origin, and other sites cannot frame the page.
- **D4.** Deployment uses no token or secret in the repository.

## Consequences

- Deployment needs no manual step, and in the review no injected script ran under this policy.
- Nothing tests a push before it goes live (OPS-1, SEC-6).
- The policy still allows inline styles, because `index.html` carries its styles inline (SEC-7).
- A copy served elsewhere has no policy (SEC-8).
- WebAssembly and some import libraries are blocked (IO-12, ECO-7).
- File names are fixed and no cache rule is set, so an old and a new file could meet (OPS-7).

Not verified: the project settings held by the host.

## Rejected alternatives

The commit of pull request #2 records no alternatives.
The rule excludes these, and the reasons are inferred.

- **Deploying from a workflow.** It would need a token stored as a secret.
- **A host that cannot send headers.** The policy would be lost.

## In the code

- `wrangler.toml`: project name and output folder. `package.json`: `build:site`. `build/site.mjs`: the list of files.
- `_headers`: the policy, how long a browser may keep each file, and the other response headers. Scripts and styles have names made from their content, so an old and a new file no longer meet ([D006](../designs/D006-release-delivery.md#file-names-caching-and-updates)). `index.html`: a copy of the policy, for a host that sends no headers. [D008](../designs/D008-security-privacy.md#content-security-policy) made it stricter, and inline styles are no longer allowed.
- `build/serve.mjs`: sends the headers of `_headers`, so the browser tests run on `dist/` under the policy. `tests/scenarios/app.mjs`: fails a test in which the page breaks it.
