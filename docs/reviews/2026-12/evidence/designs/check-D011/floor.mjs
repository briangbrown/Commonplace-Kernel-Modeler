const N=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js';
const O=new URL('./k016/package/index.js',import.meta.url).href;
const A=await import(N); await A.loadKernel();
const B=await import(O); if(B.loadKernel) await B.loadKernel();
const m=new A.Model({history:new A.MeshHistory()});

const r=await A.draw.cuboid(m,{base:{kind:'rectangle',corners:[[0,0,0],[4,0,0],[4,3,0],[0,3,0]]},height:2}); console.log('draw',r.ok);
const full=A.saveModel(m); const w={format:full.format,formatVersion:full.formatVersion,mesh:full.mesh};
const t=JSON.stringify(w.mesh);
const same=A.loadModel(JSON.parse(JSON.stringify(w)),{tolerances:'keep'});
console.log('0.2.0 self equal', JSON.stringify(A.saveModel(same.model).mesh)===t);
console.log('old exports', !!B.saveModel, !!B.loadModel);
const o=(B.loadModel||B.loadMesh)(JSON.parse(JSON.stringify(w)),{tolerances:'keep'}); console.log('old loads',o.ok,o.error);
const s=(B.saveModel||B.saveMesh)(o.model||o.mesh); const u=JSON.stringify(s.mesh);
console.log('0.1.6 resave equal',u===t,t.length,u.length,Object.keys(full.mesh),Object.keys(s.mesh));
