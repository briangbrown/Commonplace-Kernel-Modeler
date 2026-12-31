// Operation-level attacks through window.plumbline in the real page
import { open } from './browser.mjs';
import fs from 'node:fs';
const { page, close, errors } = await open({ query: '?empty' });
await page.evaluate(() => {
  const P = plumbline, F = 0.3048; window.F = F; window.V = (x,y,z)=>new P.THREE.Vector3(x*F,y*F,z*F);
  window.empty = async () => { P.setTool('select'); await P.commands.new(); P.history.undo.length = 0; P.history.redo.length=0; };
  window.rect = (x0,y0,x1,y1,z=0) => P.ops.rectangle([V(x0,y0,z),V(x1,y0,z),V(x1,y1,z),V(x0,y1,z)]);
  window.st = () => document.querySelector('#status').textContent;
  window.face = (pred, part=P.ctx().part) => part.q.faceIds().find((f)=>pred(part.q.face(f), f));
  window.nrm = (x,y,z) => (f)=> f.flat && Math.abs(f.normal[0]-x)+Math.abs(f.normal[1]-y)+Math.abs(f.normal[2]-z)<1e-6;
  window.box = async (x0,y0,x1,y1,h,z=0) => { const r = await rect(x0,y0,x1,y1,z); const f=r.faces[0]; const up=P.ctx().part.q.face(f).normal[2]; await P.ops.push(f, h*F*(up>0?1:-1)); };
  window.groupAll = async () => { P.commands['select-all'](); return (await P.ops.makeGroup())?.inst; };
  window.vol = (part) => { const m=part.q.massProperties(); return m? +(m.volume/F**3).toFixed(3):null; };
  window.edit = (inst) => { P.state.editInst = inst; P.selection.insts.clear(); P.syncView(); };
  window.panel = () => document.querySelector('#info').innerText.replace(/\n/g,' ');
  window.sel = (o) => { P.selection.faces.clear(); P.selection.edges.clear(); P.selection.insts.clear(); for (const f of o.faces||[]) P.selection.faces.add(f); for (const e of o.edges||[]) P.selection.edges.add(e); for (const i of o.insts||[]) P.selection.insts.add(i); P.syncView(); };
});
const T = async (name, fn) => { const n=errors.length; let r; try { r = await page.evaluate(fn); } catch (e) { r = 'THROW ' + e.message.slice(0,300); } console.log('\n## '+name+'\n'+JSON.stringify(r)+(errors.length>n?'\n  ERR '+errors.slice(n).map(x=>x.slice(0,160)).join(' | '):'')); };

await T('stretch group 2x in Y: panel, circle, push, offset', async () => {
  await empty(); await box(0,0,4,4,4); const g = await groupAll(); const P=plumbline, out={};
  await P.ops.transform('Scale',{insts:[g]}, new P.THREE.Matrix4().makeScale(1,2,1)); // world 4 x 8 x 4 = 128
  sel({insts:[g]}); out.groupPanel=panel(); edit(g); out.inside=panel();
  const top=face(nrm(0,0,1)); sel({faces:[top]}); out.topAreaShouldBe32=panel();
  const side=face(nrm(1,0,0)); sel({faces:[side]}); out.sideAreaShouldBe32=panel();
  const e=P.ctx().part.q.edgeIds().find(id=>{const x=P.ctx().part.q.edge(id),a=P.ctx().part.q.position(x.start),b=P.ctx().part.q.position(x.end);return Math.abs(a[1]-b[1])>0.5;}); sel({edges:[e]}); out.yEdgeShouldBe8=panel();
  await P.ops.circle(V(2,4,4), 1*F, V(0,0,1).normalize(), top);
  const bx=new P.THREE.Box3(); const q=P.ctx().part.q; const c=q.edgeIds().find(id=>q.edge(id).curve!=='line'); if(c){for(let i=0;i<=32;i++){const p=q.edgePointAt(c,i/32); if(p) bx.expandByPoint(new P.THREE.Vector3(...p).applyMatrix4(g.matrix));} const s=bx.getSize(new P.THREE.Vector3()); out.circleWorldSizeFt=[s.x/F,s.y/F].map(v=>+v.toFixed(3));} 
  P.commands['exit-group'](); return out; });
await T('sloped face in stretched group: normal and push distance', async () => {
  await empty(); const P=plumbline; await box(0,0,4,4,4); let q=P.ctx().part.q; const te=q.edgeIds().filter(id=>{const x=q.edge(id);return [x.start,x.end].every(v=>{const p=q.position(v);return Math.abs(p[2]-4*F)<1e-6&&Math.abs(p[1])<1e-6;});});
  await P.ops.transform('Move',{ids:te}, new P.THREE.Matrix4().makeTranslation(0,0,3*F)); const g=await groupAll();
  await P.ops.transform('Scale',{insts:[g]}, new P.THREE.Matrix4().makeScale(1,3,1)); edit(g); q=P.ctx().part.q;
  const f=face(x=>x.flat&&Math.abs(x.normal[1])>0.1&&Math.abs(x.normal[2])>0.1); const n=q.face(f).normal;
  const wrong=new P.THREE.Vector3(...n).transformDirection(g.matrix), right=new P.THREE.Vector3(...n).applyNormalMatrix(new P.THREE.Matrix3().getNormalMatrix(g.matrix)).normalize();
  const o=q.face(f).outline.map(v=>new P.THREE.Vector3(...q.position(v)).applyMatrix4(g.matrix));
  const r={angleErrorDeg:+(Math.acos(Math.min(1,wrong.dot(right)))*180/Math.PI).toFixed(1), trueNormalPlaneCheck:+o[1].clone().sub(o[0]).dot(right).toFixed(6), appNormalOffPlane:Math.max(...o.map(p=>Math.abs(p.clone().sub(o[0]).dot(wrong)))).toFixed(3)};
  P.commands['exit-group'](); return r; });
await T('mirrored instance: panel, explode, union, STEP/STL, edit', async () => {
  const P=plumbline, out={}; const M=new P.THREE.Matrix4().makeScale(-1,1,1);
  const mk=async()=>{ await empty(); await box(1,0,5,4,4); const g=await groupAll(); g.matrix.copy(M); P.syncView(); return g; };
  let g=await mk(); sel({insts:[g]}); out.panel=panel(); const s=await P.exportText('step'); out.step=s?s.length:st(); 
  const e=await P.ops.explode(g); out.explode=e?[vol(P.doc.root),P.stats().problems,P.stats().bodies]:st();
  g=await mk(); await box(0,0,2,2,2); const h=await groupAll(); const u=await P.ops.boolean('unite',g,h); out.unite=u===null?st():[vol(P.defOf(g).part), P.K.validate(P.defOf(g).part.model).problems.length];
  g=await mk(); edit(g); const f=face(nrm(1,0,0)); await P.ops.push(f,1*F); out.pushInside=[vol(P.ctx().part)]; const r=await P.ops.rectangle([V(-4,1,4),V(-2,1,4),V(-2,3,4),V(-4,3,4)]); out.rectInside=r&&r.faces.length; P.commands['exit-group'](); return out; });
await T('ring push: floor split by a line; half of a split rectangle; two-hole', async () => {
  const P=plumbline,out={}; await empty(); let r=await rect(0,0,20,14); let i=await P.ops.inset(r.faces[0],0.5*F); const inner=i.ids[0];
  await P.ops.line([V(10,.5,0),V(10,13.5,0)]); let q=P.doc.root.q; const ring=face(f=>f.holes.length>0); out.facesBefore=q.faceIds().length; 
  let up=q.face(ring).normal[2]; await P.ops.push(ring,9*F*Math.sign(up)); out.splitFloor={status:st(),stats:P.stats()};
  const wall=face(f=>f.flat&&f.normal[1]<-0.9&&f.area>50*F*F); if(wall){ const w=await P.ops.rectangle([V(4,0,3),V(8,0,3),V(8,0,7),V(4,0,7)]); const wf=w?.faces?.[0]; if(wf){const n=q.face(wf).normal; const c=await P.ops.push(wf,-0.5*F*(n[1]<0?1:-1)); out.windowInSplitFloor=c?P.stats():st();} else out.w=st(); }
  await empty(); await rect(0,0,10,10); await P.ops.line([V(5,0,0),V(5,10,0)]); const hf=P.doc.root.q.faceIds()[0]; await P.ops.push(hf,3*F); out.half={status:st(),stats:P.stats()};
  // now draw a window on its wall
  q=P.doc.root.q; const s0=face(f=>f.flat&&Math.abs(f.normal[1])>.9); const w2=await P.ops.rectangle([V(1,0,1),V(2,0,1),V(2,0,2),V(1,0,2)]); out.halfWin=w2?.faces?.length; if(w2?.faces?.length){const z=await P.ops.push(w2.faces[0],-0.5*F); out.halfWinPush=z?[P.stats().volumeFt3,P.stats().bodies,P.stats().problems]:st();}
  return out; });
await T('inset: face with a hole, circle face, L face, too big, outward on ground, on box top', async () => {
  const P=plumbline,out={}; await empty(); let r=await rect(0,0,10,10); await rect(3,3,6,6); let q=P.doc.root.q; let outer=face(f=>f.holes.length>0); let i=await P.ops.inset(outer,0.5*F); out.hole=i?{ids:i.ids.length,stats:P.stats().counts,areas:q.faceIds().map(f=>+(q.face(f).area/F/F).toFixed(2)),p:P.stats().problems}:st();
  await empty(); const c=await P.ops.circle(V(0,0,0),3*F,V(0,0,1)); i=await P.ops.inset(c.faces[0],1*F); q=P.doc.root.q; out.circle=i?{areas:q.faceIds().map(f=>+(q.massProperties({faceIds:[f]}).area/F/F).toFixed(2))}:st();
  await empty(); r=await rect(0,0,4,4); i=await P.ops.inset(r.faces[0],3*F); out.tooBig=i?P.stats():st(); 
  i=await P.ops.inset(P.doc.root.q.faceIds()[0],-1*F); q=P.doc.root.q; out.outward=i?{areas:q.faceIds().map(f=>+(q.face(f).area/F/F).toFixed(2)),ids:i.ids.length}:st();
  await empty(); await box(0,0,4,4,4); i=await P.ops.inset(face(nrm(0,0,1)),-1*F); out.boxOutward=i?P.stats():st(); 
  await empty(); await box(0,0,4,4,4); i=await P.ops.inset(face(nrm(0,0,1)),1*F); await P.ops.push(i.ids[0],1*F); out.boxIn=P.stats();
  return out; });
await T('corner contact: circle tangent, rect at one corner, rect touching two boxes, arc-closed', async () => {
  const P=plumbline,out={}; await empty(); await box(0,0,4,4,4); let r=await P.ops.circle(V(6,2,0),2*F,V(0,0,1)); out.circleTangent={r:r&&{f:r.faces.length,g:!!r.inst},s:st(),stats:P.stats()};
  await empty(); await box(0,0,4,4,4); r=await P.ops.circle(V(4+Math.SQRT1_2*2,4+Math.SQRT1_2*2,0),2*F,V(0,0,1)); out.circleAtCorner={r:r&&{f:r.faces.length,g:!!r.inst},s:st(),p:P.stats().problems};
  await empty(); await box(0,0,4,4,4); r=await rect(4,4,8,8); out.rect={r:r&&{f:r.faces.length,g:!!r.inst},s:st()};
  await empty(); await box(0,0,4,4,4); await box(8,8,12,12,4); r=await rect(4,4,8,8); out.twoCorners={r:r&&{f:r.faces.length,g:!!r.inst},s:st(),stats:P.stats()};
  await empty(); await box(0,0,4,4,4); await P.ops.arc(V(4,4,0),V(8,4,0),V(6,3,0)); r=await P.ops.arc(V(8,4,0),V(4,4,0),V(6,6,0)); out.arcs={r,s:st(),stats:P.stats()};
  return out; });
await T('follow me: square profile on closed L, U, triangle; oblique; upright', async () => {
  const P=plumbline,out={}; const run=async(name,pts,profile,expect)=>{ await empty(); const r=await P.ops.line(pts.map(p=>V(...p)),true); const f=r.faces[0]; const q=P.doc.root.q; if(!f){out[name]='no face '+st();return;} const path=q.face(f).edgeIds.map(e=>q.edgeIdOf(e)); const p=await P.ops.line(profile.map(p=>V(...p)),true); let pf=p.faces.find(x=>Math.abs(P.doc.root.q.face(x).normal[2])<.99); if(!pf){out[name]='no profile '+st();return;} const live=path.filter(e=>P.doc.root.q.kindOf(e)==='edge'); const fnow=P.doc.root.q.faceIds().find(x=>Math.abs(P.doc.root.q.face(x).normal[2])>.99); const pe=P.doc.root.q.face(fnow).edgeIds.map(e=>P.doc.root.q.edgeIdOf(e)); const z=await P.ops.followMe(pe,pf); if(!z){out[name]=st();return;} const d=P.defOf(z.inst).part; const b=d.geo.box,s=[b.min,b.max].map(v=>v.toArray().map(a=>+(a/F).toFixed(3))); out[name]={vol:vol(d),expect,box:s,p:P.K.validate(d.model).problems.length}; };
  // profile 1x1 hung outside the edge y=0, at x=2, going down
  const prof=[[2,0,0],[2,-1,0],[2,-1,-1],[2,0,-1]];
  await run('rect12x8',[[0,0,0],[12,0,0],[12,8,0],[0,8,0]],prof,44);
  await run('L',[[0,0,0],[12,0,0],[12,8,0],[6,8,0],[6,4,0],[0,4,0]],prof,'perim 40 + 4*(5-1)=> 40+4=44');
  await run('triangle',[[0,0,0],[12,0,0],[6,8,0]],prof,'convex');
  await run('obliqueProfile45',[[0,0,0],[12,0,0],[12,8,0],[0,8,0]],[[2,0,0],[3,-1,0],[3,-1,-1],[2,0,-1]],'44 if cut square');
  return out; });
await T('colors: undo/redo/save/load/push/cut', async () => {
  const P=plumbline,out={}; await empty(); await box(0,0,4,4,4); const t=face(nrm(0,0,1)); await P.ops.paint([t],'#c96f4a'); await P.ops.line([V(0,2,4),V(4,2,4)]); const cols=()=>[...P.doc.root.colors.entries()].filter(([f])=>P.doc.root.q.kindOf(f)==='face').length+'/'+P.doc.root.colors.size; out.split=cols(); await P.undo(); out.undo=cols(); await P.redo(); out.redo=cols(); const s=JSON.stringify(P.serialize()); await P.openText(s); out.load=cols(); const tf=P.doc.root.q.faceIds().find(f=>P.doc.root.colors.has(f)); await P.ops.push(tf,1*F); out.push=cols(); out.newWalls=P.doc.root.q.faceIds().filter(f=>P.doc.root.colors.has(f)).map(f=>P.doc.root.q.face(f).normal.map(Math.round).join()); return out; });
await T('stale copy memory after undo in Select, then 3x', async () => {
  const P=plumbline,out={}; await empty(); await box(0,0,4,4,4); P.setTool('move'); const t=P.tools.move; t.apply({ids:[face(nrm(0,0,1))],insts:[]}, V(6,0,0), true); await P.idle(); out.copied=[P.doc.insts.length,P.doc.defs.size]; P.setTool('select'); await P.undo(); out.undone=[P.doc.insts.length,P.doc.defs.size]; P.setTool('move'); let err=null; out.accepted=t.value('3x'); try{ await t.last.pending; }catch(e){err=e.message;} out.err=err; out.after=[P.doc.insts.length,P.doc.defs.size,P.doc.insts.map(i=>!!P.defOf(i))]; let e2=null; try{ await rect(10,10,12,12);}catch(e){e2=e.message;} out.nextEdit=e2; try{await P.undo();}catch(e){out.undoErr=e.message;} out.status=st(); try{P.setTool('select')}catch(e){out.setTool=e.message} return out; });
fs.writeFileSync('a.errors.json', JSON.stringify(errors,null,1));
await close();
