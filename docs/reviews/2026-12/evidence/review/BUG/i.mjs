// Operation-level attacks through window.plumbline in the real page
import { open } from './browser.mjs';
import fs from 'node:fs';
const { page, close, errors, at, ctx, base, browser } = await open({ query: '?empty' });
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

await T('rect on the sloped face of a stretched group', async()=>{ const P=plumbline,out={}; for (const ky of [1,3]) { await empty(); await box(0,0,4,4,4); let q=P.doc.root.q; const te=q.edgeIds().filter(id=>{const x=q.edge(id);return [x.start,x.end].every(v=>{const p=q.position(v);return Math.abs(p[2]-4*F)<1e-6&&Math.abs(p[1])<1e-6;});}); await P.ops.transform('Move',{ids:te}, new P.THREE.Matrix4().makeTranslation(0,0,3*F)); const g=await groupAll(); if(ky!==1) await P.ops.transform('Scale',{insts:[g]}, new P.THREE.Matrix4().makeScale(1,ky,1)); edit(g); q=P.ctx().part.q; const f=face(x=>x.flat&&Math.abs(x.normal[1])>0.1&&Math.abs(x.normal[2])>0.1); P.setView('top'); const cen=q.face(f).outline.map(v=>new P.THREE.Vector3(...q.position(v)).applyMatrix4(g.matrix)).reduce((a,b)=>a.add(b)).multiplyScalar(.25); P.setTool('rect'); const s=P.screenOf(cen.toArray()); const h=P.infer(s.x-30,s.y-30); P.tools.rect.click({x:s.x-30,y:s.y-30,clicks:1}); const n=P.tools.rect.n.toArray().map(v=>+v.toFixed(3)); const F0=q.faceIds().length; P.tools.rect.click({x:s.x+40,y:s.y+35,clicks:1}); await P.idle(); const on=q.face(f)||null; const newF=q.faceIds().filter(x=>x!==f&&q.face(x).flat); out['stretch '+ky]={snap:h.type,n,faces:[F0,q.faceIds().length],bodies:q.bodies().map(b=>b.faceIds.length+(b.closed?' closed':' open')),groups:P.doc.insts.length,status:st()}; P.commands['exit-group'](); } return out; });
await T('typed value after leaving a group whose faces also exist in the model', async()=>{ const P=plumbline,t=P.tools.push,out={}; await empty(); await box(0,0,4,4,4); const f=face(nrm(0,0,1)); const all=P.doc.root.q.faceIds(); const c=await P.ops.transform('Copy',{ids:all},new P.THREE.Matrix4().makeTranslation(8*F,0,0),{copy:true}); const g=c.made[0]; edit(g); P.setTool('push'); t.s={faceId:f,pl:null,p0:V(2,2,4),n:V(0,0,1).normalize(),d:F,scale:1}; t.commit(F); await P.idle(); out.before={copy:vol(P.defOf(g).part),original:vol(P.doc.root)}; P.commands['exit-group'](); t.value("2'"); await P.idle(); out.after={copy:vol(P.defOf(g).part),original:vol(P.doc.root),status:st()}; return out; });
await page.evaluate(()=>{const o=Storage.prototype.setItem;});
await page.goto(base.replace('index.html','nope')); await page.evaluate(()=>localStorage.setItem('plumbline.autosave.v1','{"app":"plumbline","version":2,"root":{"future":true}}'));
await page.goto(base); await page.evaluate(()=>plumbline.ready); const s3=await page.evaluate(()=>document.querySelector('#status').textContent); await page.goto(base.replace('index.html','nope')); console.log('\n## h20 unreadable autosave: [status, stored value after leaving]', JSON.stringify([s3,(await page.evaluate(()=>localStorage.getItem('plumbline.autosave.v1'))).slice(0,70)]));
await page.goto(base+'?empty'); await page.evaluate(()=>plumbline.ready); await page.evaluate(new Function('return ('+(await import('node:fs')).readFileSync('setup.js','utf8')+')()'));
await close();
