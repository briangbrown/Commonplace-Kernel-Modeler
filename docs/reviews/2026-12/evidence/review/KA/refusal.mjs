// What a refusal carries beyond its message (code, kind, stops, violations), and what the kernel writes to the console.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const logged = []; for (const k of ['log', 'warn', 'error', 'info', 'debug']) { const orig = console[k]; console[k] = (...a) => { logged.push(`${k}: ${a.join(' ').slice(0, 200)}`); }; console['_' + k] = orig; }
const out = (...a) => console._log(...a);
const show = (label, r) => out(label, r.ok ? `ok notices ${JSON.stringify(r.notices)}` : JSON.stringify(r.error, (k, v) => k === 'cause' ? String(v).slice(0, 80) : v).slice(0, 700));
let m = new K.Model(); await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(0, 0, 4, 4, 0) }, height: 3 });
let q = K.query(m); const top = q.faceIds().find((f) => q.face(f).normal[2] > 0.9);
show('push the top of a 3-high box down 5:', await K.offset(m, { mode: 'push', faceIds: [top], distance: -5 }));
show('push the top down exactly 3:', await K.offset(m, { mode: 'push', faceIds: [top], distance: -3 }, { dryRun: true }));
show('push by 0:', await K.offset(m, { mode: 'push', faceIds: [top], distance: 0 }));
show('inset the top by 3 (more than it allows):', await K.offset(m, { mode: 'inset', faceIds: [top], distance: 3 }));
show('erase an id that is not there:', await K.erase(m, { entityIds: ['nope'] }));
show('draw.circle radius 0:', await K.draw.circle(m, { center: [2, 2, 3], radius: 0, normal: [0, 0, 1] }));
show('draw.line with one point:', await K.draw.line(m, { points: [[0, 0, 0]] }));
show('unite with itself:', await K.unite(m, { other: m }));
const other = new K.Model(); await K.draw.cuboid(other, { base: { kind: 'rectangle', corners: rect(10, 10, 12, 12, 0) }, height: 1 });
show('intersect with a solid that does not overlap:', await K.intersect(m, { other }));
show('subtract a solid that does not overlap:', await K.subtract(m, { other }));
const w = await K.draw.rectangle(m, { corners: rect(1, 1, 2, 2, 3) });
show('push a window on the top down 1 (a pocket):', await K.offset(m, { mode: 'push', faceIds: [w.created.faces[0]], distance: -1 }));
q = K.query(m); const pocket = q.faceIds().find((f) => q.face(f).normal[2] > 0.9 && Math.abs(q.position(q.face(f).outline[0])[2] - 2) < 1e-9);
show('push the pocket floor down 10 (through the bottom and past it):', await K.offset(m, { mode: 'push', faceIds: [pocket], distance: -10 }));
out('after:', JSON.stringify(q.counts()), 'closed', q.bodies().map((b) => b.closed).join(), 'vol', q.massProperties()?.volume);
const plan = K.planTransform(m, { entityIds: [q.faceIds()[0]], matrix: { elements: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } }, { bend: 'fold' });
out('planTransform refusal:', JSON.stringify(plan).slice(0, 300));
out('\nconsole output the kernel itself produced during these calls:', logged.length); for (const l of logged.slice(0, 8)) out('  ', l);
