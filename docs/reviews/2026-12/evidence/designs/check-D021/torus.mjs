const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'abcdefghijkl' });
const m=new K.Model(); let c=await K.draw.circle(m,{center:[3,0,0],radius:1,normal:[0,1,0]}); console.log(c.ok,c.error?.message);
let r=await K.revolve(m,{profile:{kind:'face',faceId:c.created.faces[0]},axis:{from:[0,0,0],to:[0,0,1]},degrees:360}); console.log('revolve',r.ok,r.error?.message);
const p=K.paperModel(m,undefined,{paper:{size:'A3',orientation:'landscape'}}); console.log(Object.keys(p.pattern),'pages',p.pages.length,'refused',p.pattern.refused?.map(x=>x.code)); for(const x of (p.pattern.islands.flatMap(i=>i.pieces||i.faces||[i]))) console.log(x.exact,x.method,x.strain);
// outlines and full-size check on the torus
const s=JSON.parse(JSON.stringify(K.saveModel(m))); for(const h of s.mesh.halfEdges) h.isSoft=true; const l=await K.loadModel({format:s.format,formatVersion:s.formatVersion,mesh:s.mesh});
for(const d of [[0,1,0],[-1,1,-0.8]]){const cnt=(v)=>{const x={};for(const l of v.lines)x[l.layer]=(x[l.layer]||0)+1;return x};console.log(cnt(K.viewDrawing(m,{direction:d})),cnt(K.viewDrawing(l.model,{direction:d})));}
const q=K.query(m); console.log('faces',q.faceIds().length,'edges',q.edgeIds().length,'soft',q.edgeIds().filter(e=>q.edge(e).soft).length);
const fs=await import('node:fs'); fs.writeFileSync('ring.svg',K.paperPageSvg(K.viewDrawing(m,{direction:[-1,1,-0.8]})));
const {createRequire}=await import('node:module'); const {chromium}=createRequire(process.env.PLUMBLINE + '/')('playwright'); const b=await chromium.launch(); const p2=await b.newPage({viewport:{width:900,height:640}}); await p2.setContent('<body style="margin:0;background:#fff">'+fs.readFileSync('ring.svg','utf8')); await p2.screenshot({path:'ring.png'}); await b.close();
