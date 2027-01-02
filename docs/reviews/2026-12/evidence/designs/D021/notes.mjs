// Do notes that are added to the kernel's flat-pattern pages reach its PDF? Command: node notes.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const model = new K.Model();
const corners = [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]];
await K.draw.cuboid(model, { base: { kind: 'rectangle', corners }, height: 2.5 });
const query = K.query(model);
const faces = query.bodies().flatMap((body) => body.faceIds);
const paper = K.paperModel(model, faces, { paper: { size: 'A4', orientation: 'landscape' } });
const printed = (pdf) => [...pdf.matchAll(/\(((?:[^)\\]|\\.)*)\) Tj/g)].map((m) => m[1]);
console.log('pages', paper.pages.length, 'scale', paper.scale, 'members of a page', Object.keys(paper.pages[0]).join(' '));
console.log('printed before', printed(K.paperPdf(paper, 'Test')).join(' | '));
const note = (text, at) => ({ kind: 'note', text, at, size: 4, degrees: 0 });
const notes = [note(`Scale 1:${1 / paper.scale}. Piece 3 is approximate, stretched 0.1%`, [12, 12]), note('Élévation, Łódź', [12, 20])];
const added = { ...paper, pages: paper.pages.map((page) => ({ ...page, texts: [...page.texts, ...notes] })) };
console.log('printed after', printed(K.paperPdf(added, 'Test')).join(' | '));
console.log('as SVG', K.paperPageSvg(added.pages[0]).includes('Piece 3 is approximate'), K.paperPageSvg(added.pages[0]).includes('Łódź'));
