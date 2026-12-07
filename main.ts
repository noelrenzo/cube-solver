// Rubik's cube solver: Kociemba two-phase search (twophase.mjs, cubejs-derived, MIT, see NOTICE) run on six views of
// each cube (three axis orientations, the cube and its inverse) with a tightening length bound. It counts nodes, never
// the clock, so two runs write the same bytes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName, parseMoves } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const SLICE = 1.5e6; // search nodes per view; 6 views per cube

// Facelet geometry (the net in cube.mjs's header), to turn the whole cube about the U-R-F diagonal.
const FACES = 'URFDLB';
const NORMAL = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
const pos = [];
for (const f of FACES) {
  for (let k = 0; k < 9; k++) {
    const r = (k / 3) | 0, c = k % 3;
    const p = f === 'U' ? [c - 1, 1, r - 1] : f === 'R' ? [1, 1 - r, 1 - c] : f === 'F' ? [c - 1, 1 - r, 1] : f === 'D' ? [c - 1, -1, 1 - r] : f === 'L' ? [-1, 1 - r, c - 1] : [1 - c, 1 - r, -1];
    pos.push({ p, n: NORMAL[f] });
  }
}
const at = (p, n) => pos.findIndex((o) => o.p.join() === p.join() && o.n.join() === n.join());
const apply3 = (M, v) => [0, 1, 2].map((i) => M[i][0] * v[0] + M[i][1] * v[1] + M[i][2] * v[2]);
function rotation(M) {
  const sigma = pos.map((o) => at(apply3(M, o.p), apply3(M, o.n)));
  const pi = {};
  for (const f of FACES) pi[f] = FACES[FACES.split('').findIndex((g) => NORMAL[g].join() === apply3(M, NORMAL[f]).join())];
  const back = {};
  for (const f of FACES) back[pi[f]] = f;
  return { sigma, pi, back };
}
const ROTS = [null, rotation([[0, 0, 1], [1, 0, 0], [0, 1, 0]]), rotation([[0, 1, 0], [0, 0, 1], [1, 0, 0]])];
const turnFacelets = (s, R) => {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[R.sigma[i]] = R.pi[s[i]];
  return out.join('');
};
const invert = (c) => {
  const r = new Cube();
  for (let i = 0; i < 8; i++) {
    r.cp[c.cp[i]] = i;
    r.co[c.cp[i]] = (3 - c.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    r.ep[c.ep[i]] = i;
    r.eo[c.ep[i]] = c.eo[i];
  }
  return r;
};
const flip = (t) => (t.length === 1 ? t + "'" : t[1] === '2' ? t : t[0]);

initTables();
for (const id of readdirSync(I).sort()) {
  const text = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  let best = null;
  for (const bound of [22, 30]) {
    for (const R of ROTS) {
      for (const inv of [false, true]) {
        const cap = best ? best.length - 1 : bound;
        if (cap < 1) continue;
        let c = Cube.fromFacelets(R ? turnFacelets(text, R) : text);
        if (c === null) throw new Error(`${id}/cube.txt names no cube`);
        if (inv) c = invert(c);
        const { moves } = solve(c, { maxLength: cap, nodes: SLICE });
        if (moves === null) continue;
        let t = moves.map(moveName);
        if (inv) t = t.reverse().map(flip);
        if (R) t = t.map((x) => R.back[x[0]] + x.slice(1));
        if (best === null || t.length < best.length) best = t;
      }
    }
    if (best !== null) break;
  }
  if (best === null) best = (solve(Cube.fromFacelets(text), { maxLength: 30, first: true }).moves ?? []).map(moveName);
  // a solution is kept only if it replays to a solved cube; otherwise the plain two-phase answer stands in
  if (!Cube.fromFacelets(text).apply(parseMoves(best.join(' ')) ?? []).isSolved()) best = (solve(Cube.fromFacelets(text), { maxLength: 30, first: true }).moves ?? []).map(moveName);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best.join(' ') + '\n');
}
