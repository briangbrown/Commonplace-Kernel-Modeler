import {K,V3,M4,vec,arr,follow,judge} from './lib.mjs';
const F=.3048,p=[[0,0],[-1,0],[-1,-.4],[-.5,-.4],[-.5,-1],[0,-1]];
for(let s=0;s<6;s++)for(const rev of [0,1]){const P=[[0,0],[8,0],[8,6],[4,6],[4,2],[0,2]].map(([x,y])=>new V3(x*F,y*F,0));let o=p.slice(s).concat(p.slice(0,s));if(rev)o.reverse();const poly=o.map(([x,z])=>new V3(2*F,x*F,z*F));
const m=new K.Model();await K.draw.line(m,{points:P.map(arr),closed:true});const pr=await K.draw.line(m,{points:poly.map(arr),closed:true});const q=K.query(m);const pf=q.faceIds().find(f=>Math.abs(q.face(f).normal[2])<.5);
try{const r=await follow(m,pf,P,true);const j=judge(r,poly,0,.21*F);console.log(s,rev,q.face(pf).outline.length,q.face(pf).normal.map(x=>+x.toFixed(2)),JSON.stringify(j),r.info.moved.map(v=>arr(v).map(x=>+(x/F).toFixed(3)).join(',')).join(' ; '));}catch(e){console.log(s,rev,e.message)}}
