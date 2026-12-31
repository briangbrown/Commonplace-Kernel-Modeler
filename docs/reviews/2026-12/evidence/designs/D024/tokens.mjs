import {cr,dE,rl,Y,enc} from './color.mjs';
const ax={light:{x:'#d9200f',y:'#14603f',z:'#2f6bb0',on:['#dcdfd6','#e8ecef','#ffffff']},dark:{x:'#ff4d3d',y:'#7ff0c4',z:'#4f9bff',on:['#2b2c28','#23262b']}};
for(const [n,a] of Object.entries(ax)){console.log(n,'contrast',a.on.map(g=>g+': '+['x','y','z'].map(k=>cr(a[k],g).toFixed(2)).join(' ')).join(' | '));
 for(const k of [undefined,'protan','deutan','tritan'])console.log('  dE',k||'normal','xy',dE(a.x,a.y,k).toFixed(0),'xz',dE(a.x,a.z,k).toFixed(0),'yz',dE(a.y,a.z,k).toFixed(0))}
const st={hover:['#ff9d4d','#1c1c21'],select:['#0b3ba8','#ffffff'],progress:['#6a1b9a','#ffffff'],danger:['#8f1010','#ffffff']};
const paints=['#ffffff','#f5f1e8','#d9d4c7','#8a8f98','#4a4f57','#c96f4a','#a8482e','#d9b25f','#c9a27a','#7a8f5a','#4f7a8a','#9cc3d5','#8fa2bc'];
const lights={top:.923,S:.61,E:.51,N:.39,W:.5,shadow:.2};
for(const [n,[core,casing]] of Object.entries(st)){let worst=[99];
 for(const p of paints)for(const [l,f] of Object.entries(lights)){const c=rl(p).map(x=>x*f);const m=Math.max(cr(core,c),cr(casing,c));if(m<worst[0])worst=[m,p,l]}
 // every sRGB gray and a coarse cube
 let cube=99;for(let r=0;r<256;r+=15)for(let g=0;g<256;g+=15)for(let b=0;b<256;b+=15){const c=[r,g,b].map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});cube=Math.min(cube,Math.max(cr(core,c),cr(casing,c)))}
 console.log(n,core,casing,'core:casing',cr(core,casing).toFixed(2),'floor sqrt',Math.sqrt(cr(core,casing)).toFixed(2),'worst paint',worst[0].toFixed(2),worst.slice(1).join(' '),'| worst of 18^3 colors',cube.toFixed(2))}
// chrome tokens
const L={panel:'#fbf9f5',raised:'#efebe4',on:'#f6d9c4',ink:'#26221d',quiet:'#6b6459',line:'#d9d3c8',field:'#8c8475',accent:'#c2571a',accentText:'#ffffff',danger:'#b3261e',quietOn:'#5f584e'};
const D={panel:'#1f1c17',raised:'#29251e',on:'#4a3220',ink:'#efe9df',quiet:'#a69d8f',line:'#3a352c',field:'#847b6c',accent:'#e8813a',accentText:'#1b1108',danger:'#f2796f',quietOn:'#b3aa9c'};
for(const [n,t] of [['light',L],['dark',D]]){const q=(a,b)=>`${a}/${b} ${cr(t[a],t[b]).toFixed(2)}`;console.log(n,q('ink','panel'),q('quiet','panel'),q('quiet','raised'),q('quiet','on'),q('quietOn','on'),q('field','panel'),q('field','raised'),q('line','panel'),q('accent','panel'),q('accentText','accent'),q('danger','panel'))}
// ground, sky
console.log('ground/horizon', cr('#dcdfd6','#e8ecef').toFixed(2), 'edge on white', cr('#1c1c21','#ffffff').toFixed(1),'dark edge on dark white', cr('#1c1c21','#2b2c28').toFixed(2));
