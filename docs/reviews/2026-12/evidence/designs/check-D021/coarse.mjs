const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'abcdefghijkl' });
// sphere: half-disc revolved; does its silhouette depend on deviation, and is its flat pattern approximate?
const m=new K.Model(); let r=await K.revolve(m,{profile:{kind:'points',points:[[1,0,0],[0,0,1]]},axis:{origin:[0,0,0],direction:[0,0,1]},angle:2*Math.PI}).catch(e=>({ok:false,error:e}));
console.log('revolve',r.ok,r.error?.message);
const c=new K.Model(); await K.draw.cuboid(c,{base:{kind:'sector',center:[0,0,0],rim:[1,0,0],normal:[0,0,1],sweepDegrees:360},height:3});
await K.draw.cuboid(c,{base:{kind:'rectangle',corners:[[-3,-0.5,1],[3,-0.5,1],[3,0.5,1],[-3,0.5,1]]},height:1});
const style={...K.viewStyles.technical,vertexEmphasis:false};
for(const [n,model] of [['cyl',c]]) for(const d of [0.05,0.5,5]){const v=K.viewDrawing(model,{direction:[-1,1,-0.8],scale:1000,deviation:d,page:{width:20000,height:20000},style});console.log(n,d,'lines',v.lines.length,'curves',v.lines.filter(l=>l.curve).length,'max pts',Math.max(...v.lines.map(l=>l.points.length)),[...new Set(v.lines.map(l=>l.layer))]);}
