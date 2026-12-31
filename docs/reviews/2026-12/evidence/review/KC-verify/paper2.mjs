const B=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
const K=await import(B+'index.js'); await K.loadKernel();
const m=new K.Model(); const a=await K.draw.line(m,{points:[[5,0,0],[8,0,1]]}), b=await K.draw.line(m,{points:[[5,2,1],[8,2,0]]});
const r=await K.skin(m,{firstRailEdgeId:a.value.halfEdgeIds[0],secondRailEdgeId:b.value.halfEdgeIds[0]}); console.log(r.ok,(r.notices||[]).map(n=>n.code));
const f=K.query(m).faceIds(); console.log('exactOnly develop',K.query(m).develop(f[0],{exactOnly:true})?.ok);
console.log(K.unfold(m,f).islands.flatMap(i=>i.pieces).map(p=>({exact:p.exact,method:p.method,strain:p.strain})));
for (const exactOnly of [undefined,true]) { let p; try { p=K.paperModel(m,f,{paper:{size:'A3',orientation:'landscape'},...(exactOnly?{exactOnly}:{})}); } catch(e){console.log('threw',e.message);continue;}
 console.log('exactOnly',exactOnly,'pages',p.pages?.length,Object.keys(p).join()); if(p.pages?.length){ const s=Buffer.from(K.paperPdf(p,'t')).toString('latin1'); console.log([...s.matchAll(/\(((?:[^()\\]|\\.)*)\)\s*Tj/g)].map(x=>x[1]).join(' | ').slice(0,400)); console.log('pieces',JSON.stringify(p.pattern?.islands?.flatMap(i=>i.pieces)?.map(x=>({e:x.exact,s:x.strain})))); } }
