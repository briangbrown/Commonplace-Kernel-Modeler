import { serve } from './browser.mjs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const R=process.env.PLUMBLINE, M=(k)=>process.cwd()+'/mut/'+k;
const b = await chromium.launch({ args: ['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
async function on(root, q, fn, ctxOpts={}) { const {server,base}=await serve({root}); const c=await b.newContext({viewport:{width:1360,height:860},...ctxOpts}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.goto(base+q); let out; try { out=await fn(p,base); } catch(e){ out='ERR '+e.message.split('\n')[0]; } await c.close(); server.close(); return {out,errs:errs.slice(0,3)}; }
const ready=p=>p.evaluate(()=>plumbline.ready.then(()=>1));
const T={
 'no-rollback': async p=>{ await ready(p); return p.evaluate(async()=>{ const {ops,THREE,doc,stats}=plumbline,F=.3048,V=(x,y)=>new THREE.Vector3(x*F,y*F,0);
   await plumbline.K.draw.rectangle(doc.root.model,{corners:[[0,0,0],[20*F,0,0],[20*F,14*F,0],[0,14*F,0]]}); plumbline.syncView();
   const r=await ops.inset(doc.root.q.faceIds()[0], .5*F); const before=[stats().counts.faceCount,doc.insts.length,plumbline.history.undo.length];
   const ring=doc.root.q.faceIds().find(f=>doc.root.q.face(f).holes.length); const res=await ops.push(ring, NaN);
   return {before,res,after:[stats().counts.faceCount,doc.insts.length,plumbline.history.undo.length],status:document.querySelector('#status').textContent}; }); },
 'no-color-carry': async p=>{ await ready(p); return p.evaluate(async()=>{ const {ops,THREE,doc,stats,K}=plumbline,F=.3048;
   await K.draw.cuboid(doc.root.model,{base:{kind:'rectangle',corners:[[0,0,0],[4,0,0],[4,4,0],[0,4,0]]},height:3}); plumbline.syncView();
   const top=doc.root.q.faceIds().find(f=>doc.root.q.face(f).normal[2]>.9); await ops.paint([top],'#4f7a8a');
   await ops.line([new THREE.Vector3(0,2,3),new THREE.Vector3(4,2,3)]);
   const tops=doc.root.q.faceIds().filter(f=>doc.root.q.face(f).normal[2]>.9); return {topFaces:tops.length,painted:tops.filter(f=>doc.root.colors.has(f)).length}; }); },
 'stl-no-placement': async p=>{ await ready(p); return p.evaluate(async()=>{ const t=await plumbline.exportText('stl'); let mx=[-1e9,-1e9,-1e9]; for(const m of t.matchAll(/vertex (\S+) (\S+) (\S+)/g)) for(let i=0;i<3;i++) mx[i]=Math.max(mx[i],+m[i+1]); let h=0; for(let i=0;i<t.length;i++) h=(h*31+t.charCodeAt(i))|0; return {len:t.length,max:mx,h}; }); },
 'step-root-only': async p=>{ await ready(p); return p.evaluate(async()=>{ const t=await plumbline.exportText('step'); return {len:t.length,solids:(t.match(/MANIFOLD_SOLID_BREP/g)||[]).length}; }); },
 'negative-length': async p=>{ await ready(p); return p.evaluate(()=>plumbline.parseLength('-8','m')); },
};
for (const k in T) { const q=/stl|step/.test(k)?'?sample':'?empty'; console.log(k,'\n  original',JSON.stringify(await on(R,q,T[k])),'\n  mutant  ',JSON.stringify(await on(M(k),q,T[k]))); }
// version skew: new app.js with a vendor.js that lacks one imported name
console.log('skew', JSON.stringify(await on(M('skew'),'?sample',async p=>{ await p.waitForTimeout(2500); return p.evaluate(()=>({plumbline:typeof window.plumbline, loading:document.querySelector('#loading')?.textContent, status:document.querySelector('#status').textContent})); })));
// an autosave this build cannot read (as after a rollback past a format change)
console.log('unreadable autosave', JSON.stringify(await on(R,'?sample',async (p,base)=>{ await ready(p);
  await p.evaluate(()=>{ plumbline.autosaveNow(); }); 
  await p.goto('about:blank'); await p.goto(base+'?empty'); await ready(p);
  const len0=await p.evaluate(async()=>{ await plumbline.K.draw.cuboid(plumbline.doc.root.model,{base:{kind:'rectangle',corners:[[0,0,0],[4,0,0],[4,4,0],[0,4,0]]},height:3}); plumbline.syncView(); plumbline.autosaveNow(); const s=JSON.parse(localStorage.getItem('plumbline.autosave.v1')); return Object.keys(s.root.mesh); });
  // tag the user's model with a kernel format version this kernel does not know, on a page that does not autosave
  await p.route('**/blank.txt',r=>r.fulfill({body:'x',contentType:'text/plain'})); await p.goto(base.replace('index.html','blank.txt'));
  const set=await p.evaluate(()=>{ const s=JSON.parse(localStorage.getItem('plumbline.autosave.v1')); const o=s.root.mesh; const old=o.version??o.formatVersion; if('version' in o)o.version=9999; if('formatVersion' in o)o.formatVersion=9999; s.marker='USER-WORK'; localStorage.setItem('plumbline.autosave.v1',JSON.stringify(s)); return old; });
  await p.goto(base); await ready(p); const st=await p.evaluate(()=>({status:document.querySelector('#status').textContent,groups:plumbline.doc.insts.length,stillThere:/USER-WORK/.test(localStorage.getItem('plumbline.autosave.v1'))}));
  await p.waitForTimeout(600); const mid=await p.evaluate(()=>/USER-WORK/.test(localStorage.getItem('plumbline.autosave.v1')));
  await p.goto(base.replace('index.html','blank.txt')); const end=await p.evaluate(()=>/USER-WORK/.test(localStorage.getItem('plumbline.autosave.v1')));
  return {keys:len0,oldVersion:set,...st,after600ms:mid,afterLeaving:end}; })));
await b.close();
