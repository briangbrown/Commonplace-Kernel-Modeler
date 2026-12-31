# Changelog

What changed for the people who use Plumbline, newest first.
A pull request that changes what they see adds its line under Unreleased, in the same pull request.
Each release ends with a line about going back to the release before it: `safe`, or `barrier` when that one could lose work.
[D006](docs/designs/D006-release-delivery.md#release-identity) has the rules.

## Unreleased

This will be release 0.1.0, the first with a number.

### Added

- The page names its release, commit and kernel at the bottom of the panel on the right. Saved files name them too, so a problem can be traced to one build.
- The original modeler stays at [/v0/](https://cpk-model.pages.dev/v0/). It never changes.
- A link to the licenses of the software that Plumbline includes, below the tools.
- An unknown address says so. It used to open a copy of the application that did not work.

### Fixed

- Undo and redo always lead back to a state the model was in. After a refused edit they could skip a step, or lead to a state that never existed.
- A push of a face with many filled openings can be undone. With 48 or more, it used to empty the undo list.
- After a refused height, the next typed height goes the same way as before.
- When a part of Plumbline does not load, the page says so and offers to load it again. It used to stay on "Loading the kernel…" without a word.
- A color in a file could put content of its own into the page. Now only a color is accepted as paint.

### Changed

- In a model that was opened or restored, and in most groups, 42 steps can be undone. A new model keeps 48.

## The original modeler

The first Plumbline, as it was on 31 December 2026, before releases had numbers.
It has the tools of the [first prompt](docs/reviews/2026-12/founding-brief.md) and the [known defects](docs/reviews/2026-12/README.md) that the review found.
