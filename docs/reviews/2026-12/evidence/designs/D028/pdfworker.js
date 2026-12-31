import * as W from './pdfpkg/package/build/pdf.worker.mjs';
globalThis.pdfjsWorker = W;
const { getDocument, version } = await import('./pdfpkg/package/build/pdf.mjs');
class FF { addFilter() { return 'none'; } addHCMFilter() { return 'none'; } addAlphaFilter() { return 'none'; } addLuminosityFilter() { return 'none'; } addKnockoutFilter() { return 'none'; } addHighlightHCMFilter() { return 'none'; } destroy() {} }
class CF { getNoAlphaContext(c) { return c.getContext('2d', { alpha: false }); } create(w, h) { const canvas = new OffscreenCanvas(w, h); return { canvas, context: canvas.getContext('2d') }; } reset(c, w, h) { c.canvas.width = w; c.canvas.height = h; } destroy(c) { c.canvas = null; c.context = null; } }
onmessage = async (e) => { try {
  const { data, longest } = e.data; const t0 = performance.now();
  const doc = await getDocument({ data, disableFontFace: true, useSystemFonts: false, useWasm: false, useWorkerFetch: false, isEvalSupported: false, CanvasFactory: CF, FilterFactory: FF, ownerDocument: undefined, disableWorkerRendering: true, enableXfa: false }).promise;
  const page = await doc.getPage(1); const v1 = page.getViewport({ scale: 1 }); const scale = longest / Math.max(v1.width, v1.height); const vp = page.getViewport({ scale });
  const canvas = new OffscreenCanvas(Math.round(vp.width), Math.round(vp.height)); const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise; const t1 = performance.now();
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data; let dark = 0; for (let i = 0; i < px.length; i += 4) if (px[i] < 128) dark++;
  const t2 = performance.now(); globalThis.done = 1; const png = await canvas.convertToBlob({ type: 'image/png' }); const t3 = performance.now(); 
  postMessage({ ok: true, version, pages: doc.numPages, points: [v1.width, v1.height], size: [canvas.width, canvas.height], darkPixels: dark, renderMs: Math.round(t1 - t0), pngBytes: png.size, pngMs: Math.round(t3 - t2) });
} catch (err) { postMessage({ ok: false, error: String(err && err.stack || err).slice(0, 900) }); } };
postMessage('ready');
