import { open } from './lib.mjs';
const t0 = Date.now();
const s = await open({ query: '?sample', instrument: true });
console.log('ready in ms (wall, incl. browser launch)', Date.now() - t0);
const r = await s.page.evaluate(() => ({
    marks: performance.getEntriesByType('mark').map((m) => [m.name, +m.startTime.toFixed(1)]),
    T: __perf.snapshot(), renders: __perf.renders.slice(0, 6), stats: plumbline.stats(),
    info: { mem: __perf.renderer.info.memory, render: __perf.renderer.info.render, programs: __perf.renderer.info.programs.length },
    drawFrozen: Object.isFrozen(plumbline.K.draw), dpr: devicePixelRatio,
    heap: performance.memory && { used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize },
    gl: (() => { const gl = __perf.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })(),
    ua: navigator.userAgent, hc: navigator.hardwareConcurrency,
}));
console.log(JSON.stringify(r, null, 1));
console.log('errors', s.errors, 'warnings', s.warnings);
await s.close();
