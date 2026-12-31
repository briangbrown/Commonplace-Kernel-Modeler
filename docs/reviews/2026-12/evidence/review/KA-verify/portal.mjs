// The app's followMeSolid with a SQUARE profile on paths that run vertically; and raw sweep on the same.
import fs from 'node:fs';
const R=process.env.PLUMBLINE + '/';
const K=await import(R+'node_modules/@commonplace-technologies/kernel/index.js');
const {Vector3:V3,Matrix4:M4}=await import(R+'node_modules/three/build/three.module.js');
await K.loadKernel();
const src=fs.readFileSync(R+'app.js','utf8');const cut=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b));
const code=cut('const must =','/** Make a group definition')+cut('/** Order straight edges','/* ───────────────────────────── 6. Display');
class Refusal extends Error{}
const f=new Function('K','V3','M4','Refusal','AXES','clamp','vec','arr','kmat','IDENT',code+';return followMeSolid;')(K,V3,M4,Refusal,[new V3(1,0,0),new V3(0,1,0),new V3(0,0,1)],(x,a,b)=>Math.min(b,Math.max(a,x)),(a)=>new V3(...a),(v)=>[v.x,v.y,v.z],(m)=>({elements:Array.from(m.elements)}),new M4());
const h=.25;
const sq=(cx,cy,z)=>[[cx-h,cy-h,z],[cx+h,cy-h,z],[cx+h,cy+h,z],[cx-h,cy+h,z]];
const cases=[
 ['portal up-across-down, square centred',[[0,0,0],[0,0,8],[5,0,8],[5,0,0]],sq(0,0,0),false,.25*21,[-h,-h,0,5+h,h,8+h]],
 ['portal, profile beside the path (outside, touching)',[[0,0,0],[0,0,8],[5,0,8],[5,0,0]],sq(-h,0,0),false,.25*(21+4*h),[-2*h,-h,0,5+2*h,h,8+2*h]],
 ['up then across along Y',[[0,0,0],[0,0,8],[0,6,8]],sq(0,0,0),false,.25*14,[-h,-h,0,h,6,8+h]],
 ['closed vertical rectangle (window frame), profile on left upright',[[0,0,0],[4,0,0],[4,0,5],[0,0,5]],sq(0,0,2.5),true,.25*18,[-h,-h,-h,4+h,h,5+h]],
 ['closed horizontal rectangle (control)',[[0,0,0],[4,0,0],[4,5,0],[0,5,0]],[[-h,2.5,-h],[h,2.5,-h],[h,2.5,h],[-h,2.5,h]],true,.25*18,[-h,-h,-h,4+h,5+h,h]],
 ['gable rake: slope up and down in a vertical plane',[[0,0,0],[5,0,4],[10,0,0]],null,false,null,null],
];
for(const[n,path,prof0,closed,vol,box]of cases){
 let prof=prof0; if(!prof){const L=Math.hypot(5,4),c=5/L,s=4/L;prof=[[-h,-h],[h,-h],[h,h],[-h,h]].map(([a,b])=>[-s*b,a,c*b]);}
 const m=new K.Model();const pl=await K.draw.line(m,{points:path,closed});
 const lf=K.query(m).faceIds(); const ids=[...new Set(pl.value.halfEdgeIds.map(e=>K.query(m).edgeIdOf(e)))];
 const pts=pl; const pr=await K.draw.line(m,{points:prof,closed:true}); const face=pr.created.faces.find(x=>!lf.includes(x));
 try{ const q0=K.query(m); const live=q0.edgeIds().filter(e=>{const E=q0.edge(e);const on=(v)=>{const p=q0.position(v);return path.some((a,i)=>{const b=path[(i+1)%path.length];if(!closed&&i===path.length-1)return false;const A=new V3(...a),d=new V3(...b).sub(A),w=new V3(...p).sub(A),t=w.dot(d)/d.lengthSq();return t>-1e-6&&t<1+1e-6&&w.clone().addScaledVector(d,-t).length()<1e-6;});};const mid=q0.edgePointAt(e,.5);const mm=[mid.x??mid[0],mid.y??mid[1],mid.z??mid[2]];const A=(p)=>p; const o=(p)=>path.some((a,i)=>{const b=path[(i+1)%path.length];if(!closed&&i===path.length-1)return false;const a0=new V3(...a),d=new V3(...b).sub(a0),w=new V3(...p).sub(a0),t=w.dot(d)/d.lengthSq();return t>-1e-6&&t<1+1e-6&&w.clone().addScaledVector(d,-t).length()<1e-6;});return on(E.start)&&on(E.end)&&o(mm);});
  const r=await f({model:m,get q(){return K.query(m)}},live,face);const q=K.query(r),b=q.bounds();
  console.log(n,'| vol',q.massProperties().volume?.toFixed(4),'want',vol?.toFixed(4)??'-','| bodies',q.bodies().map(x=>x.closed).join(),'| bounds',[...b.min,...b.max].map(x=>+x.toFixed(3)).join(' '),'| want',box?.join(' ')??'-');
 }catch(e){console.log(n,'| REFUSED',e.message);} }
