const B=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
const K=await import(B+'index.js'); await K.loadKernel(); const {Matrix4}=await import(B+'math.js');
const ok=(l,r)=>{ console.log(l, r.ok?'ok':'refused '+r.error.code+': '+r.error.message, (r.notices||[]).map(n=>n.code).join(',')); return r; };
async function cyl(){ const m=new K.Model(); const c=await K.draw.circle(m,{center:[0,0,0],radius:1,normal:[0,0,1]}); await K.offset(m,{mode:'push',faceIds:[c.created.faces[0]],distance:3}); return m; }
const T=(sx,sy,sz)=>new Matrix4().makeTranslation(0,0,3).multiply(new Matrix4().makeScale(sx,sy,sz)).multiply(new Matrix4().makeTranslation(0,0,-3));
const R=new Matrix4().makeTranslation(0,0,3).multiply(new Matrix4().makeRotationX(0.3)).multiply(new Matrix4().makeTranslation(0,0,-3));
for (const [n,M] of [['scale cap 0.5',T(.5,.5,1)],['stretch cap x2',T(2,1,1)],['slide cap',new Matrix4().makeTranslation(1,0,0)],['tilt cap',R]]) {
  const m=await cyl(), q=K.query(m); const top=q.faceIds().find(f=>q.face(f).flat && q.tangentPlane? (()=>{const e=q.face(f).edgeIds[0]; return q.face(f).flat && Math.abs(q.edgePointAt(e,.3)[2]-3)<1e-6})():false);
  const r=ok(n,await K.transformEntities(m,{entityIds:[top],matrix:M},{bend:'fold'})); if(!r.ok) continue;
  for (const f of q.faceIds()) { if(q.face(f).flat) continue; const d=q.develop(f,{exactOnly:true}); console.log('  wall develop exactOnly', d?.ok, d?.error?.code||d?.code||'');
    const u=K.unfold(m,[f]); console.log('  unfold', JSON.stringify(u.islands.flatMap(i=>i.pieces).map(p=>({exact:p.exact,method:p.method,strain:p.strain}))), 'refused',u.refused.map(x=>x.code).join()); }
  const p=K.paperModel(m,q.faceIds(),{paper:{size:'A3',orientation:'landscape'}}); console.log('  paperModel keys',Object.keys(p).join(), 'pages',p.pages.length,'refused',JSON.stringify(p.refused||null)?.slice(0,200),'notices',JSON.stringify(p.notices||p.warnings||null)?.slice(0,300));
  const pdf=K.paperPdf(p,'t'); const s=typeof pdf==='string'?pdf:Buffer.from(pdf).toString('latin1'); console.log('  pdf text', [...s.matchAll(/\(((?:[^()\\]|\\.)*)\)\s*Tj/g)].map(x=>x[1]).join(' | ').slice(0,400));
}
