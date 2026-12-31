import * as kernel from '../kernel/adapter.ts'
import type { Quad, Result } from '../../base/result.ts'

export type Doc = { root: kernel.DefinitionHandle }
export const createDoc = (): Doc => ({ root: kernel.create('root') })
export const drawRectangle = (doc: Doc, corners: Quad): Promise<Result<{ faces: string[] }>> => kernel.rectangle(doc.root, corners)
export const faces = (doc: Doc): number => kernel.faceCount(doc.root)
