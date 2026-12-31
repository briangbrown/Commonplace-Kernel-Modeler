// The kernel contract suite (docs/designs/D003-kernel-boundary.md): what Plumbline relies on in the kernel.
//
// A case is { name, run(kernel) } and fails by throwing. `kernel` is what vendor.js exports of the kernel's
// packages: { K, KMatrix4, writeStep }. Nothing in this folder imports the kernel or a Node module, so a page
// can run the same cases on vendor.js. Whoever runs them first waits for `K.loadKernel()`, then runs them one
// at a time and in order, because the kernel's state belongs to the whole process.
import { behavior } from './behavior.mjs';
import { guards } from './guards.mjs';
import { probes } from './probes.mjs';
import { codes } from './refusal-codes.mjs';

export const cases = [...behavior, ...guards, ...probes, ...codes];
