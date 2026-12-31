globalThis.__page={localStorage:{getItem:()=>null,setItem(){}},location:{search:'?empty'}};
const S=await import('./session.generated.mjs'); await S.start(); const {K,THREE,FT,doc,ops,selection,history,state,defOf}=S;
const V=(x,y,z)=>new THREE.Vector3(x*FT,y*FT,z*FT); const vol=p=>{const m=p.q.massProperties();return m?+(m.volume/FT**3).toFixed(3):null};
const top=p=>p.q.faceIds().find(f=>{const n=p.q.face(f).normal;return n&&n[2]>0.9});
const load=async()=>{const n=S.deserializeDoc(JSON.parse(JSON.stringify(S.serializeDoc())));await ops.replaceDocument('Open',n);history.undo.length=0;history.redo.length=0;};
// A: 20 untracked kernel steps on a clone, then 48 tracked: do untracked steps eat the margin?
let r=await ops.rectangle([V(0,0,0),V(4,0,0),V(4,4,0),V(0,4,0)]); await ops.push(r.faces[0],4*FT); await load(); const p=doc.root;
for(let i=0;i<20;i++) await K.draw.line(p.model,{points:[[50+i,0,0],[50+i,1,0]]});
const v0=vol(p); for(let i=0;i<48;i++) await ops.push(top(p),0.01*FT); let n=0; while(history.undo.length){await S.undoAction();n++} console.log('A 20 untracked + 48 tracked on a loaded model: undone',n,'volume back to start',vol(p)===v0);
// B: at the cap, a transaction whose refusal takes back more than two steps
await load(); const q=doc.root; for(let i=0;i<48;i++) await ops.push(top(q),0.01*FT); const v48=vol(q), held=history.undo.length;
const res=await S.transact('Five steps then refused',async tx=>{for(let i=0;i<5;i++)await tx.k(q,m=>K.draw.line(m,{points:[[80+i,0,0],[80+i,1,0]]}));throw new S.Refusal('refused')});
let falses=0; const ku=0; let k=0; while(K.undo(q.model))k++; for(let i=0;i<k;i++)K.redo(q.model); console.log('B refused 5-step action at the cap: result',res,'app entries',history.undo.length,'kernel steps left',k);
while(history.undo.length)await S.undoAction(); console.log('  after undoing all app entries: volume',vol(q),'expected 64');
// how many kernel steps can one real action hold? push of a ring with 3 filled holes
await ops.replaceDocument('New',{root:new S.Part(),defs:new Map(),insts:[]}); await ops.rectangle([V(0,0,0),V(30,0,0),V(30,10,0),V(0,10,0)]); for(const x of [2,12,22]) await ops.rectangle([V(x,2,0),V(x+4,2,0),V(x+4,6,0),V(x,6,0)]); const ring=doc.root.q.faceIds().find(f=>doc.root.q.face(f).holes.length); r=await ops.push(ring,3*FT); const c=new Map(); for(const s of history.undo.at(-1).steps)if(s.model===doc.root.model)c.set('root',(c.get('root')||0)+1); console.log('C Push/Pull of a ring with 3 filled holes: ok',!!r,'kernel steps on the root in one action',c.get('root'));
// D: does any verb yield to the event loop?
let ticks=0,on=true; const loop=()=>{ticks++; if(on)setImmediate(loop)}; setImmediate(loop); await new Promise(r=>setImmediate(r));
for(const [l,f] of [['rectangle',()=>K.draw.rectangle(doc.root.model,{corners:[[50,0,0],[51,0,0],[51,1,0],[50,1,0]]})],['push',()=>K.offset(doc.root.model,{mode:'push',faceIds:[top(doc.root)],distance:.1})],['dry run',()=>K.offset(doc.root.model,{mode:'push',faceIds:[top(doc.root)],distance:.1},{dryRun:true})],['transaction',()=>ops.rectangle([V(60,20,0),V(62,20,0),V(62,22,0),V(60,22,0)])]]){const a=ticks;const t=performance.now();const o=await f();console.log('D',l,'ok',o?.ok??!!o,'event-loop turns during:',ticks-a,(performance.now()-t).toFixed(1)+' ms')} on=false;
// E: incremental frame: kept tessellation vs. fresh one
{const m=new K.Model(); for(let i=0;i<150;i++) await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[i*2,0,0],[i*2+1,0,0],[i*2+1,1,0],[i*2,1,0]]},height:1}); const t=K.tessellate(m); const o={curvature:false,faceDebug:false}; t.frame(o); const qq=K.query(m); const med=a=>a.sort((x,y)=>x-y)[a.length>>1]; const inc=[],full=[]; let re; for(let i=0;i<9;i++){await K.offset(m,{mode:'push',faceIds:[qq.faceIds().find(f=>qq.face(f).normal[2]>.9)],distance:.05}); let a=performance.now(); const f=t.frame(o); inc.push(performance.now()-a); re=[f.reemittedFaces.length,f.faces.length]; a=performance.now(); K.tessellate(m).frame(o); full.push(performance.now()-a);} console.log('E faces re-emitted/total',re,'kept tessellation',med(inc).toFixed(2),'ms; fresh',med(full).toFixed(2),'ms');}
