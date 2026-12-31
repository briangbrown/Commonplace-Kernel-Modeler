// Prints the scaling series as tables from out/scale-<variant>-<N>.json
import fs from 'node:fs';
const Ns = [10, 50, 200, 1000], Vs = ['root', 'inst', 'defs'];
const R = {};
for (const v of Vs) for (const n of Ns) { try { R[`${v}-${n}`] = JSON.parse(fs.readFileSync(new URL(`./out/scale-${v}-${n}.json`, import.meta.url), 'utf8')); } catch { /* missing */ } }
const mm = (s, d = 1) => s ? `${(+s.min).toFixed(d)} / ${(+s.median).toFixed(d)}` : '-';
const rows = [
    ['kernel build, total ms (K.draw.cuboid x N)', (r) => r.build.kernelBuild_ms.toFixed(0)],
    ['  per verb: mean of first 10 / last 10 ms', (r) => `${r.build.verb_avgFirst10_ms.toFixed(1)} / ${r.build.verb_avgLast10_ms.toFixed(1)}`],
    ['  notices', (r) => JSON.stringify(r.build.notices)],
    ['first syncView ms (tessellate | massProps)', (r) => `${r.build.firstSyncView_ms.toFixed(0)} (${r.build.firstTessellate_ms.toFixed(0)} | ${r.build.firstMassProps_ms.toFixed(0)})`],
    ['parts / placements', (r) => `${r.counts.parts} / ${r.counts.placements}`],
    ['faces stored / placed', (r) => `${r.counts.faces} / ${r.counts.placedFaces}`],
    ['scene objects (meshes, line objects)', (r) => `${r.render.sceneObjects} (${r.render.meshes}, ${r.render.lineObjects})`],
    ['draw calls: renderer.info / GL per frame', (r) => `${r.render.drawCalls} / ${r.render.glDrawCallsPerFrame}`],
    ['triangles per frame', (r) => r.render.triangles],
    ['geometries on GPU / geometry bytes', (r) => `${r.render.geometriesOnGpu} / ${r.render.geometryBytes}`],
    ['render() CPU ms min/med (software GL)', (r) => mm(r.renderTimes_ms)],
    ['tessellate: full frame of edited part ms', (r) => mm(r.tessellate.fullFrame_ms)],
    ['tessellate: unchanged frame ms', (r) => mm(r.tessellate.unchangedFrame_ms)],
    ['model.clone() of edited part ms', (r) => mm(r.tessellate.clone_ms)],
    ['buildGeo from a ready frame ms', (r) => mm(r.tessellate.buildGeoFromFrame_ms)],
    ['PUSH one face: total ms', (r) => mm(r.push.total_ms)],
    ['  kernel verb ms', (r) => mm(r.push.kernelVerb_ms)],
    ['  syncView ms', (r) => mm(r.push.syncView_ms)],
    ['    tessellate ms', (r) => mm(r.push.tessellate_ms)],
    ['    buildGeo ms (calls)', (r) => `${mm(r.push.buildGeo_ms)} (${r.push.buildGeo_calls})`],
    ['    updatePanel ms (massProps)', (r) => `${mm(r.push.updatePanel_ms)} (${mm(r.push.massProps_ms)})`],
    ['    fitShadow ms', (r) => mm(r.push.fitShadow_ms)],
    ['  first push (cold) ms', (r) => r.push.first_total_ms],
    ['UNDO total ms', (r) => mm(r.undo.total_ms)],
    ['  kernel undo ms', (r) => mm(r.undo.txUndo_ms)],
    ['  syncView ms', (r) => mm(r.undo.syncView_ms)],
    ['REDO total ms', (r) => mm(r.redo.total_ms)],
    ['undo step memory: JS heap + ArrayBuffer bytes', (r) => `${r.undoMemory.perStep_jsHeap_bytes} + ${r.undoMemory.perStep_arrayBuffer_bytes}`],
    ['move one instance: total ms', (r) => r.moveInstance ? mm(r.moveInstance.total_ms) : '-'],
    ['  buildGeo calls', (r) => r.moveInstance ? r.moveInstance.buildGeo_calls : '-'],
    ['add box via ops: rectangle ms', (r) => r.marginal?.rectangle ? mm(r.marginal.rectangle.total_ms) : '-'],
    ['add box via ops: push ms', (r) => r.marginal?.push ? mm(r.marginal.push.total_ms) : '-'],
    ['add box via ops: makeGroup ms', (r) => r.marginal?.makeGroup ? mm(r.marginal.makeGroup.total_ms) : '-'],
    ['add box via ops: copy instance ms', (r) => r.marginal?.copy ? mm(r.marginal.copy.total_ms) : '-'],
    ['infer() per call ms', (r) => mm(r.infer.perCall_ms)],
    ['infer() with rubber line ms', (r) => mm(r.infer.withRubberLine_perCall_ms)],
    ['infer() first call after a commit ms', (r) => r.infer.firstAfterCommit_ms],
    ['  of which pickWorld ms (calls)', (r) => `${r.infer.breakdown_perCall.pickWorld_ms.toFixed(2)} (${r.infer.breakdown_perCall.pickWorld_calls.toFixed(1)})`],
    ['  of which edgesNear ms', (r) => r.infer.breakdown_perCall.edgesNear_ms.toFixed(2)],
    ['  of which worldSnap ms', (r) => r.infer.breakdown_perCall.worldSnap_ms.toFixed(2)],
    ['pickWorld per call ms (pass mean)', (r) => mm(r.pick.pickWorld_passMean_ms, 3)],
    ['pickEntity per call ms (pass mean)', (r) => mm(r.pick.pickEntity_passMean_ms, 3)],
    ['real mouse move, Line tool: infer mean / max ms', (r) => `${r.mouseMove.lineTool.infer_mean_ms} / ${r.mouseMove.lineTool.infer_max_ms}`],
    ['real mouse move, Push tool: pick mean / max ms', (r) => `${r.mouseMove.pushTool.pickEntity_mean_ms} / ${r.mouseMove.pushTool.pickEntity_max_ms}`],
    ['serialize() ms', (r) => mm(r.save.serialize_ms)],
    ['JSON.stringify ms', (r) => mm(r.save.stringify_ms)],
    ['autosaveNow() ms', (r) => mm(r.save.autosaveNow_ms)],
    ['JSON chars', (r) => r.save.json_chars],
    ['JSON gzip-6 / brotli-11 bytes', (r) => `${r.save.json_gzip_bytes} / ${r.save.json_brotli_bytes}`],
    ['autosave fits localStorage', (r) => `${r.save.autosaveFits} (warnings ${r.save.warnings})`],
    ['openText() total ms', (r) => mm(r.open.total_ms)],
    ['  JSON.parse ms (once)', (r) => mm(r.open.jsonParse_ms)],
    ['  deserializeDoc ms', (r) => mm(r.open.deserializeDoc_ms)],
    ['  syncView ms', (r) => mm(r.open.syncView_ms)],
    ['reload from autosave: ready ms', (r) => mm(r.reload.ready_ms, 0)],
    ['  status after reload', (r) => JSON.stringify(r.reload.status)],
    ['JS heap used MB: empty / built / after opens', (r) => `${(r.heap_empty.jsHeapUsed / 1e6).toFixed(1)} / ${(r.heap_built.jsHeapUsed / 1e6).toFixed(1)} / ${(r.heap_afterOpens.jsHeapUsed / 1e6).toFixed(1)}`],
    ['ArrayBuffer MB: empty / built / after opens', (r) => `${(r.heap_empty.arrayBuffers / 1e6).toFixed(2)} / ${(r.heap_built.arrayBuffers / 1e6).toFixed(2)} / ${(r.heap_afterOpens.arrayBuffers / 1e6).toFixed(2)}`],
    ['renderer RSS MB: empty / built / after opens', (r) => `${(r.rss_empty / 1e6).toFixed(0)} / ${(r.rss_built / 1e6).toFixed(0)} / ${(r.rss_afterOpens / 1e6).toFixed(0)}`],
    ['geometries on GPU after 3 opens', (r) => r.render_afterOpens.geometriesOnGpu],
    ['load average during run (min-max)', (r) => { const l = Object.values(r.load).map((x) => Array.isArray(x) ? x[0] : x); return `${Math.min(...l).toFixed(1)}-${Math.max(...l).toFixed(1)}`; }],
    ['failed', (r) => r.failed ? r.failed.slice(0, 60) : ''],
];
for (const v of Vs) {
    console.log(`\n##### ${v}`);
    console.log(['metric'.padEnd(48), ...Ns.map((n) => String(n).padStart(22))].join(' | '));
    for (const [name, f] of rows) {
        const cells = Ns.map((n) => { const r = R[`${v}-${n}`]; if (!r) return 'missing'; try { return String(f(r)); } catch (e) { return 'n/a'; } });
        console.log([name.padEnd(48), ...cells.map((c) => c.padStart(22))].join(' | '));
    }
}
