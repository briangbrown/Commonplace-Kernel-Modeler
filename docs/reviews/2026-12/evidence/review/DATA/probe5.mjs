// Probe 5: can a timer (the autosave) run while a kernel verb is in flight? And `diff` on two saves.
// Run: node probe5.mjs
import { K, newModel, must, rect } from './shapes.mjs';

const watch = async (name, run) => {
    let timerRan = false;
    const t = setTimeout(() => { timerRan = true; }, 0);
    const t0 = performance.now();
    const r = await run();
    const ms = performance.now() - t0;
    const during = timerRan;
    clearTimeout(t);
    console.log(`  ${name}: ok ${r?.ok}, ${ms.toFixed(1)} ms, a 0 ms timer ran before the verb resolved: ${during}`);
    return r;
};

console.log('A. does the event loop turn while a verb runs?');
const m = newModel();
await new Promise((r) => setTimeout(r, 5));
const r0 = await watch('draw.cuboid', () => K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(0, 0, 4, 3, 0) }, height: 2.5 }));
await new Promise((r) => setTimeout(r, 5));
const q = K.query(m), top = q.faceIds().find((f) => q.face(f).normal[2] > 0.9);
await watch('offset push', () => K.offset(m, { mode: 'push', faceIds: [top], distance: 0.5 }));
await new Promise((r) => setTimeout(r, 5));
const o = await watch('draw.rectangle on a wall', () => K.draw.rectangle(m, { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] }));
await new Promise((r) => setTimeout(r, 5));
await watch('offset push through (a cut)', () => K.offset(m, { mode: 'push', faceIds: [o.created.faces[0]], distance: -3 }));
await new Promise((r) => setTimeout(r, 5));
const b = newModel(); must(await K.draw.cuboid(b, { base: { kind: 'rectangle', corners: rect(3, 2, 6, 5, 0) }, height: 2 }), 'b');
await new Promise((r) => setTimeout(r, 5));
await watch('subtract', () => K.subtract(m, { other: b }));
await new Promise((r) => setTimeout(r, 5));
await watch('erase one face', () => K.erase(m, { entityIds: [K.query(m).faceIds()[0]] }));
await new Promise((r) => setTimeout(r, 5));
const c = newModel();
const circle = await watch('draw.circle', () => K.draw.circle(c, { center: [0, 0, 0], radius: 1, normal: [0, 0, 1] }));
await new Promise((r) => setTimeout(r, 5));
await watch('offset push of a disc (curved wall)', () => K.offset(c, { mode: 'push', faceIds: [circle.created.faces[0]], distance: 2 }));

console.log('\nB. diff of two saves');
{
    const x = newModel(); must(await K.draw.cuboid(x, { base: { kind: 'rectangle', corners: rect(0, 0, 4, 3, 0) }, height: 2.5 }), 'x');
    const v0 = K.saveModel(x);
    const y = K.loadModel(JSON.parse(JSON.stringify(v0)), { tolerances: 'keep' }).model;
    must(await K.draw.line(y, { points: [[1, 0, 2.5], [1, 3, 2.5]] }), 'cut');
    const v1 = K.saveModel(y);
    const d = K.diff(v0, v1);
    console.log('  faces:', JSON.stringify(d.faces.filter((f) => f.kind !== 'kept' || f.from?.[0] !== f.face)), '| lines', d.faces.length, 'faces,', d.halfEdges.length, 'half-edges,', d.bodies.length, 'bodies');
}
