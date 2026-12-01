/*
 * print.js — builds a compact two-page reference sheet for the current
 * group/setting. Shown as an on-screen preview first; the browser's print
 * dialog then prints only the sheet (see css/print.css).
 */
(function (root) {
  'use strict';
  const SGX = (root.SGX = root.SGX || {});
  const M = SGX.math;
  const F = SGX.fmt;

  // Atom 1 on the sheet always sits at this general position, so the printed
  // projections never show an atom that was moved onto a special site.
  const START_ATOM = [0.18, 0.12, 0.31];

  function sheetHTML(st, { includeAtom, includeHarker = true }) {
    const g = st.group;
    const info = g.info;
    const set = g.setting;
    const colours = st.colours;

    const order = info.system === 'orthorhombic' ? [2, 0, 1] : [1, 2, 0];
    const views = order.map((v) => {
      const r = SGX.diagram.render({
        group: g, view: v, beta: st.beta, atom: includeAtom ? START_ATOM : null,
        showElements: true, selOp: null, colours, symbolicHeights: st.symbolicHeights, neighbours: true,
      });
      return `<figure><svg class="diagram print-diagram" viewBox="${r.viewBox}">${r.svg}</svg>
        <figcaption>Projection along ${'abc'[v]}</figcaption></figure>`;
    }).join('');

    // symmetry operations, one block per centring set as in the tables
    const centred = g.centringVectors.length > 1;
    const ops = g.centringVectors.map((cv, ci) =>
      (centred ? `<tr class="set-row"><td colspan="3">For (${cv.map((x) => M.fmtFrac(x)).join(',')})+ set</td></tr>` : '') +
      g.ops.map((op0, i) => {
        const op = ci === 0 ? op0 : g.allOps.find((e) => e.oi === i && e.ci === ci).op;
        const d = ci === 0 ? g.descr[i] : SGX.geometry.describe(op);
        return `<tr><td class="n"><span class="op-badge" style="--c:${colours[i]}">${i + 1}</span></td>
          <td>${SGX.panels.opSymbolHTML(d)}</td>
          <td class="trip">${F.fmtTriplet(op)}</td></tr>`;
      }).join('')).join('');

    const wy = [...g.wyckoff].reverse().map((w) => {
      const sc = st.special[w.letter];
      return `<tr><td class="wy">${w.mult}${w.letter}</td><td>${F.pgHTML(w.site)}</td>
        <td class="trip">${w.coords.map((c) => F.fmtTriplet(c.map)).join('<span class="sep"></span>')}</td>
        <td>${w.dof === 3 ? '' : sc.none ? 'none' : SGX.panels.condLine(sc.text)}</td></tr>`;
    }).join('');

    const gen = st.general.length ? st.general.map((r) =>
      `<tr><td>${F.hklHTML(r.cls)}</td><td>${F.condHTML(r.text)}</td><td>${SGX.panels.causeChips(r).map((s) => `${F.causeIcon(s.type, 12)} ${s.type === 'centring' ? `<i>${g.setting.centring}</i>` : s.symbol}`).join(' ')}${r.impliedBy ? ` (from ${F.hklHTML(r.impliedBy)})` : ''}</td></tr>`).join('')
      : '<tr><td colspan="3">none</td></tr>';

    const layers = [[1, 0], [2, 0], [0, 0]].map(([fixed, value]) => {
      const r = SGX.reciprocal.grid({ group: g, fixed, value, range: 5, positions: null, compact: true });
      const lbl = [0, 1, 2].map((i) => (i === fixed ? '0' : 'hkl'[i])).join('');
      return `<figure><svg class="rl print-rl" viewBox="${r.viewBox}">${r.svg}</svg><figcaption>${F.hklHTML(lbl)} layer</figcaption></figure>`;
    }).join('');

    // Harker vectors (from image k to atom 1), as in the Patterson tab
    const h = g.harker();
    const ps = g.pattersonSymbol();
    const pSym = F.symbolHTML(ps.symbol, info.system) + (ps.alt ? ` (${F.symbolHTML(ps.alt, info.system)})` : '');
    // origin and centring peaks first, then one entry per Harker family
    const harker = `<div class="sh-hv">${[[0, 0, 0], ...h.centring].map((c, i) => `<div class="hv-item">
          <span class="hv-n">${i === 0 ? `<span class="op-badge" style="--c:${colours[0]}">1</span>` : '<i class="hv-t">t</i>'}</span>
          <span class="trip">${c.map((x) => M.fmtFrac(x)).join('<span class="comma">,</span>')}</span>
          <span class="hv-s">${i === 0 ? 'origin' : 'centring'}</span>
          <span class="hv-pw">1 × ${h.N}</span></div>`).join('')}${h.families.map((f) => `<div class="hv-item">
          <span class="hv-n">${f.ops.map((k) => `<span class="op-badge h-badge" style="--c:${colours[k]}">${k + 1}<sup>H</sup></span>`).join('')}</span>
          <span class="trip">${F.fmtTriplet(f.map)}</span>
          <span class="hv-s">${SGX.panels.sectionHTML(f)}</span>
          <span class="hv-pw">${f.peaks} × ${f.weight}</span></div>`).join('')}</div>`;

    const hvSection = includeHarker ? `
      <section class="sh-harker">
        <h2>Harker vectors <span class="h2-note">(Patterson ${pSym}; ${h.N}² = ${h.N * h.N} vectors; vector <b>x</b> − W<sub><i>k</i></sub><b>x</b>, where it lies, copies × weight)</span></h2>
        ${harker}
      </section>` : '';

    const centrings = g.centringVectors.length > 1
      ? `<p class="small">Centring: ${g.centringVectors.map((c) => '(' + c.map((x) => M.fmtFrac(x)).join(',') + ')+').join(' ')}</p>` : '';

    return `
    <article class="sheet paper">
      <header class="sh-head">
        <div class="sh-no">${info.number}</div>
        <div class="sh-sym">${F.symbolHTML(set.symbol, info.system)}</div>
        <div class="sh-meta">
          <div>Full symbol ${F.symbolHTML(set.full, info.system)} · ${F.esc(set.note)}</div>
          <div>${cap(info.system)} · point group ${F.pgHTML(info.pointGroup)} · ${g.centrosymmetric ? 'centrosymmetric' : 'non-centrosymmetric'} · ${g.order} general positions</div>
        </div>
      </header>
      <section class="sh-figs">${views}</section>
      <p class="small">Origin bottom left.${includeAtom ? ' Atom 1 at x, y, z = 0.18, 0.12, 0.31 (general position).' : ''} Numbers on atoms refer to the operations; heights give the coordinate along the viewing direction; a raised comma next to the number marks mirror-image copies.</p>
      <section class="sh-cols">
        <div>
          <h2>Symmetry operations</h2>
          <table class="sh-table">
            <thead><tr><th></th><th>Element</th><th>General position</th></tr></thead>
            <tbody>${ops}</tbody></table>
          ${centrings}
          <h2>Reflection conditions</h2>
          <table class="sh-table">${gen}</table>
        </div>
        <div>
          <h2>Wyckoff positions</h2>
          <table class="sh-table wy-table">
            <thead><tr><th>Pos.</th><th>Site</th><th>Coordinates</th><th>Extra conditions</th></tr></thead>
            <tbody>${wy}</tbody></table>
          <h2>Reciprocal layers</h2>
          <div class="sh-layers">${layers}</div>
          <p class="small">${F.causeIcon('centring', 12)} centring ${F.causeIcon('screw', 12)} screw axis ${F.causeIcon('glide', 12)} glide plane — systematically absent.</p>
        </div>
      </section>
      ${hvSection}
      <footer class="sh-foot">Space Group Explorer · computed from the generators ${set.generators.map((x) => `(${F.esc(x)})`).join(', ')}</footer>
    </article>`;
  }

  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  /**
   * Puts the Harker block where it costs the least height: full width below
   * both columns, or at the end of either column (then one entry per line).
   * Needs the sheet in the DOM and visible; the width on screen equals the
   * printable width (210 mm minus the page margins).
   */
  function fitSheet(root) {
    const sheet = root.querySelector('.sheet');
    const hv = sheet && sheet.querySelector('.sh-harker');
    if (!hv) return;
    const foot = sheet.querySelector('.sh-foot');
    const cols = [...sheet.querySelectorAll('.sh-cols > div')];
    const height = () => foot.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top;
    const place = (where) => {
      hv.classList.toggle('in-col', where !== 'below');
      if (where === 'below') foot.before(hv); else cols[where].appendChild(hv);
    };
    let best = null;
    ['below', ...cols.map((_, i) => i)].forEach((where) => {
      place(where);
      const h = height();
      if (!best || h < best.h - 0.5) best = { where, h };
    });
    place(best.where);
  }

  SGX.print = { START_ATOM, sheetHTML, fitSheet };
})(typeof window !== 'undefined' ? window : globalThis);
