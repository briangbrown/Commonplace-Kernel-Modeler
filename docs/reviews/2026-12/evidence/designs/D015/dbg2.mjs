import {K,V3,M4,vec,arr} from './lib.mjs';
// Kernel alone: an L profile swept along level open paths, no turning needed: first edge level along +(Z x d), normal along the path.
const L=[[0,0],[1,0],[1,.4],[.5,.4],[.5,1],[0,1]];const area=.4+.3;
const cx=(.4*.5+.3*.25)/area;const mx=L.reduce((s,p)=>s+p[0]/6,0),my=L.reduce((s,p)=>s+p[1]/6,0);
const run=async(name,path,prof=L)=>{const d=vec(path[1]).sub(vec(path[0])).normalize(),r=new V3(0,0,1).cross(d);const m=new K.Model();
 const mm=prof.reduce((s,p)=>[s[0]+p[0]/prof.length,s[1]+p[1]/prof.length],[0,0]);let A=0,c=0;for(let i=0,j=prof.length-1;i<prof.length;j=i++){const k=prof[j][0]*prof[i][1]-prof[i][0]*prof[j][1];A+=k/2;c+=(prof[j][0]+prof[i][0])*k/6;}c=c/A-mm[0];A=Math.abs(A);
 const p=await K.draw.line(m,{points:prof.map(([a,b])=>arr(vec(path[0]).addScaledVector(r,a-mm[0]).add(new V3(0,0,b-mm[1])))),closed:true});const f=p.created.faces[0];const n=vec(K.query(m).face(f).normal);
 const l=await K.draw.line(m,{points:path});const s=await K.sweep(m,{profileFaceId:f,pathEdgeIds:l.value.halfEdgeIds});
 let len=0;const ds=[];for(let i=0;i+1<path.length;i++){const e=vec(path[i+1]).sub(vec(path[i]));len+=e.length();ds.push(e.normalize());}for(let i=0;i+1<ds.length;i++)len-=2*(-c)*-1*Math.tan(Math.atan2(ds[i].clone().cross(ds[i+1]).z,ds[i].dot(ds[i+1]))/2)*1;
 const q=K.query(m);console.log(name,s.ok?'ok':s.error.code,'normal.d',+n.dot(d).toFixed(2),'vol',+q.massProperties()?.volume.toFixed(4),'want',+(A*len).toFixed(4),'faces',q.counts().faceCount,'of',prof.length*(path.length-1)+2,JSON.stringify((s.notices||[]).map(x=>x.code)),s.value?JSON.stringify(s.value):'');return m;};
await run('one right turn',[[0,0,0],[0,10,0],[10,10,0]]);await run('one left turn',[[0,0,0],[0,10,0],[-10,10,0]]);
await run('two left turns',[[0,0,0],[0,10,0],[-10,10,0],[-10,0,0]]);await run('two right turns',[[0,0,0],[0,10,0],[10,10,0],[10,0,0]]);
await run('right then left',[[0,0,0],[0,10,0],[10,10,0],[10,20,0]]);await run('three right',[[0,0,0],[0,10,0],[10,10,0],[10,-5,0],[4,-5,0]]);await run('three left',[[0,0,0],[0,10,0],[-10,10,0],[-10,-5,0],[-4,-5,0]]);
await run('four left',[[0,0,0],[0,10,0],[-10,10,0],[-10,-5,0],[0,-5,0],[0,-2,0]]);await run('square, four left',[[0,0,0],[0,10,0],[-10,10,0],[-10,-5,0],[0,-5,0],[0,-2,0]],[[0,0],[1,0],[1,1],[0,1]]);
await run('four right',[[0,0,0],[0,10,0],[10,10,0],[10,-5,0],[0,-5,0],[0,-2,0]]);
// the joins alone: two straight L pieces, end to end
{const {follow}=await import('./lib.mjs');for(const n of [1,2]){const mk=async(a,b)=>{const m=new K.Model();const p=await K.draw.line(m,{points:L.map(([x,z])=>[x,a,z]),closed:true});const nn=K.query(m).face(p.created.faces[0]).normal[1];await K.offset(m,{mode:'push',faceIds:[p.created.faces[0]],distance:nn*(b-a)});return m;};
 const a=await mk(0,3),b=await mk(3,5);const u=await K.unite(a,{other:b});let r=[u.ok,u.value,K.query(a).counts().faceCount,K.query(a).massProperties().volume,'want 8 faces, 3.5'];if(n===2){const c=await mk(8,9);const d=await mk(5,8);}console.log('end to end',JSON.stringify(r));}
 // gap filled: ring-like, one piece with two ends facing each other: C-shaped solid closed by a straight piece
 }
