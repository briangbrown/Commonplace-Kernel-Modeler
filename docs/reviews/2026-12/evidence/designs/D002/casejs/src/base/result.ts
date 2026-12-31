/** The result every command and query resolves to (shape owned by D004). */
export type Result<T> = { ok: true; value: T; notices: string[] } | { ok: false; error: { code: string; message: string }; notices: string[] }
export const ok = <T>(value: T): Result<T> => ({ ok: true, value, notices: [] })
export const refuse = (code: string, message: string): Result<never> => ({ ok: false, error: { code, message }, notices: [] })
export type Point = readonly [number, number, number]
export type Quad = readonly [Point, Point, Point, Point]
