// A tiny server over standard input and output: one tool whose input is a plain JSON Schema.
const base = new URL('../proto/node_modules/@modelcontextprotocol/', import.meta.url);
const { McpServer, fromJsonSchema } = await import(new URL('server/dist/index.mjs', base));
const { serveStdio } = await import(new URL('server/dist/stdio.mjs', base));
serveStdio(() => {
  const server = new McpServer({ name: 'probe', version: '0.0.1' }, { capabilities: { tools: {} }, instructions: 'probe' });
  const schema = { type: 'object', properties: { size: { type: 'number' }, trial: { type: 'boolean' } }, required: ['size'], additionalProperties: false };
  server.registerTool('box', { description: 'Makes a box', inputSchema: fromJsonSchema(schema) }, async ({ size }) => ({ content: [{ type: 'text', text: 'ok ' + size }], structuredContent: { size } }));
  server.registerTool('slow', { description: 'Waits', inputSchema: fromJsonSchema({ type: 'object', properties: {}, additionalProperties: false }) }, async (_args, ctx) => {
    const signal = ctx?.mcpReq?.signal ?? ctx?.signal;
    await new Promise((done) => { const t = setTimeout(done, 3000); signal?.addEventListener('abort', () => { clearTimeout(t); process.stderr.write('aborted\n'); done(); }); });
    return { content: [{ type: 'text', text: 'slow done' }] };
  });
  return server;
});
