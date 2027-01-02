// Shared by all probes of this folder: a small building, 20 edits as plain data, three ways to run them again, and a check
// of what each edit was for. Loads the application's own operations (release 0.1.1, copy in ../app/) without a browser.
import { patched } from '../patched.mjs';
const app = patched(), { createCore } = await app('tests/core/seam.mjs'), { K } = await app('src/packages.ts');
export { K, createCore };
export const ok = async (r) => { const x = await r; if (!x.ok) throw new Error('Refused: ' + x.message); return x.value; };
export class Ask extends Error {}                          // a run again that stops and wants a person
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dot = (a, b) => a.reduce((t, v, i) => t + v * b[i], 0);
const rect = (x0, y0, x1, y1, z = 0) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const shift = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
// what each transaction did to faces: part -> lines, newest last
export const became = new Map(); globalThis.__became = (part, r) => { if (!became.has(part)) became.set(part, []); became.get(part).push(r.became); };

const defId = (core, inst) => (inst ? core.raw.doc.insts.find((i) => i.id === inst)?.defId : 'root');
const partOf = (core, def) => (def === 'root' ? core.raw.doc.root : core.raw.doc.defs.get(def)?.part);
export const ray = (core, def, from, dir) => partOf(core, def)?.q.pickFace(from, dir) ?? null;
const plane = (q, f) => { const x = q.face(f); return x && { normal: x.normal, at: q.position(x.outline[0]) }; };

async function solid(core, x0, y0, x1, y1, h, z = 0) {
  const { faces } = await ok(core.run('rectangle', { corners: rect(x0, y0, x1, y1, z) }));
  const up = core.faces().find((f) => f.id === faces[0]).normal[2] > 0 ? 1 : -1; await ok(core.run('push', { face: faces[0], distance: up * h }));
}
async function group(core, ...a) { const had = new Set(core.faces().map((f) => f.id)); await solid(core, ...a); return (await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id).filter((f) => !had.has(f)) }))).instance; }

/** House 12 x 8 x 3 with one window, annex, path with profile in the root; G1 and G2 two copies of Kiosk; G3 and G4 overlap. */
export async function building({ extra = 0, loose = false } = {}) {
  const core = await createCore(); const g = {};
  g.G1 = await group(core, 0, -10, 2, -8, 2);
  await ok(core.run('transform', { instances: [g.G1], matrix: shift(6, 0, 0), copy: true })); g.G2 = core.read().instances.find((i) => i.id !== g.G1).id;
  await ok(core.run('rename', { instance: g.G1, name: 'Kiosk' }));
  g.G3 = await group(core, 20, -10, 23, -7, 2); g.G4 = await group(core, 22, -9, 25, -6, 2);
  await solid(core, 0, 0, 12, 8, 3); await solid(core, 20, 0, 24, 4, 3);
  const win = async (x, z, w = 1, h = 1) => { const { faces } = await ok(core.run('rectangle', { corners: [[x, 0, z], [x + w, 0, z], [x + w, 0, z + h], [x, 0, z + h]] })); const n = core.faces().find((f) => f.id === faces[0]).normal; await ok(core.run('push', { face: faces[0], distance: n[1] > 0 ? 0.2 : -0.2 })); };
  await win(8, 1);
  for (let i = 0; i < extra; i++) { // small recesses in the back wall, to make the solid larger
    const x = 0.15 + (i % 40) * 0.29, z = 0.15 + Math.floor(i / 40) * 0.55; const { faces } = await ok(core.run('rectangle', { corners: [[x, 8, z], [x + 0.15, 8, z], [x + 0.15, 8, z + 0.3], [x, 8, z + 0.3]] }));
    const n = core.faces().find((f) => f.id === faces[0]).normal; await ok(core.run('push', { face: faces[0], distance: n[1] > 0 ? -0.05 : 0.05 })); }
  await ok(core.run('line', { points: [[30, 0, 0], [34, 0, 0], [34, 4, 0]] })); g.path = core.edges().filter((e) => e.wire).map((e) => e.id);
  g.profile = (await ok(core.run('rectangle', { corners: [[30, -0.1, -0.1], [30, 0.1, -0.1], [30, 0.1, 0.1], [30, -0.1, 0.1]] }))).faces[0];
  if (!loose) { // the path and its profile in a group of their own, so that the root holds solids only
    const edges = core.edges().filter((e) => e.wire || [e.start, e.end].every((p) => Math.abs(p[0] - 30) < 1e-9)).map((e) => e.id); g.G5 = (await ok(core.run('makeGroup', { faces: [g.profile], edges }))).instance; const d = defId(core, g.G5); g.path = core.edges(d).filter((e) => e.wire).map((e) => e.id); g.profile = core.faces(d)[0].id; }
  return { text: core.save(), g };
}
export async function open(text) { const core = await createCore(); await ok(core.open(text)); return core; }

// ---------------------------------------------------------------- commands as plain data
// A reference: { def, kind, id, at: a point inside, plane }. `made: [step, n]` is the n-th face that an earlier command of the same list made.
export function refs(core, g) {
  const face = (from, dir, inst = null) => { const def = defId(core, inst), h = ray(core, def, from, dir); return { def, inst, kind: 'face', id: h.faceId, at: h.point, plane: plane(partOf(core, def).q, h.faceId) }; };
  const edgeAt = (p) => { const e = core.edges().find((e) => { const d = sub(e.end, e.start), t = dot(sub(p, e.start), d) / dot(d, d); return t > -1e-9 && t < 1 + 1e-9 && Math.hypot(...sub(add(e.start, d, t), p)) < 1e-9; }); return { def: 'root', kind: 'edge', id: e.id, at: p }; };
  const front = face([1, -50, 0.5], [0, 1, 0]), top = face([1, 1, 50], [0, 0, -1]), side = face([50, 4, 1.5], [-1, 0, 0]);
  return { front, top, side: face([15, 4, 1.5], [-1, 0, 0]), annexSide: face([50, 2, 1.5], [-1, 0, 0]), kioskTop: face([1, -9, 50], [0, 0, -1], g.G1), edgeAt };
}
export function edits(core, g) {
  const R = refs(core, g), annex = core.raw.doc.root.q.bodyOf(R.annexSide.id);
  const inner = (id) => { const q = core.raw.doc.root.q, o = q.face(id).outline.map((v) => q.position(v)); return o.reduce((m, p) => add(m, p, 1 / o.length), [0, 0, 0]); };
  const window = (x, z) => [
    { op: 'rectangle', host: R.front, corners: [[x, 0, z], [x + 1.2, 0, z], [x + 1.2, 0, z + 1], [x, 0, z + 1]] }, { op: 'push', face: { made: [0, 0] }, inward: R.front.plane.normal, distance: -0.2 }];
  const inst = (id) => { const i = core.raw.doc.insts.find((x) => x.id === id), d = core.raw.doc.defs.get(i.defId); return { id, matrix: [...i.matrix.elements], def: i.defId, side: JSON.stringify([d.name, [...d.part.colors]]) }; };
  const pathDef = defId(core, g.G5);
  return {
    W1: ['window', window(2, 1)],
    W2: ['window that overlaps W1', window(2.8, 1.5)],
    F: ['push the front wall out 0.5', [{ op: 'push', face: R.front, distance: 0.5 }]],
    T: ['push the roof up 0.5', [{ op: 'push', face: R.top, distance: 0.5 }]],
    T2: ['push the roof up 0.3', [{ op: 'push', face: R.top, distance: 0.3 }]],
    S: ['push the side wall out 1', [{ op: 'push', face: R.side, distance: 1 }]],
    L: ['divide the front wall with a line', [{ op: 'line', host: R.front, points: [[6, 0, 0], [6, 0, 3]], ends: [R.edgeAt([6, 0, 0]), R.edgeAt([6, 0, 3])] }]],
    P: ['paint the front wall red', [{ op: 'paint', faces: [R.front], color: '#ff0000' }]],
    O: ['offset the roof 0.5 and raise the inside 0.4', [{ op: 'inset', face: R.top, distance: 0.5 }, { op: 'push', face: { made: [0, 0] }, inward: R.top.plane.normal, distance: 0.4 }]],
    A: ['move a wall of the annex 1', [{ op: 'transform', entities: [R.annexSide], matrix: shift(1, 0, 0) }]],
    X: ['delete the annex', [{ op: 'erase', entities: annex.faceIds.map((id) => ({ def: 'root', kind: 'face', id, at: inner(id), plane: plane(core.raw.doc.root.q, id) })), loose: annex.edgeIds.map((id) => ({ def: 'root', kind: 'edge', id })) }]],
    D: ['delete copy 1', [{ op: 'erase', instances: [inst(g.G1)] }]],
    M: ['move copy 1', [{ op: 'transform', instances: [inst(g.G1)], matrix: shift(0, 1, 0) }]],
    U: ['make copy 1 unique', [{ op: 'makeUnique', instance: inst(g.G1) }]],
    I: ['raise the top inside copy 1', [{ op: 'push', inside: inst(g.G1), face: R.kioskTop, distance: 0.5 }]],
    N: ['rename copy 1', [{ op: 'rename', instance: inst(g.G1), name: 'Bar' }]],
    PG: ['paint copy 1 blue', [{ op: 'paint', instances: [inst(g.G1)], color: '#0000ff' }]],
    B: ['union of group 3 with 4', [{ op: 'boolean', kind: 'unite', instance: inst(g.G3), other: inst(g.G4) }]],
    M3: ['move group 3', [{ op: 'transform', instances: [inst(g.G3)], matrix: shift(0.5, 0, 0) }]],
    E: ['follow me', [{ op: 'followMe', ...(g.G5 && { inside: inst(g.G5) }), path: g.path.map((id) => ({ def: pathDef, kind: 'edge', id })), profile: { def: pathDef, kind: 'face', id: g.profile, at: [30, 0, 0.05], plane: plane(partOf(core, pathDef).q, g.profile) } }]],
  };
}
// D010's resolver from the kernel's lineage: what the face `id` of the state the command was made on became.
function successors(core, ref, log) {
  const q = partOf(core, ref.def)?.q; if (!q) return [];
  let now = new Set([ref.id]);
  if (ref.kind === 'face') for (const b of log.get(ref.def) ?? []) { const next = new Set(); for (const id of now) { const from = b.faces.filter((l) => l.kind !== 'removed' && l.from.includes(id) && l.face !== id).map((l) => l.face); if (!b.faces.some((l) => l.kind === 'removed' && l.face === id)) next.add(id); from.forEach((f) => next.add(f)); } now = next; }
  return [...now].filter((id) => q.kindOf(id) === ref.kind);
}
/**
 * Run commands. `how`: 'plain' = a bare id that is still there is the target, points and distances as they were (D004 today).
 * 'lineage' = references through D010's lineage, one is needed unless the command takes several. 'guard' = that, and what is drawn on a face follows
 * the face, and it asks when somebody else changed the very thing that the command changes, moves or erases. `log`: lineage of the others' edits.
 */
export async function run(core, commands, how = 'plain', log = new Map()) {
  const made = [], guard = how === 'guard';
  const one = (ref, many = false) => {
    if (ref.made) return [made[ref.made[0]].faces[ref.made[1]]];
    const q = partOf(core, ref.def)?.q; if (how === 'plain') return [ref.id];
    if (how === 'place' || how === 'both') { // by a point on the face as it was: 'both' also wants the same id there
      if (ref.kind === 'edge') { if (q?.kindOf(ref.id) !== 'edge') throw new Ask('the edge is gone'); return [ref.id]; }
      const at = ref.at ?? ref.inner, n = ref.plane.normal, h = q?.pickFace(add(at, n, 1e-3), n.map((v) => -v)); if (!h || h.distance > 2e-3) throw new Ask('no such face is there'); if (how === 'both' && h.faceId !== ref.id) throw new Ask('another face is there'); return [h.faceId]; }
    let to = successors(core, ref, log); if (guard && to.length > 1 && ref.kind === 'face') { const on = to.filter((id) => { const p = plane(q, id); return dot(p.normal, ref.plane.normal) > 1 - 1e-9 && Math.abs(dot(sub(p.at, ref.plane.at), ref.plane.normal)) < 1e-9; }); if (on.length) to = on; }
    if (!to.length) throw new Ask('the ' + ref.kind + ' is gone'); if (to.length > 1 && !many) throw new Ask(`the ${ref.kind} is ${to.length} pieces now`); return to;
  };
  const moved = (ref, id) => { const p = plane(partOf(core, ref.def).q, id); if (!p) return null; if (dot(p.normal, ref.plane.normal) < 1 - 1e-9) throw new Ask('the face was turned'); return dot(sub(p.at, ref.plane.at), ref.plane.normal); };
  const live = (i) => core.raw.doc.insts.find((x) => x.id === i.id);
  const sameInstance = (i, what) => { const x = live(i); if (!x) throw new Ask('the group is gone'); if (what.includes('matrix') && x.matrix.elements.some((v, k) => Math.abs(v - i.matrix[k]) > 1e-12)) throw new Ask('the group was moved'); if (what.includes('def') && x.defId !== i.def) throw new Ask('the group has another definition'); if (what.includes('content') && ((log.get(i.def)?.length) || JSON.stringify([core.raw.doc.defs.get(i.def).name, [...core.raw.doc.defs.get(i.def).part.colors]]) !== i.side)) throw new Ask('the inside of the group was changed'); };
  for (const c of commands) {
    const { op, host, inward, ends, ...a } = c;
    if (a.inside) { if (guard) { sameInstance(a.inside, ''); const d = live(a.inside).defId; if (a.face && d !== a.face.def) { if (!partOf(core, d).q.kindOf(a.face.id)) throw new Ask('the group has another definition'); a.face = { ...a.face, def: d }; } a.inside = a.inside.id; } else { const x = core.raw.doc.insts.find((i) => i.defId === a.inside.def); if (!x) throw new Ask('the definition is gone'); a.inside = x.id; } }
    if (op === 'rectangle' || op === 'line') {
      const key = op === 'line' ? 'points' : 'corners';
      if (guard) {
        const to = successors(core, host, log); if (!to.length) throw new Ask('the wall is gone'); const d = moved(host, to[0]), dir = host.plane.normal; a[key] = a[key].map((p) => add(p, dir, d));
        if (ends) a[key] = a[key].map((p, i) => { const q = partOf(core, 'root').q; if (q.kindOf(ends[i].id) !== 'edge') throw new Ask('the edge it ended on is gone'); const e = q.edge(ends[i].id), s = q.position(e.start), v = sub(q.position(e.end), s), t = dot(sub(p, s), v) / dot(v, v); if (t < 0 || t > 1) throw new Ask('the edge it ended on is shorter'); return add(s, v, t); });
        // a drawing that lies on one face then must lie on one face now
        const mid = a[key].reduce((m, p) => add(m, p, 1 / a[key].length), [0, 0, 0]); const probe = op === 'line' ? [mid, ...a[key]] : a[key]; const hit = new Set(probe.map((p) => core.raw.doc.root.q.pickFace(add(add(p, sub(mid, p), 1e-3), dir, 1e-3), dir.map((v) => -v))).map((h) => (h && h.distance < 2e-3 ? h.faceId : null)));
        if (hit.has(null) || hit.size !== 1 || !to.includes([...hit][0])) throw new Ask('it no longer lies on that one face');
      }
      made.push(await must(core, op, a)); continue;
    }
    if (a.face) { const ref = a.face; a.face = one(ref)[0];
      if (!ref.made && guard && op === 'push' && Math.abs(moved(ref, a.face)) > 1e-9) throw new Ask('somebody moved this face');
      if (inward) { const n = core.faces(a.inside ? defId(core, a.inside) : 'root').find((f) => f.id === a.face)?.normal; if (n && dot(n, inward) < 0) a.distance = -a.distance; } }
    if (a.faces) a.faces = a.faces.flatMap((r) => one(r, true));
    if (op === 'erase' && a.entities) { const q = core.raw.doc.root.q; if (guard) for (const r of a.entities) { const to = one(r); if (Math.abs(moved(r, to[0])) > 1e-9) throw new Ask('somebody changed what you erase'); } const list = [...a.entities.flatMap((r) => one(r, true)), ...a.loose.flatMap((r) => (how === 'plain' ? [r.id] : q.kindOf(r.id) ? [r.id] : []))]; if (guard && q.bodyOf(list[0]).faceIds.length !== a.entities.length) throw new Ask('there is more now than you erased'); a.entities = list; delete a.loose; }
    else if (a.entities) { const r0 = a.entities; a.entities = a.entities.flatMap((r) => one(r)); if (guard) r0.forEach((r, i) => { if (Math.abs(moved(r, a.entities[i])) > 1e-9) throw new Ask('somebody moved this face'); }); }
    if (a.path) a.path = a.path.flatMap((r) => one(r)); if (a.profile) a.profile = one(a.profile)[0];
    if (a.instances) { if (guard) for (const i of a.instances) sameInstance(i, op === 'erase' ? 'matrix def content' : op === 'transform' ? 'matrix' : ''); a.instances = a.instances.map((i) => i.id); }
    if (a.instance) { if (guard) { sameInstance(a.instance, op === 'boolean' ? 'matrix def' : ''); if (op === 'rename' && !/^Kiosk/.test(core.raw.doc.defs.get(live(a.instance).defId).name)) throw new Ask('somebody renamed it'); } a.instance = a.instance.id; }
    if (a.other) { if (guard) sameInstance(a.other, 'matrix def'); a.other = a.other.id; }
    made.push(await must(core, op, a));
  }
  return made;
}
const must = async (core, op, a) => { let r; try { r = await core.run(op, a); } catch (e) { throw new Ask('no such target: ' + e.message); } if (!r.ok) throw new Ask('refused: ' + r.message); return r.value; };
/** The lineage of what a core did since `became` was cleared, by definition id. */
export const lineageOf = (core) => new Map([['root', became.get(core.raw.doc.root) ?? []], ...[...core.raw.doc.defs].map(([id, d]) => [id, became.get(d.part) ?? []])]);

// ---------------------------------------------------------------- what each edit was for
const near = (a, b) => Math.abs(a - b) < 1e-6;
export function purposes(core, g) {
  const hit = (from, dir, def = 'root') => ray(core, def, from, dir), root = core.raw.doc.root, col = (h) => root.colors.get(h?.faceId) ?? null;
  const frontY = (x, z) => hit([x, -50, z], [0, 1, 0])?.point[1], topZ = (x, y) => hit([x, y, 50], [0, 0, -1])?.point[2];
  const inst = (id) => core.raw.doc.insts.find((i) => i.id === id), part = (id) => (inst(id) ? core.raw.doc.defs.get(inst(id).defId).part : null);
  const window = (x, z) => [[.05, .05], [1.15, .05], [1.15, .95], [.05, .95], [.6, .5]].every(([a, b]) => { const y = frontY(x + a, z + b), f = frontY(1, 0.5); return near(y - f, 0.2) || (near(f, -0.5) && near(y, 0.2)); });
  const instTop = (id) => part(id)?.q.pickFace([1, -9, 50], [0, 0, -1])?.point[2];
  const last = (a) => a[a.length - 1];
  return {
    W1: () => window(2, 1), W2: () => window(2.8, 1.5), F: () => near(frontY(1, 0.5), -0.5) && near(frontY(11, 0.5), -0.5), T: () => near(topZ(0.1, 0.1), 3.5) && near(topZ(11.9, 7.9), 3.5), T2: () => near(topZ(0.1, 0.1), 3.3) && near(topZ(11.9, 7.9), 3.3),
    S: () => near(hit([15, 4, 1.5], [-1, 0, 0])?.point[0], 13) && near(hit([15, 0.2, 0.2], [-1, 0, 0])?.point[0], 13),
    L: () => { const t = topZ(0.1, 0.1) - 0.05; return [0.05, t].every((z) => hit([5.95, -50, z], [0, 1, 0])?.faceId !== hit([6.05, -50, z], [0, 1, 0])?.faceId); },
    P: () => [1, 5.9, 6.1, 11].every((x) => col(hit([x, -50, 0.5], [0, 1, 0])) === '#ff0000'), O: () => near(topZ(4, 4) - topZ(0.1, 0.1), 0.4) && near(topZ(0.6, 0.6) - topZ(0.1, 0.1), 0.4),
    A: () => near(hit([50, 2, 1.5], [-1, 0, 0])?.point[0], 25), X: () => !hit([22, 2, 50], [0, 0, -1]) && !core.edges().some((e) => e.start[0] > 19 && e.start[0] < 27), D: () => !inst(g.G1), M: () => near(inst(g.G1)?.matrix.elements[13] ?? 99, 1),
    U: () => !!inst(g.G1) && inst(g.G1).defId !== inst(g.G2).defId, I: () => near(instTop(g.G1) ?? 0, 2.5), N: () => !!inst(g.G1) && /^Bar/.test(core.raw.doc.defs.get(inst(g.G1).defId).name),
    PG: () => !!part(g.G1) && part(g.G1).q.faceIds().every((f) => part(g.G1).colors.get(f) === '#0000ff'),
    B: () => !inst(g.G4) && !!inst(g.G3) && part(g.G3).q.bodies().length === 1 && near(part(g.G3).q.massProperties().volume, 36 - (23 - Math.max(22, 20 + 0)) * 2 * 2 + (near(inst(g.G3).matrix.elements[12], 0.5) ? 0 : 0)) || (!inst(g.G4) && !!inst(g.G3) && part(g.G3).q.bodies().length === 1 && near(part(g.G3).q.massProperties().volume, 36 - 1.5 * 2 * 2)),
    M3: () => near(inst(g.G3)?.matrix.elements[12] ?? 99, 0.5), E: () => core.raw.doc.insts.some((i) => near(core.raw.doc.defs.get(i.defId).part.q.massProperties()?.volume ?? 0, 0.04 * 8)) && !core.faces(defId(core, g.G5)).some((f) => f.outline.every((p) => near(p[0], 30))),
  };
}
/** Is the document whole: every solid closed, nothing wrong, no loose line or face that the base did not have. */
export function health(core) {
  const out = [];
  for (const [name, p] of [['root', core.raw.doc.root], ...[...core.raw.doc.defs].map(([k, d]) => [d.name, d.part])]) {
    const q = p.q, n = K.validate(p.model).problems.length; if (n) out.push(`${name}: ${n} problems`);
    const loose = q.bodies().filter((b) => !b.closed).length, pathHere = q.edgeIds().filter((e) => q.edge(e).wire && near(Math.max(q.position(q.edge(e).start)[0], q.position(q.edge(e).end)[0]), 34)).length > 0, allowed = pathHere ? 2 : 0; if (loose > allowed) out.push(`${name}: ${loose - allowed} open bodies`);
    const wires = q.edgeIds().filter((e) => q.edge(e).wire).length, w0 = pathHere ? 2 : 0; if (wires > w0) out.push(`${name}: ${wires - w0} loose lines`);
  }
  return out;
}
const r6 = (v) => +(Math.round(v * 1e7) / 1e7).toFixed(6) + 0;
/** The whole document by place, without ids: for comparing two results. */
export function byPlace(core) {
  const { definitions, instances } = core.read(), s = (l) => l.map((x) => JSON.stringify(x, (k, v) => (typeof v === 'number' ? r6(v) : v))).sort();
  const turn = (pts) => { const t = pts.map((p) => p.map(r6)); const k = t.reduce((m, p, i) => (JSON.stringify(p) < JSON.stringify(t[m]) ? i : m), 0); return [...t.slice(k), ...t.slice(0, k)]; };
  const shape = new Map(definitions.map((d) => [d.id, { name: d.name.replace(/ \d+$/, ''), faces: s(core.faces(d.id).map((f) => ({ n: f.normal, o: turn(f.outline), h: s(f.holes.map(turn)), c: f.color }))), wires: s(core.edges(d.id).filter((e) => e.wire).map((e) => [e.start, e.end].sort())) }]));
  return JSON.stringify({ root: shape.get('root'), placed: s(instances.map((i) => ({ m: i.matrix, ...shape.get(i.definition) }))) });
}

// The check after running again ("say what they made"): every face that the others made is still there, in its plane and as large; every face keeps
// the color they gave it; every solid is closed. Returns what is not so. `theirs` and `base` are opened documents.
const areaOf = (q, f) => q.face(f).area ?? 0;
export function harmed(core, theirs, base) {
  const out = [];
  for (const [id, p] of [['root', theirs.raw.doc.root], ...[...theirs.raw.doc.defs].map(([id, d]) => [id, d.part])]) {
    const b = partOf(base, id), now = partOf(core, id); if (!b || !now) continue;
    const q = p.q, n = now.q; for (const f of q.faceIds()) { if (!b.q.kindOf(f)) { if (n.kindOf(f) !== 'face') out.push('a face they made is gone'); else { const x = plane(q, f), y = plane(n, f); if (x.normal && (dot(x.normal, y.normal) < 1 - 1e-9 || Math.abs(dot(sub(y.at, x.at), x.normal)) > 1e-9)) out.push('a face they made was moved'); else if (Math.abs(areaOf(q, f) - areaOf(n, f)) > 1e-9) out.push('a face they made has another size'); } }
      const c = p.colors.get(f); if (c !== b.colors.get(f) && n.kindOf(f) && now.colors.get(f) !== c) out.push('their color is gone'); }
    if (n.bodies().filter((x) => !x.closed).length > q.bodies().filter((x) => !x.closed).length) out.push('a solid is open');
  }
  return [...new Set(out)];
}
