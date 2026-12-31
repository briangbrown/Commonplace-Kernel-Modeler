// Writes test.pdf: an A1 sheet (2384 x 1684 pt), 20,000 hairlines, 300 texts in a base-14 font.
import { writeFileSync } from 'node:fs';
let c = '0.3 w\n'; let s = 1; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 20000; i++) { const x = r() * 2300, y = r() * 1600; c += `${x.toFixed(2)} ${y.toFixed(2)} m ${(x + 40).toFixed(2)} ${(y + (i % 2) * 30).toFixed(2)} l S\n`; }
for (let i = 0; i < 300; i++) c += `BT /F1 12 Tf ${(r() * 2200).toFixed(1)} ${(r() * 1600).toFixed(1)} Td (Room ${i}) Tj ET\n`;
const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 2384 1684] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
  `<< /Length ${c.length} >>\nstream\n${c}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
let out = '%PDF-1.4\n'; const off = [];
objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
const x = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
writeFileSync('site/test.pdf', out, 'latin1');
let d = '0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n6\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n';
for (let i = 0; i < 50000; i++) { const x = r() * 200, y = r() * 150; d += `0\nLINE\n8\nL${i % 12}\n10\n${x.toFixed(4)}\n20\n${y.toFixed(4)}\n30\n0\n11\n${(x + 1).toFixed(4)}\n21\n${(y + 0.5).toFixed(4)}\n31\n0\n`; }
writeFileSync('site/lines50k.dxf', d + '0\nENDSEC\n0\nEOF\n');
