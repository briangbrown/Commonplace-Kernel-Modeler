import { encode, decode } from './small-cbor.mjs'; import { packer } from './tables.mjs';
const p = packer({ narrow: true }), pi = packer({ lists: 'i' }), pf = packer({ lists: 'if' });
export const rec = { enc: encode, dec: (b) => decode(b) };
export const tab = { enc: (d) => encode(p.pack(d)), dec: (b) => p.unpack(decode(b)) };
export const tabInts = { enc: (d) => encode(pi.pack(d)), dec: (b) => pi.unpack(decode(b)) }; // whole numbers as plain lists, floats as typed arrays
export const tabLists = { enc: (d) => encode(pf.pack(d)), dec: (b) => pf.unpack(decode(b)) }; // no typed arrays at all
