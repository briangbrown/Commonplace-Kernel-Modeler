// Seeded defects: ways to break the app that the acceptance suite once missed (D005).
// `run.mjs` makes each change in a scratch copy and demands that the checks named here fail.
//
//   id        never reused
//   title     the behavior it breaks
//   finding   where it was found
//   file      the source file it changes
//   find      must occur exactly once in that file, or the defect is stale
//   replace   what stands there instead
//   caughtBy  the checks that must fail, as "<group>: <name>"
export const DEFECTS = [
    {
        id: 'undo-throws', title: 'An uncaught error on every undo', finding: 'OPS-3', file: 'app.js',
        find: 'function undoAction() {',
        replace: 'function undoAction() { queueMicrotask(() => { throw new Error("seeded defect"); });',
        caughtBy: ['6: no error on the page'],
    },
    {
        id: 'refusal-keeps-earlier-steps', title: 'A refused action no longer takes back its earlier steps', finding: 'OPS-2', file: 'app.js',
        find: '            tx.undo();\n            if (replaced)',
        replace: '            if (replaced)',
        caughtBy: ['11: an action refused at its second step is taken back whole'],
    },
    {
        id: 'downloads-dead', title: 'Save and every export button do nothing', finding: 'OPS-2', file: 'app.js',
        find: 'a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();',
        replace: 'a.remove();',
        caughtBy: [
            '11: Save delivers a file, and Open brings the same model back from it',
            '8: STEP reads back as nine closed solids, with the volume and bounds of the model',
            '8: STL reads back with the volume and corners of the model, every group in its place',
            '8: the flat pattern arrives as a whole PDF',
        ],
    },
    {
        id: 'step-without-groups', title: 'STEP holds only the ungrouped geometry', finding: 'OPS-2', file: 'app.js',
        find: 'for (const inst of doc.insts) items.push(',
        replace: 'for (const inst of []) items.push(',
        caughtBy: ['8: STEP reads back as nine closed solids, with the volume and bounds of the model'],
    },
    {
        id: 'stl-ignores-placement', title: 'STL ignores part of each group\'s placement', finding: 'OPS-2', file: 'app.js',
        find: 'a.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(pl.matrix)',
        replace: 'a.set(p[i], p[i + 1], p[i + 2])',
        caughtBy: ['8: STL reads back with the volume and corners of the model, every group in its place'],
    },
    {
        id: 'split-loses-paint', title: 'A painted face loses its paint when it is split', finding: 'OPS-2', file: 'app.js',
        find: 'if (!lines || !part.colors.size) return;',
        replace: 'return;',
        caughtBy: ['11: a painted face that is split keeps its paint on both halves'],
    },
    {
        id: 'delete-dead', title: 'The Delete key does nothing', finding: 'OPS-2', file: 'app.js',
        find: 'delete: () => { if (!selectionEmpty())',
        replace: 'delete: () => { if (false)',
        caughtBy: ['11: Delete erases the selected face'],
    },
    {
        id: 'settings-forgotten', title: 'Units and theme are forgotten on reload', finding: 'OPS-2', file: 'app.js',
        find: '    loadPrefs();\n    buildInterface',
        replace: '    buildInterface',
        caughtBy: ['11: units and theme are remembered after a reload'],
    },
    {
        id: 'minus-ignored', title: 'A negative length becomes positive', finding: 'OPS-2', file: 'app.js',
        find: 'sign = -1; s = s.slice(1)',
        replace: 'sign = 1; s = s.slice(1)',
        caughtBy: ['11: a negative length goes the other way: −1\' takes the 3\' box to 2\''],
    },
    {
        id: 'rotate-snap-dead', title: 'A turn no longer snaps to 15°', finding: 'OPS-2', file: 'app.js',
        find: 'nearest = Math.round(ang / step) * step',
        replace: 'nearest = ang',
        caughtBy: ['11: a turn by the pointer to 62° snaps to 60°'],
    },
    {
        id: 'mouse-camera-dead', title: 'Orbit and pan by mouse do nothing', finding: 'OPS-2', file: 'app.js',
        find: "(c.mode === 'pan' ? panBy : orbitBy)(ev.x - c.x, ev.y - c.y, c.pivot);",
        replace: '',
        caughtBy: ['11: a middle-drag turns the camera', '11: a Shift and right-drag slides it without turning'],
    },
    {
        id: 'nothing-drawn', title: 'The view is never drawn', finding: 'OPS-17', file: 'app.js',
        find: '        renderer.render(scene, camera);\n',
        replace: '',
        caughtBy: ['11: the view shows the model: roof, wall and ground in their own colors'],
    },
];
