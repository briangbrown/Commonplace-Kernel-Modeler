// Taking a group apart into a model that holds other things: what unite answers, and what redrawing gives.
import {K} from './lib.mjs';
const box=async(m,x,y,z,a,b,c)=>{const r=await K.draw.line(m,{points:[[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z]],closed:true});const p=await K.offset(m,{mode:"push",faceIds:[r.created.faces[0]],distance:c});if(!p.ok)throw new Error(p.error.code);};
const say=(n,m,r)=>{const q=K.query(m);console.log(n.padEnd(62),r.ok?'ok':'refused '+r.error.code,q.counts().faceCount+' faces',q.counts().edgeCount??'', 'closed',q.bodies().map(b=>b.closed).join(),'volume',q.massProperties().volume?.toFixed(4),'problems',K.validate(m).problems.length);};
const mk=async(f)=>{const m=new K.Model();await f(m);return m;};
const cube=(m)=>box(m,0,0,0,2,2,2);
const line=(m)=>K.draw.line(m,{points:[[10,0,0],[12,0,0]]});
const sheet=(m)=>K.draw.line(m,{points:[[10,0,0],[12,0,0],[12,2,0],[10,2,0]],closed:true});
for(const [n,f] of Object.entries({'empty model':async()=>{},'model with one loose line':line,'model with a loose sheet':sheet,'model with a box':(m)=>box(m,6,0,0,1,1,1),'model with a box and a loose line':async(m)=>{await box(m,6,0,0,1,1,1);await line(m);},'model with a box that touches':(m)=>box(m,2,0,0,1,2,2),'model with a box that overlaps':(m)=>box(m,1,1,0,3,3,2)})){
  const m=await mk(f),g=await mk(cube);const r=await K.unite(m,{other:g},{exactOnly:true});say('cube into '+n,m,r);}
for(const [n,f] of Object.entries({'cube with a loose line in the group':async(m)=>{await cube(m);await line(m);}})){const m=await mk((x)=>box(x,6,0,0,1,1,1)),g=await mk(f);const r=await K.unite(m,{other:g},{exactOnly:true});say(n,m,r);}
{ // a flat solid drawn again face by face beside a loose line
 const m=await mk(line);const g=await mk(cube);const q=K.query(g);for(const f of q.faceIds()){const o=q.face(f).outline;const r=await K.draw.line(m,{points:o.map(v=>Array.isArray(v)?v:q.position?q.position(v):v),closed:true});if(!r.ok){console.log('redraw',r.error.code);break;}}say('cube drawn again beside a loose line',m,{ok:true});}
{const m=await mk(async(m)=>{await box(m,6,0,0,1,1,1);await sheet(m);}),g=await mk(cube);say('cube into model with a box and a loose sheet',m,await K.unite(m,{other:g},{exactOnly:true}));}
{const m=await mk(cube),g=await mk(line);say('a group of one line into model with a cube',m,await K.unite(m,{other:g},{exactOnly:true}));}
{const m=await mk(cube),g=await mk(sheet);say('a group of one sheet into model with a cube',m,await K.unite(m,{other:g},{exactOnly:true}));}
{const m=await mk(async(m)=>{await box(m,6,0,0,1,1,1);await K.draw.line(m,{points:[[-1,1,1],[3,1,1]]});}),g=await mk(cube);say('cube over a loose line, model with a box',m,await K.unite(m,{other:g},{exactOnly:true}));}
{const m=await mk(async(m)=>{await box(m,6,0,0,1,1,1);await K.draw.line(m,{points:[[-1,-1,1],[3,-1,1],[3,3,1],[-1,3,1]],closed:true});}),g=await mk(cube);say('cube through a loose sheet, model with a box',m,await K.unite(m,{other:g},{exactOnly:true}));}
