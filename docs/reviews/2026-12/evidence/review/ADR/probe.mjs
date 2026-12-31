const b=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/';
const fs=await import('node:fs');
const pj=JSON.parse(fs.readFileSync(b+'kernel/package.json'));
const main=pj.exports['.']; const e=typeof main==='string'?main:(main.import?.default||main.import||main.default);
const K=await import(b+'kernel/'+e);
await K.loadKernel();
const box=async(h=1)=>{const m=new K.Model();const r=await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]]},height:h});if(!r.ok)console.log(r.error);return m;};
const b1=await box();
let r=await K.unite(new K.Model(),{other:b1}); console.log('unite into empty',r.ok,r.error?.code,r.error?.message);
r=await K.move(b1,{matrix:{elements:[2,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}}); console.log('move scaled',r.ok,r.error?.code,r.error?.message);
r=await K.move(b1,{matrix:{elements:[-1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}}); console.log('move mirrored',r.ok,r.error?.code);
r=await K.transformEntities(b1,{entityIds:K.query(b1).faceIds(),matrix:{elements:[2,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}},{bend:'fold',imprint:false}); console.log('tE scaled',r.ok,r.error?.code,K.query(b1).massProperties().volume);
// ring with floor
const F=0.3048, mk=async(del)=>{const m=new K.Model(),q=K.query(m);let r=await K.draw.rectangle(m,{corners:[[0,0,0],[4,0,0],[4,3,0],[0,3,0]]});r=await K.offset(m,{mode:'inset',faceIds:r.created.faces,distance:.2});const inner=r.value.ids[0],fresh=new Set(r.created.vertices);const ce=q.edgeIds().filter(i=>{const e=q.edge(i);return fresh.has(e.start)!==fresh.has(e.end)});console.log('inset corner edges',ce.length);await K.erase(m,{entityIds:ce});if(del)await K.erase(m,{entityIds:[inner]});const ring=q.faceIds().find(f=>q.face(f).holes.length);r=await K.offset(m,{mode:'push',faceIds:[ring],distance:2});console.log('ring floor removed?',del,r.ok,q.bodies().map(b=>b.closed),r.notices);const w=await K.draw.rectangle(m,{corners:[[1,0,.5],[2,0,.5],[2,0,1.5],[1,0,1.5]]});const c=await K.offset(m,{mode:'push',faceIds:[w.created.faces[0]],distance:-.2});console.log('cut',c.ok,c.error?.code)};
await mk(false);await mk(true);
// corner contact
const m5=await box();r=await K.draw.rectangle(m5,{corners:[[1,1,1],[2,1,1],[2,2,1],[1,2,1]]});console.log('corner',r.ok,r.created.faces.length,r.created.halfEdges.length,r.notices);
// history depth
const h=new K.MeshHistory({maxStackSize:400});const mm=new K.Model({history:h});for(let i=0;i<60;i++)await K.draw.line(mm,{points:[[i,0,0],[i,1,0]]});const cl=mm.clone();for(let i=0;i<60;i++)await K.draw.line(cl,{points:[[i,5,0],[i,6,0]]});let n=0;while(K.undo(cl))n++;let k=0;while(K.undo(mm))k++;console.log('clone undo',n,'new',k);
// closed path sweep
const s=new K.Model(),sq=K.query(s);r=await K.draw.rectangle(s,{corners:[[0,-.1,-.1],[0,.1,-.1],[0,.1,.1],[0,-.1,.1]]});const pf=r.created.faces[0];const ln=await K.draw.line(s,{points:[[0,0,3],[2,0,3],[2,2,3],[0,2,3]],closed:true});r=await K.sweep(s,{profileFaceId:pf,pathEdgeIds:ln.value.halfEdgeIds});console.log('sweep closed',r.ok,r.error?.code);
const step=await import(b+'kernel-step/'+(()=>{const p=JSON.parse(fs.readFileSync(b+'kernel-step/package.json')).exports['.'];return typeof p==='string'?p:(p.import?.default||p.import||p.default)})());
const t=step.writeStep([{model:m5,name:'x'}],{name:'n'}).text;console.log(t.match(/.*(SI_UNIT|CONVERSION).*/g));
