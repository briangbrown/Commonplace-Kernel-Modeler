globalThis.__page={localStorage:{getItem:()=>null,setItem(){}},location:{search:'?empty'}};
const S=await import('./session.generated.mjs'); await S.start(); const {K,THREE,FT,doc,ops,history}=S;
const med=a=>a.sort((x,y)=>x-y)[a.length>>1].toFixed(2), o={curvature:false,faceDebug:false};
const build=async()=>{const m=new K.Model(); for(let i=0;i<150;i++) await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[i*2,0,0],[i*2+1,0,0],[i*2+1,1,0],[i*2,1,0]]},height:1}); return m;};

// replaceLast: replacement with an accepted kernel step, then a refusal
const V=(x,y,z)=>new THREE.Vector3(x*FT,y*FT,z*FT); const vol=()=>{const m=doc.root.q.massProperties();return m?+(m.volume/FT**3).toFixed(2):null};
const ringUp=async()=>{await ops.replaceDocument('New',{root:new S.Part(),defs:new Map(),insts:[]}); history.undo.length=0; const r=await ops.rectangle([V(0,0,0),V(20,0,0),V(20,14,0),V(0,14,0)]); await ops.inset(r.faces[0],.5*FT); const ring=doc.root.q.faceIds().find(f=>doc.root.q.face(f).holes.length); await ops.push(ring,9*FT); return ring;};
for(const d of [1.5e-7,5e-7,1e-6,5e-6,1e-5,1e-4]){const ring=await ringUp(); const before=vol(),n=history.undo.length; const r=await ops.push(ring,d,{replaceLast:true}); console.log('retype',d,{result:!!r,status:S.host.status.at(-1).text.slice(0,70),volBefore:before,volAfter:vol(),entries:[n,history.undo.length],last:history.undo.at(-1)?.label,faces:doc.root.q.counts().faceCount,groups:doc.insts.length});}
