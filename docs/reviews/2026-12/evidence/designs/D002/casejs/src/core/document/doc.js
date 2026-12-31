import * as kernel from '../kernel/adapter.ts'

/** @import { Quad, Result } from '../../base/result.ts' */
/** @typedef {{ root: kernel.DefinitionHandle }} Doc */

/** @returns {Doc} */
export const createDoc = () => ({ root: kernel.create('root') })
/**
 * @param {Doc} doc
 * @param {Quad} corners
 * @returns {Promise<Result<{ faces: string[] }>>}
 */
export const drawRectangle = (doc, corners) => kernel.rectangle(doc.root, corners)
/** @param {Doc} doc @returns {number} */
export const faces = (doc) => kernel.faceCount(doc.root)
/** @param {Doc} doc */ export const bad = (doc) => doc.rooot
