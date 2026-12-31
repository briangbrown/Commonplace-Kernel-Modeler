import {K,vec,follow} from './lib.mjs';
const P=[[0,0,0],[8,0,0],[8,6,0],[0,6,0]];const a=[],b=[];
for(let i=0;i<20;i++)for(const closed of [true,false]){const m=new K.Model();const p=await K.draw.line(m,{points:[[3.5,0,0],[3.5,.6,0],[3.5,.6,.5],[3.5,0,.5]],closed:true});const t=performance.now();await follow(m,p.created.faces[0],(closed?P:[[3.5,0,0],...P.slice(1)]).map(vec),closed);(closed?a:b).push(performance.now()-t);}
const s=(x)=>{x=x.slice(3).sort((p,q)=>p-q);return `median ${x[x.length>>1].toFixed(0)} ms, slowest ${x.at(-1).toFixed(0)} ms`;};console.log('closed',s(a),'open',s(b));
