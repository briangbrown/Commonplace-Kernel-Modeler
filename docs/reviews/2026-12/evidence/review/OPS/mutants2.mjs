import fs from 'node:fs';
const R=process.env.PLUMBLINE; const src=fs.readFileSync(R+'/app.js','utf8');
const M={ // positive controls: behaviour the suite does claim to check
 'control-undo-cap':['const UNDO_CAP = 48;','const UNDO_CAP = 40;'],
 'control-array-off-by-one':['followMe(','followMe('],
};
delete M['control-array-off-by-one'];
M['control-no-autosave']=['localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(serializeDoc()))','void 0'];
for (const [k,[a,b]] of Object.entries(M)) { const n=src.split(a).length-1; if(n!==1){console.log('BAD',k,n);continue;}
 const d=`mut/${k}`; fs.rmSync(d,{recursive:true,force:true}); fs.mkdirSync(d,{recursive:true});
 for(const f of ['index.html','_headers']) fs.copyFileSync(`${R}/${f}`,`${d}/${f}`);
 fs.symlinkSync(`${R}/vendor.js`,`${d}/vendor.js`); fs.writeFileSync(`${d}/app.js`,src.replace(a,()=>b)); console.log(k); }
// version skew: an older vendor.js that lacks one name app.js imports
const d='mut/skew'; fs.rmSync(d,{recursive:true,force:true}); fs.mkdirSync(d,{recursive:true});
for(const f of ['index.html','_headers','app.js']) fs.copyFileSync(`${R}/${f}`,`${d}/${f}`);
const v=fs.readFileSync(R+'/vendor.js','utf8'); const v2=v.replace(/([\w$]+) as LineMaterial\b/,'$1 as LineMaterialOld'); console.log('skew changed', v2!==v); fs.writeFileSync(d+'/vendor.js',v2);
