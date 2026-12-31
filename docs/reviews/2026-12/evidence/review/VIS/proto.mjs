import { serve } from './browser.mjs'; import { createRequire } from 'node:module'; import fs from 'node:fs';
const root=process.cwd()+'/proto'; const {server,base}=await serve({root});
const {chromium}=createRequire(process.env.PLUMBLINE + '/')('playwright');
const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await (await b.newContext({viewport:{width:1360,height:860},deviceScaleFactor:2})).newPage(); p.setDefaultTimeout(180000); p.on('pageerror',e=>console.log('ERR',e.message)); p.on('console',m=>m.type()==='error'&&console.log('CON',m.text()));
await p.goto(base+'?sample'); await p.evaluate(()=>plumbline.ready); await p.waitForTimeout(500);
const V={x:92,y:39,width:1032,height:788}; const shot=async n=>{await p.evaluate(()=>__V.requestRender()); await p.waitForTimeout(1500); await p.screenshot({path:`s/${n}.png`,clip:V,timeout:180000});};
const time=()=>p.evaluate(()=>{const g=__V.renderer.getContext(),px=new Uint8Array(4),f=window.__draw||(()=>__V.renderer.render(__V.scene,__V.camera));const t=[];for(let i=0;i<6;i++){const a=performance.now();f();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px);t.push(performance.now()-a);}return t.sort((x,y)=>x-y)[2].toFixed(0);});
await shot('80-base'); console.log('base ms',await time());
// 1 relight only
await p.evaluate(()=>{const {scene,sun}=__V;scene.traverse(o=>{if(o.isHemisphereLight){o.color.set(0xeaf1ff);o.groundColor.set(0x9a9488);o.intensity=1.9;window.__h=o;}});sun.color.set(0xfff4e2);sun.intensity=1.9;__V.groundShadow.material.opacity=.3;});
await shot('81-relit'); console.log('relit ms',await time());
// 2 naive GTAO
const setup=async(hideFat)=>p.evaluate(async(hideFat)=>{const m=await import('./vendor.js');const {renderer,scene,camera}=__V;const w=renderer.domElement.clientWidth,h=renderer.domElement.clientHeight;
 const rt=new m.THREE.WebGLRenderTarget(w*2,h*2,{type:m.THREE.HalfFloatType,samples:4});const c=new m.EffectComposer(renderer,rt);c.setPixelRatio(2);c.setSize(w,h);
 c.addPass(new m.RenderPass(scene,camera));const g=new m.GTAOPass(scene,camera,w,h);g.updateGtaoMaterial({radius:.6,distanceExponent:1,thickness:1,scale:1.2,samples:16,distanceFallOff:1,screenSpaceRadius:false});g.blendIntensity=1;
 if(hideFat){const r=g.render.bind(g);g.render=(...a)=>{const hid=[];scene.traverse(o=>{if(o.isLineSegments2&&o.visible){o.visible=false;hid.push(o);}});r(...a);hid.forEach(o=>o.visible=true);};}
 c.addPass(g);c.addPass(new m.OutputPass());window.__draw=()=>c.render();},hideFat);
await setup(false); await shot('82-gtao-naive'); console.log('gtao naive ms',await time());
await setup(true); await shot('83-gtao'); console.log('gtao ms',await time(), 'calls');
// profiles: inverted-hull-free test: draw silhouettes by kernel edges facing test is a design matter; skip
await p.evaluate(()=>{window.__draw=null;});
// high-res export test: render to 4x with the present renderer
console.log(await p.evaluate(()=>{const g=__V.renderer.getContext();return ['maxRB',g.getParameter(g.MAX_RENDERBUFFER_SIZE),'maxTex',g.getParameter(g.MAX_TEXTURE_SIZE),'maxSamples',g.getParameter(g.MAX_SAMPLES),'clip_control',!!g.getExtension('EXT_clip_control')].join(' ');}));
await b.close(); server.close();
