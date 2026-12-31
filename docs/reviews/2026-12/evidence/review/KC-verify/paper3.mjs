const B=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
const K=await import(B+'index.js'); await K.loadKernel(); const {Matrix4}=await import(B+'math.js');
async function cyl(c,n,r,h){ const m=new K.Model(); const x=await K.draw.circle(m,{center:c,radius:r,normal:n}); const p=await K.offset(m,{mode:'push',faceIds:[x.created.faces[0]],distance:h}); if(!p.ok) throw Error(p.error.message); return m; }
const rep=(l,r,m)=>{ const q=K.query(m); console.log(l,r.ok?'ok':'refused '+r.error.code,JSON.stringify(r.value&&{engine:r.value.engine,faceted:r.value.faceted}),(r.notices||[]).map(n=>n.code).join(),'vol',q.massProperties()?.volume, 'pieces',JSON.stringify(K.unfold(m,q.faceIds()).islands.flatMap(i=>i.pieces).filter(p=>!p.exact).length),'non-exact'); };
for (const r2 of [0.5,1,0.999999]) for (const op of ['subtract','unite','intersect']) { const a=await cyl([0,0,0],[0,0,1],1,4), b=await cyl([-3,0,2],[1,0,0],r2,6); rep(op+' crossing cylinders r '+r2, await K[op](a,{other:b}),a); }
const a=await cyl([0,0,0],[0,0,1],1,3), q=K.query(a); const top=q.faceIds().find(f=>q.face(f).flat&&Math.abs(q.edgePointAt(q.face(f).edgeIds[0],.3)[2]-3)<1e-6);
const c=Math.cos(.3),s=Math.sin(.3); const M=new Matrix4().set(1,0,0,0, 0,c,-s,3*s, 0,s,c,3-3*c, 0,0,0,1);
rep('tilt cap',await K.transformEntities(a,{entityIds:[top],matrix:M},{bend:'fold'}),a);
