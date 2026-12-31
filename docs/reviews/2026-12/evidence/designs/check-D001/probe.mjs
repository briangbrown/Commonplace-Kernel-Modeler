const K = await import(process.env.PLUMBLINE + '/vendor.js').then(m=>m.K||m).catch(()=>null);
const k = K?.Model ? K : null;
if(!k){console.log('vendor keys',Object.keys(K||{}).slice(0,20));process.exit()}
await k.loadKernel();
const nm=()=>new k.Model({history:new k.MeshHistory({maxStackSize:400})});
const rect=(x,y,a,b)=>[[x,y,0],[a,y,0],[a,b,0],[x,b,0]];
// 1. 60 filled holes erased in one step, then push, undo both
{ const m=nm(); await k.draw.rectangle(m,{corners:rect(0,0,40,40)}); const q=k.query(m);
  for(let i=0;i<60;i++){const x=1+(i%10)*3.5,y=1+Math.floor(i/10)*5; await k.draw.rectangle(m,{corners:rect(x,y,x+1,y+1)});}
  const big=q.faceIds().map(f=>q.face(f)).find(f=>f.holes.length); const id=q.faceIds().find(f=>q.face(f).holes.length);
  const inner=q.faceIds().filter(f=>f!==id); console.log('holes',big.holes.length,'inner',inner.length,q.counts());
  const e=await k.erase(m,{entityIds:inner}); const wires=q.edgeIds().filter(x=>q.edge(x)?.wire).length;
  const p=await k.offset(m,{mode:'push',faceIds:[id],distance:3}); console.log('erase',e.ok,'wires',wires,'push',p.ok,p.error?.message,'closed',q.bodies().map(b=>b.closed),q.massProperties()?.volume);
  console.log('undo',k.undo(m),k.undo(m),q.counts()); }
// 2. re-run ids after a push
{ const m=nm(); const r=await k.draw.rectangle(m,{corners:rect(0,0,4,4)}); const f=r.created.faces[0];
  const a=await k.offset(m,{mode:'push',faceIds:[f],distance:2}); k.undo(m); const b=await k.offset(m,{mode:'push',faceIds:[f],distance:2});
  const sa=new Set([...a.created.faces,...a.created.vertices]); console.log('same ids on re-run',[...b.created.faces,...b.created.vertices].filter(x=>sa.has(x)).length,'of',sa.size,'pushed id',a.value.ids,b.value.ids);}
// 3. divided rectangle, push half -> bodyOf open
{ const m=nm(); await k.draw.rectangle(m,{corners:rect(0,0,10,10)}); await k.draw.line(m,{points:[[5,0,0],[5,10,0]]}); const q=k.query(m);
  const f=q.faceIds()[0]; const p=await k.offset(m,{mode:'push',faceIds:[f],distance:3}); console.log('half push ids',p.value.ids,p.value.ids.map(i=>q.bodyOf(i)?.closed));
  const m2=nm(); const r=await k.draw.rectangle(m2,{corners:rect(0,0,10,10)}); const p2=await k.offset(m2,{mode:'push',faceIds:r.created.faces,distance:3}); const q2=k.query(m2); console.log('lone push',p2.value.ids.map(i=>q2.bodyOf(i)?.closed)); }
// 4. subtract that trims a whole end
{ const box=async(a,b)=>{const m=nm(); const r=await k.draw.rectangle(m,{corners:rect(a[0],a[1],b[0],b[1])}); await k.offset(m,{mode:'push',faceIds:r.created.faces,distance:b[2]}); return m;};
  const a=await box([0,0],[4,4,2]), o=await box([3,-1],[6,5,2]); const o2=await box([3,0],[4,4,2]);
  for(const [n,x] of [['over',o],['flush',o2]]){const c=a.clone(); const r=await k.subtract(c,{other:x}); console.log('trim',n,r.ok,'created',Object.values(r.created||{}).map(v=>v.length),'removed',Object.values(r.removed||{}).map(v=>v.length),'became',r.became?.faces?.length, k.query(c).massProperties().volume);} }
// 5. history depth readable on loaded and cloned
{ const m=nm(); await k.draw.rectangle(m,{corners:rect(0,0,1,1)}); const l=k.loadModel(k.saveModel(m),{tolerances:'keep'}).model; console.log('depths',m.history?.maxStackSize,m.clone().history?.maxStackSize,l.history?.maxStackSize);}
