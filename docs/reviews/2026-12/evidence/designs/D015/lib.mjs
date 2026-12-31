// D015: Follow Me rebuilt. One profile carried to a clear start, one sweep in a turned frame, a short closing piece on closed paths.
const R=process.env.PLUMBLINE + '/';
export const K=await import(R+'node_modules/@commonplace-technologies/kernel/index.js');
export const {Vector3:V3,Matrix4:M4}=await import(R+'node_modules/three/build/three.module.js');
await K.loadKernel();
export const vec=(a)=>new V3(...a),arr=(v)=>[v.x,v.y,v.z],kmat=(m)=>({elements:Array.from(m.elements)});
export class Refusal extends Error{}
const must=(r,w)=>{if(!r||!r.ok)throw new Refusal(`${w}: ${r?.error?.code}`);return r;};
export async function isolate(model,faceId){const q=K.query(model);const o=q.faceIds().filter(f=>f!==faceId);if(o.length)must(await K.erase(model,{entityIds:o}),'erase');
  const keep=new Set(q.face(faceId).edgeIds.map(e=>q.edgeIdOf(e)));const l=q.edgeIds().filter(e=>!keep.has(e));if(l.length)must(await K.erase(model,{entityIds:l}),'erase');return model;}
export function dropCollinear(points,closed){const out=points.slice();for(let ch=true;ch;){ch=false;for(let i=0;i<out.length&&out.length>(closed?3:2);i++){if(!closed&&(i===0||i===out.length-1))continue;
  const a=out[(i-1+out.length)%out.length],b=out[i],c=out[(i+1)%out.length];const d1=b.clone().sub(a),d2=c.clone().sub(b);if(d1.clone().cross(d2).length()<=1e-9*d1.length()*d2.length()&&d1.dot(d2)>0){out.splice(i,1);ch=true;break;}}}return out;}
/** pts: path points in the model's frame. Returns a new model holding the solid. */
export async function follow(model,faceId,ptsIn,closed){
  const base=await isolate(model.clone(),faceId); const q=K.query(base);
  const pf=q.face(faceId); const cs=pf.outline.map(v=>vec(q.position(v)));
  const mean=cs.reduce((s,p)=>s.add(p),new V3()).multiplyScalar(1/cs.length);
  const n=vec(pf.normal);
  let u=null;for(let i=0;i<cs.length&&!u;i++){const d=cs[(i+1)%cs.length].clone().sub(cs[i]);if(d.length()>1e-9)u=d.normalize();}
  let pts=dropCollinear(ptsIn.map(p=>p.clone()),closed);let N=pts.length;
  let normal=new V3();if(closed)for(let i=0;i<N;i++)normal.add(pts[i].clone().sub(pts[0]).cross(pts[(i+1)%N].clone().sub(pts[0])));
  else for(let i=1;i+1<N&&normal.length()<1e-12;i++)normal=pts[i].clone().sub(pts[i-1]).cross(pts[i+1].clone().sub(pts[i]));
  const segs=()=>Array.from({length:closed?N:N-1},(_,i)=>[pts[i],pts[(i+1)%N]]);
  // the run the profile stands on: nearest, then most square
  const where=()=>{let best=null;segs().forEach(([a,b],i)=>{const d=b.clone().sub(a),len=d.length(),t=Math.min(1,Math.max(0,mean.clone().sub(a).dot(d)/(len*len)));const p=a.clone().addScaledVector(d,t),dist=p.distanceTo(mean),facing=d.normalize().dot(n);
    if(!best||dist<best.dist-1e-9||(Math.abs(dist-best.dist)<=1e-9&&Math.abs(facing)>Math.abs(best.facing)))best={i,d:d.clone(),p,dist,facing};});return best;};
  let w=where(); if(Math.abs(w.facing)<Math.cos(Math.PI/180))throw new Refusal('not-square');
  if(w.facing<0){pts=pts.reverse();w=where();}
  if(normal.length()<1e-12){normal=w.d.clone().cross(Math.abs(w.d.z)<0.9?new V3(0,0,1):new V3(1,0,0));}
  normal.normalize();
  const dirs=segs().map(([a,b])=>b.clone().sub(a).normalize()), S=dirs.length;
  const perp=dirs.map(d=>normal.clone().cross(d));
  const off=mean.clone().sub(w.p),side=off.dot(perp[w.i]),height=off.dot(normal);
  const moved=pts.map((p,i)=>{const pr=closed?(i-1+N)%N:i-1,nx=i;const hp=closed||i>0,hn=closed||i<N-1;let s;
    if(hp&&hn){const k=1+perp[pr].dot(perp[nx]);if(k<1e-6)throw new Refusal('doubles-back');s=perp[pr].clone().add(perp[nx]).multiplyScalar(side/k);}else s=perp[hn?nx:pr].clone().multiplyScalar(side);
    return p.clone().add(s).addScaledVector(normal,height);});
  const mlen=(i)=>moved[(i+1)%N].distanceTo(moved[i]);
  for(let i=0;i<S;i++)if(moved[(i+1)%N].clone().sub(moved[i]).dot(dirs[i])<=1e-12)throw new Refusal('path-collapses');
  // sideways reach of the profile, in the path's plane, measured from its mean
  const wide=cs.map(c=>c.clone().sub(mean).dot(perp[w.i]));const W=[Math.min(...wide),Math.max(...wide)];
  // how far a corner's miter plane cuts back into the run, for the widest corner of the profile
  const cut=(i,j)=>{const a=Math.atan2(dirs[i].clone().cross(dirs[j]).dot(normal),dirs[i].dot(dirs[j]));const t=Math.tan(a/2);return Math.max(W[0]*t,W[1]*t,0);};
  // every ruling of every run must keep a positive length, or the ring crosses itself
  for(let i=0;i<S;i++){const pr=closed?(i-1+S)%S:i-1,nx=closed?(i+1)%S:i+1;for(const x of W){let len=mlen(i);
    if(closed||i>0){const a=Math.atan2(dirs[pr].clone().cross(dirs[i]).dot(normal),dirs[pr].dot(dirs[i]));len-=x*Math.tan(a/2);}
    if(closed||i<S-1){const a=Math.atan2(dirs[i].clone().cross(dirs[nx]).dot(normal),dirs[i].dot(dirs[nx]));len-=x*Math.tan(a/2);}
    if(len<=1e-9)throw new Refusal('too-tight');}}
  // carry the profile from where it was drawn to point p on run j, turning in the path's plane, then sweep in the turned frame
  const run=async(j,path)=>{const a=Math.atan2(dirs[w.i].clone().cross(dirs[j]).dot(normal),dirs[w.i].dot(dirs[j]));
    const turn=new M4().makeRotationAxis(normal,a);
    const T=new M4().makeTranslation(...arr(path[0])).multiply(turn).multiply(new M4().makeTranslation(...arr(mean.clone().negate())));
    const n2=n.clone().applyMatrix4(turn),u2=u.clone().applyMatrix4(turn),v2=n2.clone().cross(u2);
    const F=new M4().makeBasis(n2,u2,v2).setPosition(path[0]),G=F.clone().invert(); // n to X, first edge to Y: right = Z x X = Y
    const m=base.clone();must(await K.move(m,{matrix:kmat(new M4().makeTranslation(process.env.TOUCH?0:-1,process.env.TOUCH?0:2.7,process.env.TOUCH?0:3.1).multiply(G.clone().multiply(T)))}),'move'); // clear of the path: a path that starts on the outline would divide it
    const l=must(await K.draw.line(m,{points:path.map(p=>arr(p.clone().applyMatrix4(G)))}),'path');
    must(await K.sweep(m,{profileFaceId:faceId,pathEdgeIds:l.value.halfEdgeIds}),'sweep');
    must(await K.move(m,{matrix:kmat(F)}),'move back');return m;};
  let out;
  if(!closed)out=await run(0,moved);
  else{let best=null;for(let i=0;i<S;i++){const lo=cut((i-1+S)%S,i),hi=mlen(i)-cut(i,(i+1)%S);if(!best||hi-lo>best.hi-best.lo)best={i,lo,hi};}
    if(best.hi-best.lo<=1e-6)throw new Refusal('no-clear-run');
    const g=best.hi-best.lo,at=(s)=>moved[best.i].clone().addScaledVector(dirs[best.i],s);const A=at(best.lo+g/3),B=at(best.lo+2*g/3);
    const long=[B];for(let k=1;k<=S;k++)long.push(moved[(best.i+k)%N].clone());long.push(A);
    out=await run(best.i,long);const short=await run(best.i,[A,B]);must(await K.unite(out,{other:short}),'unite');}
  return {model:out,info:{normal,dirs,perp,moved,mean,w,S,N,closed}};
}
const insidePoly=(poly,x,y)=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const[a,b]=poly[i],[d,e]=poly[j];if((b>y)!==(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c;}return c;};
/** Independent check: at a clear place on every run the cross-section is the drawn profile, carried along; volume by the centroid rule. */
export function judge(r,poly3,area,step){const {model,info:I}=r;const q=K.query(model);const val=K.validate(model).problems?.length||0;const b=q.bodies();
  const local=poly3.map(p=>[p.clone().sub(I.mean).dot(I.perp[I.w.i]),p.clone().sub(I.mean).dot(I.normal)]);
  const xs=local.map(p=>p[0]),ys=local.map(p=>p[1]);let bad=0,cnt=0;
  for(let i=0;i<I.S;i++){const a=I.moved[i],e=I.moved[(i+1)%I.N],mid=a.clone().add(e).multiplyScalar(.5);
    for(let x=Math.min(...xs)-1.3*step;x<Math.max(...xs)+2*step;x+=step)for(let y=Math.min(...ys)-1.3*step;y<Math.max(...ys)+2*step;y+=step){
      // skip samples beyond a miter plane of this run
      const p=mid.clone().addScaledVector(I.perp[i],x).addScaledVector(I.normal,y);const half=a.distanceTo(e)/2;let clear=true;
      const pr=I.closed?(i-1+I.S)%I.S:i-1,nx=I.closed?(i+1)%I.S:i+1;
      if(I.closed||i>0){const t=Math.tan(Math.atan2(I.dirs[pr].clone().cross(I.dirs[i]).dot(I.normal),I.dirs[pr].dot(I.dirs[i]))/2);if(half-x*t<1e-6)clear=false;}
      if(I.closed||i<I.S-1){const t=Math.tan(Math.atan2(I.dirs[i].clone().cross(I.dirs[nx]).dot(I.normal),I.dirs[i].dot(I.dirs[nx]))/2);if(half-x*t<1e-6)clear=false;}
      if(!clear)continue;const inn=insidePoly(local,x,y);
      const c=q.classifyPointInBody(arr(p));if(c==='on')continue;cnt++;if((c==='in')!==inn)bad++;}}
  // area centroid
  let A=0,cx=0;for(let i=0,j=local.length-1;i<local.length;j=i++){const k=local[j][0]*local[i][1]-local[i][0]*local[j][1];A+=k;cx+=(local[j][0]+local[i][0])*k;}cx/=3*A;
  let L=0;for(let i=0;i<I.S;i++){L+=I.moved[i].distanceTo(I.moved[(i+1)%I.N]);const nx=I.closed?(i+1)%I.S:i+1;if(I.closed||i<I.S-1)L-=2*cx*Math.tan(Math.atan2(I.dirs[i].clone().cross(I.dirs[nx]).dot(I.normal),I.dirs[i].dot(I.dirs[nx]))/2);}
  const want=Math.abs(A/2)*L,vol=q.massProperties()?.volume;
  return {ok:!bad&&!val&&b.length===1&&b[0].closed&&Math.abs(vol-want)<=1e-6*want,bad,cnt,val,bodies:b.length,closed:b.every(x=>x.closed),vol,want,faces:q.counts().faceCount,exp:I.S*poly3.length+(I.closed?0:2)};}
