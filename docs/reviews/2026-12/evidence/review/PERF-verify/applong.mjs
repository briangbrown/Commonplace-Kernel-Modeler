// app as committed (instrument off): heap growth per edit on 1,000-box root; and growth after 48-step cap
import fs from 'node:fs'; import { open } from '../PERF/lib.mjs';
const s=await open({query:'?empty',instrument:false});const{page,cdp}=s;page.setDefaultTimeout(0);
await page.evaluate(t=>plumbline.openText(t),fs.readFileSync('out/doc-root-1000.json','utf8'));
const heap=async()=>{await cdp.send('HeapProfiler.collectGarbage');await cdp.send('HeapProfiler.collectGarbage');return(await cdp.send('Runtime.getHeapUsage')).usedSize};
const run=n=>page.evaluate(async n=>{const q=plumbline.doc.root.q,f=q.faceIds().find(id=>q.face(id)?.normal?.[2]>0.9);for(let i=0;i<n;i++)await plumbline.ops.push(f,i%2?-0.1:0.1)},n);
await run(60);let p=await heap();for(let k=0;k<3;k++){await run(40);const c=await heap();console.log('KB/edit past cap',((c-p)/40/1e3).toFixed(0),'heap MB',(c/1e6).toFixed(0));p=c}
await s.close();
