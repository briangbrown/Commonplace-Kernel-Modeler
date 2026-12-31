# 0001 A setting named a script that the branch did not have

| | |
| --- | --- |
| Date | 2026-12-30 |
| Seen in | The first two deployments, both of commit `acd3dc9` |

## What happened

The hosting project was made with the build command `npm run build:site`.
The script of that name was still on a branch that nobody had merged.
The first deployment of `main` failed with `npm error Missing script: "build:site"`.
The branch was then merged, and the failed deployment was retried.
It failed in the same way, because a retry builds the same commit.
The deployment of the merged commit succeeded.

## Why

The name of the script is in two places: `package.json` and a setting in Cloudflare's dashboard.
Nothing compares them, and the setting was changed first.
The instructions given with the script named the settings before the merge they depended on.

## The rule

A script reaches every branch that is built before a hosting setting names it.
After a correction, push or merge. Do not retry.

## Where the rule lives

- Steps 1 to 4 of "Change a setting" in [Deploying](../runbooks/deploying.md#change-a-setting), and the first two rows of its table of failures.
- `npm run check:docs` fails when `package.json` loses a script that a runbook names.
