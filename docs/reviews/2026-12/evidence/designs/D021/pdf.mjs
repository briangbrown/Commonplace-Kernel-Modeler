// A small PDF writer of our own: two clipped viewports, lines, an embedded font holding only the letters used, one JPEG-free page.
import fs from 'node:fs'; import zlib from 'node:zlib';
const ttf = fs.readFileSync('/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf');
const u16=(o)=>ttf.readUInt16BE(o), i16=(o)=>ttf.readInt16BE(o), u32=(o)=>ttf.readUInt32BE(o);
const tab={}; for(let i=0;i<u16(4);i++){const o=12+16*i; tab[ttf.toString('latin1',o,o+4)]={o:u32(o+8),l:u32(o+12)}}
const upm=u16(tab.head.o+18), longLoca=i16(tab.head.o+50), nH=u16(tab.hhea.o+34), nG=u16(tab.maxp.o+4);
let cm=0; for(let i=0;i<u16(tab.cmap.o+2);i++){const o=tab.cmap.o+4+8*i; const s=tab.cmap.o+u32(o+4); if(u16(s)===4) cm=s}
const gid=(c)=>{const n=u16(cm+6)/2; for(let i=0;i<n;i++){const end=u16(cm+14+2*i); if(c<=end){const st=u16(cm+16+2*n+2*i); if(c<st) return 0; const d=i16(cm+16+4*n+2*i), ro=u16(cm+16+6*n+2*i); if(!ro) return (c+d)&65535; const g=u16(cm+16+6*n+2*i+ro+2*(c-st)); return g?(g+d)&65535:0}} return 0};
const adv=(g)=>u16(tab.hmtx.o+4*Math.min(g,nH-1))*1000/upm;
const loca=(g)=>longLoca?u32(tab.loca.o+4*g):2*u16(tab.loca.o+2*g);
function subset(gs){ const keep=new Set([0,...gs]); for(const g of keep){const a=loca(g),b=loca(g+1); if(b>a&&i16(tab.glyf.o+a)<0){let p=tab.glyf.o+a+10; for(;;){const f=u16(p); keep.add(u16(p+2)); p+=4+(f&1?4:2)+(f&8?2:f&64?4:f&128?8:0); if(!(f&32))break}}}
  const parts=[],off=[0]; let t=0; for(let g=0;g<nG;g++){ if(keep.has(g)){const b=ttf.subarray(tab.glyf.o+loca(g),tab.glyf.o+loca(g+1)); parts.push(b); t+=b.length} off.push(t)}
  const L=Buffer.alloc(4*(nG+1)); off.forEach((v,i)=>L.writeUInt32BE(v,4*i)); const head=Buffer.from(ttf.subarray(tab.head.o,tab.head.o+tab.head.l)); head.writeInt16BE(1,50);
  const out={head,hhea:0,maxp:0,hmtx:0,cvt:0,fpgm:0,prep:0,loca:L,glyf:Buffer.concat(parts)}; const names=Object.keys(out).map(k=>k==='cvt'?'cvt ':k).filter(k=>out[k.trim()]||tab[k]).sort();
  const H=Buffer.alloc(12+16*names.length); H.writeUInt32BE(0x10000,0); H.writeUInt16BE(names.length,4); let o=H.length; const body=[];
  names.forEach((k,i)=>{const b=out[k.trim()]||ttf.subarray(tab[k].o,tab[k].o+tab[k].l); H.write(k,12+16*i,'latin1'); H.writeUInt32BE(o,12+16*i+8); H.writeUInt32BE(b.length,12+16*i+12); const pad=Buffer.alloc((4-b.length%4)%4); body.push(b,pad); o+=b.length+pad.length});
  return Buffer.concat([H,...body]); }
const texts=[['Élévation sud “A” 1:100',20,20,5],['Ωμέγα  Žižkov  Дом  12\'-6 1/2"',20,30,3.5]]; const used=new Map(); for(const [t] of texts) for(const ch of t) used.set(gid(ch.codePointAt(0)),ch);
const k=72/25.4, objs=[], add=(s,b)=>{objs.push(b?Buffer.concat([Buffer.from(s.replace('LEN',b.length)+'\nstream\n','latin1'),b,Buffer.from('\nendstream')]):Buffer.from(s,'latin1'));return objs.length};
const hex=(t)=>[...t].map(c=>gid(c.codePointAt(0)).toString(16).padStart(4,'0')).join('');
let s=''; for(const [x,y,w,h,step] of [[20,50,100,60,7],[130,50,60,60,3]]){ s+=`q ${x*k} ${y*k} ${w*k} ${h*k} re W n ${0.35*k} w\n`; for(let i=-60;i<200;i+=step) s+=`${(x+i)*k} ${(y-10)*k} m ${(x+i+80)*k} ${(y+80)*k} l S\n`; s+='Q\n'} for(const [t,x,y,z] of texts) s+=`BT /F ${z*k} Tf ${x*k} ${y*k} Td <${hex(t)}> Tj ET\n`;
const fb=subset(used.keys()); add('<</Type/Catalog/Pages 2 0 R>>'); add('<</Type/Pages/Kids[3 0 R]/Count 1>>');
add(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${210*k} ${148*k}]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>`); add('<</Filter/FlateDecode/Length LEN>>',zlib.deflateSync(Buffer.from(s)));
add('<</Type/Font/Subtype/Type0/BaseFont/AAAAAA+Sans/Encoding/Identity-H/DescendantFonts[6 0 R]/ToUnicode 9 0 R>>');
add(`<</Type/Font/Subtype/CIDFontType2/BaseFont/AAAAAA+Sans/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor 7 0 R/CIDToGIDMap/Identity/W[${[...used.keys()].map(g=>`${g}[${adv(g).toFixed(0)}]`).join('')}]>>`);
add('<</Type/FontDescriptor/FontName/AAAAAA+Sans/Flags 4/FontBBox[-500 -300 1300 1000]/ItalicAngle 0/Ascent 905/Descent -212/CapHeight 700/StemV 80/FontFile2 8 0 R>>'); add(`<</Filter/FlateDecode/Length1 ${fb.length}/Length LEN>>`,zlib.deflateSync(fb));
add('<</Length LEN>>',Buffer.from(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /U def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange ${used.size} beginbfchar ${[...used].map(([g,c])=>`<${g.toString(16).padStart(4,'0')}> <${c.codePointAt(0).toString(16).padStart(4,'0')}>`).join(' ')} endbfchar endcmap end end`));
const out=[Buffer.from('%PDF-1.7\n')],xs=[]; let n=out[0].length; objs.forEach((b,i)=>{xs.push(n);const q=Buffer.concat([Buffer.from(`${i+1} 0 obj\n`),b,Buffer.from('\nendobj\n')]);out.push(q);n+=q.length});
out.push(Buffer.from(`xref\n0 ${xs.length+1}\n0000000000 65535 f \n${xs.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')}trailer<</Size ${xs.length+1}/Root 1 0 R>>\nstartxref\n${n}\n%%EOF`));
const pdf=Buffer.concat(out); fs.writeFileSync('own.pdf',pdf); console.log('pdf bytes',pdf.length,'font subset',fb.length,'of',ttf.length,'glyphs missing',[...used.keys()].filter(g=>!g).length,'script bytes',fs.statSync('pdf.mjs').size);
