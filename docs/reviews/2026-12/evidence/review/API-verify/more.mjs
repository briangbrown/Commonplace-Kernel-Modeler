import * as A from './core.mjs'; import fs from 'node:fs'; import {spawn} from 'node:child_process'; import {createRequire} from 'node:module';
const {K,THREE,doc,ops,serializeDoc,Part}=A; await K.loadKernel(); console.error=()=>{};
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const out={};
// since after reload
const m=new K.Model(); await K.draw.rectangle(m,{corners:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]]});
let l=K.loadModel(K.saveModel(m)).model; await K.draw.rectangle(l,{corners:[[3,0,0],[4,0,0],[4,1,0],[3,1,0]]});
const s1=K.saveModel(l); const l2=K.loadModel(s1).model; await K.draw.line(l2,{points:[[9,0,0],[9,1,0]]}); const s2=K.saveModel(l2);
out.since=[s1.since?.edits?.length, K.saveModel(K.loadModel(s1).model).since?.edits?.length??null, s2.since?.edits?.map(e=>e.verb)];
// refusal shape, canRun
const r=await K.offset(m,{mode:'push',faceIds:['nope'],distance:1}); out.refusal=[r.ok,r.error.code,r.error.kind];
out.kNoLoadPlumb=(()=>{const x=K.loadModel(serializeDoc());return [x.ok,x.error?.code];})();
out.exports=[Object.keys(K).length,Object.values(K).filter(v=>typeof v==='function').length,Object.keys(THREE).length];
await ops.rectangle([V(0,0,0),V(1,0,0),V(1,1,0),V(0,1,0)]);
const {_:_x,...rest}={}; const strip=v=>Array.isArray(v)?v.map(strip):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([k])=>k!=='version'&&k!=='since').map(([k,x])=>[k,strip(x)])):v;
const a=serializeDoc(),b=serializeDoc(); out.twoSaves=[JSON.stringify(a)===JSON.stringify(b),JSON.stringify(strip(a))===JSON.stringify(strip(b))];
// agent server on a Plumbline file and on a new scene
const bin=import.meta.dirname + '/../API/mcp/node_modules/@commonplace-technologies/kernel-mcp/bin.js';
fs.mkdirSync('scene',{recursive:true}); fs.writeFileSync('scene/p.json',JSON.stringify(a));
const run=(file,msgs)=>new Promise(res=>{const p=spawn('node',[bin,file]);let o='',e='';p.stdout.on('data',d=>o+=d);p.stderr.on('data',d=>e+=d);p.on('exit',c=>res({c,e:e.trim(),o:o.trim().split('\n').filter(Boolean).map(x=>JSON.parse(x))}));for(const x of msgs)p.stdin.write(JSON.stringify(x)+'\n');p.stdin.end();});
const bad=await run('scene/p.json',[]); out.serverOnPlumbline=[bad.c,bad.e];
fs.rmSync('scene/n.json',{force:true});
const ok=await run('scene/n.json',[{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'t',version:'1'}}},{jsonrpc:'2.0',id:2,method:'tools/list'},{jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'offset',arguments:{mode:'push',faceIds:['nope'],distance:1}}}]);
const tl=ok.o.find(x=>x.id===2).result.tools; out.server={tools:tl.length,bytes:JSON.stringify(tl).length,dry:tl.filter(t=>t.inputSchema.properties?.dryRun).length,ro:tl.filter(t=>t.annotations?.readOnlyHint).length,destr:tl.filter(t=>t.annotations?.destructiveHint).map(t=>t.name),refusal:ok.o.find(x=>x.id===3).result.structuredContent};
console.log(JSON.stringify(out,null,1));
