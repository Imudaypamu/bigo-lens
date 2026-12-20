'use strict';
/**
 * Complexity algebra for Big-O Lens.
 * A complexity is a sum of terms; a term is  n^a · m^b · … · log^l · base^n  (or a factorial).
 *   term = { v: { n: 1 }, l: 0, x: 0, f: false }
 * Sums are kept simplified: a term dominated by another term is dropped.
 * © 2026 Imudaypamu · https://github.com/Imudaypamu/bigo-lens
 */

const T = (v = {}, l = 0, x = 0, f = false) => ({ v: clean(v), l, x, f });
function clean(v) { const o = {}; for (const k of Object.keys(v)) if (v[k]) o[k] = v[k]; return o; }

const ONE = () => [T()];
const LOG = () => [T({}, 1)];
const N = (n = 'n', d = 1) => [T({ [n]: d })];
const NLOGN = (n = 'n') => [T({ [n]: 1 }, 1)];
const EXP = (n = 'n', base = 2) => [T({}, 0, base)].map((t) => Object.assign(t, { xv: n }));
const FACT = (n = 'n') => [Object.assign(T(), { f: true, xv: n })];

function mulT(a, b) {
  const v = Object.assign({}, a.v);
  for (const k of Object.keys(b.v)) v[k] = round((v[k] || 0) + b.v[k]);
  const x = a.x && b.x ? a.x * b.x : (a.x || b.x);
  const t = T(v, a.l + b.l, x, a.f || b.f);
  const xv = a.xv || b.xv; if (xv) t.xv = xv;
  return t;
}
const round = (d) => Math.round(d * 1000) / 1000;

function mul(A, B) { const out = []; for (const a of A) for (const b of B) out.push(mulT(a, b)); return simplify(out); }
function add(A, B) { return simplify(A.concat(B)); }
function sum(list) { return list.reduce((acc, c) => add(acc, c), []).length ? list.reduce((acc, c) => add(acc, c), []) : ONE(); }

/** a ≥ b asymptotically, for every size variable. */
function dominates(a, b) {
  if (a.f !== b.f) return a.f;
  if ((a.x || 0) !== (b.x || 0)) return (a.x || 0) > (b.x || 0);
  for (const k of Object.keys(b.v)) if ((a.v[k] || 0) < b.v[k]) return false;
  const polyEq = Object.keys(a.v).every((k) => a.v[k] === (b.v[k] || 0)) && Object.keys(b.v).every((k) => b.v[k] === (a.v[k] || 0));
  return polyEq ? a.l >= b.l : true;
}
function same(a, b) { return dominates(a, b) && dominates(b, a); }

function simplify(list) {
  const out = [];
  for (const t of list) {
    if (out.some((o) => dominates(o, t))) continue;
    for (let i = out.length - 1; i >= 0; i--) if (dominates(t, out[i])) out.splice(i, 1);
    out.push(t);
  }
  out.sort((a, b) => score(b) - score(a));
  return out.length ? out : ONE();
}

/** A single number for ordering (bigger = slower). */
function score(t) {
  if (t.f) return 1e9;
  const deg = Object.values(t.v).reduce((a, d) => a + d, 0);
  return (t.x ? 1e6 * t.x : 0) + deg * 100 + t.l;
}
function worst(C) { return C.reduce((a, t) => (score(t) > score(a) ? t : a), C[0]); }
function rank(C) { return score(worst(C)); }

const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
function pow(name, d) {
  if (d === 1) return name;
  if (d === 0.5) return '√' + name;
  if (d === 1.5) return name + '√' + name;
  if (Number.isInteger(d)) return name + String(d).split('').map((c) => SUP[c]).join('');
  return `${name}^${d}`;
}
function primary(t) { const ks = Object.keys(t.v); return t.xv || (ks.includes('n') ? 'n' : ks[0] || 'n'); }

function formatTerm(t) {
  const vars = Object.keys(t.v).sort((a, b) => (t.v[b] - t.v[a]) || (a === 'n' ? -1 : b === 'n' ? 1 : a.localeCompare(b)));
  const poly = vars.map((k) => pow(k, t.v[k])).join('·');
  const lg = t.l ? (t.l === 1 ? 'log ' : `log${SUP[t.l] || '^' + t.l} `) + primary(t) : '';
  const ex = t.f ? `${t.xv || 'n'}!` : t.x ? (t.xv && t.xv !== 'n' ? `${t.x}^${t.xv}` : `${t.x}ⁿ`) : '';
  const parts = [ex, [poly, lg].filter(Boolean).join(' ')].filter(Boolean);
  return parts.length ? parts.join(' · ') : '1';
}
function format(C) {
  const s = simplify(C);
  return `O(${s.map(formatTerm).join(' + ')})`;
}

/** Plain-language class of the slowest term. */
function category(C) {
  const t = worst(simplify(C));
  if (t.f) return 'factorial';
  if (t.x) return 'exponential';
  const deg = Object.values(t.v).reduce((a, d) => a + d, 0);
  if (deg === 0) return t.l ? 'logarithmic' : 'constant';
  if (deg < 1) return 'sublinear';
  if (deg === 1) return t.l ? 'linearithmic' : 'linear';
  if (deg === 2) return 'quadratic';
  if (deg === 3) return 'cubic';
  return 'polynomial';
}
const CATEGORY_STATUS = { constant: 'good', logarithmic: 'good', sublinear: 'good', linear: 'good', linearithmic: 'good', quadratic: 'warning', cubic: 'serious', polynomial: 'serious', exponential: 'critical', factorial: 'critical' };

/** Estimated operation count for given sizes (missing sizes use `n`). */
function ops(C, sizes) {
  const n = sizes.n || 1;
  let total = 0;
  for (const t of simplify(C)) {
    if (t.f) { const k = sizes[t.xv] || n; let f = 1; for (let i = 2; i <= k && f < 1e30; i++) f *= i; total += f; continue; }
    let v = 1;
    for (const k of Object.keys(t.v)) v *= Math.pow(sizes[k] || n, t.v[k]);
    if (t.l) v *= Math.pow(Math.max(1, Math.log2(sizes[primary(t)] || n)), t.l);
    if (t.x) v *= Math.pow(t.x, Math.min(sizes[t.xv] || n, 200));
    total += v;
  }
  return total;
}

module.exports = { T, ONE, LOG, N, NLOGN, EXP, FACT, mul, add, sum, simplify, dominates, same, score, rank, worst, format, formatTerm, category, CATEGORY_STATUS, ops };
