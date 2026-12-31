// the app's own sections 1, 3, 4, 5 (app.js 14-32, 72-591) run in Node with the interface stubbed
import { K, load, summary } from './lib.mjs'; import { readFileSync } from 'node:fs';
const THREE = await import(process.env.PLUMBLINE + '/node_modules/three/build/three.module.js');
await load('ana');
const L = readFileSync(process.env.PLUMBLINE + '/app.js','utf8').split('\n');
const s1=L.slice(5,33).join('\n').replace(/^const \$.*$/mg,''), body=L.slice(71,591).join('\n');
const status=[];
const mk=new Function('K','THREE','status',`${s1.includes('V3')?'':'const V3=THREE.Vector3,M4=THREE.Matrix4;'}\n${s1}\nconst setStatus=(t)=>{if(t)status.push(t)};let syncs=0,clears=0;const clearPreview=()=>{clears++},activeTool=()=>null,syncView=()=>{syncs++;if(state.editInst&&!doc.insts.includes(state.editInst))state.editInst=null;};
const followMeSolid=()=>{};${body}
return {doc,state,ops,history,selection,undoAction,redoAction,requestPreview,Part,serializeDoc,idle:()=>chain.then(()=>chain),clears:()=>clears};`);
const A=mk(K,THREE,status); const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const {doc,state,ops,history,selection}=A; const root=()=>JSON.stringify(summary(doc.root.model));
const box=async(x,y,s,h)=>{const r=await ops.rectangle([v(x,y,0),v(x+s,y,0),v(x+s,y+s,0),v(x,y+s,0)]); await ops.push(r.faces[0],h); return r;};
const pick=(o,d)=>K.query(doc.root.model).pickFace(o,d).faceId;
await box(0,0,2,2); await box(5,5,1,1);
// group the second box
const g=async()=>{const q=K.query(doc.root.model); const b=q.bodies().find(b=>b.faceIds.length===6&&Math.abs(q.position(q.face(b.faceIds[0]).outline[0])[0])>4); b.faceIds.forEach(f=>selection.faces.add(f)); const r=await ops.makeGroup(); clearSel(); return r;};
const clearSel=()=>{selection.faces.clear();selection.insts.clear();};
const {inst}=await g(); console.log('root',root(),'groups',doc.insts.length);
console.log('\n(a) undo by whoever acted first');
let f=pick([1,1,9],[0,0,-1]); await ops.push(f,1); console.log(' Ana pushes top +1:',summary(doc.root.model).volume); f=pick([9,1,1],[-1,0,0]); await ops.push(f,0.5); console.log(' Bob pushes side +0.5:',summary(doc.root.model).volume);
const ana=history.undo.at(-2); ana.undo(); console.log(' Ana\'s transaction undone (app Tx.undo):',summary(doc.root.model).volume,'(12.5... would be Ana gone: 2.5*2*2=10; Bob gone: 12)'); K.redo(doc.root.model);
console.log('\n(b) an edit queued inside a group that is erased first');
state.editInst=inst; const part=doc.defs.get(inst.defId).part; const top=part.q.faceIds()[0]; const n=history.undo.length;
state.editInst=null; const p1=ops.erase([],[inst]); state.editInst=inst; const p2=ops.push(top,0.3); const [r1,r2]=await Promise.all([p1,p2]);
console.log(' erase ->',r1,'| push into the erased group ->',JSON.stringify(r2)?.slice(0,60),'| groups',doc.insts.length,'| undo entries added',history.undo.length-n,'| last status',status.at(-1));
await A.undoAction(); await A.undoAction(); console.log(' after two undos groups',doc.insts.length); state.editInst=null;
console.log('\n(c) an instance that is no longer in the document used as an operand');
const v0=summary(doc.root.model).volume; const e1=ops.erase([],[inst]), e2=ops.explode(inst); const rr=await Promise.all([e1,e2]);
console.log(' erase group, then explode the same group ->',rr,'| root volume',v0,'->',summary(doc.root.model).volume,'| groups',doc.insts.length);
console.log('\n(d) another commit against my redo list and my preview');
await A.undoAction(); console.log(' redo entries after my undo',history.redo.length); let ran=false; const pr=A.requestPreview(async()=>{ran=true}); const other=box(20,20,1,1); await pr; await other; console.log(' after someone else\'s commit: redo entries',history.redo.length,'| my waiting preview ran:',ran);
console.log('\n(e) paint: undo restores the whole map');
clearSel(); const [fa,fb]=doc.root.q.faceIds(); await ops.paint([fa],'#111111'); await ops.paint([fb],'#222222'); const tx=history.undo.at(-2); tx.undo(); console.log(' Ana painted a, Bob painted b, Ana undoes: colours left',JSON.stringify([...doc.root.colors.values()]));
