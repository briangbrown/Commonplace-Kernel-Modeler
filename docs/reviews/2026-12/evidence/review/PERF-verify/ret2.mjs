import fs from 'node:fs'; import v8 from 'node:v8';
const R=import.meta.dirname + '/kcopy/node_modules/@commonplace-technologies/kernel/';
const K=await import(R+'index.js'); await K.loadKernel();
const doc=JSON.parse(fs.readFileSync('out/doc-root-'+process.argv[2]+'.json','utf8'));
const m=K.loadModel(doc.root.mesh,{tolerances:'keep'}).model;
const q=K.query(m);const f=q.faceIds().find(id=>q.face(id).normal?.[2]>0.9);
const h=()=>{gc();gc();return process.memoryUsage().heapUsed};
let e=0;const run=async n=>{for(let i=0;i<n;i++){const r=await K.offset(m,{mode:'push',faceIds:[f],distance:e++%2?-0.1:0.1});if(!r.ok)throw Error();K.tessellate(m).frame({curvature:false,faceDebug:false}).faces.length}};
await run(80);const p=h();await run(80);console.log(process.argv[2],'boxes: KB/edit',((h()-p)/80/1e3).toFixed(1));
if(process.argv[3]){
const s=JSON.parse(fs.readFileSync(v8.writeHeapSnapshot('out/h.heapsnapshot')));fs.rmSync('out/h.heapsnapshot');
const nf=s.snapshot.meta.node_fields.length,ef=s.snapshot.meta.edge_fields.length,NT=s.snapshot.meta.node_types[0],ET=s.snapshot.meta.edge_types[0];
const N=s.nodes.length/nf,par=new Int32Array(N).fill(-1),pe=new Int32Array(N),first=new Int32Array(N+1);let c=0;for(let i=0;i<N;i++){first[i]=c;c+=s.nodes[i*nf+4]}first[N]=c;
const Q=[0];par[0]=0;for(let k=0;k<Q.length;k++){const u=Q[k];for(let j=first[u];j<first[u+1];j++){if(ET[s.edges[j*ef]]==='weak')continue;const v=s.edges[j*ef+2]/nf;if(par[v]<0){par[v]=u;pe[v]=j;Q.push(v)}}}
const nm=i=>s.strings[s.nodes[i*nf+1]].slice(0,24);const path=i=>{const o=[];for(let k=0;k<9&&i>0;k++){const j=pe[i],t=ET[s.edges[j*ef]];const l=(t==='element'||t==='hidden')?'[]':s.strings[s.edges[j*ef+1]];o.push(l.slice(0,30)+'<'+nm(par[i])+'>');i=par[i]}return o.join(' <- ')};
const g={};for(let i=0;i<N;i++){if(NT[s.nodes[i*nf]]!=='array'||par[i]<0)continue;const k=path(i);(g[k]??=[0,0])[0]++;g[k][1]+=s.nodes[i*nf+3]}
console.log(Object.entries(g).sort((a,b)=>b[1][1]-a[1][1]).slice(0,7).map(([k,v])=>v[0]+' arrays '+Math.round(v[1]/1e3)+'KB '+k).join('\n'));}
