# Releasing

How a version reaches the live site, and how to go back.
This is a living document.

## When to use it

- What is on `main` shall go live.
- The live site has to go back.

The live site moves only when the owner has approved it, in words ([ADR-0013](../decisions/0013-each-version-has-its-own-address.md)).

## Once, before the first release

The owner imports the files of `.github/rulesets/`: Settings, Rules, Rulesets, New ruleset, Import a ruleset.
All five are active since 1 January 2027.
They guard against slips, [not against somebody who can push](../architecture/README.md#build-and-deployment).

## Steps

1. **Prepare a pull request,** and merge it when its checks pass.
   - Until D006-8 is merged, release nothing that holds `src/`, not even a repair ([D006](../designs/D006-release-delivery.md#changes-after-acceptance)).
   - `npm version 0.1.1 --no-git-tag-version`. A patch only repairs faults. What changes files or storage is a minor release ([D006](../designs/D006-release-delivery.md#release-identity)).
   - In `CHANGELOG.md`, move the text below Unreleased into a section for the release, as its first lines describe.
   - For a new minor release, add the pair of lines for the replaced one to `_redirects`, and its address to `tests/site.test.mjs`.
   - Add a file that the preview saved to `tests/fixtures/v1/`, with what it must show.
2. **Check its commit by hand,** with the table below. The commit's check Cloudflare Pages links to a preview that never changes. Write the results into the pull request.
3. **Get the owner's approval** for this commit. Meanwhile, merge no change to `.github/workflows/`: GitHub could refuse the move.
4. **Check the commit:** `git fetch --tags origin`, `git switch --detach <commit>`, `node build/release.mjs release v0.1.1`. It prints "v0.1.1 can go live", or why not.
5. **Tag it:** `git tag v0.1.1`, then `git push origin v0.1.1`. A tag can never be moved or deleted.
6. **Watch the workflow Release** under Actions. `release` checks again, `move` moves the branch and publishes the notes, and `smoke` compares the live site with the build. All three are green.

## Checks by hand

No test sees these.
A design adds its row when its feature ships.

| Where | Check | From |
| --- | --- | --- |
| Safari on a Mac, and Firefox | Draw a rectangle, push it, type a length, undo. Save, New, open the file. Reload ten times: the model returns. | [D005](../designs/D005-quality-engineering.md#browsers) |
| The same | The letter of each tool, Undo and Redo reach Plumbline, not the browser. | [D022](../designs/D022-interface-shell.md) |
| A trackpad | Scroll, pinch and a drag do what the hint says. | [D023](../designs/D023-touch-pen-trackpad.md) |
| A real touch screen | One finger draws. Two fingers orbit and zoom. | [D023](../designs/D023-touch-pen-trackpad.md) |
| A computer with a graphics card | Orbit the sample building: it stays fluid, and no face flickers. | [D007](../designs/D007-performance.md), [D024](../designs/D024-visual-design-rendering.md) |
| Two other programs | Each opens the STEP, STL and PDF exports, at the right size. Needed when an export changed. | [D028](../designs/D028-interoperability.md) |

## Check

1. https://cpk-model.pages.dev/ names the release at the bottom right.
2. `/v0/`, and the address of each replaced minor release, opens that version.
3. The notes are under Releases. If not, run all jobs again.

## When something fails

| What failed | What to do |
| --- | --- |
| `release` | Nothing has moved. Correct `main`, and tag the next number. If a branch is in the way, the owner removes it, then runs the job again. |
| `move`, because GitHub refused the push | The owner runs the `git push` from the log, then the failed jobs again. Not verified: this can happen when no branch has the commit's workflow files any more. |
| `smoke`: the commit did not come | See [Deploying](deploying.md#when-a-deployment-fails). Then run the failed job again. |
| `smoke`: differences | What is live was not tested. Go back, then look for the cause. |

## Undo

Repair the fault and release again, unless users are losing work or cannot start.
Going back needs the owner's approval too.

From the first release, the workflow has no way back.
The owner rolls back in the [dashboard](deploying.md#undo), `release` stays, and the repair is the next number.

1. From a later one: under Actions, Release, choose Run workflow, the branch `main` and the tag, such as `v0.1.0`.
2. `rollback` refuses to pass a `barrier`: the older release would lose work. One found out later is marked on `main` first.
3. `move` and `smoke` are green, and the live site names the older release.
4. The newest release's tag leads forward again in the same way.
5. Write when, why and the run's address into an issue.
