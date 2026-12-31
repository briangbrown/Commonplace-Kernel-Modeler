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
globalThis.shot=async(n)=>page.screenshot({path:n});
const T = async (name, fn) => { const n=errors.length; let r; try { r = await page.evaluate(fn); } catch (e) { r = 'THROW ' + e.message.slice(0,300); } console.log('\n## '+name+'\n'+JSON.stringify(r)+(errors.length>n?'\n  ERR '+errors.slice(n).map(x=>x.slice(0,160)).join(' | '):'')); };

const rows = await page.evaluate(async () => { const P=plumbline, all=[]; const w=1; for (let a=8;a<=16;a+=2) for (let b=6;b<=12;b+=2) for (let c=4;c<a-2;c+=2) for (let d=2;d<b-1;d+=2) { await empty(); const pts=[[0,0],[a,0],[a,b],[c,b],[c,d],[0,d]]; await P.ops.line(pts.map(p=>V(p[0],p[1],0)),true); await P.ops.line([[2,0,0],[2,-w,0],[2,-w,-w],[2,0,-w]].map(p=>V(...p)),true); const q=P.doc.root.q; const pf=q.faceIds().find(x=>Math.abs(q.face(x).normal[2])<.5), f=q.faceIds().find(x=>Math.abs(q.face(x).normal[2])>.5); const z=await P.ops.followMe(q.face(f).edgeIds.map(e=>q.edgeIdOf(e)),pf); all.push([a,b,c,d,z?vol(P.defOf(z.inst).part):st().slice(0,60),(2*(a+b)+4*w)*w*w]); } return all; });
const far=(a,b,c,d,w)=>{ const h=w/2; const m=[[-h,-h],[a+h,-h],[a+h,b+h],[c-h,b+h],[c-h,d+h],[-h,d+h]]; const L=m.map((p,i)=>Math.hypot(m[(i+1)%6][0]-p[0],m[(i+1)%6][1]-p[1])); let r=L.reduce((s,x)=>s+x)/2, i=0; r-=L[0]/2; i=1; while(r>L[i]+1e-9){r-=L[i];i++;} return {seg:i,fromStart:+r.toFixed(3),toEnd:+(L[i]-r).toFixed(3)}; };
const by={}; for(const x of rows){ const f=far(...x.slice(0,4),1); const k=`seg${f.seg} start${f.fromStart} end${f.toEnd}`; (by[k]??={ok:0,bad:0,ref:0,ex:null}); const t=by[k]; if(typeof x[4]==='string'){t.ref++; t.msg=x[4];} else if(Math.abs(x[4]-x[5])<.01) t.ok++; else {t.bad++; t.ex=x.join(',');} }
console.log(Object.entries(by).sort().map(([k,v])=>k+' '+JSON.stringify(v)).join('\n'));
// picture of the 12x8 L through the real tool calls
await page.evaluate(async()=>{ const P=plumbline; await empty(); await P.ops.line([[0,0],[12,0],[12,8],[6,8],[6,4],[0,4]].map(p=>V(p[0],p[1],0)),true); await P.ops.line([[2,0,0],[2,-1,0],[2,-1,-1],[2,0,-1]].map(p=>V(...p)),true); });
const at=async(p)=>page.evaluate(q=>{const s=plumbline.screenOf(q.map(v=>v*.3048)),b=document.querySelector('#view').getBoundingClientRect();return [b.left+s.x,b.top+s.y]},p);
await page.evaluate(()=>{plumbline.setView('top');plumbline.setTool('select')});
let p=await at([8,2,0]); await page.mouse.click(...p); await page.evaluate(()=>{plumbline.setView('iso')}); await page.keyboard.press('w'); 
const s1=await page.evaluate(()=>{ const c=plumbline.camera(); return document.querySelector('#status').textContent}); console.log('status',s1);
// click the profile from a view that sees it (from the left)
await page.evaluate(()=>plumbline.setView('left')); p=await at([2,-.5,-.5]); await page.mouse.click(...p); await page.evaluate(()=>plumbline.idle()); 
console.log('after ui', await page.evaluate(()=>[document.querySelector('#status').textContent, plumbline.doc.insts.length, plumbline.doc.insts[0]&&vol(plumbline.defOf(plumbline.doc.insts[0]).part)]));
await page.evaluate(()=>{plumbline.setView('iso')}); await page.waitForTimeout(500); await page.screenshot({path:'L-followme.png'});
await close();
