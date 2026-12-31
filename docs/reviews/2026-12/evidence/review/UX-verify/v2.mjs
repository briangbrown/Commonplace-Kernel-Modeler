import { open } from './browser.mjs';
const FT=.3048,P=(x,y,z=0)=>[x*FT,y*FT,z*FT];
const b=await open({query:'?empty',context:{viewport:{width:768,height:1024},hasTouch:true}});const {page,at,idle}=b;page.setDefaultTimeout(120000);
const log=(k,v)=>console.log(k+': '+JSON.stringify(v));
const cdp=await b.ctx.newCDPSession(page);
const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map((p,i)=>({x:p.x,y:p.y,id:i}))});
const S=()=>page.evaluate(()=>{const s=plumbline.stats();return [s.counts.faceCount,s.counts.edgeCount,'g'+s.groups,'u'+s.undo]});
const tap=async(p,j=0,wait=450)=>{const s=Array.isArray(p)?await at(p):p;await T('touchStart',[s]);if(j)await T('touchMove',[{x:s.x+j,y:s.y}]);await T('touchEnd',[]);await idle();if(wait)await page.waitForTimeout(wait)};
const pinch=async(p,gap)=>{const s=await at(p),q={x:s.x+80,y:s.y+10};if(gap){await T('touchStart',[s]);await page.waitForTimeout(gap);}await T('touchStart',[s,q]);for(let i=1;i<=5;i++)await T('touchMove',[{x:s.x-4*i,y:s.y},{x:q.x+8*i,y:q.y}]);await T('touchEnd',[]);await idle();await page.waitForTimeout(450)};
const reset=async()=>{await page.evaluate(()=>{plumbline.setTool('select');return plumbline.commands.new()});await page.evaluate(()=>plumbline.setView('iso'));await idle()};
for(const gap of [0,30]){await reset();await page.tap('[data-tool=line]');await tap(P(0,0));const a=await S();await pinch(P(3,3),gap);log(`pinch gap ${gap}: line`,[a,await S(),await page.evaluate(()=>!!plumbline.tools.line.from)]);
 await reset();await page.tap('[data-tool=rect]');await tap(P(0,0));const c=await S();await pinch(P(4,4),gap);log(`pinch gap ${gap}: rect`,[c,await S()]);}
for(const j of [0,5,8,12]){await reset();await page.tap('[data-tool=rect]');await tap(P(0,0),j);const a=await S();log(`first rectangle tap with ${j}px finger movement`,[a,await page.evaluate(()=>[!!plumbline.tools.rect.p0,plumbline.ctx().part.q.faceIds().map(f=>+(plumbline.ctx().part.q.face(f).area/.0929).toFixed(2))])]);}
for(const d of [0,4,8,12]){await page.goto(b.base+'?sample');await page.evaluate(()=>plumbline.ready);const s=await at(P(8,1,10.2));const t0=Date.now();await T('touchStart',[s]);await T('touchEnd',[]);await page.waitForTimeout(80);await T('touchStart',[{x:s.x+d,y:s.y}]);await T('touchEnd',[]);await idle();log(`double tap ${d}px apart enters group`,[await page.evaluate(()=>[!!plumbline.state.editInst,plumbline.selection.insts.size]),Date.now()-t0]);}
await page.goto(b.base+'?sample');await page.evaluate(()=>plumbline.ready);await page.setViewportSize({width:390,height:844});await page.waitForTimeout(300);
log('390',await page.evaluate(()=>{const v=[...document.querySelectorAll('#top button,#top select')].filter(e=>e.getBoundingClientRect().right<=innerWidth+1).length;return[v,getComputedStyle(document.querySelector('#status')).display,getComputedStyle(document.querySelector('#side')).display,document.querySelector('#hint').clientWidth,document.querySelector('#hint').scrollWidth]}));
console.log('errors',b.errors);await b.close();
