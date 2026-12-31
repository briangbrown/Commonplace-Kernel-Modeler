// Push cost and the skipped-check notice against model size; big models made by copying a saved document's records under new ids.
const R=process.env.PLUMBLINE + '/';
const K=await import(R+'node_modules/@commonplace-technologies/kernel/index.js'); await K.loadKernel();
const rect=(x,y)=>[[x,y,0],[x+2,y,0],[x+2,y+2,0],[x,y+2,0]];
const m=new K.Model();for(let i=0;i<100;i++)await K.draw.cuboid(m,{base:{kind:'rectangle',corners:rect((i%10)*3,Math.floor(i/10)*3)},height:2});
const doc=K.saveModel(m),txt=JSON.stringify(doc.mesh);
if(process.argv[2])console.log(JSON.stringify(doc.mesh.carriers).slice(0,300),JSON.stringify(doc.mesh.vertices[0]),Object.keys(doc.mesh.carrierOfFace??{}).slice(0,2));
for(const n of [1,4,8,16,40]){
  const out=structuredClone(doc);
  for(let k=1;k<n;k++){const c=JSON.parse(txt.replace(/"(z0[^"]*_[^"]*)"/g,`"$1q${k}"`));
    for(const v of c.vertices){const p=v.position??v.p??v;if(Array.isArray(p))p[0]+=40*k;else p.x+=40*k;}
    for(const key of Object.keys(out.mesh)){ if(key==='carriers'||key.startsWith('carrierOf'))continue; if(Array.isArray(out.mesh[key]))out.mesh[key].push(...c[key]);}
  }
  delete out.mesh.carriers;delete out.mesh.carrierOfFace;delete out.mesh.carrierOfHalfEdge;delete out.version;
  const l=K.loadModel(out,{tolerances:'keep'});if(!l.ok){console.log(n,JSON.stringify(l.error));continue;}
  const M=l.model,q=K.query(M);const tops=q.faceIds().filter(f=>q.face(f).normal[2]>.5);const seen=new Set();const ts=[];
  for(let i=0;i<12;i++){const t=performance.now();const r=await K.offset(M,{mode:'push',faceIds:[tops[i*7+3]],distance:.1});ts.push(performance.now()-t);if(!r.ok)seen.add('REF '+r.error.code);r.notices.forEach(x=>seen.add(x.code));}
  let t=performance.now();K.undo(M);const u=performance.now()-t;t=performance.now();const v=K.validate(M);const vt=performance.now()-t;
  t=performance.now();for(let i=0;i<10;i++)q.pickFace([1,1,50],[0,0,-1]);const pk=(performance.now()-t)/10;
  console.log("   each push ms:",ts.map(x=>x.toFixed(0)).join(" "));ts.sort((a,b)=>a-b);console.log(`${q.counts().faceCount} faces: push median ${ts[3].toFixed(0)} ms (max ${ts[5].toFixed(0)}), undo ${u.toFixed(0)}, validate ${vt.toFixed(0)} (${v.problems.length} problems), pickFace ${pk.toFixed(2)} ms, notices ${[...seen].join()||'none'}`);
}
