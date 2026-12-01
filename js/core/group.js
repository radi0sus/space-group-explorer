/*
 * group.js — a space group built from generators.
 *
 * Everything shown in the app is derived here from the generators and the
 * lattice centring: coset representatives, orbits, site symmetry, symmetry
 * elements inside the cell, Wyckoff positions (computed, then matched to the
 * conventional letters from the data table) and reflection conditions.
 */
(function (root) {
  'use strict';
  const SGX = (root.SGX = root.SGX || {});
  const M = SGX.math;
  const { SymOp, geometry: G } = SGX;

  const CENTRING = {
    P: [],
    A: [[0, 0.5, 0.5]],
    B: [[0.5, 0, 0.5]],
    C: [[0.5, 0.5, 0]],
    I: [[0.5, 0.5, 0.5]],
    F: [[0, 0.5, 0.5], [0.5, 0, 0.5], [0.5, 0.5, 0]],
  };

  // Miller-index classes used for reflection conditions; `free` lists the
  // indices that may be non-zero, `parents` the classes that contain it.
  const CLASSES = [
    { id: 'hkl', free: [0, 1, 2], parents: [] },
    { id: '0kl', free: [1, 2], parents: ['hkl'] },
    { id: 'h0l', free: [0, 2], parents: ['hkl'] },
    { id: 'hk0', free: [0, 1], parents: ['hkl'] },
    { id: 'h00', free: [0], parents: ['hk0', 'h0l'] },
    { id: '0k0', free: [1], parents: ['hk0', '0kl'] },
    { id: '00l', free: [2], parents: ['h0l', '0kl'] },
  ];
  const HKL = ['h', 'k', 'l'];
  const GRID = 8; // index range used when testing conditions numerically

  const SHIFTS = [];
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) for (const c of [-1, 0, 1]) SHIFTS.push([a, b, c]);

  class SpaceGroup {
    /**
     * @param {object} info   entry from the catalogue (number, system, ...)
     * @param {object} setting  { id, symbol, full, centring, generators, wyckoff, uniqueAxis }
     */
    constructor(info, setting) {
      this.info = info;
      this.setting = setting;
      this.system = info.system;
      this.centringVectors = [[0, 0, 0], ...(CENTRING[setting.centring] || [])];
      this.ops = this._generate(setting.generators.map((g) => SymOp.parse(g)));
      this.descr = this.ops.map((op) => G.describe(op));
      this.order = this.ops.length * this.centringVectors.length;
      this.allOps = [];
      this.centringVectors.forEach((c, ci) =>
        this.ops.forEach((op, oi) => this.allOps.push({ op: op.compose(SymOp.translation(c)).reduced(), oi, ci })));
      this.centrosymmetric = this.ops.some((o) => G.rotationType(o.R) === -1);
      this.conditionIssues = []; // stored condition wordings that failed the numerical check
      this._buildWyckoff();
    }

    /** Closure of the generators modulo the lattice (and modulo centring). */
    _generate(gens) {
      const list = [SymOp.identity()];
      const inList = (op) => list.some((o) => this._sameCoset(o, op));
      let added = true;
      // breadth-first: products in the order generators are given
      for (const g of gens) if (!inList(g.reduced())) list.push(g.reduced());
      while (added) {
        added = false;
        const snapshot = list.slice();
        for (const a of snapshot) for (const b of snapshot) {
          const p = a.compose(b).reduced();
          if (!inList(p)) { list.push(p); added = true; }
          if (list.length > 192) throw new Error('Group generation did not close');
        }
      }
      return list;
    }

    /** Equal modulo the lattice including centring translations. */
    _sameCoset(a, b) {
      if (!M.matEq(a.R, b.R)) return false;
      return this.centringVectors.some((c) => a.t.every((x, i) => M.isInt(x - b.t[i] - c[i])));
    }

    // ------------------------------------------------------------------ orbits

    /** Distinct images of p in the unit cell [0,1)³, each tagged with the op that made it. */
    orbit(p) {
      const out = [];
      this.allOps.forEach(({ op, oi, ci }) => {
        const q = op.apply(p).map(M.mod1);
        const dup = out.find((o) => o.pos.every((x, i) => M.isInt(x - q[i], 1e-5)));
        if (dup) dup.also.push({ oi, ci });
        else out.push({ pos: q, oi, ci, det: op.det(), also: [] });
      });
      return out;
    }

    /** Operations (with a lattice shift) that leave p fixed. */
    siteOps(p) {
      const res = [];
      this.allOps.forEach((e) => {
        const q = e.op.apply(p);
        const d = M.sub(q, p);
        if (d.every((x) => M.isInt(x, 1e-5))) {
          res.push({ ...e, fixed: e.op.shifted(d.map((x) => -Math.round(x))) });
        }
      });
      return res;
    }

    multiplicity(p) {
      return this.order / this.siteOps(p).length;
    }

    /**
     * Oriented site-symmetry symbol. Monoclinic: one position (unique axis);
     * orthorhombic: three positions a, b, c with '.' for "nothing here".
     */
    siteSymbol(p) {
      const descr = this.siteOps(p).map((s) => G.describe(s.fixed));
      const hasInv = descr.some((d) => d.kind === 'inversion');
      if (descr.length === 1) return '1';
      const dirs = this.system === 'orthorhombic' ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
        : this.system === 'monoclinic' ? [this.uniqueAxisVector()] : [];
      const parts = dirs.map((v) => {
        const rot = descr.some((d) => d.kind === 'rotation' && d.n === 2 && M.vecEq(d.dir, v));
        const mir = descr.some((d) => d.kind === 'mirror' && M.vecEq(d.dir, v));
        if (rot && mir) return '2/m';
        if (rot) return '2';
        if (mir) return 'm';
        return '.';
      });
      if (parts.every((x) => x === '.')) return hasInv ? '−1' : '1';
      if (this.system === 'monoclinic') return parts[0];
      if (parts.every((x) => x !== '.' && x.length === 1)) return parts.join('');
      if (parts.every((x) => x === '2/m')) return 'mmm';
      // oriented symbols as in the tables: "..2", ".m.", but "2/m . ." with spaces
      return parts.some((x) => x.length > 1) ? parts.join(' ') : parts.join('');
    }

    uniqueAxisVector() {
      return { a: [1, 0, 0], b: [0, 1, 0], c: [0, 0, 1] }[this.setting.uniqueAxis || 'b'];
    }

    // ---------------------------------------------------------------- Wyckoff

    /**
     * Wyckoff positions: the data table supplies only the conventional letter
     * and one representative triplet per position. Multiplicity, site symmetry,
     * the coordinate list and the extra reflection conditions are computed.
     */
    _buildWyckoff() {
      const rand = M.rng(1234);
      this.wyckoff = this.setting.wyckoff.map((w) => {
        const rep = SymOp.parse(w.rep); // affine map params → coords
        const params = [0, 1, 2].filter((j) => rep.R.some((r) => Math.abs(r[j]) > M.EPS));
        const generic = rep.apply([0.1 + 0.3 * rand(), 0.1 + 0.3 * rand(), 0.1 + 0.3 * rand()]);
        const members = [];
        this.allOps.forEach(({ op, oi, ci }) => {
          const m = op.compose(rep);
          const red = new SymOp(m.R, m.t.map(M.mod1));
          if (!members.some((x) => this._sameAffineSet(x.map, red))) members.push({ map: red, oi, ci });
        });
        return {
          letter: w.letter,
          rep,
          params,
          dof: params.length,
          mult: this.multiplicity(generic),
          site: this.siteSymbol(generic),
          members,
          // the listed coordinates exclude centring copies (shown as "+ (…)")
          // listed coordinates: one per coset of the centring translations
          // (shown as "(0,0,0)+ (½,½,0)+ …"), operations without centring first
          coords: members.filter((m) => m.ci === 0).reduce((acc, m) => {
            if (!acc.some((c) => this._sameAffineSetModCentring(c.map, m.map))) acc.push(m);
            return acc;
          }, []),
          tableMult: w.mult,
        };
      });
      this.wyckoff.sort((a, b) => a.letter.localeCompare(b.letter));
    }

    /** Two parametric triplets describe the same point set (mod lattice)? */
    _sameAffineSet(a, b) {
      // Same linear part up to re-parametrisation is not needed for the
      // conventional representatives; compare directly modulo the lattice.
      return M.matEq(a.R, b.R) && a.t.every((x, i) => M.isInt(x - b.t[i]));
    }

    _sameAffineSetModCentring(a, b) {
      return M.matEq(a.R, b.R) && this.centringVectors.some((c) => a.t.every((x, i) => M.isInt(x - b.t[i] - c[i])));
    }

    /** Which Wyckoff position does p lie on? Highest site symmetry wins. */
    locate(p) {
      const sorted = [...this.wyckoff].sort((a, b) => a.mult - b.mult);
      for (const w of sorted) {
        for (const m of w.members) {
          const hit = this._onAffine(m.map, p);
          if (hit) return { wyckoff: w, member: m, params: hit.u };
        }
      }
      return null;
    }

    /** Least-squares fit of p onto the affine set map(u) + L; returns {u, q, dist} if on it. */
    _onAffine(map, p, tol = 1e-5) {
      const best = this._nearestOnAffine(map, p);
      return best && best.dist < tol ? best : null;
    }

    _nearestOnAffine(map, p) {
      const cols = [0, 1, 2].filter((j) => map.R.some((r) => Math.abs(r[j]) > M.EPS));
      let best = null;
      for (const L of SHIFTS) {
        const target = M.sub(M.sub(p, map.t), L);
        let u = [0, 0, 0];
        if (cols.length) {
          // normal equations for the free columns
          const A = cols.map((j) => cols.map((k) => [0, 1, 2].reduce((s, i) => s + map.R[i][j] * map.R[i][k], 0)));
          const b = cols.map((j) => [0, 1, 2].reduce((s, i) => s + map.R[i][j] * target[i], 0));
          const sol = M.solveAffine(A, b);
          if (sol) cols.forEach((j, idx) => (u[j] = sol.x0[idx]));
        }
        const q = M.add(map.apply(u), L);
        const dist = Math.hypot(...M.sub(q, p));
        if (!best || dist < best.dist) best = { u, q, dist };
      }
      return best;
    }

    /**
     * Snap p onto the nearest special position if closer than tol (fractional).
     * Returns { p, wyckoff } or null.
     */
    snap(p, tol = 0.035) {
      let best = null;
      for (const w of this.wyckoff) {
        if (w.dof === 3) continue;
        for (const m of w.members) {
          const r = this._nearestOnAffine(m.map, p);
          if (r.dist < tol && (!best || r.dist < best.dist - 1e-9 || (Math.abs(r.dist - best.dist) < 1e-9 && w.mult < best.w.mult))) {
            best = { ...r, w };
          }
        }
      }
      return best ? { p: best.q, wyckoff: best.w } : null;
    }

    /**
     * Snapping while an image is dragged in a projection. The drag only moves
     * the two in-plane coordinates of the image `img` = W·p, so special
     * positions are found by their distance in the drawing plane; the depth
     * then jumps to the nearest special position along the view (e.g. onto an
     * inversion centre at height ½). Sets that are free in both in-plane
     * directions (planes parallel to the drawing) only snap when the depth is
     * already close. On a tie the smaller depth change wins, then the higher
     * site symmetry. Returns the new position of atom 1, or null.
     */
    snapDrag(img, W, view, tol = 0.04) {
      const inPl = [0, 1, 2].filter((i) => i !== view);
      const wts = [0, 1, 2].map((i) => (i === view ? 1e-3 : 1));
      let best = null;
      for (const w of this.wyckoff) {
        if (w.dof === 3) continue;
        for (const m of w.members) {
          const map = W.compose(m.map); // the set as seen at the dragged image
          const cols = [0, 1, 2].filter((j) => map.R.some((r) => Math.abs(r[j]) > M.EPS));
          // free in both in-plane directions? (some 2×2 minor of the in-plane rows ≠ 0)
          let freeInPlane = false;
          for (let a = 0; a < cols.length; a++) for (let b = a + 1; b < cols.length; b++) {
            const [r0, r1] = inPl.map((i) => map.R[i]);
            if (Math.abs(r0[cols[a]] * r1[cols[b]] - r0[cols[b]] * r1[cols[a]]) > M.EPS) freeInPlane = true;
          }
          for (const L of SHIFTS) {
            const target = M.sub(M.sub(img, map.t), L);
            const u = [0, 0, 0];
            if (cols.length) {
              const A = cols.map((j) => cols.map((k) => [0, 1, 2].reduce((s, i) => s + wts[i] * map.R[i][j] * map.R[i][k], 0)));
              const bb = cols.map((j) => [0, 1, 2].reduce((s, i) => s + wts[i] * map.R[i][j] * target[i], 0));
              const sol = M.solveAffine(A, bb);
              if (sol) cols.forEach((j, idx) => (u[j] = sol.x0[idx]));
            }
            const q = M.add(map.apply(u), L);
            const dIn = Math.hypot(...inPl.map((i) => q[i] - img[i]));
            const dDepth = Math.abs(q[view] - img[view]);
            const ok = freeInPlane ? dDepth < tol : dIn < tol;
            if (!ok) continue;
            const better = !best || dIn < best.dIn - 1e-6 ||
              (Math.abs(dIn - best.dIn) <= 1e-6 && (dDepth < best.dDepth - 1e-6 ||
                (Math.abs(dDepth - best.dDepth) <= 1e-6 && w.mult < best.w.mult)));
            if (better) best = { q, dIn, dDepth, w };
          }
        }
      }
      return best ? W.inverse().apply(best.q) : null;
    }

    /**
     * Cross-check the conventional Wyckoff table against computed special
     * positions. Returns a list of human-readable problems (empty = all good).
     */
    verifyWyckoff() {
      const issues = [];
      this.wyckoff.forEach((w) => {
        if (w.mult !== w.tableMult) issues.push(`${w.mult}${w.letter}: table says multiplicity ${w.tableMult}, computed ${w.mult}`);
      });
      const general = this.wyckoff.filter((w) => w.dof === 3);
      if (general.length !== 1 || general[0].mult !== this.order) issues.push('General position missing or wrong');

      // Sample fixed-point sets of every operation and of pairs of operations.
      const rand = M.rng(99);
      const fixedSets = [];
      this.allOps.forEach(({ op }) => {
        if (op.isIdentityLinear()) return;
        SHIFTS.forEach((L) => {
          const o = op.shifted(L);
          const RI = o.R.map((r, i) => r.map((x, j) => x - (i === j ? 1 : 0)));
          const s = M.solveAffine(RI, M.scale(o.t, -1));
          if (s) fixedSets.push(s);
        });
      });
      const pointOn = (s) => {
        let p = s.x0.slice();
        s.basis.forEach((b) => (p = M.add(p, M.scale(b, 0.13 + 0.5 * rand()))));
        return p;
      };
      const samples = fixedSets.map(pointOn);
      // pairwise intersections give points of higher site symmetry
      for (let i = 0; i < fixedSets.length; i++) for (let j = i + 1; j < fixedSets.length; j++) {
        const a = fixedSets[i], b = fixedSets[j];
        if (!a.basis.length && !b.basis.length) continue;
        // a.x0 + A u = b.x0 + B v
        const cols = [...a.basis, ...b.basis.map((v) => M.scale(v, -1))];
        if (!cols.length) continue;
        const A = [0, 1, 2].map((r) => cols.map((c) => c[r]));
        const s = M.solveAffine(A, M.sub(b.x0, a.x0));
        if (!s) continue;
        let p = a.x0.slice();
        a.basis.forEach((v, k) => (p = M.add(p, M.scale(v, s.x0[k] + s.basis.reduce((acc, bv) => acc + bv[k] * 0.37, 0)))));
        samples.push(p);
      }
      this.generalConditions();
      this.wyckoff.forEach((w) => this.specialConditions(w));
      issues.push(...new Set(this.conditionIssues));
      const seen = new Set();
      samples.forEach((p) => {
        const mult = this.multiplicity(p);
        const loc = this.locate(p);
        const key = p.map((x) => M.mod1(x).toFixed(3)).join(',');
        if (seen.has(key)) return;
        seen.add(key);
        if (!loc) issues.push(`Special point ${key} (mult ${mult}) not covered by the table`);
        else if (loc.wyckoff.mult !== mult) issues.push(`Point ${key}: located on ${loc.wyckoff.mult}${loc.wyckoff.letter}, but multiplicity is ${mult}`);
      });
      return issues;
    }

    // -------------------------------------------------- symmetry elements

    /**
     * All symmetry elements intersecting the unit cell [0,1]³. Each entry:
     * { d (description), oi, ci, key }. Duplicates (same element produced by
     * different lattice shifts) are merged; for planes carrying several glide
     * vectors the shortest one is kept.
     */
    elementsInCell() {
      const els = new Map();
      const inCell = (v) => v >= -1e-6 && v <= 1 + 1e-6;
      const ranges = [-2, -1, 0, 1, 2];
      this.allOps.forEach(({ op, oi, ci }) => {
        if (op.isIdentityLinear()) return;
        for (const a of ranges) for (const b of ranges) for (const c of ranges) {
          const d = G.describe(op.shifted([a, b, c]));
          const loc = d.location;
          if (!loc) continue;
          if (!this._locHitsCell(loc, inCell)) continue;
          // glides with different glide vectors on one plane are kept apart
          // (b and c on the same plane make a double glide plane e)
          const gv = d.kind === 'glide' ? '|' + d.intrinsic.map((x) => M.mod1(x).toFixed(4)).join(',') : '';
          const key = d.kind + '|' + this._locKey(loc) + '|' + (d.kind === 'inversion' ? '' : d.dir.join('')) + gv;
          const prev = els.get(key);
          const len = Math.hypot(...d.intrinsic);
          if (!prev || len < prev.len - 1e-9) els.set(key, { d, oi, ci, key, len });
        }
      });
      // a plane carrying a mirror also absorbs glides on the same plane
      return [...els.values()];
    }

    _locHitsCell(loc, inCell) {
      const { x0, basis } = loc;
      if (!basis.length) return x0.every(inCell);
      // free coordinates can be chosen inside the cell; fixed ones must be in range
      const free = new Set(basis.map((b) => b.findIndex((v) => Math.abs(v) > M.EPS)));
      // only axis-aligned elements are needed up to orthorhombic
      if (basis.some((b) => b.filter((v) => Math.abs(v) > M.EPS).length !== 1)) return false;
      return x0.every((v, i) => free.has(i) || inCell(v));
    }

    _locKey(loc) {
      const free = new Set(loc.basis.map((b) => b.findIndex((v) => Math.abs(v) > M.EPS)));
      return loc.x0.map((v, i) => (free.has(i) ? '*' : v.toFixed(4))).join(',');
    }

    // ------------------------------------------------ reflection conditions

    /** Systematic absence test for one reflection. Returns list of causes (empty = allowed). */
    absenceCauses(h) {
      const causes = [];
      this.allOps.forEach(({ op, oi, ci }) => {
        const hR = M.vecMat(h, op.R);
        if (!M.vecEq(hR, h)) return;
        const ph = M.dot(h, op.t);
        if (M.isInt(ph)) return;
        const d = G.describe(op);
        const type = d.kind === 'translation' ? 'centring' : d.kind === 'screw' ? 'screw' : d.kind === 'glide' ? 'glide' : 'other';
        if (!causes.some((c) => c.type === type && c.symbol === d.symbol)) causes.push({ type, oi, ci, symbol: d.symbol, d });
      });
      // order as in the tables: integral (centring) before zonal (glide) before serial (screw)
      const rank = { centring: 0, glide: 1, screw: 2, other: 3 };
      return causes.sort((a, b) => rank[a.type] - rank[b.type]);
    }

    isAllowed(h) {
      return this.absenceCauses(h).length === 0;
    }

    /** Structure factor of unit atoms at the given positions. Returns {re, im}. */
    static structureFactor(h, positions) {
      let re = 0, im = 0;
      positions.forEach((r) => {
        const phi = 2 * Math.PI * M.dot(h, r);
        re += Math.cos(phi);
        im += Math.sin(phi);
      });
      return { re, im };
    }

    /**
     * General reflection conditions, per index class. Each class gets a
     * minimal list of conditions such as "l = 2n", each attributed to the
     * symmetry that causes it, and a flag if it simply follows from a parent class.
     */
    generalConditions() {
      const res = [];
      const condsOf = {};
      CLASSES.forEach((cls) => {
        // Conditions of a class are read off its *general* members (all free
        // indices non-zero); sub-classes such as 0k0 are listed separately.
        const all = classPoints(cls);
        const pts = all.filter((h) => cls.free.every((i) => h[i] !== 0));
        const allowed = new Set(pts.filter((h) => this.isAllowed(h)).map(keyH));
        if (allowed.size === pts.length) return;
        const conds = fitConditions(cls, pts, allowed) || [];
        condsOf[cls.id] = conds;
        // attribution: an operation causes condition C if everything it forbids
        // in this class, C forbids as well
        const forb = this.allOps.map((e) => {
          const d = G.describe(e.op);
          const type = d.kind === 'translation' ? 'centring' : d.kind === 'screw' ? 'screw' : d.kind === 'glide' ? 'glide' : 'other';
          const f = pts.filter((h) => M.vecEq(M.vecMat(h, e.op.R), h) && !M.isInt(M.dot(h, e.op.t)));
          return { ...e, d, type, f };
        }).filter((x) => x.f.length);
        conds.forEach((c) => {
          let src = forb.filter((x) => x.f.every((h) => !c.test(h)));
          if (!src.length) src = forb.filter((x) => x.f.some((h) => !c.test(h)));
          c.causes = [...new Set(src.map((x) => x.type))];
          c.sources = [];
          src.forEach((x) => { if (!c.sources.some((s) => s.symbol === x.d.symbol && s.type === x.type)) c.sources.push({ symbol: x.d.symbol, type: x.type, oi: x.oi, ci: x.ci }); });
        });
        // implied: a parent's conditions, applied to this class, already give it
        const implied = cls.parents.find((pid) => condsOf[pid] &&
          pts.every((h) => condsOf[pid].every((c) => c.test(h)) === allowed.has(keyH(h))));
        const text = condText(cls, conds);
        const ov = this._conditionOverride('general', cls.id);
        // the tables' wording is used when it describes exactly the same reflections
        const useOv = ov && pts.every((h) => ov.test(h) === allowed.has(keyH(h)));
        if (ov && !useOv) this.conditionIssues.push(`${cls.id}: table wording "${ov.text}" does not match the computed condition "${text}"`);
        res.push({ cls: cls.id, conds, impliedBy: implied || null, text: useOv ? ov.text : text });
      });
      return res;
    }

    /** Wording of a condition taken from the tables, parsed (or null if none is stored). */
    _conditionOverride(kind, key) {
      const store = this.setting.conditions && this.setting.conditions[kind];
      if (!store || store[key] === undefined) return null;
      return parseConditionText(store[key]);
    }

    /**
     * Extra conditions that hold only when all atoms sit on Wyckoff position w.
     * Computed from structure factors of the position's orbit with random free parameters.
     */
    specialConditions(w) {
      // Reflections that vanish only when all atoms sit on w. Tested class by
      // class (hkl, 0kl, h0l, …) on the general members of each class; a class
      // is listed only if its extra absences do not already follow from the
      // extra conditions found for a parent class.
      const rand = M.rng(7 + w.letter.charCodeAt(0));
      const orbits = [0, 1].map(() => {
        const u = [rand(), rand(), rand()].map((x) => 0.07 + 0.41 * x);
        return this.orbit(w.rep.apply(u)).map((o) => o.pos);
      });
      const nonzero = (h) => orbits.some((pos) => {
        const F = SpaceGroup.structureFactor(h, pos);
        return Math.hypot(F.re, F.im) > 1e-6;
      });
      const found = {};
      const parts = [];
      let complex = false;
      CLASSES.forEach((cls) => {
        const pts = classPoints(cls).filter((h) => cls.free.every((i) => h[i] !== 0) && this.isAllowed(h));
        const site = new Set(pts.filter(nonzero).map(keyH));
        if (site.size === pts.length) return;
        // already explained by a parent class?
        const fromParent = cls.parents.some((pid) => found[pid] &&
          pts.every((h) => found[pid].every((c) => c.test(h)) === site.has(keyH(h))));
        if (fromParent) { found[cls.id] = cls.parents.map((pid) => found[pid]).find(Boolean); return; }
        const conds = fitConditions(cls, pts, site);
        if (!conds) { complex = true; return; }
        found[cls.id] = conds;
        parts.push({ cls: cls.id, conds, text: condText(cls, conds) });
      });
      const ov = this._conditionOverride('special', w.letter);
      if (ov) {
        // check the stored wording on every reflection allowed by the general conditions
        const r = [...Array(2 * GRID + 1).keys()].map((i) => i - GRID);
        let ok = true;
        for (const h of r) for (const k of r) for (const l of r) {
          const v = [h, k, l];
          if ((!h && !k && !l) || !this.isAllowed(v)) continue;
          if (ov.test(v) !== nonzero(v)) { ok = false; break; }
        }
        if (ok) return { none: false, parts: [], text: ov.text, complex: false };
        this.conditionIssues.push(`${w.mult}${w.letter}: table wording "${ov.text}" does not match the computed extra condition`);
      }
      if (!parts.length && !complex) return { none: true, parts: [], text: 'no extra conditions' };
      const text = parts.map((x) => `${x.cls}: ${x.text}`).join('; ') + (complex ? (parts.length ? '; ' : '') + 'complex — see the reflection grid' : '');
      return { none: false, parts, text, complex };
    }

    // ---------------------------------------------------------------- Patterson

    /**
     * Patterson symmetry: the Laue class combined with the lattice centring,
     * written as in the tables ("P-1", "P 1 2/m 1", "Cmmm"). For A- and
     * B-centred orthorhombic settings the standard symbol is given as `alt`.
     */
    pattersonSymbol() {
      const L = this.setting.centring;
      if (this.system === 'triclinic') return { symbol: 'P-1', alt: null };
      if (this.system === 'monoclinic') {
        const ax = this.uniqueAxisVector();
        return { symbol: `${L} ${ax.map((v) => (v ? '2/m' : '1')).join(' ')}`, alt: null };
      }
      return { symbol: `${L}mmm`, alt: L === 'A' || L === 'B' ? 'Cmmm' : null };
    }

    /**
     * The Patterson group as a space group of its own: the rotations ±R without
     * translations, with the lattice centring. Used to draw its symmetry elements.
     */
    pattersonGroup() {
      if (this._pG) return this._pG;
      const gens = this._pattersonRotations().map((R) => new SymOp(R, [0, 0, 0]).toTriplet('plain'));
      const setting = Object.assign({}, this.setting, { id: this.setting.id + '-patterson', generators: gens, wyckoff: [], conditions: undefined });
      return (this._pG = new SpaceGroup(this.info, setting));
    }

    /**
     * Vector table: for the positions of one centring set, the operation k
     * (W_j⁻¹W_i ≡ W_k) that links position i to position j. The vector
     * r_i − r_j is then Patterson-equivalent to x − W_k x, i.e. family of k.
     */
    vectorTable() {
      if (this._vt) return this._vt;
      return (this._vt = this.ops.map((a) => this.ops.map((b) => {
        const k = b.inverse().compose(a);
        return this.ops.findIndex((o) => this._sameCoset(o, k));
      })));
    }

    /** Linear parts of the Patterson group (±R of every operation). */
    _pattersonRotations() {
      if (this._pR) return this._pR;
      const out = [];
      this.ops.forEach((o) => [o.R, o.R.map((r) => r.map((x) => -x))].forEach((R) => {
        if (!out.some((S) => M.matEq(S, R))) out.push(R);
      }));
      return (this._pR = out);
    }

    /** Distinct Patterson-equivalent copies of vector u inside the cell. */
    pattersonOrbit(u) {
      const out = [];
      this._pattersonRotations().forEach((R) => this.centringVectors.forEach((c) => {
        const q = M.add(M.matVec(R, u), c).map(M.mod1);
        if (!out.some((o) => o.every((x, i) => M.isInt(x - q[i], 1e-6)))) out.push(q);
      }));
      return out;
    }

    /**
     * Harker vectors: for every operation (k) of the (0,0,0)+ set the vector
     * from image (k) to atom 1, u = x − W_k·x. Vectors between any other pair
     * of symmetry-related atoms are copies of these under the Patterson
     * symmetry. Per family: the symbolic map x → u, whether it lies on a
     * Harker plane or line, how many equivalent peaks there are in the cell
     * and the weight of each (number of atom pairs, general position).
     * The bookkeeping adds up to N² vectors for N atoms per cell.
     */
    harker() {
      if (this._harker) return this._harker;
      const N = this.order;
      const xg = [0.1372, 0.2913, 0.4187]; // a general position
      const imgs = this.allOps.map((e) => e.op.apply(xg));
      const same = (a, b) => a.every((x, i) => M.isInt(x - b[i], 1e-6));
      const diffs = [];
      imgs.forEach((a) => imgs.forEach((b) => diffs.push(M.sub(a, b).map(M.mod1))));
      const weightOf = (u) => diffs.filter((d) => same(d, u)).length;

      const families = [];
      this.ops.forEach((op, oi) => {
        if (oi === 0) return;
        const A = M.I3().map((r, i) => r.map((x, j) => x - op.R[i][j]));
        const map = new SymOp(A, op.t.map((x) => M.mod1(-x)));
        const u0 = map.apply(xg).map(M.mod1);
        const orbit = this.pattersonOrbit(u0);
        const dup = families.find((f) => f.orbit.some((q) => same(q, u0)));
        if (dup) { dup.ops.push(oi); return; }
        const fixed = [0, 1, 2].filter((i) => A[i].every((x) => Math.abs(x) < M.EPS));
        const kind = fixed.length === 2 ? 'line' : fixed.length === 1 ? 'plane' : 'general';
        families.push({ oi, ops: [oi], map, kind, fixed, weight: weightOf(u0), peaks: orbit.length, orbit });
      });
      const centring = this.centringVectors.slice(1);
      const total = N + centring.length * N + families.reduce((s, f) => s + f.weight * f.peaks, 0);
      return (this._harker = { N, families, centring, total });
    }

    /**
     * All Patterson peaks in the cell [0,1)³ for an atom at p. On a special
     * position several operations give the same atom, so only the m distinct
     * atoms of the orbit are paired: m² vectors in all. Identical vectors are
     * merged; `weight` counts the atom pairs, `fams` the operations k with
     * W_j⁻¹W_i ≡ W_k for any of the operations that produce the two atoms
     * (0 = origin or centring peak), so a peak where Harker families meet
     * lists all of them.
     */
    pattersonPeaks(p) {
      if (!this._famTable) {
        this._famTable = this.allOps.map((a) => this.allOps.map((b) => {
          const k = b.op.inverse().compose(a.op);
          return this.ops.findIndex((o) => this._sameCoset(o, k));
        }));
        this._opIndex = new Map(this.allOps.map((e, i) => [`${e.oi},${e.ci}`, i]));
      }
      const atoms = this.orbit(p).map((o) => ({
        pos: o.pos,
        idx: [o, ...o.also].map((k) => this._opIndex.get(`${k.oi},${k.ci}`)),
      }));
      const peaks = [];
      const key = (v) => v.map((x) => Math.round(M.mod1(x) * 1e5) % 1e5).join(',');
      const byKey = new Map();
      atoms.forEach((a) => atoms.forEach((b) => {
        const v = M.sub(a.pos, b.pos).map((x) => { const m = M.mod1(x); return m > 1 - 1e-6 ? 0 : m; });
        const k = key(v);
        let pk = byKey.get(k);
        if (!pk) { pk = { pos: v, weight: 0, fams: new Set() }; byKey.set(k, pk); peaks.push(pk); }
        pk.weight++;
        a.idx.forEach((i) => b.idx.forEach((j) => pk.fams.add(this._famTable[i][j])));
      }));
      return peaks;
    }

    // ------------------------------------------------ dragging a Harker peak

    /**
     * Identify the peak at `pos` for an atom at p: which Harker family, and
     * which Patterson copy (rotation ±R and centring c) of its vector
     * u = x − W_k·x it is. The peak then follows the atom as the affine map
     * Q(x) = A·x + b with A = R·(I − R_k), b = R·(−t_k) + c.
     * Returns { fi, k, A, b } or null (origin and centring peaks are fixed).
     */
    peakHandle(pos, p) {
      const h = this.harker();
      const same = (a, b) => a.every((x, i) => M.isInt(x - b[i], 1e-5));
      for (let fi = 0; fi < h.families.length; fi++) {
        const f = h.families[fi];
        const u = f.map.apply(p);
        for (const R of this._pattersonRotations()) {
          for (const c of this.centringVectors) {
            if (!same(M.add(M.matVec(R, u), c), pos)) continue;
            const A = M.matMul(R, f.map.R);
            const b = M.add(M.matVec(R, f.map.t), c);
            return { fi, k: f.oi, A, b };
          }
        }
      }
      return null;
    }

    /** Peak position (mod 1) of a handle for an atom at p. */
    peakAt(hd, p) {
      return M.add(M.matVec(hd.A, p), hd.b).map(M.mod1);
    }

    /** Is peak coordinate i fixed (independent of the atom)? */
    peakFixed(hd, i) {
      return hd.A[i].every((x) => Math.abs(x) < M.EPS);
    }

    /**
     * New atom position so that the peak's coordinates `want` ({i: value})
     * are met; coordinates that are fixed for this peak are ignored. Of the
     * several solutions (x or x + ½ …) the one nearest to the current atom
     * is taken, so the atom moves continuously while the peak is dragged.
     */
    atomForPeak(hd, p, want) {
      const x = p.slice();
      Object.entries(want).forEach(([is, target]) => {
        const i = +is;
        const row = hd.A[i];
        const cols = [0, 1, 2].filter((j) => Math.abs(row[j]) > M.EPS);
        if (cols.length !== 1) return; // fixed (or not a simple row: never in groups 1–74)
        const j = cols[0];
        // row[j]·x_j + rest = target + n  →  pick n with x_j nearest the current value
        const rest = hd.b[i] + [0, 1, 2].reduce((s, jj) => (jj === j ? s : s + row[jj] * x[jj]), 0);
        let best = null;
        for (let n = -4; n <= 4; n++) {
          const xj = (target + n - rest) / row[j];
          const d = Math.abs(xj - p[j]);
          if (!best || d < best.d) best = { xj, d };
        }
        x[j] = best.xj;
      });
      return x;
    }

    /** Is the vector u (mod 1) the origin or a centring vector of the Patterson cell? */
    pattersonLatticePoint(u) {
      return this.centringVectors.findIndex((c) => u.every((x, i) => M.isInt(x - c[i], 1e-5)));
    }

    /** SHELX LATT/SYMM cards for this setting. */
    shelxCards() {
      const latt = { P: 1, I: 2, R: 3, F: 4, A: 5, B: 6, C: 7 }[this.setting.centring] * (this.centrosymmetric ? 1 : -1);
      const lines = [`LATT ${latt}`];
      const inv = this.centrosymmetric ? this.ops.find((o) => G.rotationType(o.R) === -1) : null;
      const kept = [];
      this.ops.forEach((op) => {
        if (op.isIdentityLinear() && op.t.every((x) => M.isInt(x))) return;
        if (inv) {
          // skip operations generated by inversion from one already kept (or from the identity)
          const partner = inv.compose(op).reduced();
          if (partner.isIdentityLinear() && partner.t.every((x) => M.isInt(x))) return;
          if (kept.some((k) => this._sameCoset(k, partner))) return;
        }
        kept.push(op);
      });
      if (inv && inv.t.some((x) => !M.isInt(x))) lines.push('REM  note: inversion centre is not at the origin');
      kept.forEach((op) => lines.push(`SYMM ${op.toTriplet('shelx')}`));
      return lines.join('\n');
    }
  }

  // ---------------------------------------------------------- helpers

  const keyH = (h) => h.join(',');

  function classPoints(cls) {
    const pts = [];
    const r = [...Array(2 * GRID + 1).keys()].map((i) => i - GRID);
    const ranges = [0, 1, 2].map((i) => (cls.free.includes(i) ? r : [0]));
    for (const h of ranges[0]) for (const k of ranges[1]) for (const l of ranges[2]) {
      if (h === 0 && k === 0 && l === 0) continue;
      // a class like h0l excludes its own sub-classes only by convention of listing,
      // but conditions are tested on all its members
      pts.push([h, k, l]);
    }
    return pts;
  }

  /** Candidate linear conditions Σ c_i h_i ≡ 0 (mod m) over the free indices. */
  function candidates(cls) {
    const out = [];
    const F = cls.free;
    const combos = [];
    for (let mask = 1; mask < 1 << F.length; mask++) combos.push(F.filter((_, i) => mask & (1 << i)));
    [2, 4].forEach((m) => {
      combos.forEach((idx) => {
        const coef = [0, 0, 0];
        idx.forEach((i) => (coef[i] = 1));
        out.push({ coef, m });
      });
    });
    // fewer terms first, then modulus 2 before 4
    // fewer terms first, modulus 2 before 4; among equivalent two-term forms
    // the conventional order k+l, h+l, h+k is preferred (e.g. C2/c: 4c k+l = 2n)
    const pairRank = (c) => (c.coef[1] && c.coef[2] && !c.coef[0] ? 0 : c.coef[0] && c.coef[2] && !c.coef[1] ? 1 : 2);
    out.sort((a, b) => a.coef.filter(Boolean).length - b.coef.filter(Boolean).length || a.m - b.m ||
      (a.coef.filter(Boolean).length === 2 ? pairRank(a) - pairRank(b) : 0));
    return out.map((c) => ({ ...c, test: (h) => (((c.coef[0] * h[0] + c.coef[1] * h[1] + c.coef[2] * h[2]) % c.m) + c.m) % c.m === 0 }));
  }

  /** Smallest set of candidate conditions whose conjunction reproduces `allowed` on pts. */
  function fitConditions(cls, pts, allowed) {
    const cands = candidates(cls).filter((c) => pts.every((h) => !allowed.has(keyH(h)) || c.test(h)));
    const exact = (set) => pts.every((h) => set.every((c) => c.test(h)) === allowed.has(keyH(h)));
    for (let size = 1; size <= 3; size++) {
      const found = searchSubset(cands, size, exact);
      if (found) return found;
    }
    return null;
  }

  function searchSubset(cands, size, ok, start = 0, acc = []) {
    if (acc.length === size) return ok(acc) ? acc.slice() : null;
    for (let i = start; i < cands.length; i++) {
      acc.push(cands[i]);
      const r = searchSubset(cands, size, ok, i + 1, acc);
      if (r) return r;
      acc.pop();
    }
    return null;
  }

  /**
   * Parses a condition as worded in the tables, e.g. "k+l = 4n, k, l = 2n",
   * "h+k, h+l, k+l = 2n", "hkl: h = 2n+1 or h+k+l = 4n" or
   * "h, k, l = 4n+2" (any residue; parts with a class
   * prefix such as "0kl:" apply only to that class; parts are separated by "; ").
   */
  function parseConditionText(text) {
    const inClass = (cls, h) => cls.split('').every((c, i) => (c === '0' ? h[i] === 0 : true));
    const parseAlt = (s) => {
      const atoms = [];
      const re = /([hkl+,\s]+)=\s*(\d+)n(?:\+(\d+))?/g;
      let m;
      while ((m = re.exec(s))) {
        const mod = +m[2], res = m[3] ? +m[3] % mod : 0;
        m[1].split(',').map((x) => x.trim()).filter(Boolean).forEach((term) => {
          const coef = HKL.map((c) => (term.split('+').map((x) => x.trim()).includes(c) ? 1 : 0));
          atoms.push((h) => ((((coef[0] * h[0] + coef[1] * h[1] + coef[2] * h[2]) % mod) + mod) % mod) === res);
        });
      }
      if (!atoms.length) throw new Error('Cannot parse condition: ' + s);
      return (h) => atoms.every((f) => f(h));
    };
    const parts = text.split(/;\s*(?=(?:hkl|0kl|h0l|hk0|h00|0k0|00l):)/).map((part) => {
      const m = part.match(/^(hkl|0kl|h0l|hk0|h00|0k0|00l):\s*(.*)$/);
      const cls = m ? m[1] : 'hkl';
      const alts = (m ? m[2] : part).split(/\s+or\s+/).map(parseAlt);
      return { cls, test: (h) => alts.some((f) => f(h)) };
    });
    return { text, test: (h) => parts.every((p) => !inClass(p.cls, h) || p.test(h)) };
  }

  /** "h+l = 2n" style text; single-index conditions with equal modulus are merged ("h, l = 2n"). */
  function condText(cls, conds) {
    if (!conds) return '';
    const groups = {};
    const parts = [];
    conds.forEach((c) => {
      const terms = c.coef.map((x, i) => (x ? HKL[i] : null)).filter(Boolean);
      if (terms.length === 1) (groups[c.m] = groups[c.m] || []).push(terms[0]);
      else parts.push({ txt: `${terms.join('+')} = ${c.m}n`, m: c.m });
      c.label = `${terms.join('+')} = ${c.m}n`;
    });
    Object.entries(groups).forEach(([m, t]) => parts.unshift({ txt: `${t.join(', ')} = ${m}n`, m }));
    return parts.map((p) => p.txt).join('; ');
  }

  SpaceGroup.CLASSES = CLASSES;
  SGX.SpaceGroup = SpaceGroup;
})(typeof window !== 'undefined' ? window : globalThis);
