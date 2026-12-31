import fs from 'node:fs';
const entries = JSON.parse(fs.readFileSync(process.argv[2]));
const src = fs.readFileSync(process.env.PLUMBLINE + '/app.js','utf8');
const n = src.length; const hit = new Uint8Array(n);
const fnHit = new Map();
console.log('page loads captured', entries.length, 'src same', entries.every(e=>!e.source||e.source===src));
for (const e of entries) {
  const c = new Int32Array(n).fill(-1);
  // V8 ranges nest: apply outer first
  const rs = e.functions.flatMap(f=>f.ranges).sort((a,b)=>(a.startOffset-b.startOffset)||(b.endOffset-a.endOffset));
  for (const r of rs) c.fill(r.count, r.startOffset, r.endOffset);
  for (let i=0;i<n;i++) if (c[i]>0) hit[i]=1;
  for (const f of e.functions) { const r=f.ranges[0], k=f.functionName+'@'+r.startOffset; fnHit.set(k,(fnHit.get(k)||0)+r.count); }
}
const lines = src.split('\n'); let off=0, code=0, cov=0; const lc=[];
const sec=[[1,'top'],[6,'helpers'],[34,'units'],[72,'document'],[129,'transactions'],[263,'operations'],[769,'display'],[1101,'camera'],[1218,'inference'],[1365,'tools'],[2241,'input'],[2381,'interface'],[2597,'files'],[2675,'sample'],[2734,'start']];
const S=sec.map(([l,nm])=>({l,nm,c:0,h:0}));
lines.forEach((t,i)=>{ const a=off; off+=t.length+1; const tr=t.trim(); if(!tr||/^(\/\/|\/\*|\*)/.test(tr)||/^[\]\[{}();,]+$/.test(tr)) {lc.push(null);return;}
  let miss=0,tot=0; for(let k=a;k<a+t.length;k++) if(!/\s/.test(src[k])){tot++; if(!hit[k]) miss++;}
  const ok = miss/tot<0.2; lc.push(ok); code++; if(ok)cov++; const s=[...S].reverse().find(s=>s.l<=i+1); s.c++; if(ok)s.h++; });
console.log('lines', cov, code, (100*cov/code).toFixed(1)+'%');
for(const s of S) if(s.c) console.log(s.nm.padEnd(14), `${s.h}/${s.c}`, (100*s.h/s.c).toFixed(0)+'%');
const lineOf=o=>src.slice(0,o).split('\n').length;
console.log('never called:'); console.log([...fnHit].filter(([k,v])=>!v&&!k.startsWith('@')).map(([k])=>{const [nm,o]=k.split('@');return nm+':'+lineOf(+o)}).join(', '));
console.log('anonymous never called:', [...fnHit].filter(([k,v])=>!v&&k.startsWith('@')).length, 'functions total', fnHit.size);
let run=[]; const out=[]; lc.forEach((v,i)=>{ if(v===false) run.push(i+1); else if(v===true){ if(run.length>=3) out.push(run[0]+'-'+run.at(-1)); run=[]; } });
console.log('uncovered runs >=3 code lines:', out.join(' '));
