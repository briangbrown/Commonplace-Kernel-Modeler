import { test } from 'node:test';
import assert from 'node:assert/strict';
interface P { x: number }
const p: P = { x: 1 };
test('typed source runs as written', () => { assert.equal(p.x, 1); });
