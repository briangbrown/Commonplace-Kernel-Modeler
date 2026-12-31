const P=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
const K=await import(P+'index.js'); await K.loadKernel(); const {Matrix4}=await import(P+'math.js');
const ok=r=>{if(!r.ok)throw new Error(r.error.code+' '+r.error.message);return r;};
const faceAt=(m,x)=>{const q=K.query(m);return q.faceIds().find(f=>q.face(f).outline.every(v=>Math.abs(q.position(v)[0]-x)<1e-9));};
// Edge a-b crosses face f of the same body, strictly inside both. moved: only pairs that involve a changed face or edge.
function cross(m,moved){const q=K.query(m);const T=1e-6;const fs=q.faceIds().map(f=>{const F=q.face(f);const loops=[F.outline,...(F.holes||[])];const vs=loops.flat();const box=[[1/0,1/0,1/0],[-1/0,-1/0,-1/0]];for(const v of vs){const p=q.position(v);for(let i=0;i<3;i++){box[0][i]=Math.min(box[0][i],p[i]);box[1][i]=Math.max(box[1][i],p[i]);}}return{f,vs:new Set(vs),box,moved:moved?moved.has(f):true};});
 const es=q.edgeIds().map(e=>{const E=q.edge(e);const p=[E.start,E.end];return{e,p,E};});
 let hits=0,nul=0,calls=0;
 for(const {e,p,E} of es){const a=q.position(p[0]),b=q.position(p[1]);const em=!moved||(E.faceIds).some(f=>moved.has(f));
  for(const F of fs){if(!em&&!F.moved)continue;if(F.vs.has(p[0])||F.vs.has(p[1]))continue;let o=true;for(let i=0;i<3;i++)if(Math.max(a[i],b[i])<F.box[0][i]-T||Math.min(a[i],b[i])>F.box[1][i]+T)o=false;if(!o)continue;calls++;
   const r=q.intersectEdgeFace(e,F.f);if(!r){nul++;continue;}
   for(const pt of r.points){const d=v=>Math.hypot(...v.map((c,i)=>c-pt.point[i]));if(pt.inside&&!pt.tangent&&d(a)>T&&d(b)>T)hits++;}}}
 return{hits,nul,calls};}
const m0=new K.Model();await K.draw.cuboid(m0,{base:{kind:'rectangle',corners:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]]},height:1});const q0=K.query(m0);console.log('edge record',JSON.stringify(q0.edge(q0.edgeIds()[0])).slice(0,300));
async function posts(){const m=new K.Model();ok(await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[0,0,0],[10,0,0],[10,4,0],[0,4,0]]},height:1}));
 for(const[x0,x1]of[[1,2],[6,7]]){const r=ok(await K.draw.rectangle(m,{corners:[[x0,1,1],[x1,1,1],[x1,3,1],[x0,3,1]]}));ok(await K.offset(m,{mode:'push',faceIds:[r.created.faces[0]],distance:6}));}
 const r=ok(await K.draw.rectangle(m,{corners:[[2,1.5,3],[2,2.5,3],[2,2.5,4],[2,1.5,4]]}));ok(await K.offset(m,{mode:'push',faceIds:[r.created.faces[0]],distance:2}));return m;}
{const m=await posts();console.log('built',cross(m),K.query(m).massProperties().volume);}
for(const d of[1,2,2.5,4]){const m=await posts();const r=await K.transformEntities(m,{entityIds:[faceAt(m,4)],matrix:new Matrix4().makeTranslation(d,0,0)},{bend:'fold'});console.log('move',d,r.ok?'committed':r.error.code,r.ok&&cross(m),r.ok&&K.validate(m).problems.length,K.query(m).massProperties().volume);}
{const m=await posts();ok(await K.offset(m,{mode:'push',faceIds:[faceAt(m,4)],distance:4}));console.log('push 4',cross(m),K.query(m).massProperties().volume);}
// Larger: n posts on one base, one arm; cost of testing the faces of the moved face and its neighbors against the rest.
for(const n of[20,80,320]){const m=new K.Model();ok(await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[0,0,0],[5*n,0,0],[5*n,4,0],[0,4,0]]},height:1}));
 for(let i=0;i<n;i++){const x=5*i+1;const r=ok(await K.draw.rectangle(m,{corners:[[x,1,1],[x+1,1,1],[x+1,3,1],[x,3,1]]}));ok(await K.offset(m,{mode:'push',faceIds:[r.created.faces[0]],distance:6}));}
 const r=ok(await K.draw.rectangle(m,{corners:[[2,1.5,3],[2,2.5,3],[2,2.5,4],[2,1.5,4]]}));ok(await K.offset(m,{mode:'push',faceIds:[r.created.faces[0]],distance:2}));
 const f=faceAt(m,4);ok(await K.transformEntities(m,{entityIds:[f],matrix:new Matrix4().makeTranslation(4,0,0)},{bend:'fold'}));
 const q=K.query(m);const mv=new Set(q.edgeIds().map(e=>q.edge(e).faceIds).filter(F=>F.includes(f)).flat());
 const t=[];let c;for(let i=0;i<9;i++){const s=performance.now();c=cross(m,mv);t.push(performance.now()-s);}t.sort((a,b)=>a-b);const v=performance.now();K.validate(m);console.log('posts',n,'faces',q.faceIds().length,'moved faces',mv.size,JSON.stringify(c),'median ms',t[4].toFixed(1),'validate ms',(performance.now()-v).toFixed(1));}
