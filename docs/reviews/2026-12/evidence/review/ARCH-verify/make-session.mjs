// sections 1-5, autosave/open (2597-2624), sample + start (2675-2764) verbatim, page stubbed
import fs from 'node:fs';
const R=process.env.PLUMBLINE, L=fs.readFileSync(R+'/app.js','utf8').split('\n');
const cut=(a,b)=>L.slice(a-1,b).join('\n');
fs.writeFileSync(new URL('./session.generated.mjs',import.meta.url),`
import * as K from '${R}/node_modules/@commonplace-technologies/kernel/index.js';
import * as THREE from '${R}/node_modules/three/build/three.module.js';
export const host={status:[],failSync:false}; const G=globalThis.__page; const localStorage=G.localStorage, location=G.location;
const listeners={}; const window={addEventListener:(t,f)=>(listeners[t]||=[]).push(f)};
const el=()=>({remove(){},set textContent(v){},value:''}); const document={hidden:false,querySelector:()=>el(),addEventListener:(t,f)=>(listeners[t]||=[]).push(f)};
function setStatus(t,err=false){host.status.push({text:t||'',err:!!err});} function clearPreview(){} function activeTool(){return {reset(){}};}
function syncView(){ if(host.failSync) throw new Error('panel failed'); scheduleAutosave(); }
function loadPrefs(){} function buildInterface(){} function resize(){} function setView(){} function setTool(){} function zoomFit(){}
${cut(6,768)}
${cut(2597,2624)}
${cut(2675,2764)}
export const fire=(t)=>{ if(t==='hide'){document.hidden=true;(listeners.visibilitychange||[]).forEach(f=>f());document.hidden=false;} else (listeners[t]||[]).forEach(f=>f()); };
export { K,THREE,FT,state,doc,ops,selection,history,Part,Refusal,ctx,defOf,serializeDoc,deserializeDoc,undoAction,redoAction,clearSelection,newModel,start,openText,transact,enqueue };
export const idle=()=>chain.then(()=>chain);
`);
