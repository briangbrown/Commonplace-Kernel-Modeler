// D001 measurement: does a cheap result check catch the wrong Follow Me results of KA-1?
// Reuses the verification harness of KA-1 (the app's own followMeSolid, sliced out of app.js, run in Node).
// Check A: volume equals profile area times the length of the path through the profile's area centroid (0.1%).
// Check B: every corner of the drawn profile classifies as 'on' the result.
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
const SH={ rect2x1:[[-.25,0],[.25,0],[.25,1],[-.25,1]], trap:[[0,0],[4,0],[4,1],[0,3]], thickL:[[0,0],[4,0],[4,2],[2,2],[2,3],[0,3]], square:[[0,0],[1,0],[1,1],[0,1]] };
const inside=(poly,x,y)=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const[a,b]=poly[i],[d,e]=poly[j];if((b>y)!==(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c;}return c;};
const areaCentroid=(p)=>{let A=0,cx=0,cy=0;for(let i=0;i<p.length;i++){const[a,b]=p[i],[c,d]=p[(i+1)%p.length];const k=a*d-c*b;A+=k;cx+=(a+c)*k;cy+=(b+d)*k;}A/=2;return{A:Math.abs(A),cx:cx/(6*A),cy:cy/(6*A)};};
const PATHS={ '+Y straight':[[0,0,0],[0,20,0]], '+Y then +X':[[0,0,0],[0,20,0],[20,20,0]] , '-Y then +X':[[0,0,0],[0,-20,0],[20,-20,0]]};
const T={n:0,refusedByApp:0,right:0,wrong:0,rightPassBoth:0,rightFailA:0,rightFailB:0,wrongPassBoth:0,wrongCaughtA:0,wrongCaughtB:0,wrongCaughtOnlyA:0,wrongCaughtOnlyB:0};
const missed=[];
for(const [sn,sh] of Object.entries(SH)) for(const off of [0,-6]) for(const [pn,path] of Object.entries(PATHS)) for(let s=0;s<sh.length;s++) for (const rev of [0,1]){
  let o=sh.map(([a,b])=>[a+off,b]); const drawn=o; o=o.slice(s).concat(o.slice(0,s)); if(rev)o=o.slice().reverse();
  const m=new K.Model(); const pl=await K.draw.line(m,{points:path});
  const pr=await K.draw.line(m,{points:o.map(([a,b])=>[a,0,b]),closed:true});
  T.n++;
  let r; try{ r=await f({model:m,get q(){return K.query(m)}},K.query(m).edgeIds().filter(e=>pl.value.halfEdgeIds.map(h=>K.query(m).edgeIdOf(h)).includes(e)),pr.created.faces[0]); }catch(e){T.refusedByApp++;continue;}
  const q=K.query(r); const y=path[1][1]/2; let bad=0;
  for(let a=off-3.05;a<off+7;a+=0.35)for(let z=-3.05;z<6;z+=0.35){ if((q.classifyPointInBody([a,y,z])==='in')!==inside(drawn,a,z))bad++; }
  const isRight=!bad;
  const {A,cx}=areaCentroid(drawn);
  const len=path.length===2?20:40-2*cx;
  const vol=q.massProperties()?.volume;
  const passA=vol!=null&&Math.abs(vol-A*len)<=1e-3*A*len;
  const passB=drawn.every(([a,b])=>q.classifyPointInBody([a,0,b])==='on');
  if(isRight){T.right++; if(passA&&passB)T.rightPassBoth++; if(!passA)T.rightFailA++; if(!passB)T.rightFailB++;}
  else{T.wrong++; if(passA&&passB){T.wrongPassBoth++;missed.push(`${sn} off ${off} ${pn} start ${s} rev ${rev}`);} if(!passA)T.wrongCaughtA++; if(!passB)T.wrongCaughtB++; if(!passA&&passB)T.wrongCaughtOnlyA++; if(passA&&!passB)T.wrongCaughtOnlyB++;}
}
console.log(JSON.stringify(T,null,1)); console.log('wrong but accepted:',missed);
