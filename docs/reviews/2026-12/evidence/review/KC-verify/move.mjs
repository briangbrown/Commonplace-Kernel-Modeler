import { open } from './browser.mjs';
const { page, errors, close } = await open({ query: '?empty' });
const F = 0.3048;
const stats = () => page.evaluate(() => ({ s: plumbline.stats(), msg: document.querySelector('#status')?.textContent, hint: document.body.innerText.split('\n').filter(x=>/refus|cross|cannot/i.test(x)) }));
await page.evaluate(async () => {
  const P = plumbline, V = (x,y,z)=>new P.THREE.Vector3(x,y,z), doc = P.doc;
  const q = () => P.ctx().part.q;
  const face = (axis, val, test=()=>true) => q().faceIds().filter(f => q().face(f).outline.every(v => Math.abs(q().position(v)[axis]-val)<1e-6)).filter(f=>test(q().face(f).outline.map(v=>q().position(v))));
  const push = async (id,d)=>P.ops.push(id,d);
  const rect = async (c)=>{ const r = await P.ops.rectangle(c.map(p=>V(...p))); return r; };
  window.T = { q, face, push, rect };
});
console.log(await page.evaluate(() => [plumbline.ops.push.toString().slice(0,300)]));
await page.evaluate(async () => {
  const P=plumbline,K=P.K,m=P.doc.root.model, ok=(r)=>{ if(!r.ok) throw new Error(r.error.message); return r; };
  // same edits as the Node script, in metres, made with the kernel verbs in the app's own root model
  ok(await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[0,0,0],[10,0,0],[10,4,0],[0,4,0]]},height:1}));
  for (const [a,b] of [[1,2],[6,7]]) { const r=ok(await K.draw.rectangle(m,{corners:[[a,1,1],[b,1,1],[b,3,1],[a,3,1]]})); ok(await K.offset(m,{mode:'push',faceIds:[r.created.faces[0]],distance:6})); }
  const r=ok(await K.draw.rectangle(m,{corners:[[2,1.5,3],[2,2.5,3],[2,2.5,4],[2,1.5,4]]})); ok(await K.offset(m,{mode:'push',faceIds:[r.created.faces[0]],distance:2}));
  P.syncView(); P.setView('iso'); P.zoomFit();
});
await page.evaluate(()=>{ const u=document.querySelector('#units'); u.value='m'; u.dispatchEvent(new Event('change')); });
const vol = async()=>page.evaluate(()=>({ v: plumbline.ctx().part.q.massProperties().volume, problems: plumbline.K.validate(plumbline.ctx().part.model).problems.length, closed: plumbline.ctx().part.q.bodies().map(b=>b.closed), undo: plumbline.history.undo.length }));
console.log('built', await vol());
// see the +X end face: put the camera on the right side, raised
await page.evaluate(()=>{ const id=plumbline.ctx().part.q.faceIds().find(f=>{const q=plumbline.ctx().part.q; return q.face(f).outline.every(v=>Math.abs(q.position(v)[0]-4)<1e-6)}); plumbline.selection.faces.clear(); plumbline.selection.faces.add(id); plumbline.setTool('move'); });
const at = async(p)=>page.evaluate((q)=>{const s=plumbline.screenOf(q),b=document.querySelector('#view').getBoundingClientRect();return{x:b.left+s.x,y:b.top+s.y}},p);
const a=await at([0,0,1]); await page.mouse.move(a.x-3,a.y,{steps:3}); await page.mouse.move(a.x,a.y); await page.waitForTimeout(400); await page.mouse.click(a.x,a.y);
await page.keyboard.press('ArrowRight'); const b=await at([3,0,1]); await page.mouse.move(b.x,b.y,{steps:5}); await page.waitForTimeout(600);
await page.keyboard.type('4m'); await page.keyboard.press('Enter'); await page.waitForTimeout(500); await page.evaluate(()=>plumbline.idle());
console.log('after Move tool +4 m along X', await vol(), await page.evaluate(()=>[...document.querySelectorAll('[id*=status],[id*=hint],[role=status]')].map(e=>e.id+': '+e.textContent)));
console.log('sel size X max', await page.evaluate(()=>{const q=plumbline.ctx().part.q; return q.faceIds().filter(f=>q.face(f).outline.every(v=>Math.abs(q.position(v)[0]-8)<1e-6)).length}));
await page.screenshot({path:'move.png'}); console.log('errors',errors); await close();
