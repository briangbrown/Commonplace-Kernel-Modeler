const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
import fs from 'node:fs'; import { createRequire } from 'node:module';
await K.loadKernel({ writer: 'abcdefghijkl' });
const m = new K.Model(); const box = async (c,s)=>{const [x,y,z]=c,[w,d,h]=s; await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]]},height:h})};
await box([0,0,0],[6,4,3]); await box([3,-3,0],[1,1,5]); await K.draw.cuboid(m,{base:{kind:'sector',center:[12,2,0],rim:[13,2,0],normal:[0,0,1],sweepDegrees:360},height:3});
// a window recess in the front wall
const q=K.query(m); const front=q.faceIds().find(f=>{const F=q.face(f);return F.flat&&F.normal[1]<-0.9&&Math.abs(F.area-18)<1e-6});
const r=await K.draw.rectangle(m,{corners:[[1,0,1],[2.5,0,1],[2.5,0,2],[1,0,2]]}); const win=r.created.faces[0]; const pu=await K.offset(m,{mode:'push',faceIds:[win],distance:-0.2}); console.log('recess',pu.ok);
const softCopy=(model)=>{const s=JSON.parse(JSON.stringify(K.saveModel(model))); for(const h of s.mesh.halfEdges) h.isSoft=true; const r=K.loadModel({format:s.format,formatVersion:s.formatVersion,mesh:s.mesh}); return r;};
const style={...K.viewStyles.technical,vertexEmphasis:false}; const c=await softCopy(m); console.log('load',c.ok,c.error?.message, 'soft', K.query(c.model).edge?.(K.query(c.model).edgeIds()[0])?.soft);
for (const [n,direction] of [['front',[0,1,0]],['axon',[-1,1,-0.8]]]) {
 const o={direction,scale:15,page:{width:297,height:140},style}; const a=K.viewDrawing(m,o), b=K.viewDrawing(c.model,o);
 const cnt=(v)=>{const x={};for(const l of v.lines)x[l.layer]=(x[l.layer]||0)+1;return x}; console.log(n,'all',cnt(a),'outlines only',cnt(b), 'same origin', a.view.origin+''===b.view.origin+'');
 const page={...a,lines:[...a.lines,...b.lines.map(l=>({...l,layer:'cut'}))],pens:{...a.pens,visible:{width:0.18,color:'#000000',dash:[]},silhouette:{width:0.18,color:'#000000',dash:[]},cut:{width:0.7,color:'#c02000',dash:[]}}};
 fs.writeFileSync(`w-${n}.svg`,K.paperPageSvg(page));
}
const {chromium}=createRequire(process.env.PLUMBLINE + '/')('playwright'); const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1000,height:950}});
await p.setContent('<body style="margin:0;background:#fff">'+['front','axon'].map(n=>fs.readFileSync(`w-${n}.svg`,'utf8').replace('<svg ','<svg style="width:1000px;height:470px" ')).join('')); await p.screenshot({path:'w.png'}); await b.close();
