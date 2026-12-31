import fs from 'node:fs';
const R=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
const K=await import(R+'index.js'); await K.loadKernel();
const m=K.loadModel(JSON.parse(fs.readFileSync('out/doc-root-200.json','utf8')).root.mesh,{tolerances:'keep'}).model;
const q=K.query(m);const f=q.faceIds().find(id=>q.face(id).normal?.[2]>0.9);let fr;
const med=a=>a.sort((x,y)=>x-y)[a.length>>1].toFixed(0);const D=[],C=[];
for(let i=0;i<40;i++){const d=i%2?-0.1:0.1;let t=performance.now();const r=await K.offset(m,{mode:'push',faceIds:[f],distance:d},{dryRun:true});const t1=performance.now();await K.offset(m,{mode:'push',faceIds:[f],distance:d});const t2=performance.now();D.push(t1-t);C.push(t2-t1);fr=K.tessellate(m).frame({curvature:false,faceDebug:false})}
let n=0,x=fr;while(x?.changed){n++;x=x.changed.from}console.log('frames reachable from the latest frame',n,'dry run/commit median ms (200 boxes)',med(D.slice(5)),med(C.slice(5)));
