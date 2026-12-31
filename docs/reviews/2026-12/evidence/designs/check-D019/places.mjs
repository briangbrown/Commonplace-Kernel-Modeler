// Where does a label's point on a face land after a sideways move or a shrink, and does an arc's center survive a divide?
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'checkprobe01' });
const must = (r, w) => { if (!r?.ok) throw new Error(`${w}: ${r?.error?.code} ${r?.error?.message}`); return r; };
const q = (m) => K.query(m);
const T = (x, y, z) => ({ elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1] });
async function box(m){ const r = must(await K.draw.rectangle(m, { corners: [[0,0,0],[4,0,0],[4,3,0],[0,3,0]] }), 'rect');
  must(await K.offset(m, { mode:'push', faceIds:[r.created.faces[0]], distance:2 }), 'push'); }
const face = (m, n) => q(m).faceIds().find((id) => { const f = q(m).face(id).normal, a = Array.isArray(f) ? f : [f.x,f.y,f.z]; return a.every((v,i)=>Math.abs(v-n[i])<1e-6); });
const report = (m, id, p, w) => { const pr = q(m).projectToFace(id, p); console.log(w, JSON.stringify(pr?.point), q(m).classifyPointOnFace(id, pr.point)); };
{ const m = new K.Model(); await box(m); const top = face(m,[0,0,1]); report(m, top, [1,1,2], 'before');
  must(await K.transformEntities(m, { entityIds: q(m).faceIds(), matrix: T(10,0,0) }), 'move'); report(m, top, [1,1,2], 'whole box moved 10 sideways'); }
{ const m = new K.Model(); await box(m); const top = face(m,[0,0,1]);
  must(await K.offset(m, { mode:'push', faceIds:[face(m,[1,0,0])], distance:-3 }), 'shrink'); report(m, top, [3,1,2], 'top shortened to 1, point at 3'); }
{ const m = new K.Model(); const r = must(await K.draw.circle(m, { center:[0,0,0], radius:1, normal:[0,0,1] }), 'circle'); const rim = q(m).edgeIds()[0];
  const l = await K.draw.line(m, { points:[[-1,0,0],[1,0,0]] }); console.log('line', l.ok, l.error?.code);
  console.log('arcs', JSON.stringify(q(m).edgeIds().map((id)=>[id===rim, q(m).edgeCurve(id)])));
  console.log('became', JSON.stringify(l.became)?.slice(0,600)); }
{ const m = new K.Model(); await box(m); const top = face(m,[0,0,1]); must(await K.offset(m,{mode:'push',faceIds:[top],distance:1}),'p');
  const l = must(await K.draw.line(m,{points:[[2,0,3],[2,3,3]]}),'l'); console.log('top id kept', !!q(m).face(top), 'faces', q(m).faceIds().length, q(m).face(top)?.area);}
