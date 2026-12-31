// memory per edit with kernel history cap 48 vs 400
import fs from 'node:fs';
const R=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
const K=await import(R+'index.js'); await K.loadKernel();
const cap=+process.argv[2];
const doc=JSON.parse(fs.readFileSync('out/doc-root-200.json','utf8'));
const viaLoad=process.argv[3]==='load';
let m;
if(viaLoad){const r=K.loadModel(doc.root.mesh,{tolerances:'keep'});m=r.model;}
else{m=new K.Model({history:new K.MeshHistory({maxStackSize:cap})});for(let i=0;i<60;i++){const x=(i%10)*2,y=Math.floor(i/10)*2;await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[x,y,0],[x+1,y,0],[x+1,y+1,0],[x,y+1,0]]},height:1});}}
const q=K.query(m);const f=q.faceIds().find(id=>q.face(id).normal?.[2]>0.9);
const h=()=>{gc();gc();return process.memoryUsage().heapUsed};
let p=h();const o=[];
for(let n=0;n<11;n++){for(let i=0;i<50;i++){const r=await K.offset(m,{mode:'push',faceIds:[f],distance:i%2?-0.1:0.1});if(!r.ok)throw Error(r.error.message)}const c=h();o.push(((c-p)/50/1e3).toFixed(1));p=c}
console.log(cap,viaLoad?'loaded model':'built',"KB/edit per 50:",o.join(' '));
