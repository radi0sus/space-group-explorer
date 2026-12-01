/*
 * main.js — application state, rendering and event wiring.
 */
(function () {
  'use strict';
  const { math: M, fmt: F, diagram: D, reciprocal: RL, panels: PN, SpaceGroup } = window.SGX;
  const $ = (s) => document.querySelector(s);

  // ------------------------------------------------------------------ state
  const st = {
    info: null,
    group: null,
    colours: [],
    atom: [0.18, 0.12, 0.31],
    view: 1,
    beta: 104,
    showElements: true,
    snap: true,
    symbolicHeights: true,
    neighbours: true,
    patterson: false,      // drawing shows the Patterson map instead of the atoms
    pkSel: null,           // grabbed Harker peak (handle from group.peakHandle), or null
    secAll: true,          // Patterson drawing: all layers (projection), or one section
    secLevel: 0,           // level of that section along the view
    selOp: null,
    selCi: null,
    opSet: 'all',
    openOps: new Set(),
    openSets: new Set(),   // centring sets unfolded in the "All sets" view
    openPosSets: new Set(), // centring sets unfolded in the list of equivalent positions
    tab: 'ops',
    refl: { fixed: 1, value: 0, range: 6, sizes: true, sel: null },
    general: [],
    special: {},
    wyIssues: [],
  };

  const store = {
    get(k, d) { try { const v = localStorage.getItem('sgx.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('sgx.' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  };

  function loadGroup(number, settingId) {
    const info = SGX.data.catalogue.find((g) => g.number === number);
    if (!info || !info.available) return;
    const setting = info.settings.find((s) => s.id === settingId) || info.settings[0];
    // default view: along the unique axis b for monoclinic, along c otherwise
    if (!st.info || st.info.system !== info.system) st.view = info.system === 'monoclinic' ? 1 : 2;
    st.info = info;
    st.group = new SpaceGroup(info, setting);
    st.colours = F.opColours(st.group.ops.length);
    st.general = st.group.generalConditions();
    st.special = {};
    st.group.wyckoff.forEach((w) => (st.special[w.letter] = st.group.specialConditions(w)));
    st.wyIssues = st.group.verifyWyckoff();
    st.selOp = null;
    st.selCi = null;
    st.opSet = 'all';
    st.openOps.clear();
    st.openSets.clear();
    st.openPosSets.clear();
    st.pkSel = null;
    st.secLevel = defaultLevel(st.group, st.view);
    st.vtCell = null;
    const l0 = st.group.locate(st.atom);
    st.lastGeneral = l0 && l0.wyckoff.dof === 3 ? st.atom.slice() : SGX.print.START_ATOM.slice();
    st.refl.sel = null;
    store.set('setting', { number, id: setting.id });
    renderAll();
  }

  // first Harker layer along the view (or 0 when there is none)
  function defaultLevel(g, view) {
    const l = D.harkerLayers(g).find((x) => x.axis === view);
    return l ? l.level : 0;
  }

  // ------------------------------------------------------------- rendering

  function renderHeader() {
    const g = st.group, info = st.info, set = g.setting;
    $('#group-no').textContent = info.number;
    $('#group-sym').innerHTML = F.symbolHTML(set.symbol, info.system);
    document.title = `${info.number} ${F.symbolText(set.symbol, info.system)} — Space Group Explorer`;
    // the choice buttons only make sense when there is something to choose
    $('#settings').hidden = info.settings.length < 2;
    $('#settings').innerHTML = info.settings.length < 2 ? '' : info.settings.map((s) =>
      `<button role="radio" data-setting="${s.id}" aria-checked="${s.id === set.id}" title="${F.esc(s.note)}">${F.symbolHTML(s.symbol, info.system)}${s.badge ? ` <small class="set-badge">${F.esc(s.badge)}</small>` : ''}</button>`).join('');
    const facts = [
      cap(info.system),
      `point group: ${pgHTML(info.pointGroup)}`,
      `Laue class: ${pgHTML(info.laue)}`,
      `Patterson: ${pattersonSym(g)}`,
      g.centrosymmetric ? 'centrosymmetric' : 'non-centrosymmetric',
      `full symbol: <span class="full-sym">${F.symbolHTML(set.full, info.system)}</span>`,
      F.esc(set.note),
    ];
    $('#facts').innerHTML = facts.map((f) => `<span>${f}</span>`).join('');
  }

  function renderDiagram() {
    const box = $('#diagram').getBoundingClientRect();
    const r = D.render({
      screen: { w: box.width, h: box.height },
      group: st.group, view: st.view, beta: st.beta, atom: st.atom,
      showElements: st.patterson ? st.pElements : st.showElements, selOp: st.selOp, selCi: st.selCi, colours: st.colours, symbolicHeights: st.symbolicHeights, neighbours: st.neighbours,
      patterson: st.patterson, secLevel: st.patterson && !st.secAll ? st.secLevel : null,
      pkSel: st.patterson ? st.pkSel : null, pkPos: st.pkSel ? st.group.peakAt(st.pkSel, st.atom) : null,
    });
    document.querySelectorAll('#mode-seg button').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.mode === 'patterson') === st.patterson));
    // neighbours and symbolic atom heights do not apply to the Patterson map; Elements there shows
    // the symmetry of the Patterson group and has its own setting (off by default)
    $('#tg-elements').checked = st.patterson ? st.pElements : st.showElements;
    $('#tg-elements').disabled = false; $('#tg-elements').closest('label').classList.remove('is-off');
    ['#tg-nb', '#tg-symh'].forEach((id) => { $(id).disabled = st.patterson; $(id).closest('label').classList.toggle('is-off', st.patterson); });
    const svg = $('#diagram');
    svg.setAttribute('viewBox', r.viewBox);
    svg.innerHTML = r.svg;
    st.frame = r.frame;

    const g = st.group;
    const loc = g.locate(st.atom);
    const mult = g.multiplicity(st.atom);
    $('#site-badge').innerHTML = loc
      ? `<b>${loc.wyckoff.mult}${loc.wyckoff.letter}</b> <span>${loc.wyckoff.dof === 3 ? 'general' : 'special'} · ${mult} atom${mult > 1 ? 's' : ''} per cell · site ${F.pgHTML(g.siteSymbol(st.atom))}</span>`
      : '';
    $('#site-badge').classList.toggle('special', !!loc && loc.wyckoff.dof < 3);
    if (st.patterson && st.pkSel) {
      // a grabbed peak: show its u, v, w instead of the site of the atom
      const q = g.peakAt(st.pkSel, st.atom);
      const f = g.harker().families[st.pkSel.fi];
      $('#site-badge').innerHTML = `<b>peak ${st.pkSel.k + 1}<sup>H</sup></b> <span>${q.map((x, i) => `<i>${'uvw'[i]}</i> ${F.fmtNum(x)}`).join(' · ')} · ${PN.sectionHTML(f)}</span>`;
      $('#site-badge').classList.remove('special');
    }

    const v = st.view;
    // in the Patterson view the slider still moves atom A, it does not pick a layer of the map
    // the slider moves atom A, or the height of the grabbed Harker peak
    const pk = st.patterson && st.pkSel;
    const depthVal = pk ? st.group.peakAt(st.pkSel, st.atom)[v] : M.mod1(st.atom[v]);
    const fixed = pk && st.group.peakFixed(st.pkSel, v);
    $('#depth-label').innerHTML = pk
      ? `peak ${st.pkSel.k + 1}<sup>H</sup>: <i>${'uvw'[v]}</i>${fixed ? ' (fixed)' : ''}`
      : st.patterson ? `atom A: <i>${'xyz'[v]}</i>` : `<i>${'xyz'[v]}</i> (depth)`;
    $('#depth').disabled = !!fixed;
    $('#stage-hint').textContent = st.patterson
      ? 'Drag atom A or a peak, or tap the cell to move A there. With a peak selected, a tap lets go of it.'
      : 'Drag any atom, or tap the cell to move it there.';
    $('#depth').value = depthVal;
    $('#depth-out').textContent = F.fmtNum(depthVal);
    document.querySelectorAll('#view-seg button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.view === v));
    $('#legend').innerHTML = D.legendHTML(r.used);
    renderSectionBar(r.sec);
  }

  /** Patterson drawing: "All layers" switch, section slider and Harker layer buttons. */
  function renderSectionBar(sec) {
    // only meaningful for the Patterson map: greyed out (like Elements/Neighbours there) otherwise
    $('#tg-all').disabled = !st.patterson;
    $('#tg-all-wrap').classList.toggle('is-off', !st.patterson);
    $('#tg-all').checked = st.secAll;
    const on = st.patterson && !st.secAll;
    $('#sec-row').hidden = !on;
    if (!on) return;
    const v = st.view, UVW = ['u', 'v', 'w'];
    $('#sec-label').innerHTML = `section: <i>${UVW[v]}</i>`;
    if (document.activeElement !== $('#sec-level')) $('#sec-level').value = st.secLevel;
    $('#sec-out').textContent = D.fmtDepth(st.secLevel);
    const same = (a, b) => Math.abs(M.mod1(a - b + 0.5) - 0.5) < 1e-4;
    $('#sec-btns').innerHTML = D.harkerLayers(st.group).map((l) =>
      `<button class="sec-btn ${l.kind}" data-axis="${l.axis}" data-level="${l.level}" aria-pressed="${l.axis === v && same(l.level, st.secLevel)}" title="${l.kind === 'plane' ? 'Harker plane' : 'Layer with a Harker line'}"><i>${UVW[l.axis]}</i> = ${M.fmtFrac(l.level)}</button>`).join('');
    if (sec) {
      const n = sec.inLayer;
      $('#stage-hint').textContent = (n ? `${n} peak${n > 1 ? 's' : ''} in this layer (${sec.weightIn} of ${sec.total} vectors).` : 'No peaks in this layer.') +
        ' Pale peaks: tap to go to their layer.';
    }
  }

  /*
   * Safari has no scroll anchoring (CSS overflow-anchor), so rewriting parts
   * of the open tab can make it jump. Around every update we note where a
   * stable element of the tab sits on screen and scroll back to it afterwards
   * (and once more in the next frame, as WebKit may scroll late).
   */
  function scroller(body) {
    const oy = getComputedStyle(body).overflowY;
    return oy === 'auto' || oy === 'scroll' ? body : null; // null: the page scrolls
  }
  function keepScroll(fn) {
    const body = $(`#tab-${st.tab}`);
    if (!body || body.hidden) return fn();
    const sc = scroller(body);
    const top0 = sc ? sc.getBoundingClientRect().top : ($('.tabs') ? $('.tabs').getBoundingClientRect().bottom : 0);
    const anchor = [...body.querySelectorAll('.block, .refl-detail, .rl-wrap')]
      .find((el) => el.getBoundingClientRect().bottom > top0 + 1);
    const y0 = anchor ? anchor.getBoundingClientRect().top : 0;
    const raw = sc ? sc.scrollTop : window.scrollY;
    fn();
    const fix = () => {
      if (anchor && anchor.isConnected) {
        const d = anchor.getBoundingClientRect().top - y0;
        if (Math.abs(d) > 0.5) { if (sc) sc.scrollTop += d; else window.scrollBy(0, d); }
      } else if (sc) sc.scrollTop = raw; else window.scrollTo(0, raw);
    };
    fix();
    requestAnimationFrame(fix);
  }

  let lastTab = null;
  function renderTab() {
    document.querySelectorAll('.tabs [role=tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === st.tab));
    ['ops', 'pos', 'refl', 'patt'].forEach((t) => ($(`#tab-${t}`).hidden = t !== st.tab));
    const body = $(`#tab-${st.tab}`);
    // re-rendering the same tab (layer step, unfolding a set …) keeps its scroll position
    const sameTab = lastTab === st.tab;
    lastTab = st.tab;
    const sc = sameTab ? scroller(body) : null;
    const raw = sc ? sc.scrollTop : null;
    // keep focus/scroll in the positions tab while a slider is being dragged
    const active = document.activeElement;
    const keep = active && body.contains(active) && active.dataset.act === 'coord' ? { i: active.dataset.i, type: active.type } : null;
    if (st.tab === 'ops') body.innerHTML = PN.opsHTML(st);
    if (st.tab === 'pos') body.innerHTML = PN.positionsHTML(st);
    if (st.tab === 'refl') { body.innerHTML = PN.reflectionsHTML(st); renderGrid(); }
    if (st.tab === 'patt') body.innerHTML = PN.pattersonHTML(st);
    if (keep) {
      const el = body.querySelector(`[data-act="coord"][data-i="${keep.i}"][type="${keep.type}"]`);
      if (el) el.focus({ preventScroll: true });
    }
    if (sc && sc.scrollTop !== raw) {
      sc.scrollTop = raw;
      requestAnimationFrame(() => { if (sc.scrollTop !== raw) sc.scrollTop = raw; });
    }
  }

  /** Marks the special-position rows that contain atom 1, without rebuilding the list. */
  function markSpecialRows(body) {
    const rows = body.querySelectorAll('.cond-list.special li[data-letters]');
    if (!rows.length) return false;
    const here = st.group.locate(st.atom);
    const letter = here && here.wyckoff.dof < 3 ? here.wyckoff.letter : null;
    rows.forEach((li) => li.classList.toggle('is-here', !!letter && li.dataset.letters.split(' ').includes(letter)));
    return true;
  }

  function renderGrid() {
    const svg = $('#rl-grid');
    if (!svg) return;
    const positions = st.refl.sizes ? st.group.orbit(st.atom).map((o) => o.pos) : null;
    const r = RL.grid({ group: st.group, ...st.refl, positions });
    svg.setAttribute('viewBox', r.viewBox);
    svg.innerHTML = r.svg;
    const det = $('#refl-detail');
    if (det) det.innerHTML = PN.reflectionDetailHTML(st);
  }

  function renderAll() {
    renderHeader();
    renderDiagram();
    renderTab();
  }

  /** Cheap update while dragging: diagram plus whatever in the open tab depends on the atom. */
  let pending = false;
  function renderAtomDependent() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      keepScroll(() => {
        renderDiagram();
        if (st.tab === 'pos') updatePositions();
        if (st.tab === 'patt') {
          const list = $('#patt-live');
          if (list) {
            list.innerHTML = PN.harkerRowsHTML(st); updatePeakCard();
            const vd = $('#vt-detail'); if (vd) vd.innerHTML = PN.vectorDetailHTML(st);
          } else renderTab();
        }
        if (st.tab === 'refl') {
          // conditions list highlights the current special site; grid sizes and phasors follow the atom
          const body = $('#tab-refl');
          if (!markSpecialRows(body)) {
            const sec = body.querySelector('.block');
            if (sec) sec.outerHTML = PN.conditionsHTML(st);
          }
          renderGrid();
        }
      });
    });
  }

  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const pattersonSym = (g) => {
    const ps = g.pattersonSymbol();
    return F.symbolHTML(ps.symbol, g.system) + (ps.alt ? ` (${F.symbolHTML(ps.alt, g.system)})` : '');
  };
  const pgHTML = (pg) => pg.replace(/-(\d)/g, '<span class="bar">$1</span>');

  // ----------------------------------------------------------- atom moves

  /**
   * Live update of the positions tab: status, equivalent positions and the
   * Wyckoff buttons are replaced; the coordinate inputs keep their elements
   * (so a slider being dragged is never swapped out) and only get new values.
   */
  function updatePositions() {
    const live = $('#pos-live'), wy = $('#pos-wy');
    if (!live || !wy) return renderTab();
    live.innerHTML = PN.positionsLiveHTML(st);
    wy.innerHTML = PN.wyckoffRowsHTML(st);
    document.querySelectorAll('#tab-pos [data-act="coord"]').forEach((el) => {
      if (el === document.activeElement && el.type === 'number') return; // don't fight the keyboard
      if (el === dragInput) return;
      const v = st.atom[+el.dataset.i];
      el.value = el.type === 'range' ? M.mod1(v) : +v.toFixed(4);
    });
  }
  let dragInput = null; // range input currently moved by the user

  // Patterson tab: keep the "Selected peak" inputs in step without replacing them mid-drag
  function updatePeakCard() {
    const card = $('#patt-peak');
    if (!card) return;
    const box = card.querySelector('.coords');
    const key = st.pkSel ? PN.peakKey(st.pkSel) : '';
    if ((box ? box.dataset.key : null) !== key) { card.innerHTML = PN.peakCardHTML(st); return; }
    if (!st.pkSel) return;
    const q = st.group.peakAt(st.pkSel, st.atom);
    card.querySelectorAll('[data-act="pcoord"]').forEach((el) => {
      if (el === document.activeElement && el.type === 'number') return;
      if (el === dragInput) return;
      const v = q[+el.dataset.i];
      el.value = el.type === 'range' ? v : +v.toFixed(4);
    });
    const at = $('#patt-peak-atom');
    if (at) at.innerHTML = PN.peakAtomHTML(st);
  }

  // Sliders stick to 0, ¼, ½, ¾ and 1 when they come close; the zone is
  // narrow (±0.008), so values like 0.24 or 0.26 can still be set.
  const sliderSnap = (v) => {
    if (!st.snap) return v;
    const m = [0, 0.25, 0.5, 0.75, 1].find((q) => Math.abs(v - q) < 0.008);
    return m == null ? v : m;
  };

  function setAtom(p, { snap = st.snap } = {}) {
    let q = p.slice();
    if (snap) {
      const s = st.group.snap(q);
      if (s) q = s.p;
    }
    st.atom = q.map((v) => +M.mod1(v).toFixed(6));
    // remember the last general position, so "4e" can bring it back
    const loc = st.group.locate(st.atom);
    if (loc && loc.wyckoff.dof === 3) st.lastGeneral = st.atom.slice();
    renderAtomDependent();
  }

  // Dragging in the diagram: any image can be dragged; atom 1 follows through
  // the inverse of the operation that produced that image.
  function initDiagramDrag() {
    const svg = $('#diagram');
    let drag = null;

    const svgPoint = (ev) => {
      const pt = svg.createSVGPoint();
      pt.x = ev.clientX; pt.y = ev.clientY;
      return pt.matrixTransform(svg.getScreenCTM().inverse());
    };

    const moveTo = (ev) => {
      const { x, y } = svgPoint(ev);
      const [f1, f2] = st.frame.toFrac(x, y);
      const fr = st.frame;
      // position of the dragged image in fractional coordinates
      const img = drag.depthImg.slice();
      img[fr.u] = f1 - drag.du;
      img[fr.w] = f2 - drag.dw;
      const entry = st.group.allOps.find((e) => e.oi === drag.oi && e.ci === drag.ci);
      const p = entry.op.inverse().apply(img);
      // snap by the distance in the drawing plane (the drag cannot change the depth)
      const s = st.snap ? st.group.snapDrag(img, entry.op, fr.view) : null;
      setAtom(s || p, { snap: false });
    };

    // Patterson view: grab a Harker peak; the atom is recalculated from it
    const grabPeak = (ev, g0) => {
      const pos = g0.dataset.pos.split(',').map(Number);
      const hd = st.group.peakHandle(pos, st.atom);
      if (!hd) return false;
      st.pkSel = hd; st.selOp = hd.k; st.selCi = 0;
      const { x, y } = svgPoint(ev);
      const [f1, f2] = st.frame.toFrac(x, y);
      drag = { peak: true, off: [f1 - +g0.dataset.a, f2 - +g0.dataset.b] };
      return true;
    };
    const movePeak = (ev) => {
      const { x, y } = svgPoint(ev);
      const [f1, f2] = st.frame.toFrac(x, y);
      const fr = st.frame;
      // peaks stick to multiples of ¼ when they come close
      const stick = (v) => { if (!st.snap) return v; const q = Math.round(v * 4) / 4; return Math.abs(v - q) < 0.02 ? q : v; };
      const want = { [fr.u]: stick(f1 - drag.off[0]), [fr.w]: stick(f2 - drag.off[1]) };
      setAtom(st.group.atomForPeak(st.pkSel, st.atom, want), { snap: false });
    };

    svg.addEventListener('pointerdown', (ev) => {
      // section view: a pale peak of a neighbouring layer takes you to that layer
      const nearEl = st.patterson && !st.secAll && ev.target.closest('.pk-near');
      if (nearEl) { st.secLevel = +nearEl.dataset.level; renderDiagram(); ev.preventDefault(); return; }
      const pkEl = st.patterson && ev.target.closest('.pk-grab');
      if (pkEl && grabPeak(ev, pkEl)) {
        svg.setPointerCapture(ev.pointerId);
        svg.classList.add('dragging');
        renderDiagram(); renderTab();
        ev.preventDefault();
        return;
      }
      const a = ev.target.closest('.atom:not(.ghost)');
      if (st.patterson && !a && st.pkSel) {
        // empty space in the Patterson view: let go of the peak, do not move the atom
        st.pkSel = null; st.selOp = null; st.selCi = null; renderDiagram(); renderTab();
        return;
      }
      // otherwise (no peak selected) a tap moves atom A there, as in the atom view
      if (st.pkSel) { st.pkSel = null; st.selOp = null; st.selCi = null; }
      if (a) {
        const oi = +a.dataset.oi, ci = +a.dataset.ci;
        const entry = st.group.allOps.find((e) => e.oi === oi && e.ci === ci);
        drag = { oi, ci, du: +a.dataset.du, dw: +a.dataset.dw, depthImg: entry.op.apply(st.atom).map(M.mod1) };
      } else {
        // tap on empty cell: move atom 1 / A there (keeping its depth)
        drag = { oi: 0, ci: 0, du: 0, dw: 0, depthImg: st.atom.slice() };
        const { x, y } = svgPoint(ev);
        const [f1, f2] = st.frame.toFrac(x, y);
        if (f1 < -0.05 || f1 > 1.05 || f2 < -0.05 || f2 > 1.05) { drag = null; return; }
      }
      svg.setPointerCapture(ev.pointerId);
      svg.classList.add('dragging');
      moveTo(ev);
      ev.preventDefault();
    });
    svg.addEventListener('pointermove', (ev) => { if (drag) (drag.peak ? movePeak(ev) : moveTo(ev)); });
    const end = () => { drag = null; svg.classList.remove('dragging'); };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
  }

  // ---------------------------------------------------------------- events

  function initEvents() {
    $('#settings').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-setting]');
      if (b) loadGroup(st.info.number, b.dataset.setting);
    });
    $('#mode-seg').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-mode]');
      if (!b) return;
      st.patterson = b.dataset.mode === 'patterson';
      if (st.pkSel) { st.pkSel = null; st.selOp = null; st.selCi = null; renderTab(); }
      store.set('patterson', st.patterson);
      renderDiagram();
    });
    $('#view-seg').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-view]');
      if (!b) return;
      st.view = +b.dataset.view;
      renderDiagram();
    });
    $('#tg-elements').addEventListener('change', (ev) => {
      if (st.patterson) { st.pElements = ev.target.checked; store.set('pElements', st.pElements); } else st.showElements = ev.target.checked;
      renderDiagram();
    });
    $('#tg-snap').addEventListener('change', (ev) => { st.snap = ev.target.checked; });
    $('#tg-nb').addEventListener('change', (ev) => { st.neighbours = ev.target.checked; renderDiagram(); });
    // legend folds away (closed by default on landscape screens, where height is short)
    const lg = $('#legend-box');
    lg.open = store.get('legendOpen', !matchMedia('(orientation: landscape) and (min-width: 1024px)').matches) !== false;
    lg.addEventListener('toggle', () => { store.set('legendOpen', lg.open); renderDiagram(); });
    // atom A and the touch areas of the peaks keep their size on screen
    let rs = 0;
    window.addEventListener('resize', () => { cancelAnimationFrame(rs); rs = requestAnimationFrame(renderDiagram); });
    $('#tg-all').addEventListener('change', (ev) => { st.secAll = ev.target.checked; store.set('secAll', st.secAll); renderDiagram(); });
    $('#sec-level').addEventListener('input', (ev) => { st.secLevel = sliderSnap(+ev.target.value); renderDiagram(); });
    $('#sec-btns').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-axis]');
      if (!b) return;
      st.view = +b.dataset.axis;
      st.secLevel = +b.dataset.level;
      renderDiagram();
    });
    $('#tg-symh').addEventListener('change', (ev) => { st.symbolicHeights = ev.target.checked; renderDiagram(); });
    $('#depth').addEventListener('input', (ev) => {
      if (st.patterson && st.pkSel) {
        // set the height of the grabbed peak; the atom's depth follows
        const v = st.view;
        setAtom(st.group.atomForPeak(st.pkSel, st.atom, { [v]: sliderSnap(+ev.target.value) }), { snap: false });
        return;
      }
      const p = st.atom.slice();
      p[st.view] = sliderSnap(+ev.target.value);
      setAtom(p);
    });

    document.querySelector('.tabs').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-tab]');
      if (!b) return;
      st.tab = b.dataset.tab;
      store.set('tab', st.tab);
      renderTab();
    });

    // delegated actions inside the panel
    const panel = document.querySelector('.panel');
    panel.addEventListener('click', (ev) => {
      const t = ev.target.closest('[data-act]');
      if (!t) {
        const node = ev.target.closest('.rl-node');
        if (node) {
          st.refl.sel = [+node.dataset.h, +node.dataset.k, +node.dataset.l];
          keepScroll(renderGrid);
        }
        return;
      }
      const act = t.dataset.act;
      if (act === 'vt-cell') {
        // a cell of the vector table: write it out and select its peak (or the origin)
        const i = +t.dataset.i, j = +t.dataset.j;
        const same = st.vtCell && st.vtCell[0] === i && st.vtCell[1] === j;
        st.vtCell = same ? null : [i, j];
        st.pkSel = null; st.selOp = null; st.selCi = null;
        if (!same) {
          const k = st.group.vectorTable()[i][j];
          if (k === 0) { st.selOp = 0; st.selCi = 0; }
          else {
            const f = st.group.harker().families.find((ff) => ff.ops.includes(k));
            const hd = f && st.group.peakHandle(f.map.apply(st.atom).map(M.mod1), st.atom);
            if (hd) { st.pkSel = hd; st.selOp = hd.k; st.selCi = 0; } else { st.selOp = k; st.selCi = 0; }
          }
        }
        renderDiagram(); keepScroll(() => renderTab());
        return;
      }
      if (act === 'sel-peak') {
        // a row of the Harker list (or ✕): select that family's peak for atom A, or let go
        const fi = +t.dataset.fi;
        if (fi < 0 || (st.pkSel && st.pkSel.fi === fi)) { st.pkSel = null; st.selOp = null; st.selCi = null; }
        else {
          const f = st.group.harker().families[fi];
          const hd = st.group.peakHandle(f.map.apply(st.atom).map(M.mod1), st.atom);
          if (hd) { st.pkSel = hd; st.selOp = hd.k; st.selCi = 0; }
        }
        renderDiagram(); keepScroll(() => renderTab());
        return;
      }
      if (act === 'sel-op') {
        // a selection is one operation of one centring set
        const i = +t.dataset.i, ci = +(t.dataset.ci || 0);
        const same = st.selOp === i && st.selCi === ci;
        st.selOp = same ? null : i;
        st.selCi = same ? null : ci;
        st.pkSel = null;
        renderDiagram(); renderTab();
      } else if (act === 'op-set') {
        st.opSet = t.dataset.set === 'all' ? 'all' : +t.dataset.set;
        renderTab();
      } else if (act === 'toggle-set') {
        const ci = +t.dataset.ci;
        st.openSets.has(ci) ? st.openSets.delete(ci) : st.openSets.add(ci);
        renderTab();
      } else if (act === 'toggle-pos-set') {
        const ci = +t.dataset.ci;
        st.openPosSets.has(ci) ? st.openPosSets.delete(ci) : st.openPosSets.add(ci);
        // only the list is rebuilt, the coordinate inputs stay as they are
        keepScroll(() => {
          const live = $('#pos-live');
          if (live) live.innerHTML = PN.positionsLiveHTML(st); else renderTab();
          const b = document.querySelector(`#pos-live [data-act="toggle-pos-set"][data-ci="${ci}"]`);
          if (b) b.focus({ preventScroll: true });
        });
      } else if (act === 'toggle-op') {
        const k = t.dataset.key;
        st.openOps.has(k) ? st.openOps.delete(k) : st.openOps.add(k);
        renderTab();
      } else if (act === 'place') {
        const w = st.group.wyckoff.find((x) => x.letter === t.dataset.letter);
        // free parameters are taken from the last general position, so that
        // going back from a special position to the general one works
        const src = st.lastGeneral || st.atom;
        setAtom(w.rep.apply(src), { snap: false });
      } else if (act === 'layer') {
        st.refl.fixed = +t.dataset.fixed; st.refl.sel = null; renderTab();
      } else if (act === 'layer-n') {
        st.refl.value = Math.max(-4, Math.min(4, st.refl.value + +t.dataset.d)); st.refl.sel = null; renderTab();
      } else if (act === 'copy-shelx') {
        const txt = st.group.shelxCards();
        const done = () => { t.textContent = 'Copied'; setTimeout(() => (t.textContent = 'Copy'), 1500); };
        if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, () => selectText($('#shelx-cards')));
        else selectText($('#shelx-cards'));
      }
    });
    panel.addEventListener('change', (ev) => {
      const t = ev.target;
      if (t.dataset.act === 'sizes') { st.refl.sizes = t.checked; renderGrid(); }
    });
    panel.addEventListener('pointerdown', (ev) => {
      if (ev.target.matches('input[type="range"][data-act="coord"], input[type="range"][data-act="pcoord"]')) dragInput = ev.target;
    });
    document.addEventListener('pointerup', () => { dragInput = null; });
    document.addEventListener('pointercancel', () => { dragInput = null; });
    panel.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t.dataset.act === 'pcoord' && st.pkSel) {
        let v = parseFloat(t.value);
        if (!isFinite(v)) return;
        if (t.type === 'range') v = sliderSnap(v);
        setAtom(st.group.atomForPeak(st.pkSel, st.atom, { [+t.dataset.i]: v }), { snap: false });
        return;
      }
      if (t.dataset.act !== 'coord') return;
      let v = parseFloat(t.value);
      if (!isFinite(v)) return;
      if (t.type === 'range') v = sliderSnap(v);
      const p = st.atom.slice();
      p[+t.dataset.i] = v;
      setAtom(p, { snap: false });
    });

    // group browser
    const dlg = $('#browser');
    // On touch devices the search field is not focused when the browser
    // opens, so the on-screen keyboard only appears when the user taps it.
    const touch = () => window.matchMedia('(pointer: coarse)').matches;
    $('#btn-browse').addEventListener('click', () => {
      renderBrowser('');
      const q = $('#browser-q');
      q.value = '';
      // a disabled field is skipped when the dialog picks what to focus
      q.disabled = touch();
      dlg.showModal();
      q.disabled = false;
      const cur = $('#browser-list .current');
      if (cur) cur.scrollIntoView({ block: 'center' });
    });
    $('#browser-q').addEventListener('input', (ev) => renderBrowser(ev.target.value));
    $('#browser-list').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-no]');
      if (!b || b.disabled) return;
      dlg.close();
      loadGroup(+b.dataset.no);
    });

    // print preview
    $('#btn-print').addEventListener('click', openPrint);
    $('#pp-close').addEventListener('click', () => { $('#print-view').hidden = true; document.body.classList.remove('previewing'); });
    $('#pp-print').addEventListener('click', () => window.print());
    $('#pp-atom').addEventListener('change', openPrint);
    $('#pp-harker').addEventListener('change', () => { store.set('ppHarker', $('#pp-harker').checked); openPrint(); });
    $('#pp-harker').checked = store.get('ppHarker', true);
    // Ctrl/Cmd+P without the preview: still print an up-to-date sheet
    window.addEventListener('beforeprint', () => {
      if ($('#print-view').hidden) {
        $('#print-sheet').innerHTML = SGX.print.sheetHTML(st, printOpts());
        // measure while briefly shown, so the Harker block can be placed
        const pv = $('#print-view');
        pv.hidden = false; pv.style.visibility = 'hidden';
        SGX.print.fitSheet($('#print-sheet'));
        pv.hidden = true; pv.style.visibility = '';
      }
    });

    // keyboard: arrow keys nudge atom 1 in the drawing plane
    document.addEventListener('keydown', (ev) => {
      if (ev.target.closest('input, textarea, dialog') || !$('#print-view').hidden) return;
      const step = ev.shiftKey ? 0.05 : 0.01;
      const fr = st.frame;
      const p = st.atom.slice();
      if (ev.key === 'ArrowRight') p[fr.u] += step;
      else if (ev.key === 'ArrowLeft') p[fr.u] -= step;
      else if (ev.key === 'ArrowUp') p[fr.w] += step;
      else if (ev.key === 'ArrowDown') p[fr.w] -= step;
      else return;
      ev.preventDefault();
      setAtom(p);
    });
  }

  function selectText(el) {
    const r = document.createRange();
    r.selectNodeContents(el);
    const s = window.getSelection();
    s.removeAllRanges(); s.addRange(r);
  }

  function renderBrowser(q) {
    q = q.trim().toLowerCase().replace(/[\s_]/g, '');
    const list = SGX.data.catalogue.filter((g) => !q || String(g.number) === q || [g.symbol, g.full, ...g.settings.flatMap((x) => [x.symbol, x.full])].some((t) => t.toLowerCase().replace(/\s/g, '').includes(q)));
    const systems = ['triclinic', 'monoclinic', 'orthorhombic'];
    $('#browser-list').innerHTML = systems.map((sys) => {
      const items = list.filter((g) => g.system === sys);
      if (!items.length) return '';
      return `<section><h3>${cap(sys)}</h3><div class="browser-grid">${items.map((g) =>
        `<button data-no="${g.number}" title="${F.esc(g.number + '  ' + g.full)}" ${g.available ? '' : 'disabled'} class="${st.info && g.number === st.info.number ? 'current' : ''}">
          <span class="b-no">${g.number}</span><span class="b-sym">${F.symbolHTML(g.symbol, g.system)}</span></button>`).join('')}</div></section>`;
    }).join('') + (list.some((g) => !g.available) ? '<p class="note">Greyed-out groups are not yet available in this version.</p>' : '');
  }

  const printOpts = () => ({ includeAtom: $('#pp-atom').checked, includeHarker: $('#pp-harker').checked });

  function openPrint() {
    $('#print-sheet').innerHTML = SGX.print.sheetHTML(st, printOpts());
    $('#print-view').hidden = false;
    SGX.print.fitSheet($('#print-sheet'));
    document.body.classList.add('previewing');
  }

  // ------------------------------------------------------------------ boot
  st.tab = store.get('tab', 'ops');
  st.patterson = store.get('patterson', false) === true;
  st.secAll = store.get('secAll', true) !== false;
  st.pElements = store.get('pElements', false) === true;
  if (!['ops', 'pos', 'refl', 'patt'].includes(st.tab)) st.tab = 'ops';
  initEvents();
  initDiagramDrag();
  const saved = store.get('setting', null);
  loadGroup(saved ? saved.number : 14, saved ? saved.id : 'P121/c1');
})();
