const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const DXF = await import(import.meta.dirname + '/../../review/IO/pkgs/node_modules/@commonplace-technologies/kernel-dxf/index.js');
import fs from 'node:fs';
await K.loadKernel({ writer: 'abcdefghijkl' });
const box = async (m, [x,y,z],[w,d,h]) => { const r = await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]]},height:h}); if(!r.ok) throw new Error(r.error.message); };
const m = new K.Model(); await box(m,[0,0,0],[6,4,3]); await box(m,[8,0,0],[1,1,5]);
await K.draw.cuboid(m,{base:{kind:'sector',center:[12,2,0],rim:[13,2,0],normal:[0,0,1],sweepDegrees:360},height:3});
const style = {...K.viewStyles.technical, vertexEmphasis:false};
const extent = (v)=>{let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const l of v.lines)for(const [x,y] of l.points){a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);d=Math.max(d,y)}return [(b-a).toFixed(4),(d-c).toFixed(4)]};
// 1. one drawing at full size against one at 1:100
for (const direction of [[0,1,0],[0,0,-1],[-1,1,-0.8]]) {
  const a=K.viewDrawing(m,{direction,scale:10,page:{width:420,height:297},style});
  const b=K.viewDrawing(m,{direction,scale:1000,page:{width:42000,height:29700},style,deviation:5});
  const cnt=(v)=>{const o={};for(const l of v.lines)o[l.layer+(l.curve?':'+l.curve.kind:'')]=(o[l.layer+(l.curve?':'+l.curve.kind:'')]||0)+1;return o};
  const near=a.lines.every(l=>b.lines.some(k=>k.layer===l.layer&&k.points.length===l.points.length&&k.points.every((p,i)=>Math.hypot((p[0]-b.view.origin[0])/100-(l.points[i][0]-a.view.origin[0]),(p[1]-b.view.origin[1])/100-(l.points[i][1]-a.view.origin[1]))<1e-3)));
  console.log('1',direction,cnt(a),cnt(b),'extent',extent(a),extent(b),'same',near);
  const d=DXF.writeDxf(DXF.paperPageDxf(b)); const r=await DXF.readDxf(d.text);
  const kinds={};for(const e of r.drawing.entities)kinds[e.kind]=(kinds[e.kind]||0)+1; console.log('  dxf',d.ok,r.drawing.units,kinds,r.drawing.layers.map(l=>l.name).join());
}
// 2. keys on a view's lines
const v=K.viewDrawing(m,{direction:[-1,1,-0.8],scale:10,page:{width:420,height:297},style});
console.log('2 line keys',[...new Set(v.lines.flatMap(l=>Object.keys(l)))],'fill keys',Object.keys(v.fills[0]),'regions',v.regions.length);
// 3. text
const page={...v,texts:[{kind:'page',text:'Élévation sud “A” 1:100 Ωж',at:[100,20],size:5,degrees:0}]};
const pdf=K.paperPagesPdf([page],'Maison Lévêque'); console.log('3 pdf text',pdf.match(/\(([^)]*)\) Tj/)[1],'title',pdf.match(/\/Title \(([^)]*)\)/)[1],'embedded font',/FontFile/.test(pdf));
console.log('  svg text',K.paperPageSvg(page).match(/<text[^>]*>[^<]*<\/text>/)[0]);
const d3=DXF.writeDxf(DXF.paperPageDxf(page)); console.log('  dxf ledger',JSON.stringify(d3.ledger));
// 4. outlines by a copy whose edges are all soft
const saved=K.saveModel(m); const s=JSON.parse(JSON.stringify(saved)); console.log('4 saved keys',Object.keys(s),Object.keys(s.mesh),JSON.stringify((s.mesh.halfEdges||[])[0]).slice(0,300));
for (const h of s.mesh.halfEdges) h.soft=true;
const c=new K.Model(); let lm=K.loadModel; let r=await lm({format:s.format,formatVersion:s.formatVersion,mesh:s.mesh}); const soft=r.model||r.value?.model||r; console.log('  load',Object.keys(r).slice(0,8));
const o=K.viewDrawing(soft,{direction:[-1,1,-0.8],scale:10,page:{width:420,height:297},style});
const all={};for(const l of v.lines)all[l.layer]=(all[l.layer]||0)+1;const oo={};for(const l of o.lines)oo[l.layer]=(oo[l.layer]||0)+1; console.log('  all',all,'soft copy',oo);
fs.writeFileSync('all.svg',K.paperPageSvg(v));fs.writeFileSync('outline.svg',K.paperPageSvg({...o,fills:[],pens:{...o.pens,silhouette:{width:1,color:'#c02000',dash:[]}}}));
// 5. flat pattern
const pm=K.paperModel(m,undefined,{paper:{size:'A3',orientation:'landscape'}}); console.log('5 keys',Object.keys(pm),'scale',pm.scale,'texts',pm.pages[0].texts.filter(t=>t.kind==='page'),'piece',Object.keys(pm.pattern.islands[0].pieces[0]),'parts',pm.numbering.parts);
const a=await K.draw.line(new K.Model(),{points:[[0,0,0],[1,0,0]]});
const tw=new K.Model(); const e1=await K.draw.line(tw,{points:[[0,0,0],[3,0,1]]}),e2=await K.draw.line(tw,{points:[[0,2,1],[3,2,0]]}); const sk=await K.skin(tw,{firstRailEdgeId:e1.value.halfEdgeIds[0],secondRailEdgeId:e2.value.halfEdgeIds[0]});
const pt=K.paperModel(tw); const pc=pt.pattern.islands[0].pieces[0]; console.log('  twisted',pc.exact,pc.method,pc.strain,pt.pages[0].texts.map(t=>t.kind+':'+t.text),'region part',pt.pages[0].regions[0]?.part);
// 6. named sizes and scales tried by fit
console.log('6 doc scale of small box', K.paperModel(m,undefined,{scale:0.01,paper:{size:{width:609.6,height:914.4}}}).pages.length);
