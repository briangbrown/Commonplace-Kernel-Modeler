import * as K from '@commonplace-technologies/kernel';
import { writeStep, readStep } from '@commonplace-technologies/kernel-step';
import { writeStl, readStl } from '@commonplace-technologies/kernel-stl';
import { readDxf, drawDxf, writeDxf } from '@commonplace-technologies/kernel-dxf';
await K.loadKernel();
const box=(m,x=0,h=1)=>K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[x,0,0],[x+1,0,0],[x+1,1,0],[x,1,0]]},height:h});
const mode=process.argv[2];
if(mode==='mem'){
 const model=new K.Model(); for(let i=0;i<16;i++) await box(model,i*2);
 const n=+process.argv[3]; const items=Array.from({length:n},(_,i)=>({model,matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,i*3,0,1]}));
 globalThis.gc(); const h0=process.memoryUsage(); const t=performance.now(); const s=writeStep(items,{timestamp:new Date(0)});
 const h1=process.memoryUsage(); globalThis.gc(); const h2=process.memoryUsage();
 console.log({faces:n*96,ms:Math.round(performance.now()-t),mb:(s.text.length/1e6).toFixed(1),heapAfter:Math.round(h1.heapUsed/1e6),rss:Math.round(h1.rss/1e6),afterGc:Math.round(h2.heapUsed/1e6),before:Math.round(h0.heapUsed/1e6)});
}else{
 const m=new K.Model(); await box(m);
 const pl={mirror:[-1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],stretch:[2,0,0,0,0,1,0,0,0,0,1,0,5,0,0,1]};
 for(const [k,matrix] of Object.entries(pl)){
  const s=writeStep([{model:m,matrix}],{name:'Doc',timestamp:new Date(0)}); const r=await readStep(new TextEncoder().encode(s.text));
  console.log(k,r.ok,r.bodies?.length,r.bodies?.map(b=>[b.name,b.open,K.query(b.model).volume?.()]),r.ledger?.map(e=>e.effect+' '+e.subject));
  const w=writeStl([{model:m,matrix}],{units:'mm',maxDeviation:0.0001}); console.log(' stl',w.ok,w.bytes?.length,w.ledger?.map(e=>e.effect+' '+e.subject+' '+e.detail));
 }
 // open sheet
 const f=new K.Model(); const names=Object.keys(K.draw); console.log(names.join(','));
 const r0=await K.draw.rectangle?.(f,{corners:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]]}); console.log('rect',r0?.ok,r0?.error?.message);
 try{const w=writeStl([{model:f}],{}); console.log('open stl',w.ok,w.error?.message,w.bytes?.length,w.ledger?.map(e=>e.effect+' '+e.subject+' '+e.detail));}catch(e){console.log('threw',e.message)}
 try{const w=writeStep([{model:f}],{}); console.log('open step',w.ok,w.text.length,w.ledger?.map(e=>e.effect+' '+e.subject+' '+e.detail));}catch(e){console.log('threw',e.message)}
 const e=new K.Model(); try{const w=writeStl([{model:e}],{}); console.log('empty stl',w.ok,w.error?.message,w.bytes?.length)}catch(x){console.log('threw',x.message)}
}
