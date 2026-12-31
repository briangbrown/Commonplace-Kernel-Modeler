// Follow Me on a path of lines and arcs: straight runs by sweep, each arc by revolve where the profile stands, pieces united. L and trapezoid profiles, any outline start and winding.
import {K,V3,M4,vec,arr,follow} from './lib.mjs';
const PROF={L:[[0,0],[.4,0],[.4,.15],[.2,.15],[.2,.5],[0,.5]],trap:[[0,0],[.4,0],[.3,.3],[0,.4]]};
const kmat=(m)=>({elements:Array.from(m.elements)});
const pose={level:new M4(),upright:new M4().makeRotationX(Math.PI/2),tilted:new M4().makeRotationAxis(new V3(1,2,3).normalize(),1)};
const T={};
// path in its own plane: up y by 3, quarter turn (left or right) of radius 2, then on by 4, then a second quarter turn back
for(const [pn,G] of Object.entries(pose))for(const [sn,sh] of Object.entries(PROF))for(const hand of [1,-1])for(let s=0;s<sh.length;s++)for(const rev of [0,1]){
  const t=T[pn+' '+sn]??={n:0,right:0,wrong:0,refused:0,ex:''};t.n++;let o=sh.slice(s).concat(sh.slice(0,s));if(rev)o.reverse();
  const draw=async(frame)=>{const m=new K.Model();const r=await K.draw.line(m,{points:o.map(([x,z])=>arr(new V3(x,0,z).applyMatrix4(frame).applyMatrix4(G))),closed:true});return {m,f:r.created.faces[0]};};
  try{
    const N=new V3(0,0,1).transformDirection(G);
    // stations along the path as rigid maps of the drawn profile
    const S0=new M4(),S1=new M4().makeTranslation(0,3,0);const c1=new V3(2*hand,3,0);
    const turn=(c,a)=>new M4().makeTranslation(c.x,c.y,0).multiply(new M4().makeRotationZ(a)).multiply(new M4().makeTranslation(-c.x,-c.y,0));
    const S2=turn(c1,-hand*Math.PI/2).multiply(S1);
    const parts=[];
    const a=await draw(S0);parts.push((await follow(a.m,a.f,[[0,0,0],[0,3,0]].map(p=>vec(p).applyMatrix4(G)),false)).model);
    const b=await draw(S1);const A=c1.clone().applyMatrix4(G),dir=N.clone().multiplyScalar(-hand);const rv=await K.revolve(b.m,{profile:{kind:'face',faceId:b.f},axis:{from:arr(A),to:arr(A.clone().add(dir))},degrees:90});if(!rv.ok)throw new Error('revolve '+rv.error.code);parts.push(b.m);
    const c=await draw(S2);const e=new V3(0,3,0).applyMatrix4(turn(c1,-hand*Math.PI/2));const e2=e.clone().add(new V3(4*hand,0,0));parts.push((await follow(c.m,c.f,[e,e2].map(p=>p.clone().applyMatrix4(G)),false)).model);
    const out=parts[0];for(const p of parts.slice(1)){const u=await K.unite(out,{other:p});if(!u.ok)throw new Error('unite '+u.error.code);if(u.value.engine!=='exact')throw new Error('faceted');}
    let A2=0,cx=0;for(let i=0,j=sh.length-1;i<sh.length;j=i++){const k=sh[j][0]*sh[i][1]-sh[i][0]*sh[j][1];A2+=k/2;cx+=(sh[j][0]+sh[i][0])*k/6;}cx/=A2;
    const want=Math.abs(A2)*(7+(2-hand*cx)*Math.PI/2),q=K.query(out),vol=q.massProperties().volume,b1=q.bodies();
    const on=o.every(([x,z])=>q.classifyPointInBody(arr(new V3(x,0,z).applyMatrix4(G)))==='on')&&o.every(([x,z])=>q.classifyPointInBody(arr(new V3(x,0,z).applyMatrix4(S2).applyMatrix4(G)))==='on');
    if(on&&b1.length===1&&b1[0].closed&&!K.validate(out).problems?.length&&Math.abs(vol-want)<1e-6*want)t.right++;else{t.wrong++;t.ex=JSON.stringify([s,rev,hand,on,vol,want,b1.map(x=>x.closed)]);}
  }catch(x){t.refused++;t.ex=x.message;}
}
console.log(Object.entries(T).map(([k,v])=>k+': '+JSON.stringify(v)).join('\n'));
// full circle: a profile standing on it
{const m=new K.Model();const p=await K.draw.line(m,{points:PROF.L.map(([x,z])=>[3+x,0,z]),closed:true});const r=await K.revolve(m,{profile:{kind:'face',faceId:p.created.faces[0]},axis:{from:[0,0,0],to:[0,0,1]},degrees:360});console.log('full circle',r.ok,K.query(m).massProperties().volume,(.13)*(3+(.06*.2+.07*.1)/.13)*2*Math.PI);
 const c=new K.Model();const d=await K.draw.circle(c,{center:[0,0,0],radius:3});const q=K.query(c);console.log('a drawn circle is',q.edgeIds().length,'edges',q.edge(q.edgeIds()[0]).curve);}
