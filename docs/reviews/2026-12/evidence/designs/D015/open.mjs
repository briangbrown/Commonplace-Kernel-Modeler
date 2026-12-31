import {K,V3,M4,vec,arr,follow,judge,Refusal} from './lib.mjs';
const SH={rect:[[-.25,0],[.25,0],[.25,1],[-.25,1]],trap:[[0,0],[4,0],[4,1],[0,3]],L:[[0,0],[4,0],[4,2],[2,2],[2,3],[0,3]],square:[[0,0],[1,0],[1,1],[0,1]]};
const roll=(p,d)=>{const c=Math.cos(d*Math.PI/180),s=Math.sin(d*Math.PI/180);return p.map(([a,b])=>[c*a-s*b,s*a+c*b]);};
const PATHS={'+Y':[[0,0,0],[0,20,0]],'+Y+X':[[0,0,0],[0,20,0],[20,20,0]],'-Y+X':[[0,0,0],[0,-20,0],[20,-20,0]],'+Y45 +Y':[[0,0,0],[0,20,0],[20,40,0],[20,60,0]]};
const poses={level:new M4(),upright:new M4().makeRotationX(Math.PI/2),side:new M4().makeRotationY(Math.PI/2),tilted:new M4().makeRotationAxis(new V3(1,2,3).normalize(),1)};
const T={};let bads=[];
for(const [pose,G] of Object.entries(poses))for(const deg of [0,20])for(const [sn,s0] of Object.entries(SH))for(const off of [0,-6])for(const [pn,path] of Object.entries(PATHS))for(const start of [0,.5]){
 const sh=roll(s0,deg);
 for(let s=0;s<sh.length;s++)for(const rev of [0,1]){
  const y0=path[0][1]+(path[1][1]-path[0][1])*start;
  let o=sh.map(([a,b])=>[a+off,b]);o=o.slice(s).concat(o.slice(0,s));if(rev)o.reverse();
  const poly=o.map(([a,b])=>new V3(a,y0,b).applyMatrix4(G)),P=path.map(p=>vec(p).applyMatrix4(G));
  const m=new K.Model();await K.draw.line(m,{points:P.map(arr)});const pr=await K.draw.line(m,{points:poly.map(arr),closed:true});
  const key=`${pose} roll${deg} start${start}`;const t=T[key]??={n:0,right:0,wrong:0,refused:0,codes:{},faces:0};t.n++;
  try{const r=await follow(m,pr.created.faces[0],P,false);const j=judge(r,poly,0,.37);if(j.ok){t.right++;if(j.faces!==j.exp)t.faces++;}else{t.wrong++;if(bads.length<8)bads.push([key,sn,off,pn,s,rev,JSON.stringify(j)]);}}
  catch(e){if(!(e instanceof Refusal))throw e;t.refused++;t.codes[e.message]=(t.codes[e.message]||0)+1;}
 }}
console.log(JSON.stringify(T,null,0).replace(/},/g,'},\n'));console.log(bads.map(b=>b.join(' | ')).join('\n'));
