import { open } from './browser.mjs';
const { page, close, at, click, move, idle, errors } = await open({ query: '?empty' });
page.setDefaultTimeout(120000);
const out = (k, v) => console.log(k.padEnd(34), typeof v === 'string' ? v : JSON.stringify(v));
const st = () => page.evaluate(() => document.querySelector('#status').textContent);
const ev = (f, a) => page.evaluate(f, a);
const fresh = async () => { await ev(() => { plumbline.setTool('select'); return plumbline.commands.new(); }); await idle(); };
const F = 0.3048;
await ev(() => { window.R = (x0,y0,x1,y1,z=0)=>[[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]].map(p=>new plumbline.THREE.Vector3(...p));
 window.V=(x,y,z)=>new plumbline.THREE.Vector3(x,y,z);
 window.box = async (x0,y0,x1,y1,h,z=0)=>{ const r=await plumbline.ops.rectangle(R(x0,y0,x1,y1,z)); const p=await plumbline.ops.push(r.faces[0],h); return p; };
 window.top_ = ()=>{const q=plumbline.ctx().part.q; return q.faceIds().map(f=>[f,q.face(f)]).filter(([,f])=>f.flat&&f.normal[2]>.99)}; });
// 1 copy of an opening outline on a wall
await ev(() => box(0,0,6,0.3,3)); await ev(()=>{plumbline.setUnits; plumbline.state.units='m'; plumbline.setView('front')}); 
let r = await ev(async () => { const c=[[1,0,1],[2,0,1],[2,0,2],[1,0,2]].map(p=>V(...p)); const a=await plumbline.ops.rectangle(c); return {f:a.faces.length}; });
await ev((id)=>{ plumbline.selection.faces.clear(); const q=plumbline.ctx().part.q; const f=q.faceIds().find(i=>Math.abs(q.face(i).area-1)<1e-6 && q.face(i).normal[1]<-.9); plumbline.selection.faces.add(f); plumbline.syncView(); plumbline.setTool('move')},0);
await click([1.5,0,1.5].map((v,i)=>v+[.17,0,.13][i])); await page.keyboard.down('Control'); await page.keyboard.up('Control'); await page.keyboard.press('ArrowRight');
await move([3.3,0,1.6]); await page.keyboard.type('2'); await page.keyboard.press('Enter'); await idle();
out('copy window outline on wall', await ev(()=>plumbline.stats())); out(' status', await st());
// cut first window and try to copy the opening's faces
await page.screenshot({path:'copy-opening.png'});
out(' groups', await ev(()=>plumbline.doc.insts.map(i=>plumbline.defOf(i).name)));
// 2 rotated building: rectangle on top of a rotated box
await fresh();
r = await ev(async () => { const a=Math.PI/6,c=Math.cos(a),s=Math.sin(a); const pts=[[0,0],[8,0],[8,5],[0,5]].map(([x,y])=>V(x*c-y*s,x*s+y*c,0)); const q0=await plumbline.ops.line([...pts,pts[0]]); await plumbline.ops.push(q0.faces[0],3); plumbline.setView('iso'); return plumbline.stats(); });
out('rotated box', r.volumeFt3*F**3);
const a=Math.PI/6, rot=(x,y,z)=>[x*Math.cos(a)-y*Math.sin(a), x*Math.sin(a)+y*Math.cos(a), z];
await ev(()=>plumbline.setTool('rect')); await click(rot(2,2,3)); await click(rot(5,4,3));
out(' rect on rotated top: edge dirs', await ev(()=>{const q=plumbline.ctx().part.q; const t=top_().sort((x,y)=>x[1].area-y[1].area)[0]; const o=t[1].outline.map(v=>q.position(v)); return o.map((p,i)=>{const n=o[(i+1)%o.length]; return +(Math.atan2(n[1]-p[1],n[0]-p[0])*180/Math.PI).toFixed(1)})}));
await page.screenshot({path:'rotated-rect.png'});
// 2b labels when hovering perpendicular to a rotated edge
await ev(()=>plumbline.setTool('line')); await click(rot(4,0,3));
const lab=[]; for (const y of [1,1.5,2,2.5]) { await move(rot(4,y,3)); lab.push(await ev(()=>document.querySelector('#snaplabel').textContent)); } out(' perpendicular hover labels', lab); await page.keyboard.press('Escape');
// 3 in-group copy
await fresh(); await ev(async()=>{ await box(0,0,2,2,1); plumbline.commands['select-all'](); await plumbline.ops.makeGroup(); const i=[...plumbline.selection.insts][0]; await plumbline.ops.transform('Copy',{ids:[],insts:[i]},new plumbline.THREE.Matrix4().makeTranslation(5,0,0),{copy:true}); plumbline.selection.insts.clear(); plumbline.state.editInst=plumbline.doc.insts[0]; plumbline.syncView(); });
out('in group: make nested group', await ev(async()=>{plumbline.commands['select-all'](); const r=await plumbline.ops.makeGroup(); return [r, document.querySelector('#status').textContent]}));
out('in group: copy face up', await ev(async()=>{const f=top_()[0][0]; await plumbline.ops.transform('Copy',{ids:[f],insts:[]},new plumbline.THREE.Matrix4().makeTranslation(0,0,2),{copy:true}); return {root:plumbline.doc.insts.map(i=>plumbline.defOf(i).name), defFaces:plumbline.ctx().part.q.counts().faceCount, s:document.querySelector('#status').textContent}}));
// 4 explode
await fresh(); out('explode with a loose line in root', await ev(async()=>{ await box(0,0,2,2,1); plumbline.commands['select-all'](); await plumbline.ops.makeGroup(); const i=plumbline.doc.insts[0]; await plumbline.ops.line([V(5,0,0),V(6,0,0)]); const r=await plumbline.ops.explode(i); return [!!r,document.querySelector('#status').textContent]}));
await fresh(); out('explode group with one flat face', await ev(async()=>{ await plumbline.ops.rectangle(R(0,0,2,2)); plumbline.commands['select-all'](); await plumbline.ops.makeGroup(); const r=await plumbline.ops.explode(plumbline.doc.insts[0]); return [!!r,document.querySelector('#status').textContent]}));
// 5 radial array via UI
await fresh(); await ev(async()=>{ await box(2,-.2,2.4,.2,1); plumbline.commands['select-all'](); await plumbline.ops.makeGroup(); plumbline.setView('top'); for(let i=0;i<1;i++); plumbline.selection.insts.add(plumbline.doc.insts[0]); plumbline.setTool('rotate');});
await ev(()=>{});
{ // zoom out so the origin is in view
 await page.mouse.move(700,400); for(let i=0;i<6;i++){await page.mouse.wheel(0,240);} await page.waitForTimeout(300); }
await click([0,0,0]); await click([1.5,0,0]); await page.keyboard.down('Control'); await page.keyboard.up('Control'); await move([1,1,0]); await page.keyboard.type('30'); await page.keyboard.press('Enter'); await idle(); await page.keyboard.type('11x'); await page.keyboard.press('Enter'); await idle();
out('radial array 30deg 11x', await ev(()=>[plumbline.doc.insts.length, document.querySelector('#status').textContent]));
// 6 auto-fold: raise one top corner of a box
await fresh(); out('move one top corner up (fold)', await ev(async()=>{ await box(0,0,2,2,1); const q=plumbline.ctx().part.q; const v=q.vertexIds().find(v=>{const p=q.position(v);return p[2]>.9&&p[0]>1.9&&p[1]>1.9}); const r=await plumbline.ops.transform('Move',{ids:[v],insts:[]},new plumbline.THREE.Matrix4().makeTranslation(0,0,.5)); return [!!r, plumbline.stats()]}));
// 7 push curved wall
await fresh(); out('push a cylinder wall 0.5', await ev(async()=>{ const c=await plumbline.ops.circle(V(0,0,0),1,V(0,0,1)); await plumbline.ops.push(c.faces[0],2); const q=plumbline.ctx().part.q; const w=q.faceIds().find(f=>!q.face(f).flat); const r=await plumbline.ops.push(w,.5); return [!!r, plumbline.stats().volumeFt3*0.3048**3, Math.PI*1.5**2*2, document.querySelector('#status').textContent]}));
// 8 follow-me round a circle (dome/lathe)
await fresh(); out('follow me round a circle', await ev(async()=>{ const c=await plumbline.ops.circle(V(0,0,0),1,V(0,0,1)); const q=plumbline.ctx().part.q; const e=q.edgeIds(); const p=await plumbline.ops.rectangle([[1,0,1],[1.2,0,1],[1.2,0,1.2],[1,0,1.2]].map(p=>V(...p))); const r=await plumbline.ops.followMe(e,p.faces[0]); return [!!r, document.querySelector('#status').textContent]}));
// 9 typed input forms
await fresh(); out('typed forms', await ev(()=>['6:12','10\'','3.5m','12-6',"12'-6\"",'1/2','2+3','1.500,2','1,5m','30cm','[1,2,3]'].map(t=>[t,plumbline.parseLength(t,'ftin')])));
// mirror
out('mirror instance via ops', await ev(async()=>{ await box(0,0,2,2,1); plumbline.commands['select-all'](); await plumbline.ops.makeGroup(); const i=plumbline.doc.insts[0]; const r=await plumbline.ops.transform('Mirror',{ids:[],insts:[i]},new plumbline.THREE.Matrix4().makeScale(-1,1,1)); const e=await plumbline.ops.explode(i); return [!!r,!!e,document.querySelector('#status').textContent]}));
out('mirror loose geometry via ops', await ev(async()=>{ await plumbline.commands.new(); await box(0,0,2,2,1); plumbline.commands['select-all'](); const r=await plumbline.ops.transform('Mirror',{ids:[...plumbline.selection.faces],insts:[]},new plumbline.THREE.Matrix4().makeScale(-1,1,1)); return [!!r,document.querySelector('#status').textContent]}));
console.log('errors',errors);
await close();
