// Bulk IBAN checksum validator: one pass over the input bytes, plain JavaScript.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir).find((f) => f.endsWith('.in'));
const buf = readFileSync(inDir + '/' + name);
let len = buf.length;

// Byte classes: 0-9 for digits, 10-35 for letters (either case), SP for space,
// CR for carriage return, BAD for anything else (punctuation, non-ASCII bytes).
const SP = 36, CR = 37, BAD = 38;
const V = new Uint8Array(256).fill(BAD);
for (let d = 0; d < 10; d++) V[48 + d] = d;
for (let k = 0; k < 26; k++) V[65 + k] = V[97 + k] = 10 + k;
V[32] = SP;
V[13] = CR;

// Every line yields at most 11 output bytes; one extra line if the last LF is missing.
const out = Buffer.allocUnsafe((len + 1) * 11 + 16);
let o = 0;

let i = 0;
while (i < len) {
  // Skip leading spaces and take the first two characters.
  let b = 32;
  while (i < len && (b = buf[i]) === 32) i++;
  if (i >= len) { // trailing spaces with no LF: still one line
    out[o++] = 88; out[o++] = 88; out[o++] = 32; out[o++] = 73; out[o++] = 78;
    out[o++] = 86; out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
    break;
  }
  i++;
  const v1 = V[b];
  let b2 = 10, v2 = BAD;
  if (b !== 10) {
    while (i < len && (b2 = buf[i]) === 32) i++;
    if (i < len) { i++; v2 = V[b2]; } else b2 = 10;
  }
  if (v1 < 10 || v1 > 35 || v2 < 10 || v2 > 35) {
    // Fewer than two leading A-Z letters: skip to the end of the line.
    if (b !== 10 && b2 !== 10) {
      const e = buf.indexOf(10, i);
      i = e < 0 ? len : e + 1;
    }
    out[o++] = 88; out[o++] = 88; out[o++] = 32; out[o++] = 73; out[o++] = 78;
    out[o++] = 86; out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
    continue;
  }

  // Two letters taken. Next two non-space characters must be digits (check digits);
  // the rest must be digits or letters. r carries the rearranged number mod 97.
  let n = 2, d1 = 0, d2 = 0, r = 0, bad = 0, v = 0;
  for (; i < len; i++) {
    v = V[buf[i]];
    if (v === SP) continue;
    if (v > 35) {
      if (buf[i] === 10) break;
      if (v === CR && (i + 1 >= len || buf[i + 1] === 10)) continue;
      bad = 1; n++;
      continue;
    }
    n++;
    if (n === 3) { if (v > 9) bad = 1; d1 = v; }
    else if (n === 4) { if (v > 9) bad = 1; d2 = v; }
    else if (v < 10) { r = r * 10 + v; if (r >= 10000000) r %= 97; }
    else { r = r * 100 + v; if (r >= 10000000) r %= 97; }
  }
  i++; // past the LF

  let ok = false;
  if (bad === 0 && n >= 15 && n <= 34) {
    r = (r % 97) * 1000000 + v1 * 10000 + v2 * 100 + d1 * 10 + d2;
    ok = r % 97 === 1;
  }
  out[o++] = 55 + v1; out[o++] = 55 + v2; out[o++] = 32;
  if (!ok) { out[o++] = 73; out[o++] = 78; }
  out[o++] = 86; out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
}

writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out.subarray(0, o));
