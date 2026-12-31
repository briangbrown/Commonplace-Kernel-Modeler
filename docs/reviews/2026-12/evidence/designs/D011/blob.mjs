// D011 probe F: are the platform features the archive codec needs present outside a page, and does a Blob survive a deep copy?
// Run: node blob.mjs
const b = new Blob([new Uint8Array([80, 75, 3, 4]), 'tail']);
const c = structuredClone(b);
const bytes = new Uint8Array(await c.arrayBuffer());
const part = new Uint8Array(await b.slice(4, 8).arrayBuffer());
console.log(JSON.stringify({
    node: process.version,
    blobCloneSize: c.size, firstBytes: [...bytes.slice(0, 4)], sliceText: new TextDecoder().decode(part),
    CompressionStream: typeof CompressionStream, DecompressionStream: typeof DecompressionStream,
    subtleDigest: typeof globalThis.crypto?.subtle?.digest, TextEncoder: typeof TextEncoder,
}));
