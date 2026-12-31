import fs from 'fs';
const rows=fs.readFileSync('out/fetch-status.tsv','utf8').trim().split('\n').map(l=>l.split('\t'));
const res=[];
for(const [group,name,safe,code] of rows){
 const p=JSON.parse(fs.readFileSync(`packuments/${safe}.json`));
 const lv=p['dist-tags']?.latest; const v=p.versions?.[lv];
 if(!v){res.push({group,name,missing:true,err:p.error});continue}
 const all=Object.entries(p.time).filter(([k])=>k!=='created'&&k!=='modified'&&p.versions[k]).sort((a,b)=>b[1].localeCompare(a[1]));
 const exp=JSON.stringify(v.exports||{});
 res.push({group,name,lv,date:p.time[lv].slice(0,10),anyDate:all[0][1].slice(0,10),anyV:all[0][0],
 lic:typeof v.license==='string'?v.license:JSON.stringify(v.license||v.licenses||null),
 size:v.dist.unpackedSize,files:v.dist.fileCount,deps:Object.keys(v.dependencies||{}).length,
 peers:Object.keys(v.peerDependencies||{}).filter(k=>!v.peerDependenciesMeta?.[k]?.optional),
 types:!!(v.types||v.typings||exp.includes('"types"')||exp.includes('.d.ts')),dep:v.deprecated||'',tarball:v.dist.tarball,tags:p['dist-tags'],engines:v.engines?.node||''});
}
fs.writeFileSync('out/parsed.json',JSON.stringify(res));
for(const r of res) console.log([r.group,r.name,r.lv,r.date,r.anyDate===r.date?'':r.anyDate+' '+r.anyV,r.lic,r.size?(r.size/1e6).toFixed(2):'?',r.deps,r.peers?.join(',')||'',r.types?'T':'noT',r.dep&&'DEPRECATED:'+r.dep,r.missing?'MISSING':''].join('|'));
