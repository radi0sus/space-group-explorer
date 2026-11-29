/*
 * format.js — display helpers: Hermann–Mauguin symbols, colours, small HTML bits.
 */
(function (root) {
  'use strict';
  const SGX = (root.SGX = root.SGX || {});
  const M = SGX.math;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Tokens a symbol position can be made of; longest first so "21" beats "2".
  const AXIS = ['-1', '-2', '-3', '-4', '-6', '21', '31', '32', '41', '42', '43', '61', '62', '63', '64', '65', '1', '2', '3', '4', '6'];
  const PLANE = ['m', 'a', 'b', 'c', 'n', 'd', 'e'];

  /** Split "212121" into ["21","21","21"] honouring the expected count of positions. */
  function splitPositions(body, count) {
    const tokens = [];
    const rec = (s, acc) => {
      if (!s.length) return acc.length === count ? acc : null;
      if (acc.length >= count) return null;
      const opts = [];
      AXIS.forEach((a) => {
        if (!s.startsWith(a)) return;
        const rest = s.slice(a.length);
        if (rest.startsWith('/')) PLANE.forEach((p) => { if (rest.startsWith('/' + p)) opts.push(a + '/' + p); });
        opts.push(a);
      });
      PLANE.forEach((p) => { if (s.startsWith(p)) opts.push(p); });
      for (const o of opts) {
        const r = rec(s.slice(o.length), [...acc, o]);
        if (r) return r;
      }
      return null;
    };
    return rec(body, tokens) || [body];
  }

  // Symbol notation (same as xfileprep): letters — lattice symbol, mirror and
  // glide planes — in italics, digits upright, the screw component as a
  // subscript (2₁) and the bar of a rotoinversion over the digit (1̄).
  const SCREW = { '2': '1', '3': '12', '4': '123', '6': '12345' };
  const SUBCH = { '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅' };

  /** One symbol token ("P", "21/c", "-1", "mm2") as HTML or plain Unicode text. */
  function token(tok, html, screw) {
    let out = '';
    for (let i = 0; i < tok.length; i++) {
      const ch = tok[i];
      if ((ch === '-' || ch === '−') && /[1-6]/.test(tok[i + 1] || '')) {
        const d = tok[++i];
        out += html ? `<span class="bar">${d}</span>` : d + '̅';
      } else if (/[0-9]/.test(ch)) {
        const next = tok[i + 1] || '';
        if (screw && next && SCREW[ch] && SCREW[ch].includes(next) && !/[0-9]/.test(tok[i + 2] || '')) {
          out += html ? `${ch}<sub>${next}</sub>` : ch + SUBCH[next];
          i++;
        } else out += ch;
      } else if (/[A-Za-z]/.test(ch)) {
        out += html ? `<i>${ch}</i>` : ch;
      } else out += html ? esc(ch) : ch;
    }
    return out;
  }

  /** Split a compact symbol ("P212121") into lattice letter + positions. */
  function tokensOf(sym, system) {
    sym = sym.trim();
    if (sym.includes(' ')) return { tokens: sym.split(/\s+/), compact: false };
    const count = system === 'orthorhombic' ? 3 : 1;
    return { tokens: [sym[0], ...splitPositions(sym.slice(1), count)], compact: true };
  }

  /**
   * Hermann–Mauguin symbol as HTML. Accepts short ("P21/c") or full
   * ("P 1 21/c 1") form; the full form is set with thin spaces.
   */
  function symbolHTML(sym, system) {
    const { tokens, compact } = tokensOf(sym, system);
    return `<span class="sg">${tokens.map((t) => token(t, true, true)).join(compact ? '' : ' ')}</span>`;
  }

  /** Plain Unicode symbol (titles, tooltips). */
  function symbolText(sym, system) {
    const { tokens, compact } = tokensOf(sym, system);
    return tokens.map((t) => token(t, false, true)).join(compact ? '' : ' ');
  }

  /** Italic index-class labels, e.g. "h0l". */
  const hklHTML = (s) => s.replace(/([hkl])/g, '<i>$1</i>');

  /** Condition text with italic indices: "h+l = 2n". */
  const condHTML = (s) => s.replace(/([hkln])/g, '<i>$1</i>');

  /** Distinct colours for the symmetry operations of one group. */
  function opColours(n) {
    const fixed = ['var(--op-1)', 'var(--op-2)', 'var(--op-3)', 'var(--op-4)', 'var(--op-5)', 'var(--op-6)', 'var(--op-7)', 'var(--op-8)'];
    return [...Array(n).keys()].map((i) => (i < fixed.length ? fixed[i] : `hsl(${(i * 137) % 360} 70% 65%)`));
  }

  // Reasons for systematic absences: each has a colour *and* a shape.
  const CAUSE = {
    centring: { label: 'Lattice centring', shape: 'square', cls: 'c-centring' },
    screw: { label: 'Screw axis', shape: 'triangle', cls: 'c-screw' },
    glide: { label: 'Glide plane', shape: 'diamond', cls: 'c-glide' },
    other: { label: 'Other', shape: 'square', cls: 'c-other' },
    site: { label: 'Atom on special position', shape: 'ring', cls: 'c-site' },
  };

  /** Small inline SVG marker for a cause (legends, chips). */
  function causeIcon(type, size = 14) {
    const c = CAUSE[type] || CAUSE.other;
    const h = size / 2;
    let shape;
    if (c.shape === 'square') shape = `<rect x="${h - 4.5}" y="${h - 4.5}" width="9" height="9" rx="1.5"/>`;
    else if (c.shape === 'triangle') shape = `<path d="M${h} ${h - 5.5} L${h + 5.5} ${h + 4} L${h - 5.5} ${h + 4} Z"/>`;
    else if (c.shape === 'diamond') shape = `<path d="M${h} ${h - 6} L${h + 6} ${h} L${h} ${h + 6} L${h - 6} ${h} Z"/>`;
    else shape = `<circle cx="${h}" cy="${h}" r="4.5"/>`;
    return `<svg class="cause-icon ${c.cls}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">${shape}</svg>`;
  }

  /** Variables in italics, numbers upright: "x", "2y+½" → "<i>x</i>", "2<i>y</i>+½". */
  const italVars = (s) => s.replace(/(?<![A-Za-z<\/])([xyzuvw])(?![A-Za-z>])/g, '<i class="var">$1</i>');
  const fmtTriplet = (op) => op.toTriplet('pretty').split(',').map((s) => `<span>${italVars(esc(s))}</span>`).join('<span class="comma">,</span>');

  /** Coordinate with 3 decimals unless it is a simple fraction. */
  const fmtNum = (v) => M.fmtCoord(v);

  /** Point-group symbol with overbars, e.g. "-1" → 1̄. */
  const pgHTML = (pg) => `<span class="sg">${String(pg).split(/\s+/).map((t) => token(t, true, false)).join('\u2009')}</span>`;

  SGX.fmt = { pgHTML, esc, symbolHTML, symbolText, hklHTML, condHTML, italVars, opColours, CAUSE, causeIcon, fmtTriplet, fmtNum, splitPositions };
})(typeof window !== 'undefined' ? window : globalThis);
