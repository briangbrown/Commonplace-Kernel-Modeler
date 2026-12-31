// Operation-level attacks through window.plumbline in the real page
import { open } from './browser.mjs';
import fs from 'node:fs';
const SETUP = fs.readFileSync(new URL('./setup.js', import.meta.url), 'utf8');
const { page, close, errors, at, ctx, base, browser } = await open({ query: '?empty', context: { hasTouch: true } });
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

const setup = `(${SETUP})()`;
const F=.3048, ft=(p)=>p.map(v=>v*F), idle=()=>page.evaluate(()=>plumbline.idle().catch(()=>{}));
const C=async(p,o)=>{const s=await at(ft(p)); await page.mouse.move(s.x,s.y,{steps:3}); await page.mouse.click(s.x,s.y,o); await idle(); await page.waitForTimeout(420);};
const M=async(p)=>{const s=await at(ft(p)); await page.mouse.move(s.x,s.y,{steps:4}); await idle();};
const type=async(t)=>{await page.keyboard.type(t); await page.keyboard.press('Enter'); await idle();};
const S=()=>page.evaluate(()=>{ const P=plumbline; let v=null; try{v=vol(P.ctx().part)}catch(e){v=e.message} return {vol:v,insts:P.doc.insts.length,dangling:P.doc.insts.filter(i=>!P.defOf(i)).length,undo:P.history.undo.map(t=>t.label).join(','),status:st()}; });
const L=(n,...x)=>console.log('\n## '+n+'\n'+x.map(y=>JSON.stringify(y)).join('\n'));
const fresh=async()=>{ await page.goto(base+'?empty'); await page.evaluate(()=>plumbline.ready); await page.evaluate(setup); errors.length=0; };
// U1 through the interface
await fresh(); await page.evaluate(async()=>{await box(0,0,4,4,4);plumbline.setView('iso');});
await C([2,2,4]); await page.keyboard.press('m'); await page.keyboard.down('Control'); await C([4,0,4]); await page.keyboard.up('Control'); await M([10,0,4]); await C([10,0,4]); L('U1 after copy',await S());
await page.keyboard.press('Space'); await page.keyboard.press('Control+z'); await idle(); L('U1 after undo in Select',await S()); await page.keyboard.press('m'); await type('3x'); L('U1 after 3x',await S(),errors.slice(0,2).map(e=>e.slice(0,90)));
await page.keyboard.press('r'); await C([0,-6,0]); await C([3,-3,0]); L('U1 next rectangle',await S(),await page.evaluate(()=>[plumbline.doc.root.q.counts().faceCount, plumbline.doc.root.geo.ranges.size]));
for(let i=0;i<4;i++){await page.keyboard.press('Control+z'); await idle();} L('U1 undo x4',await S());
// New with Move active
await fresh(); await page.evaluate(async()=>{await box(0,0,4,4,4); await groupAll(); plumbline.selection.insts.clear(); plumbline.setView('iso');}); await page.keyboard.press('m'); await page.keyboard.down('Control'); await C([4,0,4]); await page.keyboard.up('Control'); await M([10,0,4]); await C([10,0,4]); L('U1b copy group',await S()); await page.click('[data-cmd=new]'); await idle(); await type('3x'); L('U1b New then 3x',await S(),errors.slice(0,1).map(e=>e.slice(0,90)));
// U2 Ctrl auto-repeat
await fresh(); await page.evaluate(async()=>{await box(0,0,4,4,4); await groupAll(); plumbline.selection.insts.clear(); plumbline.setView('iso');}); await page.keyboard.press('m'); await C([4,0,4]); await M([8,0,4]); const seq=[]; await page.keyboard.down('Control'); for(let i=0;i<5;i++){ seq.push(await page.evaluate(()=>st())); await page.keyboard.down('Control'); } await page.keyboard.up('Control'); seq.push('final copy='+await page.evaluate(()=>plumbline.tools.move.s.copy)); L('U2 holding Ctrl (auto-repeat)',seq); 
// U3 double-click with 1 px of travel on push
for (const mode of ['no last','last 1ft']) { await fresh(); await page.evaluate(async()=>{await box(0,0,4,4,4);plumbline.setView('iso');}); await page.keyboard.press('p'); if(mode!=='no last'){ await C([2,2,4]); await M([2,2,6]); await type("1'"); } const z=mode==='no last'?4:5; const before=await S(); const s=await at(ft([2,2,z])); await page.mouse.move(s.x,s.y); await page.mouse.down(); await page.mouse.up(); await page.mouse.move(s.x+1,s.y+1); await page.mouse.down(); await page.mouse.up(); await idle(); L('U3 double-click 1px jitter, '+mode,before,await S()); }
// U5 Delete while typing
await fresh(); await page.evaluate(async()=>{await box(0,0,4,4,4);plumbline.setView('iso');}); await C([2,2,4]); await page.keyboard.type('12'); await page.keyboard.press('Delete'); await idle(); L('U5 Delete while typing 12',await S());
// U7 outliner double-click
await fresh(); await page.evaluate(async()=>{await box(0,0,4,4,4); await groupAll(); plumbline.selection.insts.clear(); plumbline.syncView();}); await page.dblclick('#outline .orow'); L('U7 outliner double-click enters group', await page.evaluate(()=>!!plumbline.state.editInst));
// U4 touch
const cdp=await ctx.newCDPSession(page); const touch=(t,pts)=>cdp.send('Input.dispatchTouchEvent',{type:t,touchPoints:pts.map((p,i)=>({x:p.x,y:p.y,id:i}))});
await fresh(); await page.evaluate(()=>plumbline.setView('iso')); await page.keyboard.press('r'); let a=await at(ft([0,0,0])), b=await at(ft([3,3,0])); await touch('touchStart',[a]); await touch('touchEnd',[]); await idle(); await page.waitForTimeout(450); L('U4 rect started',await page.evaluate(()=>plumbline.tools.rect.busy())); await touch('touchStart',[b]); await touch('touchStart',[b,{x:b.x+90,y:b.y+30}]); await touch('touchMove',[{x:b.x-10,y:b.y},{x:b.x+110,y:b.y+30}]); await touch('touchEnd',[]); await idle(); L('U4 two-finger orbit mid-rectangle commits it',await S());
await fresh(); await page.evaluate(async()=>{await box(0,0,4,4,4);plumbline.setView('iso');plumbline.setTool('paint')}); b=await at(ft([2,2,4])); await touch('touchStart',[b]); await touch('touchStart',[b,{x:b.x+90,y:b.y+30}]); await touch('touchEnd',[]); await idle(); L('U4 two-finger orbit with Paint',await S(), await page.evaluate(()=>plumbline.doc.root.colors.size));
await fresh(); await page.evaluate(async()=>{plumbline.setView('iso');plumbline.setTool('line')}); for(const p of [[0,0,0],[4,0,0]]){ a=await at(ft(p)); await touch('touchStart',[a]); await touch('touchEnd',[]); await idle(); await page.waitForTimeout(450);} a=await at(ft([4,4,0])); await touch('touchStart',[a]); await touch('touchStart',[a,{x:a.x+90,y:a.y+30}]); await touch('touchEnd',[]); await idle(); L('U4 two-finger orbit mid-line',await S(), await page.evaluate(()=>plumbline.tools.line.busy()));
// touch drag snap marker left behind, tap select
// U6 autosave
await fresh(); await page.evaluate(async()=>{await box(0,0,4,4,4); plumbline.autosaveNow();}); const sv=()=>page.evaluate(()=>{const o=JSON.parse(localStorage.getItem('plumbline.autosave.v1')||'null');return o?{defs:o.defs.length,len:JSON.stringify(o).length}:null}); const s0=await sv(); await page.goto(base+'?sample'); await page.evaluate(()=>plumbline.ready); const s1=await sv(); await page.goto(base); await page.evaluate(()=>plumbline.ready); L('U6 ?sample link replaces autosave',s0,s1,await page.evaluate(()=>[plumbline.doc.insts.length,document.querySelector('#status').textContent]));
await fresh(); await page.evaluate(async()=>{ await box(0,0,4,4,4); plumbline.autosaveNow(); const orig=Storage.prototype.setItem; Storage.prototype.setItem=function(){throw new DOMException('full','QuotaExceededError')}; await box(6,0,8,4,4); plumbline.autosaveNow(); }); L('U6 storage full: status and panel say',await page.evaluate(()=>[st(), document.body.innerText.toLowerCase().includes('autosave')]));
await close();
