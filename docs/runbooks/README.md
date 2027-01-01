# Runbooks

Procedures that somebody follows step by step.
Each says when to use it, the steps with what to expect, how to check the result and how to undo it.
A change to a procedure changes its runbook in the same pull request.

| Runbook | For |
| --- | --- |
| [Deploying](deploying.md) | How the site reaches the web, its settings, and a failed deployment |
| [Releasing](releasing.md) | How a version goes live, the checks by hand, and the way back |
| [Adding and updating dependencies](updating-dependencies.md) | The checks for a new package, and what to do with the update bot's pull requests |
| [Upgrading the kernel](upgrading-the-kernel.md) | Taking a new version of the geometry kernel |
| [Working in a container](working-in-a-container.md) | A copy that builds and passes its tests, with Node and the browsers in a container |
