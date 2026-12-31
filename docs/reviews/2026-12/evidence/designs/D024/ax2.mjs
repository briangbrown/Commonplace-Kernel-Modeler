import {cr,dE} from './color.mjs';
const rs=['#d9200f','#e8200c','#c4170c','#b3150a','#a80f1e','#c2103a','#d4145a','#f01800'],gs=['#14603f','#0e6b4a','#008f70','#00857a','#007a5e','#174f40','#118a5c','#0f7f72'];
const o=[];for(const r of rs)for(const g of gs)if(cr(r,'#dcdfd6')>=3&&cr(g,'#dcdfd6')>=3)o.push([Math.min(dE(r,g,'protan'),dE(r,g,'deutan')),r,g,cr(r,'#dcdfd6').toFixed(1),cr(g,'#dcdfd6').toFixed(1)]);
o.sort((a,b)=>b[0]-a[0]);for(const x of o.slice(0,14))console.log(x[0].toFixed(1),...x.slice(1));
for(const h of ['#ffae6b','#ffb26f','#ffa95f'])console.log(h,cr(h,'#1c1c21').toFixed(2));
for(const z of ['#2f6bb0','#2563c9'])for(const g of ['#0f7f72','#00857a','#007a5e'])console.log('yz',g,z,['protan','deutan','tritan',undefined].map(k=>dE(g,z,k).toFixed(0)).join(' '));
