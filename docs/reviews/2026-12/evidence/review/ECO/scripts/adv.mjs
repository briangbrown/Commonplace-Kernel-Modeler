import fs from 'fs';
const res=JSON.parse(fs.readFileSync('out/parsed.json'));
const body={}; for(const r of res) body[r.name]=[r.lv];
for(const [n,v] of [['three','0.181.2'],['esbuild','0.25.12'],['zod','3.25.76']]) body[n]=[...new Set([...(body[n]||[]),v])];
fs.writeFileSync('out/adv-req.json',JSON.stringify(body));
