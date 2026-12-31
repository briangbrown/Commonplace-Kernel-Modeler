import fs from 'node:fs';
const O=import.meta.dirname + '/../IO/', P=O+'pkgs/node_modules/@commonplace-technologies/';
const b=fs.readFileSync(O+'out/sample.glb');const n=b.readUInt32LE(12);const j=JSON.parse(b.subarray(20,20+n));console.log('GLB root',JSON.stringify(j.nodes.filter(x=>x.children)),'post meshes',j.nodes.filter(x=>x.name==='Post').map(x=>x.mesh));
const K=await import(P+'kernel/index.js'),X=await import(P+'kernel-dxf/index.js');await K.loadKernel();
const f=JSON.parse(fs.readFileSync(O+'out/sample.plumbline.json'));const lm=m=>K.loadModel(m,{tolerances:'keep'}).model;const defs=new Map(f.defs.map(d=>[d.id,lm(d.mesh)]));
const view=[{model:lm(f.root.mesh)},...f.insts.map(i=>({model:defs.get(i.defId),matrix:i.matrix}))];
const box=async t=>{const r=await X.readDxf(t);const d=r.drawing;let x0=1/0,x1=-1/0;const L=t.split(/\r?\n/);let ent=false;for(let i=0;i+1<L.length;i+=2){if(L[i+1]==='ENTITIES')ent=true;if(ent&&['10','11'].includes(L[i].trim())){const x=+L[i+1];x0=Math.min(x0,x);x1=Math.max(x1,x)}}return{read:r.ok,err:r.ok?undefined:JSON.stringify(r).slice(0,150),units:d?.units,n:d?.entities?.length,width:+(x1-x0).toFixed(3),ins:(t.match(/\$INSUNITS\r?\n\s*70\r?\n\s*(\d+)/)||[])[1]}};
for(const o of [{page:{width:420,height:297}},{page:{width:420,height:297},scale:20},{page:{width:9000,height:7000},scale:1000}]){const v=K.viewDrawing(view,{direction:[0,1,0],style:'cad',hidden:'dashed',...o});console.log('DXF',JSON.stringify(o),v.view.scale,JSON.stringify(await box(X.writeDxf(X.paperPageDxf(v)).text)))}
let lo=1/0,hi=-1/0;for(const p of view){const q=K.query(p.model),bb=q.bounds();const dx=p.matrix?p.matrix[12]:0;lo=Math.min(lo,bb.min[0]+dx);hi=Math.max(hi,bb.max[0]+dx)}console.log('model width m',hi-lo);
