// Init script for measuring the app AS COMMITTED (no header/footer). Injected by CDP before any page
// script runs (not subject to the page CSP). It observes; it does not change application logic.
(() => {
    let v;
    Object.defineProperty(window, 'plumbline', {
        configurable: true, enumerable: true,
        get() { return v; },
        set(x) { v = x; performance.mark('pristine:plumbline-set'); queueMicrotask(() => { x.ready.then(() => performance.mark('pristine:ready'), () => {}); }); },
    });
    const R = window.__raf = { requested: 0, ran: 0, log: [], stacks: [], keepStacks: false };
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
        R.requested++;
        if (R.keepStacks && R.stacks.length < 40) R.stacks.push(new Error().stack.split('\n').slice(2, 7).join(' | '));
        return raf((t) => { const t0 = performance.now(); cb(t); const t1 = performance.now(); R.ran++; if (R.log.length < 400) R.log.push([t0, t1, window.__gl.draws]); });
    };
    const G = window.__gl = { draws: 0 };
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
        if (!C) continue;
        for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) {
            const f = C.prototype[name]; if (!f) continue;
            C.prototype[name] = function (...a) { G.draws++; return f.apply(this, a); };
        }
    }
})();
