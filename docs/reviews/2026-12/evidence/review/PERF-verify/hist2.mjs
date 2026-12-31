import fs from 'node:fs';
const R=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
const K=await import(R+'index.js'); await K.loadKernel();
const what=process.argv[2];
const doc=JSON.parse(fs.readFileSync('out/doc-root-200.json','utf8'));
const m=K.loadModel(doc.root.mesh,{tolerances:'keep'}).model;
const q=K.query(m);const f=q.faceIds().find(id=>q.face(id).normal?.[2]>0.9);
const h=()=>{gc();gc();return process.memoryUsage().heapUsed};
let p=h();const o=[];
for(let n=0;n<6;n++){for(let i=0;i<50;i++){const r=await K.offset(m,{mode:'push',faceIds:[f],distance:i%2?-0.1:0.1});if(!r.ok)throw Error();
 if(/t/.test(what))K.tessellate(m).frame({curvature:false,faceDebug:false}).faces.length; if(/p/.test(what)){q.bodies();q.massProperties();q.counts()}}
 if(/s/.test(what))JSON.stringify(K.saveModel(m)); const c=h();o.push(((c-p)/50/1e3).toFixed(1));p=c}
console.log(what,o.join(' '));
