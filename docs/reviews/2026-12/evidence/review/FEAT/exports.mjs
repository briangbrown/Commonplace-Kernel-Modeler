import fs from 'node:fs';
const root=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
const p=JSON.parse(fs.readFileSync(root+'package.json'));
const e=p.exports['.'];const f=typeof e==='string'?e:(e.import?.default||e.import||e.default);
const K=await import(root+f);await K.loadKernel();
console.log(Object.keys(K).filter(k=>typeof K[k]==='function').join(' '));
console.log('draw:',Object.keys(K.draw).join(' '));
const m=new K.Model();console.log('query:',Object.keys(K.query(m)).join(' '));
