/*
 * panels.js — HTML for the three information tabs. Pure functions of the
 * app state; event handling lives in main.js (delegated by data-* attributes).
 */
(function (root) {
  'use strict';
  const SGX = (root.SGX = root.SGX || {});
  const M = SGX.math;
  const F = SGX.fmt;
  const G = SGX.geometry;


  const swatch = (colour, n) => `<span class="op-badge" style="--c:${colour}">${n}</span>`;
  // Harker vector family k (vectors x − W_k x): same colour as operation k, square badge with a raised H
  const hswatch = (colour, n) => `<span class="op-badge h-badge" style="--c:${colour}">${n}<sup>H</sup></span>`;

  /** Readable name of an operation's geometric element. */
  function elementName(d) {
    switch (d.kind) {
      case 'identity': return 'Identity';
      case 'translation': return 'Centring translation';
      case 'inversion': return 'Inversion centre';
      case 'rotation': return `${d.n}-fold rotation axis`;
      case 'screw': return `${d.symbol} screw axis`;
      case 'mirror': return 'Mirror plane';
      case 'glide': return `<i>${d.glide}</i>-glide plane`;
      default: return d.symbol;
    }
  }

  function whereText(d) {
    if (!d.location) return '';
    const loc = G.locationText(d.location);
    if (d.kind === 'inversion') return `at ${loc}`;
    if (d.kind === 'mirror' || d.kind === 'glide') return `at ${loc}, ⊥ ${G.AXIS_NAME(d.dir)}`;
    return `along ${loc}, ∥ ${G.AXIS_NAME(d.dir)}`;
  }

  // π set in a serif face: in the UI font it is easily read as "n"
  const PI = '<span class="pi">π</span>';
  /** "0kl: l = 2n; hkl: …" with italic indices. */
  const condLine = (s) => s.split('; ').map((part) => {
    const i = part.indexOf(': ');
    return i < 0 ? F.condHTML(part) : `${F.hklHTML(part.slice(0, i))}: ${F.condHTML(part.slice(i + 2))}`;
  }).join('; ');
  const vecText = (w) => '(' + w.map((x) => M.fmtFrac(x)).join(', ') + ')';

  // ----------------------------------------------------------- Operations

  /** Plain description with coordinates, axes and glide letters in italics. */
  const sentenceHTML = (d) => F.italVars(F.esc(G.sentence(d)))
    .replace(/(∥|⊥) ([abc])\b/g, '$1 <i>$2</i>')
    .replace(/^([abcnde]) glide/, '<i>$1</i> glide');

  /**
   * Symbol of an operation in the usual notation: symbol, glide or screw
   * vector where needed, location — e.g. "2(0,½,0) ¼,y,¼", "n(½,0,½) x,¼,z",
   * "c x,¼,z", "1̄ 0,0,0", "t(½,½,0)".
   */
  function opSymbolHTML(d) {
    // screw and glide parts are written with components in [0, 1), as in the tables: d(¼,0,¾)
    const v = (w) => '(' + w.map((x) => M.fmtFrac(M.mod1(x))).join(',') + ')';
    const loc = d.location ? G.locationText(d.location).replace(/([xyz])/g, '<i>$1</i>') : '';
    switch (d.kind) {
      case 'identity': return '1';
      case 'translation': return `<i>t</i>${v(d.intrinsic)}`;
      case 'inversion': return `<span class="bar">1</span> ${loc}`;
      case 'rotation': return `${d.n} ${loc}`;
      case 'screw': return `${d.n}${v(d.intrinsic)} ${loc}`;
      case 'mirror': return `<i>m</i> ${loc}`;
      case 'glide': return 'abc'.includes(d.glide) ? `<i>${d.glide}</i> ${loc}` : `<i>${d.glide}</i>${v(d.intrinsic)} ${loc}`;
      default: return F.esc(d.symbol + ' ' + G.locationText(d.location));
    }
  }

  const isSelected = (st, oi, ci) => st.selOp === oi && (st.selCi == null || st.selCi === ci);

  function opsHTML(st) {
    const g = st.group;
    const col = st.colours;
    const centred = g.centringVectors.length > 1;
    const sets = centred && st.opSet !== 'all' ? [st.opSet] : g.centringVectors.map((_, ci) => ci);

    // one block per centring set, numbered (1)…(n) in every set
    const blocks = sets.map((ci) => {
      const cv = g.centringVectors[ci];
      const cards = g.ops.map((op0, i) => {
        const op = ci === 0 ? op0 : g.allOps.find((e) => e.oi === i && e.ci === ci).op;
        const d = ci === 0 ? g.descr[i] : G.describe(op);
        const key = `${i}|${ci}`;
        const open = st.openOps.has(key);
        const sel = st.selOp === i && st.selCi === ci;
        const matrix = open ? `<div class="matrix" aria-label="Augmented matrix">${op.toMatrixRows().map((r, ri) =>
          r.map((v, cj) => `<span class="${cj === 3 ? 'm-t' : ''}${ri === 3 ? ' m-last' : ''}">${v}</span>`).join('')).join('')}</div>
          <p class="op-sentence">${sentenceHTML(d)}</p>` : '';
        return `<article class="op-card${sel ? ' is-sel' : ''}" style="--c:${col[i]}">
          <button class="op-main" data-act="sel-op" data-i="${i}" data-ci="${ci}" aria-pressed="${sel}">
            ${swatch(col[i], i + 1)}
            <span class="op-sym">${opSymbolHTML(d)}</span>
            <span class="op-trip">${F.fmtTriplet(op)}</span>
            <span class="op-elem">${elementName(d)}</span>
          </button>
          <button class="op-more" data-act="toggle-op" data-key="${key}" aria-expanded="${open}" aria-label="Show matrix">${open ? 'Hide matrix' : 'Matrix'}</button>
          ${matrix}
        </article>`;
      }).join('');
      const title = `For (${cv.map((x) => M.fmtFrac(x)).join(',')})+ set`;
      // the (0,0,0)+ set is always shown; the other sets fold away in the "All sets" view
      const foldable = centred && ci > 0 && sets.length > 1;
      if (!foldable) return `${centred ? `<h4 class="set-head">${title}</h4>` : ''}<div class="op-list">${cards}</div>`;
      const open = st.openSets.has(ci);
      return `<h4 class="set-head"><button class="set-toggle" data-act="toggle-set" data-ci="${ci}" aria-expanded="${open}">
          <svg class="set-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2.5 7.5 6 4 9.5"/></svg>${title}</button></h4>
        ${open ? `<div class="op-list">${cards}</div>` : ''}`;
    }).join('');

    const setSeg = centred ? `<div class="seg set-seg">${['all', ...g.centringVectors.map((_, ci) => ci)].map((k) =>
      `<button data-act="op-set" data-set="${k}" aria-pressed="${String(st.opSet) === String(k)}">${k === 'all' ? 'All sets'
        : '(' + g.centringVectors[k].map((x) => M.fmtFrac(x)).join(',') + ')+'}</button>`).join('')}</div>` : '';
    const cards = setSeg + blocks;

    const centring = centred
      ? `<p class="note">Each set is the list above combined with the centring translation in its heading; the numbers (1)…(${g.ops.length}) are the same in every set.</p>` : '';

    // group table: row ∘ column
    const n = g.ops.length;
    const idx = (op) => g.ops.findIndex((o) => g._sameCoset(o, op));
    let table = `<table class="cayley"><thead><tr><th class="corner">∘</th>${g.ops.map((_, j) => `<th>${swatch(col[j], j + 1)}</th>`).join('')}</tr></thead><tbody>`;
    for (let i = 0; i < n; i++) {
      table += `<tr><th>${swatch(col[i], i + 1)}</th>` + g.ops.map((_, j) => {
        const k = idx(g.ops[i].compose(g.ops[j]));
        return `<td>${swatch(col[k], k + 1)}</td>`;
      }).join('') + '</tr>';
    }
    table += '</tbody></table>';

    return `
      <p class="lead">Tap an operation to see its symmetry element and where it sends atom 1.</p>
      ${cards}
      ${centring}
      <details class="block">
        <summary>Combining operations</summary>
        <p class="note">Applying the column operation first and the row operation second gives the operation in the cell (modulo lattice translations${centred ? ' and centring' : ''}).</p>
        ${table}
      </details>
      <details class="block">
        <summary>SHELX instructions</summary>
        <p class="note">LATT and SYMM lines for an .ins file in this setting.</p>
        <pre class="code" id="shelx-cards">${F.esc(g.shelxCards())}</pre>
        <button class="btn small" data-act="copy-shelx">Copy</button>
      </details>`;
  }

  // ------------------------------------------------------------ Positions

  function positionsHTML(st) {
    const g = st.group;
    const col = st.colours;
    const p = st.atom;
    const loc = g.locate(p);
    const mult = g.multiplicity(p);
    const site = g.siteSymbol(p);
    const orbit = g.orbit(p);

    const coordInputs = [0, 1, 2].map((i) => `
      <label class="coord">
        <span>${'xyz'[i]}</span>
        <input type="number" inputmode="decimal" step="0.01" data-act="coord" data-i="${i}" value="${(+p[i].toFixed(4))}">
        <input type="range" min="0" max="1" step="0.005" list="quarters" data-act="coord" data-i="${i}" value="${M.mod1(p[i])}">
      </label>`).join('');

    const issues = st.wyIssues;
    const check = issues.length
      ? `<p class="check bad">The Wyckoff table disagrees with the computed positions: ${issues.map(F.esc).join('; ')}</p>`
      : `<p class="check ok">Letters and multiplicities agree with the special positions computed from the operations.</p>`;

    // The coordinate inputs are rendered once; only #pos-live and #pos-wy are
    // refreshed while the atom moves, so a slider is never replaced mid-drag.
    void loc; void mult; void site; void orbit;
    return `
      <section class="block atom-card">
        <h3>Atom 1</h3>
        <div class="coords">${coordInputs}</div>
        <div id="pos-live">${positionsLiveHTML(st)}</div>
      </section>
      <section class="block">
        <h3>Wyckoff positions</h3>
        <p class="note">Tap a position to put atom 1 there. Tapping the general position brings back the last general position you used.</p>
        ${g.centringVectors.length > 1 ? `<p class="note">Coordinates ${g.centringVectors.map((c) => '(' + c.map((x) => M.fmtFrac(x)).join(',') + ')+').join(' ')} — add each centring vector to every listed position.</p>` : ''}
        <div class="wy-list" id="pos-wy">${wyckoffRowsHTML(st)}</div>
        ${check}
      </section>`;
  }

  /** Site status and the list of equivalent positions for the current atom. */
  function positionsLiveHTML(st) {
    const g = st.group;
    const col = st.colours;
    const p = st.atom;
    const loc = g.locate(p);
    const mult = g.multiplicity(p);
    const site = g.siteSymbol(p);
    const orbit = g.orbit(p);
    const status = loc
      ? `<div class="site-line"><span class="wy-big">${loc.wyckoff.mult}${loc.wyckoff.letter}</span>
          <span>${loc.wyckoff.dof === 3 ? 'General position' : 'Special position'} · multiplicity ${mult} · site symmetry <b>${F.pgHTML(site)}</b></span></div>`
      : '';
    // two columns: the operation applied as written (may leave the cell) and
    // the same point moved back into the cell, i.e. each coordinate mod 1
    const xyz = (v) => v.map((x) => F.fmtNum(Math.abs(x) < 5e-7 ? 0 : x)).join('<span class="comma">,</span> ');
    // centred groups: one block per centring set, each headed by its translation
    const centred = g.centringVectors.length > 1;
    let lastCi = null;
    const eq = orbit.map((o) => {
      let setHead = '';
      // the (0,0,0)+ set is always shown; the sets made with a centring translation fold away (closed by default)
      const folded = centred && o.ci > 0 && !st.openPosSets.has(o.ci);
      if (centred && o.ci !== lastCi) {
        const cv = g.centringVectors[o.ci].map((x) => M.fmtFrac(x)).join(',');
        const n = orbit.filter((q) => q.ci === o.ci).length;
        setHead = o.ci === 0
          ? `<li class="eq-set"><span>(${cv})+</span><span>the operations as listed</span></li>`
          : `<li class="eq-set"><button class="set-toggle" data-act="toggle-pos-set" data-ci="${o.ci}" aria-expanded="${!folded}">
              <svg class="set-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2.5 7.5 6 4 9.5"/></svg>(${cv})+</button>
              <span>operations followed by the centring translation <i>t</i>(${cv})${folded ? ` · ${n} position${n > 1 ? 's' : ''}` : ''}</span></li>`;
        lastCi = o.ci;
      }
      if (folded) return setHead;
      const ops = [o.oi, ...o.also.map((a) => a.oi)];
      const entry = g.allOps.find((e) => e.oi === o.oi && e.ci === o.ci);
      const raw = entry.op.apply(p);
      const moved = raw.some((x, i) => Math.abs(x - o.pos[i]) > 1e-6);
      const keys = [[o.oi, o.ci], ...o.also.map((a) => [a.oi, a.ci])];
      return `${setHead}<li class="${keys.some(([oi, ci]) => isSelected(st, oi, ci)) ? 'is-sel' : ''}">
        <span class="eq-ops">${ops.map((k) => swatch(col[k], k + 1)).join('')}</span>
        <span class="eq-xyz">${xyz(raw)}</span>
        <span class="eq-xyz${moved ? '' : ' same'}">${xyz(o.pos)}</span></li>`;
    }).join('');
    const head = `<li class="eq-head"><span></span><span>From the operation</span><span>In the cell (mod 1)</span></li>`;
    const merged = orbit.some((o) => o.also.length)
      ? `<p class="note">On this site several operations produce the same point, so only ${orbit.length} distinct atoms remain.</p>` : '';
    return `${status}<ol class="eq-list">${head}${eq}</ol>${merged}`;
  }

  /** Wyckoff position buttons; the one holding the atom is marked. */
  function wyckoffRowsHTML(st) {
    const g = st.group;
    const loc = g.locate(st.atom);
    return [...g.wyckoff].reverse().map((w) => {
      const sc = st.special[w.letter];
      const here = loc && loc.wyckoff === w;
      return `<button class="wy-row${here ? ' is-here' : ''}" data-act="place" data-letter="${w.letter}" aria-pressed="${!!here}">
        <span class="wy-big">${w.mult}${w.letter}</span>
        <span class="wy-site">${F.pgHTML(w.site)}</span>
        <span class="wy-coords">${w.coords.map((c) => `<span class="trip">${F.fmtTriplet(c.map)}</span>`).join('')}</span>
        <span class="wy-cond">${sc.none ? 'no extra reflection conditions' : `extra: ${condLine(sc.text)}`}</span>
      </button>`;
    }).join('');
  }

  // ---------------------------------------------------------- Reflections

  /** Distinct causes of a class's conditions (several centring vectors show as one chip). */
  function causeChips(r) {
    const out = [];
    r.conds.forEach((c) => c.sources.forEach((s) => {
      const key = s.type === 'centring' ? 'centring' : s.type + '|' + s.symbol;
      if (!out.some((o) => o.key === key)) out.push({ ...s, key });
    }));
    return out;
  }

  function conditionsHTML(st) {
    const g = st.group;
    const gen = st.general;
    const rows = gen.length ? gen.map((r) => `
      <li class="${r.impliedBy ? 'implied' : ''}">
        <span class="cls">${F.hklHTML(r.cls)}</span>
        <span class="cond">${F.condHTML(r.text)}</span>
        <span class="why">${causeChips(r, g).map((s) =>
          `<span class="why-chip">${F.causeIcon(s.type)}${s.type === 'centring' ? `<i>${g.setting.centring}</i> centring` : s.symbol}</span>`).join('')}
          ${r.impliedBy ? `<span class="follows">follows from ${F.hklHTML(r.impliedBy)}</span>` : ''}</span>
      </li>`).join('') : '<li class="none">No general conditions — every reflection can occur.</li>';

    // special positions, grouped when the text is identical
    const groups = [];
    [...g.wyckoff].filter((w) => w.dof < 3).forEach((w) => {
      const sc = st.special[w.letter];
      const gi = groups.find((x) => x.text === sc.text);
      if (gi) gi.ws.push(w); else groups.push({ text: sc.text, none: sc.none, ws: [w] });
    });
    const here = g.locate(st.atom);
    const spec = groups.map((gr) => `
      <li class="${here && gr.ws.includes(here.wyckoff) ? 'is-here' : ''}" data-letters="${gr.ws.map((w) => w.letter).join(' ')}">
        <span class="cls">${gr.ws.map((w) => `${w.mult}${w.letter}`).join(', ')}</span>
        <span class="cond">${gr.none ? 'no extra conditions' : condLine(gr.text)}</span>
      </li>`).join('');

    return `
      <section class="block">
        <h3>Reflection conditions</h3>
        <p class="note">Reflections violating a condition are absent for every structure in this group.</p>
        <ul class="cond-list">${rows}</ul>
        <h4>Only for atoms on special positions</h4>
        <ul class="cond-list special">${spec}</ul>
      </section>`;
  }

  function reflectionsHTML(st) {
    const r = st.refl;
    const IDXN = ['h', 'k', 'l'];
    const layerBtns = [1, 2, 0].map((f) => {
      const lbl = [0, 1, 2].map((i) => (i === f ? 'n' : IDXN[i])).join('');
      return `<button data-act="layer" data-fixed="${f}" aria-pressed="${r.fixed === f}">${F.hklHTML(lbl)}</button>`;
    }).join('');
    return `
      ${conditionsHTML(st)}
      <section class="block refl-layer">
        <h3>Reciprocal lattice layer</h3>
        <div class="layer-bar">
          <div class="seg">${layerBtns}</div>
          <label class="layer-n">n = <button class="step" data-act="layer-n" data-d="-1" aria-label="Previous layer">−</button>
            <output>${r.value}</output>
            <button class="step" data-act="layer-n" data-d="1" aria-label="Next layer">+</button></label>
          <label class="chk" title="Spot size from the structure factor of atom 1 and its images"><input type="checkbox" role="switch" data-act="sizes" ${r.sizes ? 'checked' : ''}> Spots from atom 1</label>
        </div>
      </section>
      <div class="refl-split">
      <section class="block refl-grid">
        <div class="rl-wrap"><svg id="rl-grid" class="rl" role="img" aria-label="Reflections in the selected layer"></svg></div>
        <div class="rl-legend">
          <span>${F.causeIcon('centring')} centring</span>
          <span>${F.causeIcon('screw')} screw axis</span>
          <span>${F.causeIcon('glide')} glide plane</span>
          <span><svg width="14" height="14" viewBox="0 0 14 14" class="cause-icon"><circle cx="7" cy="7" r="4.5" class="lg-zero"/></svg> zero for this atom only</span>
          <span class="muted">Index grid, not to scale.</span>
        </div>
      </section>
      <section class="block refl-detail" id="refl-detail">${reflectionDetailHTML(st)}</section>
      </div>`;
  }

  function reflectionDetailHTML(st) {
    const h = st.refl.sel;
    if (!h) return '<h3>Reflection</h3><p class="note">Tap a reflection in the layer to see why it is present or absent, with its phasor (Argand) diagram.</p>';
    const g = st.group;
    const causes = g.absenceCauses(h);
    const orbit = g.orbit(st.atom);
    const ph = SGX.reciprocal.phasor(h, orbit, st.colours);
    const hText = `<span class="hkl-big">${h.map((v) => (v < 0 ? `<span class="bar">${-v}</span>` : v)).join(' ')}</span>`;
    let verdict;
    if (causes.length) {
      const centred = g.centringVectors.length > 1;
      const setText = (ci) => '(' + g.centringVectors[ci].map((x) => M.fmtFrac(x)).join(',') + ')+';
      const items = causes.map((c) => {
        const d = c.d;
        const phase = M.fmtFrac(M.mod1(M.dot(h, d.op.t)));
        const what = c.type === 'centring'
          ? `<i>${g.setting.centring}</i> centring ${opSymbolHTML(d)}`
          : `${elementName(d)} ${opSymbolHTML(d)}, operation (${c.oi + 1})${centred ? ` of the ${setText(c.ci)} set` : ''}`;
        return `<li>${F.causeIcon(c.type)} ${what} — phase 2${PI}·${phase}</li>`;
      }).join('');
      verdict = `<p><b>Systematically absent.</b> ${causes.length > 1 ? 'Each of these operations' : 'This operation'} leaves the indices unchanged but adds a phase of ${PI} (half a turn), so the contributions cancel in pairs:</p>
        <ul class="cause-list">${items}</ul>`;
    } else if (ph.amp < 1e-6) {
      verdict = `<p><b>Zero for this atom, but not systematic.</b> With atom 1 at its current site the arrows cancel; move it to a general position and the reflection returns.</p>`;
    } else {
      verdict = `<p><b>Allowed.</b> |F| = ${ph.amp.toFixed(2)} of a possible ${orbit.length} for one atom per image.</p>`;
    }
    return `
      <h3>Reflection ${hText}</h3>
      <div class="phasor-row">
        <svg class="phasor" viewBox="${ph.viewBox}" role="img" aria-label="Phasor sum">${ph.svg}</svg>
        <div class="phasor-text">
          ${verdict}
          <p class="formula">F(<i>hkl</i>) = Σ<sub>j</sub> exp[2${PI}<i>i</i>(<i>hx<sub>j</sub></i> + <i>ky<sub>j</sub></i> + <i>lz<sub>j</sub></i>)]</p>
          <p class="note">Each coloured arrow is one atom image (unit length, angle 2${PI}<b>h</b>·<b>r</b>), the thick arrow is their sum. Drag the atom and watch it change.</p>
          <ul class="ph-list">${orbit.map((o) => `<li>${swatch(st.colours[o.oi], o.oi + 1)} φ = ${(((M.dot(h, o.pos) % 1) + 1) % 1 * 360).toFixed(0)}°</li>`).join('')}</ul>
        </div>
      </div>`;
  }

  // ------------------------------------------------------------- Patterson

  const UVW = ['u', 'v', 'w'];

  /** Where a Harker family lies: "plane v = ½", "line 0, v, ½" or "general". */
  function sectionHTML(f) {
    const t = f.map.t;
    if (f.kind === 'plane') { const i = f.fixed[0]; return `plane <i>${UVW[i]}</i> = ${M.fmtFrac(t[i])}`; }
    if (f.kind === 'line') return `line ${[0, 1, 2].map((i) => (f.fixed.includes(i) ? M.fmtFrac(t[i]) : `<i>${UVW[i]}</i>`)).join(', ')}`;
    return 'general';
  }

  const vecHTML = (v) => v.map((x) => F.fmtNum(Math.abs(x) < 5e-7 ? 0 : x)).join('<span class="comma">,</span> ');

  function pattersonHTML(st) {
    const g = st.group;
    const h = g.harker();
    const ps = g.pattersonSymbol();
    const sym = F.symbolHTML(ps.symbol, g.system) + (ps.alt ? ` (${F.symbolHTML(ps.alt, g.system)})` : '');
    const planes = h.families.filter((f) => f.kind === 'plane');
    const lines = h.families.filter((f) => f.kind === 'line');
    const chips = (list) => list.map((f) => `<span class="sec-chip">${sectionHTML(f).replace(/^(plane|line) /, '')}</span>`).join('');
    const summary = planes.length || lines.length
      ? `<dl class="harker-sum">
          ${planes.length ? `<dt>Harker planes</dt><dd>${chips(planes)}</dd>` : ''}
          ${lines.length ? `<dt>Harker lines</dt><dd>${chips(lines)}</dd>` : ''}
        </dl>`
      : '<p class="note">No Harker planes or lines in this group: every vector between symmetry-related atoms is general.</p>';
    return `
      <section class="block">
        <h3>Patterson function</h3>
        <p class="note">The Patterson map has a peak at every vector between two atoms. Its symmetry is the Laue class with the lattice centring: ${sym}. Vectors between symmetry-related atoms (Harker vectors) collect on special planes and lines, from which the coordinates can be read back.</p>
        ${summary}
      </section>
      <section class="block peak-card" id="patt-peak">${peakCardHTML(st)}</section>
      <section class="block">
        <h3>Harker vectors</h3>
        <p class="note">Vector from image (<i>k</i>) to atom A, <b>u</b> = <b>x</b> − W<sub><i>k</i></sub><b>x</b>. All other pairs of images give copies of these under the Patterson symmetry. Peaks: copies in the cell × weight of each (number of atom pairs). On a special position the counts for atom A are shown after the arrow.</p>
        <ol class="hv-list" id="patt-live">${harkerRowsHTML(st)}</ol>
      </section>
      <section class="block">
        <h3>Vector table</h3>
        <p class="note">Every atom (position) minus every other${st.group.centringVectors.length > 1 ? ' (one centring set)' : ''}. Each cell is the Harker family <i>k</i><sup>H</sup> of the operation <i>k</i> that links the two atoms; O = origin. Mark: blue rectangle = lies on a Harker plane, green dot = on a Harker line. Tap a cell.</p>
        ${vectorTableHTML(st)}
        <p class="note vt-detail" id="vt-detail">${vectorDetailHTML(st)}</p>
      </section>`;
  }

  /**
   * Difference table r_i − r_j of the positions (one centring set). Rows: the
   * positions with number and triplet; columns: numbers only (same positions).
   */
  function vectorTableHTML(st) {
    const g = st.group, col = st.colours, T = g.vectorTable(), h = g.harker();
    const famOf = (k) => h.families.find((f) => f.ops.includes(k));
    const selFam = st.selOp != null && st.selOp > 0 ? famOf(st.selOp) : null;
    const cellSel = (k) => (st.selOp == null ? '' : (k === 0 ? st.selOp === 0 : selFam && selFam.ops.includes(k)) ? ' is-sel' : ' is-dim');
    const cur = st.vtCell || [];
    // heads: the atoms (positions), as neutral atom discs; colour in the table belongs to the Harker families
    const atom = (n) => `<span class="vt-atom">${n}</span>`;
    const head = `<tr><th></th>${g.ops.map((_, j) => `<th scope="col">${atom(j + 1)}</th>`).join('')}</tr>`;
    const rows = g.ops.map((op, i) => `<tr><th scope="row">${atom(i + 1)}<span class="vt-trip">${F.fmtTriplet(op)}</span></th>` +
      T[i].map((k, j) => {
        const f = k > 0 ? famOf(k) : null;
        const dot = f && f.kind !== 'general' ? `<span class="vt-dot ${f.kind}"></span>` : '';
        const on = cur[0] === i && cur[1] === j ? ' is-cur' : '';
        return `<td><button class="vt-cell${cellSel(k)}${on}${k === 0 ? ' vt-origin' : ''}" style="--c:${col[k]}" data-act="vt-cell" data-i="${i}" data-j="${j}" aria-label="atom ${i + 1} − atom ${j + 1}: ${k === 0 ? 'origin' : `Harker family ${k + 1}H`}">${k === 0 ? 'O' : `${k + 1}<sup>H</sup>`}${dot}</button></td>`;
      }).join('') + '</tr>').join('');
    return `<div class="vt-wrap"><table class="vt">${head}${rows}</table></div>`;
  }

  /** The tapped cell written out: symbolic vector and values for atom A. */
  function vectorDetailHTML(st) {
    const g = st.group;
    if (!st.vtCell || st.vtCell[0] >= g.ops.length || st.vtCell[1] >= g.ops.length) return 'Tap a cell to see its vector.';
    const [i, j] = st.vtCell;
    const a = g.ops[i], b = g.ops[j];
    const R = a.R.map((r, x) => r.map((v, y) => v - b.R[x][y]));
    const d = new SGX.SymOp(R, a.t.map((v, x) => M.mod1(v - b.t[x])));
    const k = g.vectorTable()[i][j];
    const f = k > 0 ? g.harker().families.find((ff) => ff.ops.includes(k)) : null;
    return `atom ${i + 1} − atom ${j + 1} = <span class="vt-vec">${F.fmtTriplet(d)}</span>` +
      ` · <i>u</i>, <i>v</i>, <i>w</i>: ${vecHTML(d.apply(st.atom).map(M.mod1))}` +
      ` · ${k === 0 ? 'origin' : `${hswatch(st.colours[k], k + 1)}${f && f.kind !== 'general' ? ` ${sectionHTML(f)}` : ''}`}`;
  }

  /**
   * The selected Harker peak with inputs for u, v, w (coordinates that are
   * fixed for this peak are disabled) and the atom position that follows.
   * Rebuilt only when the selection changes; values are updated in place.
   */
  function peakCardHTML(st) {
    const g = st.group;
    const hd = st.pkSel;
    if (!hd) {
      // same rows as with a peak, greyed out, so the tab does not jump when a peak is picked or let go
      const rows = [0, 1, 2].map((i) => `<label class="coord is-fixed">
        <span>${UVW[i]}</span>
        <input type="number" value="" placeholder="–" disabled>
        <input type="range" min="0" max="1" step="0.005" list="quarters" value="0" disabled>
      </label>`).join('');
      return `<h3>Selected peak <button class="pk-close" disabled aria-hidden="true" style="visibility:hidden">✕</button></h3>
        <div class="coords" data-key="">${rows}</div>
        <p class="note" id="patt-peak-atom">No peak selected. Tap a peak in the drawing, a row of the Harker list or a cell of the vector table.</p>`;
    }
    const f = g.harker().families[hd.fi];
    const q = g.peakAt(hd, st.atom);
    const inputs = [0, 1, 2].map((i) => {
      const fixed = g.peakFixed(hd, i);
      const dis = fixed ? ' disabled' : '';
      return `<label class="coord${fixed ? ' is-fixed' : ''}">
        <span>${UVW[i]}</span>
        <input type="number" inputmode="decimal" step="0.01" data-act="pcoord" data-i="${i}" value="${+q[i].toFixed(4)}"${dis}>
        <input type="range" min="0" max="1" step="0.005" list="quarters" data-act="pcoord" data-i="${i}" value="${q[i]}"${dis}>
      </label>`;
    }).join('');
    return `<h3>Selected peak ${hswatch(st.colours[hd.k], hd.k + 1)} <span class="pk-sec">${sectionHTML(f)}</span>
        <button class="pk-close" data-act="sel-peak" data-fi="-1" title="Let go of the peak">✕</button></h3>
      <div class="coords" data-key="${peakKey(hd)}">${inputs}</div>
      <p class="note" id="patt-peak-atom">${peakAtomHTML(st)}</p>`;
  }
  const peakKey = (hd) => `${hd.fi}:${hd.A.flat().join(',')}:${hd.b.map((x) => x.toFixed(4)).join(',')}`;
  const peakAtomHTML = (st) => `Atom A follows: <i>x</i>, <i>y</i>, <i>z</i> = ${vecHTML(st.atom.map(M.mod1))}. Greyed coordinates are fixed for this peak.`;

  /** Rows of the Harker list, including the values for the current atom (refreshed live). */
  function harkerRowsHTML(st) {
    const g = st.group;
    const h = g.harker();
    const col = st.colours;
    const p = st.atom;
    const loc = g.locate(p);
    const special = loc && loc.wyckoff.dof < 3;
    const m = g.orbit(p).length; // distinct atoms per cell
    const vals = h.families.map((f) => f.map.apply(p).map(M.mod1));

    // actual peaks for atom A: lattice peaks (origin, centring) and the rest,
    // each attributed to the lowest Harker family that reaches it
    const peaks = g.pattersonPeaks(p);
    const latticeW = [0, ...h.centring].map(() => 0);
    const famPeaks = h.families.map(() => []);
    peaks.forEach((pk) => {
      const lp = g.pattersonLatticePoint(pk.pos);
      if (lp >= 0) { latticeW[lp] += pk.weight; return; }
      const fi = h.families.findIndex((f) => f.ops.some((k) => pk.fams.has(k)));
      if (fi >= 0) famPeaks[fi].push(pk);
    });
    const counts = (list) => {
      // group by weight: [[n, w], ...]
      const byW = new Map();
      list.forEach((pk) => byW.set(pk.weight, (byW.get(pk.weight) || 0) + 1));
      return [...byW.entries()].map(([w, n]) => [n, w]);
    };
    const peaksCell = (gen, here) => (special && gen !== here
      ? `<span class="hv-gen" title="general position">${gen}</span> → <b>${here}</b>` : gen);

    const head = `<li class="hv-head"><span></span><span>Vector</span><span>Lies on</span><span>Peaks</span></li>`;
    const rows = h.families.map((f, fi) => {
      const v = vals[fi];
      const lp = g.pattersonLatticePoint(v);
      const own = counts(famPeaks[fi]);
      // on special positions vectors can fall onto the origin or onto each other
      let merge = '';
      if (lp === 0) merge = 'at the origin';
      else if (lp > 0) merge = 'on a centring peak';
      else if (!own.length) {
        const other = h.families.findIndex((o, oj) => oj < fi && famPeaks[oj].some((pk) => f.ops.some((k) => pk.fams.has(k))));
        merge = other >= 0 ? `same peak as (${h.families[other].oi + 1})` : '';
      }
      const here = own.length ? own.map(([n, w]) => `${n} × ${w}`).join(' + ') : '0';
      const d = g.descr[f.oi];
      const sel = st.pkSel ? st.pkSel.fi === fi : st.selOp === f.oi && (st.selCi == null || st.selCi === 0);
      return `<li class="${sel ? 'is-sel' : ''}${special && !own.length ? ' merged' : ''}">
        <button class="hv-op" data-act="sel-peak" data-fi="${fi}" aria-pressed="${sel}" title="Select this peak (drag it in the drawing or set u, v, w above)">${f.ops.map((k) => hswatch(col[k], k + 1)).join('')}</button>
        <span class="hv-vec">${F.fmtTriplet(f.map)}</span>
        <span class="hv-sec ${f.kind}">${sectionHTML(f)}</span>
        <span class="hv-w">${peaksCell(`${f.peaks} × ${f.weight}`, here)}</span>
        <span class="hv-el">${opSymbolHTML(d)}</span>
        <span class="hv-num"><span class="muted"><i>u</i>, <i>v</i>, <i>w</i>:</span> ${vecHTML(v)}${merge ? ` <span class="hv-merge">${merge}</span>` : ''}</span>
      </li>`;
    }).join('');
    // fixed peaks first: (1) gives the origin, each centring translation a peak of its own
    const fixedRows = [[0, 0, 0], ...h.centring].map((c, i) => {
      const sel = i === 0 && st.selOp === 0 && (st.selCi == null || st.selCi === 0);
      return `<li class="fixed${sel ? ' is-sel' : ''}">
        ${i === 0
          ? `<button class="hv-op" data-act="sel-op" data-i="0" data-ci="0" aria-pressed="${sel}" title="Show operation 1 in the drawing">${swatch(col[0], 1)}</button>`
          : `<span class="hv-op hv-t"><i>t</i></span>`}
        <span class="hv-vec">${c.map((x) => M.fmtFrac(x)).join('<span class="comma">,</span>')}</span>
        <span class="hv-sec fixed">${i === 0 ? 'origin' : 'centring'}</span>
        <span class="hv-w">${peaksCell(`1 × ${h.N}`, `1 × ${latticeW[i]}`)}</span>
        <span class="hv-el">${i === 0 ? 'each atom with itself' : `each atom with its copy shifted by <i>t</i>(${c.map((x) => M.fmtFrac(x)).join(',')})`}</span>
        <span class="hv-num"><span class="muted">any atom</span></span>
      </li>`;
    }).join('');

    // bookkeeping: every one of the m² atom pairs is counted once
    const terms = [...latticeW.map((w) => `${w}`), ...famPeaks.flatMap((list) => counts(list).map(([n, w]) => `${n}×${w}`))];
    const sumNote = `<li class="hv-note">${special ? `Atom A on ${loc.wyckoff.mult}${loc.wyckoff.letter}: ` : ''}${m} atom${m > 1 ? 's' : ''} per cell give ${m}² = ${m * m} vectors: ${terms.join(' + ')} = ${m * m}.</li>`;
    return head + fixedRows + rows + sumNote;
  }

  SGX.panels = { pattersonHTML, harkerRowsHTML, vectorDetailHTML, peakCardHTML, peakKey, peakAtomHTML, sectionHTML, causeChips, condLine, opSymbolHTML, opsHTML, positionsHTML, positionsLiveHTML, wyckoffRowsHTML, reflectionsHTML, reflectionDetailHTML, conditionsHTML, elementName, whereText };

})(typeof window !== 'undefined' ? window : globalThis);
