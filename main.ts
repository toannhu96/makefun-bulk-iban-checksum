import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir).find((f) => f.endsWith('.in'));
const id = name.slice(0, -3);
const buf = readFileSync(inDir + '/' + name);
const len = buf.length;

const out = Buffer.allocUnsafe(len * 11 + 16);
let o = 0;

function writeAnswer(c1, c2, ok) {
  out[o++] = c1; out[o++] = c2; out[o++] = 32;
  if (!ok) { out[o++] = 73; out[o++] = 78; }
  out[o++] = 86; out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
}

let i = 0;
while (i < len) {
  let e = buf.indexOf(10, i);
  if (e < 0) e = len;
  // collect non-space chars
  let c1 = 0, c2 = 0, d1 = 0, d2 = 0, n = 0, r = 0, bad = false;
  for (let j = i; j < e; j++) {
    let b = buf[j];
    if (b === 32) continue;
    if (b >= 97 && b <= 122) b -= 32;
    n++;
    if (n === 1) c1 = b;
    else if (n === 2) c2 = b;
    else if (n === 3) d1 = b;
    else if (n === 4) d2 = b;
    else if (!bad) {
      if (b >= 48 && b <= 57) r = r * 10 + (b - 48);
      else if (b >= 65 && b <= 90) r = r * 100 + (b - 55);
      else bad = true;
      if (r >= 1e7) r %= 97;
    }
  }
  const isL1 = c1 >= 65 && c1 <= 90, isL2 = c2 >= 65 && c2 <= 90;
  if (!isL1 || !isL2) {
    writeAnswer(88, 88, false);
  } else {
    let ok = !bad && n >= 15 && n <= 34 && d1 >= 48 && d1 <= 57 && d2 >= 48 && d2 <= 57;
    if (ok) {
      r = (r % 97) * 1000000 + (c1 - 55) * 10000 + (c2 - 55) * 100 + (d1 - 48) * 10 + (d2 - 48);
      ok = r % 97 === 1;
    }
    writeAnswer(c1, c2, ok);
  }
  i = e + 1;
}

writeFileSync(outDir + '/' + id + '.out', out.subarray(0, o));
