// Exact points on surfaces the read model does not translate, starting from the display triangles; and on a Bezier edge.
const base=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
const pkg=(await import(base+'package.json',{with:{type:'json'}})).default; const e=pkg.exports['.']; const file=typeof e==='string'?e:(e.import?.default||e.import||e.default);
const K=await import(base+file.replace('./','')); await K.loadKernel();
let seed=11; const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32};
const len=(a)=>Math.hypot(...a);
async function surf(name, make, err){
  const m=new K.Model(); const r=await make(m); if(!r.ok){console.log(name,'refused',r.error?.message);return;}
  const q=K.query(m); const kinds={}; let n=0,mesh=0,pf=0,pr=0,none=0;
  for(const f of q.faceIds()){ const s=q.faceSurface(f); kinds[s?.kind]=(kinds[s?.kind]||0)+1; if(!s||s.kind==='plane')continue;
    const t=q.faceTriangles(f); for(let k=0;k<60;k++){ const i=Math.floor(rnd()*t.length/9)*9; let a=rnd(),b=rnd(); if(a+b>1){a=1-a;b=1-b} const p=[0,1,2].map(j=>t[i+j]+(t[i+3+j]-t[i+j])*a+(t[i+6+j]-t[i+j])*b);
      const x=q.projectToFace(f,p); n++; mesh=Math.max(mesh,err(p)); if(!x){none++;continue} pr=Math.max(pr,err(x.point)); } }
  console.log(name,JSON.stringify(kinds),'points',n,'no answer',none,'mesh off by',mesh.toExponential(2),'projected off by',pr.toExponential(2));
}
await surf('dome r=2 (revolved arc)', async(m)=>{const a=await K.draw.arcCenterRadius(m,{center:[0,0,0],start:[2,0,0],sweepDegrees:90,normal:[0,-1,0]}); if(!a.ok)return a; const ids=a.value?.edgeIds??a.value?.halfEdgeIds??[a.value?.edgeId]; return K.revolve(m,{profile:{kind:'wire',edgeIds:ids},axis:{from:[0,0,0],to:[0,0,1]},degrees:360});}, (p)=>Math.abs(len(p)-2));
await surf('ring R=3 r=0.5 (revolved disc)', async(m)=>{const a=await K.draw.circle(m,{center:[3,0,0],radius:0.5,normal:[0,1,0]}); if(!a.ok)return a; return K.revolve(m,{profile:{kind:'face',faceId:a.created.faces[0]},axis:{from:[0,0,0],to:[0,0,1]},degrees:360});}, (p)=>Math.abs(Math.hypot(Math.hypot(p[0],p[1])-3,p[2])-0.5));
// Bezier edge: nearest point to a ray by refining t with edgePointAt
{ const m=new K.Model(); const r=await K.draw.curve(m,{controls:[[0,0,0],[1,2,0],[3,-1,0],[4,1,0]]}); const q=K.query(m); const id=q.edgeIds()[0]; const c=q.edgeCurve(id); 
  const poly=q.edgePolyline(id); let worst=0,off=0; const B=(t)=>{const c=[[0,0,0],[1,2,0],[3,-1,0],[4,1,0]],s=1-t;return [0,1,2].map(j=>s*s*s*c[0][j]+3*s*s*t*c[1][j]+3*s*t*t*c[2][j]+t*t*t*c[3][j])};
  let calls=0; for(let k=0;k<200;k++){ const t=0.02+0.96*rnd(); const target=B(t); const dist=(u)=>{calls++;const p=q.edgePointAt(id,u);return Math.hypot(p[0]-target[0],p[1]-target[1]);};
    let lo=Math.max(0,t-0.03),hi=Math.min(1,t+0.03); const g=(Math.sqrt(5)-1)/2; for(let i=0;i<40;i++){const a=hi-g*(hi-lo),b=lo+g*(hi-lo); if(dist(a)<dist(b))hi=b;else lo=a;} const p=q.edgePointAt(id,(lo+hi)/2); worst=Math.max(worst,Math.hypot(p[0]-target[0],p[1]-target[1])); }
  console.log('bezier edge kind',c?.kind,'polyline points',poly.length,'refined point off by',worst.toExponential(2),'calls per point',calls/200); }
