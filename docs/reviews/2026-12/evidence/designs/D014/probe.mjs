// D014 probes: visibility by face identity (BUG-20), distance along a line near the view ray (BUG-23), guide test cost.
import { performance } from 'node:perf_hooks';
const base = process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
const pkg = (await import(base + 'package.json', { with: { type: 'json' } })).default;
const entry = pkg.exports['.'];
const file = typeof entry === 'string' ? entry : (entry.import?.default || entry.import || entry.default);
const K = await import(base + file.replace('./', ''));
await K.loadKernel();
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], len=(a)=>Math.hypot(...a), unit=(a)=>{const l=len(a);return a.map(x=>x/l)};
// 1. visibility
let seed=7; const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32};
function wall(t){ const m=new K.Model(); const r=K.draw.cuboid?K.draw.cuboid(m,{corner:[0,0,0],width:5,depth:t,height:3}):null; return {m,r}; }
async function trial(t, dist, n=2000){
  const m=new K.Model();
  let r=await K.draw.rectangle(m,{corners:[[0,0,0],[5,0,0],[5,t,0],[0,t,0]]});
  if(!r.ok) throw new Error((r.error?.message));
  const q0=K.query(m); const f=q0.faceIds()[0];
  r=await K.offset(m,{mode:'push',faceIds:[f],distance:3}); if(!r.ok) throw new Error((r.error?.message));
  let q=K.query(m);
  const faces=q.faceIds().map(id=>({id,rec:q.face(id)}));
  const P=(v)=>q.position(v);
  const N=(x)=>{const p=x.rec.normal;return Array.isArray(p)?p:[p.x,p.y,p.z]};
  const verts=new Map(); for(const x of faces) for(const v of x.rec.outline){ if(!verts.has(v)) verts.set(v,{p:P(v),faces:[]}); verts.get(v).faces.push(x); }
  const c=[2.5,t/2,1.5]; const res={cases:0,hidden:0,oldWrong:0,newWrong:0,tolOnlyWrong:0};
  for(let i=0;i<n;i++){
    let d=unit([rnd()*2-1,rnd()*2-1,rnd()*2-1]); const eye=add(c,d,dist);
    for(const v of verts.values()){
      const w=sub(v.p,eye), L=len(w), dir=unit(w);
      const facing=v.faces.map(x=>dot(N(x),sub(eye,v.p))/L);
      if(facing.some(s=>Math.abs(s)<1e-4)) continue;         // edge-on: no true answer
      const truth=facing.some(s=>s>0);
      const h=q.pickFace(eye,dir); const hd=h?len(sub(Array.isArray(h.point)?h.point:[h.point.x,h.point.y,h.point.z],eye)):Infinity;
      const old=!h||hd>L-Math.max(2e-3,L*2e-3);
      const tol=Math.max(1e-5,L*1e-6);
      const own=h&&v.faces.some(x=>x.id===h.faceId);
      const neu=!h||own||hd>=L-tol;
      res.cases++; if(!truth)res.hidden++; if(old!==truth)res.oldWrong++; if(neu!==truth)res.newWrong++; if((!h||hd>=L-tol)!==truth)res.tolOnlyWrong++;
    }
  }
  return res;
}
for(const [t,ds] of [[0.1524,[5,20,61,90,151,1000]],[0.001,[1,5,20,100]]]) for(const d of ds) console.log('wall',t,'m eye',d,'m',JSON.stringify(await trial(t,d)));
// 2. distance along a vertical line from a camera looking straight down (fov 35, 860 px high)
const H=820, fov=35*Math.PI/180, ft=0.3048, px=2*Math.tan(fov/2)/H;
function along(p0,dir,eye,ray){ const w=sub(p0,eye), b=dot(dir,ray), d=dot(dir,w), e=dot(ray,w), den=1-b*b; return den<1e-12?null:(b*e-d)/den; }
const eye=[0,0,25*ft];
for(const [name,x0,y0] of [['middle',0,0],['(4,4) of a 10 ft block, from its middle',4*ft-0,4*ft-0],['far corner 12 ft out',12*ft,0]]){
  const p0=[x0,y0,1*ft]; const depth=24*ft; const sx=x0/depth/px, sy=y0/depth/px;
  const rows=[];
  for(const mv of [-200,-60,-10,-1,0,1,10,60,200]){
    const r=Math.hypot(sx,sy)||1; const ux=(sx/r)||1, uy=(sy/r)||0;
    const cx=sx+ux*mv, cy=sy+uy*mv; const ray=unit([cx*px,cy*px,-1]);
    const ang=Math.acos(Math.min(1,Math.abs(dot(ray,[0,0,1]))))*180/Math.PI;
    const t=along(p0,[0,0,1],eye,ray); rows.push(`${mv}px: ${t===null?'-':(t/ft).toFixed(1)}ft @${ang.toFixed(1)}deg`);
  }
  console.log(name,'|',rows.join(' | '));
}
// worst ft per px relative to the same point seen square, by angle limit
for(const lim of [5,10,15,20,30]) console.log('limit',lim,'deg: longest step per pixel is',(1/Math.sin(lim*Math.PI/180)).toFixed(1),'times that of a line seen square');
// 3. cost of testing guides one by one against the pointer ray
const gs=Array.from({length:1000},()=>({p:[rnd()*50,rnd()*50,rnd()*10],d:unit([rnd()-.5,rnd()-.5,rnd()-.5])}));
const runs=[]; for(let k=0;k<200;k++){ const ray=unit([rnd()-.5,rnd()-.5,-1]); const t0=performance.now(); let best=Infinity,bi=-1; for(let i=0;i<gs.length;i++){const g=gs[i]; const t=along(g.p,g.d,eye,ray); if(t===null)continue; const q=add(g.p,g.d,t); const w=sub(q,eye); const l=len(w); const s=Math.acos(Math.min(1,dot(w,ray)/l)); if(s<best){best=s;bi=i}} runs.push(performance.now()-t0);} runs.sort((a,b)=>a-b); console.log('1000 guides, median ms',runs[100].toFixed(3),'worst',runs[199].toFixed(3));
