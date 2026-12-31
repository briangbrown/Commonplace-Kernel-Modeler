// The only module that imports the kernel.
import { Model, draw, loadKernel, query } from '@commonplace-technologies/kernel'
import { ok, refuse, type Quad, type Result } from '../../base/result.ts'

export type DefinitionHandle = { readonly id: string }
const models = new Map<string, Model>()

export async function start(writer: string): Promise<void> { await loadKernel({ writer }) }
export function create(id: string): DefinitionHandle { models.set(id, new Model()); return { id } }
export async function rectangle(def: DefinitionHandle, corners: Quad): Promise<Result<{ faces: string[] }>> {
  const r = await draw.rectangle(models.get(def.id)!, { corners })
  return r.ok ? ok({ faces: [...(r.created?.faces ?? [])] }) : refuse(r.error?.code ?? 'threw', r.error?.message ?? '')
}
export function faceCount(def: DefinitionHandle): number { return query(models.get(def.id)!).counts().faceCount }
