// Can `reconcile` bring any geometry of one model into another? And does moving it back into place join it?
import {K,V3,M4,vec,arr,kmat} from './lib.mjs';
const say=(n,x)=>console.log(n+': '+(typeof x==='string'?x:JSON.stringify(x)));
const vol=(m)=>+(K.query(m).massProperties()?.volume??NaN).toFixed(5);
const st=(m)=>({v:vol(m),n:K.query(m).counts(),bodies:K.query(m).bodies().map(b=>b.closed),problems:K.validate(m).problems?.length||0});
const res=(r)=>r.ok?{ok:true}:{refused:r.error?.code,message:r.error?.message?.slice(0,120)};
const box=async(m,x,y,z,a,b,c)=>K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z]]},height:c});
const EMPTY=K.saveModel(new K.Model());const T=(x,y,z)=>({elements:Array.from(new M4().makeTranslation(x,y,z).elements)});
async function bring(a,b){const r=await K.reconcile(EMPTY,K.saveModel(a),K.saveModel(b),{rerun:false});if(!r.ok)return {bad:r.conflicts.length,regions:r.regions.length};return r;}
// 1. sheet, wires and an arc into a model with a box, clear of each other
{const a=new K.Model();await box(a,0,0,0,4,3,2);const b=new K.Model();await K.draw.rectangle(b,{corners:[[10,0,0],[12,0,0],[12,2,0],[10,2,0]]});await K.draw.line(b,{points:[[10,5,0],[12,5,1]]});await K.draw.arcTwoPoint(b,{start:[10,8,0],end:[12,8,0],bulge:[11,9,0]});await K.draw.circle(b,{center:[14,0,0],radius:1});
 const ids=[...K.query(a).faceIds(),...K.query(b).faceIds(),...K.query(a).edgeIds(),...K.query(b).edgeIds()];const r=await bring(a,b);const q=K.query(r.model);say('clear',[st(a),st(b),st(r.model),'ids kept '+ids.every(i=>q.kindOf(i))]);
 say('  then a push of the sheet that came in',[res(await K.offset(r.model,{mode:'push',faceIds:[K.query(b).faceIds()[0]],distance:1})),st(r.model),'undo '+K.undo(r.model)]);}
// 2. the same definition brought in twice (clones share ids)
{const a=new K.Model();await box(a,0,0,0,4,3,2);const b=new K.Model();const s=await K.draw.rectangle(b,{corners:[[10,0,0],[12,0,0],[12,2,0],[10,2,0]]});const r1=await bring(a,b);const c=b.clone();await K.move(c,{matrix:T(0,10,0)});const r2=await bring(r1.model,c);say('twice',r2.model?[st(r2.model),Object.keys(r2.renamed).length]:r2);}
// 3. contact: a sheet standing on the box's top, brought in at its place, and by way of a shift that is taken back
{const mk=async()=>{const a=new K.Model();await box(a,0,0,0,4,3,2);const b=new K.Model();await K.draw.rectangle(b,{corners:[[1,1,2],[3,1,2],[3,1,4],[1,1,4]]});return [a,b];};
 let [a,b]=await mk();const r=await bring(a,b);say('contact, in place',[st(r.model)]);
 [a,b]=await mk();await K.move(b,{matrix:T(0,0,50)});const r2=await bring(a,b);const t=await K.transformEntities(r2.model,{entityIds:[...K.query(b).faceIds(),...K.query(b).edgeIds()],matrix:T(0,0,-50)});say('contact, shifted and moved back',[res(t),st(r2.model),'expected: the top gains the sheet\'s foot as an edge']);
 // a flat rectangle inside the top face
 const c=new K.Model();await box(c,0,0,0,4,3,2);const d=new K.Model();await K.draw.rectangle(d,{corners:[[1,1,2],[2,1,2],[2,2,2],[1,2,2]]});await K.move(d,{matrix:T(0,0,50)});const r3=await bring(c,d);const t3=await K.transformEntities(r3.model,{entityIds:[...K.query(d).faceIds(),...K.query(d).edgeIds()],matrix:T(0,0,-50)});say('rectangle laid on the top',[res(t3),st(r3.model),'drawn there it would give 7 faces']);
 const e=new K.Model();await box(e,0,0,0,4,3,2);const g=new K.Model();await box(g,4,0,0,2,3,2);await K.move(g,{matrix:T(0,0,50)});const r4=await bring(e,g);const t4=await K.transformEntities(r4.model,{entityIds:K.query(g).faceIds(),matrix:T(0,0,-50)});say('box beside a box',[res(t4),st(r4.model)]);}
// 4. cost
{const a=new K.Model();for(let i=0;i<400;i++)await box(a,(i%20)*3,Math.floor(i/20)*3,0,1,1,1);const b=new K.Model();await K.draw.rectangle(b,{corners:[[-10,0,0],[-8,0,0],[-8,2,0],[-10,2,0]]});const times=[];for(let i=0;i<5;i++){const t=performance.now();await bring(a,b);times.push(Math.round(performance.now()-t));}say('cost at 2,400 faces, ms',times);}
// 5. an edge divided by drawing along it
{const b=new K.Model();await box(b,0,0,0,3,2,1);const r=await K.draw.line(b,{points:[[0,0,1],[1,0,1],[2,0,1],[3,0,1]]});say('line in three pieces along a box edge',[res(r),K.query(b).counts()]);const l=new K.Model();const w=await K.draw.line(l,{points:[[0,0,0],[3,0,0]]});await K.draw.line(l,{points:[[0,0,0],[1,0,0],[2,0,0],[3,0,0]]});say('line in three pieces along a loose line',K.query(l).counts());}
