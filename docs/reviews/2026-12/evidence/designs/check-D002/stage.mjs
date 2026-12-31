import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
const R=process.env.PLUMBLINE + '/';
const req=createRequire(R+'package.json'); const esbuild=req('esbuild');
mkdirSync('e',{recursive:true});
writeFileSync('e/kernel.js',`export * from '@commonplace-technologies/kernel';`);
writeFileSync('e/math.js',`export * from '@commonplace-technologies/kernel/math';`);
writeFileSync('e/stepsupport.js',`export * from '@commonplace-technologies/kernel/step-support';`);
writeFileSync('e/step.js',`export * from '@commonplace-technologies/kernel-step';`);
writeFileSync('e/three.js',`export * from 'three'; export { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'; export { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'; export { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';`);
const run=async(entries,name)=>{const r=await esbuild.build({entryPoints:entries,bundle:true,format:'esm',minify:true,splitting:true,target:'es2022',outdir:'out-'+name,metafile:true,nodePaths:[R+'node_modules'],logLevel:'error'});
const o=Object.entries(r.metafile.outputs);console.log(name,o.length,'files',o.map(([k,v])=>[k,v.bytes]).sort((a,b)=>b[1]-a[1]).slice(0,6));};
await run(['e/kernel.js'],'kernel');
await run(['e/kernel.js','e/step.js'],'kernel+step');
await run(['e/three.js'],'three');
// kernel-step together in one entry
writeFileSync('e/both.js',`export * from '@commonplace-technologies/kernel'; export { writeStep } from '@commonplace-technologies/kernel-step';`);
const r=await esbuild.build({entryPoints:['e/both.js'],bundle:true,format:'esm',minify:true,target:'es2022',outfile:'out-both/both.js',metafile:true,nodePaths:[R+'node_modules']});
console.log('both one file',Object.values(r.metafile.outputs)[0].bytes);
