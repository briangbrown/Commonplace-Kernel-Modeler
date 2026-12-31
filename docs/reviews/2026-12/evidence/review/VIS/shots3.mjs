import { open } from './browser.mjs';
const V={x:92,y:39,width:1032,height:788};
const mk = async (ctx={},query='?empty')=>{ const o=await open({query,context:{deviceScaleFactor:2,viewport:{width:1360,height:860},...ctx}}); o.page.setDefaultTimeout(120000);
 o.shot=async(n,clip=V)=>{await o.page.waitForTimeout(300);await o.page.screenshot({path:`s/${n}.png`,timeout:120000,...(clip?{clip}:{})});};
 await o.page.evaluate(()=>{ plumbline.THREE.Object3D.prototype.onBeforeRender=function(r,s,c){window.__r=r;if(s?.isScene)window.__s=s;window.__c=c;}; plumbline.zoomFit();
  window.box=async(x,y,z,w,d,h)=>{const V3=plumbline.THREE.Vector3,op=plumbline.ops,q=plumbline.doc.root.q;const b=new Set(q.faceIds());await op.rectangle([new V3(x,y,z),new V3(x+w,y,z),new V3(x+w,y+d,z),new V3(x,y+d,z)]);const f=q.faceIds().find(i=>!b.has(i));if(h)await op.push(f,h);return f;}; });
 await o.page.waitForTimeout(400); return o;};
const zoom=async(o,p,n)=>{const q=await o.at(p);await o.page.mouse.move(q.x,q.y);for(let i=0;i<Math.abs(n);i++){await o.page.mouse.wheel(0,n>0?-240:240);await o.page.waitForTimeout(50);}};
const step=async(n,f)=>{try{await f();}catch(e){console.log('STEP',n,e.message.split('\n')[0]);}};
await step('site',async()=>{ // small house on a 300 m site
 const o=await mk(); await o.page.evaluate(async()=>{await box(0,0,0,8,6,5);await box(300,200,0,20,20,15);plumbline.setView('iso');});
 console.log('site shadow',await o.page.evaluate(()=>{let l;__s.traverse(x=>{if(x.isDirectionalLight)l=x;});const c=l.shadow.camera;return {width:c.right-c.left,texel:(c.right-c.left)/l.shadow.mapSize.x,radius:l.shadow.radius};}));
 await zoom(o,[4,3,5],14); await o.shot('60-site-near'); await o.close();});
await step('depth',async()=>{ const o=await mk(); await o.page.evaluate(async()=>{await box(0,0,0,40,30,20);for(let i=0;i<5;i++)await box(2+i*7.5,50,0,6,20,.01*(i+1));plumbline.setView('iso');});
 for(let i=0;i<8;i++)await o.page.mouse.wheel(0,240); await o.shot('61-depth'); console.log('cam',await o.page.evaluate(()=>plumbline.camera())); await o.close();});
await step('misc',async()=>{ const o=await mk({}, '?sample'); const {page}=o;
 const info=await page.evaluate(()=>{let l;__s.traverse(x=>{if(x.isDirectionalLight)l=x;});const c=l.shadow.camera;return {w:c.right-c.left,texel:(c.right-c.left)/l.shadow.mapSize.x,calls:__r.info.render.calls,tris:__r.info.render.triangles};}); console.log('sample shadow',info);
 const cdp=await page.context().newCDPSession(page);
 // context loss + restore
 await page.evaluate(()=>{window.__e=__r.getContext().getExtension('WEBGL_lose_context');__e.loseContext();}); await page.waitForTimeout(400); await o.shot('62-lost'); await page.evaluate(()=>__e.restoreContext()); await page.waitForTimeout(800); await o.shot('63-restored'); await page.mouse.move(600,430); await page.mouse.wheel(0,-60); await o.shot('64-restored-after-input'); await o.close();});
await step('dpr',async()=>{ const o=await mk({deviceScaleFactor:1},'?sample'); const cdp=await o.page.context().newCDPSession(o.page); await cdp.send('Emulation.setDeviceMetricsOverride',{width:1360,height:860,deviceScaleFactor:2,mobile:false}); await o.page.waitForTimeout(500); console.log('dpr', await o.page.evaluate(()=>[devicePixelRatio,document.querySelector('canvas').width,document.querySelector('#view').clientWidth])); await o.close();});
await step('below',async()=>{ const o=await mk(); await o.page.evaluate(async()=>{await box(0,0,-3,8,6,3);await box(2,2,0,4,3,3);plumbline.setView('iso');}); await o.shot('65-belowgrade'); await o.close();});
await step('tools',async()=>{ const o=await mk(); const {page}=o; await page.evaluate(async()=>{await box(0,0,0,4,3,2.5);plumbline.setView('iso');});
 await page.keyboard.press('r'); await o.click([.5,0,.5]); await o.move([1.9,0,2]); await o.shot('66-rect'); await page.keyboard.press('Escape');
 await page.keyboard.press('c'); await o.click([2,1.5,2.5]); await o.move([2.7,1.8,2.5]); await o.shot('67-circle'); await page.keyboard.press('Escape');
 await page.keyboard.press('Space'); await o.click([1.3,0,1.2]); await page.keyboard.press('q'); await o.click([0,0,2.5]); await o.move([3,-1,2.5]); await o.shot('68-rotate'); await page.keyboard.press('Escape');
 await page.keyboard.press('Space'); const q=await o.at([2,1.5,2.5]); await page.mouse.move(q.x+300,q.y+200); await page.mouse.down(); await page.mouse.move(q.x-60,q.y-60,{steps:4}); await o.shot('69-crossing'); await page.mouse.up(); await page.keyboard.press('Escape');
 await page.keyboard.press('p'); await o.click([1.3,0,1.2]); await o.move([1.3,-1,1.2]); await page.waitForTimeout(400); await o.shot('70-pushout'); await page.keyboard.press('Escape');
 await page.keyboard.press('t'); await o.click([0,0,2.5]); await o.move([4,0,2.5]); await o.shot('71-tape',null); await o.close();});
