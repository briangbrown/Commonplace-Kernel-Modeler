// The app's Tx.followColors rule against kernel lineage, for the operand that is "other" in unite/subtract/intersect.
import fs from 'node:fs';
const R=process.env.PLUMBLINE + '/';const K=await import(R+'node_modules/@commonplace-technologies/kernel/index.js');await K.loadKernel();
const src=fs.readFileSync(R+'app.js','utf8');const a=src.indexOf('    followColors(part, r) {'),b=src.indexOf('    setColors(part, change)');
const T=new Function('return class{app(d){d();}\n'+src.slice(a,b)+'}')();
const box=async(x)=>{const m=new K.Model();await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[x,0,0],[x+2,0,0],[x+2,2,0],[x,2,0]]},height:2});return m;};
for(const[verb,x]of[['unite',10],['unite',1],['subtract',1],['intersect',1]])for(const who of['receiver','other']){
 const A=await box(0),B=await box(x);const part={model:A,colors:new Map()};
 if(who==='receiver')for(const f of K.query(A).faceIds())part.colors.set(f,'#f00');
 const painted=who==='other'?6:part.colors.size;const r=await K[verb](A,{other:B});new T().followColors(part,r);
 const ids=new Set(K.query(A).faceIds());console.log(verb,x===10?'(disjoint)':'(overlapping)','painted operand:',who,painted,'-> result faces',ids.size,'painted',[...part.colors.keys()].filter(f=>ids.has(f)).length);}
