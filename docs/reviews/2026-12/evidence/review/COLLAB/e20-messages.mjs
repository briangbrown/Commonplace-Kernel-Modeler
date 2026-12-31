// E20: sizes of the messages a design would send, as JSON (no kernel needed). Field names are illustrative.
import { gzipSync } from 'node:zlib';
const size = (o) => JSON.stringify(o).length;
const presence = { u: 'u7', t: 1767062400123, tool: 'push', ctx: 'd-mjq0x1a2b', cursor: [3.2004, -1.3716, 2.4384], snap: 'Midpoint', cam: { pos: [8.1234, -10.4321, 6.0012], yaw: 2.2001, pitch: 0.4502 }, sel: { faces: ['ana_b1f'], edges: [], insts: [] } };
const cursorOnly = { u: 'u7', cursor: [3.2004, -1.3716, 2.4384], snap: 'Midpoint' };
const kernelOp = { seq: 1842, by: 'u7', base: 1840, tx: 't-9k2', def: 'root', verb: 'offset', params: { mode: 'push', faceIds: ['s15_ac'], distance: 2.7432 } };
const lineOp = { seq: 1843, by: 'u7', base: 1842, tx: 't-9k3', def: 'd-mjq0x1a2b', verb: 'draw.line', params: { points: [[0, 1.8288, 2.4384], [4.8768, 1.8288, 2.4384]], closed: false } };
const moveInst = { seq: 1844, by: 'u7', base: 1843, tx: 't-9k4', op: 'inst.matrix', id: 'i-mjq0x1a3c', matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3.5052, -1.3716, 0.1524, 1] };
const paint = { seq: 1845, by: 'u7', base: 1844, tx: 't-9k5', op: 'color', def: 'root', faces: ['s15_ac'], color: '#c96f4a' };
const lock = { op: 'lock', def: 'd-mjq0x1a2b', by: 'u7', lease: 30 };
for (const [name, o] of Object.entries({ presence, cursorOnly, kernelOp, lineOp, moveInst, paint, lock })) console.log(name.padEnd(12), String(size(o)).padStart(4), 'bytes');
// a share link that carries the whole document in the URL fragment: gzip then base64url
const sample = 9417, wall1000 = 132787;   // gzip bytes measured in E8 and E6
console.log('document in a URL fragment (gzip -> base64): sample building', Math.ceil(sample * 4 / 3), 'chars | 1000-face wall', Math.ceil(wall1000 * 4 / 3), 'chars');
