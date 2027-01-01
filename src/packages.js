// Everything that the application takes from npm, until each layer takes its own (D002).
// On the site the packages stand in files of their own: build/library-list.mjs says which, and what is in them.
import kernelPackage from '../node_modules/@commonplace-technologies/kernel/package.json' with { type: 'json' };

export { z } from './base/schema/library.js'; // first: the kernel makes its schemas as it loads
export * as K from '@commonplace-technologies/kernel';
export { Matrix4 as KMatrix4 } from '@commonplace-technologies/kernel/math';
export const KERNEL_RELEASE = kernelPackage.version;
/** The oldest kernel release that reads in full what this one saves. An upgrade raises it only when the saved records differ (D011). */
export const KERNEL_FLOOR = '0.2.0';
export { writeStep } from '@commonplace-technologies/kernel-step';
export * as THREE from 'three';
export { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
export { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
export { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
