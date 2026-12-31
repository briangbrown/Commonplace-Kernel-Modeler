// Register rows 6, 7, 9 and KC-4: what unite does with an open sheet or a wire, what a Boolean reports about its engine,
// and whether any export sets an attribute, copies between models, mirrors or cuts a section.
import { K, P, rect, summary } from './k.mjs';
await K.loadKernel();
const res = (r) => ({ ok: r.ok, code: r.error?.code, kind: r.error?.kind, notices: r.notices?.map((n) => n.code), engine: r.value?.engine, faceted: r.value?.faceted });
const box = async (x0, y0, x1, y1) => {
  const m = new K.Model();
  const r = await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(x0, y0, x1, y1) }, height: 4 * 0.3048 });
  if (!r.ok) throw new Error('box: ' + r.error.code);
  return m;
};
const a = await box(0, 0, 4, 4);
console.log('receiver', JSON.stringify(summary(a)));
const sheet = new K.Model(); await K.draw.rectangle(sheet, { corners: rect(1, 1, 3, 3, 2) });
console.log('unite(box, sheet)', JSON.stringify(res(await K.unite(a, { other: sheet }))));
const wire = new K.Model(); await K.draw.line(wire, { points: [P(0, 0, 0), P(1, 1, 1)] });
console.log('unite(box, wire)', JSON.stringify(res(await K.unite(a, { other: wire }))));
console.log('unite(sheet, box)', JSON.stringify(res(await K.unite(sheet, { other: await box(0, 0, 4, 4) }))));
console.log('unite(empty, box)', JSON.stringify(res(await K.unite(new K.Model(), { other: await box(0, 0, 4, 4) }))));
console.log('receiver unchanged', JSON.stringify(summary(a)));
const b = await box(2, 2, 6, 6);
console.log('unite(box, box) exactOnly', JSON.stringify(res(await K.unite(a, { other: b }, { exactOnly: true }))), JSON.stringify(summary(a)));
const c = await box(20, 20, 24, 24);
console.log('intersect(box, far box)', JSON.stringify(res(await K.intersect(a, { other: c }))));
console.log('subtract(box, far box)', JSON.stringify(res(await K.subtract(a, { other: c }))));
console.log('exports matching color|attribute|tag|paint:', JSON.stringify(Object.keys(K).filter((n) => /color|attribut|tag|paint/i.test(n))));
console.log('exports matching copy|duplicate|mirror|reflect|section|slice:', JSON.stringify(Object.keys(K).filter((n) => /copy|duplic|mirror|reflect|section|slice/i.test(n))));
console.log('undo on a new model:', K.undo(new K.Model()), '| redo:', K.redo(new K.Model()));
