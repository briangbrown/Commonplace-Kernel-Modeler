import { open } from './browser.mjs';
import fs from 'node:fs';
const { page, close, errors } = await open({ query: '?sample' });
const ev = (f, a) => page.evaluate(f, a);
const out = (k, v) => console.log(k.padEnd(36), JSON.stringify(v));
await ev(()=>{ window.V=(x,y,z)=>new plumbline.THREE.Vector3(x,y,z); });
// section cut of the sample at y = 1.8 m, on clones: subtract the front half from every body
out('section feasibility (sample)', await ev(async()=>{
  const { K, doc, defOf, THREE } = plumbline; const t0=performance.now(); const placed=[]; const res=[]; let cutArea=0;
  const cutAt=1.8, bodies=[{model:doc.root.model,m:new THREE.Matrix4(),name:'root'},...doc.insts.map(i=>({model:defOf(i).part.model,m:i.matrix,name:defOf(i).name}))];
  for(const b of bodies){ const c=b.model.clone(); await K.move(c,{matrix:{elements:Array.from(b.m.elements)}});
    const half=new K.Model(); await K.draw.cuboid(half,{base:{kind:'rectangle',corners:[[-20,-20,-20],[20,-20,-20],[20,cutAt,-20],[-20,cutAt,-20]]},height:40});
    const r=await K.subtract(c,{other:half}); const q=K.query(c);
    let a=0; for(const f of q.faceIds()){const F=q.face(f); if(F.flat&&Math.abs(Math.abs(F.normal[1])-1)<1e-9&&Math.abs(q.position(F.outline[0])[1]-cutAt)<1e-6) a+=F.area;}
    cutArea+=a; res.push([b.name,r.ok||r.error.code,+a.toFixed(3)]); if(r.ok&&q.faceIds().length) placed.push({model:c}); }
  const t1=performance.now(); let svg=null,err=null; try{ const d=K.viewDrawing(placed,{direction:[0,1,0],up:[0,0,1],scale:1/50}); svg=K.paperPageSvg(d); }catch(e){err=e.message}
  window.__svg=svg; return {res,cutArea,subMs:Math.round(t1-t0),drawMs:Math.round(performance.now()-t1),err}; }));
const svg=await ev(()=>window.__svg); if(typeof svg==='string') fs.writeFileSync('section.svg',svg);
// mirrored instance: STEP export
out('STEP with a mirrored group', await ev(async()=>{ const i=plumbline.doc.insts[1]; await plumbline.ops.transform('Mirror',{ids:[],insts:[i]},new plumbline.THREE.Matrix4().makeScale(-1,1,1)); const t=await plumbline.exportText('step'); return [!!t,document.querySelector('#status').textContent]; }));
// wall strip from an open path; revolve; far-from-origin
out('kernel: chain offset + push', await ev(async()=>{ const {K}=plumbline; const m=new K.Model(); const p=await K.draw.line(m,{points:[[0,0,0],[6,0,0],[6,4,0],[10,4,0]]}); const r=await K.offset(m,{mode:'chain',edgeIds:p.value.halfEdgeIds,distance:.2}); const q=K.query(m); const f=q.faceIds(); const u=await K.offset(m,{mode:'push',faceIds:[f[0]],distance:3}); return [r.ok,f.length,u.ok,q.massProperties().volume,(14*.2)*3, q.bodies()[0].closed]; }));
out('kernel: revolve dome/ring', await ev(async()=>{ const {K}=plumbline; const m=new K.Model(); const p=await K.draw.line(m,{points:[[2,0,0],[3,0,0],[3,0,2],[2,0,2]],closed:true}); const r=await K.revolve(m,{profile:{kind:'face',faceId:p.created.faces[0]},axis:{from:[0,0,0],to:[0,0,1]},degrees:360}); return [r.ok,K.query(m).massProperties().volume,Math.PI*5*2]; }));
await ev(()=>plumbline.commands.new());
out('box 400 km from origin', await ev(async()=>{ const X=400000,Y=5200000; const r=await plumbline.ops.rectangle([V(X,Y,0),V(X+10,Y,0),V(X+10,Y+.2,0),V(X,Y+.2,0)]); if(!r) return document.querySelector('#status').textContent; const p=await plumbline.ops.push(r.faces[0],3); const g=plumbline.doc.root.geo; const xs=new Set(),ys=new Set(); for(let i=0;i<g.pos.length;i+=3){xs.add(g.pos[i]);ys.add(g.pos[i+1])} return {push:!!p,vol:plumbline.stats().volumeFt3*.3048**3,expect:6,ys:[...ys],xs:[...xs],s:document.querySelector('#status').textContent}; }));
await ev(()=>plumbline.commands.new());
// union of 3 groups / subtract tool path
out('boolean with 3 groups', await ev(async()=>{ for(const x of [0,1,2]){ const r=await plumbline.ops.rectangle([V(x*1.5,0,0),V(x*1.5+1,0,0),V(x*1.5+1,1,0),V(x*1.5,1,0)]); await plumbline.ops.push(r.faces[0],1); plumbline.commands['select-all'](); plumbline.selection.insts.clear(); await plumbline.ops.makeGroup(); } plumbline.commands['select-all'](); await plumbline.commands['g-union'](); return [plumbline.doc.insts.length, document.querySelector('#status').textContent]; }));
// keyboard: copy/paste, hide
await page.keyboard.press('Control+c'); await page.keyboard.press('Control+v'); await page.waitForTimeout(500); out('after ctrl C, V', await ev(()=>plumbline.doc.insts.length));
console.log(errors); await close();
