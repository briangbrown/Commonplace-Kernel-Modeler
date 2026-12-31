// Prototype of the display ideas of D024 in headless Chromium: contour lines in one draw, three lights, two-tone highlights, ground veil.
import { open } from './browser.mjs';
import fs from 'node:fs';
const { page, close, errors } = await open({ query: '?empty', headers: false });
const out = await page.evaluate(async () => {
  const { K, THREE, ops, doc } = plumbline; const V = (x,y,z)=>new THREE.Vector3(x,y,z);
  const res = {};
  // geometry: a box, a cylinder, a slab with a round hole, a group-like pair, a buried box
  const top = (pred) => { const q = doc.root.q; return q.faceIds().filter(f=>{const n=q.face(f).normal; return n && Math.abs(n[2])>.9;}).find(pred); };
  const at = (x,y)=> (f)=>{ const h=K.query(doc.root.model).face(f); return h && h.centroid ? Math.hypot(h.centroid[0]-x,h.centroid[1]-y)<.3 : false; };
  const box = async (x0,y0,x1,y1,h)=>{ const r = await ops.rectangle([V(x0,y0,0),V(x1,y0,0),V(x1,y1,0),V(x0,y1,0)]); const f=r.faces?.[0]?.id ?? r.faces?.[0]; await ops.push(f,h); return f; };
  const log=[]; const safe=async(n,f)=>{try{log.push([n,JSON.stringify(await f())])}catch(e){log.push([n,'ERR '+e.message])}};
  await safe('box',()=>box(-6,-2,-2,2,3));
  await safe('cyl',async()=>{const r=await ops.circle(V(2,0,0),1.2,V(0,0,1)); const f=r.faces?.[0]?.id??r.faces?.[0]; await ops.push(f,3); return f;});
  await safe('buried',()=>box(6,-2,9,2,-2));
  await safe('buriedTop',()=>box(6.5,3,8.5,5,1.5));
  res.log=log;
  const frame = K.tessellate(doc.root.model).frame({ curvature:false, faceDebug:false });
  // adjacency by position
  const key=(p,i)=>[p[i],p[i+1],p[i+2]].map(v=>Math.round(v*1e4)).join(','); 
  const t0=performance.now();
  const tris=[], map=new Map();
  for(const f of frame.faces){const p=f.positions; for(let i=0;i<f.triangleVertexCount*3;i+=9){const k=[key(p,i),key(p,i+3),key(p,i+6)]; const a=V(p[i],p[i+1],p[i+2]),b=V(p[i+3],p[i+4],p[i+5]),c=V(p[i+6],p[i+7],p[i+8]); const n=b.clone().sub(a).cross(c.clone().sub(a)); if(n.length()<1e-14)continue; n.normalize(); const T={n,face:f.face.id,v:[a,b,c]}; tris.push(T); for(let e=0;e<3;e++){const x=k[e],y=k[(e+1)%3],kk=x<y?x+'|'+y:y+'|'+x; const L=map.get(kk)||[]; L.push({T,opp:T.v[(e+2)%3],a:T.v[e],b:T.v[(e+1)%3]}); map.set(kk,L);} }}
  let one=0,two=0,more=0; for(const L of map.values()) L.length===1?one++:L.length===2?two++:more++;
  res.mesh={faces:frame.faces.length,tris:tris.length,edgesOne:one,edgesTwo:two,edgesMore:more};
  const segs=[]; const hard=new Set(); let miss=0,seam=0;
  for(const e of frame.edges){const p=e.points; for(let i=0;i+5<p.length;i+=3){const x=key(p,i),y=key(p,i+3),kk=x<y?x+'|'+y:y+'|'+x; const L=map.get(kk); if(!L||L.length!==2){miss++;continue;} hard.add(kk); const smooth=L[0].T.n.dot(L[1].T.n)>Math.cos(12*Math.PI/180); const isSeam=L[0].T.face===L[1].T.face; if(isSeam)seam++; segs.push({L,kind:(e.soft||isSeam)?0:1});}}
  let inner=0; for(const [kk,L] of map){ if(hard.has(kk)||L.length!==2) continue; if(L[0].T.n.dot(L[1].T.n)>0.9999999) continue; inner++; segs.push({L,kind:0}); }
  res.segs={hard:hard.size,hardUnmatched:miss,seam,inner,total:segs.length,ms:+(performance.now()-t0).toFixed(1),edges:frame.edges.length};
  // renderer
  const W=1100,H=640; const cv=document.createElement('canvas'); const R=new THREE.WebGLRenderer({canvas:cv,antialias:true,preserveDrawingBuffer:true}); R.setSize(W,H,false);
  R.shadowMap.enabled=true; R.shadowMap.type=THREE.PCFSoftShadowMap;
  const S=new THREE.Scene(); S.background=new THREE.Color('#e8ecef');
  const cam=new THREE.PerspectiveCamera(35,W/H,.1,500); cam.up.set(0,0,1); cam.position.set(16,-22,14); cam.lookAt(1,0,.6); cam.updateMatrixWorld();
  const pi=Math.PI, mk=(lights)=>{};
  const hemi=new THREE.HemisphereLight(0xffffff,new THREE.Color().setRGB(.24/.54,.24/.54,.24/.54),.54*pi); hemi.position.set(0,0,1); S.add(hemi);
  const sun=new THREE.DirectionalLight(0xffffff,.45*pi); sun.position.set(-.3,-.75,1).normalize().multiplyScalar(40); sun.castShadow=true; sun.shadow.mapSize.set(2048,2048); Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:5,far:90}); sun.shadow.bias=-.0004; sun.shadow.normalBias=.02; S.add(sun,sun.target);
  const back=new THREE.DirectionalLight(0xffffff,.11*pi); back.position.set(1,0,0).multiplyScalar(40); S.add(back,back.target);
  const paintOf=(id)=>new THREE.Color(1,1,1);
  const g=new THREE.BufferGeometry(); {const P=[],N=[];for(const f of frame.faces){const n=f.triangleVertexCount*3;P.push(...f.positions.subarray(0,n));N.push(...f.normals.subarray(0,n));} g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));}
  const mesh=new THREE.Mesh(g,new THREE.MeshLambertMaterial({color:0xffffff,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,shadowSide:THREE.DoubleSide})); mesh.castShadow=mesh.receiveShadow=true; S.add(mesh);
  // contour line material
  const lineGeo=(segs)=>{const q=new THREE.InstancedBufferGeometry(); q.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,0, 1,0,0, -1,1,0, 1,1,0],3)); q.setIndex([0,2,1,2,3,1]); const A=[],B=[],C0=[],C1=[],Kd=[]; for(const s of segs){A.push(...s.L[0].a.toArray());B.push(...s.L[0].b.toArray());C0.push(...s.L[0].opp.toArray());C1.push(...s.L[1].opp.toArray());Kd.push(s.kind);} const at=(n,a,k)=>q.setAttribute(n,new THREE.InstancedBufferAttribute(new Float32Array(a),k)); at('a',A,3);at('b',B,3);at('c0',C0,3);at('c1',C1,3);at('kind',Kd,1); q.instanceCount=segs.length; return q;};
  const lineMat=(o)=>new THREE.ShaderMaterial({uniforms:{res:{value:new THREE.Vector2(W,H)},wEdge:{value:o.edge},wOut:{value:o.out},color:{value:new THREE.Color(o.color)},alpha:{value:o.alpha??1},dash:{value:o.dash??0}},transparent:!!o.alpha||!!o.dash,depthWrite:!o.over,depthFunc:o.hidden?THREE.GreaterDepth:THREE.LessEqualDepth,side:THREE.DoubleSide,
   vertexShader:`attribute vec3 a,b,c0,c1;attribute float kind;uniform vec2 res;uniform float wEdge,wOut;varying float along;
    vec2 px(vec4 c){return c.xy/c.w*res*.5;}
    void main(){mat4 M=projectionMatrix*modelViewMatrix;vec4 A=M*vec4(a,1.),B=M*vec4(b,1.),C=M*vec4(c0,1.),D=M*vec4(c1,1.);
     vec2 p=px(A),q=px(B),d=normalize(q-p+vec2(1e-6,0.)),n=vec2(-d.y,d.x);float s0=dot(px(C)-p,n),s1=dot(px(D)-p,n);
     bool contour=s0*s1>=0.;float w=contour?wOut:kind*wEdge;
     vec4 e=position.y<.5?A:B;vec2 o=(n*position.x+d*(position.y*2.-1.))*w*.5;e.xy+=o/(res*.5)*e.w;e.z-=2e-5*e.w;along=position.y*length(q-p);
     gl_Position=w>0.?e:vec4(2.,2.,2.,1.);}`,
   fragmentShader:`uniform vec3 color;uniform float alpha,dash;varying float along;void main(){if(dash>0.&&mod(along,dash*2.)>dash)discard;gl_FragColor=vec4(color,alpha);
     #include <colorspace_fragment>
    }`});
  const gm=new THREE.Mesh(new THREE.PlaneGeometry(400,400),new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{},vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`void main(){gl_FragColor=vec4(${[0xdc,0xdf,0xd6].map(x=>(x/255).toFixed(4)).join(',')},.8);}`})); gm.position.z=-.004; gm.renderOrder=10; 
  const lg=lineGeo(segs); const lines=new THREE.Mesh(lg,lineMat({edge:1.2,out:2.4,color:'#1c1c21'})); lines.frustumCulled=false; lines.renderOrder=1; S.add(lines);
  R.info.autoReset=false;
  const shot=(name)=>{R.info.reset();R.render(S,cam);const c=R.info.render.calls;(res.calls??={})[name]=c;(window.__shots??={})[name]=cv.toDataURL('image/png');};
  const read=(p)=>{const s=V(...p).project(cam);const c2=document.createElement('canvas');c2.width=W;c2.height=H;const x=c2.getContext('2d');x.drawImage(cv,0,0);return [...x.getImageData(Math.round((s.x*.5+.5)*W),Math.round((-s.y*.5+.5)*H),1,1).data].slice(0,3);};
  shot('plain'); res.box={top:read([-4,0,3]),S:read([-3,-2,2.2]),E:read([-2,1,1.5])};
  // all four walls: rotate camera
  const p0=cam.position.clone(); cam.position.set(-24,22,12); cam.lookAt(-4,0,1); cam.updateMatrixWorld(); R.render(S,cam); res.box.N=read([-5,2,1.5]); res.box.W=read([-6,.5,1.5]); cam.position.copy(p0); cam.lookAt(1,0,.6); cam.updateMatrixWorld();
  S.add(gm); shot('ground');
  // highlight: selected cylinder as a group (contour only) and hover of the box's top, two tones, hidden part dashed
  const near=(x,y,r)=>segs.filter(s=>{const m=s.L[0].a.clone().add(s.L[0].b).multiplyScalar(.5);return Math.hypot(m.x-x,m.y-y)<=r;}); const cyl=lineGeo(near(2,0,1.25)), bx=lineGeo(near(-4,0,3));
  mesh.material.color.set('#c96f4a');
  const add=(geo,o,ro)=>{const m=new THREE.Mesh(geo,lineMat(o));m.frustumCulled=false;m.renderOrder=ro;S.add(m);return m;};
  for(const geo of [cyl,bx]){add(geo,{edge:0,out:5,color:'#ffffff',over:1},20);add(geo,{edge:0,out:2.5,color:'#0b3ba8',over:1},21);add(geo,{edge:0,out:1.2,color:'#0b3ba8',alpha:.6,dash:5,hidden:1,over:1},22);}
  // dots on the box's south wall
  const dots=new THREE.Mesh(new THREE.PlaneGeometry(4,3),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`void main(){vec2 c=floor(gl_FragCoord.xy/6.);vec2 f=mod(gl_FragCoord.xy,6.)-3.;if(mod(c.x+c.y,2.)<.5||length(f)>2.2)discard;bool core=length(f)<1.5;gl_FragColor=vec4(core?vec3(.043,.231,.659):vec3(1.),1.);}`})); dots.position.set(-4,-2.001,1.5); dots.rotation.x=Math.PI/2; dots.renderOrder=5; S.add(dots);
  shot('highlight');
  { // the contour test in parallel projection and under a mirrored, stretched matrix: dark pixels at the cylinder's two sides, none at its seam
    S.remove(gm); for(const o of [...S.children]) if(o.renderOrder>=5) S.remove(o); mesh.material.color.set('#ffffff');
    const row=(cam2,M,w=60)=>{ for(const o of [mesh,lines]){o.matrixAutoUpdate=false;o.matrix.copy(M);o.updateMatrixWorld(true);} R.render(S,cam2); const c2=document.createElement('canvas');c2.width=W;c2.height=H;const x=c2.getContext('2d');x.drawImage(cv,0,0); const mid=V(2,0,1.5).applyMatrix4(M).project(cam2); const yy=Math.round((-mid.y*.5+.5)*H), xx=Math.round((mid.x*.5+.5)*W); const d=x.getImageData(xx-w,yy,2*w,1).data; const runs=[];let on=false;for(let i=0;i<2*w;i++){const dark=d[i*4]<90; if(dark&&!on)runs.push(i-w); on=dark;} return runs; };
    const oc=new THREE.OrthographicCamera(-9.5,9.5,5.5,-5.5,.1,200); oc.up.set(0,0,1); oc.position.set(16,-22,14); oc.lookAt(1,0,.6); oc.updateMatrixWorld();
    const I=new THREE.Matrix4(), Mi=new THREE.Matrix4().makeScale(-1,1,1), St=new THREE.Matrix4().makeScale(1,1.8,1);
    res.darkRuns={perspective:row(cam,I),parallel:row(oc,I,85),mirrored:row(cam,Mi,50),stretched:row(oc,St,130)};
  }
  return res;
});
const shots = await page.evaluate(() => window.__shots);
for (const [k, v] of Object.entries(shots)) fs.writeFileSync(`shot-${k}.png`, Buffer.from(v.split(',')[1], 'base64'));
console.log(JSON.stringify(out, null, 1)); console.log('errors', errors);
await close();
