globalThis.__page={localStorage:{getItem:()=>null,setItem(){}},location:{search:'?empty'}};
const S=await import('./session.generated.mjs'); await S.start(); const {K,THREE,FT,doc,ops}=S;
// where syncView time goes with many parts: tessellate vs three buffers
const {readFileSync,writeFileSync}=await import('node:fs'); const L=readFileSync(process.env.PLUMBLINE + '/app.js','utf8').split('\n');
const N=process.env.PLUMBLINE + '/node_modules'; writeFileSync(new URL('./geo.generated.mjs',import.meta.url),`import * as K from '${N}/@commonplace-technologies/kernel/index.js'; import * as THREE from '${N}/three/build/three.module.js'; import {LineSegmentsGeometry} from '${N}/three/examples/jsm/lines/LineSegmentsGeometry.js'; const V3=THREE.Vector3;\n${L.slice(832,866).join('\n')}\nexport {buildGeo};`);
const {buildGeo}=await import('./geo.generated.mjs'); const parts=[];
for(let i=0;i<400;i++){const m=S.newModel(); await K.draw.circle(m,{center:[0,0,0],radius:1+i/1000,normal:[0,0,1]}); await K.offset(m,{mode:'push',faceIds:[K.query(m).faceIds()[0]],distance:1}); parts.push(new S.Part(m));}
for(let r=0;r<6;r++){let a=performance.now(),t=0; for(const p of parts){const b=performance.now(); const f=K.tessellate(p.model).frame({curvature:false,faceDebug:false}); t+=performance.now()-b; buildGeo(p,f);} console.log('400 unchanged one-cylinder parts: total',(performance.now()-a).toFixed(1),'ms, of which kernel frame',t.toFixed(1));}
