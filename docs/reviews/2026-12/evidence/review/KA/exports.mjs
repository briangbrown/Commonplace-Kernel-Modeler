// Lists the runtime exports of each installed kernel entry point.
const base = process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/';
for (const entry of ['kernel/index.js', 'kernel/core.js', 'kernel/math.js', 'kernel/fabrication.js', 'kernel/three.js', 'kernel-step/index.js']) {
    try {
        const m = await import(base + entry);
        const names = Object.keys(m).sort();
        console.log(`\n== ${entry} (${names.length})`);
        console.log(names.map((n) => `${n}:${typeof m[n] === 'function' ? 'fn' : typeof m[n]}`).join(' '));
        if (entry === 'kernel/index.js') console.log('draw keys:', Object.keys(m.draw).join(' '));
    } catch (e) { console.log(`\n== ${entry} FAILED: ${e.message}`); }
}
