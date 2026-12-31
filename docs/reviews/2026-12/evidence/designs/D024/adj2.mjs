// In the app: does every drawn edge segment of the kernel's display find a triangle on each side by shared points?
import { open } from './browser.mjs';
for (const query of ['?empty', '?sample']) {
const { page, close } = await open({ query, headers: false });
const out = await page.evaluate(async (query) => {
  const { K, THREE, ops, doc, defOf } = plumbline; const V=(x,y,z)=>new THREE.Vector3(x,y,z); const id=r=>r.faces?.[0]?.id??r.faces?.[0]; const res=[];
  const test=(name,model)=>{const fr=K.tessellate(model).frame({curvature:false,faceDebug:false});
    const key=(p,i,g)=>[p[i],p[i+1],p[i+2]].map(v=>Math.round(v*g)).join(',');
    const o={name,faces:fr.faces.length};
    for(const g of [1e6,1e4]){const t=performance.now();const map=new Map();for(const f of fr.faces){const p=f.positions;for(let i=0;i<f.triangleVertexCount*3;i+=9){const k=[0,3,6].map(j=>key(p,i+j,g));if(new Set(k).size<3)continue;for(let j=0;j<3;j++){const x=k[j],y=k[(j+1)%3],kk=x<y?x+'|'+y:y+'|'+x;map.set(kk,(map.get(kk)||0)+1);}}}
     let seg=0,zero=0,one=0,two=0,more=0;const kinds={};for(const e of fr.edges){const p=e.points;for(let i=0;i+5<p.length;i+=3){seg++;const x=key(p,i,g),y=key(p,i+3,g),n=map.get(x<y?x+'|'+y:y+'|'+x)||0;n===0?zero++:n===1?one++:n===2?two++:more++;if(!n){const s=(e.curved?'curved':'straight')+(e.soft?' soft':'');kinds[s]=(kinds[s]||0)+1;}}}
     o['1e-'+Math.log10(g)]={segments:seg,noTriangle:zero,one,two,more,kinds,ms:+(performance.now()-t).toFixed(1)};}
    res.push(o);};
  if(query==='?sample'){test('sample root',doc.root.model);const seen=new Set();for(const i of doc.insts){if(seen.has(i.defId))continue;seen.add(i.defId);test(defOf(i).name,defOf(i).part.model);}return res;}
  const f=id(await ops.circle(V(0,0,0),1.2,V(0,0,1)));await ops.push(f,3);test('cylinder',doc.root.model);
  const b=id(await ops.rectangle([V(4,0,0),V(8,0,0),V(8,4,0),V(4,4,0)]));await ops.push(b,.3);
  const q=K.query(doc.root.model);const top=q.faceIds().find(x=>{const y=q.face(x);return y.normal?.[2]>.9&&Math.abs(q.position(q.vertexIds().find(()=>true))[2])>=0&&y.holes.length===0&&y.flat&&K.query(doc.root.model).face(x).outline?.length===4});
  const h=id(await ops.circle(V(6,2,.3),.8,V(0,0,1),top));try{await ops.push(h,-.3);}catch(e){res.push(e.message)}test('cylinder and slab with a round hole',doc.root.model);
  return res;
}, query);
for(const o of out)console.log(JSON.stringify(o)); await close();}
