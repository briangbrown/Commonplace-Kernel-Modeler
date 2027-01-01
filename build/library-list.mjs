// The library files of the site, and what each takes from npm (D002). build/libraries.mjs makes them.
const KERNEL = '@commonplace-technologies/kernel',
    LINES = 'three/examples/jsm/lines';

/**
 * `packages` has each name that the sources import from, with what the file takes of it: all ('*'), or the names that the
 * sources use, where all would be much more. `entry` is a module of ours that stands in for the package.
 * @type {Record<string, { packages: Record<string, '*' | string[]>, entry?: string }>}
 */
export const LIBRARIES = {
    // The entry turns code generation off. It has to happen in this file: the kernel makes its schemas as it loads, and it
    // loads before the first line of the application runs.
    zod: { packages: { zod: ['z'] }, entry: './src/base/schema/library.ts' },
    // The packages of the kernel share a file: apart, kernel-step would hold a second copy of half of it. Its reader, which
    // nothing uses yet, would add 280 KB.
    kernel: { packages: { [KERNEL]: '*', [`${KERNEL}/math`]: ['Matrix4'], [`${KERNEL}-step`]: ['writeStep'] } },
    three: {
        packages: {
            three: '*',
            [`${LINES}/LineSegments2.js`]: ['LineSegments2'],
            [`${LINES}/LineSegmentsGeometry.js`]: ['LineSegmentsGeometry'],
            [`${LINES}/LineMaterial.js`]: ['LineMaterial'],
        },
    },
};
