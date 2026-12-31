// Which protocol revisions the current package speaks, and how a tool listed from a JSON Schema behaves.
const base = new URL('../proto/node_modules/@modelcontextprotocol/', import.meta.url);
const s = await import(new URL('server/dist/index.mjs', base));
console.log('latest', s.LATEST_PROTOCOL_VERSION);
console.log('supported (2025 handshake)', s.SUPPORTED_PROTOCOL_VERSIONS);
