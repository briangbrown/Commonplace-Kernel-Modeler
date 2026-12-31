import { open } from './browser.mjs';
const V={x:92,y:39,width:1032,height:788};
const o=await open({query:'?empty',context:{deviceScaleFactor:2,viewport:{width:1360,height:860}}}); const {page}=o; page.setDefaultTimeout(120000);
await page.evaluate(async()=>{const V3=plumbline.THREE.Vector3,op=plumbline.ops,q=plumbline.doc.root.q;let i=0;for(const c of ['#c96f4a','#c9a27a','#a8482e','#9cc3d5']){for(const k of [0,1]){const b=new Set(q.faceIds()),x=i*3,y=k*3;await op.rectangle([new V3(x,y,0),new V3(x+2,y,0),new V3(x+2,y+2,0),new V3(x,y+2,0)]);let f=q.faceIds().find(z=>!b.has(z));await op.push(f,1);await op.paint(q.faceIds().filter(z=>!b.has(z)),c);}i++;}
 for(let i=0;i<4;i++){const f=q.pickFace([i*3+1,1,9],[0,0,-1]);if(f)plumbline.selection.faces.add(f.faceId);} plumbline.syncView(); plumbline.setView('iso');});
await page.keyboard.press('b'); await o.move([1,4,1]); await page.waitForTimeout(300); await page.screenshot({path:'s/90-sel-on-paint.png',clip:V});
const lum=async()=>{const s=await o.at([1.6,4.6,1]);return s;}; 
const {default:x}={default:0}; const pts={}; for(const [n,p] of Object.entries({hoverTerra:[1.6,4.6,1],selTerra:[1.6,1.6,1],selBrick:[7.6,1.6,1],brick:[7.6,4.6,1]}))pts[n]=await o.at(p); console.log(JSON.stringify(pts));
await page.mouse.move(700,60); await page.waitForTimeout(200); await page.screenshot({path:'s/91-nohover.png',clip:V}); await o.close();
