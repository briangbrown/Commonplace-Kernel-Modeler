import fs from 'node:fs';
const src=fs.readFileSync(process.env.PLUMBLINE + '/app.js','utf8').split('\n').slice(198,208).join('\n');
for(const k of [1,2,3]){const history={undo:[]};const trim=new Function('history','UNDO_CAP',src+';return trimHistory;')(history,48);const model={};
for(let i=0;i<100;i++){history.undo.push({steps:Array.from({length:k},()=>({model}))});trim();}
console.log(k,'kernel steps per action => undoable actions',history.undo.length);}
