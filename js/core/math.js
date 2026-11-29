/*
 * math.js — small numeric helpers shared by the symmetry engine.
 *
 * All crystallographic quantities here are fractional coordinates whose
 * denominators never exceed 12 in practice, so plain floating point with a
 * tolerance is accurate enough and keeps the code simple.
 */
(function (root) {
  'use strict';
  const SGX = (root.SGX = root.SGX || {});

  const EPS = 1e-6;

  /** True if v is an integer within tolerance. */
  const isInt = (v, eps = EPS) => Math.abs(v - Math.round(v)) < eps;

  /** Reduce v into [0, 1). */
  const mod1 = (v) => {
    let r = v - Math.floor(v);
    if (r > 1 - EPS) r = 0;
    if (Math.abs(r) < EPS) r = 0;
    return r;
  };

  /** Reduce v into (-1/2, 1/2]. */
  const modHalf = (v) => {
    let r = mod1(v);
    if (r > 0.5 + EPS) r -= 1;
    return r;
  };

  /** Find a small fraction n/d (d <= maxDen) equal to v, or null. */
  function toFraction(v, maxDen = 12) {
    for (let d = 1; d <= maxDen; d++) {
      const n = Math.round(v * d);
      if (Math.abs(n / d - v) < EPS) {
        const g = gcd(Math.abs(n), d);
        return { n: n / g, d: d / g };
      }
    }
    return null;
  }

  function gcd(a, b) {
    while (b) [a, b] = [b, a % b];
    return a || 1;
  }
  const lcm = (a, b) => (a * b) / gcd(a, b);

  const VULGAR = {
    '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾',
    '1/6': '⅙', '5/6': '⅚', '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞',
  };

  /**
   * Format a number as a fraction.
   *  style 'pretty' → ½, −¼ (UI)
   *  style 'ascii'  → 1/2, -1/4 (copy/paste, SHELX)
   */
  function fmtFrac(v, style = 'pretty') {
    const f = toFraction(v);
    const minus = style === 'pretty' ? '−' : '-';
    if (!f) return (v < 0 ? minus : '') + Math.abs(v).toFixed(3);
    if (f.d === 1) return (f.n < 0 ? minus : '') + Math.abs(f.n);
    const key = `${Math.abs(f.n)}/${f.d}`;
    const body = style === 'pretty' && VULGAR[key] ? VULGAR[key] : key;
    return (f.n < 0 ? minus : '') + body;
  }

  /** Format a coordinate for live numeric display: fraction if exact, else 3 decimals. */
  function fmtCoord(v) {
    // fractions only for the crystallographic denominators (½, ⅓, ¼, ⅙, ⅛, 1/12), not 3/10
    const f = toFraction(v, 12);
    if (f && [1, 2, 3, 4, 6, 8, 12].includes(f.d)) return fmtFrac(v);
    return (v < 0 ? '−' : '') + Math.abs(v).toFixed(3).replace(/^0/, '0');
  }

  // ---------- 3×3 matrices and 3-vectors (arrays) ----------

  const I3 = () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const matMul = (A, B) =>
    A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
  const matVec = (A, v) => A.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
  /** Row vector times matrix: h·A (used for Miller indices). */
  const vecMat = (h, A) => [0, 1, 2].map((j) => h[0] * A[0][j] + h[1] * A[1][j] + h[2] * A[2][j]);
  const add = (a, b) => a.map((x, i) => x + b[i]);
  const sub = (a, b) => a.map((x, i) => x - b[i]);
  const scale = (a, s) => a.map((x) => x * s);
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const det3 = (A) =>
    A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) -
    A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) +
    A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
  const trace = (A) => A[0][0] + A[1][1] + A[2][2];
  const matEq = (A, B) => A.every((r, i) => r.every((x, j) => Math.abs(x - B[i][j]) < EPS));
  const vecEq = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < EPS);

  function matInv(A) {
    const d = det3(A);
    const m = (r1, c1, r2, c2) => A[r1][c1] * A[r2][c2] - A[r1][c2] * A[r2][c1];
    return [
      [m(1, 1, 2, 2) / d, -m(0, 1, 2, 2) / d, m(0, 1, 1, 2) / d],
      [-m(1, 0, 2, 2) / d, m(0, 0, 2, 2) / d, -m(0, 0, 1, 2) / d],
      [m(1, 0, 2, 1) / d, -m(0, 0, 2, 1) / d, m(0, 0, 1, 1) / d],
    ];
  }

  /**
   * Solve A·x = b for a general (possibly singular) m×n system.
   * Returns { x0, basis } describing the affine solution set x0 + span(basis),
   * or null if the system is inconsistent.
   */
  function solveAffine(A, b) {
    const m = A.length, n = A[0].length;
    const M = A.map((row, i) => [...row, b[i]]);
    const pivots = [];
    let r = 0;
    for (let c = 0; c < n && r < m; c++) {
      let p = r;
      for (let i = r + 1; i < m; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
      if (Math.abs(M[p][c]) < EPS) continue;
      [M[r], M[p]] = [M[p], M[r]];
      const pv = M[r][c];
      for (let j = c; j <= n; j++) M[r][j] /= pv;
      for (let i = 0; i < m; i++) {
        if (i === r) continue;
        const f = M[i][c];
        if (Math.abs(f) < EPS) continue;
        for (let j = c; j <= n; j++) M[i][j] -= f * M[r][j];
      }
      pivots.push(c);
      r++;
    }
    for (let i = r; i < m; i++) if (Math.abs(M[i][n]) > 1e-5) return null;
    const x0 = new Array(n).fill(0);
    pivots.forEach((c, i) => (x0[c] = M[i][n]));
    const free = [...Array(n).keys()].filter((c) => !pivots.includes(c));
    const basis = free.map((f) => {
      const v = new Array(n).fill(0);
      v[f] = 1;
      pivots.forEach((c, i) => (v[c] = -M[i][f]));
      return v;
    });
    return { x0, basis };
  }

  /** Deterministic pseudo-random generator (mulberry32) for reproducible "generic" values. */
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  SGX.math = {
    EPS, isInt, mod1, modHalf, toFraction, gcd, lcm, fmtFrac, fmtCoord,
    I3, matMul, matVec, vecMat, add, sub, scale, dot, det3, trace, matEq, vecEq, matInv,
    solveAffine, rng,
  };
})(typeof window !== 'undefined' ? window : globalThis);
