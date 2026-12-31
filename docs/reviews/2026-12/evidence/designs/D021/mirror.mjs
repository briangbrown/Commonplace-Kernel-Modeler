const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'abcdefghijkl' });
const m = new K.Model(); await K.draw.cuboid(m,{base:{kind:'sector',center:[0,0,0],rim:[1,0,0],normal:[0,0,1],sweepDegrees:360},height:3});
await K.draw.line(m,{points:[[3,0,0],[4,0,1]]});
const soft=(model)=>{const s=JSON.parse(JSON.stringify(K.saveModel(model))); for(const h of s.mesh.halfEdges) h.isSoft=true; return K.loadModel({format:s.format,formatVersion:s.formatVersion,mesh:s.mesh}).model;};
const c=soft(m), style={...K.viewStyles.technical,vertexEmphasis:false};
const M={ plain:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1], mirrored:[-1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1], stretched:[2,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]};
for(const [n,matrix] of Object.entries(M)) for(const [w,x] of [['all',m],['soft',c]]){ const v=K.viewDrawing([{model:x,matrix}],{direction:[-1,1,-0.8],scale:10,style}); const o={}; for(const l of v.lines)o[l.layer+(l.curve?':'+l.curve.kind:'')]=(o[l.layer+(l.curve?':'+l.curve.kind:'')]||0)+1; console.log(n,w,o); }
// one large call against its outline pass
const bay=new K.Model(); for(let i=0;i<5;i++) await K.draw.cuboid(bay,{base:{kind:'rectangle',corners:[[i*.8,0,0],[i*.8+.5,0,0],[i*.8+.5,.4,0],[i*.8,.4,0]]},height:2.8});
const sb=soft(bay); const mk=(x)=>Array.from({length:400},(_,i)=>({model:x,matrix:[1,0,0,0,0,1,0,0,0,0,1,0,(i%20)*4.5,(Math.floor(i/20)%4)*5,Math.floor(i/80)*3,1]}));
for(const d of [[0,1,0],[-1,1,-.8]]) for(const [w,x] of [['all',bay],['soft',sb]]){const t=performance.now(); K.viewDrawing(mk(x),{direction:d,scale:10,page:{width:841,height:594},style}); console.log(d.join(),w,'12000 faces',Math.round(performance.now()-t),'ms')}
