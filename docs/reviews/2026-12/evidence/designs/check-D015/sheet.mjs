import {K} from '../D015/lib.mjs';
const box=(m,x,y,z,a,b,c)=>K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z]]},height:c});
const st=m=>{const q=K.query(m);return JSON.stringify({...q.counts(),closed:q.bodies().map(b=>b.closed),v:q.massProperties()?.volume,p:K.validate(m).problems?.length||0})};
const group=async(line)=>{const g=new K.Model();await box(g,0,0,0,2,2,2);await K.draw.rectangle(g,{corners:[[5,0,0],[6,0,0],[6,1,0],[5,1,0]]});if(line)await K.draw.line(g,{points:[[5,3,0],[6,3,0]]});return g;};
for(const line of [0,1]){const m=new K.Model();await box(m,10,0,0,1,1,1);const g=await group(line);const r=await K.unite(m,{other:g},{exactOnly:true});console.log('group cube+sheet'+(line?'+line':''),'into box',r.ok||r.error.code,st(m));}
for(const op of ['subtract','intersect']){const m=new K.Model();await box(m,0,0,0,4,4,2);const u=new K.Model();await box(u,1,1,-1,1,1,4);const c=new K.Model();await box(c,2.5,1,-1,1,1,4);const c2=u.clone();const r0=await K.unite(c2,{other:c},{exactOnly:true});const r=await K[op](m,{other:c2},{exactOnly:true});console.log('two apart cutters united then',op,r0.ok,r.ok||r.error.code,st(m));}
// spot check follow me L profile on a U path and curves
