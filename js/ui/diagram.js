/*
 * diagram.js — projection of the unit cell with symmetry elements and the
 * images of one atom. Rendered as an SVG string so the same code serves the
 * live, draggable view and the static print sheet.
 *
 * Conventions (deliberately simple, origin bottom-left like a math plot):
 *   along a: right = b, up = c
 *   along b: right = a, up = c   (oblique by β, monoclinic unique axis b)
 *   triclinic: oblique in all three views (reduced cell, all angles ≥ 90°)
 *   along c: right = a, up = b
 */
(function (root) {
  'use strict';
  const SGX = (root.SGX = root.SGX || {});
  const M = SGX.math;
  const F = SGX.fmt;
  const AX = ['a', 'b', 'c'];
  const PLANE_AXES = { 0: [1, 2], 1: [0, 2], 2: [0, 1] };

  let isSel = () => false; // set per render
  const S = 420;   // cell edge in SVG units
  const PAD = 128; // margin for axis arrows, neighbouring images and the corner symbols
  const MARGIN = 0.22; // images in neighbouring cells are drawn up to this far outside

  /**
   * Triclinic cell used for the drawings: all angles non-acute (reduced cell
   * of type II). Seen along a, b, c the projected cell has the angle
   * 180° − α*, 180° − β*, 180° − γ* (reciprocal angles).
   */
  const TRICLINIC = { alpha: 105, beta: 112, gamma: 102 };
  const TRICLINIC_PROJ = (() => {
    const r = (d) => (d * Math.PI) / 180;
    const [A, B, G] = [TRICLINIC.alpha, TRICLINIC.beta, TRICLINIC.gamma].map(r);
    const recip = (x, y, z) => (Math.acos((Math.cos(x) * Math.cos(y) - Math.cos(z)) / (Math.sin(x) * Math.sin(y))) * 180) / Math.PI;
    return [180 - recip(B, G, A), 180 - recip(G, A, B), 180 - recip(A, B, G)];
  })();

  /** Frame for one view: maps fractional in-plane coordinates to SVG and back. */
  function frame(view, opts) {
    const [u, w] = PLANE_AXES[view];
    // monoclinic (b unique): oblique by β along b; triclinic: oblique in every view
    // (reduced cell of type II as in the tables); orthorhombic: rectangular
    const sys = opts.group && opts.group.info.system;
    let deg = 90;
    if (sys === 'monoclinic' && view === 1 && opts.beta) deg = opts.beta;
    if (sys === 'triclinic') deg = TRICLINIC_PROJ[view];
    const ang = deg * Math.PI / 180;
    const cx = Math.cos(ang), sy = Math.sin(ang);
    const width = S * (1 + Math.abs(cx)) + 2 * PAD;
    const height = S * sy + 2 * PAD;
    const ox = PAD + (cx < 0 ? -cx * S : 0);
    const oy = PAD + S * sy;
    return {
      u, w, view, width, height,
      toXY: (f1, f2) => [ox + S * (f1 + f2 * cx), oy - S * f2 * sy],
      toFrac: (X, Y) => {
        const f2 = (oy - Y) / (S * sy);
        return [(X - ox) / S - f2 * cx, f2];
      },
      dirXY: (d) => {
        // screen direction of an in-plane lattice direction
        const a = [d[u], d[w]];
        return [S * (a[0] + a[1] * cx), -S * a[1] * sy];
      },
    };
  }

  const fmtDepth = (v) => {
    v = M.mod1(v);
    const f = M.toFraction(v, 12);
    if (f) return M.fmtFrac(v);
    return v.toFixed(2).replace(/^0/, '');
  };

  /**
   * Render the diagram.
   * opts: { group, view, beta, atom (fractional p or null), showElements, selOp,
   *         colours, interactive, compact }
   */
  function render(opts) {
    // selection = one operation (selOp) of one centring set (selCi; null = any set)
    isSel = (oi, ci) => opts.selOp === oi && (opts.selCi == null || opts.selCi === ci);
    const g = opts.group;
    const fr = frame(opts.view, opts);
    const { u, w, view } = fr;
    const colours = opts.colours || F.opColours(g.ops.length);
    const parts = [];
    const P = (f1, f2) => fr.toXY(f1, f2).map((v) => v.toFixed(1));

    // ---- cell, half-lines, axes
    const c00 = P(0, 0), c10 = P(1, 0), c11 = P(1, 1), c01 = P(0, 1);
    parts.push(`<path class="cell-fill" d="M${c00} L${c10} L${c11} L${c01} Z"/>`);
    const h1a = P(0.5, 0), h1b = P(0.5, 1), h2a = P(0, 0.5), h2b = P(1, 0.5);
    parts.push(`<path class="cell-half" d="M${h1a} L${h1b} M${h2a} L${h2b}"/>`);
    parts.push(`<path class="cell-edge" d="M${c00} L${c10} L${c11} L${c01} Z"/>`);
    // axis labels with small arrows along the two edges from the origin
    const lab = (f1, f2, txt, dx, dy) => {
      const [x, y] = fr.toXY(f1, f2);
      return `<text class="axis-label" x="${(x + dx).toFixed(1)}" y="${(y + dy).toFixed(1)}">${txt}</text>`;
    };
    const names = opts.patterson ? ['u', 'v', 'w'] : AX;
    parts.push(lab(1, 0, names[u], 12, 22), lab(0, 1, names[w], -26, -10));
    const o = fr.toXY(0, 0);
    parts.push(`<text class="origin-label" x="${(o[0] - 18).toFixed(1)}" y="${(o[1] + 22).toFixed(1)}">0</text>`);

    // ---- symmetry elements (graphical symbols as in xfileprep)
    let used = new Set();
    let elementLabels = [];
    let cornerBox = null; // symbol for planes parallel to the drawing
    if (opts.patterson) {
      // drawing units per screen pixel: touch targets keep a usable size on screen
      opts.px = opts.screen && opts.screen.w > 0 && opts.screen.h > 0 ? Math.max(fr.width / opts.screen.w, fr.height / opts.screen.h) : 1;
      // Patterson map instead of the structure: Harker sections, peaks, a faint atom 1 to drag.
      // Optional: the symmetry elements of the Patterson group (not of the space group), in grey.
      let pEls = null;
      if (opts.showElements) {
        const pg = g.pattersonGroup();
        pEls = elementSymbols(pg, fr, Object.assign({}, opts, { selOp: null, selCi: null }), pg.ops.map(() => 'var(--muted)'));
      }
      const elSvg = pEls ? `<g class="p-elements">${pEls.join('')}</g>` : '';
      const elUsed = pEls ? [...pEls.used, 'p-els'] : [];
      if (opts.secLevel != null) {
        // one layer only (Harker section) instead of the projection
        const sc = section({ group: g, axis: view, level: opts.secLevel, atom: opts.atom, colours, beta: opts.beta, selOp: opts.selOp, pkPos: opts.pkPos, px: opts.px,
          under: elSvg, underLabels: pEls ? pEls.labels : [] });
        elUsed.forEach((k) => sc.used.add(k));
        return { viewBox: `0 0 ${fr.width.toFixed(0)} ${fr.height.toFixed(0)}`, svg: sc.svg, frame: fr, used: sc.used, sec: sc };
      }
      const pl = pattersonLayer(g, fr, opts, colours);
      elUsed.forEach((k) => pl.used.add(k));
      return {
        viewBox: `0 0 ${fr.width.toFixed(0)} ${fr.height.toFixed(0)}`,
        svg: parts.join('') + elSvg + pl.svg + placeLabels([...pl.labels, ...(pEls ? pEls.labels : [])], pl.discs),
        frame: fr,
        used: pl.used,
      };
    }
    if (opts.showElements !== false) {
      const els = elementSymbols(g, fr, opts, colours);
      elementLabels = els.labels;
      cornerBox = els.cornerBox || null;
      used = els.used;
      parts.push(...els);
    }

    // ---- atom images
    const atomParts = [];
    const atomLabels = []; // height labels of the atoms, drawn above every disc
    const discs = [];      // screen positions of all atom discs (obstacles for labels)
    if (opts.atom) {
      const orbit = g.orbit(opts.atom);
      // Height label. Symbolic (classical) form: the coordinate along the view
      // expressed through atom 1's coordinate, "+" = z, "−" = −z, "½+" = ½+z …
      // When the site fixes that coordinate, the fixed value is shown (none for 0).
      const loc = g.locate(opts.atom);
      const depthFixed = loc && loc.member.map.R[view].every((v) => Math.abs(v) < M.EPS);
      const depthLabel = (img) => {
        if (!opts.symbolicHeights) return fmtDepth(img.pos[view]);
        if (depthFixed) { const t = fmtDepth(img.pos[view]); return t === '0' ? '' : t; }
        const entry = g.allOps.find((e) => e.oi === img.oi && e.ci === img.ci);
        const row = entry.op.R[view];
        if (row.some((v, j) => j !== view && Math.abs(v) > M.EPS)) return fmtDepth(img.pos[view]);
        const sign = row[view] > 0 ? '+' : '−';
        const t = M.mod1(entry.op.t[view]);
        return (t > M.EPS ? M.fmtFrac(t) : '') + sign;
      };
      const p1 = orbit[0];
      // (operation, centring set) pairs that produce an image
      const keysOf = (img) => [[img.oi, img.ci], ...img.also.map((a) => [a.oi, a.ci])];

      // Collect every drawn copy with its screen position, then group copies
      // that project onto the same point (e.g. x,y,z and x,−y,z seen along b).
      const items = [];
      // Copies inside the closed cell [0,1]² are full images; copies in the
      // neighbouring cells (up to MARGIN outside) are drawn pale, as in the
      // classical diagrams, and cannot be dragged.
      const inside = (v) => v > -1e-6 && v < 1 + 1e-6;
      const near = (v) => v > -MARGIN && v < 1 + MARGIN;
      orbit.forEach((img) => {
        const ops = [img.oi, ...img.also.map((x) => x.oi)];
        for (const du of [-1, 0, 1]) for (const dw of [-1, 0, 1]) {
          const pu = img.pos[u] + du, pw = img.pos[w] + dw;
          const full = inside(pu) && inside(pw);
          if (!full && !(opts.neighbours && near(pu) && near(pw))) continue;
          const [x, y] = fr.toXY(pu, pw);
          // pale images that would cover the corner symbol are left out
          if (!full && cornerBox) {
            const nx = Math.max(cornerBox[0], Math.min(x, cornerBox[2])), ny = Math.max(cornerBox[1], Math.min(y, cornerBox[3]));
            if (Math.hypot(nx - x, ny - y) < 24) continue;
          }
          items.push({ img, ops, du, dw, x, y, ghost: !full });
          discs.push([x, y]);
        }
      });
      const groups = [];
      items.forEach((it) => {
        const grp = groups.find((gr) => gr[0].ghost === it.ghost && Math.hypot(gr[0].x - it.x, gr[0].y - it.y) < 1.5);
        if (grp) grp.push(it); else groups.push([it]);
      });
      // pale copies first, so full images are drawn on top
      groups.sort((a, b) => (b[0].ghost ? 1 : 0) - (a[0].ghost ? 1 : 0));

      const stateCls = (it) => {
        const sel = opts.selOp != null && keysOf(it.img).some(([o, c]) => isSel(o, c));
        return (it.ghost ? ' ghost' : '') + (sel ? ' is-sel' : '') + (opts.selOp != null && !sel ? ' is-dim' : '');
      };
      const attrs = (it) => `data-oi="${it.img.oi}" data-ci="${it.img.ci}" data-du="${it.du}" data-dw="${it.dw}" style="--c:${colours[it.img.oi]}"`;
      const f = (n) => n.toFixed(1);
      const R = 13;

      groups.forEach((grp) => {
        if (grp.length === 1) {
          const it = grp[0];
          const { x, y } = it;
          const proper = it.img.det > 0;
          const single = it.ops.length === 1;
          const label = single ? it.img.oi + 1 : '';
          atomParts.push(`<g class="atom${stateCls(it)}" ${attrs(it)}>` +
            `<circle class="hit" cx="${f(x)}" cy="${f(y)}" r="24"/>` +
            `<circle class="body" cx="${f(x)}" cy="${f(y)}" r="${R}"/>` +
            // improper images: raised comma next to the number; left out where
            // several operations meet on one site
            (!proper && single
              ? `<text class="atom-no" x="${f(x - 2)}" y="${f(y + 4)}">${label}</text>` + comma(x + 5, y - 4.2, 0.6, 'atom-comma-in')
              : `<text class="atom-no" x="${f(x)}" y="${f(y + 4)}">${label}</text>`) +
            `</g>`);
          atomLabels.push({ text: depthLabel(it.img), cls: `atom-label${stateCls(it)}`, textCls: 'atom-depth', colour: colours[it.img.oi],
            cands: [[x + 14, y - 8, 'start'], [x - 14, y - 8, 'end'], [x + 14, y + 20, 'start'], [x - 14, y + 20, 'end']] });
          return;
        }
        // Two images on one point (as in the classical diagrams): one disc split
        // by a vertical line; the improper image takes the left half with its
        // comma and its height on the left, the proper one the right half.
        const sorted = [...grp].sort((p, q) => (p.img.det < 0 ? -1 : 0) - (q.img.det < 0 ? -1 : 0) || p.img.oi - q.img.oi);
        const [L, Rt] = sorted;
        const { x, y } = L;
        const half = (it, side) => {
          const sx = side === 'L' ? -1 : 1;
          const path = `M ${f(x)} ${f(y - R)} A ${R} ${R} 0 0 ${side === 'L' ? 0 : 1} ${f(x)} ${f(y + R)} Z`;
          const proper = it.img.det > 0;
          const single = it.ops.length === 1;
          const nx = x + sx * 6;
          return `<g class="atom${stateCls(it)}" ${attrs(it)}>` +
            `<path class="hit" d="M ${f(x)} ${f(y - 24)} A 24 24 0 0 ${side === 'L' ? 0 : 1} ${f(x)} ${f(y + 24)} Z"/>` +
            `<path class="body" d="${path}"/>` +
            `<text class="atom-no small" x="${f(nx - (!proper && single ? 1.5 : 0))}" y="${f(y + 3.5)}">${single ? it.img.oi + 1 : ''}</text>` +
            (!proper && single ? comma(nx + 3.6, y - 3.6, 0.45, 'atom-comma-in') : '') +
            `</g>`;
        };
        // each half keeps its label on its own side (upper, else lower)
        [[L, -1], [Rt, 1]].forEach(([it, sx]) => atomLabels.push({
          text: depthLabel(it.img), cls: `atom-label${stateCls(it)}`, textCls: 'atom-depth', colour: colours[it.img.oi],
          cands: [[x + sx * 14, y - 8, sx < 0 ? 'end' : 'start'], [x + sx * 14, y + 20, sx < 0 ? 'end' : 'start']],
        }));
        atomParts.push(`<g class="atom-pair${L.ghost ? ' ghost-pair' : ''}">${half(L, 'L')}${half(Rt, 'R')}` +
          `<line class="atom-split" x1="${f(x)}" y1="${f(y - R)}" x2="${f(x)}" y2="${f(y + R)}"/>` +
          (grp.length > 2 ? `<text class="atom-depth" x="${f(x)}" y="${f(y + 26)}" text-anchor="middle">+${grp.length - 2}</text>` : '') +
          `</g>`);
      });

      // arrow from atom 1 to the image of the selected operation
      if (opts.selOp != null && !(opts.selOp === 0 && !opts.selCi)) {
        const tgt = orbit.find((o) => keysOf(o).some(([oo, cc]) => isSel(oo, cc)));
        if (tgt && tgt !== p1) {
          const [x1, y1] = fr.toXY(p1.pos[u], p1.pos[w]);
          const [x2, y2] = fr.toXY(tgt.pos[u], tgt.pos[w]);
          const len = Math.hypot(x2 - x1, y2 - y1);
          if (len > 30) {
            const k1 = 17 / len, k2 = 1 - 19 / len;
            parts.push(
              `<path class="op-arrow" style="--c:${colours[opts.selOp]}" marker-end="url(#arrowhead)" d="M${(x1 + (x2 - x1) * k1).toFixed(1)} ${(y1 + (y2 - y1) * k1).toFixed(1)} L${(x1 + (x2 - x1) * k2).toFixed(1)} ${(y1 + (y2 - y1) * k2).toFixed(1)}"/>`);
          }
        }
      }
    }

    const defs = `<defs><marker id="arrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="context-stroke"/></marker></defs>`;
    return {
      viewBox: `0 0 ${fr.width.toFixed(0)} ${fr.height.toFixed(0)}`,
      svg: defs + parts.join('') + atomParts.join('') + placeLabels([...atomLabels, ...elementLabels], discs),
      frame: fr,
      used,
    };
  }


  // ------------------------------------------------------------------
  // Patterson overlay: the vector map of the current structure (atom 1
  // and its images). Harker planes and lines are drawn as coloured bands,
  // each peak as a disc whose area grows with its weight, coloured like
  // the operation (k) of its Harker family; origin and centring peaks dark.
  // ------------------------------------------------------------------
  function pattersonLayer(g, fr, opts, colours) {
    const { u, w, view } = fr;
    const used = new Set(['p-mode']);
    const P = (a, b) => fr.toXY(a, b);
    const bands = [], notes = [], sections = []; // sections: Harker planes and lines, for the peak rings
    const UVW = ['u', 'v', 'w'];
    const edge = (vals) => { const out = []; vals.forEach((v) => { out.push(v); if (v < 1e-6) out.push(1); }); return out; };
    const uniq = (vals) => [...new Set(vals.map((v) => (+M.mod1(v)).toFixed(5)))].map(Number);
    const xg = [0.1372, 0.2913, 0.4187];
    const selOn = opts.selOp != null;

    // Harker sections (positions of all Patterson-equivalent copies)
    g.harker().families.forEach((f) => {
      if (f.kind === 'general') return;
      const copies = g.pattersonOrbit(f.map.apply(xg).map(M.mod1));
      const vals = (i) => uniq(copies.map((c) => c[i]));
      const sel = selOn && f.ops.includes(opts.selOp);
      const cls = selOn ? (sel ? ' is-sel' : ' is-dim') : '';
      const ttl = `<title>Harker ${f.kind} from operation ${f.oi + 1}</title>`;
      sections.push({ kind: f.kind, fixed: f.fixed, at: copies.map((c) => f.fixed.map((i) => c[i])) });
      const vline = (a, kind) => `<line class="hs-${kind}${cls}" x1="${P(a, 0)[0].toFixed(1)}" y1="${P(a, 0)[1].toFixed(1)}" x2="${P(a, 1)[0].toFixed(1)}" y2="${P(a, 1)[1].toFixed(1)}">${ttl}</line>`;
      const hline = (b, kind) => `<line class="hs-${kind}${cls}" x1="${P(0, b)[0].toFixed(1)}" y1="${P(0, b)[1].toFixed(1)}" x2="${P(1, b)[0].toFixed(1)}" y2="${P(1, b)[1].toFixed(1)}">${ttl}</line>`;
      if (f.kind === 'plane') {
        const i = f.fixed[0];
        if (i !== view) used.add('p-plane'); // drawn as a band only when it cuts the drawing
        if (i === view) {
          // parallel to the drawing: mark the peaks that lie on it (see below)
          used.add(`p-par=${UVW[i]}=${vals(i).map((v) => M.fmtFrac(v)).join(', ')}`);
        }
        else if (i === u) edge(vals(i)).forEach((a) => bands.push(vline(a, 'plane')));
        else edge(vals(i)).forEach((b) => bands.push(hline(b, 'plane')));
      } else {
        used.add('p-line');
        const [i, j] = f.fixed;
        if (i === view || j === view) {
          const k = i === view ? j : i;
          if (k === u) edge(vals(k)).forEach((a) => bands.push(vline(a, 'line')));
          else edge(vals(k)).forEach((b) => bands.push(hline(b, 'line')));
        } else {
          // the line runs along the view: it shows as a point
          const seen = new Set();
          copies.forEach((c) => edge([c[u]]).forEach((a) => edge([c[w]]).forEach((b) => {
            const k = a.toFixed(4) + ',' + b.toFixed(4);
            if (seen.has(k)) return; seen.add(k);
            const [X, Y] = P(a, b);
            bands.push(`<circle class="hs-point${cls}" cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="20">${ttl}</circle>`);
          })));
        }
      }
    });

    // peaks, projected: peaks at different heights over the same point share a disc
    const peaks = g.pattersonPeaks(opts.atom || xg);
    const N = g.orbit(opts.atom || xg).length; // distinct atoms: weights are counts of atom pairs
    const spots = new Map();
    peaks.forEach((pk) => {
      edge([pk.pos[u]]).forEach((a) => edge([pk.pos[w]]).forEach((b) => {
        const k = a.toFixed(4) + ',' + b.toFixed(4);
        if (!spots.has(k)) spots.set(k, { a, b, list: [] });
        spots.get(k).list.push(pk);
      }));
    });
    const discs = [], labels = [], out = [];
    const famOf = (pk) => Math.min(...[...pk.fams].filter((k) => k > 0), Infinity);
    const showHeights = spots.size <= 60;
    [...spots.values()]
      .sort((p, q) => q.list.reduce((s, x) => s + x.weight, 0) - p.list.reduce((s, x) => s + x.weight, 0))
      .forEach((sp) => {
        const wsum = sp.list.reduce((s, x) => s + x.weight, 0);
        const lead = sp.list.reduce((m, x) => (x.weight > m.weight ? x : m), sp.list[0]);
        // origin and centring peaks stay dark, also where site operations meet there
        const lattice = sp.list.some((x) => g.pattersonLatticePoint(x.pos) >= 0);
        const k = lattice ? 0 : famOf(lead);
        const sel = selOn && sp.list.some((x) => x.fams.has(opts.selOp));
        const cls = (lattice ? ' pk-origin' : '') + (selOn ? (sel ? ' is-sel' : ' is-dim') : '');
        const r = 3 + 13 * Math.sqrt(wsum / N);
        const [X, Y] = P(sp.a, sp.b);
        // on a Harker plane parallel to the drawing? (same height as the plane)
        const near = (a, b) => Math.abs(M.mod1(a - b + 0.5) - 0.5) < 1e-4;
        const onSec = (kind) => !lattice && sp.list.some((x) => sections.some((sc) => sc.kind === kind &&
          sc.at.some((vals) => vals.every((v, n) => near(x.pos[sc.fixed[n]], v)))));
        const onPlane = onSec('plane'), onLine = onSec('line');
        if (onPlane) used.add('p-ring-plane');
        if (onLine) used.add('p-ring-line');
        const ttl = sp.list.map((x) => `${x.pos.map((v) => fmtDepth(v) || '0').join(', ')} · weight ${x.weight}` +
          ([...x.fams].some((f) => f > 0) ? ` · family ${[...x.fams].filter((f) => f > 0).map((f) => f + 1 + 'H').join(', ')}` : ' · origin/centring')).join('\n');
        // the peak that can be grabbed: the heaviest one over this point (origin and centring peaks stay fixed)
        const grab = lattice ? null : sp.list.filter((x) => g.pattersonLatticePoint(x.pos) < 0)
          .reduce((m, x) => (!m || x.weight > m.weight ? x : m), null);
        const picked = opts.pkSel && grab && sp.list.some((x) => x.pos.every((v, i) => Math.abs(M.mod1(v - opts.pkPos[i] + 0.5) - 0.5) < 1e-5));
        const data = grab ? ` data-pos="${grab.pos.map((v) => v.toFixed(6)).join(',')}" data-a="${sp.a}" data-b="${sp.b}"` : '';
        out.push(`<g class="pk${cls}${grab ? ' pk-grab' : ''}${picked ? ' is-picked' : ''}"${data} style="--c:${lattice ? 'var(--text)' : colours[k]}"><title>${F.esc(ttl)}</title>` +
          (grab ? `<circle class="hit" cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="${Math.max(r + 4, 15, 18 * (opts.px || 1)).toFixed(1)}"/>` : '') +
          (picked ? `<circle class="pk-pick" cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="${(r + 11).toFixed(1)}"/>` : '') +
          (onLine ? `<circle class="pk-ring line" cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="${(r + (onPlane ? 7.5 : 4)).toFixed(1)}"/>` : '') +
          (onPlane ? `<circle class="pk-ring" cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="${(r + 4).toFixed(1)}"/>` : '') +
          `<circle cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="${r.toFixed(1)}"/></g>`);
        discs.push([X, Y]);
        if (showHeights) {
          const hs = [...new Set(sp.list.map((x) => fmtDepth(x.pos[view]) || '0'))];
          const text = hs.length > 3 ? `${hs.length}×` : hs.join(',');
          if (!(hs.length === 1 && hs[0] === '0')) labels.push({ text, cls: `pk-label${cls}`, textCls: 'atom-depth', colour: lattice ? 'var(--muted)' : colours[k],
            cands: [[X + r + 3, Y - 4, 'start'], [X - r - 3, Y - 4, 'end'], [X + r + 3, Y + 12, 'start'], [X - r - 3, Y + 12, 'end']] });
        }
      });
    used.add('p-peak');

    const atom = atomGhost(fr, opts.atom, opts.px);
    if (atom) used.add('p-atom');
    const [Ox, Oy] = P(0, 0);
    const noteSvg = notes.map((n, i) => `<text class="p-note${n.cls}" x="${(Ox - 40).toFixed(1)}" y="${(Oy + 52 + 16 * i).toFixed(1)}">${F.esc(n.text)}</text>`).join('');
    return { svg: bands.join('') + out.join('') + atom + noteSvg, labels, discs, used };
  }

  // faint atom A (the structure's one atom) that can still be dragged
  // px = drawing units per screen pixel: on a small drawing atom A is scaled up so it
  // stays at least 24 px wide on screen, with a touch area of about 56 px
  function atomGhost(fr, p, px = 1) {
    if (!p) return '';
    const [X, Y] = fr.toXY(M.mod1(p[fr.u]), M.mod1(p[fr.w]));
    const k = Math.max(1, (12 * px) / 9);
    const hit = Math.max(22, 28 * px) / k;
    return `<g class="atom p-atom" data-oi="0" data-ci="0" data-du="0" data-dw="0" style="--c:var(--text)"><title>Atom A (drag to move the peaks)</title>` +
      `<g transform="translate(${X.toFixed(1)} ${Y.toFixed(1)}) scale(${k.toFixed(3)})">` +
      `<circle class="hit" cx="0" cy="0" r="${hit.toFixed(1)}"/>` +
      `<circle class="body" cx="0" cy="0" r="9"/>` +
      `<text class="atom-no small" x="0" y="3.5">A</text></g></g>`;
  }

  // ------------------------------------------------------------------
  // Harker section: one layer of the Patterson cell, normal to a cell axis.
  // ------------------------------------------------------------------

  const near1 = (a, b, tol) => Math.abs(M.mod1(a - b + 0.5) - 0.5) < tol;
  const SEC_ON = 0.004;  // a peak this close to the layer counts as lying in it
  const SEC_NEAR = 0.1;  // peaks up to this far away are drawn pale

  /**
   * Layers worth a button: the Harker planes (normal to a cell axis) and the
   * layers that contain a Harker line, each once, sorted by axis and level.
   */
  function harkerLayers(g) {
    const xg = [0.1372, 0.2913, 0.4187];
    const out = [];
    const add = (axis, level, kind) => {
      level = M.mod1(level); if (level > 1 - 1e-6) level = 0;
      const old = out.find((l) => l.axis === axis && near1(l.level, level, 1e-5));
      if (old) { if (kind === 'plane') old.kind = 'plane'; return; }
      out.push({ axis, level, kind });
    };
    g.harker().families.forEach((f) => {
      if (f.kind === 'general') return;
      const copies = g.pattersonOrbit(f.map.apply(xg).map(M.mod1));
      copies.forEach((c) => f.fixed.forEach((i) => add(i, c[i], f.kind)));
    });
    return out.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'plane' ? -1 : 1) || a.axis - b.axis || a.level - b.level);
  }

  /**
   * Draw the section normal to `axis` at `level`. Peaks in the layer are drawn
   * in full and can be grabbed; peaks close to it are pale. Harker planes
   * crossing the layer show as bands, Harker lines in it as lines, lines
   * through it as rings.
   * opts: { group, axis, level, atom, colours, beta, selOp, pkPos }
   */
  function section(opts) {
    const g = opts.group;
    const fr = frame(opts.axis, { group: g, beta: opts.beta });
    const { u, w } = fr;
    const axis = opts.axis, level = opts.level;
    const colours = opts.colours || F.opColours(g.ops.length);
    const P = (a, b) => fr.toXY(a, b);
    const Pt = (a, b) => P(a, b).map((v) => v.toFixed(1));
    const UVW = ['u', 'v', 'w'];
    const xg = [0.1372, 0.2913, 0.4187];
    const edge = (vals) => { const out = []; vals.forEach((v) => { out.push(v); if (v < 1e-6) out.push(1); }); return out; };
    const selOn = opts.selOp != null;
    const parts = [];
    const used = new Set(['p-mode', 'p-sec', 'p-peak']);

    // is this layer itself a Harker plane?
    let onPlane = false;
    const bands = [];
    g.harker().families.forEach((f) => {
      if (f.kind === 'general') return;
      const copies = g.pattersonOrbit(f.map.apply(xg).map(M.mod1));
      const sel = selOn && f.ops.includes(opts.selOp);
      const cls = selOn ? (sel ? ' is-sel' : ' is-dim') : '';
      const ttl = `<title>Harker ${f.kind} from operation ${f.oi + 1}</title>`;
      const line = (k, val, kind) => {
        const [A, B] = k === u ? [P(val, 0), P(val, 1)] : [P(0, val), P(1, val)];
        return `<line class="hs-${kind}${cls}" x1="${A[0].toFixed(1)}" y1="${A[1].toFixed(1)}" x2="${B[0].toFixed(1)}" y2="${B[1].toFixed(1)}">${ttl}</line>`;
      };
      const seen = new Set();
      const once = (key) => (seen.has(key) ? false : (seen.add(key), true));
      copies.forEach((c) => {
        if (f.kind === 'plane') {
          const i = f.fixed[0];
          if (i === axis) { if (near1(c[i], level, SEC_ON)) onPlane = true; return; }
          used.add('p-plane');
          edge([M.mod1(c[i])]).forEach((v) => once(`${v.toFixed(4)}`) && bands.push(line(i, v, 'plane')));
        } else if (f.fixed.includes(axis)) {
          if (!near1(c[axis], level, SEC_ON)) return;
          const k = f.fixed[0] === axis ? f.fixed[1] : f.fixed[0];
          used.add('p-line');
          edge([M.mod1(c[k])]).forEach((v) => once(`${v.toFixed(4)}`) && bands.push(line(k, v, 'line')));
        } else {
          // the line runs through the layer: a ring where it crosses
          used.add('p-line');
          edge([M.mod1(c[u])]).forEach((a) => edge([M.mod1(c[w])]).forEach((b) => {
            if (!once(`${a.toFixed(4)},${b.toFixed(4)}`)) return;
            const [X, Y] = P(a, b);
            bands.push(`<circle class="hs-point${cls}" cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="20">${ttl}</circle>`);
          }));
        }
      });
    });

    // cell
    const c00 = Pt(0, 0), c10 = Pt(1, 0), c11 = Pt(1, 1), c01 = Pt(0, 1);
    parts.push(`<path class="cell-fill${onPlane ? ' sec-harker' : ''}" d="M${c00} L${c10} L${c11} L${c01} Z"/>`);
    parts.push(`<path class="cell-half" d="M${Pt(0.5, 0)} L${Pt(0.5, 1)} M${Pt(0, 0.5)} L${Pt(1, 0.5)}"/>`);
    parts.push(`<path class="cell-edge" d="M${c00} L${c10} L${c11} L${c01} Z"/>`);
    const lab = (f1, f2, txt, dx, dy) => { const [x, y] = P(f1, f2); return `<text class="axis-label" x="${(x + dx).toFixed(1)}" y="${(y + dy).toFixed(1)}">${txt}</text>`; };
    parts.push(lab(1, 0, UVW[u], 12, 22), lab(0, 1, UVW[w], -26, -10));
    const o = P(0, 0);
    parts.push(`<text class="origin-label" x="${(o[0] - 18).toFixed(1)}" y="${(o[1] + 22).toFixed(1)}">0</text>`);
    if (opts.under) parts.push(opts.under);
    parts.push(...bands);

    // peaks in and near the layer
    const peaks = g.pattersonPeaks(opts.atom || xg);
    const N = g.orbit(opts.atom || xg).length;
    const famOf = (pk) => Math.min(...[...pk.fams].filter((k) => k > 0), Infinity);
    const pale = [], full = [], labels = [], discs = [];
    let inLayer = 0, weightIn = 0;
    const near = peaks.filter((pk) => Math.abs(M.mod1(pk.pos[axis] - level + 0.5) - 0.5) < SEC_NEAR);
    const showHeights = near.length <= 60;
    peaks.forEach((pk) => {
      const d = Math.abs(M.mod1(pk.pos[axis] - level + 0.5) - 0.5);
      if (d >= SEC_NEAR) return;
      const on = d < SEC_ON;
      if (on) { inLayer++; weightIn += pk.weight; }
      const lattice = g.pattersonLatticePoint(pk.pos) >= 0;
      const k = lattice ? 0 : famOf(pk);
      const sel = selOn && pk.fams.has(opts.selOp);
      const r = 3 + 13 * Math.sqrt(pk.weight / N);
      const picked = on && !lattice && opts.pkPos && pk.pos.every((v, i) => near1(v, opts.pkPos[i], 1e-5));
      const ttl = `${pk.pos.map((v) => fmtDepth(v) || '0').join(', ')} · weight ${pk.weight}` +
        ([...pk.fams].some((f) => f > 0) ? ` · family ${[...pk.fams].filter((f) => f > 0).map((f) => f + 1 + 'H').join(', ')}` : ' · origin/centring');
      const h = M.mod1(pk.pos[axis]);
      edge([pk.pos[u]]).forEach((a) => edge([pk.pos[w]]).forEach((b) => {
        const [X, Y] = P(a, b);
        // height label, exactly as pale as the peak beside the layer; peaks that
        // would be barely visible are left out together with their label
        const op = on ? 1 : 0.45 * (1 - d / SEC_NEAR);
        if (op < 0.1) return;
        discs.push([X, Y]);
        const hText = fmtDepth(h) || '0';
        if (showHeights && hText !== '0') labels.push({ text: hText, cls: 'pk-label', textCls: 'atom-depth', colour: lattice ? 'var(--muted)' : colours[k],
          style: on ? '' : `opacity:${op.toFixed(2)}`,
          cands: [[X + r + 3, Y - 4, 'start'], [X - r - 3, Y - 4, 'end'], [X + r + 3, Y + 12, 'start'], [X - r - 3, Y + 12, 'end']] });
        if (!on) {
          used.add('p-near');
          // pale: fades out with the distance from the layer; a tap goes to its layer
          pale.push(`<g class="pk pk-near" data-level="${h.toFixed(6)}" style="--c:${lattice ? 'var(--text)' : colours[k]};opacity:${op.toFixed(2)}"><title>${F.esc(ttl)}
Tap to go to this layer</title>` +
            `<circle class="hit" cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="${Math.max(r + 3, 12).toFixed(1)}"/>` +
            `<circle cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="${r.toFixed(1)}"/></g>`);
          return;
        }
        const cls = lattice ? ' pk-origin' : selOn ? (sel ? ' is-sel' : ' is-dim') : '';
        const data = lattice ? '' : ` data-pos="${pk.pos.map((v) => v.toFixed(6)).join(',')}" data-a="${a}" data-b="${b}"`;
        full.push({ r, svg: `<g class="pk${cls}${lattice ? '' : ' pk-grab'}${picked ? ' is-picked' : ''}"${data} style="--c:${lattice ? 'var(--text)' : colours[k]}"><title>${F.esc(ttl)}</title>` +
          (lattice ? '' : `<circle class="hit" cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="${Math.max(r + 4, 15, 18 * (opts.px || 1)).toFixed(1)}"/>`) +
          (picked ? `<circle class="pk-pick" cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="${(r + 11).toFixed(1)}"/>` : '') +
          `<circle cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="${r.toFixed(1)}"/></g>` });
      }));
    });
    // big peaks first, so small ones on top stay visible
    full.sort((p, q) => q.r - p.r);
    parts.push(...pale, ...full.map((x) => x.svg));
    parts.push(placeLabels([...labels, ...(opts.underLabels || [])], discs));
    const ghost = atomGhost(fr, opts.atom, opts.px);
    if (ghost) { parts.push(ghost); used.add('p-atom'); }
    if (onPlane) used.add('p-sec-plane');

    // tight view box around the cell
    const cs = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)];
    const xs = cs.map((c) => c[0]), ys = cs.map((c) => c[1]);
    const x0 = Math.min(...xs) - 44, y0 = Math.min(...ys) - 36, x1 = Math.max(...xs) + 44, y1 = Math.max(...ys) + 40;
    return {
      viewBox: `${x0.toFixed(0)} ${y0.toFixed(0)} ${(x1 - x0).toFixed(0)} ${(y1 - y0).toFixed(0)}`,
      svg: parts.join(''), frame: fr, used, onPlane, inLayer, weightIn, total: N * N,
    };
  }

  // ------------------------------------------------------------------
  // Graphical symbols for symmetry elements. Same drawing language as the
  // diagram in xfileprep (sg-diagram.js): lens = 2-fold axis ⊥ drawing,
  // lens with hooks = 2₁, arrows outside the cell = axes in the drawing
  // plane (half head for 2₁), plane lines: thick = mirror, dashed = glide in
  // the drawing plane, dotted = glide along the view, dash-dot = n,
  // dash-dot-dot = d; corner "L" below left of the origin = plane parallel
  // to the drawing (arrow shows the glide direction).
  // ------------------------------------------------------------------

  const DASH = { m: '', dash: '7 4', dot: '1.5 3.5', n: '8 3 1.5 3', e: '9 3 1.5 2.5 1.5 3', d: '8 3 1.5 3 1.5 3' };
  const PRIO = { m: 0, e: 1, dash: 2, dot: 2, n: 3, d: 4 };
  const HEIGHT_ORDER = ['0', '⅛', '⅙', '¼', '⅓', '⅜', '½', '⅝', '⅔', '¾', '⅚', '⅞'];

  /** Height label: nothing if the element also occurs at height 0, else the lowest height. */
  function heightLabel(depths) {
    const set = new Set(depths.map(fmtDepth));
    if (!set.size || set.has('0')) return '';
    return [...set].sort((a, b) => HEIGHT_ORDER.indexOf(a) - HEIGHT_ORDER.indexOf(b))[0];
  }

  /** SVG arc sweep flag for an arc from a through m to b. */
  const sweep = (a, m, b) => ((m[0] - a[0]) * (b[1] - a[1]) - (m[1] - a[1]) * (b[0] - a[0]) > 0 ? 1 : 0);
  const f1 = (n) => n.toFixed(1);
  const line = (a, b, cls, extra = '') =>
    `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" class="${cls}"${extra}/>`;
  const unit = (v) => { const l = Math.hypot(v[0], v[1]); return [v[0] / l, v[1] / l]; };

  /**
   * d-glide plane perpendicular to the drawing: small arrowheads along the
   * line point in the direction of the in-plane glide component that belongs
   * to the glide vector with +¼ along the viewing axis (as in xfileprep).
   * The centring makes (g, ¼) and (−g, ¾) the same plane, so the sign is
   * taken relative to the component along the view.
   */
  function dArrows(A, B, sign, at = [0.25, 0.5, 0.75]) {
    const l = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const u = [sign * (B[0] - A[0]) / l, sign * (B[1] - A[1]) / l], n = [-u[1], u[0]];
    let s = '';
    for (const t of at) {
      const m = [A[0] + (B[0] - A[0]) * t + u[0] * 4, A[1] + (B[1] - A[1]) * t + u[1] * 4];
      const bk = [m[0] - u[0] * 8, m[1] - u[1] * 8];
      s += `<polygon points="${f1(m[0])},${f1(m[1])} ${f1(bk[0] + n[0] * 3.6)},${f1(bk[1] + n[1] * 3.6)} ${f1(bk[0] - n[0] * 3.6)},${f1(bk[1] - n[1] * 3.6)}" class="sy-head"/>`;
    }
    return s;
  }
  /** Sign of the d-glide arrows; inPlane = index of the in-plane axis along the line. */
  function dSign(d, inPlane) {
    const q3 = (v) => Math.abs(M.mod1(v) - 0.75) < 1e-6;
    const view = [0, 1, 2].find((i) => i !== inPlane && Math.abs(d.dir[i]) < 1e-9);
    return (q3(d.intrinsic[inPlane]) ? -1 : 1) * (q3(d.intrinsic[view]) ? -1 : 1);
  }

  /** Lens of two circular arcs, long axis along uV; 2₁ adds hooks running on past the tips. */
  function lens(x, y, uV, screw, k = 1) {
    const u = uV, w = [-uV[1], uV[0]];
    const Lh = 11 * k, W = 4.6 * k;
    const c = (Lh * Lh - W * W) / (2 * W), rho = c + W, th0 = Math.asin(Lh / rho);
    const pt = (ww, uu) => [x + ww * w[0] + uu * u[0], y + ww * w[1] + uu * u[1]];
    const leftArc = (th) => pt(c - rho * Math.cos(th), rho * Math.sin(th));
    const rightArc = (th) => pt(-c + rho * Math.cos(th), rho * Math.sin(th));
    const top = leftArc(th0), bottom = leftArc(-th0);
    const sL = sweep(leftArc(-th0), leftArc(0), leftArc(th0));
    const sR = sweep(rightArc(th0), rightArc(0), rightArc(-th0));
    let s = `<path d="M ${f1(bottom[0])} ${f1(bottom[1])} A ${f1(rho)} ${f1(rho)} 0 0 ${sL} ${f1(top[0])} ${f1(top[1])} ` +
      `A ${f1(rho)} ${f1(rho)} 0 0 ${sR} ${f1(bottom[0])} ${f1(bottom[1])} Z" class="sy-lens"/>`;
    if (screw) {
      const d = 0.5, back = 0.45, r = rho - 0.75;
      const lArc = (th) => pt(c - r * Math.cos(th), r * Math.sin(th));
      const rArc = (th) => pt(-c + r * Math.cos(th), r * Math.sin(th));
      const hook = (arc, t0, t1) => {
        const A = arc(t0), B = arc(t1), sw = sweep(A, arc((t0 + t1) / 2), B);
        return `<path d="M ${f1(A[0])} ${f1(A[1])} A ${f1(r)} ${f1(r)} 0 0 ${sw} ${f1(B[0])} ${f1(B[1])}" class="sy-hook"/>`;
      };
      s += hook(lArc, th0 - back, th0 + d) + hook(rArc, -th0 + back, -th0 - d);
    }
    return s;
  }

  /**
   * Height labels are placed after all discs are known. Each label has a few
   * candidate spots (preferred first); the first one that hits neither a disc
   * nor an already placed label is taken. Atom labels are placed before the
   * labels of symmetry elements, so they get the best spots.
   */
  function placeLabels(labels, discs) {
    const placed = [];
    const box = (t, [x, y, anchor]) => {
      const w = Math.max(1, [...t].length) * 7 + 2;
      const x0 = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
      return [x0, y - 11, x0 + w, y + 2];
    };
    const hitsDisc = (b) => discs.some(([cx, cy]) => {
      const nx = Math.max(b[0], Math.min(cx, b[2])), ny = Math.max(b[1], Math.min(cy, b[3]));
      return Math.hypot(nx - cx, ny - cy) < 13.5;
    });
    const hitsLabel = (b) => placed.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    return labels.filter((l) => l.text).map((l) => {
      let spot = l.cands.find((c) => { const b = box(l.text, c); return !hitsDisc(b) && !hitsLabel(b); });
      if (!spot) spot = l.cands.find((c) => !hitsLabel(box(l.text, c))) || l.cands[0];
      placed.push(box(l.text, spot));
      const [x, y, anchor] = spot;
      return `<g class="${l.cls}" style="--c:${l.colour}${l.style ? ';' + l.style : ''}"><text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="${l.textCls}"${anchor !== 'start' ? ` text-anchor="${anchor}"` : ''}>${l.text}</text></g>`;
    }).join('');
  }

  /** Comma mark: dot with a short tail (same shape as in xfileprep). */
  function comma(x, y, k = 1, cls = '') {
    const r = 2.1 * k;
    return `<g class="${cls}"><circle cx="${f1(x)}" cy="${f1(y - 0.6 * k)}" r="${f1(r)}" class="atom-comma-dot"/>` +
      `<path d="M ${f1(x + r * 0.9)} ${f1(y - 0.2 * k)} q ${f1(0.4 * k)} ${f1(3.2 * k)} ${f1(-2.6 * k)} ${f1(4.6 * k)}" class="atom-comma-tail"/></g>`;
  }

  /** Arrow outside the cell for a 2-fold axis lying in the drawing plane. */
  function axisArrow(base, dir, screw, label, gap = 14, side = false) {
    const len = 30, hl = 8, hw = 4;
    const sw = 1.4 / 2; // half the shaft stroke width (.sy-axis)
    const a = [base[0] + dir[0] * gap, base[1] + dir[1] * gap];
    const b = [a[0] + dir[0] * len, a[1] + dir[1] * len];
    const nx = -dir[1], ny = dir[0];
    const back = [b[0] - dir[0] * hl, b[1] - dir[1] * hl];
    const P = (p, k) => `${(p[0] + nx * k).toFixed(2)},${(p[1] + ny * k).toFixed(2)}`;
    // half head (2₁): its flat edge lies flush with the outer edge of the
    // shaft, so shaft and head form one clean outline; full head (2): symmetric
    const head = screw
      ? `${P(b, -sw)} ${P(back, hw)} ${P(back, -sw)}`
      : `${P(b, 0)} ${P(back, hw)} ${P(back, -hw)}`;
    let s = line(a, back, 'sy-axis') + `<polygon points="${head}" class="sy-head"/>`;
    if (label && side) {
      // a second arrow continues further out on the same line: the height goes
      // beside the shaft (above a horizontal arrow, right of a vertical one)
      const m = [(a[0] + back[0]) / 2, (a[1] + back[1]) / 2];
      const horiz = Math.abs(dir[0]) > 0.5;
      const lx = horiz ? m[0] : m[0] + 6;
      const ly = horiz ? m[1] - 5 : m[1] + 3.5;
      s += `<text x="${f1(lx)}" y="${f1(ly)}" class="sy-small"${horiz ? ' text-anchor="middle"' : ''}>${label}</text>`;
    } else if (label) {
      const lx = b[0] + dir[0] * 6 + (Math.abs(dir[0]) > 0.5 ? (dir[0] > 0 ? 2 : -10) : 4);
      const ly = b[1] + dir[1] * 6 + (Math.abs(dir[1]) > 0.5 ? (dir[1] > 0 ? 10 : 0) : 4);
      s += `<text x="${f1(lx)}" y="${f1(ly)}" class="sy-small"${Math.abs(dir[0]) > 0.5 && dir[0] < 0 ? ' text-anchor="end"' : ''}>${label}</text>`;
    }
    return s;
  }

  /** All element symbols for one view. Elements are merged per location; each group keeps its operations for colour and selection. */
  function elementSymbols(g, fr, opts, colours) {
    const { u, w, view } = fr;
    const out = [];
    const used = new Set(); // symbol kinds drawn, for the legend
    out.used = used;
    out.labels = []; // labels drawn on top of the atoms
    const P = (a, b) => fr.toXY(a, b);
    const uH = unit(fr.dirXY(u === 0 ? [1, 0, 0] : u === 1 ? [0, 1, 0] : [0, 0, 1]));
    const uV = unit(fr.dirXY(w === 0 ? [1, 0, 0] : w === 1 ? [0, 1, 0] : [0, 0, 1]));
    const isQ = (v) => Math.abs(Math.abs(v) - 0.25) < M.EPS;
    const nz = (v) => Math.abs(v) > M.EPS;

    const groups = new Map();
    const add = (key, data, e) => {
      if (!groups.has(key)) groups.set(key, { ...data, ois: new Set(), depths: [], members: [] });
      const grp = groups.get(key);
      grp.ois.add(e.oi);
      grp.depths.push(e.d.location.x0[view]);
      grp.members.push(e);
    };
    const r4 = (v) => (+v).toFixed(4);

    g.elementsInCell().forEach((e) => {
      const d = e.d, x0 = d.location.x0;
      if (d.kind === 'inversion') return add(`inv|${r4(x0[u])}|${r4(x0[w])}`, { type: 'inv', p: x0[u], q: x0[w] }, e);
      if ((d.kind === 'rotation' || d.kind === 'screw') && d.n === 2) {
        const screw = d.kind === 'screw';
        if (d.dir[view] !== 0) return add(`perp|${r4(x0[u])}|${r4(x0[w])}|${screw}`, { type: 'perp', p: x0[u], q: x0[w], screw }, e);
        const along = d.dir[u] !== 0 ? 'H' : 'V';
        const c = along === 'H' ? x0[w] : x0[u];
        return add(`ax${along}|${r4(c)}|${screw}`, { type: 'ax' + along, c, screw }, e);
      }
      if (d.kind === 'mirror' || d.kind === 'glide') {
        const wv = d.intrinsic;
        if (d.dir[view] !== 0) {
          // plane parallel to the drawing
          let kind = 'm';
          if (d.kind === 'glide') {
            if ([u, w].some((i) => isQ(wv[i]))) kind = 'd';
            else if (nz(wv[u]) && nz(wv[w])) kind = 'n';
            else kind = nz(wv[u]) ? 'h' : 'v';
          }
          // d: which diagonal the glide runs along (+: along H+V, −: along H−V);
          // ±(¼,¼) are the same diagonal, (¼,−¼) the other one
          const sgn = (v) => Math.sign(M.mod1(v + 0.5) - 0.5);
          const diag = kind === 'd' ? (sgn(wv[u]) * sgn(wv[w]) < 0 ? '-' : '+') : '';
          return add(`par|${kind}${diag}`, { type: 'par', kind, diag }, e);
        }
        const normal = d.dir[u] !== 0 ? 'H' : 'V';
        const inPlane = normal === 'H' ? w : u;
        let kind = 'm';
        if (d.kind === 'glide') {
          if (isQ(wv[inPlane]) || isQ(wv[view])) kind = 'd';
          else if (nz(wv[inPlane]) && nz(wv[view])) kind = 'n';
          else kind = nz(wv[inPlane]) ? 'dash' : 'dot';
        }
        const c = normal === 'H' ? x0[u] : x0[w];
        return add(`pl${normal}|${r4(c)}|${kind}`, { type: 'pl' + normal, c, kind }, e);
      }
      return undefined;
    });

    const hit = (grp) => grp.members.some((m) => isSel(m.oi, m.ci));
    const cls = (grp) => (opts.selOp == null ? '' : hit(grp) ? ' is-sel' : ' is-dim');
    const colourOf = (grp) => colours[opts.selOp != null && hit(grp) ? opts.selOp : Math.min(...grp.ois)];
    const titleOf = (grp) => {
      if (grp.kind !== 'e') return SGX.geometry.sentence(grp.members[0].d);
      // one sentence per glide vector (at its lowest height)
      const byGlide = new Map();
      grp.members.forEach((m) => {
        const k = m.d.intrinsic.map((v) => (+v).toFixed(4)).join();
        const prev = byGlide.get(k);
        if (!prev || M.mod1(m.d.location.x0[view]) < M.mod1(prev.location.x0[view])) byGlide.set(k, m.d);
      });
      const parts = [...byGlide.values()].map((d) => SGX.geometry.sentence(d).replace(/\.$/, ''));
      return 'Double glide plane e: ' + parts.join('; ');
    };
    const wrap = (grp, inner) => `<g class="el${cls(grp)}" style="--c:${colourOf(grp)}"><title>${F.esc(titleOf(grp))}</title>${inner}</g>`;
    const all = [...groups.values()];

    // planes perpendicular to the drawing: one line per position, symbol by priority
    const lines = new Map();
    all.filter((x) => x.type === 'plH' || x.type === 'plV').forEach((x) => {
      const k = x.type + r4(x.c);
      if (!lines.has(k)) lines.set(k, []);
      lines.get(k).push(x);
    });
    lines.forEach((list) => {
      list.sort((a, b) => PRIO[a.kind] - PRIO[b.kind]);
      const kinds = new Set(list.map((x) => x.kind));
      const kind = list[0].kind !== 'm' && kinds.has('dash') && kinds.has('dot') ? 'e' : list[0].kind;
      const grp = { ...list[0], ois: new Set(list.flatMap((x) => [...x.ois])), members: list.flatMap((x) => x.members) };
      used.add('plane-' + kind);
      const [A, B] = grp.type === 'plH' ? [P(grp.c, 0), P(grp.c, 1)] : [P(0, grp.c), P(1, grp.c)];
      // d arrows at the quarter points, or between them where a point symbol
      // (inversion centre, axis ⊥ drawing) sits on the line there
      let at = [0.25, 0.5, 0.75];
      if (kind === 'd') {
        const onLine = (t) => all.some((x) => (x.type === 'inv' || x.type === 'perp') &&
          (grp.type === 'plH' ? Math.abs(M.mod1(x.p - grp.c + 0.5) - 0.5) < 1e-6 && Math.abs(x.q - t) < 0.03
            : Math.abs(M.mod1(x.q - grp.c + 0.5) - 0.5) < 1e-6 && Math.abs(x.p - t) < 0.03));
        if (at.some(onLine)) at = [0.125, 0.375, 0.625, 0.875];
      }
      out.push(wrap(grp, line(A, B, 'sy-hit-line') +
        line(A, B, `sy-plane${kind === 'm' ? ' mirror' : ''}`, DASH[kind] ? ` stroke-dasharray="${DASH[kind]}"` : '') +
        (kind === 'd' ? dArrows(A, B, dSign(grp.members[0].d, grp.type === 'plH' ? w : u), at) : '')));
    });

    // 2-fold axes in the drawing plane: arrows outside the cell at both ends;
    // a 2 and a 2₁ on the same line: the 2₁ arrow is drawn further out
    const GAP2 = 14 + 30 + 10;
    ['H', 'V'].forEach((dirName) => {
      const list = all.filter((x) => x.type === 'ax' + dirName);
      const count = new Map();
      list.forEach((x) => count.set(r4(x.c), (count.get(r4(x.c)) || 0) + 1));
      list.forEach((x) => {
        const lab = heightLabel(x.depths);
        const stacked = count.get(r4(x.c)) > 1;
        const gap = x.screw && stacked ? GAP2 : 14;
        const side = stacked && !x.screw; // inner arrow of a pair
        const dir = dirName === 'H' ? uH : uV;
        used.add(x.screw ? 'arrow21' : 'arrow2');
        const [end, start] = dirName === 'H' ? [P(1, x.c), P(0, x.c)] : [P(x.c, 1), P(x.c, 0)];
        out.push(wrap(x, axisArrow(end, dir, x.screw, lab, gap, side) + axisArrow(start, [-dir[0], -dir[1]], x.screw, lab, gap, side)));
      });
    });

    // 2-fold axes perpendicular to the drawing: lens (2) or lens with hooks (2₁)
    all.filter((x) => x.type === 'perp').forEach((x) => {
      const [X, Y] = P(x.p, x.q);
      used.add(x.screw ? 'lens21' : 'lens2');
      out.push(wrap(x, `<circle cx="${f1(X)}" cy="${f1(Y)}" r="12" class="sy-hit"/>` + lens(X, Y, uV, x.screw)));
    });

    // inversion centres: small open circles, height if not 0
    all.filter((x) => x.type === 'inv').forEach((x) => {
      const [X, Y] = P(x.p, x.q);
      const lab = heightLabel(x.depths);
      used.add('inv');
      out.push(wrap(x, `<circle cx="${f1(X)}" cy="${f1(Y)}" r="9" class="sy-hit"/><circle cx="${f1(X)}" cy="${f1(Y)}" r="3.8" class="sy-inv"/>`));
      // height label goes to the label layer above the atoms, so no disc can hide it
      if (lab) out.labels.push({ text: lab, cls: `el${cls(x)}`, textCls: 'sy-small', colour: colourOf(x),
        cands: [[X - 7, Y - 6, 'end'], [X + 7, Y - 6, 'start'], [X - 7, Y + 15, 'end'], [X + 7, Y + 15, 'start'],
          [X, Y - 16, 'middle'], [X, Y + 25, 'middle'], [X, Y - 28, 'middle'], [X, Y + 37, 'middle']] });
    });

    // planes parallel to the drawing: nested corner "L" below left of the origin.
    // A glide along H and one along V at the same heights are one double
    // glide plane e: a single "L" with an arrow on each leg.
    const KORD = { m: 0, h: 1, v: 2, e: 3, n: 4, d: 5 };
    let par = all.filter((x) => x.type === 'par');
    // a glide in the same plane as a mirror is not drawn (the mirror has priority)
    const mDepths = new Set(par.filter((x) => x.kind === 'm').flatMap((x) => x.depths.map((v) => M.mod1(v).toFixed(4))));
    par = par.map((x) => {
      if (x.kind === 'm') return x;
      const keep = x.members.filter((m) => !mDepths.has(M.mod1(m.d.location.x0[view]).toFixed(4)));
      if (keep.length === x.members.length) return x;
      return { ...x, members: keep, ois: new Set(keep.map((m) => m.oi)), depths: keep.map((m) => m.d.location.x0[view]) };
    }).filter((x) => x.members.length);
    const ph = par.find((x) => x.kind === 'h'), pv = par.find((x) => x.kind === 'v');
    if (ph && pv && heightLabel(ph.depths) === heightLabel(pv.depths)) {
      const e = { ...ph, kind: 'e', ois: new Set([...ph.ois, ...pv.ois]), depths: [...ph.depths, ...pv.depths],
        members: [...ph.members, ...pv.members] };
      par = par.filter((x) => x !== ph && x !== pv).concat(e);
    }
    par.sort((a, b) => KORD[a.kind] - KORD[b.kind] || (a.diag === '-') - (b.diag === '-'));
    const [Ox, Oy] = P(0, 0);
    // a d-plane along the other diagonal would cross the diagonal arrow of a
    // nested symbol, so it gets a corner of its own above the nested ones
    const apart = par.length > 1 ? par.filter((x) => x.diag === '-') : [];
    const nested = par.filter((x) => !apart.includes(x));
    const slots = [...nested.map((x, i) => [x, i, nested.length, 0]), ...apart.map((x, k) => [x, 0, 1, k + 1])];
    slots.forEach(([x, i, nCount, up]) => {
      const S0 = 30, inset = 10 * i;
      const bx = Ox - 96 + uH[0] * inset + uV[0] * inset + uV[0] * 52 * up;
      const by = Oy + 96 + uH[1] * inset + uV[1] * inset + uV[1] * 52 * up;
      const s = S0 - inset;
      const mirror = x.kind === 'm';
      used.add(mirror ? 'corner-m' : x.kind === 'e' ? 'corner-e' : 'corner-g');
      const vEnd = [bx + uV[0] * s, by + uV[1] * s];
      let inner = `<rect x="${f1(bx - 4)}" y="${f1(by - s - 4)}" width="${f1(s + 10)}" height="${f1(s + 8)}" class="sy-hit"/>` +
        `<path d="M ${f1(vEnd[0])} ${f1(vEnd[1])} L ${f1(bx)} ${f1(by)} L ${f1(bx + uH[0] * s)} ${f1(by + uH[1] * s)}" class="sy-corner${mirror ? ' mirror' : ''}"/>`;
      const arrow = (dir, len, from = [bx, by]) => {
        const to = [from[0] + dir[0] * len, from[1] + dir[1] * len];
        const nx = -dir[1], ny = dir[0], back = [to[0] - dir[0] * 7, to[1] - dir[1] * 7];
        return line(from, back, 'sy-corner-arrow') +
          `<polygon points="${f1(to[0])},${f1(to[1])} ${f1(back[0] + nx * 3.5)},${f1(back[1] + ny * 3.5)} ${f1(back[0] - nx * 3.5)},${f1(back[1] - ny * 3.5)}" class="sy-head"/>`;
      };
      if (x.kind === 'e') inner += arrow(uH, s + 4) + arrow(uV, s + 4);
      else if (x.kind === 'h' || x.kind === 'v') inner += arrow(x.kind === 'h' ? uH : uV, s + 4);
      else if (x.diag === '-') {
        // d along the other diagonal: from the top of the vertical leg towards the end of the horizontal one
        const from = [bx + uV[0] * s * 0.8, by + uV[1] * s * 0.8], end = [bx + uH[0] * s * 0.8, by + uH[1] * s * 0.8];
        inner += arrow(unit([end[0] - from[0], end[1] - from[1]]), Math.hypot(end[0] - from[0], end[1] - from[1]), from);
      } else if (!mirror) inner += arrow(unit([uH[0] + uV[0], uH[1] + uV[1]]), s * 0.95);
      const lab = heightLabel(x.depths);
      // area taken by the symbol and its height (keeps pale neighbour images off it)
      const xs = [bx, vEnd[0], bx + uH[0] * s + (lab ? 30 : 4)], ys = [by + 4, vEnd[1] - (lab ? 16 : 6)];
      const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      out.cornerBox = out.cornerBox
        ? [Math.min(out.cornerBox[0], box[0]), Math.min(out.cornerBox[1], box[1]), Math.max(out.cornerBox[2], box[2]), Math.max(out.cornerBox[3], box[3])]
        : box;
      if (lab) {
        inner += nCount > 1 && i === 0
          ? `<text x="${f1(vEnd[0])}" y="${f1(vEnd[1] - 5)}" class="sy-small" text-anchor="middle">${lab}</text>`
          : `<text x="${f1(bx + uH[0] * s + 8)}" y="${f1(by + 5)}" class="sy-small">${lab}</text>`;
      }
      out.push(wrap(x, inner));
    });
    return out;
  }

  /** Legend for exactly the symbols drawn in the current view (same drawing functions). */
  function legendHTML(used) {
    const items = [];
    const svg = (inner) => `<svg viewBox="0 0 34 24" width="34" height="24" aria-hidden="true"><g class="el" style="--c:var(--text)">${inner}</g></svg>`;
    const pl = (dash, cls = 'sy-plane') => svg(line([2, 12], [32, 12], cls, dash ? ` stroke-dasharray="${dash}"` : ''));
    const corner = (glide, dbl = false) => svg('<path d="M 6 2 L 6 20 L 24 20" class="sy-corner' + (glide ? '' : ' mirror') + '"/>' +
      (glide ? line([6, 20], [23, 20], 'sy-corner-arrow') + '<polygon points="30,20 23,16.5 23,23.5" class="sy-head"/>' : '') +
      (dbl ? line([6, 20], [6, 8], 'sy-corner-arrow') + '<polygon points="6,1 2.5,8 9.5,8" class="sy-head"/>' : ''));
    const list = [
      ['inv', () => svg('<circle cx="17" cy="12" r="3.8" class="sy-inv"/>'), 'Inversion centre'],
      ['lens2', () => svg(lens(17, 12, [0, -1], false)), '2-fold axis'],
      ['lens21', () => svg(lens(17, 12, [0, -1], true)), '2₁ screw axis'],
      ['arrow2', () => svg(axisArrow([-12, 12], [1, 0], false, '', 14)), '2-fold axis in the drawing plane'],
      ['arrow21', () => svg(axisArrow([-12, 12], [1, 0], true, '', 14)), '2₁ axis in the drawing plane'],
      ['plane-m', () => pl('', 'sy-plane mirror'), 'Mirror plane'],
      ['plane-dash', () => pl(DASH.dash), 'Glide plane, shift in the drawing plane'],
      ['plane-dot', () => pl(DASH.dot), 'Glide plane, shift along the view'],
      ['plane-n', () => pl(DASH.n), '<i>n</i>-glide plane'],
      ['plane-e', () => pl(DASH.e), '<i>e</i>-glide plane'],
      ['plane-d', () => pl(DASH.d), '<i>d</i>-glide plane'],
      ['corner-m', () => corner(false), 'Mirror plane parallel to the drawing'],
      ['corner-g', () => corner(true), 'Glide plane parallel to the drawing (arrow = shift)'],
      ['corner-e', () => corner(true, true), '<i>e</i>-glide plane parallel to the drawing (two shifts)'],
    ];
    if (used.has('p-mode')) {
      // Patterson: always the same entries for projection or section (unused ones pale),
      // so the legend keeps its height while atom A or a peak is dragged
      const ps = '<svg viewBox="0 0 34 24" width="34" height="24" aria-hidden="true">';
      const sec = used.has('p-sec');
      const par = [...used].filter((k) => k.startsWith('p-par=')).map((k) => { const [, ax, val] = k.split('='); return `<i>${ax}</i> = ${val}`; });
      const ring = (cls) => ps + `<g class="pk" style="--c:var(--op-2)"><circle class="pk-ring${cls}" cx="17" cy="12" r="9"/><circle cx="17" cy="12" r="5"/></g></svg>`;
      const all = [
        [true, ps + '<g class="pk pk-origin" style="--c:var(--text)"><circle cx="17" cy="12" r="8"/></g></svg>', 'Origin or centring peak'],
        [true, ps + '<g class="pk" style="--c:var(--op-2)"><circle cx="11" cy="12" r="4"/></g><g class="pk" style="--c:var(--op-2)"><circle cx="25" cy="12" r="7"/></g></svg>', 'Peak of Harker family <i>k</i><sup>H</sup> (colour of operation <i>k</i>, area = weight)'],
        ...(sec ? [
          [used.has('p-near'), ps + '<g class="pk" style="--c:var(--op-2);opacity:0.35"><circle cx="17" cy="12" r="7"/></g></svg>', 'Peak in a neighbouring layer (paler = farther; tap to go there)'],
          [used.has('p-sec-plane'), ps + '<rect class="cell-fill sec-harker" x="3" y="4" width="28" height="16" rx="2"/></svg>', 'This layer is a Harker plane'],
        ] : []),
        [used.has('p-plane'), ps + '<line class="hs-plane" x1="2" y1="12" x2="32" y2="12"/></svg>', 'Harker plane'],
        ...(sec ? [] : [[used.has('p-ring-plane'), ring(''), `Peak on a Harker plane${par.length ? ` (${par.join(', ')} lies in the drawing plane)` : ''}`]]),
        [used.has('p-line'), ps + '<line class="hs-line" x1="2" y1="12" x2="32" y2="12"/></svg>', 'Harker line (a ring where it runs along the view)'],
        ...(sec ? [] : [[used.has('p-ring-line'), ring(' line'), 'Peak on a Harker line']]),
        [used.has('p-atom'), ps + '<g class="atom p-atom" style="--c:var(--text)"><circle class="body" cx="17" cy="12" r="8"/><text class="atom-no small" x="17" y="15">A</text></g></svg>', 'Atom A (drag it to move the peaks)'],
      ];
      // symmetry elements of the Patterson group, when switched on
      if (used.has('p-els')) list.forEach(([k, draw, t]) => { if (used.has(k)) all.push([true, draw(), t]); });
      return all.map(([on, g, t]) => `<span class="lg-item${on ? '' : ' lg-off'}">${g}<span>${t}</span></span>`).join('');
    }
    list.forEach(([k, draw, t]) => { if (used.has(k)) items.push([draw(), t]); });
    items.push([svg('<circle cx="17" cy="12" r="7" class="lg-atom"/>'), 'Atom image (number = operation)']);
    items.push([`<svg viewBox="0 0 34 24" width="34" height="24" aria-hidden="true"><g class="atom" style="--c:var(--muted)">` +
      `<circle class="body" cx="16" cy="12" r="10"/><text class="atom-no" x="14.5" y="15.5">3</text>${comma(20.5, 8.8, 0.5, 'atom-comma-in')}</g></svg>`,
      'Raised comma: made by <span class="bar">1</span>, <i>m</i> or a glide (mirror image)']);
    return items.map(([g, t]) => `<span class="lg-item">${g}<span>${t}</span></span>`).join('');
  }

  SGX.diagram = { render, frame, legendHTML, PLANE_AXES, section, harkerLayers, fmtDepth };
})(typeof window !== 'undefined' ? window : globalThis);
