/*
 * geometry.js — geometric interpretation of a symmetry operation.
 *
 * Standard procedure: determine the rotation type from det and trace, split
 * the translation into an intrinsic part (screw / glide component) and a
 * location part, then solve for the fixed-point set of the reduced operation.
 */
(function (root) {
  'use strict';
  const SGX = (root.SGX = root.SGX || {});
  const M = SGX.math;
  const { SymOp } = SGX;

  const SUB = ['₀', '₁', '₂', '₃', '₄', '₅'];

  /** Rotation order n (negative for improper operations: −1, −2(=m), −3, −4, −6). */
  function rotationType(R) {
    const d = Math.round(M.det3(R));
    const tr = Math.round(M.trace(R));
    if (d === 1) return { 3: 1, '-1': 2, 0: 3, 1: 4, 2: 6 }[tr];
    return { '-3': -1, 1: -2, 0: -3, '-1': -4, '-2': -6 }[tr];
  }

  /** Smallest k with R^k = I. */
  function linearOrder(R) {
    let P = R, k = 1;
    while (!M.matEq(P, M.I3()) && k < 12) { P = M.matMul(P, R); k++; }
    return k;
  }

  /** Integer direction vector [u v w] spanning the null space of A (1-D case). */
  function nullDirection(A) {
    const sol = M.solveAffine(A, [0, 0, 0]);
    if (!sol || sol.basis.length !== 1) return null;
    let v = sol.basis[0];
    // make integral and primitive
    for (let s = 1; s <= 12; s++) {
      const w = v.map((x) => x * s);
      if (w.every((x) => M.isInt(x))) { v = w.map(Math.round); break; }
    }
    const g = v.reduce((a, b) => M.gcd(Math.abs(a), Math.abs(b)), 0) || 1;
    v = v.map((x) => x / g);
    // canonical sign: first non-zero component positive
    const f = v.find((x) => x !== 0);
    if (f < 0) v = v.map((x) => -x);
    return v;
  }

  const AXIS_NAME = (d) => {
    const k = d.join(',');
    return { '1,0,0': 'a', '0,1,0': 'b', '0,0,1': 'c' }[k] || `[${d.join('')}]`;
  };

  /**
   * Describe an operation geometrically.
   * Returns { kind, n, symbol, dir, intrinsic, location:{x0,basis}, glide, screw, op }
   *  kind: identity | translation | rotation | screw | inversion | rotoinversion | mirror | glide
   */
  function describe(op) {
    const R = op.R;
    const n = rotationType(R);
    const k = linearOrder(R);

    // intrinsic part w_g = (1/k) Σ R^j t
    let sum = [0, 0, 0], P = M.I3();
    for (let j = 0; j < k; j++) {
      sum = M.add(sum, M.matVec(P, op.t));
      P = M.matMul(P, R);
    }
    let wg = M.scale(sum, 1 / k);

    if (n === 1) {
      const isT = wg.some((x) => !M.isInt(x));
      return {
        kind: isT ? 'translation' : 'identity', n: 1, op, intrinsic: wg.map(M.modHalf),
        symbol: isT ? 't' : '1', location: null,
      };
    }

    // Reduce the intrinsic part by a lattice vector L so that it is as short as
    // possible, and apply the same shift to the full translation.
    let L = [0, 0, 0];
    if (n > 0) {
      // screw component along the axis: reduce into [0, 1)
      L = wg.map((x) => Math.floor(x + M.EPS));
    } else {
      L = wg.map((x) => Math.round(x - 1e-9)); // into (−½, ½]
    }
    wg = M.sub(wg, L);
    const t = M.sub(op.t, L);
    const wl = M.sub(t, wg);

    // fixed points of the reduced operation: (R − I) x = −w_l
    const RI = R.map((r, i) => r.map((x, j) => x - (i === j ? 1 : 0)));
    const location = M.solveAffine(RI, M.scale(wl, -1));

    const out = { n, op, intrinsic: wg, location, dir: null, symbol: '', kind: '' };
    const hasW = wg.some((x) => Math.abs(x) > M.EPS);

    if (n === -1) {
      out.kind = 'inversion';
      out.symbol = '−1';
    } else if (n > 1) {
      out.dir = nullDirection(RI);
      // screw: w_g = (p/n)·d
      const comp = out.dir.findIndex((x) => x !== 0);
      const p = Math.round((wg[comp] / out.dir[comp]) * n);
      out.screw = ((p % n) + n) % n;
      out.kind = out.screw ? 'screw' : 'rotation';
      out.symbol = `${n}${out.screw ? SUB[out.screw] : ''}`;
    } else if (n === -2) {
      const RpI = R.map((r, i) => r.map((x, j) => x + (i === j ? 1 : 0)));
      out.dir = nullDirection(RpI); // plane normal
      out.kind = hasW ? 'glide' : 'mirror';
      out.glide = hasW ? glideLetter(wg, out.dir) : null;
      out.symbol = hasW ? out.glide : 'm';
    } else {
      const RpI = R.map((r, i) => r.map((x, j) => x + (i === j ? 1 : 0)));
      out.dir = nullDirection(RpI);
      out.kind = 'rotoinversion';
      out.symbol = `−${-n}`;
    }
    return out;
  }

  /** Conventional glide letter from the intrinsic glide vector. */
  function glideLetter(w, normal) {
    const a = w.map((x) => Math.abs(x));
    const nz = a.map((x) => x > M.EPS);
    const count = nz.filter(Boolean).length;
    const halves = a.every((x) => x < M.EPS || Math.abs(x - 0.5) < M.EPS);
    const quarters = a.every((x) => x < M.EPS || Math.abs(x - 0.25) < M.EPS);
    if (count === 1 && halves) return 'abc'[nz.indexOf(true)];
    if (count >= 2 && halves) return 'n';
    if (quarters) return 'd';
    return 'g';
  }

  /** Human-readable location, e.g. "0,y,¼" for an axis or "x,¼,z" for a plane. */
  function locationText(loc) {
    if (!loc) return '';
    const { x0, basis } = loc;
    if (basis.length === 0) return x0.map((v) => M.fmtFrac(M.mod1(v))).join(',');
    // Express as parametric triplet using the free parameters x,y,z where
    // possible: each basis vector gets the name of its leading coordinate.
    const names = ['x', 'y', 'z'];
    const rows = [0, 1, 2].map((i) => {
      const terms = [];
      basis.forEach((b) => {
        const lead = b.findIndex((v) => Math.abs(v) > M.EPS);
        const c = b[i] / b[lead];
        if (Math.abs(c) > M.EPS) terms.push((c < 0 ? '−' : terms.length ? '+' : '') +
          (Math.abs(Math.abs(c) - 1) < M.EPS ? '' : M.fmtFrac(Math.abs(c))) + names[lead]);
      });
      // constant part: shift x0 so that free coordinates are zero
      let c0 = x0[i];
      basis.forEach((b) => {
        const lead = b.findIndex((v) => Math.abs(v) > M.EPS);
        c0 -= (x0[lead] / b[lead]) * b[i];
      });
      const isFree = basis.some((b) => b.findIndex((v) => Math.abs(v) > M.EPS) === i);
      if (!isFree) c0 = M.mod1(c0);
      let s = terms.join('');
      if (Math.abs(c0) > M.EPS) s += (c0 < 0 ? '−' : s ? '+' : '') + M.fmtFrac(Math.abs(c0));
      return s || '0';
    });
    return rows.join(',');
  }

  /** Plain-English sentence for an operation description. */
  function sentence(d) {
    const loc = d.location ? locationText(d.location) : '';
    const vec = (w) => '(' + w.map((x) => M.fmtFrac(x)).join(', ') + ')';
    switch (d.kind) {
      case 'identity': return 'Identity — leaves every point in place.';
      case 'translation': return `Pure translation by ${vec(d.intrinsic)} (lattice centring).`;
      case 'inversion': return `Inversion through the point ${loc}.`;
      case 'rotation': return `${d.n}-fold rotation about the axis ∥ ${AXIS_NAME(d.dir)} through ${loc}.`;
      case 'screw': return `${d.symbol} screw: ${d.n}-fold rotation about ${loc} (∥ ${AXIS_NAME(d.dir)}) combined with a shift ${vec(d.intrinsic)}.`;
      case 'mirror': return `Mirror plane ⊥ ${AXIS_NAME(d.dir)} at ${loc}.`;
      case 'glide': return `${d.glide}-glide plane ⊥ ${AXIS_NAME(d.dir)} at ${loc}: reflection followed by a shift ${vec(d.intrinsic)}.`;
      case 'rotoinversion': return `${d.symbol} rotoinversion about the axis ∥ ${AXIS_NAME(d.dir)} through ${loc}.`;
      default: return '';
    }
  }

  /** Short label such as "2₁ · 0,y,¼". */
  function shortLabel(d) {
    if (d.kind === 'identity') return '1';
    if (d.kind === 'translation') return 't(' + d.intrinsic.map((x) => M.fmtFrac(x)).join(',') + ')';
    return `${d.symbol} · ${locationText(d.location)}`;
  }

  SGX.geometry = { describe, rotationType, linearOrder, locationText, sentence, shortLabel, AXIS_NAME };
})(typeof window !== 'undefined' ? window : globalThis);
