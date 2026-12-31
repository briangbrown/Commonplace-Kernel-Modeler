// Does sweep keep the profile's roll about the path when the path starts at the profile's mean point
// (the configuration Plumbline's Follow Me sets up, app.js:708-713)? An L-shaped profile shows any roll.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const { Matrix4, Vector3 } = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/math.js');
await K.loadKernel();
const r3 = (a) => a.map((v) => Math.round(v * 1000) / 1000);
// L profile in local (u, v): asymmetric, so a roll or a mirror changes its bounds.
const L = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 2], [0, 2]];
async function run(label, origin, u, v, len, extra = {}) {
    const U = new Vector3(...u).normalize(), V = new Vector3(...v).normalize(), N = new Vector3().crossVectors(U, V).normalize();
    const pts = L.map(([a, b]) => new Vector3(...origin).addScaledVector(U, a).addScaledVector(V, b));
    const mean = pts.reduce((s, p) => s.add(p), new Vector3()).multiplyScalar(1 / pts.length);
    const m = new K.Model();
    const p = await K.draw.line(m, { points: pts.map((q) => [q.x, q.y, q.z]), closed: true });
    if (!p.ok || !p.created.faces.length) { console.log(label, 'profile failed', p.error?.message); return; }
    const start = extra.start ? new Vector3(...extra.start) : mean.clone();
    if (extra.slide) { const t = start.clone().sub(mean); await K.move(m, { matrix: { elements: new Matrix4().makeTranslation(t.x, t.y, t.z).elements } }); }
    const end = start.clone().addScaledVector(N, len);
    const line = await K.draw.line(m, { points: [[start.x, start.y, start.z], [end.x, end.y, end.z]] });
    const s = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: line.value.halfEdgeIds });
    if (!s.ok) { console.log(label, 'REFUSED', s.error.code, s.error.message); return; }
    const got = K.query(m).bounds();
    // expected: the profile extruded where it stands (after the slide, if any)
    const shift = extra.slide ? start.clone().sub(mean) : new Vector3();
    const all = []; for (const q of pts) { all.push(q.clone().add(shift)); all.push(q.clone().add(shift).addScaledVector(N, len)); }
    const min = [0, 1, 2].map((i) => Math.min(...all.map((q) => q.getComponent(i)))), max = [0, 1, 2].map((i) => Math.max(...all.map((q) => q.getComponent(i))));
    const same = r3(got.min).every((x, i) => Math.abs(x - min[i]) < 1e-6) && r3(got.max).every((x, i) => Math.abs(x - max[i]) < 1e-6);
    console.log(`${label}: ${same ? 'STAYS where drawn' : 'MOVED/ROLLED'} | got ${JSON.stringify(r3(got.min))}..${JSON.stringify(r3(got.max))} expected ${JSON.stringify(r3(min))}..${JSON.stringify(r3(max))} vol ${K.query(m).massProperties()?.volume?.toFixed(3)}`);
}
// Path starts at the profile's mean (what the app arranges), several orientations.
await run('XZ profile, path +Y, start at mean', [0, 0, 0], [1, 0, 0], [0, 0, 1], 10);
await run('XZ profile, path -Y, start at mean', [0, 0, 0], [0, 0, 1], [1, 0, 0], 10);
await run('YZ profile, path +X, start at mean', [0, 0, 0], [0, 1, 0], [0, 0, 1], 10);
await run('XY profile, path +Z (vertical), start at mean', [0, 0, 0], [1, 0, 0], [0, 1, 0], 10);
await run('XY profile, path -Z (vertical), start at mean', [0, 0, 0], [0, 1, 0], [1, 0, 0], 10);
await run('slanted profile, start at mean', [2, 1, 0], [1, 1, 0], [0, 0, 1], 10);
await run('tilted profile (path rises 30deg), start at mean', [0, 0, 0], [1, 0, 0], [0, Math.sin(Math.PI / 6), Math.cos(Math.PI / 6)], 10);
await run('XZ profile far from origin, start at mean', [50, 20, 7], [1, 0, 0], [0, 0, 1], 10);
// Path NOT at the mean (what happens without workaround 2).
await run('XZ profile, path starts at profile corner (no workaround)', [0, 0, 0], [1, 0, 0], [0, 0, 1], 10, { start: [0, 0, 0] });
await run('XZ profile, path starts away from the profile (no workaround)', [5, 0, 3], [1, 0, 0], [0, 0, 1], 10, { start: [0, 0, 0] });
