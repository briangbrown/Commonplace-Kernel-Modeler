# Adding and updating dependencies

How a package gets into Plumbline, and how its new versions do.
This is a living document.

## When to use it

- A change needs a new package.
- GitHub's update bot, Dependabot, opened a pull request.

For the kernel's packages, follow [Upgrading the kernel](upgrading-the-kernel.md) instead.

## Add a dependency

The rules are those of [D006](../designs/D006-release-delivery.md#dependencies): one failed check, and the package stays out.
Write each answer into the pull request.

| Check | How |
| --- | --- |
| Need | Say what the supported browsers cannot do. The design of the work item names the package. |
| License | `npm view <name> license`. Shipped code: one that `build/libraries.mjs` allows. Any other needs a [decision record](../decisions/README.md) first, then a place in that list. A tool: any open-source license. |
| Upkeep | `npm view <name> time` ends with a version of the last two years. If not, say why the package is small, finished and ours to own. |
| Current line | `npm view <name> deprecated` prints nothing, and its readme does not say "maintenance". Name the major version. |
| Cost | `npm view <name> dependencies` lists what comes along: check those too. Say how much the compressed size below grows, after step 2 and `npm run build:site`, and why that is worth it: [D007's budget](../designs/D007-performance.md#reference-models-and-budgets) for compressed code is used up. `_headers` stays as it is, unless [D008](../designs/D008-security-privacy.md) agrees. |

The compressed size of the code, in bytes:

```sh
node -p "fs.globSync('dist/**/*.js').reduce((n, f) => n + zlib.brotliCompressSync(fs.readFileSync(f)).length, 0)"
```

1. **Install one exact version:** `npm install --save-exact <name>@<version>`, with `--save-dev` for a tool. Install scripts stay off.
2. **Ship it,** if the page needs it: name it in `build/library-list.mjs` and in `src/packages.ts`, and run `npm run build`. The build stops at a license that is not allowed, and writes the license into `out/THIRD-PARTY-NOTICES.txt`. Commit neither. Add the name to the notices test in `tests/site.test.mjs`.
3. **Run the checks:** `npm run check:code` and `npm test` pass.

An action in a workflow is pinned by the 40 characters of its commit, with its version as a comment.
A container image has a full version or a digest.

## Take an update

`.github/dependabot.yml` says what the bot looks for, on the first day of each month.
It waits until a version is seven days old, except for the kernel.
A fix of a known weakness comes at once, in a pull request of its own.
Nothing is merged automatically.

| Pull request | Do |
| --- | --- |
| Kernel packages | Do not merge it: it is only a notice. Follow [Upgrading the kernel](upgrading-the-kernel.md) on your own branch, then close it. |
| three.js with its types, or zod alone | The steps below. Three.js and `@types/three` have the same minor version. Look at each [picture](../architecture/testing.md#pictures) that differs. |
| Tools, together | The steps below. |
| Actions, together | Steps 1 and 4. The commit is the one that the action's repository shows for that version. |

1. **Read the release notes** of each package, from your version to the new one.
2. **Read the check `gate`.** It builds the site with the new versions, and runs every test on it. To try them on your own computer: `npm ci`, `node --test tests/dependencies.test.mjs`, and only if that passes `npm run serve`.
3. **Repair what the tests report.** If one tool needs more work, put its old version back with `npm install --save-dev --save-exact`, and open an issue. The bot offers the new one again next month.
4. **Merge** when `gate` passes and you have judged the change.

**A warning without a pull request** is on the repository's Security tab.
The bot ignores versions of three.js and zod that the installed kernel does not accept, even when they repair a weakness.
Take a kernel that accepts them, or ask for one.

The bot does not watch these:

- Node: change `.node-version`, which GitHub and the host read, and the same version in `.devcontainer/devcontainer.json`.
- `kernel-floor`, the older kernel that only a test loads.
- The [container](working-in-a-container.md#when-something-in-it-changes) to work in.

## Check

- `git diff main -- package.json package-lock.json` shows only the packages you meant and what they bring along. A test refuses a range, and a source other than npm's registry.
- The preview of the pull request opens the sample building.

## Undo

Revert the pull request, which puts back the older version.
To keep a bad version away, add it under `ignore` in `.github/dependabot.yml`, with the reason as a comment.
