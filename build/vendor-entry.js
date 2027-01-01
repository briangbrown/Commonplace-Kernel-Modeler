// Everything the app takes from npm, bundled into vendor.js by `npm run build`.
export { z } from './schema-library.js'; // first: the kernel makes its schemas as it loads
export * as K from '@commonplace-technologies/kernel';
export { Matrix4 as KMatrix4 } from '@commonplace-technologies/kernel/math';
export { version as KERNEL_RELEASE } from '../node_modules/@commonplace-technologies/kernel/package.json';
/** The oldest kernel release that reads in full what this one saves. An upgrade raises it only when the saved records differ (D011). */
export const KERNEL_FLOOR = '0.2.0';
export { writeStep } from '@commonplace-technologies/kernel-step';
export * as THREE from 'three';
export { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
export { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
export { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
