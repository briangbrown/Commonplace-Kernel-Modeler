// E23b: confirm the moved vertex of E23 really leaves a face's plane, and what the kernel then reports.
import { readFileSync } from 'node:fs';
import { K, load } from './lib.mjs';
await load('ana');
const d = JSON.parse(readFileSync(new URL('./e6-wall-1.json', import.meta.url), 'utf8'));
const v = d.mesh.vertices[0];
console.log('vertex', v.id, 'at', JSON.stringify(v.position));
v.position[2] += 0.5;
const r = K.loadModel(d, { tolerances: 'keep' });
const q = K.query(r.model);
for (const f of q.faceIds()) {
    const face = q.face(f);
    if (!face.outline?.includes(v.id)) continue;
    const pts = face.outline.map((id) => q.vertex(id)?.position ?? q.vertex(id));
    console.log('face', f, 'flat?', face.flat, '| normal', JSON.stringify(face.normal?.map?.((x) => +x.toFixed(3)) ?? face.normal), '| corners', JSON.stringify(pts.map((p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]).map((x) => +x.toFixed(3)))));
}
const val = K.validate(r.model);
console.log('validate: ok', val.ok, '| problems', val.problems.length, '| keys', Object.keys(val).join(','));
const mp = q.massProperties();
console.log('volume now', mp?.volume, '| bodies closed', q.bodies().map((b) => b.closed).join(','));
