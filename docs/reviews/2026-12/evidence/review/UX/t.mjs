// layouts and touch
import { open } from './browser.mjs';
const FT=.3048, P=(x,y,z=0)=>[x*FT,y*FT,z*FT];
const log=(k,v)=>console.log(k+': '+JSON.stringify(v));
const measure=(page)=>page.evaluate(()=>{const r=(s)=>{const b=document.querySelector(s)?.getBoundingClientRect();return b&&[Math.round(b.width),Math.round(b.height)]};const t=document.querySelector('#top');const vis=[...t.querySelectorAll('button,select')].filter(e=>{const b=e.getBoundingClientRect();return b.width&&b.right<=innerWidth+1}).map(e=>e.dataset.cmd||e.id);const all=[...t.querySelectorAll('button,select')].length;const h=document.querySelector('#hint');const tl=document.querySelector('#tools');return{win:[innerWidth,innerHeight],view:r('#view'),tools:r('#tools'),toolsScroll:[tl.scrollHeight,tl.clientHeight],side:getComputedStyle(document.querySelector('#side')).display,status:getComputedStyle(document.querySelector('#status')).display,topVisible:vis.length+'/'+all,topHidden:[...t.querySelectorAll('button,select')].map(e=>e.dataset.cmd||e.id).filter(x=>!vis.includes(x)),hint:[h.scrollWidth,h.clientWidth],btn:r('.tb'),tool:r('.tool')}});
for (const [n,w,h,touch] of [['1024x768',1024,768,false],['768x1024',768,1024,true],['390x844',390,844,true],['844x390',844,390,true]]) {
  const b=await open({query:'?sample',context:{viewport:{width:w,height:h},hasTouch:touch}}); b.page.setDefaultTimeout(120000); await b.page.waitForTimeout(300); log(n,await measure(b.page)); await b.page.screenshot({path:`t-${n}.png`}); await b.close();
}
const b=await open({query:'?empty',context:{viewport:{width:768,height:1024},hasTouch:true}}); const {page,at,idle}=b; page.setDefaultTimeout(120000);
const cdp=await b.ctx.newCDPSession(page);
const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map((p,i)=>({x:p.x,y:p.y,id:i}))});
const tap=async(p)=>{const s=Array.isArray(p)?await at(p):p;await T('touchStart',[s]);await T('touchEnd',[]);await idle();await page.waitForTimeout(450)};
const drag=async(p,q,n=6)=>{const a=Array.isArray(p)?await at(p):p,c=Array.isArray(q)?await at(q):q;await T('touchStart',[a]);for(let i=1;i<=n;i++)await T('touchMove',[{x:a.x+(c.x-a.x)*i/n,y:a.y+(c.y-a.y)*i/n}]);await T('touchEnd',[]);await idle();await page.waitForTimeout(450)};
const pinch=async(c)=>{const s=Array.isArray(c)?await at(c):c;await T('touchStart',[{x:s.x,y:s.y}]);await page.waitForTimeout(30);await T('touchStart',[{x:s.x,y:s.y},{x:s.x+80,y:s.y+10}]);for(let i=1;i<=5;i++)await T('touchMove',[{x:s.x-i*4,y:s.y},{x:s.x+80+i*8,y:s.y+10}]);await T('touchEnd',[]);await idle();await page.waitForTimeout(450)};
const S=()=>page.evaluate(()=>{const s=plumbline.stats();return {f:s.counts.faceCount,e:s.counts.edgeCount,vol:s.volumeFt3&&+s.volumeFt3.toFixed(2),g:s.groups,u:s.undo}});
const st=()=>page.textContent('#status');
const tool=async(id)=>{await page.tap(`[data-tool=${id}]`);await idle()};
const sect=async(n,f)=>{try{await f()}catch(e){log('SECTION-ERR '+n,e.message.slice(0,300))}};
const reset=async()=>{await page.evaluate(()=>plumbline.setTool('select'));await page.evaluate(()=>plumbline.commands.new());await page.evaluate(()=>plumbline.setView('iso'));await idle();};
await sect('draw',async()=>{ await page.evaluate(()=>plumbline.zoomFit());
 await tool('rect'); await drag(P(0,0),P(8,6)); log('rect drag',await S()); await tool('push'); await drag(P(4,3),await (async()=>{const s=await at(P(4,3));return{x:s.x,y:s.y-120}})()); log('push drag',await S()); await page.screenshot({path:'t-push.png'});
 await tool('circle'); await tap(P(-6,0)); await tap(P(-4,0)); log('circle taps',await S());
 await tool('line'); await drag(P(0,-6),P(6,-6)); log('line drag',[await S(),await page.evaluate(()=>!!plumbline.tools.line.from)]); });
await sect('pinch',async()=>{ await reset(); await tool('line'); await tap(P(0,0)); const s0=await S(); await pinch(P(3,3)); log('pinch to orbit in mid-line: before, after, chain alive',[s0,await S(),await page.evaluate(()=>!!plumbline.tools.line.from)]);
 await reset(); await tool('rect'); await tap(P(0,0)); const s1=await S(); await pinch(P(4,4)); log('pinch mid-rectangle',[s1,await S()]);
 const f=await page.evaluate(()=>{const q=plumbline.ctx().part.q;const F=.3048;return q.faceIds().length});
 if(!f){await tool('rect');await drag(P(0,0),P(6,6));}
 await tool('paint'); const s2=await S(); await pinch(P(2,2)); log('pinch with Paint over a face',[s2,await S(),await page.evaluate(()=>[...plumbline.doc.root.colors.values()])]);
 await tool('eraser'); const s3=await S(); await pinch(P(2,2)); log('pinch with Eraser over a face',[s3,await S()]); });
await sect('other',async()=>{ await reset(); await tool('rect'); await drag(P(0,0),P(6,6)); await tool('select'); await tap(P(3,3)); log('tap select',await page.textContent('#info-title')); await tool('group'); await idle(); log('group',await S()); await tool('move'); await drag(P(0,0),P(3,0)); log('move drag',[await S(),await st()]); 
 await tool('rotate'); await tap(P(3,0)); await tap(P(5,0)); await tap(P(3,3)); log('rotate taps',await S()); await tool('scale'); const g=await page.evaluate(()=>{const v=document.querySelector('#view').getBoundingClientRect();const e=document.querySelector('.grip').getBoundingClientRect();return{x:e.x+5,y:e.y+5,n:document.querySelectorAll('.grip').length}}); await drag(g,{x:g.x-40,y:g.y+30}); log('scale drag',[g.n,await S()]);
 await tool('arc'); await tap(P(-6,0)); await tap(P(-3,0)); await tap(P(-4,-2)); log('arc taps',await S()); await tool('tape'); await tap(P(0,0)); await tap(P(5,0)); log('tape',await st()); await page.tap('#vcb'); log('tapping the measurements box focuses',await page.evaluate(()=>[document.activeElement.tagName,document.querySelector('#vcb').tagName,document.querySelector('#vcb').isContentEditable]));
 const m=await at(P(-6,6)); await T('touchStart',[m]); await page.waitForTimeout(900); await T('touchEnd',[]); log('long press',await st()); });
console.log('errors',b.errors); await b.close();
