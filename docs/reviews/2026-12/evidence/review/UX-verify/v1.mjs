import { open } from './browser.mjs';
const FT=.3048,P=(x,y,z=0)=>[x*FT,y*FT,z*FT];
const b=await open({query:'?empty'});const {page,at,click,move,idle,base,ctx}=b;page.setDefaultTimeout(120000);
const log=(k,v)=>console.log(k+': '+JSON.stringify(v));
const S=(p=page)=>p.evaluate(()=>{const s=plumbline.stats();return [s.counts.faceCount,s.counts.edgeCount,s.volumeFt3&&+s.volumeFt3.toFixed(2),'g'+s.groups,'u'+s.undo,document.querySelector('#status').textContent,document.querySelector('#vcb').textContent,plumbline.state.tool]});
const sect=async(n,f)=>{try{await f()}catch(e){log('ERR '+n,e.message.slice(0,300))}};
const K=async(...k)=>{for(const x of k)await page.keyboard.press(x);await idle()};
const T=async(t)=>{await page.keyboard.type(t);await page.keyboard.press('Enter');await idle()};
const go=async(q)=>{await page.goto(base+q);await page.evaluate(()=>plumbline.ready)};
const box=()=>page.evaluate(async()=>{const F=.3048;await plumbline.ops.rectangle([[0,0],[10,0],[10,8],[0,8]].map(([x,y])=>new plumbline.THREE.Vector3(x*F,y*F,0)));const q=plumbline.ctx().part.q,f=q.faceIds()[0];await plumbline.ops.push(f,(q.face(f).normal[2]>0?1:-1)*8*F);plumbline.setView('iso');await plumbline.idle();});
const w=(ms)=>page.waitForTimeout(ms);
await sect('autosave',async()=>{
 for(const q of ['?sample','?empty']){await go('?empty');await box();await w(600);await go('');log('saved, before '+q,await S());await go(q);await go('');log('plain address after '+q,await S());}
 await go('?empty');await box();await w(600);await page.click('[data-cmd=new]');await idle();await w(500);await go('');log('New+reload',await S());
 await go('?empty');await box();await w(600);
 const p2=await ctx.newPage();await p2.goto(base);await p2.evaluate(()=>plumbline.ready);
 await page.evaluate(async()=>{const V=plumbline.THREE.Vector3;for(let i=0;i<5;i++)await plumbline.ops.line([new V(20+i,0,0),new V(20+i,1,0)])});await w(600);log('tab1',await S());
 await p2.close({runBeforeUnload:true});await w(800);const p3=await ctx.newPage();await p3.goto(base);await p3.evaluate(()=>plumbline.ready);log('tab3 after idle tab2 closed',await S(p3));await p3.close();
 // unreadable
 await go('?empty');await box();await w(600);
 await page.addInitScript(()=>{if(sessionStorage.bad==='1'){sessionStorage.bad='2';const k='plumbline.autosave.v1';localStorage.setItem(k,localStorage.getItem(k).replace('{','{"version":999,"format":"x",').slice(0,-40))}});
 await page.evaluate(()=>{sessionStorage.bad='1'});await go('');log('unreadable: shown',await S());await go('');log('unreadable, second reload',await S());
 await go('?empty');await page.evaluate(()=>{let i=0;for(const n of [1<<20,1000])try{for(;;)localStorage.setItem('f'+i++,'x'.repeat(n))}catch{}});await box();await w(600);log('full',await S());await page.evaluate(()=>{for(const k of Object.keys(localStorage))if(/^f\d/.test(k))localStorage.removeItem(k)});
});
await sect('typing',async()=>{await go('?empty');await box();await w(500);await K('Space');await click(P(5,4,8));const a=await S();await K('5','Backspace','Backspace');log('backspace',[a,await S()]);await K('Control+z');
 await K('4','p');log('digit then P',await S());await page.click('[data-tool=line]');log('then click Line in palette',await S());await K('Escape');
 await K('Escape','r');await click(P(0,-4));await move(P(6,-9));await T('2,4m');log('rect typed 2,4m',[await S(),await page.evaluate(()=>{const q=plumbline.ctx().part.q;return q.faceIds().map(f=>+q.face(f).area.toFixed(4))})]);
 await K('r');await click(P(0,-20));await move(P(6,-26));await click(P(6,-26));await T('8,10');log('rect after fact',await S());
 await K('r');await click(P(0,-20));await move(P(6,-26));await K('ArrowUp');log('rect lock',await S());await K('Escape');});
await sect('group',async()=>{await go('?empty');await box();await page.evaluate(()=>plumbline.commands['select-all']());await K('g');await page.evaluate(()=>plumbline.zoomFit());
 await K('m');await click(P(0,0));await move(P(4,-3));await click(P(4,-3));const m=()=>page.evaluate(()=>{const e=plumbline.doc.insts.map(i=>[i.matrix.elements[12],i.matrix.elements[13]].map(v=>+(v/.3048).toFixed(2)));return e});log('moved',[await m(),(await S())[4]]);await T("10'");log('move after fact 10ft',[await m(),(await S())[4]]);await K('Control+z');
 await K('Escape','Escape','Space','Escape');await click(P(5,4,8));await K('m');await click(P(5,4,8));await page.keyboard.down('Control');await w(50);for(let i=0;i<3;i++)await page.keyboard.down('Control');await page.keyboard.up('Control');await move(P(12,4,8));const x=await at(P(12,4,8));await page.mouse.click(x.x,x.y);await idle();log('ctrl 4 keydowns released',await S());
 await K('Escape','Space');});
await sect('sample',async()=>{await go('?sample');log('hint',await page.evaluate(()=>{const h=document.querySelector('#hint');return[h.scrollWidth,h.clientWidth]}));const r=await at(P(8,1,10.2));
 await K('p');await page.mouse.click(r.x,r.y);await idle();log('push grouped',await S());await K('f');await page.mouse.click(r.x,r.y);await idle();log('offset grouped',await S());
 await K('Space');log('status after changing tool',await S());await page.locator('.orow').first().dblclick();await idle();log('outline dblclick editing?',await page.evaluate(()=>!!plumbline.state.editInst));await K('Escape','Escape');
 log('panel',await page.textContent('#info'));
 await page.click('.orow >> nth=0');await page.click('.orow >> nth=2',{modifiers:['Shift']});const n=await page.evaluate(async()=>{const d=plumbline.defOf(plumbline.doc.insts[0]).part.model.clone(),o=plumbline.defOf(plumbline.doc.insts[2]).part.model.clone();const r=await plumbline.K.subtract(d,{other:o});return{ok:r.ok,notices:r.notices,created:r.created?.faces?.length,removed:r.removed?.faces?.length}});log('kernel result, disjoint subtract',n);
 await page.click('[data-cmd=g-subtract]');await idle();log('subtract disjoint',await S());await K('Control+z');log('undone',await S());
 const pdf=await page.evaluate(async()=>{plumbline.commands.new();await plumbline.idle();const F=.3048,V=plumbline.THREE.Vector3;for(const x of [0,20]){await plumbline.ops.rectangle([[x,0],[x+4,0],[x+4,4],[x,4]].map(([a,b])=>new V(a*F,b*F,0)));plumbline.commands['select-all']();plumbline.selection.insts.clear();await plumbline.ops.makeGroup();}
  plumbline.selection.insts.clear();const all=await plumbline.exportText('pdf');plumbline.selection.insts.add(plumbline.doc.insts[0]);const one=await plumbline.exportText('pdf');return[plumbline.doc.insts.length,all===one,all.length]});log('flat pdf of two groups equals pdf of the first alone',pdf);
 await go('?empty');const u=await page.evaluate(async()=>{const V=plumbline.THREE.Vector3,F=.3048;await plumbline.ops.rectangle([[0,0],[60,0],[60,60],[0,60]].map(([x,y])=>new V(x*F,y*F,0)));for(let i=0;i<40;i++){const q=plumbline.ctx().part.q;const f=q.faceIds().sort((a,b)=>q.face(b).area-q.face(a).area)[0];await plumbline.ops.inset(f,.2*F)}return plumbline.history.undo.length});log('undo after 40 offsets',u);});
console.log('errors',b.errors);await b.close();
