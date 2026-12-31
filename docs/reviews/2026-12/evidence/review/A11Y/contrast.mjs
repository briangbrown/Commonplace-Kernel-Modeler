import fs from 'node:fs';
const html = fs.readFileSync(process.env.PLUMBLINE + '/index.html', 'utf8');
const vars = (b) => Object.fromEntries([...b.matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,6})/g)].map((m) => [m[1], m[2].length === 4 ? '#' + [...m[2].slice(1)].map((c) => c + c).join('') : m[2]]));
const light = vars(html.match(/:root \{([\s\S]*?)\}/)[1]), dark = vars(html.match(/:root\[data-theme="dark"\] \{([\s\S]*?)\}/)[1]);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, gam = (c) => c <= .0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - .055;
const Y = (h) => { const [r, g, b] = rgb(h).map(lin); return .2126 * r + .7152 * g + .0722 * b; };
const cr = (a, b) => { const [x, y] = [Y(a), Y(b)].sort((p, q) => q - p); return ((x + .05) / (y + .05)).toFixed(2); };
const over = (f, a, b) => { const F = rgb(f), B = rgb(b); return '#' + F.map((v, i) => Math.round((v * a + B[i] * (1 - a)) * 255).toString(16).padStart(2, '0')).join(''); };
const pairs = [['ink', 'panel', 'body text', 4.5], ['ink', 'bg', 'typing box', 4.5], ['ink', 'panel-2', 'inputs', 4.5], ['ink', 'hover', 'hovered', 4.5], ['ink', 'active', 'active tool/row', 4.5], ['ink-2', 'panel', 'hints, labels, headings, kbd', 4.5], ['ink-2', 'active', 'kbd on active tool', 4.5], ['ink-2', 'hover', 'kbd hovered', 4.5], ['danger', 'panel', 'errors', 4.5], ['accent', 'panel', 'icon accent, on border', 3], ['accent', 'active', 'icon accent on active', 3], ['line', 'panel', 'input borders', 3], ['line', 'panel-2', 'input border inside', 3], ['active', 'panel', 'active fill vs panel', 3], ['hover', 'panel', 'hover fill', 3]];
console.log('pair | light | dark | need'); for (const [a, b, u, n] of pairs) console.log(`${a}/${b} (${u}) | ${cr(light[a], light[b])} | ${cr(dark[a], dark[b])} | ${n}`);
console.log('disabled .4: ', cr(over(light.ink, .4, light.panel), light.panel), cr(over(dark.ink, .4, dark.panel), dark.panel));
const vp = { sky: '#e8ecef', ground: '#dcdfd6', white: '#ffffff', back: '#8fa2bc' };
const marks = { red: '#d92d20', green: '#2e9e44', blue: '#2b6fdb', endpoint: '#22a046', midpoint: '#12b5cb', center: '#b832d6', edge: '#e11d48', face: '#2563eb', origin: '#e0a800', selEdge: '#1d5bea', modelEdge: '#1c1c21', grip: '#2e9e44', gripHot: '#d92d20' };
console.log('mark | ' + Object.keys(vp).join(' | ')); for (const [k, v] of Object.entries(marks)) console.log(k + ' | ' + Object.values(vp).map((b) => cr(v, b)).join(' | '));
const lb = (h) => over(h, .4, '#e8ecef'); for (const k of ['red', 'green', 'blue']) console.log('negative half ' + k + ' (approx, sRGB mix) ' + cr(lb(marks[k]), vp.ground));
console.log('sel face .34 on white', over('#2f6fed', .34, '#ffffff'), cr(over('#2f6fed', .34, '#ffffff'), '#ffffff'), 'hover .22', cr(over('#e8813a', .22, '#ffffff'), '#ffffff'), 'sel vs back base', cr(over('#2f6fed', .34, '#8fa2bc'), '#8fa2bc'));
// CVD: Machado, Oliveira and Fernandes 2009, severity 1.0, applied in linear RGB; CIE76 and CIEDE-free Lab distance
const M = { protan: [[.152286, 1.052583, -.204868], [.114503, .786281, .099216], [-.003882, -.048116, 1.051998]], deutan: [[.367322, .860646, -.227968], [.280085, .672501, .047413], [-.011820, .042940, .968881]], tritan: [[1.255528, -.076749, -.178779], [-.078411, .930809, .147602], [.004733, .691367, .303900]] };
const sim = (h, m) => { const l = rgb(h).map(lin); return m.map((r) => Math.min(1, Math.max(0, r[0] * l[0] + r[1] * l[1] + r[2] * l[2]))); };
const lab = (l) => { const X = (.4124 * l[0] + .3576 * l[1] + .1805 * l[2]) / .95047, Yy = .2126 * l[0] + .7152 * l[1] + .0722 * l[2], Z = (.0193 * l[0] + .1192 * l[1] + .9505 * l[2]) / 1.08883; const f = (t) => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; return [116 * f(Yy) - 16, 500 * (f(X) - f(Yy)), 200 * (f(Yy) - f(Z))]; };
const dE = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])).toFixed(1); const toHex = (l) => '#' + l.map((c) => Math.round(gam(c) * 255).toString(16).padStart(2, '0')).join('');
const Id = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
for (const [n, m] of [['normal', Id], ...Object.entries(M)]) { const S = (k) => sim(marks[k], m); console.log(n, 'red', toHex(S('red')), 'green', toHex(S('green')), 'blue', toHex(S('blue')), 'dE76 R/G', dE(lab(S('red')), lab(S('green'))), 'G/B', dE(lab(S('green')), lab(S('blue'))), 'R/B', dE(lab(S('red')), lab(S('blue'))), 'endpoint/edge', dE(lab(S('endpoint')), lab(S('edge'))), 'face/center', dE(lab(S('face')), lab(S('center'))), 'endpoint/origin', dE(lab(S('endpoint')), lab(S('origin')))); }
