// First edit after opening an unmodified saved document, dry-run cost and pick cost, by model size. Boxes built with verbs, saved, loaded.
const K=await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');await K.loadKernel();
const m=new K.Model({history:new K.MeshHistory({maxStackSize:2})});let n=0;const add=async(to)=>{for(;n<to;n++){const x=(n%40)*3,y=Math.floor(n/40)*3;await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[x,y,0],[x+2,y,0],[x+2,y+2,0],[x,y+2,0]]},height:2});}};
for(const b of [50,100,400,800]){await add(b);const L=K.loadModel(JSON.parse(JSON.stringify(K.saveModel(m))),{tolerances:'keep'}).model;const q=K.query(L);const tops=q.faceIds().filter(f=>q.face(f).normal[2]>.5);
 const T=async(fn)=>{const t=performance.now();await fn();return performance.now()-t;};
 const e=[];for(let i=0;i<8;i++)e.push(await T(()=>K.offset(L,{mode:'push',faceIds:[tops[i]],distance:.1})));
 const d=[];for(let i=0;i<8;i++)d.push(await T(()=>K.offset(L,{mode:'push',faceIds:[tops[20]],distance:.1+i*.01},{dryRun:true})));
 for(let i=0;i<50;i++)q.pickFace([1,1,50],[0,0,-1]);const p=await T(()=>{for(let i=0;i<200;i++)q.pickFace([1,1,50],[0,0,-1]);})/200;
 const s=(a)=>a.map(x=>x.toFixed(0)).join(' ');console.log(q.counts().faceCount,'faces | pushes after load:',s(e),'| dry runs:',s(d),'| pickFace',p.toFixed(3),'ms');}
