import { K, cut, readModel, area, kernelCut } from './slice.mjs'; import * as S from './shapes.mjs';
const st = (m) => { const q=K.query(m); return { faces:q.faceIds().length, bodies:q.bodies().map(b=>[b.closed,b.faceIds.length]), problems: K.validate(m)?.problems?.length ?? JSON.stringify(K.validate(m)).slice(0,120), vol: K.computeSignedVolume? (()=>{try{return K.computeSignedVolume(m)}catch(e){return e.message}})():null } };
const rect=(x0,x1,z0,z1,y=1)=>[[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]];
for (const [n,c] of [['rect wholly inside',rect(1,2,1,2)],['rect sharing one side with a face (floor)',rect(1,2,0,1)],['rect across the whole cut',rect(0,4,0,3)],['rect half out through the side',rect(3,5,1,2)]]) {
  const m=new K.Model(); await S.box(m,0,0,0,4,3,3); const r=await K.draw.rectangle(m,{corners:c}); console.log(n, r.ok?'ok':r.error.code, JSON.stringify(st(m)));
  if (r.ok) { const p=await K.offset(m,{mode:'push',faceIds:[r.created.faces[0]],distance:.5}); console.log('   push', p.ok?'ok':p.error.code+' '+p.error.message.slice(0,120), JSON.stringify(st(m))); }
  const l=new K.Model(); await S.box(l,0,0,0,4,3,3); const w=await K.draw.line(l,{points:[c[0],c[2]]}); console.log('   line', w.ok?'ok':w.error.code, JSON.stringify(st(l)));
}
// mixed: closed + open body + loose sheet + wire
const Z=[0,0,1];
{ const m=new K.Model(); await S.box(m,0,0,0,1,1,1); await S.box(m,3,0,0,1,1,1); const q=K.query(m); const f=q.faceIds().find(f=>q.face(f).normal[0]>.9&&q.position(q.face(f).outline[0])[0]>3.5); await K.erase(m,{entityIds:[f]}); console.log('closed+open', JSON.stringify(await kernelCut(m,{n:Z,w:.5},true))); }
{ const m=new K.Model(); await S.box(m,0,0,0,1,1,1); await K.draw.rectangle(m,{corners:[[3,0,0],[4,0,0],[4,0,1],[3,0,1]]}); console.log('closed+upright sheet', JSON.stringify(await kernelCut(m,{n:Z,w:.5},true))); }
{ const m=new K.Model(); await S.box(m,0,0,0,1,1,1); await K.draw.line(m,{points:[[3,0,0],[3,0,1]]}); console.log('closed+wire', JSON.stringify(await kernelCut(m,{n:Z,w:.5},true))); }
{ const m=new K.Model(); await S.box(m,0,0,0,1,1,1); await S.box(m,0.5,0.5,0,1,1,1); console.log('overlapping draws', JSON.stringify(st(m)), JSON.stringify(await kernelCut(m,{n:Z,w:.5},true))); }
