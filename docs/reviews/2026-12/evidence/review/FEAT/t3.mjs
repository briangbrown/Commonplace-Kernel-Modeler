import { open } from './browser.mjs';
import fs from 'node:fs';
const { page, close, errors, at, click, idle } = await open({ query: '?sample' });
const ev = (f, a) => page.evaluate(f, a);
const out = (k, v) => console.log(k.padEnd(30), JSON.stringify(v));
await ev(()=>{ window.V=(x,y,z)=>new plumbline.THREE.Vector3(x,y,z); });
const svg=await ev(async()=>{ const {K,doc,defOf,THREE}=plumbline; const placed=[]; const cutAt=1.8;
 for(const b of [{model:doc.root.model,m:new THREE.Matrix4()},...doc.insts.map(i=>({model:defOf(i).part.model,m:i.matrix}))]){ const c=b.model.clone(); await K.move(c,{matrix:{elements:Array.from(b.m.elements)}});
  const half=new K.Model(); await K.draw.cuboid(half,{base:{kind:'rectangle',corners:[[-20,-20,-20],[20,-20,-20],[20,cutAt,-20],[-20,cutAt,-20]]},height:40});
  const r=await K.subtract(c,{other:half}); if(r.ok) placed.push({model:c}); }
 const d=K.viewDrawing(placed,{direction:[0,1,0],scale:20,page:{width:297,height:210}}); return [K.paperPageSvg(d),placed.length,d.view.scale]; });
fs.writeFileSync('section.svg',svg[0]); out('section svg',[svg[0].length,svg[1],svg[2]]);
const p2=await page.context().newPage(); await p2.setContent(svg[0]); await p2.screenshot({path:'section.png'}); await p2.close();
// wheel zoom at the front wall, right of the door: does the eye ever pass through it?
await ev(()=>plumbline.setView('front')); const s=await at([10/3.281,0,1.2]); await page.mouse.move(s.x,s.y); for(let i=0;i<60;i++) await page.mouse.wheel(0,-240); await page.waitForTimeout(800);
out('eye after 60 wheel steps', await ev(()=>plumbline.camera()));
// what the kernel can do that no tool reaches
out('kernel probes', await ev(async()=>{ const {K}=plumbline; const o={}; let m=new K.Model(),q=K.query(m);
 await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[0,0,0],[2,0,0],[2,2,0],[0,2,0]]},height:1}); const e=q.pickEdge([1,-5,1],[0,1,0],.01).edgeId; let r=await K.fillet(m,{kind:'edge',edgeId:e,radius:.2}); o.fillet=[r.ok,q.massProperties().volume,4-(.04-Math.PI*.01)*2];
 m=new K.Model(); q=K.query(m); r=await K.draw.ellipse(m,{center:[0,0,0],axis:[.8,0,0],secondRadius:.4}); o.ellipse=[r.ok,q.faceIds().length]; r=await K.draw.curve(m,{controls:[[6,5,0],[7,6,0],[8,4,0],[9,5,0]]}); o.bezier=r.ok;
 m=new K.Model(); q=K.query(m); const f=await K.draw.rectangle(m,{corners:[[0,-.1,-.1],[0,.1,-.1],[0,.1,.1],[0,-.1,.1]]}); const l=await K.draw.line(m,{points:[[0,0,0],[2,0,0]]}); const a=await K.draw.arc(m,{start:[2,0,0],through:[2+Math.SQRT1_2,1-Math.SQRT1_2,0],end:[3,1,0]}); r=await K.sweep(m,{profileFaceId:f.created.faces[0],pathEdgeIds:[...l.value.halfEdgeIds,...(a.value.halfEdgeIds||[a.created.halfEdges[0]])]}); o.sweepArc=[r.ok,r.error?.message,q.massProperties()?.volume,.04*(2+Math.PI/2),q.bodies()[0]?.closed];
 m=new K.Model(); q=K.query(m); const t=await K.draw.line(m,{points:[[0,0,0],[1,0,0]]}); await K.draw.line(m,{points:[[0,3,1],[1,3,2]]}); const es=q.edgeIds(); r=await K.skin(m,{firstRailEdgeId:es[0],secondRailEdgeId:es[1]}); o.skin=r.ok; return o; }));
console.log(errors); await close();
const ph = await open({ query: '?sample', context: { viewport:{width:390,height:800}, hasTouch:true, isMobile:true } });
out('phone', await ph.page.evaluate(()=>({side:getComputedStyle(document.querySelector('#side')).display,status:getComputedStyle(document.querySelector('#status')).display,topOverflow:document.querySelector('#top').scrollWidth}))); await ph.close();
