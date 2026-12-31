import { K, load } from './lib.mjs'; import { readFileSync } from 'node:fs';
await load('ana');
for (const f of ['e6-wall-24.json','e6-boxes-17.json','e6-wall-249.json','e6-boxes-167.json']) {
  const txt=readFileSync(new URL('./'+f,import.meta.url),'utf8'); const L=[],T=[],T2=[];
  for(let i=0;i<4;i++){ let t=performance.now(); const m=K.loadModel(JSON.parse(txt),{tolerances:'keep'}).model; L.push(performance.now()-t);
   const fr=()=>{const x=K.tessellate(m).frame({curvature:false,faceDebug:false}); let n=0; for(const y of x.faces) n+=y.triangleVertexCount; for (const e of x.edges) n+=e.points.length; return n;};
   t=performance.now(); fr(); T.push(performance.now()-t); t=performance.now(); fr(); T2.push(performance.now()-t); }
  const r=(a)=>a.map(x=>+x.toFixed(1)).join(' '); console.log(f,'parse+load',r(L),'| first frame',r(T),'| second frame, unchanged',r(T2)); }
