// D001 measurement: the same result check on the closed L-shaped paths of BUG-3 (210 outlines, 1 ft square profile).
// Oracle (as in BUG-3): volume against (2(a+b)+4w)*w*w. Check A is that formula; check B: every drawn profile corner is 'on' the result.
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
const F=0.3048, w=1;
const T={n:0,refusedByApp:0,right:0,wrong:0,rightPassB:0,rightFailB:0,wrongCaughtB:0,wrongPassB:0};
for (let a=8;a<=16;a+=2) for (let b=6;b<=12;b+=2) for (let c=4;c<a-2;c+=2) for (let d=2;d<b-1;d+=2) {
  T.n++;
  const m=new K.Model();
  const pts=[[0,0],[a,0],[a,b],[c,b],[c,d],[0,d]].map(([x,y])=>[x*F,y*F,0]);
  const pl=await K.draw.line(m,{points:pts,closed:true});
  const prof=[[2,0,0],[2,-w,0],[2,-w,-w],[2,0,-w]].map((p)=>p.map((v)=>v*F));
  const pr=await K.draw.line(m,{points:prof,closed:true});
  const q0=K.query(m);
  const pf=q0.faceIds().find((x)=>Math.abs(q0.face(x).normal[2])<.5), fl=q0.faceIds().find((x)=>Math.abs(q0.face(x).normal[2])>.5);
  let r; try { r=await f({model:m,get q(){return K.query(m)}}, q0.face(fl).edgeIds.map((e)=>q0.edgeIdOf(e)), pf); } catch(e) { T.refusedByApp++; continue; }
  const q=K.query(r); const vol=q.massProperties()?.volume/F**3, want=(2*(a+b)+4*w)*w*w;
  const right=Math.abs(vol-want)<=1e-3*want;
  const passB=prof.every((p)=>q.classifyPointInBody(p)==='on');
  if(right){T.right++; passB?T.rightPassB++:T.rightFailB++;} else {T.wrong++; passB?T.wrongPassB++:T.wrongCaughtB++;}
}
console.log(JSON.stringify(T));
