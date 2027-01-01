// The kernel contract suite (docs/designs/D003-kernel-boundary.md): what Plumbline relies on in the kernel.
//
// A case is { name, run(kernel) } and fails by throwing. `kernel` is what src/packages.ts exports of the
// kernel's packages: { K, KMatrix4, writeStep }. Nothing that this file imports takes in the kernel or a Node module, so
// a page can run the same cases on the kernel of the site: only installed.mjs and update.mjs need Node. Whoever runs the cases
// first waits for `K.loadKernel()`, then runs them one at a time and in order, because the kernel's state belongs
// to the whole process.
import { behavior } from './behavior.mjs';
import { guards } from './guards.mjs';
import { probes } from './probes.mjs';
import { codes } from './refusal-codes.mjs';

export const cases = [...behavior, ...guards, ...probes, ...codes];
