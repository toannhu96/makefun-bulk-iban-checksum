// Builds the WebAssembly core embedded in main.ts and prints it as base64.
// Usage: node tools/gen-wasm.mjs
//
// Exported function r(i, end, o) -> o_end
//   Memory layout (memory is imported as e.m):
//     [0, 256)     class table C[byte] = 2 * class (0-9 digit, 10-35 letter, 36 space, 37 other)
//     [1024, ...)  u16 state table: at 1024 + s + C[byte] the next state, where a
//                  state s is 128 * remainder (0..96), or 128 * 97 after a byte
//                  outside [0-9A-Za-z ] (sticky); a space keeps the state
//     (both built by main.ts)
//     [i, end)     input bytes, every line LF-terminated
//     [o, ...)     answer lines are written here; returns the end offset.

const uleb = (n) => { const out = []; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b); } while (n); return out; };
const sleb = (v) => { // BigInt-based, works for i32 and i64
  let n = BigInt(v); const out = [];
  for (;;) {
    const b = Number(n & 0x7fn); n >>= 7n;
    if ((n === 0n && !(b & 0x40)) || (n === -1n && (b & 0x40))) { out.push(b); return out; }
    out.push(b | 0x80);
  }
};
const str = (s) => [...uleb(s.length), ...Buffer.from(s)];
const section = (id, body) => [id, ...uleb(body.length), ...body];
const vec = (items) => [...uleb(items.length), ...items.flat()];

// locals
const I = 0, END = 1, O = 2, B = 3, C1 = 4, C2 = 5, D1 = 6, D2 = 7, N = 8, R = 9, OK = 10;

const get = (x) => [0x20, x], set = (x) => [0x21, x];
const c = (v) => [0x41, ...sleb(v)];
const c64 = (v) => [0x42, ...sleb(v)];
const load8 = (off = 0) => [0x2d, 0, ...uleb(off)];
const load16 = (off = 0) => [0x2f, 1, ...uleb(off)];
const store8 = (off = 0) => [0x3a, 0, ...uleb(off)];
const store16 = (off = 0) => [0x3b, 1, ...uleb(off)];
const store64 = (off = 0) => [0x37, 0, ...uleb(off)];
const block = (...b) => [0x02, 0x40, ...b.flat(), 0x0b];
const loop = (...b) => [0x03, 0x40, ...b.flat(), 0x0b];
const if_ = (...b) => [0x04, 0x40, ...b.flat(), 0x0b];
const ifElse = (t, e) => [0x04, 0x40, ...t.flat(), 0x05, ...e.flat(), 0x0b];
const br = (d) => [0x0c, d], brIf = (d) => [0x0d, d];
const EQ = 0x46, NE = 0x47, GTU = 0x4b, LEU = 0x4d, GEU = 0x4f;
const SHRU = 0x76, ADD = 0x6a, SUB = 0x6b, MUL = 0x6c, REMU = 0x70, AND = 0x71, OR = 0x72, SHL = 0x74;

const leBytes64 = (s) => { let v = 0n; for (let k = 7; k >= 0; k--) v = (v << 8n) | BigInt(s.charCodeAt(k) || 0); return BigInt.asIntN(64, v); };
const INVALID = leBytes64(' INVALID');
const VALID = leBytes64(' VALID\n\0');

// b = in[i++]
const readB = [get(I), load8(), set(B), get(I), c(1), ADD, set(I)];
// do { b = in[i++] } while (b == 32)
const nextNS = loop(readB, get(B), c(32), EQ, brIf(0));
// c = c - ((c >= 97) << 5)
const upper = (x) => [get(x), get(x), c(97), GEU, c(5), SHL, SUB, set(x)];

const body = [
  block(
    loop(
      get(I), get(END), GEU, brIf(1),
      nextNS,
      get(B), set(C1),
      get(B), c(10), NE, if_(nextNS),
      get(B), set(C2),
      upper(C1), upper(C2),
      get(C1), c(65), SUB, c(25), GTU, get(C2), c(65), SUB, c(25), GTU, OR,
      if_(
        block(get(B), c(10), EQ, brIf(0), loop(readB, get(B), c(10), NE, brIf(0))),
        get(O), c(0x5858), store16(0),
        get(O), c64(INVALID), store64(2),
        get(O), c(10), store8(10),
        get(O), c(11), ADD, set(O),
        br(1),
      ),
      c(0), set(OK), c(4), set(N), c(0), set(R), c(0), set(D1), c(0), set(D2),
      nextNS,
      get(B), c(10), NE,
      if_(
        get(B), c(48), SUB, set(D1),
        nextNS,
        get(B), c(10), NE,
        if_(
          get(B), c(48), SUB, set(D2),
          get(D1), c(9), LEU, get(D2), c(9), LEU, AND, set(OK),
          readB,
          block(
            get(B), c(10), EQ, brIf(0),
            loop(
              get(R), get(B), load8(), ADD, load16(1024), set(R),
              get(N), get(B), c(32), NE, ADD, set(N),
              readB,
              get(B), c(10), NE, brIf(0),
            ),
          ),
        ),
      ),
      get(R), c(7), SHRU, set(R), // state -> remainder (97 = bad)
      get(O), get(C1), store8(0),
      get(O), get(C2), store8(1),
      get(OK), get(R), c(97), NE, AND,
      get(N), c(15), SUB, c(19), LEU, AND,
      get(R), c(1000000), MUL,
      get(C1), c(55), SUB, c(10000), MUL, ADD,
      get(C2), c(55), SUB, c(100), MUL, ADD,
      get(D1), c(10), MUL, ADD,
      get(D2), ADD,
      c(97), REMU, c(1), EQ, AND,
      ifElse(
        [get(O), c64(VALID), store64(2), get(O), c(9), ADD, set(O)],
        [get(O), c64(INVALID), store64(2), get(O), c(10), store8(10), get(O), c(11), ADD, set(O)],
      ),
      br(0),
    ),
  ),
  get(O),
].flat(Infinity);

const func = [...vec([[8, 0x7f]]), ...body, 0x0b];

const mod = [
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  ...section(1, vec([[0x60, ...vec([[0x7f], [0x7f], [0x7f]]), ...vec([[0x7f]])]])),
  ...section(2, vec([[...str('e'), ...str('m'), 0x02, 0x00, 0x01]])),
  ...section(3, vec([[0x00]])),
  ...section(7, vec([[...str('r'), 0x00, 0x00]])),
  ...section(10, vec([[...uleb(func.length), ...func]])),
];

const bytes = Uint8Array.from(mod);
new WebAssembly.Module(bytes); // validate
console.log(Buffer.from(bytes).toString('base64'));
