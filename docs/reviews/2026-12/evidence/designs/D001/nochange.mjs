// D001 measurement: can "this edit changed nothing" be read from a verb's result?
const R=process.env.PLUMBLINE + '/';
const K=await import(R+'node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const empty=(r)=>({ok:r.ok,created:[r.created.vertices.length,r.created.halfEdges.length,r.created.faces.length],removed:[r.removed.vertices.length,r.removed.halfEdges.length,r.removed.faces.length],became:(r.became?.faces||[]).length,notices:r.notices.length});
const rect=(x0,y0,x1,y1,z=0)=>[[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]];
// 1. redraw the same rectangle and the same line
let m=new K.Model();
let r1=await K.draw.rectangle(m,{corners:rect(0,0,4,3)});
let r2=await K.draw.rectangle(m,{corners:rect(0,0,4,3)});
console.log('rectangle first',JSON.stringify(empty(r1)));
console.log('rectangle again',JSON.stringify(empty(r2)));
let l1=await K.draw.line(m,{points:[[0,0,0],[4,0,0]]});
console.log('line on an existing edge',JSON.stringify(empty(l1)));
let undone=0; while(K.undo(m)) undone++; console.log('undo steps held',undone);
// 2. subtract a box that does not overlap
const box=async(x)=>{const b=new K.Model(); const r=await K.draw.rectangle(b,{corners:rect(x,0,x+1,1)}); await K.offset(b,{mode:'push',faceIds:r.created.faces,distance:1}); return b;};
const a=await box(0), b=await box(5), c=await box(0.5);
console.log('subtract, no overlap',JSON.stringify(empty(await K.subtract(a,{other:b}))));
console.log('subtract, overlap',JSON.stringify(empty(await K.subtract(a,{other:c}))));
const d=await box(0), e=await box(5);
console.log('unite, no overlap',JSON.stringify(empty(await K.unite(d,{other:e}))));
// 3. undo and redo report false at the ends
const g=new K.Model(); console.log('undo on a new model',K.undo(g),'redo',K.redo(g));
