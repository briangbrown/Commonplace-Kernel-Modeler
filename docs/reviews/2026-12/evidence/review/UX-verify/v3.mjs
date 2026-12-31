import { open } from './browser.mjs';
const FT=.3048,P=(x,y,z=0)=>[x*FT,y*FT,z*FT];
const b=await open({query:'?empty'});const {page,at,click,move,idle,base}=b;page.setDefaultTimeout(120000);
const log=(k,v)=>console.log(k+': '+JSON.stringify(v));
const K=async(...k)=>{for(const x of k)await page.keyboard.press(x);await idle()};
const T=async(t)=>{await page.keyboard.type(t);await page.keyboard.press('Enter');await idle()};
const st=()=>page.evaluate(()=>({status:document.querySelector('#status').textContent,undo:plumbline.history.undo.map(t=>t.label),editing:!!plumbline.state.editInst,vols:plumbline.doc.insts.map(i=>+(plumbline.K.query(plumbline.defOf(i).part.model).massProperties().volume/.3048**3).toFixed(2)),x:plumbline.doc.insts.map(i=>+(i.matrix.elements[12]/.3048).toFixed(2))}));
const box=()=>page.evaluate(async()=>{const F=.3048;await plumbline.ops.rectangle([[0,0],[4,0],[4,4],[0,4]].map(([x,y])=>new plumbline.THREE.Vector3(x*F,y*F,0)));const q=plumbline.ctx().part.q,f=q.faceIds()[0];await plumbline.ops.push(f,(q.face(f).normal[2]>0?1:-1)*4*F);plumbline.commands['select-all']();await plumbline.ops.makeGroup();plumbline.setView('iso');await plumbline.idle();});
const zo=async()=>{await page.mouse.move(600,430);for(let i=0;i<4;i++)await page.mouse.wheel(0,240);await idle()};
await box();await zo();
// copy, make unique not done: shared
await K('m');await click(P(0,0));await page.keyboard.press('Control');await move(P(8,0));await click(P(8,0));await page.evaluate(()=>plumbline.zoomFit());log('copied',await st());
await K('Escape','Escape','Space');await page.evaluate(()=>plumbline.ops.makeUnique(plumbline.doc.insts[1]));
await page.waitForTimeout(600);const c=await at(P(10,2,4));await page.mouse.dblclick(c.x,c.y);await idle();log('inside copy',await st());
await page.waitForTimeout(500);await K('p');await click(P(10,2,4));const u=await at(P(10,2,5));await page.mouse.move(u.x,u.y,{steps:4});await T("2'");log('pushed top 2 ft in the copy',await st());
await K('Escape','Escape');log('left group',await st());await T("3'");log("typed 3' after leaving",await st());
// orbit tool mid-line
await page.goto(base+'?empty');await page.evaluate(()=>plumbline.ready);await K('l');await click(P(0,0));await move(P(3,0));await K('o');log('O in mid-line',await page.evaluate(()=>[plumbline.state.tool,!!plumbline.tools.line.from]));
await K('r');await click(P(0,0));await K('o');await K('r');log('rectangle, O, back to R: first corner kept',await page.evaluate(()=>!!plumbline.tools.rect.p0));
await K('Escape');log('Esc from orbit',await page.evaluate(()=>plumbline.state.tool));
await K('t');await click(P(0,0));await click(P(5,0));log('tape',await st());
// damaged Plumbline file
await page.evaluate(async()=>{const d=plumbline.serialize();const t=JSON.parse(JSON.stringify(d));if(t.root)for(const k of Object.keys(t))if(k==='defs')t.defs=[{id:'x',name:'x',mesh:{}}];await plumbline.openText(JSON.stringify(t))});log('damaged file',(await st()).status);
console.log('errors',b.errors);await b.close();
