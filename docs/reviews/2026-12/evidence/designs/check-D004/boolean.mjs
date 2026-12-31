// D004 check: is a Boolean, a curved face, an inset and an erase taken back and redone byte-equal, on loaded models?
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const text = (m) => JSON.stringify(K.saveModel(m).mesh);
const loaded = (m) => K.loadModel(JSON.parse(JSON.stringify(K.saveModel(m))), { tolerances: 'keep' }).model;
const vol = (m) => +(K.query(m).massProperties()?.volume ?? 0).toFixed(6);
const top = (m) => { const q = K.query(m); return q.faceIds().find((id) => q.face(id)?.flat && q.face(id).normal?.[2] > 0.9); };
const box = async (x, y, z, s) => { const m = new K.Model(); const r = await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[x, y, z], [x + s, y, z], [x + s, y + s, z], [x, y + s, z]] }, height: s }); if (!r.ok) throw new Error(r.error.code); return loaded(m); };
const cyl = async (x, y, r0, h) => { const m = new K.Model(); const r = await K.draw.circle(m, { center: [x, y, -1], radius: r0, normal: [0, 0, 1] }); if (!r.ok) throw new Error(r.error.code); const f = K.query(m).faceIds()[0]; const p = await K.offset(m, { mode: 'push', faceIds: [f], distance: h }); if (!p.ok) throw new Error(p.error.code); return loaded(m); };
for (const [name, other] of [['box', () => box(1, 1, 1, 2)], ['cylinder', () => cyl(1, 1, 0.4, 6)]])
  for (const verb of ['unite', 'subtract', 'intersect']) {
    const a = await box(0, 0, 0, 2), b = await box(10, 0, 0, 2), o = await other();
    const ta = text(a), tb = text(b);
    // a transaction: push on B, Boolean on A, push on A's top, then a refused push on B
    const r1 = await K.offset(b, { mode: 'push', faceIds: [top(b)], distance: 0.5 });
    const r2 = await K[verb](a, { other: o });
    const mid = text(a);
    const r3 = await K.offset(a, { mode: 'inset', faceIds: [top(a)], distance: 0.1 });
    const end = text(a);
    const r4 = await K.offset(b, { mode: 'push', faceIds: ['no-such-face'], distance: 1 });
    const u3 = r3.ok ? K.undo(a) : 'n/a', u2 = r2.ok ? K.undo(a) : 'n/a', u1 = K.undo(b);
    const backA = text(a) === ta, backB = text(b) === tb;
    const re2 = r2.ok && K.redo(a), eqMid = text(a) === mid; const re3 = r3.ok && K.redo(a), eqEnd = text(a) === end;
    console.log(name.padEnd(9), verb.padEnd(10), `ok ${r1.ok} ${r2.ok}${r2.ok ? '' : ' ' + r2.error.code} ${r3.ok}${r3.ok ? '' : ' ' + r3.error.code} refused ${r4.error?.code} | undo ${u3} ${u2} ${u1} | A back ${backA} B back ${backB} | redo ${re2} equal ${eqMid}, ${re3} equal ${eqEnd} | vol ${vol(a)}`);
  }
