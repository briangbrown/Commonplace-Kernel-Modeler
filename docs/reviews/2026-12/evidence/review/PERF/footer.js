
/* ───────── PERF footer (measurement only, not part of the application) ─────────
   Appended to app.js when it is served for measurement. It runs at the end of module
   evaluation, after start() has been called and is waiting on K.loadKernel().
   It (1) records marks, (2) exposes module internals on window.__perf and
   (3) wraps coarse functions with timers. It changes no application logic. */
performance.mark('perf:app-eval-end');
{
    const T = {};
    const rec = (name, d) => { const r = (T[name] ??= { n: 0, ms: 0, max: 0 }); r.n++; r.ms += d; if (d > r.max) r.max = d; };
    const wrap = (name, fn) => {
        const w = function (...a) { const t = performance.now(); try { return fn.apply(this, a); } finally { rec(name, performance.now() - t); } };
        Object.assign(w, fn); return w;
    };
    const wrapAsync = (name, fn) => {
        const w = async function (...a) { const t = performance.now(); try { return await fn.apply(this, a); } finally { rec(name, performance.now() - t); } };
        Object.assign(w, fn); return w;
    };
    const P = window.__perf = {
        T, reset() { for (const k of Object.keys(T)) delete T[k]; }, snapshot() { return JSON.parse(JSON.stringify(T)); },
        renderer, scene, camera, placements, mats, previewPl, cam, doc, history, state, selection, Part, Tx,
        renders: [],            // [start, end] of the first renderer.render calls, ms since navigation start
        kernelPatched: false,
        orig: { syncView, buildGeo, pickWorld, infer, isVisible, edgesNear, worldSnap, localSnap, updatePanel, fitShadow, serializeDoc, deserializeDoc, pickEntity },
    };

    // Kernel prototypes can only be reached through an instance, and only after the kernel loaded.
    const patchKernel = () => {
        if (P.kernelPatched) return; P.kernelPatched = true;
        const m = new K.Model();
        const tp = Object.getPrototypeOf(K.tessellate(m));
        tp.frame = wrap('K.tessellate.frame', tp.frame);
        const qp = Object.getPrototypeOf(K.query(m));
        for (const name of ['pickFace', 'massProperties', 'bodies', 'counts', 'bodyOf', 'vertexIds', 'faceIds', 'edgeIds'])
            if (typeof qp[name] === 'function') qp[name] = wrap('q.' + name, qp[name]);
    };

    // Cold-start phases. The first of these to run marks the moment K.loadKernel() resolved in start().
    let first = true;
    const kernelLoadedOnce = () => { if (first) { first = false; performance.mark('perf:kernel-loaded'); patchKernel(); } };
    {
        const f = buildSample;
        buildSample = async function () { kernelLoadedOnce(); performance.mark('perf:buildSample-start'); try { return await f(); } finally { performance.mark('perf:buildSample-end'); } };
    }
    {
        const f = deserializeDoc;
        deserializeDoc = function (d) { kernelLoadedOnce(); const t = performance.now(); try { return f(d); } finally { rec('deserializeDoc', performance.now() - t); } };
    }
    {
        const f = wrap('syncView', syncView); let n = 0;
        syncView = function () { kernelLoadedOnce(); const k = n++; if (k === 0) performance.mark('perf:syncView1-start'); try { return f(); } finally { if (k === 0) performance.mark('perf:syncView1-end'); } };
    }

    buildGeo = wrap('buildGeo', buildGeo);
    localSnap = wrap('localSnap', localSnap);
    worldSnap = wrap('worldSnap', worldSnap);
    updateSelectionOverlay = wrap('updateSelectionOverlay', updateSelectionOverlay);
    fitShadow = wrap('fitShadow', fitShadow);
    updatePanel = wrap('updatePanel', updatePanel);
    clearPreview = wrap('clearPreview', clearPreview);
    showPreviewFrame = wrap('showPreviewFrame', showPreviewFrame);
    pickWorld = wrap('pickWorld', pickWorld);
    isVisible = wrap('isVisible', isVisible);
    edgesNear = wrap('edgesNear', edgesNear);
    infer = wrap('infer', infer);
    pickEntity = wrap('pickEntity', pickEntity);
    autosaveNow = wrap('autosaveNow', autosaveNow);
    serializeDoc = wrap('serializeDoc', serializeDoc);
    setOverlay = wrap('setOverlay', setOverlay);
    isolate = wrapAsync('isolate', isolate);
    groupFrom = wrapAsync('groupFrom', groupFrom);
    bake = wrapAsync('bake', bake);
    followMeSolid = wrapAsync('followMeSolid', followMeSolid);
    Tx.prototype.k = wrapAsync('Tx.k (kernel verb)', Tx.prototype.k);
    Tx.prototype.followColors = wrap('Tx.followColors', Tx.prototype.followColors);
    Tx.prototype.undo = wrap('Tx.undo', Tx.prototype.undo);
    Tx.prototype.redo = wrap('Tx.redo', Tx.prototype.redo);
    {
        const f = renderer.render.bind(renderer);
        renderer.render = function (s, c) {
            const t = performance.now();
            try { return f(s, c); } finally { const e = performance.now(); rec('renderer.render', e - t); if (P.renders.length < 40) P.renders.push([t, e, renderer.info.render.calls, renderer.info.render.triangles]); }
        };
    }
    Object.assign(P, {
        get syncView() { return syncView; }, get buildGeo() { return buildGeo; }, get pickWorld() { return pickWorld; },
        get infer() { return infer; }, get pickEntity() { return pickEntity; }, get updatePanel() { return updatePanel; },
        get serializeDoc() { return serializeDoc; }, get deserializeDoc() { return deserializeDoc; }, get autosaveNow() { return autosaveNow; },
        get isVisible() { return isVisible; }, get edgesNear() { return edgesNear; }, get worldSnap() { return worldSnap; },
        rayAt, project, applyCamera, zoomFit, replaceNow, newModel, requestRender, ctx, ctxPlacement, enqueue, requestPreview, transact,
        get buildSample() { return buildSample; }, get clearPreview() { return clearPreview; }, get showPreviewFrame() { return showPreviewFrame; },
        get localSnap() { return localSnap; }, get fitShadow() { return fitShadow; }, get updateSelectionOverlay() { return updateSelectionOverlay; },
        setAutosave(on) { autosaveOn = on; if (!on) { clearTimeout(autosaveTimer); autosaveTimer = 0; } },
        autosaveState() { return { autosaveOn, pending: !!autosaveTimer }; },
        tools, activeTool, AUTOSAVE_KEY, FT,
    });
    window.plumbline.ready.then(() => performance.mark('perf:ready'), () => {});
}
