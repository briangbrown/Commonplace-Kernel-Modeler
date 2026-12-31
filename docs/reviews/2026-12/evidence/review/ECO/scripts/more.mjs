import fs from 'fs';
import {execFileSync} from 'child_process';
const res=JSON.parse(fs.readFileSync('out/parsed.json'));
const need=res.filter(r=>!r.types).concat(res.filter(r=>['occt-import-js','opencascade.js','web-ifc','replicache','n8ao','@commonplace-technologies/kernel','three-mesh-bvh','postprocessing'].includes(r.name)&&r.types));
const out={};
for(const r of need){
 const safe=r.name.replace('/','__');
 const f=`tarlists/${safe}.txt`;
 if(!fs.existsSync(f)){
  execFileSync('bash',['-c',`set -o pipefail; curl -sS --max-time 200 "$1" | tar -tz > "$2"`,'x',r.tarball,f]);
  await new Promise(s=>setTimeout(s,350));
 }
 const l=fs.readFileSync(f,'utf8').split('\n');
 const d=l.filter(x=>/\.d\.[mc]?ts$/.test(x));
 console.log(r.name,'dts',d.length,d.slice(0,3).join(' '),'| lic',l.filter(x=>/licen|copying|notice/i.test(x)&&x.split('/').length<4).join(' '));
}
console.log('--- meta');
for(const r of res){
 const p=JSON.parse(fs.readFileSync(`packuments/${r.name.replace('/','__')}.json`)); const v=p.versions[r.lv];
 const yr=Object.entries(p.time).filter(([k,t])=>p.versions[k]&&t>'2025-12-30'&&!k.includes('-')).length;
 const od=Object.keys(v.optionalDependencies||{}).length;
 console.log(r.name,'yr='+yr,'opt='+od,'maint='+(p.maintainers||[]).length,'repo='+(v.repository?.url||v.repository||''), Object.keys(v.dependencies||{}).slice(0,6).join(','), 'tags='+JSON.stringify(p['dist-tags']).slice(0,160));
}
