# Contributing to Plumbline

Contributions are welcome under the project's license, [Apache-2.0](LICENSE).
Report a security weakness in private, as the [security policy](SECURITY.md) says.

## Propose a change

- **A defect:** open an issue with the bug form. A small fix can come straight as a pull request.
- **Anything larger:** open an issue first and wait for an answer. New behavior follows a design, and only the owner accepts one.
- **Planned work:** the [roadmap](docs/roadmap.md) links each work item to its issue. Say on the issue that you want to build it.

## Read first

1. [`AGENTS.md`](AGENTS.md): the rules and commands, for people as well as coding agents.
2. The [design](docs/designs/README.md) of the area you change. Build only from one marked Accepted.
3. The [documentation standard](docs/standards/documentation.md), if you change a document.

## Check your change

The [README](README.md#run-and-test-it-on-your-computer) says how to install, build and test, on your computer or [in a container](docs/runbooks/working-in-a-container.md).

- A change of behavior comes with a test that fails without it.
- A new or updated package follows [Adding and updating dependencies](docs/runbooks/updating-dependencies.md).
- Run `npm run check:code` and `npm test` before you open the pull request. `npm run format` repairs the format.
- `main` accepts only a pull request whose check `gate` passed on an up-to-date branch. Nobody bypasses it ([ADR-0021](docs/decisions/0021-nothing-reaches-main-without-the-gate.md)).

## Sign off your commits

Every commit of an outside contribution ends with a sign-off line:

```text
Signed-off-by: Your Name <you@example.com>
```

`git commit -s` adds it from your Git settings, and `git rebase --signoff main` adds it to the commits of a branch.
With this line you certify the [Developer Certificate of Origin 1.1](https://developercertificate.org/): you wrote the change, or otherwise have the right to submit it under the project's license.
The name and address stay public in the history.

If a coding agent wrote the change for you, you sign it off, because an agent cannot certify anything.
The owner's own commits, and those of coding agents that work for the owner, need no sign-off.
No automated check looks for the line. Whoever merges does, and keeps it in the squashed commit ([ADR-0015](docs/decisions/0015-apache-license-and-sign-off.md)).
