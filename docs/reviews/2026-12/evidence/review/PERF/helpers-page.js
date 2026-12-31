// In-page helpers for the scaling series. Installed with page.evaluate (CDP), so the page CSP is not involved.
// Needs the instrumented app (window.__perf from footer.js).
(() => {
    const P = window.__perf, K = plumbline.K, THREE = plumbline.THREE;
    const now = () => performance.now();
    const H = window.__h = {};

    H.gcHeap = async () => {
        if (typeof gc === 'function') { gc(); await new Promise((r) => setTimeout(r, 30)); gc(); }
        return performance.memory.usedJSHeapSize;
    };
    H.frames = (n = 2) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });

    const G = H.gl = { draws: 0 };
    {
        const gl = P.renderer.getContext();
        for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) {
            const f = gl[name]; if (typeof f !== 'function') continue;
            gl[name] = function (...a) { G.draws++; return f.apply(gl, a); };
        }
    }

    const boxCorners = (x, y) => [[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]];
    const cuboid = async (m, x, y) => {
        const r = await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: boxCorners(x, y) }, height: 1 });
        if (!r.ok) throw new Error('cuboid refused: ' + r.error?.message);
        return r;
    };
    H.gridPos = (i, N) => { const side = Math.ceil(Math.sqrt(N)); return [(i % side) * 2, Math.floor(i / side) * 2]; };

    /** Build the document with kernel verbs directly, then install it with one undoable replaceDocument. */
    H.build = async (variant, N) => {
        const next = { root: new P.Part(), defs: new Map(), insts: [] };
        const verb = [], notices = {};
        const note = (r) => { for (const n of r.notices || []) notices[n.code] = (notices[n.code] || 0) + 1; };
        const t0 = now();
        if (variant === 'root') {
            for (let i = 0; i < N; i++) { const [x, y] = H.gridPos(i, N); const t = now(); note(await cuboid(next.root.model, x, y)); verb.push(now() - t); }
        } else if (variant === 'inst') {
            const m = P.newModel(); const t = now(); note(await cuboid(m, 0, 0)); verb.push(now() - t);
            const def = { id: 'd-box', name: 'Box', part: new P.Part(m) }; next.defs.set(def.id, def);
            for (let i = 0; i < N; i++) { const [x, y] = H.gridPos(i, N); next.insts.push({ id: 'i-' + i, defId: def.id, matrix: new THREE.Matrix4().makeTranslation(x, y, 0) }); }
        } else if (variant === 'defs') {
            for (let i = 0; i < N; i++) {
                const [x, y] = H.gridPos(i, N); const m = P.newModel();
                const t = now(); note(await cuboid(m, 0, 0)); verb.push(now() - t);
                const def = { id: 'd-' + i, name: 'Box ' + (i + 1), part: new P.Part(m) }; next.defs.set(def.id, def);
                next.insts.push({ id: 'i-' + i, defId: def.id, matrix: new THREE.Matrix4().makeTranslation(x, y, 0) });
            }
        } else throw new Error('variant?');
        const kernelBuild = now() - t0;
        P.reset();
        const t1 = now();
        await plumbline.ops.replaceDocument('Build', next);
        const install = now() - t1;
        const T = P.snapshot();
        plumbline.setView('iso');
        await H.frames(3);
        const avg = (a) => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
        return {
            kernelBuild_ms: kernelBuild, verbs: verb.length, verb_first_ms: verb[0], verb_avgFirst10_ms: avg(verb.slice(0, 10)), verb_avgLast10_ms: avg(verb.slice(-10)),
            install_ms: install, firstSyncView_ms: T.syncView?.ms, firstTessellate_ms: T['K.tessellate.frame']?.ms, firstBuildGeo_ms: T.buildGeo?.ms,
            firstUpdatePanel_ms: T.updatePanel?.ms, firstMassProps_ms: T['q.massProperties']?.ms ?? 0, notices,
        };
    };

    H.counts = () => {
        const parts = new Set([plumbline.doc.root, ...plumbline.doc.insts.map((i) => plumbline.defOf(i).part)]);
        let faces = 0, edges = 0, verts = 0, placedFaces = 0, placedVerts = 0;
        for (const p of parts) { const c = p.q.counts(); faces += c.faceCount; edges += c.edgeCount; verts += c.vertexCount; }
        for (const pl of P.placements.values()) { const c = pl.part.q.counts(); placedFaces += c.faceCount; placedVerts += c.vertexCount; }
        return { parts: parts.size, defs: plumbline.doc.defs.size, insts: plumbline.doc.insts.length, placements: P.placements.size, faces, edges, verts, placedFaces, placedVerts };
    };

    /** three.js scene and renderer statistics for the last frame, and the bytes held in geometry buffers. */
    H.renderInfo = async () => {
        P.requestRender(); await H.frames(3);
        G.draws = 0; P.cam.yaw += 1e-5; P.applyCamera(); await H.frames(3);
        const glDraws = G.draws;
        const info = P.renderer.info;
        let objects = 0, meshes = 0, lines = 0, visible = 0;
        const geos = new Map(), arrays = new Set();
        P.scene.traverse((o) => {
            objects++;
            if (o.isMesh) meshes++;
            if (o.isLineSegments2 || o.isLine) lines++;
            if (o.visible) visible++;
            if (o.geometry) geos.set(o.geometry.uuid, o.geometry);
        });
        let bytes = 0;
        for (const g of geos.values()) {
            for (const a of [...Object.values(g.attributes), g.index].filter(Boolean)) {
                const arr = a.isInterleavedBufferAttribute ? a.data.array : a.array;
                if (arr && !arrays.has(arr)) { arrays.add(arr); bytes += arr.byteLength; }
            }
        }
        return { glDrawCallsPerFrame: glDraws, drawCalls: info.render.calls, triangles: info.render.triangles, lineSegmentsDrawn: info.render.lines, geometriesOnGpu: info.memory.geometries, textures: info.memory.textures,
            programs: info.programs.length, sceneObjects: objects, meshes, lineObjects: lines, uniqueGeometries: geos.size, geometryBytes: bytes };
    };

    /** CPU-side time of renderer.render for k forced frames (a tiny camera nudge each). */
    H.renderTimes = async (k = 8) => {
        const out = [];
        for (let i = 0; i < k; i++) {
            P.reset();
            P.cam.yaw += (i % 2 ? -1 : 1) * 1e-4; P.applyCamera();
            await H.frames(2);
            out.push(P.T['renderer.render']?.ms ?? NaN);
        }
        return out;
    };

    H.tessellate = (reps = 5) => {
        const part = plumbline.ctx().part.q.counts().faceCount ? plumbline.ctx().part : plumbline.defOf(plumbline.doc.insts[0]).part;
        const opts = { curvature: false, faceDebug: false };
        const clone = [], full = [], again = [], buildGeo = [];
        for (let i = 0; i < reps; i++) {
            let t = now(); const c = part.model.clone(); clone.push(now() - t);
            t = now(); const f = K.tessellate(c).frame(opts); full.push(now() - t);
            t = now(); K.tessellate(part.model).frame(opts); again.push(now() - t);
            const tmp = new P.Part(c);
            t = now(); const g = P.orig.buildGeo(tmp, f); buildGeo.push(now() - t); g.dispose();
        }
        return { partFaces: part.q.counts().faceCount, clone_ms: clone, fullFrame_ms: full, unchangedFrame_ms: again, buildGeoFromFrame_ms: buildGeo };
    };

    /** One measured app operation: total time and what the timers inside it recorded. */
    H.op = async (fn) => {
        P.reset();
        const t = now(); const r = await fn(); const total = now() - t;
        const T = P.snapshot(), g = (k) => T[k]?.ms ?? 0;
        return {
            value: r, ok: r !== null && r !== false, total_ms: total, syncView_ms: g('syncView'), kernelVerb_ms: g('Tx.k (kernel verb)'), tessellate_ms: g('K.tessellate.frame'),
            buildGeo_ms: g('buildGeo'), updatePanel_ms: g('updatePanel'), massProps_ms: g('q.massProperties'), bodies_ms: g('q.bodies'), fitShadow_ms: g('fitShadow'),
            selOverlay_ms: g('updateSelectionOverlay'), txUndo_ms: g('Tx.undo'), txRedo_ms: g('Tx.redo'), isolate_ms: g('isolate'), bake_ms: g('bake'), followMeSolid_ms: g('followMeSolid'),
            followColors_ms: g('Tx.followColors'), buildGeo_calls: T.buildGeo?.n ?? 0,
            other_ms: total - g('syncView') - g('Tx.k (kernel verb)') - g('isolate') - g('bake') - g('followMeSolid') - g('Tx.undo') - g('Tx.redo'),
        };
    };

    /** The cost of adding one more box through the app's own operations at the current size, then undone. */
    H.marginal = async (variant, k = 3) => {
        const ops = plumbline.ops, V3 = THREE.Vector3, M4 = THREE.Matrix4, rows = [];
        let txs = 0;
        const strip = (o) => { const { value, ...rest } = o; return rest; };
        for (let i = 0; i < k; i++) {
            const x = -4 - 2 * i, y = -4;
            const corners = [new V3(x, y, 0), new V3(x + 1, y, 0), new V3(x + 1, y + 1, 0), new V3(x, y + 1, 0)];
            if (variant === 'inst') {
                const a = await H.op(() => ops.transform('Copy', { insts: [plumbline.doc.insts[0]] }, new M4().makeTranslation(x, y, 0), { copy: true })); txs++;
                rows.push({ copy: strip(a) });
                continue;
            }
            const a = await H.op(() => ops.rectangle(corners)); txs++;
            const b = await H.op(() => ops.push(a.value.faces[0], 1)); txs++;
            const row = { rectangle: strip(a), push: strip(b) };
            if (variant === 'defs') {
                plumbline.selection.faces.clear(); plumbline.selection.edges.clear(); plumbline.selection.insts.clear();
                for (const f of plumbline.doc.root.q.faceIds()) plumbline.selection.faces.add(f);
                const c = await H.op(() => ops.makeGroup()); txs++;
                row.makeGroup = strip(c);
            }
            rows.push(row);
        }
        plumbline.selection.faces.clear(); plumbline.selection.edges.clear(); plumbline.selection.insts.clear();
        for (let i = 0; i < txs; i++) await plumbline.undo();
        return rows;
    };

    H.topFace = (part) => { const q = part.q; return q.faceIds().find((f) => { const n = q.face(f)?.normal; return n && n[2] > 0.9; }); };

    /** Screen points spread over the view (cols x rows). */
    H.grid = (cols = 7, rows = 5) => {
        const el = document.querySelector('#view'), w = el.clientWidth, h = el.clientHeight, pts = [];
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) pts.push([Math.round((i + 0.5) / cols * w), Math.round((j + 0.5) / rows * h)]);
        return pts;
    };

    /** Time fn over the grid, `passes` times. Returns per-call times in ms (timer resolution 0.1 ms) and per-pass means. */
    H.sweep = (fn, passes = 3, pts = H.grid()) => {
        const calls = [], passMean = [];
        for (let k = 0; k < passes; k++) {
            const t0 = now();
            for (const [x, y] of pts) { const t = now(); fn(x, y); calls.push(now() - t); }
            passMean.push((now() - t0) / pts.length);
        }
        return { calls, passMean };
    };

    H.inferBreakdown = (opts, pts = H.grid()) => {
        P.reset();
        for (const [x, y] of pts) P.infer(x, y, opts);
        const T = P.snapshot(), n = pts.length, per = (k) => (T[k]?.ms ?? 0) / n, cnt = (k) => (T[k]?.n ?? 0) / n;
        return { infer_ms: per('infer'), pickWorld_ms: per('pickWorld'), pickWorld_calls: cnt('pickWorld'), isVisible_calls: cnt('isVisible'), edgesNear_ms: per('edgesNear'),
            worldSnap_ms: per('worldSnap'), pickFace_ms: per('q.pickFace'), pickFace_calls: cnt('q.pickFace') };
    };
})();
