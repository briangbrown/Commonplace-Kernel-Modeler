const base=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
import fs from 'node:fs';
const pkg=JSON.parse(fs.readFileSync(base+'package.json')); const e=pkg.exports['.']; const file=typeof e==='string'?e:(e.import?.default||e.import||e.default);
const K=await import(base+file.replace('./','')); await K.loadKernel();
const N=+process.argv[2]||400; const m0=new K.Model();
for(let i=0;i<N;i++){const x=(i%20)*3,y=Math.floor(i/20)*3; const r=await K.draw.rectangle(m0,{corners:[[x,y,0],[x+2,y,0],[x+2,y+2,0],[x,y+2,0]]}); if(!r.ok)throw r.error; const f=r.created?.faces?.[0]??K.query(m0).faceIds().at(-1); const p=await K.offset(m0,{mode:'push',faceIds:[f],distance:2}); if(!p.ok)throw p.error;}
const c=Math.cos(-Math.PI/6),s=Math.sin(-Math.PI/6);
const T={elements:[c,s,0,0,-s,c,0,0,0,0,1,0,5,6,0,1]};
const shape=(m)=>{const q=K.query(m);return q.faceIds().map(id=>[id,q.position(q.face(id).outline[0])])};
const inv=(p)=>{const x=(p.x??p[0])-5,y=(p.y??p[1])-6;return [c*x+s*y,-s*x+c*y,(p.z??p[2])]};
const arr=p=>Array.isArray(p)?p:[p.x,p.y,p.z];
for(const v of ['move','transformEntities']){
 const m=m0.clone(); const before=new Map(shape(m)); const q=K.query(m); const ids=[...q.faceIds()];
 const t=performance.now(); let r;
 try{ r= v==='move'? await K.move(m,{matrix:T}) : await K.transformEntities(m,{entityIds:ids,matrix:T},{bend:'fold',imprint:false}); }catch(x){console.log(v,'threw',x.message);continue}
 const dt=performance.now()-t; if(!r.ok){console.log(v,'refused',JSON.stringify(r.error).slice(0,400));continue}
 let worst=0,kept=0; for(const [id,p] of shape(m)){const b=before.get(id); if(!b)continue; kept++; const a=inv(p),bb=arr(b); worst=Math.max(worst,Math.hypot(a[0]-bb[0],a[1]-bb[1],a[2]-bb[2]));}
 console.log(v,'faces',ids.length,'ms',dt.toFixed(0),'ids kept',kept,'corner error',worst.toExponential(2),'problems',(K.validate?.(m)?.problems??K.validate?.(m))?.length);
}
