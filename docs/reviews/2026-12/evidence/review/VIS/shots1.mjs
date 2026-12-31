import { open } from './browser.mjs';
const FT=.3048, ft=(x,y,z)=>[x*FT,y*FT,z*FT];
const o = await open({ query:'?sample', context:{ deviceScaleFactor:2, viewport:{width:1360,height:860} } });
const { page, at, click, move, idle } = o; page.setDefaultTimeout(120000);
const shot = async (n, clip)=>{ await page.waitForTimeout(250); await page.screenshot({path:`s/${n}.png`, timeout:120000, ...(clip?{clip}:{})}); };
const theme = t=>page.evaluate(t=>{const s=document.querySelector('#theme');s.value=t;s.dispatchEvent(new Event('change'));},t);
// grab renderer
await page.evaluate(()=>{ plumbline.THREE.Object3D.prototype.onBeforeRender=function(r,s,c){ window.__r=r; if(s?.isScene) window.__s=s; window.__c=c; }; plumbline.zoomFit(); });
await page.waitForTimeout(500);
console.log(JSON.stringify(await page.evaluate(()=>{const r=__r,g=r.getContext();return {cs:r.outputColorSpace,tm:r.toneMapping,exp:r.toneMappingExposure,ratio:r.getPixelRatio(),samples:g.getParameter(g.SAMPLES),depth:g.getParameter(g.DEPTH_BITS),aa:g.getContextAttributes(),info:r.info.render,mem:r.info.memory,rev:plumbline.THREE.REVISION,shadow:r.shadowMap.type,near:__c.near,far:__c.far,fog:!!__s.fog,rendererStr:g.getParameter(g.RENDERER)}})));
await theme('light'); await shot('01-light');
await theme('dark'); await shot('02-dark');
await theme('light');
for (const v of ['top','front','right','back','left']) { await page.evaluate(v=>plumbline.setView(v),v); await shot('03-'+v); }
await page.evaluate(()=>plumbline.setView('iso'));
// corner close-ups
const zoomTo = async (p,n)=>{ const s=await at(p); await page.mouse.move(s.x,s.y); for(let i=0;i<n;i++){ await page.mouse.wheel(0,-240); await page.waitForTimeout(60);} await shot; };
await zoomTo(ft(9.5,0,3),6); await shot('04-door-close');
await page.evaluate(()=>plumbline.setView('iso')); await zoomTo(ft(0,0,0),7); await shot('05-basecorner-close');
await page.evaluate(()=>plumbline.setView('iso')); await zoomTo(ft(-1,-1,8.4),7); await shot('06-eave-close');
// zoomed way out
await page.evaluate(()=>plumbline.setView('iso')); await page.mouse.move(700,430); for(let i=0;i<8;i++) await page.mouse.wheel(0,240); await shot('07-far');
for(let i=0;i<14;i++) await page.mouse.wheel(0,240); await shot('08-veryfar');
// horizon
await page.evaluate(()=>plumbline.setView('iso')); await page.mouse.move(700,430); await page.mouse.down({button:'right'}); await page.mouse.move(700,340,{steps:5}); await page.mouse.up({button:'right'}); await shot('09-low');
console.log(await page.evaluate(()=>JSON.stringify(plumbline.camera())));
// top bar etc.
await theme('light'); await page.evaluate(()=>plumbline.setView('iso'));
await page.mouse.move(33,110); await shot('10-tools-light',{x:0,y:0,width:96,height:520});
await shot('11-top-light',{x:0,y:0,width:1360,height:44}); 
await theme('dark'); await shot('12-tools-dark',{x:0,y:0,width:96,height:520}); await shot('13-top-dark',{x:0,y:0,width:1360,height:44});
// group select + panel
const roof=ft(8,2,10);
await theme('light'); await click(roof); await shot('14-groupsel-light'); await theme('dark'); await shot('15-panel-dark',{x:1124,y:36,width:236,height:824}); await theme('light');
// hover/selected face
await page.keyboard.press('Escape'); await click(ft(0,2,1.5)); await shot('16-facesel');
await page.keyboard.press('Escape'); await page.keyboard.press('p'); await move(ft(0,2,1.5)); await shot('17-pushhover');
await page.mouse.down(); const s=await at(ft(0,2,1.5)); await page.mouse.move(s.x-60,s.y+20,{steps:6}); await shot('18-pushpreview'); await page.mouse.up(); await page.keyboard.press('Escape'); await idle();
await page.keyboard.press('Space');
// scale grips
await click(roof); await page.keyboard.press('s'); await shot('19-scale'); await page.keyboard.press('Space');
// edit group fade
const r2=await at(roof); await page.mouse.dblclick(r2.x,r2.y); await idle(); await shot('20-ingroup'); await page.keyboard.press('Escape');
// marquee
await page.keyboard.press('Space'); await page.mouse.move(300,150); await page.mouse.down(); await page.mouse.move(800,600,{steps:4}); await shot('21-marquee'); await page.mouse.up(); await shot('22-marqsel');
console.log('errors',o.errors); await o.close();
