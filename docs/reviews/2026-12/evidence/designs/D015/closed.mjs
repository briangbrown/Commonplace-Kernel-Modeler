import {K,V3,M4,vec,arr,follow,judge,Refusal} from './lib.mjs';
const T={},bads=[];
async function one(key,P,poly,step){const t=T[key]??={n:0,right:0,wrong:0,refused:0,codes:{},extraFaces:0};t.n++;
  const m=new K.Model();const pl=await K.draw.line(m,{points:P.map(arr),closed:true});const pr=await K.draw.line(m,{points:poly.map(arr),closed:true});
  const q=K.query(m);const s=(a,b)=>a.distanceTo(b)<1e-6;
  const pf=q.faceIds().find(f=>{const o=q.face(f).outline.map(v=>vec(q.position(v)));return poly.every(p=>o.some(x=>s(x,p)))&&o.length<P.length+poly.length&&Math.abs(vec(q.face(f).normal).dot(nrm(P)))<.5;});
  if(!pf){t.codes.noProfile=(t.codes.noProfile||0)+1;return;}
  try{const r=await follow(m,pf,P,true);const j=judge(r,poly,0,step);if(j.ok){t.right++;if(j.faces!==j.exp)t.extraFaces++;}else{t.wrong++;if(bads.length<8)bads.push([key,JSON.stringify(j)]);}}
  catch(e){if(!(e instanceof Refusal))throw e;t.refused++;t.codes[e.message]=(t.codes[e.message]||0)+1;}}
const nrm=(P)=>{const n=new V3();for(let i=0;i<P.length;i++)n.add(P[i].clone().sub(P[0]).cross(P[(i+1)%P.length].clone().sub(P[0])));return n.normalize();};
const F=.3048, SET=process.argv[2];
// 1. BUG-3's 210 outlines, its square profile, and two profiles that are not square (sizes in feet; hung outside the outline's first edge, 2 ft along)
const PROF={square:[[0,0],[-1,0],[-1,-1],[0,-1]],small:[[0,0],[-.5,0],[-.5,-.5],[0,-.5]],L:[[0,0],[-1,0],[-1,-.4],[-.5,-.4],[-.5,-1],[0,-1]],trap:[[0,0],[-1,0],[-.7,-.6],[0,-1]]};
for(const [pn,p] of Object.entries(PROF)){if(!SET.split(",").includes(pn))continue;let i=0;for(let a=8;a<=16;a+=2)for(let b=6;b<=12;b+=2)for(let c=4;c<a-2;c+=2)for(let d=2;d<b-1;d+=2){
  const P=[[0,0],[a,0],[a,b],[c,b],[c,d],[0,d]].map(([x,y])=>new V3(x*F,y*F,0));
  let o=p.slice(i%p.length).concat(p.slice(0,i%p.length));if(i%2)o=o.slice().reverse();i++;
  await one('L outlines, '+pn,P,o.map(([x,z])=>new V3(2*F,x*F,z*F)),.21*F);}}
// 2. other outlines and poses, every profile start and winding, profile at three places along the first edge, inside and outside
const OUT={gable:[[0,0],[12,0],[12,8],[6,12],[0,8]],triangle:[[0,0],[12,0],[6,9]],notch:[[0,0],[12,0],[12,8],[7,8],[7,5],[5,5],[5,8],[0,8]],hexagon:[0,1,2,3,4,5].map(k=>[6*Math.cos(k*Math.PI/3-2*Math.PI/3),6*Math.sin(k*Math.PI/3-2*Math.PI/3)])};
const poses={level:new M4(),upright:new M4().makeRotationX(Math.PI/2),tilted:new M4().makeRotationAxis(new V3(1,2,3).normalize(),1)};
for(const [on,out] of Object.entries(OUT).filter(([k])=>SET.split(",").includes(k)))for(const [gn,G] of Object.entries(poses))for(const [pn,p] of Object.entries({L:PROF.L,trap:PROF.trap}))for(const at of [.1,.5])for(const sg of [1,-1])for(let s=0;s<p.length;s++)for(const rev of [0,1]){
  const A=vec([...out[0],0]),B=vec([...out[1],0]),base=A.clone().lerp(B,at);
  let o=p.slice(s).concat(p.slice(0,s));if(rev)o=o.slice().reverse();
  await one(`${on} ${gn}`,out.map(([x,y])=>new V3(x*F,y*F,0).applyMatrix4(G)),o.map(([x,z])=>new V3(base.x*F,(base.y+x*sg)*F,(z-.0)*F).applyMatrix4(G)),.21*F);}
console.log(Object.entries(T).map(([k,v])=>k+': '+JSON.stringify(v)).join('\n'));console.log(bads.map(b=>b.join(' | ')).join('\n'));
