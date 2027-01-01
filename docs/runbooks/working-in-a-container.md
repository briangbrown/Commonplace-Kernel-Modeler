# Working in a container

How to get a copy of Plumbline that builds and passes its tests, with Node, the packages and the test browsers in a container instead of on your computer.
This is a living document.

## When to use it

- On a new computer, or to keep this project apart from the rest of it.
- To run the tests in Firefox and WebKit as GitHub does, with the system libraries that they need.
- To let a coding agent work where it has all the tools, and little else.

To work without one, follow the [README](../../README.md#run-and-test-it-on-your-computer).

## Before you start

You need Docker, and VS Code with its extension Dev Containers.
The container takes about 5 GB.

## Steps

1. **Clone the repository** and open its folder in VS Code.
2. **Choose "Reopen in Container",** which VS Code offers, or which you find in its command palette. The first time takes a few minutes. It installs what [`.devcontainer/devcontainer.json`](../../.devcontainer/devcontainer.json) names: Node, GitHub's command line, Claude Code, the packages and the three browsers.
3. **Work in the terminal of VS Code,** with the commands of the README. When `npm run serve` is ready, VS Code offers to open its address in your browser.
4. **For the tests in Firefox,** start the command with `xvfb-run`, as [Testing](../architecture/testing.md#firefox-and-webkit) shows: the container has no screen.

To push, or to let an agent work there, sign in once in that terminal: `gh auth login` for GitHub, `claude` for Claude Code.
[`claude remote-control`](https://code.claude.com/docs/en/remote-control) then lets the Claude apps work in the folder for as long as it runs.

## Check

`npm run check:code` and `npm test` pass.

## When something in it changes

- **A change of `.devcontainer/` needs a rebuild,** which VS Code offers. You have to sign in again afterward.
- **A new version of Node** goes into `.node-version` and `devcontainer.json`. `tests/workflows.test.mjs` compares them.
- **A newer system** is a higher number in the tag of `image`, from [the list of its versions](https://mcr.microsoft.com/v2/devcontainers/base/tags/list).
- **`devcontainer-lock.json` holds the exact versions** of the building blocks. `devcontainer upgrade --workspace-folder .` renews it, with the command that the workflow Container installs.
- **The workflow Container** makes the container on GitHub whenever a pull request changes what is in it, on Intel and ARM processors, and plays the core tests in it.

## Undo

Close VS Code, and remove the container in Docker, then the volume whose name starts with `plumbline-packages-`.
That volume holds the packages, because some are programs for Linux: the folder's own `node_modules` stays free for those of your computer.
