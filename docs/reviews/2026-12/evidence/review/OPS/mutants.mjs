import fs from 'node:fs';
const R=process.env.PLUMBLINE;
const src=fs.readFileSync(R+'/app.js','utf8');
const M={
 'page-error':['function undoAction() {','function undoAction() { queueMicrotask(() => { throw new Error("mutant: uncaught error on every undo"); });'],
 'save-dead':["a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();",'a.remove();'],
 'stl-no-placement':['a.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(pl.matrix)','a.set(p[i], p[i + 1], p[i + 2])'],
 'step-root-only':['for (const inst of doc.insts) items.push(','for (const inst of []) items.push('],
 'no-rollback':['            tx.undo();\n            if (replaced)','            if (replaced)'],
 'no-color-carry':['if (!lines || !part.colors.size) return;','return;'],
 'delete-dead':['delete: () => { if (!selectionEmpty())','delete: () => { if (false)'],
 'prefs-not-loaded':['    loadPrefs();\n    buildInterface','    buildInterface'],
 'negative-length':["sign = -1; s = s.slice(1)","sign = 1; s = s.slice(1)"],
 'mouse-orbit-dead':["(c.mode === 'pan' ? panBy : orbitBy)(ev.x - c.x, ev.y - c.y, c.pivot);",''],
 'no-rotate-snap':['nearest = Math.round(ang / step) * step','nearest = ang'],
};
for (const [k,[a,b]] of Object.entries(M)) { const n=src.split(a).length-1; if(n!==1) {console.log('BAD',k,n);continue;}
 const d=`mut/${k}`; fs.rmSync(d,{recursive:true,force:true}); fs.mkdirSync(d,{recursive:true});
 for(const f of ['index.html','_headers']) fs.copyFileSync(`${R}/${f}`,`${d}/${f}`);
 fs.symlinkSync(`${R}/vendor.js`,`${d}/vendor.js`); fs.writeFileSync(`${d}/app.js`,src.replace(a,()=>b)); console.log(k); }
