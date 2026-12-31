# Deploying

How the site reaches the web, how to change its settings, and what to do when a deployment fails.
This is a living document.

## When to use it

- A deployment failed, or a merged change does not show.
- A setting of the hosting project has to change.
- The hosting project has to be made again.

Releasing a version is a procedure of its own, not yet written (D006-5).
Until then the branch `release` moves only when the owner approves ([ADR-0013](../decisions/0013-each-version-has-its-own-address.md)).

## What builds what

Cloudflare's GitHub app builds each branch when something is pushed to it, with the same command for every branch.
No token or GitHub secret is involved.

| Branch | Opens at |
| --- | --- |
| `release` | https://cpk-model.pages.dev/, the live site |
| `v0` | https://v0.cpk-model.pages.dev/, the original modeler. It never changes, so it is not built again. |
| Any other, `main` included | A preview. The check "Cloudflare Pages" on the commit links to it. |

| Setting | Value |
| --- | --- |
| Production branch | `release` |
| Preview branches | All others |
| Framework preset | None |
| Build command | `npm run build:site` |
| Build output directory | `dist` |
| Root directory | Empty |

The settings are in the Cloudflare dashboard, under Workers & Pages, the project `cpk-model`, Settings.
`wrangler.toml` repeats the project's name and output directory, and `.node-version` sets the version of Node.

## Change a setting

A script must reach every branch that is built before a setting names it.
Doing it the other way round is what broke the [first deployments](../lessons/0001-a-setting-named-a-missing-script.md).

1. Add the script to `package.json`, and run it: `npm run build:site` ends with the list of the files in `dist/`.
2. Merge it into `main`, and wait until a release has carried it to `release`.
3. Look for it on each branch that is built: `git fetch origin`, then `git show origin/release:package.json`. The script is in the list.
4. Change the setting in the dashboard and save it.
5. Push a commit. Its check "Cloudflare Pages" succeeds, and the address in it opens Plumbline.
6. Correct the table above in the same pull request as the script.

## Make the project again

1. In the dashboard choose Workers & Pages, Create, then Pages and Connect to Git. The form for Workers asks for a deploy command: that is the wrong one, because `wrangler.toml` is written for Pages.
2. Choose the repository. If it is not listed, give Cloudflare's GitHub app access to it first.
3. Enter the settings above and save. The first build succeeds, and the project's address opens Plumbline.
4. Open `/v0/`. It fails until the branch `v0` has been built once. Not verified: how to build a branch that nobody pushes to.

A project with another name has another address, and models kept in the browser stay behind at the old one.

## When a deployment fails

Open the check "Cloudflare Pages" on the commit, and from there the build log.

| What you see | Why | What to do |
| --- | --- | --- |
| `npm error Missing script` | The branch does not have the script that the setting names. | Merge the script into that branch. |
| "Retry deployment" fails in the same way | A retry builds the same commit again. | Push or merge the correction instead. |
| The build fails and names a license | A package has no license text, or a license that is not allowed. | See [D006](../designs/D006-release-delivery.md). Do not ship it. |
| A change merged into `main` is not on the live site | Only `release` is live. | Nothing: it arrives with the next release. |

## Check

1. The check "Cloudflare Pages" on the commit is green.
2. The address in it opens the sample building, and the line at the bottom right names the commit.
3. On the live site, https://cpk-model.pages.dev/ and `/v0/` both open.

## Undo

- **A setting:** put the old value back, then push a commit.
- **A bad version of the live site:** in the dashboard, under Deployments, open the menu of the last good production deployment and choose to roll back to it. The change is immediate. A preview cannot be chosen. Then have the owner approve moving `release` back, or the next push brings the bad version again.
- An older version can overwrite work that a newer one saved in a form the older one does not know ([DATA-3](../reviews/2026-12/reports/DATA.md)). When the form of saved files has changed, correct the fault and release again instead.
