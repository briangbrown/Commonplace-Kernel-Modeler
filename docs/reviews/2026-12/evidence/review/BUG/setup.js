() => {
  const P = plumbline, F = 0.3048; window.F = F; window.V = (x,y,z)=>new P.THREE.Vector3(x*F,y*F,z*F);
  window.empty = async () => { P.setTool('select'); await P.commands.new(); P.history.undo.length = 0; P.history.redo.length=0; };
  window.rect = (x0,y0,x1,y1,z=0) => P.ops.rectangle([V(x0,y0,z),V(x1,y0,z),V(x1,y1,z),V(x0,y1,z)]);
  window.st = () => document.querySelector('#status').textContent;
  window.face = (pred, part=P.ctx().part) => part.q.faceIds().find((f)=>pred(part.q.face(f), f));
  window.nrm = (x,y,z) => (f)=> f.flat && Math.abs(f.normal[0]-x)+Math.abs(f.normal[1]-y)+Math.abs(f.normal[2]-z)<1e-6;
  window.box = async (x0,y0,x1,y1,h,z=0) => { const r = await rect(x0,y0,x1,y1,z); const f=r.faces[0]; const up=P.ctx().part.q.face(f).normal[2]; await P.ops.push(f, h*F*(up>0?1:-1)); };
  window.groupAll = async () => { P.commands['select-all'](); return (await P.ops.makeGroup())?.inst; };
  window.vol = (part) => { const m=part.q.massProperties(); return m? +(m.volume/F**3).toFixed(3):null; };
  window.edit = (inst) => { P.state.editInst = inst; P.selection.insts.clear(); P.syncView(); };
  window.panel = () => document.querySelector('#info').innerText.replace(/\n/g,' ');
  window.sel = (o) => { P.selection.faces.clear(); P.selection.edges.clear(); P.selection.insts.clear(); for (const f of o.faces||[]) P.selection.faces.add(f); for (const e of o.edges||[]) P.selection.edges.add(e); for (const i of o.insts||[]) P.selection.insts.add(i); P.syncView(); };
}