/*
 * reciprocal.js — reciprocal-lattice layer (index grid, not metric) and the
 * structure-factor phasor diagram for one reflection.
 */
(function (root) {
  'use strict';
  const SGX = (root.SGX = root.SGX || {});
  const M = SGX.math;
  const F = SGX.fmt;
  const IDX = ['h', 'k', 'l'];

  /**
   * Layer grid.
   * opts: { group, fixed (0|1|2 index held constant), value, range, positions
   *         (atom orbit or null), sel ([h,k,l] or null), compact }
   * Returns { svg, viewBox }. Each node carries data-h/k/l for hit testing.
   */
  function grid(opts) {
    const { group: g, fixed, value, range: N } = opts;
    const free = [0, 1, 2].filter((i) => i !== fixed);
    const step = opts.compact ? 18 : 34;
    const pad = opts.compact ? 22 : 40;
    const size = 2 * N * step + 2 * pad;
    const cx = size / 2, cy = size / 2;
    const parts = [];
    const nAtoms = opts.positions ? opts.positions.length : 1;

    // axes through the origin
    parts.push(`<path class="rl-axis" d="M${pad - step / 2} ${cy} H${size - pad + step / 2} M${cx} ${size - pad + step / 2} V${pad - step / 2}"/>`);
    parts.push(`<text class="rl-axlabel" x="${size - pad + step / 2 + 4}" y="${cy + 5}">${IDX[free[0]]}</text>`);
    parts.push(`<text class="rl-axlabel" x="${cx - 5}" y="${pad - step / 2 - 8}">${IDX[free[1]]}</text>`);
    if (!opts.compact) {
      // tick numbers every 2
      for (let i = -N; i <= N; i += 2) {
        if (!i) continue;
        parts.push(`<text class="rl-tick" x="${cx + i * step}" y="${size - pad + step / 2 + 16}">${i}</text>`);
        parts.push(`<text class="rl-tick" x="${pad - step / 2 - 12}" y="${cy - i * step + 4}">${i}</text>`);
      }
    }

    for (let a = -N; a <= N; a++) for (let b = -N; b <= N; b++) {
      const h = [0, 0, 0];
      h[fixed] = value; h[free[0]] = a; h[free[1]] = b;
      const x = cx + a * step, y = cy - b * step;
      const dataAttr = `data-h="${h[0]}" data-k="${h[1]}" data-l="${h[2]}"`;
      const isSel = opts.sel && M.vecEq(opts.sel, h);
      if (h.every((v) => v === 0)) {
        parts.push(`<circle class="rl-origin" cx="${x}" cy="${y}" r="${opts.compact ? 2.5 : 3.5}"/>`);
        continue;
      }
      const causes = g.absenceCauses(h);
      let node;
      if (causes.length) {
        node = absentMarker(x, y, causes[0].type, opts.compact);
      } else {
        let r = opts.compact ? 4.5 : 8;
        let cls = 'rl-present';
        if (opts.positions) {
          const Fh = SGX.SpaceGroup.structureFactor(h, opts.positions);
          const amp = Math.hypot(Fh.re, Fh.im) / nAtoms;
          if (amp < 1e-6) cls = 'rl-zero';
          r = (opts.compact ? 1.5 : 2.5) + (opts.compact ? 4.5 : 9.5) * Math.sqrt(amp);
        }
        node = cls === 'rl-zero'
          ? `<circle class="rl-zero" cx="${x}" cy="${y}" r="${opts.compact ? 3.5 : 6}"/>`
          : `<circle class="${cls}" cx="${x}" cy="${y}" r="${r.toFixed(2)}"/>`;
      }
      parts.push(`<g class="rl-node${isSel ? ' is-sel' : ''}" ${dataAttr}>` +
        (opts.compact ? '' : `<rect class="rl-hit" x="${x - step / 2}" y="${y - step / 2}" width="${step}" height="${step}"/>`) +
        node + (isSel ? `<circle class="rl-sel" cx="${x}" cy="${y}" r="${step * 0.46}"/>` : '') + '</g>');
    }
    return { svg: parts.join(''), viewBox: `0 0 ${size} ${size}` };
  }

  function absentMarker(x, y, type, compact) {
    const s = compact ? 3 : 5;
    const cls = (F.CAUSE[type] || F.CAUSE.other).cls;
    if (type === 'screw') return `<path class="rl-abs ${cls}" d="M${x} ${y - s * 1.15} L${x + s} ${y + s * 0.75} L${x - s} ${y + s * 0.75} Z"/>`;
    if (type === 'glide') return `<path class="rl-abs ${cls}" d="M${x} ${y - s * 1.2} L${x + s * 1.2} ${y} L${x} ${y + s * 1.2} L${x - s * 1.2} ${y} Z"/>`;
    return `<rect class="rl-abs ${cls}" x="${x - s}" y="${y - s}" width="${2 * s}" height="${2 * s}" rx="1"/>`;
  }

  /**
   * Phasor diagram: one unit arrow per atom image, head to tail, and the
   * resulting structure factor from the origin.
   */
  /**
   * One arrow as shaft + head polygon (no SVG markers, so the head always has
   * the colour of its arrow). kind 'full' | 'harp' (half head on the left of
   * the direction of travel, flat edge flush with the shaft) | 'sum'.
   */
  function arrow(x1, y1, x2, y2, kind, cls, style) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 0.5) return '';
    const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    const lx = uy, ly = -ux; // left of the direction of travel (screen coordinates)
    const sum = kind === 'sum';
    const sw = sum ? 4.5 : 2.6;
    const hl = Math.min(sum ? 12 : 8, len * 0.6), hw = sum ? 6 : 4;
    const bx = x2 - ux * hl, by = y2 - uy * hl;
    const P = (x, y, k) => `${(x + lx * k).toFixed(2)},${(y + ly * k).toFixed(2)}`;
    const head = kind === 'harp'
      ? `${P(x2, y2, -sw / 2)} ${P(bx, by, hw)} ${P(bx, by, -sw / 2)}`
      : `${P(x2, y2, 0)} ${P(bx, by, hw)} ${P(bx, by, -hw)}`;
    return `<g class="${cls}" style="${style}"><path d="M${x1.toFixed(2)} ${y1.toFixed(2)} L${bx.toFixed(2)} ${by.toFixed(2)}" style="stroke-width:${sw}"/>` +
      `<polygon points="${head}"/></g>`;
  }

  /**
   * Phasor diagram: one unit arrow per atom image, head to tail, and the
   * resulting structure factor from the origin.
   *
   * Arrows are chained in order of their phase angle, so the chain is a convex
   * line without self-overlap. The only overlap left is "out and back" on one
   * line (all phases φ or φ+π); there both directions are drawn as half
   * arrows, each moved slightly to its left, like ⇀ over ↽.
   */
  function phasor(h, orbit, colours) {
    const n = orbit.length;
    const size = 260, c = size / 2, R = size / 2 - 22;
    const TAU = 2 * Math.PI;
    const norm = (a) => ((a % TAU) + TAU) % TAU;
    const phis = orbit.map((o) => TAU * M.dot(h, o.pos));
    const order = orbit.map((o, k) => k).sort((i, j) => norm(phis[i]) - norm(phis[j]) || orbit[i].oi - orbit[j].oi);
    const same = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 1e-6;
    const p0 = phis[order[0]];
    const outAndBack = phis.some((p) => !same(p, p0)) && phis.every((p) => same(p, p0) || same(p, p0 + Math.PI));

    // scale to the chain actually drawn (in this order), not to the largest
    // possible |F|, so that cancelling arrows do not shrink to nothing
    let sx = 0, sy = 0, ext = 1;
    order.forEach((k) => { sx += Math.cos(phis[k]); sy += Math.sin(phis[k]); ext = Math.max(ext, Math.hypot(sx, sy)); });
    const sc = Math.min((R - 4) / ext, R * 0.55);

    const parts = [];
    // reference circle |F| = n (all arrows in phase) when it fits, else a unit scale bar
    if (n * sc <= R + 1) parts.push(`<circle class="ph-ring" cx="${c}" cy="${c}" r="${(n * sc).toFixed(1)}"/>`);
    else parts.push(`<path class="ph-scale" d="M${size - 14 - sc} ${size - 14} H${size - 14}"/><text class="ph-lab" x="${size - 14}" y="${size - 20}" text-anchor="end">1 atom</text>`);
    parts.push(`<path class="ph-axis" d="M10 ${c} H${size - 10} M${c} 10 V${size - 10}"/>`);
    parts.push(`<text class="ph-lab" x="${size - 22}" y="${c - 6}">Re</text><text class="ph-lab" x="${c + 6}" y="18">Im</text>`);

    let x = c, y = c, re = 0, im = 0;
    const arrowsAt = parts.length; // the |F| = 0 marker goes below the arrows
    order.forEach((k) => {
      const phi = phis[k];
      const dx = Math.cos(phi) * sc, dy = -Math.sin(phi) * sc;
      const off = outAndBack ? 1.8 : 0; // shift to the left of the direction of travel
      const ox = (dy / sc) * off, oy = (-dx / sc) * off;
      parts.push(arrow(x + ox, y + oy, x + dx + ox, y + dy + oy, outAndBack ? 'harp' : 'full', 'ph-vec', `--c:${colours[orbit[k].oi]}`));
      x += dx; y += dy;
      re += Math.cos(phi); im += Math.sin(phi);
    });
    const amp = Math.hypot(re, im);
    if (amp > 1e-6) parts.push(arrow(c, c, x, y, 'sum', 'ph-sum', ''));
    else parts.splice(arrowsAt, 0, `<circle class="ph-null" cx="${c}" cy="${c}" r="6"/>`);
    return { svg: parts.join(''), viewBox: `0 0 ${size} ${size}`, re, im, amp };
  }

  SGX.reciprocal = { grid, phasor };
})(typeof window !== 'undefined' ? window : globalThis);
