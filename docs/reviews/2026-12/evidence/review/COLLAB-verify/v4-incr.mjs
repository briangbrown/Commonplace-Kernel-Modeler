// what a client pays: run a verb + incremental frame, against load a received state + first frame
import { K, load, must } from './lib.mjs'; import { readFileSync } from 'node:fs';
await load('ana'); const med=a=>[...a].sort((x,y)=>x-y)[a.length>>1].toFixed(1);
for (const [f,rect,d] of [['e6-wall-24.json',[[0.05,0,0.05],[0.3,0,0.05],[0.3,0,0.3],[0.05,0,0.3]],-0.1],['e6-boxes-17.json',[[0.2,0.2,1],[0.8,0.2,1],[0.8,0.8,1],[0.2,0.8,1]],-0.2],['e6-wall-249.json',[[0.05,0,0.05],[0.3,0,0.05],[0.3,0,0.3],[0.05,0,0.3]],-0.1],['e6-boxes-167.json',[[0.2,0.2,1],[0.8,0.2,1],[0.8,0.8,1],[0.2,0.8,1]],-0.2]]) {
 const txt=readFileSync(new URL('./'+f,import.meta.url),'utf8'); const m=K.loadModel(JSON.parse(txt),{tolerances:'keep'}).model;
 const fr=(x)=>{const y=K.tessellate(x).frame({curvature:false,faceDebug:false});let n=0;for(const z of y.faces)n+=z.triangleVertexCount;return n;}; fr(m);
 const V=[],I=[],Ld=[],F=[]; for(let i=0;i<6;i++){ const r=must(await K.draw.rectangle(m,{corners:rect}),'r'); fr(m); let t=performance.now(); must(await K.offset(m,{mode:'push',faceIds:[r.created.faces[0]],distance:d}),'p'); V.push(performance.now()-t); t=performance.now(); fr(m); I.push(performance.now()-t);
  const s=JSON.stringify(K.saveModel(m)); t=performance.now(); const l=K.loadModel(JSON.parse(s),{tolerances:'keep'}).model; Ld.push(performance.now()-t); t=performance.now(); fr(l); F.push(performance.now()-t); K.undo(m);K.undo(m);fr(m);} 
 console.log(f,'replay: verb',med(V.slice(1)),'+ frame',med(I.slice(1)),'| receive: parse+load',med(Ld.slice(1)),'+ frame',med(F.slice(1))); }
