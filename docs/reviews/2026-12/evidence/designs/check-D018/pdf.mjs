import zlib from 'node:zlib';
const base=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/';
const K=await import(base+'kernel/index.js');await K.loadKernel({writer:'abcdefghijkn'});
const m=new K.Model();await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]]},height:1});
const go=(c)=>{const s=structuredClone(K.saveModel(m));if(c)for(const f of s.mesh.faces)f.color=c;const r=K.loadModel({format:s.format,formatVersion:s.formatVersion,mesh:s.mesh});const pm=K.paperModel(r.model);const pdf=K.paperPdf(pm);const t=typeof pdf==='string'?pdf:Buffer.from(pdf).toString('latin1');return [t.length,(t.match(/1 0 0 rg/g)||[]).length,(t.match(/ rg/g)||[]).length,Object.keys(pm.pages?.[0]||{}).join()]};
console.log(go(null),go('#ff0000'));
