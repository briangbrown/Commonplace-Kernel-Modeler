import { open } from './browser.mjs';
const b = await open({ query: '?empty' }); const { page, ctx, base } = b;
const log=(k,v)=>console.log(k+': '+JSON.stringify(v));
const line=(p,n)=>p.evaluate(async n=>{const V=plumbline.THREE.Vector3;for(let i=0;i<n;i++)await plumbline.ops.line([new V(i,0,0),new V(i,1,0)]);},n);
const e=(p)=>p.evaluate(()=>[plumbline.stats().counts.edgeCount,document.querySelector('#status').textContent]);
await line(page,2); await page.waitForTimeout(600);
const p2=await ctx.newPage(); await p2.goto(base); await p2.evaluate(()=>plumbline.ready); log('tab 2 opens with',await e(p2));
await line(page,10); await page.waitForTimeout(600); log('tab 1 after more work (edges)',await e(page)); await p2.close({runBeforeUnload:true}); await page.waitForTimeout(800);
const p3=await ctx.newPage(); await p3.goto(base); await p3.evaluate(()=>plumbline.ready); log('after closing the idle tab 2, a fresh tab restores',await e(p3)); await b.close();
