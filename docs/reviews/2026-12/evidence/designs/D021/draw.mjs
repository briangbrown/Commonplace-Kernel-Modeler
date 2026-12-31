const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'abcdefghijkl' });
const box = async (m, [x,y,z],[w,d,h]) => { const r = await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]]},height:h}); if(!r.ok) throw new Error(r.error.message); };
const T = (x,y,z) => [1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1];
// "bay": a wall slab with four separate boxes standing on it like posts: 30 faces, placed on a facade grid, several rows deep.
const bay = new K.Model();
for (let i=0;i<5;i++) await box(bay,[i*0.8,0,0],[0.5,0.4,2.8]);
const faces = K.query(bay).faceIds().length;
const mem = () => Math.round(process.memoryUsage().rss/1e6);
const style = {...K.viewStyles.technical, vertexEmphasis:false};
const dirs = { front:[0,1,0], top:[0,0,-1], axon:[-1,1,-0.8] };
const [,, only, max='800'] = process.argv;
for (const n of (process.argv[4]?process.argv[4].split(',').map(Number):[20,80,200,400,800,2000,6700]).filter(n=>n<=+max)) for (const [name,direction] of Object.entries(dirs)) {
  if (only && only!==name) continue;
  const cols=Math.ceil(Math.sqrt(n)), rows=Math.ceil(n/cols/4);
  const bodies=[]; for(let i=0;i<n;i++) bodies.push({model:bay,matrix:T((i%cols)*4.5,(Math.floor(i/cols)%4)*5,Math.floor(i/cols/4)*3)});
  const t=performance.now(); const v=K.viewDrawing(bodies,{direction,scale:10,page:{width:841,height:594},style});
  const ms=performance.now()-t; const s=K.paperPageSvg(v), p=K.paperPagesPdf([v],'x');
  console.log(name,'bodies',n,'placed faces',n*faces,'ms',Math.round(ms),'lines',v.lines.length,'fills',v.fills.length,'svgKB',Math.round(s.length/1e3),'pdfKB',Math.round(p.length/1e3),'rssMB',mem());
}
