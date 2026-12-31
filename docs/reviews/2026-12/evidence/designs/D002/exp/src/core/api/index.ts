/// <reference path="../globals.d.ts" />
import { start } from '../kernel/adapter.ts'
import { createDoc, drawRectangle, faces } from '../document/doc.ts'
import type { Quad, Result } from '../../base/result.ts'

export type Host = { clock(): number; ids: { next(): string }; writer: string }
export type Command = { type: 'rectangle'; corners: Quad }
export type Core = {
  run(command: Command): Promise<Result<{ faces: string[] }>>
  query(name: 'faceCount'): Promise<Result<number>>
  subscribe(listener: (record: { changed: string[] }) => void): () => void
}
export async function createCore(host: Host): Promise<Core> {
  await start(host.writer)
  const doc = createDoc()
  const listeners = new Set<(record: { changed: string[] }) => void>()
  return {
    async run(command) {
      const r = await drawRectangle(doc, structuredClone(command).corners)
      if (r.ok) for (const l of listeners) { try { l({ changed: ['root'] }) } catch { /* isolated */ } }
      return structuredClone(r)
    },
    async query() { return { ok: true, value: faces(doc), notices: [] } },
    subscribe(l) { listeners.add(l); return () => listeners.delete(l) },
  }
}
