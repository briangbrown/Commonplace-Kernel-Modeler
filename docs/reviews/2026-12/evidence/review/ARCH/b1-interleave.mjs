// B1: can other tasks (timers, input events) run while a transaction or a kernel verb is in flight?
// Counts macrotasks (MessageChannel ping-pong) that run between calling an operation and its promise resolving.
import { open } from './browser.mjs';
const { page, close, errors } = await open({ query: '?empty' });
const out = await page.evaluate(async () => {
    const { ops, THREE, K, doc, history } = plumbline, FT = 0.3048;
    const V = (x, y, z) => new THREE.Vector3(x * FT, y * FT, z * FT);
    let tasks = 0, running = true;
    const ch = new MessageChannel();
    ch.port1.onmessage = () => { tasks++; if (running) ch.port2.postMessage(0); };
    ch.port2.postMessage(0);
    await new Promise((r) => setTimeout(r, 30));          // let the counter start
    const res = {};
    const during = async (name, fn) => { const a = tasks, t = performance.now(); const r = await fn(); res[name] = { macrotasksDuring: tasks - a, ms: +(performance.now() - t).toFixed(1) }; return r; };
    // a single kernel verb on a scratch model, outside the app's queue
    const m = new K.Model();
    await during('K.draw.rectangle (one verb, scratch model)', () => K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] }));
    await during('K.offset push (one verb, scratch model)', () => K.offset(m, { mode: 'push', faceIds: [K.query(m).faceIds()[0]], distance: 2 }));
    await during('K.offset dryRun (preview)', () => K.offset(m, { mode: 'push', faceIds: [K.query(m).faceIds()[0]], distance: 1 }, { dryRun: true }));
    // app transactions
    const r = await during('ops.rectangle (1 kernel step)', () => ops.rectangle([V(0, 0, 0), V(20, 0, 0), V(20, 14, 0), V(0, 14, 0)]));
    await during('ops.inset (2 kernel steps)', () => ops.inset(r.faces[0], 0.5 * FT));
    const q = doc.root.q, ring = q.faceIds().find((f) => q.face(f).holes.length);
    // observe intermediate document states from a timer while the multi-step push runs
    const seen = new Set();
    const iv = setInterval(() => seen.add(`groups=${doc.insts.length},faces=${doc.root.q.counts().faceCount},undo=${history.undo.length}`), 0);
    await during('ops.push with workaround 1 (clone + 2 erases + push, 4 kernel steps)', () => ops.push(ring, 9 * FT));
    clearInterval(iv);
    res.statesSeenByATimerDuringThePush = [...seen];
    res.finalState = `groups=${doc.insts.length},faces=${doc.root.q.counts().faceCount},undo=${history.undo.length}`;
    // queue order: three operations issued in the same tick
    const order = [];
    const p1 = ops.line([V(30, 0, 0), V(31, 0, 0)]).then(() => order.push('line-1'));
    const p2 = plumbline.undo().then(() => order.push('undo'));
    const p3 = ops.line([V(32, 0, 0), V(33, 0, 0)]).then(() => order.push('line-2'));
    await Promise.all([p1, p2, p3]);
    res.queueOrder = order;
    running = false;
    return res;
});
console.log(JSON.stringify(out, null, 2));
console.log('page errors:', errors);
await close();
