// The kernel's MCP server, embedded in a worker of the page: messages in, responses out, no transport.
import { createServer, Scene, loadKernel } from '/__probe/kernel-mcp.bundle.min.js';
await loadKernel();
const scene = new Scene();
const exported = [];
const session = {
    scene, path: 'scene.json', editable: true,
    save: async () => {},
    writeExport: async (asked, suffix, data) => { exported.push({ asked, suffix, bytes: data.length }); return asked || `scene.${suffix}`; },
    // The PNG is made by the browser: the raster drawn on an OffscreenCanvas.
    encodePng: async ({ rgb, width, height }) => {
        const c = new OffscreenCanvas(width, height), g = c.getContext('2d'), img = g.createImageData(width, height);
        for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) { img.data[j] = rgb[i]; img.data[j + 1] = rgb[i + 1]; img.data[j + 2] = rgb[i + 2]; img.data[j + 3] = 255; }
        g.putImageData(img, 0, 0);
        return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
    },
};
const server = createServer(session);
onmessage = async (e) => { const t = performance.now(); const res = await server.handle(e.data); postMessage({ res, ms: +(performance.now() - t).toFixed(1) }); };
postMessage({ ready: true });
