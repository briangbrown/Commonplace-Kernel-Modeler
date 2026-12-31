import {cr,dE,hsl} from './color.mjs';
console.log('check today', dE('#d92d20','#2e9e44').toFixed(1),dE('#d92d20','#2e9e44','protan').toFixed(1),dE('#d92d20','#2e9e44','deutan').toFixed(1));
const search=(grounds,min,name,lr)=>{
  const mk=(h0,h1)=>{const o=[];for(let h=h0;h<=h1;h+=4)for(let s=.55;s<=1;s+=.15)for(let l=lr[0];l<=lr[1];l+=.03){const c=hsl((h+360)%360,s,l);if(grounds.every(g=>cr(c,g)>=min))o.push(c)}return o};
  const R=mk(-14,8),G=mk(140,166),B=mk(212,232);let best=[];
  for(const r of R)for(const g of G){const m=Math.min(dE(r,g,'protan'),dE(r,g,'deutan'));best.push([m,r,g])}
  best.sort((a,b)=>b[0]-a[0]);
  let out=[];for(const [m,r,g] of best.slice(0,400))for(const b of B){const mm=Math.min(m,...['protan','deutan',undefined].flatMap(k=>[dE(r,b,k),dE(g,b,k)]));out.push([mm,r,g,b])}
  out.sort((a,b)=>b[0]-a[0]);console.log(name,R.length,G.length,B.length);for(const o of out.slice(0,6))console.log(o[0].toFixed(1),...o.slice(1),grounds.map(g=>o.slice(1).map(c=>cr(c,g).toFixed(2)).join('/')).join(' | '));
};
search(['#dcdfd6','#ffffff'],3,'light',[.2,.6]);
search(['#2a2b28'],3,'dark',[.35,.8]);
