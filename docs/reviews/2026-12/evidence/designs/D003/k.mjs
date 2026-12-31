// Shared: load the installed kernel 0.2.0 from the application's node_modules (read-only).
export const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
export const FT = 0.3048;
export const P = (x, y, z) => [x * FT, y * FT, z * FT];
export const rect = (x0, y0, x1, y1, z = 0) => [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
export const vol = (m) => { const mp = K.query(m).massProperties(); return mp ? mp.volume / FT ** 3 : null; };
export const summary = (m) => {
  const q = K.query(m);
  const c = q.counts();
  const bodies = q.bodies().map((b) => ({ id: b.id, faces: b.faceIds.length, edges: b.edgeIds.length, closed: b.closed }));
  return { ...c, bodies, volumeFt3: vol(m) === null ? null : +vol(m).toFixed(4), problems: K.validate(m).problems.length };
};
