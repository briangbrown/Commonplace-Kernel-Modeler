// Do the kernel's display edges and triangles share points, so that every drawn segment finds the triangle on each side?
import path from 'node:path';
const base=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
import fs from 'node:fs';
const pk=JSON.parse(fs.readFileSync(base+'package.json','utf8'));let e=pk.exports['.'];while(typeof e!=='string')e=e.import??e.default??e.node??Object.values(e)[0];
const K=await import(base+e);await K.loadKernel();
const key=(p,i)=>[p[i],p[i+1],p[i+2]].map(v=>Math.round(v*1e6)/1).join(',');
function test(name,m,verbose){const fr=K.tessellate(m).frame({curvature:false,faceDebug:false});const map=new Map(),pts=new Set();
 const t0=performance.now();
 for(const f of fr.faces){const p=f.positions;for(let i=0;i<f.triangleVertexCount*3;i+=9){const k=[key(p,i),key(p,i+3),key(p,i+6)];k.forEach(x=>pts.add(x));if(new Set(k).size<3)continue;for(let j=0;j<3;j++){const x=k[j],y=k[(j+1)%3],kk=x<y?x+'|'+y:y+'|'+x;map.set(kk,(map.get(kk)||0)+1);}}}
 const c={one:0,two:0,more:0};for(const v of map.values())v===1?c.one++:v===2?c.two++:c.more++;
 let seg=0,miss=0,far=0,kinds={};for(const e of fr.edges){const p=e.points;for(let i=0;i+5<p.length;i+=3){seg++;const x=key(p,i),y=key(p,i+3),kk=x<y?x+'|'+y:y+'|'+x;if((map.get(kk)||0)<1){miss++;const s=(e.curved?'curved':'straight')+(e.soft?' soft':'')+(e.startId===e.endId?' loop':'')+(pts.has(x)&&pts.has(y)?' ends shared':' an end not shared');kinds[s]=(kinds[s]||0)+1;if(verbose&&miss<4)console.log('   ',x,y,e.id)}}}
 console.log(name,'faces',fr.faces.length,'edges',fr.edges.length,'mesh edges',JSON.stringify(c),'drawn segments',seg,'unmatched',miss,JSON.stringify(kinds),(performance.now()-t0).toFixed(1)+' ms');}
const model=()=>new K.Model();
const face=(r)=>(r.created?.faces||r.faces||[])[0];const id=f=>f?.id??f;
const rect=(m,x0,y0,x1,y1,z=0)=>id(face(K.draw.rectangle(m,{corners:[[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]]})));
const push=async(m,f,d)=>{const r=await K.offset(m,{faceIds:[f],distance:d,mode:'push'});if(!r.ok)console.log('push refused',r.error?.code,r.error?.message);return r;};
const circ=(m,c,r,host)=>id(face(K.draw.circle(m,{center:c,radius:r,normal:[0,0,1],...(host?{hostFaceId:host}:{})})));
const topOf=(m,z)=>K.query(m).faceIds().find(f=>{const q=K.query(m).face(f);return q.normal&&q.normal[2]>.9});
try{
 {const m=model();await push(m,rect(m,0,0,4,4),3);test('box',m);}
 {const m=model();await push(m,circ(m,[0,0,0],1.2),3);test('cylinder',m,true);}
 {const m=model();await push(m,rect(m,0,0,4,4),.3);const t=topOf(m);const f=circ(m,[2,2,.3],.8,t);await push(m,f,-.3);test('slab, round hole',m,true);}
 {const m=model();for(let i=0;i<200;i++)await push(m,rect(m,i*2,0,i*2+1,1),1);test('200 boxes',m);}
}catch(e){console.log(e)}
