// Shared shape builders for the DATA measurements. Kernel only, no browser.
export const KP = process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
export const K = await import(KP + 'index.js');
export const { Matrix4 } = await import(KP + 'math.js');
await K.loadKernel();

export const FT = 0.3048;
export const newModel = () => new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });
export const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what}: ${r?.error?.message}`); return r; };
export const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
export const kmat = (m) => ({ elements: Array.from(m.elements) });

/** n unit boxes in one model, apart from each other. */
export async function boxes(n) {
    const m = newModel(), side = Math.ceil(Math.sqrt(n));
    for (let i = 0; i < n; i++) must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect((i % side) * 2, Math.floor(i / side) * 2, (i % side) * 2 + 1, Math.floor(i / side) * 2 + 1, 0) }, height: 1 }), 'box');
    return m;
}

/** n cylinders (a circle pushed up) in one model. */
export async function cylinders(n) {
    const m = newModel(), side = Math.ceil(Math.sqrt(n));
    for (let i = 0; i < n; i++) {
        const r = must(await K.draw.circle(m, { center: [(i % side) * 3, Math.floor(i / side) * 3, 0], radius: 1, normal: [0, 0, 1] }), 'circle');
        must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2 }), 'push');
    }
    return m;
}

/** A wall slab with n window openings cut through it (flat faces with holes). */
export async function wallWithWindows(n) {
    const m = newModel();
    must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(0, 0, n * 2 + 1, 0.3, 0) }, height: 3 }), 'wall');
    for (let i = 0; i < n; i++) {
        const o = must(await K.draw.rectangle(m, { corners: [[1 + i * 2, 0, 1], [2 + i * 2, 0, 1], [2 + i * 2, 0, 2], [1 + i * 2, 0, 2]] }), 'opening');
        must(await K.offset(m, { mode: 'push', faceIds: [o.created.faces[0]], distance: -0.3 }), 'cut');
    }
    return m;
}

/** A box with a circular hole pushed through it (acceptance check 2's last step, in spirit). */
export async function boxWithHole() {
    const m = newModel();
    must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(0, 0, 6, 4, 0) }, height: 2.5 }), 'box');
    const c = must(await K.draw.circle(m, { center: [3, 0, 1.2], radius: 0.45, normal: [0, -1, 0] }), 'circle');
    must(await K.offset(m, { mode: 'push', faceIds: [c.created.faces[0]], distance: -4 }), 'hole');
    return m;
}

/**
 * The sample building, with the same kernel calls as app.js buildSample (lines 2678-2732).
 * Returns the app's document shape: { root: {model, colors}, defs: [{id, name, model, colors}], insts: [{id, defId, matrix}] }.
 */
export async function sampleBuilding() {
    const P = (x, y, z) => [x * FT, y * FT, z * FT];
    const R = (x0, y0, x1, y1, z) => [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
    let n = 0;
    const newId = (p) => `${p}-mjx1k2ab${(n++).toString(36)}q`;                  // same length as the app's ids
    const doc = { root: { model: newModel(), colors: new Map() }, defs: [], insts: [] };
    const group = (name, model, colors = new Map(), places = [new Matrix4()]) => {
        const def = { id: newId('d'), name, model, colors };
        doc.defs.push(def);
        for (const mm of places) doc.insts.push({ id: newId('i'), defId: def.id, matrix: mm });
    };
    const box = async (a, b) => { const m = newModel(); must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: R(a[0], a[1], b[0], b[1], a[2]) }, height: (b[2] - a[2]) * FT }), 'Box'); return m; };
    const paintAll = (model, color) => new Map(K.query(model).faceIds().map((f) => [f, color]));

    const m = doc.root.model, q = K.query(m);
    let r = must(await K.draw.rectangle(m, { corners: R(0, 0, 16, 12, 0) }), 'Walls');
    r = must(await K.offset(m, { mode: 'inset', faceIds: r.created.faces, distance: 0.5 * FT }), 'Walls');
    const inner = r.value.ids[0], fresh = new Set(r.created.vertices);
    must(await K.erase(m, { entityIds: q.edgeIds().filter((id) => { const e = q.edge(id); return fresh.has(e.start) !== fresh.has(e.end); }) }), 'Walls');
    must(await K.erase(m, { entityIds: [inner] }), 'Walls');
    must(await K.offset(m, { mode: 'push', faceIds: [q.faceIds()[0]], distance: 8 * FT }), 'Walls');
    const opening = async (corners) => { const o = must(await K.draw.rectangle(m, { corners }), 'Opening'); must(await K.offset(m, { mode: 'push', faceIds: [o.created.faces[0]], distance: -0.5 * FT }), 'Opening'); };
    await opening([P(6.5, 0, 0), P(9.5, 0, 0), P(9.5, 0, 6.75), P(6.5, 0, 6.75)]);
    await opening([P(1.75, 0, 3), P(4.75, 0, 3), P(4.75, 0, 6.5), P(1.75, 0, 6.5)]);
    await opening([P(11.25, 0, 3), P(14.25, 0, 3), P(14.25, 0, 6.5), P(11.25, 0, 6.5)]);
    await opening([P(16, 4, 3), P(16, 8, 3), P(16, 8, 6.5), P(16, 4, 6.5)]);
    await opening([P(0, 8, 3), P(0, 4, 3), P(0, 4, 6.5), P(0, 8, 6.5)]);
    await opening([P(10, 12, 3), P(6, 12, 3), P(6, 12, 6.5), P(10, 12, 6.5)]);

    const roof = newModel(), rq = K.query(roof);
    r = must(await K.draw.rectangle(roof, { corners: R(-1, -1, 17, 13, 8) }), 'Roof');
    must(await K.offset(roof, { mode: 'push', faceIds: r.created.faces, distance: 0.4 * FT }), 'Roof');
    r = must(await K.draw.line(roof, { points: [P(-1, 6, 8.4), P(17, 6, 8.4)] }), 'Roof');
    must(await K.transformEntities(roof, { entityIds: r.value.halfEdgeIds, matrix: kmat(new Matrix4().makeTranslation(0, 0, 4.2 * FT)) }, { bend: 'fold' }), 'Roof');
    group('Roof', roof, new Map(rq.faceIds().filter((f) => (rq.face(f).normal?.[2] ?? 0) > 0.2).map((f) => [f, '#a8482e'])));
    const floor = await box([0.5, 0.5, 0], [15.5, 11.5, 0.25]); group('Floor', floor, paintAll(floor, '#c9a27a'));
    const deck = await box([4, -5, 0], [12, 0, 0.5]); group('Porch deck', deck, paintAll(deck, '#c9a27a'));
    const post = await box([-1 / 6, -1 / 6, 0], [1 / 6, 1 / 6, 7]);
    group('Post', post, paintAll(post, '#f5f1e8'), [[4.5, -4.5], [11.5, -4.5], [4.5, -0.5], [11.5, -0.5]].map(([x, y]) => new Matrix4().makeTranslation(x * FT, y * FT, 0.5 * FT)));
    const canopy = await box([3.5, -5.5, 7.5], [12.5, 0, 7.9]); group('Porch roof', canopy, paintAll(canopy, '#a8482e'));
    return doc;
}

/** The app's file, built exactly as app.js serializeDoc does (lines 101-110). */
export function serializeLikeApp(doc, units = 'ftin') {
    const used = new Set(doc.insts.map((i) => i.defId));
    const part = (p) => ({ mesh: K.saveModel(p.model), colors: [...p.colors] });
    return {
        app: 'plumbline', version: 1, units,
        root: part(doc.root),
        defs: doc.defs.filter((d) => used.has(d.id)).map((d) => ({ id: d.id, name: d.name, ...part(d) })),
        insts: doc.insts.map((i) => ({ id: i.id, defId: i.defId, matrix: Array.from(i.matrix.elements) })),
    };
}

export const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
export function time(fn, runs = 5) { const t = []; let out; for (let i = 0; i < runs; i++) { const t0 = performance.now(); out = fn(); t.push(performance.now() - t0); } return { ms: median(t), out }; }
