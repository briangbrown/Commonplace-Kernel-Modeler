// Names that the type check cannot find by itself. It reads this file, and nothing runs it.
// A name without a type is not checked.

// What section 14 of app.js puts on the page: the test hook, and the members for the console until D002-10.
declare var plumbline;
// What single scenarios put on the page.
declare var moments, refused, forgets, broken, held, release, parts, said;
// What tests/scenarios/app.mjs puts on every page.
declare var reportViolation;
// What build/smoke.mjs puts on the page that it starts.
declare var reportSmoke;

// Node's own declarations are a package of their own, which no design has admitted yet.
declare module 'node:*';
declare const Buffer, process, setImmediate;
interface ImportMeta {
    readonly dirname: string;
    readonly filename: string;
}
