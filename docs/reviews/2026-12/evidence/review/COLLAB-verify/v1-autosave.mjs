// two "tabs" run the app's own lines 101-110 and 2599-2609 against one shared storage
import vm from 'node:vm'; import { readFileSync } from 'node:fs';
const L = readFileSync(process.env.PLUMBLINE + '/app.js','utf8').split('\n');
const src = L.slice(100,110).join('\n')+'\n'+L.slice(2598,2609).join('\n')+'\nglobalThis.T={autosaveNow,scheduleAutosave,on(){autosaveOn=true;}};';
const store = new Map(); let writes=0;
function tab(name, model){ const ev={}; const c=vm.createContext({console,setTimeout,clearTimeout,JSON,Array,Set,
  K:{saveModel:(m)=>m.name}, state:{units:'m'}, doc:{root:{model:{name:model},colors:new Map()},defs:new Map(),insts:[]},
  window:{addEventListener:(n,f)=>ev[n]=f}, document:{hidden:false,addEventListener:(n,f)=>ev[n]=f},
  localStorage:{setItem:(k,v)=>{store.set(k,v);writes++;}}});
  vm.runInContext(src,c); c.T.on(); return {c,ev,hide(){c.document.hidden=true;ev.visibilitychange();c.document.hidden=false;},edit(m){c.doc.root.model.name=m;c.T.autosaveNow();}}; }
const show=(t)=>console.log(t,'| stored root =',JSON.parse(store.get('plumbline.autosave.v1')).root.mesh,'| writes',writes);
const A=tab('A','old model'), B=tab('B','old model');
A.edit('A: two hours of work'); show('A edited');
B.hide(); show('B, untouched, was hidden');
A.edit('A: two hours of work'); const E=tab('E','(empty, opened with ?empty)'); E.ev.pagehide(); show('a ?empty tab was opened and closed');
