# Upgrading the kernel

How to take a new version of the geometry kernel.
This is a living document.

## When to use it

Whenever a new version of the kernel is published.
Plumbline takes each one, in a pull request that changes nothing else, and is by default no more than one behind ([ADR-0019](../decisions/0019-take-every-kernel-release.md)).
A version that repairs a weakness goes first.

## Steps

1. **Look for the version of every package.** `npm view @commonplace-technologies/kernel version` and `npm view @commonplace-technologies/kernel-step version` print the same number. If they do not, wait: all kernel packages have one version.
2. **Read what changed.** The [kernel's repository](https://github.com/commonplace-technologies/kernel) has its release notes, and [its documentation](https://github.com/commonplace-technologies/kernel/tree/main/docs/kernel) a guide for each version that breaks something, such as "Moving from 0.1 to 0.2".
3. **Raise both packages at once,** on a branch of its own: `npm install --save-exact @commonplace-technologies/kernel@<version> @commonplace-technologies/kernel-step@<version>`. Only `package.json` and `package-lock.json` change.
4. **Make the bundle:** `npm run build`. `vendor.js` changes, and `THIRD-PARTY-NOTICES.txt` names the new version. The command fails on a license that is not allowed.
5. **Run the Node tests:** `npm run test:node`. They hold the kernel contract. Each failure is a sentence, and the table below says what to do with it.
6. **Run the rest:** `npm run test:browser`, then `npm run test:defects`. Both pass.
7. **Open older files.** Save the sample building with the live site, and open the file with `npm run serve`. The model, its groups and its paint are the same.
8. **Look at [the workaround register](../architecture/kernel-workarounds.md).** "Upstream changes to watch" names two entries that no test notices.
9. **Open the pull request.** Its description lists what changed for Plumbline, the workarounds that went, and whether saved files changed. It is merged when `gate` passes, and it ships as a release of its own.

| The tests say | Do |
| --- | --- |
| A name is gone, and Plumbline uses it | Change the code that uses it. The kernel's guide names what replaces it. |
| A name is gone or new, and Plumbline does not use it | Nothing. |
| A verb has a refusal code that is new or gone | Look at where the code shows that refusal. |
| A probe fails, and the kernel now does the right thing | Remove the workaround from the code with its probe, and set the status of its entry in the register to Retired. |
| "The gap is closed", from the case of a [kernel request](../architecture/kernel-requests.md) | Set the request's state to Released, and remove what Plumbline did meanwhile. |
| A probe fails, and the kernel does something else that is wrong | Correct the workaround, its entry and its probe. |
| A behavior case fails | Plumbline relies on it: change the code, or ask for it to be put back. |

When each difference is settled, `npm run contract:update` stores the kernel's names and codes as they are now.
Do not run it before: it hides what the suite is there to show.

## Check

- `git diff --stat main` lists the package files, the bundle, the notices and what step 5 needed, and nothing else.
- The preview of the pull request opens the sample building, and a push, a cut and an undo work in it.

## Undo

Revert the pull request, which puts back the older version and its bundle.
If a release with the new version saved files in a new form, do not go back: an older kernel drops what it does not know without saying so ([KC-3](../reviews/2026-12/reports/KC.md)).
Repair the fault and release again instead.
