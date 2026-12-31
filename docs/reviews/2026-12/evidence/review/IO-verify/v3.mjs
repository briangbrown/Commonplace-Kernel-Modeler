// mirrored matrix, STL writer option, colours: light re-run on published 0.2.0
const P=import.meta.dirname + '/../IO/pkgs/node_modules/@commonplace-technologies/';
const K=await import(P+'kernel/index.js'),{writeStl,readStl}=await import(P+'kernel-stl/index.js'),{writeStep}=await import(P+'kernel-step/index.js');await K.loadKernel();
const m=new K.Model();const c=await K.draw.circle(m,{center:[0,0,0],radius:5,normal:[0,0,1]});await K.offset(m,{mode:'push',faceIds:[c.created.faces[0]],distance:2});
for(const d of [undefined,5,.5])console.log('writeStl r=5m dev',d,writeStl([{model:m}],{units:'mm',maxDeviation:d}).bytes.length);
const doc=K.saveModel(m);const f=K.query(m).faceIds();const faces=doc.faces||doc.mesh?.faces;console.log('faces key',!!faces);for(const x of faces)x.color='#a8482e';const m2=K.loadModel(doc,{tolerances:'keep'}).model;const t=writeStep([{model:m2}]).text;console.log('styled',(t.match(/STYLED_ITEM/g)||[]).length,(t.match(/COLOUR_RGB/g)||[]).length);
const a=writeStl([{model:m}],{units:'mm'}).bytes;for(const o of [{unit:'m'},{units:'m'},{}]){const r=await readStl(a,o);if(!r.bodies?.length){console.log(JSON.stringify(o),r.ok,r.code,r.message||r.error?.message);continue}const b=K.query(r.bodies[0].model).bounds();console.log(JSON.stringify(o),(b.max[0]-b.min[0]).toFixed(2))}
// a face colour through an edit
const q=K.query(m2);const top=q.faceIds().find(i=>q.face(i).normal?.[2]>.9);await K.offset(m2,{mode:'push',faceIds:[top],distance:1});console.log('colour after push',q.faceIds().map(i=>q.face(i).color));
