const R=process.env.PLUMBLINE + '/node_modules/three/examples/jsm/lines/';
for (const f of ['LineSegments2','LineSegmentsGeometry','LineMaterial']) console.log(f, Object.keys(await import(R+f+'.js')), typeof document);
