const { K } = await import(process.env.PLUMBLINE + '/vendor.js');
const h = new K.MeshHistory({ maxStackSize: 400 });
const m = new K.Model({ history: h });
console.log('own props:', Object.getOwnPropertyNames(m));
console.log('proto props:', Object.getOwnPropertyNames(Object.getPrototypeOf(m)));
console.log('K exports with "undo|history|canRun|step":', Object.keys(K).filter((k) => /undo|redo|histor|canRun|step|diff/i.test(k)));
console.log('h.undoCount', typeof h.undoCount, h.undoCount?.());
