// Operations read the edit context (ctx()) when they are CALLED, but run later on the queue (app.js:364-365 and
// every other op). What happens when a caller issues two operations without awaiting the first?
const C = await import('./core.generated.mjs');
const { K, THREE, FT, doc, ops, history, state, selection } = C;
await K.loadKernel();
const V = (x, y, z) => new THREE.Vector3(x * FT, y * FT, z * FT);
const sq = (x) => [V(x, 0, 0), V(x + 2, 0, 0), V(x + 2, 2, 0), V(x, 2, 0)];
const empty = () => ({ root: new C.Part(), defs: new Map(), insts: [] });

// 1. New document, then a rectangle, issued back to back (a script, an agent or a remote peer would do this)
await ops.replaceDocument('New', empty()); history.undo.length = 0;
const oldRoot = doc.root;
const p1 = ops.replaceDocument('New', empty());
const p2 = ops.rectangle(sq(0));
const [r1, r2] = await Promise.all([p1, p2]);
console.log('1. replaceDocument + rectangle without awaiting:', JSON.stringify({ rectangleResolved: !!r2, facesInTheNewDocument: doc.root.q.counts().faceCount,
    facesInTheDiscardedRoot: oldRoot.q.counts().faceCount, undoLabels: history.undo.map((t) => t.label) }));

// 2. The same pair awaited one at a time
await ops.replaceDocument('New', empty()); history.undo.length = 0;
await ops.replaceDocument('New', empty()); await ops.rectangle(sq(0));
console.log('2. the same, each awaited:                       ', JSON.stringify({ facesInTheNewDocument: doc.root.q.counts().faceCount, undoLabels: history.undo.map((t) => t.label) }));

// 3. An operation issued while the context is a group, running after the group is gone
await ops.replaceDocument('New', empty()); history.undo.length = 0;
const r = await ops.rectangle(sq(0)); const push = await ops.push(r.faces[0], 2 * FT);
for (const f of doc.root.q.faceIds()) selection.faces.add(f);
const g = await ops.makeGroup(); state.editInst = g.inst;
const part = C.defOf(g.inst).part;
const pErase = ops.erase([], [g.inst]);                 // the group is deleted ...
const pRect = ops.rectangle(sq(5));                     // ... and this was issued while the group was still the context
await Promise.all([pErase, pRect]);
console.log('3. erase the group being edited + rectangle:      ', JSON.stringify({ groupsLeft: doc.insts.length, facesInRoot: doc.root.q.counts().faceCount,
    facesInTheDeletedGroupsModel: part.q.counts().faceCount, undoLabels: history.undo.map((t) => t.label) }));

// cost of the query getter (Part.q makes a new query object on every read: app.js:79)
const m = doc.root.model; let t = performance.now(); const N = 200000; let x = 0;
for (let i = 0; i < N; i++) x += K.query(m) ? 1 : 0;
console.log(`K.query(model): ${((performance.now() - t) * 1e6 / N).toFixed(0)} ns per call (${N} calls); same object each time: ${K.query(m) === K.query(m)}`);
