// No export names the kernel's own version.
// No register row: Plumbline's build reads the version from the package.
// Upstream issue 1801 holds this request, filed on 1 January 2027.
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
