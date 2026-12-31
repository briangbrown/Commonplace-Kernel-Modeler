// Lambert model as three.js 0.181 computes it: hemisphere fill mix(ground, sky) by n.z, plus directional lights; values are linear, white paint.
import {enc} from './color.mjs';
const N={top:[0,0,1],S:[0,-1,0],E:[1,0,0],N:[0,1,0],W:[-1,0,0]};
const unit=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const val=(n,p)=>p.g+(p.s-p.g)*(.5+.5*n[2])+p.I*Math.max(0,dot(n,p.d))+p.B*Math.max(0,dot(n,p.b));
const c=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
export const evalp=(p)=>{const v=Object.fromEntries(Object.entries(N).map(([k,n])=>[k,val(n,p)]));
  let mx=0;for(let i=0;i<4000;i++){const z=1-2*(i+.5)/4000,t=i*2.399963,r=Math.sqrt(1-z*z);mx=Math.max(mx,val([r*Math.cos(t),r*Math.sin(t),z],p))}
  const pairs={SE:c(v.S,v.E),EN:c(v.E,v.N),NW:c(v.N,v.W),WS:c(v.W,v.S)};const topmin=Math.min(...['S','E','N','W'].map(k=>c(v.top,v[k])));
  const shade=c(v.S,v.S-p.I*Math.max(0,dot(N.S,p.d))),shadeTop=c(v.top,v.top-p.I*p.d[2]);
  return {v,mx,pairs,min:Math.min(...Object.values(pairs)),topmin,shade,shadeTop}};
const show=(name,p)=>{const r=evalp(p);console.log(name,JSON.stringify({s:p.s,g:p.g,I:p.I,B:p.B,d:p.d.map(x=>+x.toFixed(2)),b:p.b.map(x=>+x.toFixed(2))}));
 console.log('  gray',Object.entries(r.v).map(([k,x])=>k+' '+enc(Math.min(1,x))).join(', '),'| brightest any direction',r.mx.toFixed(3),'| pairs',Object.entries(r.pairs).map(([k,x])=>k+' '+x.toFixed(2)).join(' '),'| top/wall min',r.topmin.toFixed(2),'| cast shadow S',r.shade.toFixed(2),'top',r.shadeTop.toFixed(2),'| in three.js units: hemi',(p.s*Math.PI).toFixed(2),'sun',(p.I*Math.PI).toFixed(2),'back',(p.B*Math.PI).toFixed(2))};
if(process.argv[1].endsWith('light.mjs')){
let best=null;
for(const d of [[-.42,-.62,1],[-.34,-.68,1],[-.3,-.75,1],[-.3,-.75,.9]].map(unit))for(const b of [[1,0,.0],[1,-.2,.2],[1,.2,.2],[1,0,.3]].map(unit))
for(let s=.4;s<=.7;s+=.02)for(let g=.1;g<=.4;g+=.02)for(let I=.3;I<=.6;I+=.02)for(let B=.04;B<=.24;B+=.02){const p={s,g,I,B,d,b};const v=val(N.top,p);if(v>.955||v<.88)continue;const r=evalp2(p);if(!r)continue;if(!best||r>best[0])best=[r,p]}
function evalp2(p){const v=k=>val(N[k],p);const m=Math.min(c(v('S'),v('E')),c(v('E'),v('N')),c(v('N'),v('W')),c(v('W'),v('S')));if(c(v('top'),v('S'))<1.2)return 0;if(best&&m<=best[0])return 0;const r=evalp(p);return r.mx<=1?m:0}
show('best',best[1]);
const r2=(x)=>x;
show('rounded',{s:.54,g:.24,I:.46,B:.12,d:unit([-.3,-.75,1]),b:unit([1,0,.2])});
show('today, fill corrected only (VIS-1 trial)',{s:2.15/Math.PI,g:2.15/Math.PI*.72,I:1.25/Math.PI,B:0,d:unit([-.42,-.62,1]),b:[1,0,0]});
}
