// Run the app's own followMeSolid (sliced out of app.js) in Node with asymmetric profiles whose vertex mean is off the outline.
import fs from 'node:fs';
const R=process.env.PLUMBLINE + '/';
const K=await import(R+'node_modules/@commonplace-technologies/kernel/index.js');
const {Vector3:V3,Matrix4:M4}=await import(R+'node_modules/three/build/three.module.js');
await K.loadKernel();
const src=fs.readFileSync(R+'app.js','utf8');
const cut=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b));
const code=cut('const must =','/** Make a group definition')+cut('/** Order straight edges','/* ───────────────────────────── 6. Display');
class Refusal extends Error{}
const AXES=[new V3(1,0,0),new V3(0,1,0),new V3(0,0,1)];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const vec=(a)=>new V3(...a),arr=(v)=>[v.x,v.y,v.z],kmat=(m)=>({elements:Array.from(m.elements)});
const f=new Function('K','V3','M4','Refusal','AXES','clamp','vec','arr','kmat','IDENT',code+';return followMeSolid;')(K,V3,M4,Refusal,AXES,clamp,vec,arr,kmat,new M4());
// Profile in local (a,b): plane square to first path edge. Probe the section half way along the first edge.
const SH={ rect2x1:[[-.25,0],[.25,0],[.25,1],[-.25,1]], trap:[[0,0],[4,0],[4,1],[0,3]], thickL:[[0,0],[4,0],[4,2],[2,2],[2,3],[0,3]], square:[[0,0],[1,0],[1,1],[0,1]] };
const inside=(poly,x,y)=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const[a,b]=poly[i],[d,e]=poly[j];if((b>y)!==(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c;}return c;};
const PATHS={ '+Y straight':[[0,0,0],[0,20,0]], '+Y then +X':[[0,0,0],[0,20,0],[20,20,0]] , '-Y then +X':[[0,0,0],[0,-20,0],[20,-20,0]]};
let good=0,all=0;const byShape={};
for(const [sn,sh] of Object.entries(SH)) for(const off of [0,-6]) for(const [pn,path] of Object.entries(PATHS)) for(let s=0;s<sh.length;s++) for (const rev of [0,1]){
  let o=sh.map(([a,b])=>[a+off,b]); const drawn=o; o=o.slice(s).concat(o.slice(0,s)); if(rev)o=o.slice().reverse();
  const m=new K.Model(); const pl=await K.draw.line(m,{points:path});
  const pr=await K.draw.line(m,{points:o.map(([a,b])=>[a,0,b]),closed:true});
  const key=`${sn}${off?' (6 to the left of the path)':' (touching path)'}`; byShape[key]??={ok:0,n:0,refused:0,ex:new Set()}; const B=byShape[key]; B.n++;
  let r; try{ r=await f({model:m,get q(){return K.query(m)}},K.query(m).edgeIds().filter(e=>pl.value.halfEdgeIds.map(h=>K.query(m).edgeIdOf(h)).includes(e)),pr.created.faces[0]); }catch(e){B.refused++;B.ex.add(e.message.slice(0,60));continue;}
  const q=K.query(r), b=q.bodies()[0]; const y=path[1][1]/2; let bad=0,cnt=0;
  for(let a=off-3.05;a<off+7;a+=0.35)for(let z=-3.05;z<6;z+=0.35){cnt++; const w=q.classifyPointInBody([a,y,z]); const wi=(typeof w==='string'?w:w?.where??w?.kind??JSON.stringify(w)); if((wi==='inside'||wi==='in')!==inside(drawn,a,z))bad++;}
  if(!bad){B.ok++;continue;}
  // what is it instead: a turn (90/180/270) or mirror about the drawn vertex mean?
  const mc=drawn.reduce((t,p)=>[t[0]+p[0]/drawn.length,t[1]+p[1]/drawn.length],[0,0]);
  const S={turn90:[0,-1,1,0],turn180:[-1,0,0,-1],turn270:[0,1,-1,0],mirrorA:[-1,0,0,1],mirrorB:[1,0,0,-1],mirrorC:[0,1,1,0],mirrorD:[0,-1,-1,0]};
  let hit='other';for(const[nm,[p,qq,rr,ss]]of Object.entries(S)){const im=drawn.map(([a,b])=>{const x=a-mc[0],z=b-mc[1];return[p*x+qq*z+mc[0],rr*x+ss*z+mc[1]];});let e=0;for(let a=off-3.05;a<off+7;a+=0.35)for(let z=-3.05;z<6;z+=0.35){if((q.classifyPointInBody([a,y,z])==='in')!==inside(im,a,z))e++;}if(!e){hit=nm.slice(0,4)==='turn'?'turned':'mirrored';break;}}
  B[hit]=(B[hit]||0)+1;
}
for(const[k,v]of Object.entries(byShape))console.log(k,`as drawn ${v.ok}/${v.n}, refused ${v.refused}, turned ${v.turned||0}, mirrored ${v.mirrored||0}, other ${v.other||0}`,[...v.ex].join('|'));
