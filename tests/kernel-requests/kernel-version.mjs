// No export names the kernel's own version.
// No register row: the application does not state the kernel's version yet.
//
// Feature request: the kernel's version as an export
//
// What you are trying to do:
//   Write the kernel's version into a saved document and into a problem report, so that a wrong result can be repeated
//   with the version that gave it. `MESH_FORMAT_VERSION` is a date that several releases share.
// What you would like:
//   A constant beside it: import { KERNEL_VERSION } from '@commonplace-technologies/kernel'; // '0.2.1'
//   The kernel's MCP package already has one for itself, `SERVER_VERSION`.
// What you have tried instead:
//   Reading the package's package.json while bundling. The package does not export that file, so it is read by its path.
import * as kernel from '@commonplace-technologies/kernel';

const versions = Object.entries(kernel).filter(
    ([, value]) => typeof value === 'string' && /^\d+\.\d+\.\d+/.test(value),
);

console.log(
    `Now:    ${versions.length} exports hold a version such as 0.2.0; MESH_FORMAT_VERSION is ${kernel.MESH_FORMAT_VERSION}`,
);
console.log('Wanted: 1');
const closed = versions.length > 0;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
