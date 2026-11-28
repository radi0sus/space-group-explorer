/*
 * symop.js — Seitz-type symmetry operations (R | t) in fractional coordinates.
 *
 * An operation maps a point p to R·p + t. The same class is also used for
 * parametric coordinate triplets such as "x,1/4,z" (an affine map from the
 * free parameters to coordinates), where R may be singular.
 */
(function (root) {
  'use strict';
  const SGX = (root.SGX = root.SGX || {});
  const M = SGX.math;
  const VARS = ['x', 'y', 'z'];

  class SymOp {
    constructor(R, t) {
      this.R = R.map((r) => r.slice());
      this.t = t.slice();
    }

    static identity() {
      return new SymOp(M.I3(), [0, 0, 0]);
    }

    static translation(v) {
      return new SymOp(M.I3(), v);
    }

    /** Parse "x,y,z"-style triplets, e.g. "-x+1/2, y+1/2, -z+1/2" or "1/2+y". */
    static parse(str) {
      const parts = str.replace(/\s+/g, '').toLowerCase().split(',');
      if (parts.length !== 3) throw new Error(`Bad triplet: ${str}`);
      const R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      const t = [0, 0, 0];
      parts.forEach((expr, i) => {
        const re = /([+-]?)(\d+\/\d+|\d*\.\d+|\d+)?\*?([xyz])?/g;
        let m;
        let consumed = 0;
        while ((m = re.exec(expr)) !== null) {
          if (m[0] === '') { re.lastIndex++; continue; }
          consumed += m[0].length;
          const sign = m[1] === '-' ? -1 : 1;
          const num = m[2] ? (m[2].includes('/') ? m[2].split('/').reduce((a, b) => a / b) : parseFloat(m[2])) : null;
          if (m[3]) R[i][VARS.indexOf(m[3])] += sign * (num ?? 1);
          else if (num !== null) t[i] += sign * num;
        }
        if (consumed !== expr.length) throw new Error(`Bad term in: ${expr}`);
      });
      return new SymOp(R, t);
    }

    /** this ∘ other  (apply other first, then this). */
    compose(other) {
      return new SymOp(M.matMul(this.R, other.R), M.add(M.matVec(this.R, other.t), this.t));
    }

    inverse() {
      const Ri = M.matInv(this.R);
      return new SymOp(Ri, M.scale(M.matVec(Ri, this.t), -1));
    }

    apply(p) {
      return M.add(M.matVec(this.R, p), this.t);
    }

    /** Same operation with translation reduced into [0,1). */
    reduced() {
      return new SymOp(this.R, this.t.map(M.mod1));
    }

    shifted(L) {
      return new SymOp(this.R, M.add(this.t, L));
    }

    det() {
      return M.det3(this.R);
    }

    isIdentityLinear() {
      return M.matEq(this.R, M.I3());
    }

    /** Equal modulo lattice translations. */
    equalsModLattice(o) {
      return M.matEq(this.R, o.R) && this.t.every((x, i) => M.isInt(x - o.t[i]));
    }

    key() {
      return this.R.flat().map((x) => Math.round(x)).join('') + '|' +
        this.t.map((x) => Math.round(M.mod1(x) * 24)).join(',');
    }

    /** One row of a triplet as text. style: 'pretty' | 'ascii' | 'shelx'. */
    rowText(i, style = 'pretty', vars = VARS) {
      const minus = style === 'pretty' ? '−' : '-';
      let s = '';
      const varTerms = [];
      for (let j = 0; j < 3; j++) {
        const c = this.R[i][j];
        if (Math.abs(c) < M.EPS) continue;
        const v = style === 'shelx' ? vars[j].toUpperCase() : vars[j];
        const mag = Math.abs(Math.abs(c) - 1) < M.EPS ? '' : M.fmtFrac(Math.abs(c), style === 'pretty' ? 'pretty' : 'ascii');
        varTerms.push({ neg: c < 0, txt: mag + v });
      }
      const tr = this.t[i];
      const hasT = Math.abs(tr) > M.EPS;
      const tTxt = hasT ? M.fmtFrac(Math.abs(tr), style === 'pretty' ? 'pretty' : 'ascii') : '';
      if (style === 'shelx') {
        // SHELX convention: translation first, e.g. 1/2+Y, 1/2-Z
        if (hasT) s += (tr < 0 ? '-' : '') + tTxt;
        varTerms.forEach((vt) => {
          s += vt.neg ? '-' : s ? '+' : '';
          s += vt.txt;
        });
        return s || '0';
      }
      varTerms.forEach((vt, k) => {
        s += vt.neg ? minus : k ? '+' : '';
        s += vt.txt;
      });
      if (hasT) s += (tr < 0 ? minus : s ? '+' : '') + tTxt;
      return s || '0';
    }

    toTriplet(style = 'pretty') {
      return [0, 1, 2].map((i) => this.rowText(i, style)).join(style === 'shelx' ? ', ' : ',');
    }

    /** Augmented 4×4 matrix as arrays of display strings. */
    toMatrixRows() {
      const rows = this.R.map((r, i) => [...r.map((x) => M.fmtFrac(x)), M.fmtFrac(this.t[i])]);
      rows.push(['0', '0', '0', '1']);
      return rows;
    }
  }

  SGX.SymOp = SymOp;
})(typeof window !== 'undefined' ? window : globalThis);
