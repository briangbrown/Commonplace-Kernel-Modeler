// First-hand look at the published kernel MCP server (0.2.0): what it lists and what it answers.
//   node try-mcp.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const bin = path.join(here, 'node_modules/@commonplace-technologies/kernel-mcp/bin.js');
const dir = path.join(here, 'scene');
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
const sceneFile = path.join(dir, 'scene.json');

function start(args) {
    const child = spawn(process.execPath, [bin, ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
    let buf = '', err = '';
    const waiting = new Map(), notes = [];
    child.stdout.on('data', (d) => {
        buf += d;
        for (let i; (i = buf.indexOf('\n')) >= 0;) {
            const line = buf.slice(0, i); buf = buf.slice(i + 1);
            if (!line.trim()) continue;
            const m = JSON.parse(line);
            if (m.id !== undefined && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } else notes.push(m);
        }
    });
    child.stderr.on('data', (d) => { err += d; });
    let id = 0;
    const call = (method, params) => new Promise((res) => { const n = ++id; waiting.set(n, res); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); });
    const tool = async (name, args = {}) => { const t = performance.now(); const r = await call('tools/call', { name, arguments: args }); return { ms: +(performance.now() - t).toFixed(1), ...r.result, rpcError: r.error }; };
    const exit = () => new Promise((res) => { child.on('exit', (code) => res({ code, err })); child.stdin.end(); });
    return { call, tool, exit, notes, stderr: () => err, child };
}

const out = {};
const t0 = performance.now();
const s = start([sceneFile]);
const init = await s.call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'probe', version: '0' } });
out.startMs = +(performance.now() - t0).toFixed(0);
out.initialize = { protocolVersion: init.result.protocolVersion, serverInfo: init.result.serverInfo, capabilities: init.result.capabilities, instructionsChars: init.result.instructions.length };
const list = await s.call('tools/list', {});
const tools = list.result.tools;
out.tools = { count: tools.length, listBytes: JSON.stringify(tools).length, readOnly: tools.filter((t) => t.annotations.readOnlyHint).map((t) => t.name), destructive: tools.filter((t) => t.annotations.destructiveHint).map((t) => t.name),
    withDryRun: tools.filter((t) => t.inputSchema.properties?.dryRun).length, names: tools.map((t) => t.name) };
out.resources = (await s.call('resources/list', {})).result.resources.map((r) => r.uri);
out.prompts = (await s.call('prompts/list', {})).result.prompts.map((p) => p.name);

const box = await s.tool('make_box', { model: 'walls', corner: [0, 0, 0], size: [4, 3, 2.5] });
out.make_box = { ms: box.ms, text: box.content[0].text.slice(0, 60), keys: Object.keys(box.structuredContent), createdFaces: box.structuredContent.created.faces.length, firstFace: box.structuredContent.faces[0] };
const top = await s.tool('list_faces', { model: 'walls', facing: [0, 0, 1] });
out.list_faces_up = { ms: top.ms, total: top.structuredContent.total, face: top.structuredContent.faces[0] };
const topId = top.structuredContent.faces[0].id;
const dry = await s.tool('offset', { model: 'walls', mode: 'push', faceIds: [topId], distance: 1, dryRun: true });
out.dryRun = { ms: dry.ms, structured: dry.structuredContent };
const refused = await s.tool('offset', { model: 'walls', mode: 'push', faceIds: ['nope'], distance: 1 });
out.refusal = { isError: refused.isError, text: refused.content[0].text, structured: refused.structuredContent };
const bad = await s.tool('make_box', { model: 'walls', corner: [0, 0], size: [1, 1, 1] });
out.badInput = { isError: bad.isError, structured: bad.structuredContent };
const summary = await s.tool('scene_summary');
out.scene_summary = { ms: summary.ms, structured: summary.structuredContent };
const measure = await s.tool('measure', { model: 'walls' });
out.measure = { ms: measure.ms, structured: measure.structuredContent };
const view = await s.tool('view', { view: 'iso', size: 640 });
const png = Buffer.from(view.content[0].data, 'base64');
fs.writeFileSync(path.join(here, 'view-iso.png'), png);
out.view = { ms: view.ms, contentTypes: view.content.map((c) => c.type), mime: view.content[0].mimeType, pngBytes: png.length, base64Chars: view.content[0].data.length, legend: view.content[1].text, hasStructured: !!view.structuredContent };
await s.tool('make_cylinder', { model: 'cutter', center: [2, 1.5, 0], radius: 0.5, height: 3 });
const sub = await s.tool('subtract', { model: 'walls', other: 'cutter' });
out.subtract = { ms: sub.ms, isError: !!sub.isError, text: sub.content[0].text.slice(0, 80), became: !!sub.structuredContent?.became };
const undo = await s.tool('undo');
out.undo = undo.structuredContent;
const save = await s.tool('save');
out.save = { text: save.content[0].text.replace(here, '.'), fileKeys: Object.keys(JSON.parse(fs.readFileSync(sceneFile, 'utf8'))), models: JSON.parse(fs.readFileSync(sceneFile, 'utf8')).models.map((m) => m.name) };
const exp = await s.tool('export_scene', { format: 'step' });
out.export = { text: exp.content[0].text.replace(here, '.'), outside: (await s.tool('export_scene', { format: 'stl', path: '../escape.stl' })).content[0].text.replaceAll(here, '.').slice(0, 170) };
out.exit = await s.exit();
out.exit.err = out.exit.err.replaceAll(here, '.');

// A Plumbline document given to the kernel's server.
const plumb = path.join(dir, 'plumb.json');
fs.writeFileSync(plumb, JSON.stringify({ app: 'plumbline', version: 1, units: 'ftin', root: { mesh: JSON.parse(fs.readFileSync(sceneFile, 'utf8')).models[0].mesh, colors: [] }, defs: [], insts: [] }));
const p = start([plumb]);
const pe = await new Promise((res) => p.child.on('exit', (code) => res({ code, err: p.stderr().replaceAll(here, '.') })));
out.plumblineFile = pe;

// Read-only mode and id enums.
const ro = start([sceneFile, '--read-only']);
await ro.call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'probe', version: '0' } });
out.readOnlyTools = (await ro.call('tools/list', {})).result.tools.map((t) => t.name);
await ro.exit();
console.log(JSON.stringify(out, null, 1).replaceAll(here, '.'));   // paths are shown relative to this folder
