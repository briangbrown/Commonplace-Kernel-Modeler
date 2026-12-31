import fs from 'node:fs'; import {createRequire} from 'node:module'; const acorn=createRequire(import.meta.dirname + '/../A11Y/npm/')('acorn');
const s=fs.readFileSync(process.env.PLUMBLINE + '/app.js','utf8'); for(const v of [2017,2018,2019,2020,2021,2022]) try{acorn.parse(s,{ecmaVersion:v,sourceType:'module'});console.log(v,'ok')}catch(e){console.log(v,e.message)}
// negative axis halves: lerp in linear space, as three does with color management
const lin=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4, L=h=>[16,8,0].map(k=>lin((h>>k&255)/255)), Y=l=>.2126*l[0]+.7152*l[1]+.0722*l[2]; const g=Y(L(0xdcdfd6)); for(const h of [0xd92d20,0x2e9e44,0x2b6fdb]){const m=L(h).map((v,i)=>v+(L(0xe8ecef)[i]-v)*.6),y=Y(m);console.log('neg half',((Math.max(y,g)+.05)/(Math.min(y,g)+.05)).toFixed(2))}
