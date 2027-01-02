# Upgrading the kernel

How to take a new version of the geometry kernel.
This is a living document.

## When to use it

For every new kernel version, in a pull request that changes nothing else ([ADR-0019](../decisions/0019-take-every-kernel-release.md)).
A version that repairs a weakness goes first.
Look often: the update bot looks once a month.
Its pull request is only a notice, and fails: close it when yours is open.

## Steps

1. **Look for each package's version.** `npm view @commonplace-technologies/kernel version` and `npm view @commonplace-technologies/kernel-step version` print the same number. Otherwise wait.
2. **Read what changed.** The [kernel's repository](https://github.com/commonplace-technologies/kernel) has release notes, and [its documentation](https://github.com/commonplace-technologies/kernel/tree/main/docs/kernel) a guide for each breaking version.
3. **Raise both packages at once,** on a new branch: `npm install --save-exact @commonplace-technologies/kernel@<version> @commonplace-technologies/kernel-step@<version>`. Only `package.json` and `package-lock.json` change.
4. **Build the site:** `npm run build:site`. `out/THIRD-PARTY-NOTICES.txt` names the new version. The command fails on a license that is not allowed. Commit nothing that it writes.
5. **Run the Node tests:** `npm run test:node`. The tables below say what to do about each failure.
6. **Run the rest:** `npm run test:browser`, then `npm run test:defects`. Both pass.
7. **Open older files.** Save the sample building with the live site, and open it with `npm run serve`. Model, groups and paint are the same.
8. **Look at [the workaround register](../architecture/kernel-workarounds.md).** Correct both lists under "Upstream changes to watch".
9. **Open the pull request.** Its description lists what changed for Plumbline, the workarounds that went, and whether `KERNEL_FLOOR` rose. Merge it when `gate` passes. It ships as a release of its own.

| The tests say | Do |
| --- | --- |
| A name is gone, and Plumbline uses it | Change the code that uses it. The kernel's guide names its replacement. |
| A name is gone or new, and Plumbline does not use it | Nothing. |
| A verb's refusal code is new or gone | Look at where the code shows that refusal. |
| A probe fails, and the kernel now does the right thing | Remove the workaround and its probe, and set its entry to Retired, unless the entry says to keep it. |
| "The gap is closed", from the case of a [kernel request](../architecture/kernel-requests.md) | Set the request to Released, and remove what Plumbline did meanwhile, unless the register says to keep it. |
| A probe fails, and the kernel does something else wrong | Correct the workaround, its entry and its probe. |
| A behavior case fails | Plumbline relies on it: change the code, or ask for it to be put back. |
| The list of bundled packages changed | Find out why, and correct the list in `tests/site.test.mjs`. If the kernel now holds a package's code, also demand its license there. |
| The update bot must ignore another range | Change `.github/dependabot.yml` as the sentence says. |

The next table is about saved files.
`KERNEL_FLOOR` in `src/packages.ts` is the oldest kernel that reads them in full ([D011](../designs/D011-file-format.md#stamps-migrations-and-fixtures)).

| The tests say | Do |
| --- | --- |
| `kernel-floor` is missing, or another version | Run the command in the sentence. |
| The older kernel drops, changes or refuses something | Set `KERNEL_FLOOR` to the new version, then run `npm uninstall kernel-floor`. The release is a barrier: no rollback may pass it. |
| The kernel's save has a new member | Do what the sentence says. |
| No file was saved with this kernel | Save one with `npm run serve` into `tests/fixtures/v1/`. Compare what `node tests/fixtures/describe.mjs <file>` prints with the screen, and add it to `manifest.json`. Raise `reader.spec.mjs` in `tests/scenarios/count.json` by one: each such file is a browser test. |
| A record of an earlier file is gone or changed | Compare the model with the live site. If nothing is lost, make the table an exception in the test, and say why. |

When each difference is settled, `npm run contract:update` stores the kernel's names and codes.
Do not run it before: it hides what the suite shows.

## Check

- `git diff --stat main` lists only the package files and what step 5 needed.
- In the pull request's preview, a push, a cut and an undo work in the sample building.

## Undo

Revert the pull request.
If `KERNEL_FLOOR` rose and the release is out, do not go back: an older kernel silently drops what it does not know ([KC-3](../reviews/2026-12/reports/KC.md)).
Repair the fault and release again.
