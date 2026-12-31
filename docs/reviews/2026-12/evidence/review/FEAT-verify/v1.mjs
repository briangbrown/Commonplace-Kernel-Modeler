import { open } from './browser.mjs';
const { page, close, at, click, move, idle, errors } = await open({ query: '?sample' });
page.setDefaultTimeout(120000);
const ev=(f,a)=>page.evaluate(f,a), out=(k,v)=>console.log(k.padEnd(34),JSON.stringify(v));
const st=()=>ev(()=>document.querySelector('#status').textContent);
await ev(()=>{window.V=(x,y,z)=>new plumbline.THREE.Vector3(x,y,z)});
// inside a group: can the faded parts in front be clicked through?
out('groups',await ev(()=>plumbline.doc.insts.map(i=>plumbline.defOf(i).name)));
const fl=await ev(()=>{const i=plumbline.doc.insts.find(i=>plumbline.defOf(i).name==='Floor'); plumbline.selection.insts.clear(); plumbline.selection.insts.add(i); plumbline.commands['g-edit'](); plumbline.setView('iso'); const b=plumbline.defOf(i).part.geo.box; return [(b.min.x+b.max.x)/2,(b.min.y+b.max.y)/2,b.max.z]});
await ev(()=>plumbline.setTool('push')); await click(fl); out('push on floor through faded roof',[await st(), await ev(()=>!!plumbline.tools.push.s)]);
await page.keyboard.press('Escape');
await page.screenshot({path:'faded.png'});
// paint one of four posts
await ev(()=>{plumbline.setTool('select'); plumbline.commands['exit-group'](); });
out('paint one post',await ev(async()=>{const p=plumbline.doc.insts.filter(i=>plumbline.defOf(i).name==='Post'); await plumbline.ops.paint([],'#a8482e',[p[0]]); return p.map(i=>new Set(plumbline.defOf(i).part.colors.values()).size)}));
// decimal comma + third number in Rectangle, metres
const rect=async(t)=>{await ev(()=>{plumbline.setTool('select');return plumbline.commands.new()}); await idle(); await ev(()=>{plumbline.state.units='m';plumbline.setView('top');plumbline.setTool('rect')}); await click([0,0,0]); await move([1,1,0]); await page.keyboard.type(t); await page.keyboard.press('Enter'); await idle(); return ev(()=>{const g=plumbline.doc.root.geo.box,s=g.getSize(new plumbline.THREE.Vector3());return [g.isEmpty()?null:s.toArray(),document.querySelector('#status').textContent]})};
for(const t of ['3,5','3,5,2','3.5,2','1,5m']) out('rect "'+t+'" (m)',await rect(t));
// scale a grouped cylinder on one axis, then STEP, explode, subtract
await ev(()=>plumbline.commands.new());
out('stretched round group',await ev(async()=>{const c=await plumbline.ops.circle(V(0,0,0),1,V(0,0,1)); await plumbline.ops.push(c.faces[0],2); plumbline.commands['select-all'](); await plumbline.ops.makeGroup(); const i=plumbline.doc.insts[0]; const s=()=>document.querySelector('#status').textContent; const a=await plumbline.ops.transform('Scale',{ids:[],insts:[i]},new plumbline.THREE.Matrix4().makeScale(1.5,1,1)); const r=[!!a,s()]; const t=await plumbline.exportText('step'); r.push(!!t,s()); const e=await plumbline.ops.explode(i); r.push(!!e,s()); return r}));
// open keeps the view direction?
await ev(()=>plumbline.setView('top')); out('view after Open',await ev(async()=>{const t=JSON.stringify(plumbline.serialize()); await plumbline.openText(t); return plumbline.camera()}));
// group of groups
out('group two groups',await ev(async()=>{await plumbline.commands.new(); for(const x of [0,3]){const r=await plumbline.ops.rectangle([V(x,0,0),V(x+1,0,0),V(x+1,1,0),V(x,1,0)]); await plumbline.ops.push(r.faces[0],1); plumbline.commands['select-all'](); plumbline.selection.insts.clear(); await plumbline.ops.makeGroup();} plumbline.commands['select-all'](); const r=await plumbline.ops.makeGroup(); return [!!r,document.querySelector('#status').textContent]}));
console.log(errors); await close();
