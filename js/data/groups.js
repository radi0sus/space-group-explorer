/*
 * groups.js — space-group data.
 *
 * Per group only the minimum is stored: a few generators, the lattice
 * centring, and for each Wyckoff position its conventional letter,
 * multiplicity and one representative triplet. Everything else (full
 * operation list, coordinates, site symmetries, symmetry elements,
 * reflection conditions) is computed by the engine; the multiplicities
 * here are only used to cross-check the computation.
 *
 * Symbols use ASCII: "21" = 2₁, "-1" = 1̄.
 */
(function (root) {
  'use strict';
  const SGX = (root.SGX = root.SGX || {});

  // Catalogue of the 74 triclinic, monoclinic and orthorhombic types.
  // [number, short symbol, point group]
  const CATALOGUE = [
    [1, 'P1', '1'], [2, 'P-1', '-1'],
    [3, 'P2', '2'], [4, 'P21', '2'], [5, 'C2', '2'], [6, 'Pm', 'm'], [7, 'Pc', 'm'], [8, 'Cm', 'm'], [9, 'Cc', 'm'],
    [10, 'P2/m', '2/m'], [11, 'P21/m', '2/m'], [12, 'C2/m', '2/m'], [13, 'P2/c', '2/m'], [14, 'P21/c', '2/m'], [15, 'C2/c', '2/m'],
    [16, 'P222', '222'], [17, 'P2221', '222'], [18, 'P21212', '222'], [19, 'P212121', '222'], [20, 'C2221', '222'],
    [21, 'C222', '222'], [22, 'F222', '222'], [23, 'I222', '222'], [24, 'I212121', '222'],
    [25, 'Pmm2', 'mm2'], [26, 'Pmc21', 'mm2'], [27, 'Pcc2', 'mm2'], [28, 'Pma2', 'mm2'], [29, 'Pca21', 'mm2'],
    [30, 'Pnc2', 'mm2'], [31, 'Pmn21', 'mm2'], [32, 'Pba2', 'mm2'], [33, 'Pna21', 'mm2'], [34, 'Pnn2', 'mm2'],
    [35, 'Cmm2', 'mm2'], [36, 'Cmc21', 'mm2'], [37, 'Ccc2', 'mm2'], [38, 'Amm2', 'mm2'], [39, 'Aem2', 'mm2'],
    [40, 'Ama2', 'mm2'], [41, 'Aea2', 'mm2'], [42, 'Fmm2', 'mm2'], [43, 'Fdd2', 'mm2'], [44, 'Imm2', 'mm2'],
    [45, 'Iba2', 'mm2'], [46, 'Ima2', 'mm2'],
    [47, 'Pmmm', 'mmm'], [48, 'Pnnn', 'mmm'], [49, 'Pccm', 'mmm'], [50, 'Pban', 'mmm'], [51, 'Pmma', 'mmm'],
    [52, 'Pnna', 'mmm'], [53, 'Pmna', 'mmm'], [54, 'Pcca', 'mmm'], [55, 'Pbam', 'mmm'], [56, 'Pccn', 'mmm'],
    [57, 'Pbcm', 'mmm'], [58, 'Pnnm', 'mmm'], [59, 'Pmmn', 'mmm'], [60, 'Pbcn', 'mmm'], [61, 'Pbca', 'mmm'],
    [62, 'Pnma', 'mmm'], [63, 'Cmcm', 'mmm'], [64, 'Cmce', 'mmm'], [65, 'Cmmm', 'mmm'], [66, 'Cccm', 'mmm'],
    [67, 'Cmme', 'mmm'], [68, 'Ccce', 'mmm'], [69, 'Fmmm', 'mmm'], [70, 'Fddd', 'mmm'], [71, 'Immm', 'mmm'],
    [72, 'Ibam', 'mmm'], [73, 'Ibca', 'mmm'], [74, 'Imma', 'mmm'],
  ];

  // Full Hermann–Mauguin symbols of the centrosymmetric orthorhombic groups
  // (all others follow from the short symbol, see fullSymbol below).
  const FULL_MMM = {
    47: 'P 2/m 2/m 2/m', 48: 'P 2/n 2/n 2/n', 49: 'P 2/c 2/c 2/m', 50: 'P 2/b 2/a 2/n', 51: 'P 21/m 2/m 2/a',
    52: 'P 2/n 21/n 2/a', 53: 'P 2/m 2/n 21/a', 54: 'P 21/c 2/c 2/a', 55: 'P 21/b 21/a 2/m', 56: 'P 21/c 21/c 2/n',
    57: 'P 2/b 21/c 21/m', 58: 'P 21/n 21/n 2/m', 59: 'P 21/m 21/m 2/n', 60: 'P 21/b 2/c 21/n', 61: 'P 21/b 21/c 21/a',
    62: 'P 21/n 21/m 21/a', 63: 'C 2/m 2/c 21/m', 64: 'C 2/m 2/c 21/e', 65: 'C 2/m 2/m 2/m', 66: 'C 2/c 2/c 2/m',
    67: 'C 2/m 2/m 2/e', 68: 'C 2/c 2/c 2/e', 69: 'F 2/m 2/m 2/m', 70: 'F 2/d 2/d 2/d', 71: 'I 2/m 2/m 2/m',
    72: 'I 2/b 2/a 2/m', 73: 'I 21/b 21/c 21/a', 74: 'I 21/m 21/m 21/a',
  };

  /** Full symbol of the standard setting: monoclinic with unique axis b, orthorhombic one entry per axis. */
  function fullSymbol(number, symbol) {
    if (FULL_MMM[number]) return FULL_MMM[number];
    const L = symbol[0], rest = symbol.slice(1);
    if (number <= 2) return `${L} ${rest}`;
    if (number <= 15) return `${L} 1 ${rest} 1`;
    const parts = [];
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === '2' && rest[i + 1] === '1') { parts.push('21'); i++; } else parts.push(rest[i]);
    }
    return `${L} ${parts.join(' ')}`;
  }

  const systemOf = (n) => (n <= 2 ? 'triclinic' : n <= 15 ? 'monoclinic' : 'orthorhombic');
  const LAUE = { '1': '-1', '-1': '-1', '2': '2/m', m: '2/m', '2/m': '2/m', '222': 'mmm', mm2: 'mmm', mmm: 'mmm' };

  // Detailed data, standard settings (monoclinic: unique axis b; No. 14 with its three cell choices).
  const DETAIL = {
    1: {
      settings: [{
        id: 'P1', symbol: 'P1', full: 'P 1', note: 'origin arbitrary', centring: 'P',
        generators: [],
        wyckoff: [{ letter: 'a', mult: 1, rep: 'x,y,z' }],
      }],
    },
    2: {
      settings: [{
        id: 'P-1', symbol: 'P-1', full: 'P -1', note: 'origin at 1̄', centring: 'P',
        generators: ['-x,-y,-z'],
        wyckoff: [
          { letter: 'a', mult: 1, rep: '0,0,0' },
          { letter: 'b', mult: 1, rep: '0,0,1/2' },
          { letter: 'c', mult: 1, rep: '0,1/2,0' },
          { letter: 'd', mult: 1, rep: '1/2,0,0' },
          { letter: 'e', mult: 1, rep: '1/2,1/2,0' },
          { letter: 'f', mult: 1, rep: '1/2,0,1/2' },
          { letter: 'g', mult: 1, rep: '0,1/2,1/2' },
          { letter: 'h', mult: 1, rep: '1/2,1/2,1/2' },
          { letter: 'i', mult: 2, rep: 'x,y,z' },
        ],
      }],
    },
    3: {
      settings: [{
        id: 'P121', symbol: 'P2', full: 'P 1 2 1', note: 'unique axis b', centring: 'P', uniqueAxis: 'b',
        generators: ['-x,y,-z'],
        wyckoff: [
          { letter: 'a', mult: 1, rep: '0,y,0' },
          { letter: 'b', mult: 1, rep: '0,y,1/2' },
          { letter: 'c', mult: 1, rep: '1/2,y,0' },
          { letter: 'd', mult: 1, rep: '1/2,y,1/2' },
          { letter: 'e', mult: 2, rep: 'x,y,z' },
        ],
      }],
    },
    4: {
      settings: [{
        id: 'P1211', symbol: 'P21', full: 'P 1 21 1', note: 'unique axis b', centring: 'P', uniqueAxis: 'b',
        generators: ['-x,y+1/2,-z'],
        wyckoff: [{ letter: 'a', mult: 2, rep: 'x,y,z' }],
      }],
    },
    5: {
      settings: [{
        id: 'C121', symbol: 'C2', full: 'C 1 2 1', note: 'unique axis b, cell choice 1', centring: 'C', uniqueAxis: 'b',
        generators: ['-x,y,-z'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,y,0' },
          { letter: 'b', mult: 2, rep: '0,y,1/2' },
          { letter: 'c', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    6: {
      settings: [{
        id: 'P1m1', symbol: 'Pm', full: 'P 1 m 1', note: 'unique axis b', centring: 'P', uniqueAxis: 'b',
        generators: ['x,-y,z'],
        wyckoff: [
          { letter: 'a', mult: 1, rep: 'x,0,z' },
          { letter: 'b', mult: 1, rep: 'x,1/2,z' },
          { letter: 'c', mult: 2, rep: 'x,y,z' },
        ],
      }],
    },
    7: {
      settings: [{
        id: 'P1c1', symbol: 'Pc', full: 'P 1 c 1', note: 'unique axis b, cell choice 1', centring: 'P', uniqueAxis: 'b',
        generators: ['x,-y,z+1/2'],
        wyckoff: [{ letter: 'a', mult: 2, rep: 'x,y,z' }],
      }],
    },
    8: {
      settings: [{
        id: 'C1m1', symbol: 'Cm', full: 'C 1 m 1', note: 'unique axis b, cell choice 1', centring: 'C', uniqueAxis: 'b',
        generators: ['x,-y,z'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: 'x,0,z' },
          { letter: 'b', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    9: {
      settings: [{
        id: 'C1c1', symbol: 'Cc', full: 'C 1 c 1', note: 'unique axis b, cell choice 1', centring: 'C', uniqueAxis: 'b',
        generators: ['x,-y,z+1/2'],
        wyckoff: [{ letter: 'a', mult: 4, rep: 'x,y,z' }],
      }],
    },
    10: {
      settings: [{
        id: 'P12/m1', symbol: 'P2/m', full: 'P 1 2/m 1', note: 'unique axis b', centring: 'P', uniqueAxis: 'b',
        generators: ['-x,y,-z', '-x,-y,-z'],
        wyckoff: [
          { letter: 'a', mult: 1, rep: '0,0,0' },
          { letter: 'b', mult: 1, rep: '0,1/2,0' },
          { letter: 'c', mult: 1, rep: '0,0,1/2' },
          { letter: 'd', mult: 1, rep: '1/2,0,0' },
          { letter: 'e', mult: 1, rep: '1/2,1/2,0' },
          { letter: 'f', mult: 1, rep: '0,1/2,1/2' },
          { letter: 'g', mult: 1, rep: '1/2,0,1/2' },
          { letter: 'h', mult: 1, rep: '1/2,1/2,1/2' },
          { letter: 'i', mult: 2, rep: '0,y,0' },
          { letter: 'j', mult: 2, rep: '1/2,y,0' },
          { letter: 'k', mult: 2, rep: '0,y,1/2' },
          { letter: 'l', mult: 2, rep: '1/2,y,1/2' },
          { letter: 'm', mult: 2, rep: 'x,0,z' },
          { letter: 'n', mult: 2, rep: 'x,1/2,z' },
          { letter: 'o', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    11: {
      settings: [{
        id: 'P121/m1', symbol: 'P21/m', full: 'P 1 21/m 1', note: 'unique axis b', centring: 'P', uniqueAxis: 'b',
        generators: ['-x,y+1/2,-z', '-x,-y,-z'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,0,0' },
          { letter: 'b', mult: 2, rep: '1/2,0,0' },
          { letter: 'c', mult: 2, rep: '0,0,1/2' },
          { letter: 'd', mult: 2, rep: '1/2,0,1/2' },
          { letter: 'e', mult: 2, rep: 'x,1/4,z' },
          { letter: 'f', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    12: {
      settings: [{
        id: 'C12/m1', symbol: 'C2/m', full: 'C 1 2/m 1', note: 'unique axis b, cell choice 1', centring: 'C', uniqueAxis: 'b',
        generators: ['-x,y,-z', '-x,-y,-z'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,0,0' },
          { letter: 'b', mult: 2, rep: '0,1/2,0' },
          { letter: 'c', mult: 2, rep: '0,0,1/2' },
          { letter: 'd', mult: 2, rep: '0,1/2,1/2' },
          { letter: 'e', mult: 4, rep: '1/4,1/4,0' },
          { letter: 'f', mult: 4, rep: '1/4,1/4,1/2' },
          { letter: 'g', mult: 4, rep: '0,y,0' },
          { letter: 'h', mult: 4, rep: '0,y,1/2' },
          { letter: 'i', mult: 4, rep: 'x,0,z' },
          { letter: 'j', mult: 8, rep: 'x,y,z' },
        ],
      }],
    },
    13: {
      settings: [{
        id: 'P12/c1', symbol: 'P2/c', full: 'P 1 2/c 1', note: 'unique axis b, cell choice 1', centring: 'P', uniqueAxis: 'b',
        generators: ['-x,y,-z+1/2', '-x,-y,-z'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,0,0' },
          { letter: 'b', mult: 2, rep: '1/2,1/2,0' },
          { letter: 'c', mult: 2, rep: '0,1/2,0' },
          { letter: 'd', mult: 2, rep: '1/2,0,0' },
          { letter: 'e', mult: 2, rep: '0,y,1/4' },
          { letter: 'f', mult: 2, rep: '1/2,y,1/4' },
          { letter: 'g', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    14: {
      settings: [
        {
          id: 'P121/c1',
          symbol: 'P21/c',
          full: 'P 1 21/c 1',
          note: 'unique axis b, cell choice 1',
          centring: 'P',
          uniqueAxis: 'b',
          generators: ['-x,y+1/2,-z+1/2', '-x,-y,-z'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,0' },
            { letter: 'b', mult: 2, rep: '1/2,0,0' },
            { letter: 'c', mult: 2, rep: '0,0,1/2' },
            { letter: 'd', mult: 2, rep: '1/2,0,1/2' },
            { letter: 'e', mult: 4, rep: 'x,y,z' },
          ],
        },
        {
          id: 'P121/n1',
          symbol: 'P21/n',
          full: 'P 1 21/n 1',
          note: 'unique axis b, cell choice 2',
          centring: 'P',
          uniqueAxis: 'b',
          generators: ['-x+1/2,y+1/2,-z+1/2', '-x,-y,-z'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,0' },
            { letter: 'b', mult: 2, rep: '0,0,1/2' },
            { letter: 'c', mult: 2, rep: '1/2,0,1/2' },
            { letter: 'd', mult: 2, rep: '1/2,0,0' },
            { letter: 'e', mult: 4, rep: 'x,y,z' },
          ],
        },
        {
          id: 'P121/a1',
          symbol: 'P21/a',
          full: 'P 1 21/a 1',
          note: 'unique axis b, cell choice 3',
          centring: 'P',
          uniqueAxis: 'b',
          generators: ['-x+1/2,y+1/2,-z', '-x,-y,-z'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,0' },
            { letter: 'b', mult: 2, rep: '1/2,0,1/2' },
            { letter: 'c', mult: 2, rep: '1/2,0,0' },
            { letter: 'd', mult: 2, rep: '0,0,1/2' },
            { letter: 'e', mult: 4, rep: 'x,y,z' },
          ],
        },
      ],
    },
    15: {
      settings: [{
        id: 'C12/c1', symbol: 'C2/c', full: 'C 1 2/c 1', note: 'unique axis b, cell choice 1', centring: 'C', uniqueAxis: 'b',
        generators: ['-x,y,-z+1/2', '-x,-y,-z'],
        wyckoff: [
          { letter: 'a', mult: 4, rep: '0,0,0' },
          { letter: 'b', mult: 4, rep: '0,1/2,0' },
          { letter: 'c', mult: 4, rep: '1/4,1/4,0' },
          { letter: 'd', mult: 4, rep: '1/4,1/4,1/2' },
          { letter: 'e', mult: 4, rep: '0,y,1/4' },
          { letter: 'f', mult: 8, rep: 'x,y,z' },
        ],
      }],
    },
    16: {
      settings: [{
        id: 'P222', symbol: 'P222', full: 'P 2 2 2', note: 'standard setting', centring: 'P',
        generators: ['-x,-y,z', '-x,y,-z'],
        wyckoff: [
          { letter: 'a', mult: 1, rep: '0,0,0' },
          { letter: 'b', mult: 1, rep: '1/2,0,0' },
          { letter: 'c', mult: 1, rep: '0,1/2,0' },
          { letter: 'd', mult: 1, rep: '0,0,1/2' },
          { letter: 'e', mult: 1, rep: '1/2,1/2,0' },
          { letter: 'f', mult: 1, rep: '1/2,0,1/2' },
          { letter: 'g', mult: 1, rep: '0,1/2,1/2' },
          { letter: 'h', mult: 1, rep: '1/2,1/2,1/2' },
          { letter: 'i', mult: 2, rep: 'x,0,0' },
          { letter: 'j', mult: 2, rep: 'x,0,1/2' },
          { letter: 'k', mult: 2, rep: 'x,1/2,0' },
          { letter: 'l', mult: 2, rep: 'x,1/2,1/2' },
          { letter: 'm', mult: 2, rep: '0,y,0' },
          { letter: 'n', mult: 2, rep: '0,y,1/2' },
          { letter: 'o', mult: 2, rep: '1/2,y,0' },
          { letter: 'p', mult: 2, rep: '1/2,y,1/2' },
          { letter: 'q', mult: 2, rep: '0,0,z' },
          { letter: 'r', mult: 2, rep: '1/2,0,z' },
          { letter: 's', mult: 2, rep: '0,1/2,z' },
          { letter: 't', mult: 2, rep: '1/2,1/2,z' },
          { letter: 'u', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    17: {
      settings: [{
        id: 'P2221', symbol: 'P2221', full: 'P 2 2 21', note: 'standard setting', centring: 'P',
        generators: ['-x,-y,z+1/2', '-x,y,-z+1/2'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: 'x,0,0' },
          { letter: 'b', mult: 2, rep: 'x,1/2,0' },
          { letter: 'c', mult: 2, rep: '0,y,1/4' },
          { letter: 'd', mult: 2, rep: '1/2,y,1/4' },
          { letter: 'e', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    18: {
      settings: [{
        id: 'P21212', symbol: 'P21212', full: 'P 21 21 2', note: 'standard setting', centring: 'P',
        generators: ['-x,-y,z', '-x+1/2,y+1/2,-z'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,0,z' },
          { letter: 'b', mult: 2, rep: '0,1/2,z' },
          { letter: 'c', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    19: {
      settings: [{
        id: 'P212121', symbol: 'P212121', full: 'P 21 21 21', note: 'standard setting', centring: 'P',
        generators: ['-x+1/2,-y,z+1/2', '-x,y+1/2,-z+1/2'],
        wyckoff: [
          { letter: 'a', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    20: {
      settings: [{
        id: 'C2221', symbol: 'C2221', full: 'C 2 2 21', note: 'standard setting', centring: 'C',
        generators: ['-x,-y,z+1/2', '-x,y,-z+1/2'],
        wyckoff: [
          { letter: 'a', mult: 4, rep: 'x,0,0' },
          { letter: 'b', mult: 4, rep: '0,y,1/4' },
          { letter: 'c', mult: 8, rep: 'x,y,z' },
        ],
      }],
    },
    21: {
      settings: [{
        id: 'C222', symbol: 'C222', full: 'C 2 2 2', note: 'standard setting', centring: 'C',
        generators: ['-x,-y,z', '-x,y,-z'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,0,0' },
          { letter: 'b', mult: 2, rep: '0,1/2,0' },
          { letter: 'c', mult: 2, rep: '1/2,0,1/2' },
          { letter: 'd', mult: 2, rep: '0,0,1/2' },
          { letter: 'e', mult: 4, rep: 'x,0,0' },
          { letter: 'f', mult: 4, rep: 'x,0,1/2' },
          { letter: 'g', mult: 4, rep: '0,y,0' },
          { letter: 'h', mult: 4, rep: '0,y,1/2' },
          { letter: 'i', mult: 4, rep: '0,0,z' },
          { letter: 'j', mult: 4, rep: '0,1/2,z' },
          { letter: 'k', mult: 4, rep: '1/4,1/4,z' },
          { letter: 'l', mult: 8, rep: 'x,y,z' },
        ],
      }],
    },
    22: {
      settings: [{
        id: 'F222', symbol: 'F222', full: 'F 2 2 2', note: 'standard setting', centring: 'F',
        generators: ['-x,-y,z', '-x,y,-z'],
        conditions: { general: { hkl: 'h+k, h+l, k+l = 2n' } },
        wyckoff: [
          { letter: 'a', mult: 4, rep: '0,0,0' },
          { letter: 'b', mult: 4, rep: '0,0,1/2' },
          { letter: 'c', mult: 4, rep: '1/4,1/4,1/4' },
          { letter: 'd', mult: 4, rep: '1/4,1/4,3/4' },
          { letter: 'e', mult: 8, rep: 'x,0,0' },
          { letter: 'f', mult: 8, rep: '0,y,0' },
          { letter: 'g', mult: 8, rep: '0,0,z' },
          { letter: 'h', mult: 8, rep: '1/4,1/4,z' },
          { letter: 'i', mult: 8, rep: '1/4,y,1/4' },
          { letter: 'j', mult: 8, rep: 'x,1/4,1/4' },
          { letter: 'k', mult: 16, rep: 'x,y,z' },
        ],
      }],
    },
    23: {
      settings: [{
        id: 'I222', symbol: 'I222', full: 'I 2 2 2', note: 'standard setting', centring: 'I',
        generators: ['-x,-y,z', '-x,y,-z'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,0,0' },
          { letter: 'b', mult: 2, rep: '1/2,0,0' },
          { letter: 'c', mult: 2, rep: '0,0,1/2' },
          { letter: 'd', mult: 2, rep: '0,1/2,0' },
          { letter: 'e', mult: 4, rep: 'x,0,0' },
          { letter: 'f', mult: 4, rep: 'x,0,1/2' },
          { letter: 'g', mult: 4, rep: '0,y,0' },
          { letter: 'h', mult: 4, rep: '1/2,y,0' },
          { letter: 'i', mult: 4, rep: '0,0,z' },
          { letter: 'j', mult: 4, rep: '0,1/2,z' },
          { letter: 'k', mult: 8, rep: 'x,y,z' },
        ],
      }],
    },
    24: {
      settings: [{
        id: 'I212121', symbol: 'I212121', full: 'I 21 21 21', note: 'standard setting', centring: 'I',
        generators: ['-x+1/2,-y,z+1/2', '-x,y+1/2,-z+1/2'],
        wyckoff: [
          { letter: 'a', mult: 4, rep: 'x,0,1/4' },
          { letter: 'b', mult: 4, rep: '1/4,y,0' },
          { letter: 'c', mult: 4, rep: '0,1/4,z' },
          { letter: 'd', mult: 8, rep: 'x,y,z' },
        ],
      }],
    },
    25: {
      settings: [{
        id: 'Pmm2', symbol: 'Pmm2', full: 'P m m 2', note: 'standard setting', centring: 'P',
        generators: ['-x,-y,z', 'x,-y,z'],
        wyckoff: [
          { letter: 'a', mult: 1, rep: '0,0,z' },
          { letter: 'b', mult: 1, rep: '0,1/2,z' },
          { letter: 'c', mult: 1, rep: '1/2,0,z' },
          { letter: 'd', mult: 1, rep: '1/2,1/2,z' },
          { letter: 'e', mult: 2, rep: 'x,0,z' },
          { letter: 'f', mult: 2, rep: 'x,1/2,z' },
          { letter: 'g', mult: 2, rep: '0,y,z' },
          { letter: 'h', mult: 2, rep: '1/2,y,z' },
          { letter: 'i', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    26: {
      settings: [{
        id: 'Pmc21', symbol: 'Pmc21', full: 'P m c 21', note: 'standard setting', centring: 'P',
        generators: ['-x,-y,z+1/2', 'x,-y,z+1/2'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,y,z' },
          { letter: 'b', mult: 2, rep: '1/2,y,z' },
          { letter: 'c', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    27: {
      settings: [{
        id: 'Pcc2', symbol: 'Pcc2', full: 'P c c 2', note: 'standard setting', centring: 'P',
        generators: ['-x,-y,z', 'x,-y,z+1/2'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,0,z' },
          { letter: 'b', mult: 2, rep: '0,1/2,z' },
          { letter: 'c', mult: 2, rep: '1/2,0,z' },
          { letter: 'd', mult: 2, rep: '1/2,1/2,z' },
          { letter: 'e', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    28: {
      settings: [{
        id: 'Pma2', symbol: 'Pma2', full: 'P m a 2', note: 'standard setting', centring: 'P',
        generators: ['-x,-y,z', 'x+1/2,-y,z'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,0,z' },
          { letter: 'b', mult: 2, rep: '0,1/2,z' },
          { letter: 'c', mult: 2, rep: '1/4,y,z' },
          { letter: 'd', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    29: {
      settings: [{
        id: 'Pca21', symbol: 'Pca21', full: 'P c a 21', note: 'standard setting', centring: 'P',
        generators: ['-x,-y,z+1/2', 'x+1/2,-y,z'],
        wyckoff: [
          { letter: 'a', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    30: {
      settings: [{
        id: 'Pnc2', symbol: 'Pnc2', full: 'P n c 2', note: 'standard setting', centring: 'P',
        generators: ['-x,-y,z', 'x,-y+1/2,z+1/2'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,0,z' },
          { letter: 'b', mult: 2, rep: '1/2,0,z' },
          { letter: 'c', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    31: {
      settings: [{
        id: 'Pmn21', symbol: 'Pmn21', full: 'P m n 21', note: 'standard setting', centring: 'P',
        generators: ['-x+1/2,-y,z+1/2', 'x+1/2,-y,z+1/2'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,y,z' },
          { letter: 'b', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    32: {
      settings: [{
        id: 'Pba2', symbol: 'Pba2', full: 'P b a 2', note: 'standard setting', centring: 'P',
        generators: ['-x,-y,z', 'x+1/2,-y+1/2,z'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,0,z' },
          { letter: 'b', mult: 2, rep: '0,1/2,z' },
          { letter: 'c', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    33: {
      settings: [{
        id: 'Pna21', symbol: 'Pna21', full: 'P n a 21', note: 'standard setting', centring: 'P',
        generators: ['-x,-y,z+1/2', 'x+1/2,-y+1/2,z'],
        wyckoff: [
          { letter: 'a', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    34: {
      settings: [{
        id: 'Pnn2', symbol: 'Pnn2', full: 'P n n 2', note: 'standard setting', centring: 'P',
        generators: ['-x,-y,z', 'x+1/2,-y+1/2,z+1/2'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,0,z' },
          { letter: 'b', mult: 2, rep: '0,1/2,z' },
          { letter: 'c', mult: 4, rep: 'x,y,z' },
        ],
      }],
    },
    35: {
      settings: [{
        id: 'Cmm2', symbol: 'Cmm2', full: 'C m m 2', note: 'standard setting', centring: 'C',
        generators: ['-x,-y,z', 'x,-y,z'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,0,z' },
          { letter: 'b', mult: 2, rep: '0,1/2,z' },
          { letter: 'c', mult: 4, rep: '1/4,1/4,z' },
          { letter: 'd', mult: 4, rep: 'x,0,z' },
          { letter: 'e', mult: 4, rep: '0,y,z' },
          { letter: 'f', mult: 8, rep: 'x,y,z' },
        ],
      }],
    },
    36: {
      settings: [{
        id: 'Cmc21', symbol: 'Cmc21', full: 'C m c 21', note: 'standard setting', centring: 'C',
        generators: ['-x,-y,z+1/2', 'x,-y,z+1/2'],
        wyckoff: [
          { letter: 'a', mult: 4, rep: '0,y,z' },
          { letter: 'b', mult: 8, rep: 'x,y,z' },
        ],
      }],
    },
    37: {
      settings: [{
        id: 'Ccc2', symbol: 'Ccc2', full: 'C c c 2', note: 'standard setting', centring: 'C',
        generators: ['-x,-y,z', 'x,-y,z+1/2'],
        wyckoff: [
          { letter: 'a', mult: 4, rep: '0,0,z' },
          { letter: 'b', mult: 4, rep: '0,1/2,z' },
          { letter: 'c', mult: 4, rep: '1/4,1/4,z' },
          { letter: 'd', mult: 8, rep: 'x,y,z' },
        ],
      }],
    },
    38: {
      settings: [{
        id: 'Amm2', symbol: 'Amm2', full: 'A m m 2', note: 'standard setting', centring: 'A',
        generators: ['-x,-y,z', 'x,-y,z'],
        wyckoff: [
          { letter: 'a', mult: 2, rep: '0,0,z' },
          { letter: 'b', mult: 2, rep: '1/2,0,z' },
          { letter: 'c', mult: 4, rep: 'x,0,z' },
          { letter: 'd', mult: 4, rep: '0,y,z' },
          { letter: 'e', mult: 4, rep: '1/2,y,z' },
          { letter: 'f', mult: 8, rep: 'x,y,z' },
        ],
      }],
    },
    39: {
      settings: [{
        id: 'Aem2', symbol: 'Aem2', full: 'A e m 2', note: 'standard setting (formerly Abm2)', centring: 'A',
        generators: ['-x,-y,z', 'x,-y+1/2,z'],
        wyckoff: [
          { letter: 'a', mult: 4, rep: '0,0,z' },
          { letter: 'b', mult: 4, rep: '1/2,0,z' },
          { letter: 'c', mult: 4, rep: 'x,1/4,z' },
          { letter: 'd', mult: 8, rep: 'x,y,z' },
        ],
      }],
    },
    40: {
      settings: [{
        id: 'Ama2', symbol: 'Ama2', full: 'A m a 2', note: 'standard setting', centring: 'A',
        generators: ['-x,-y,z', 'x+1/2,-y,z'],
        wyckoff: [
          { letter: 'a', mult: 4, rep: '0,0,z' },
          { letter: 'b', mult: 4, rep: '1/4,y,z' },
          { letter: 'c', mult: 8, rep: 'x,y,z' },
        ],
      }],
    },
    41: {
      settings: [{
        id: 'Aea2', symbol: 'Aea2', full: 'A e a 2', note: 'standard setting (formerly Aba2)', centring: 'A',
        generators: ['-x,-y,z', 'x+1/2,-y+1/2,z'],
        conditions: { special: { a: 'hkl: h+k = 2n' } },
        wyckoff: [
          { letter: 'a', mult: 4, rep: '0,0,z' },
          { letter: 'b', mult: 8, rep: 'x,y,z' },
        ],
      }],
    },
    42: {
      settings: [{
        id: 'Fmm2', symbol: 'Fmm2', full: 'F m m 2', note: 'standard setting', centring: 'F',
        generators: ['-x,-y,z', 'x,-y,z'],
        conditions: { general: { hkl: 'h+k, h+l, k+l = 2n' } },
        wyckoff: [
          { letter: 'a', mult: 4, rep: '0,0,z' },
          { letter: 'b', mult: 8, rep: '1/4,1/4,z' },
          { letter: 'c', mult: 8, rep: '0,y,z' },
          { letter: 'd', mult: 8, rep: 'x,0,z' },
          { letter: 'e', mult: 16, rep: 'x,y,z' },
        ],
      }],
    },
    43: {
      settings: [{
        id: 'Fdd2', symbol: 'Fdd2', full: 'F d d 2', note: 'standard setting', centring: 'F',
        // (4) given explicitly so that its translation part is the one in the tables
        generators: ['-x,-y,z', 'x+1/4,-y+1/4,z+1/4', '-x+1/4,y+1/4,z+1/4'],
        conditions: {
          general: { hkl: 'h+k, h+l, k+l = 2n', '0kl': 'k+l = 4n, k, l = 2n', h0l: 'h+l = 4n, h, l = 2n' },
          special: { a: 'hkl: h = 2n+1 or h+k+l = 4n' },
        },
        wyckoff: [
          { letter: 'a', mult: 8, rep: '0,0,z' },
          { letter: 'b', mult: 16, rep: 'x,y,z' },
        ],
      }],
    },
    44: {
      settings: [
        {
          id: 'Imm2', symbol: 'Imm2', full: 'I m m 2', note: 'origin on mm2', centring: 'I',
          generators: ['-x,-y,z', 'x,-y,z', '-x,y,z'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,z' },
            { letter: 'b', mult: 2, rep: '0,1/2,z' },
            { letter: 'c', mult: 4, rep: 'x,0,z' },
            { letter: 'd', mult: 4, rep: '0,y,z' },
            { letter: 'e', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    45: {
      settings: [
        {
          id: 'Iba2', symbol: 'Iba2', full: 'I b a 2', note: 'origin on cc2', centring: 'I',
          generators: ['-x,-y,z', 'x+1/2,-y+1/2,z', '-x+1/2,y+1/2,z'],
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,z' },
            { letter: 'b', mult: 4, rep: '0,1/2,z' },
            { letter: 'c', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    46: {
      settings: [
        {
          id: 'Ima2', symbol: 'Ima2', full: 'I m a 2', note: 'origin on na2', centring: 'I',
          generators: ['-x,-y,z', 'x+1/2,-y,z', '-x+1/2,y,z'],
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,z' },
            { letter: 'b', mult: 4, rep: '1/4,y,z' },
            { letter: 'c', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    47: {
      settings: [
        {
          id: 'Pmmm', symbol: 'Pmmm', full: 'P 2/m 2/m 2/m', note: 'origin at mmm', centring: 'P',
          generators: ['-x,-y,z', '-x,y,-z', 'x,-y,-z', '-x,-y,-z', 'x,y,-z', 'x,-y,z', '-x,y,z'],
          wyckoff: [
            { letter: 'a', mult: 1, rep: '0,0,0' },
            { letter: 'b', mult: 1, rep: '1/2,0,0' },
            { letter: 'c', mult: 1, rep: '0,0,1/2' },
            { letter: 'd', mult: 1, rep: '1/2,0,1/2' },
            { letter: 'e', mult: 1, rep: '0,1/2,0' },
            { letter: 'f', mult: 1, rep: '1/2,1/2,0' },
            { letter: 'g', mult: 1, rep: '0,1/2,1/2' },
            { letter: 'h', mult: 1, rep: '1/2,1/2,1/2' },
            { letter: 'i', mult: 2, rep: 'x,0,0' },
            { letter: 'j', mult: 2, rep: 'x,0,1/2' },
            { letter: 'k', mult: 2, rep: 'x,1/2,0' },
            { letter: 'l', mult: 2, rep: 'x,1/2,1/2' },
            { letter: 'm', mult: 2, rep: '0,y,0' },
            { letter: 'n', mult: 2, rep: '0,y,1/2' },
            { letter: 'o', mult: 2, rep: '1/2,y,0' },
            { letter: 'p', mult: 2, rep: '1/2,y,1/2' },
            { letter: 'q', mult: 2, rep: '0,0,z' },
            { letter: 'r', mult: 2, rep: '0,1/2,z' },
            { letter: 's', mult: 2, rep: '1/2,0,z' },
            { letter: 't', mult: 2, rep: '1/2,1/2,z' },
            { letter: 'u', mult: 4, rep: '0,y,z' },
            { letter: 'v', mult: 4, rep: '1/2,y,z' },
            { letter: 'w', mult: 4, rep: 'x,0,z' },
            { letter: 'x', mult: 4, rep: 'x,1/2,z' },
            { letter: 'y', mult: 4, rep: 'x,y,0' },
            { letter: 'z', mult: 4, rep: 'x,y,1/2' },
            { letter: 'α', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    48: {
      settings: [
        {
          id: 'Pnnn:2', symbol: 'Pnnn', full: 'P 2/n 2/n 2/n', badge: 'origin 2', note: 'origin choice 2 (at 1̄)', centring: 'P',
          generators: ['-x+1/2,-y+1/2,z', '-x+1/2,y,-z+1/2', 'x,-y+1/2,-z+1/2', '-x,-y,-z', 'x+1/2,y+1/2,-z', 'x+1/2,-y,z+1/2', '-x,y+1/2,z+1/2'],
          conditions: { special: { e: 'hkl: h+k, h+l, k+l = 2n', f: 'hkl: h+k, h+l, k+l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 2, rep: '1/4,1/4,1/4' },
            { letter: 'b', mult: 2, rep: '3/4,1/4,1/4' },
            { letter: 'c', mult: 2, rep: '1/4,1/4,3/4' },
            { letter: 'd', mult: 2, rep: '1/4,3/4,1/4' },
            { letter: 'e', mult: 4, rep: '1/2,1/2,1/2' },
            { letter: 'f', mult: 4, rep: '0,0,0' },
            { letter: 'g', mult: 4, rep: 'x,1/4,1/4' },
            { letter: 'h', mult: 4, rep: 'x,1/4,3/4' },
            { letter: 'i', mult: 4, rep: '1/4,y,1/4' },
            { letter: 'j', mult: 4, rep: '3/4,y,1/4' },
            { letter: 'k', mult: 4, rep: '1/4,1/4,z' },
            { letter: 'l', mult: 4, rep: '1/4,3/4,z' },
            { letter: 'm', mult: 8, rep: 'x,y,z' },
          ],
        },
        {
          id: 'Pnnn:1', symbol: 'Pnnn', full: 'P 2/n 2/n 2/n', badge: 'origin 1', note: 'origin choice 1 (at 222)', centring: 'P',
          generators: ['-x,-y,z', '-x,y,-z', 'x,-y,-z', '-x+1/2,-y+1/2,-z+1/2', 'x+1/2,y+1/2,-z+1/2', 'x+1/2,-y+1/2,z+1/2', '-x+1/2,y+1/2,z+1/2'],
          conditions: { special: { e: 'hkl: h+k, h+l, k+l = 2n', f: 'hkl: h+k, h+l, k+l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,0' },
            { letter: 'b', mult: 2, rep: '1/2,0,0' },
            { letter: 'c', mult: 2, rep: '0,0,1/2' },
            { letter: 'd', mult: 2, rep: '0,1/2,0' },
            { letter: 'e', mult: 4, rep: '1/4,1/4,1/4' },
            { letter: 'f', mult: 4, rep: '3/4,3/4,3/4' },
            { letter: 'g', mult: 4, rep: 'x,0,0' },
            { letter: 'h', mult: 4, rep: 'x,0,1/2' },
            { letter: 'i', mult: 4, rep: '0,y,0' },
            { letter: 'j', mult: 4, rep: '1/2,y,0' },
            { letter: 'k', mult: 4, rep: '0,0,z' },
            { letter: 'l', mult: 4, rep: '0,1/2,z' },
            { letter: 'm', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    49: {
      settings: [
        {
          id: 'Pccm', symbol: 'Pccm', full: 'P 2/c 2/c 2/m', note: 'origin at 2/m', centring: 'P',
          generators: ['-x,-y,z', '-x,y,-z+1/2', 'x,-y,-z+1/2', '-x,-y,-z', 'x,y,-z', 'x,-y,z+1/2', '-x,y,z+1/2'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,0' },
            { letter: 'b', mult: 2, rep: '1/2,1/2,0' },
            { letter: 'c', mult: 2, rep: '0,1/2,0' },
            { letter: 'd', mult: 2, rep: '1/2,0,0' },
            { letter: 'e', mult: 2, rep: '0,0,1/4' },
            { letter: 'f', mult: 2, rep: '1/2,0,1/4' },
            { letter: 'g', mult: 2, rep: '0,1/2,1/4' },
            { letter: 'h', mult: 2, rep: '1/2,1/2,1/4' },
            { letter: 'i', mult: 4, rep: 'x,0,1/4' },
            { letter: 'j', mult: 4, rep: 'x,1/2,1/4' },
            { letter: 'k', mult: 4, rep: '0,y,1/4' },
            { letter: 'l', mult: 4, rep: '1/2,y,1/4' },
            { letter: 'm', mult: 4, rep: '0,0,z' },
            { letter: 'n', mult: 4, rep: '1/2,1/2,z' },
            { letter: 'o', mult: 4, rep: '0,1/2,z' },
            { letter: 'p', mult: 4, rep: '1/2,0,z' },
            { letter: 'q', mult: 4, rep: 'x,y,0' },
            { letter: 'r', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    50: {
      settings: [
        {
          id: 'Pban:2', symbol: 'Pban', full: 'P 2/b 2/a 2/n', badge: 'origin 2', note: 'origin choice 2 (at 1̄)', centring: 'P',
          generators: ['-x+1/2,-y+1/2,z', '-x+1/2,y,-z', 'x,-y+1/2,-z', '-x,-y,-z', 'x+1/2,y+1/2,-z', 'x+1/2,-y,z', '-x,y+1/2,z'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '1/4,1/4,0' },
            { letter: 'b', mult: 2, rep: '3/4,1/4,0' },
            { letter: 'c', mult: 2, rep: '3/4,1/4,1/2' },
            { letter: 'd', mult: 2, rep: '1/4,1/4,1/2' },
            { letter: 'e', mult: 4, rep: '0,0,0' },
            { letter: 'f', mult: 4, rep: '0,0,1/2' },
            { letter: 'g', mult: 4, rep: 'x,1/4,0' },
            { letter: 'h', mult: 4, rep: 'x,1/4,1/2' },
            { letter: 'i', mult: 4, rep: '1/4,y,0' },
            { letter: 'j', mult: 4, rep: '1/4,y,1/2' },
            { letter: 'k', mult: 4, rep: '1/4,1/4,z' },
            { letter: 'l', mult: 4, rep: '1/4,3/4,z' },
            { letter: 'm', mult: 8, rep: 'x,y,z' },
          ],
        },
        {
          id: 'Pban:1', symbol: 'Pban', full: 'P 2/b 2/a 2/n', badge: 'origin 1', note: 'origin choice 1 (at 222/n)', centring: 'P',
          generators: ['-x,-y,z', '-x,y,-z', 'x,-y,-z', '-x+1/2,-y+1/2,-z', 'x+1/2,y+1/2,-z', 'x+1/2,-y+1/2,z', '-x+1/2,y+1/2,z'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,0' },
            { letter: 'b', mult: 2, rep: '1/2,0,0' },
            { letter: 'c', mult: 2, rep: '1/2,0,1/2' },
            { letter: 'd', mult: 2, rep: '0,0,1/2' },
            { letter: 'e', mult: 4, rep: '1/4,1/4,0' },
            { letter: 'f', mult: 4, rep: '1/4,1/4,1/2' },
            { letter: 'g', mult: 4, rep: 'x,0,0' },
            { letter: 'h', mult: 4, rep: 'x,0,1/2' },
            { letter: 'i', mult: 4, rep: '0,y,0' },
            { letter: 'j', mult: 4, rep: '0,y,1/2' },
            { letter: 'k', mult: 4, rep: '0,0,z' },
            { letter: 'l', mult: 4, rep: '0,1/2,z' },
            { letter: 'm', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    51: {
      settings: [
        {
          id: 'Pmma', symbol: 'Pmma', full: 'P 21/m 2/m 2/a', note: 'origin at 2/m', centring: 'P',
          generators: ['-x+1/2,-y,z', '-x,y,-z', 'x+1/2,-y,-z', '-x,-y,-z', 'x+1/2,y,-z', 'x,-y,z', '-x+1/2,y,z'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,0' },
            { letter: 'b', mult: 2, rep: '0,1/2,0' },
            { letter: 'c', mult: 2, rep: '0,0,1/2' },
            { letter: 'd', mult: 2, rep: '0,1/2,1/2' },
            { letter: 'e', mult: 2, rep: '1/4,0,z' },
            { letter: 'f', mult: 2, rep: '1/4,1/2,z' },
            { letter: 'g', mult: 4, rep: '0,y,0' },
            { letter: 'h', mult: 4, rep: '0,y,1/2' },
            { letter: 'i', mult: 4, rep: 'x,0,z' },
            { letter: 'j', mult: 4, rep: 'x,1/2,z' },
            { letter: 'k', mult: 4, rep: '1/4,y,z' },
            { letter: 'l', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    52: {
      settings: [
        {
          id: 'Pnna', symbol: 'Pnna', full: 'P 2/n 21/n 2/a', note: 'origin at 1̄', centring: 'P',
          generators: ['-x+1/2,-y,z', '-x+1/2,y+1/2,-z+1/2', 'x,-y+1/2,-z+1/2', '-x,-y,-z', 'x+1/2,y,-z', 'x+1/2,-y+1/2,z+1/2', '-x,y+1/2,z+1/2'],
          conditions: { special: { a: 'hkl: h, k+l = 2n', b: 'hkl: h, k+l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,0' },
            { letter: 'b', mult: 4, rep: '0,0,1/2' },
            { letter: 'c', mult: 4, rep: '1/4,0,z' },
            { letter: 'd', mult: 4, rep: 'x,1/4,1/4' },
            { letter: 'e', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    53: {
      settings: [
        {
          id: 'Pmna', symbol: 'Pmna', full: 'P 2/m 2/n 21/a', note: 'origin at 2/m', centring: 'P',
          generators: ['-x+1/2,-y,z+1/2', '-x+1/2,y,-z+1/2', 'x,-y,-z', '-x,-y,-z', 'x+1/2,y,-z+1/2', 'x+1/2,-y,z+1/2', '-x,y,z'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,0' },
            { letter: 'b', mult: 2, rep: '1/2,0,0' },
            { letter: 'c', mult: 2, rep: '1/2,1/2,0' },
            { letter: 'd', mult: 2, rep: '0,1/2,0' },
            { letter: 'e', mult: 4, rep: 'x,0,0' },
            { letter: 'f', mult: 4, rep: 'x,1/2,0' },
            { letter: 'g', mult: 4, rep: '1/4,y,1/4' },
            { letter: 'h', mult: 4, rep: '0,y,z' },
            { letter: 'i', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    54: {
      settings: [
        {
          id: 'Pcca', symbol: 'Pcca', full: 'P 21/c 2/c 2/a', note: 'origin at 1̄', centring: 'P',
          generators: ['-x+1/2,-y,z', '-x,y,-z+1/2', 'x+1/2,-y,-z+1/2', '-x,-y,-z', 'x+1/2,y,-z', 'x,-y,z+1/2', '-x+1/2,y,z+1/2'],
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,0' },
            { letter: 'b', mult: 4, rep: '0,1/2,0' },
            { letter: 'c', mult: 4, rep: '0,y,1/4' },
            { letter: 'd', mult: 4, rep: '1/4,0,z' },
            { letter: 'e', mult: 4, rep: '1/4,1/2,z' },
            { letter: 'f', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    55: {
      settings: [
        {
          id: 'Pbam', symbol: 'Pbam', full: 'P 21/b 21/a 2/m', note: 'origin at 2/m', centring: 'P',
          generators: ['-x,-y,z', '-x+1/2,y+1/2,-z', 'x+1/2,-y+1/2,-z', '-x,-y,-z', 'x,y,-z', 'x+1/2,-y+1/2,z', '-x+1/2,y+1/2,z'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,0' },
            { letter: 'b', mult: 2, rep: '0,0,1/2' },
            { letter: 'c', mult: 2, rep: '0,1/2,0' },
            { letter: 'd', mult: 2, rep: '0,1/2,1/2' },
            { letter: 'e', mult: 4, rep: '0,0,z' },
            { letter: 'f', mult: 4, rep: '0,1/2,z' },
            { letter: 'g', mult: 4, rep: 'x,y,0' },
            { letter: 'h', mult: 4, rep: 'x,y,1/2' },
            { letter: 'i', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    56: {
      settings: [
        {
          id: 'Pccn', symbol: 'Pccn', full: 'P 21/c 21/c 2/n', note: 'origin at 1̄', centring: 'P',
          generators: ['-x+1/2,-y+1/2,z', '-x,y+1/2,-z+1/2', 'x+1/2,-y,-z+1/2', '-x,-y,-z', 'x+1/2,y+1/2,-z', 'x,-y+1/2,z+1/2', '-x+1/2,y,z+1/2'],
          conditions: { special: { a: 'hkl: h+k, h+l, k+l = 2n', b: 'hkl: h+k, h+l, k+l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,0' },
            { letter: 'b', mult: 4, rep: '0,0,1/2' },
            { letter: 'c', mult: 4, rep: '1/4,1/4,z' },
            { letter: 'd', mult: 4, rep: '1/4,3/4,z' },
            { letter: 'e', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    57: {
      settings: [
        {
          id: 'Pbcm', symbol: 'Pbcm', full: 'P 2/b 21/c 21/m', note: 'origin at 1̄', centring: 'P',
          generators: ['-x,-y,z+1/2', '-x,y+1/2,-z+1/2', 'x,-y+1/2,-z', '-x,-y,-z', 'x,y,-z+1/2', 'x,-y+1/2,z+1/2', '-x,y+1/2,z'],
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,0' },
            { letter: 'b', mult: 4, rep: '1/2,0,0' },
            { letter: 'c', mult: 4, rep: 'x,1/4,0' },
            { letter: 'd', mult: 4, rep: 'x,y,1/4' },
            { letter: 'e', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    58: {
      settings: [
        {
          id: 'Pnnm', symbol: 'Pnnm', full: 'P 21/n 21/n 2/m', note: 'origin at 2/m', centring: 'P',
          generators: ['-x,-y,z', '-x+1/2,y+1/2,-z+1/2', 'x+1/2,-y+1/2,-z+1/2', '-x,-y,-z', 'x,y,-z', 'x+1/2,-y+1/2,z+1/2', '-x+1/2,y+1/2,z+1/2'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,0' },
            { letter: 'b', mult: 2, rep: '0,0,1/2' },
            { letter: 'c', mult: 2, rep: '0,1/2,0' },
            { letter: 'd', mult: 2, rep: '0,1/2,1/2' },
            { letter: 'e', mult: 4, rep: '0,0,z' },
            { letter: 'f', mult: 4, rep: '0,1/2,z' },
            { letter: 'g', mult: 4, rep: 'x,y,0' },
            { letter: 'h', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    59: {
      settings: [
        {
          id: 'Pmmn:2', symbol: 'Pmmn', full: 'P 21/m 21/m 2/n', badge: 'origin 2', note: 'origin choice 2 (at 1̄)', centring: 'P',
          generators: ['-x+1/2,-y+1/2,z', '-x,y+1/2,-z', 'x+1/2,-y,-z', '-x,-y,-z', 'x+1/2,y+1/2,-z', 'x,-y+1/2,z', '-x+1/2,y,z'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '1/4,1/4,z' },
            { letter: 'b', mult: 2, rep: '1/4,3/4,z' },
            { letter: 'c', mult: 4, rep: '0,0,0' },
            { letter: 'd', mult: 4, rep: '0,0,1/2' },
            { letter: 'e', mult: 4, rep: '1/4,y,z' },
            { letter: 'f', mult: 4, rep: 'x,1/4,z' },
            { letter: 'g', mult: 8, rep: 'x,y,z' },
          ],
        },
        {
          id: 'Pmmn:1', symbol: 'Pmmn', full: 'P 21/m 21/m 2/n', badge: 'origin 1', note: 'origin choice 1 (at mm2/n)', centring: 'P',
          generators: ['-x,-y,z', '-x+1/2,y+1/2,-z', 'x+1/2,-y+1/2,-z', '-x+1/2,-y+1/2,-z', 'x+1/2,y+1/2,-z', 'x,-y,z', '-x,y,z'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,z' },
            { letter: 'b', mult: 2, rep: '0,1/2,z' },
            { letter: 'c', mult: 4, rep: '1/4,1/4,0' },
            { letter: 'd', mult: 4, rep: '1/4,1/4,1/2' },
            { letter: 'e', mult: 4, rep: '0,y,z' },
            { letter: 'f', mult: 4, rep: 'x,0,z' },
            { letter: 'g', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    60: {
      settings: [
        {
          id: 'Pbcn', symbol: 'Pbcn', full: 'P 21/b 2/c 21/n', note: 'origin at 1̄', centring: 'P',
          generators: ['-x+1/2,-y+1/2,z+1/2', '-x,y,-z+1/2', 'x+1/2,-y+1/2,-z', '-x,-y,-z', 'x+1/2,y+1/2,-z+1/2', 'x,-y,z+1/2', '-x+1/2,y+1/2,z'],
          conditions: { special: { a: 'hkl: h+k, l = 2n', b: 'hkl: h+k, l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,0' },
            { letter: 'b', mult: 4, rep: '0,1/2,0' },
            { letter: 'c', mult: 4, rep: '0,y,1/4' },
            { letter: 'd', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    61: {
      settings: [
        {
          id: 'Pbca', symbol: 'Pbca', full: 'P 21/b 21/c 21/a', note: 'origin at 1̄', centring: 'P',
          generators: ['-x+1/2,-y,z+1/2', '-x,y+1/2,-z+1/2', 'x+1/2,-y+1/2,-z', '-x,-y,-z', 'x+1/2,y,-z+1/2', 'x,-y+1/2,z+1/2', '-x+1/2,y+1/2,z'],
          conditions: { special: { a: 'hkl: h+k, h+l, k+l = 2n', b: 'hkl: h+k, h+l, k+l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,0' },
            { letter: 'b', mult: 4, rep: '0,0,1/2' },
            { letter: 'c', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    62: {
      settings: [
        {
          id: 'Pnma', symbol: 'Pnma', full: 'P 21/n 21/m 21/a', note: 'origin at 1̄', centring: 'P',
          generators: ['-x+1/2,-y,z+1/2', '-x,y+1/2,-z', 'x+1/2,-y+1/2,-z+1/2', '-x,-y,-z', 'x+1/2,y,-z+1/2', 'x,-y+1/2,z', '-x+1/2,y+1/2,z+1/2'],
          conditions: { special: { a: 'hkl: h+l, k = 2n', b: 'hkl: h+l, k = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,0' },
            { letter: 'b', mult: 4, rep: '0,0,1/2' },
            { letter: 'c', mult: 4, rep: 'x,1/4,z' },
            { letter: 'd', mult: 8, rep: 'x,y,z' },
          ],
        },
      ],
    },
    63: {
      settings: [
        {
          id: 'Cmcm', symbol: 'Cmcm', full: 'C 2/m 2/c 21/m', note: 'origin at 2/m', centring: 'C',
          generators: ['-x,-y,z+1/2', '-x,y,-z+1/2', 'x,-y,-z', '-x,-y,-z', 'x,y,-z+1/2', 'x,-y,z+1/2', '-x,y,z'],
          conditions: { special: { d: 'hkl: k, l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,0' },
            { letter: 'b', mult: 4, rep: '0,1/2,0' },
            { letter: 'c', mult: 4, rep: '0,y,1/4' },
            { letter: 'd', mult: 8, rep: '1/4,1/4,0' },
            { letter: 'e', mult: 8, rep: 'x,0,0' },
            { letter: 'f', mult: 8, rep: '0,y,z' },
            { letter: 'g', mult: 8, rep: 'x,y,1/4' },
            { letter: 'h', mult: 16, rep: 'x,y,z' },
          ],
        },
      ],
    },
    64: {
      settings: [
        {
          id: 'Cmce', symbol: 'Cmce', full: 'C 2/m 2/c 21/e', note: 'origin at 2/m (former symbol Cmca)', centring: 'C',
          generators: ['-x,-y+1/2,z+1/2', '-x,y+1/2,-z+1/2', 'x,-y,-z', '-x,-y,-z', 'x,y+1/2,-z+1/2', 'x,-y+1/2,z+1/2', '-x,y,z'],
          conditions: { special: { c: 'hkl: k, l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,0' },
            { letter: 'b', mult: 4, rep: '1/2,0,0' },
            { letter: 'c', mult: 8, rep: '1/4,1/4,0' },
            { letter: 'd', mult: 8, rep: 'x,0,0' },
            { letter: 'e', mult: 8, rep: '1/4,y,1/4' },
            { letter: 'f', mult: 8, rep: '0,y,z' },
            { letter: 'g', mult: 16, rep: 'x,y,z' },
          ],
        },
      ],
    },
    65: {
      settings: [
        {
          id: 'Cmmm', symbol: 'Cmmm', full: 'C 2/m 2/m 2/m', note: 'origin at mmm', centring: 'C',
          generators: ['-x,-y,z', '-x,y,-z', 'x,-y,-z', '-x,-y,-z', 'x,y,-z', 'x,-y,z', '-x,y,z'],
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,0' },
            { letter: 'b', mult: 2, rep: '1/2,0,0' },
            { letter: 'c', mult: 2, rep: '1/2,0,1/2' },
            { letter: 'd', mult: 2, rep: '0,0,1/2' },
            { letter: 'e', mult: 4, rep: '1/4,1/4,0' },
            { letter: 'f', mult: 4, rep: '1/4,1/4,1/2' },
            { letter: 'g', mult: 4, rep: 'x,0,0' },
            { letter: 'h', mult: 4, rep: 'x,0,1/2' },
            { letter: 'i', mult: 4, rep: '0,y,0' },
            { letter: 'j', mult: 4, rep: '0,y,1/2' },
            { letter: 'k', mult: 4, rep: '0,0,z' },
            { letter: 'l', mult: 4, rep: '0,1/2,z' },
            { letter: 'm', mult: 8, rep: '1/4,1/4,z' },
            { letter: 'n', mult: 8, rep: '0,y,z' },
            { letter: 'o', mult: 8, rep: 'x,0,z' },
            { letter: 'p', mult: 8, rep: 'x,y,0' },
            { letter: 'q', mult: 8, rep: 'x,y,1/2' },
            { letter: 'r', mult: 16, rep: 'x,y,z' },
          ],
        },
      ],
    },
    66: {
      settings: [
        {
          id: 'Cccm', symbol: 'Cccm', full: 'C 2/c 2/c 2/m', note: 'origin at 2/m', centring: 'C',
          generators: ['-x,-y,z', '-x,y,-z+1/2', 'x,-y,-z+1/2', '-x,-y,-z', 'x,y,-z', 'x,-y,z+1/2', '-x,y,z+1/2'],
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,1/4' },
            { letter: 'b', mult: 4, rep: '0,1/2,1/4' },
            { letter: 'c', mult: 4, rep: '0,0,0' },
            { letter: 'd', mult: 4, rep: '0,1/2,0' },
            { letter: 'e', mult: 4, rep: '1/4,1/4,0' },
            { letter: 'f', mult: 4, rep: '1/4,3/4,0' },
            { letter: 'g', mult: 8, rep: 'x,0,1/4' },
            { letter: 'h', mult: 8, rep: '0,y,1/4' },
            { letter: 'i', mult: 8, rep: '0,0,z' },
            { letter: 'j', mult: 8, rep: '0,1/2,z' },
            { letter: 'k', mult: 8, rep: '1/4,1/4,z' },
            { letter: 'l', mult: 8, rep: 'x,y,0' },
            { letter: 'm', mult: 16, rep: 'x,y,z' },
          ],
        },
      ],
    },
    67: {
      settings: [
        {
          id: 'Cmme', symbol: 'Cmme', full: 'C 2/m 2/m 2/e', note: 'origin at 2/m (former symbol Cmma)', centring: 'C',
          generators: ['-x,-y+1/2,z', '-x,y+1/2,-z', 'x,-y,-z', '-x,-y,-z', 'x,y+1/2,-z', 'x,-y+1/2,z', '-x,y,z'],
          wyckoff: [
            { letter: 'a', mult: 4, rep: '1/4,0,0' },
            { letter: 'b', mult: 4, rep: '1/4,0,1/2' },
            { letter: 'c', mult: 4, rep: '0,0,0' },
            { letter: 'd', mult: 4, rep: '0,0,1/2' },
            { letter: 'e', mult: 4, rep: '1/4,1/4,0' },
            { letter: 'f', mult: 4, rep: '1/4,1/4,1/2' },
            { letter: 'g', mult: 4, rep: '0,1/4,z' },
            { letter: 'h', mult: 8, rep: 'x,0,0' },
            { letter: 'i', mult: 8, rep: 'x,0,1/2' },
            { letter: 'j', mult: 8, rep: '1/4,y,0' },
            { letter: 'k', mult: 8, rep: '1/4,y,1/2' },
            { letter: 'l', mult: 8, rep: '1/4,0,z' },
            { letter: 'm', mult: 8, rep: '0,y,z' },
            { letter: 'n', mult: 8, rep: 'x,1/4,z' },
            { letter: 'o', mult: 16, rep: 'x,y,z' },
          ],
        },
      ],
    },
    68: {
      settings: [
        {
          id: 'Ccce:2', symbol: 'Ccce', full: 'C 2/c 2/c 2/e', badge: 'origin 2', note: 'origin choice 2 (at 1̄; former symbol Ccca)', centring: 'C',
          generators: ['-x+1/2,-y,z', '-x,y,-z+1/2', 'x+1/2,-y,-z+1/2', '-x,-y,-z', 'x+1/2,y,-z', 'x,-y,z+1/2', '-x+1/2,y,z+1/2'],
          conditions: { special: { c: 'hkl: k, l = 2n', d: 'hkl: k, l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,1/4,1/4' },
            { letter: 'b', mult: 4, rep: '0,1/4,3/4' },
            { letter: 'c', mult: 8, rep: '1/4,3/4,0' },
            { letter: 'd', mult: 8, rep: '0,0,0' },
            { letter: 'e', mult: 8, rep: 'x,1/4,1/4' },
            { letter: 'f', mult: 8, rep: '0,y,1/4' },
            { letter: 'g', mult: 8, rep: '0,1/4,z' },
            { letter: 'h', mult: 8, rep: '1/4,0,z' },
            { letter: 'i', mult: 16, rep: 'x,y,z' },
          ],
        },
        {
          id: 'Ccce:1', symbol: 'Ccce', full: 'C 2/c 2/c 2/e', badge: 'origin 1', note: 'origin choice 1 (at 222; former symbol Ccca)', centring: 'C',
          generators: ['-x+1/2,-y+1/2,z', '-x,y,-z', 'x+1/2,-y+1/2,-z', '-x,-y+1/2,-z+1/2', 'x+1/2,y,-z+1/2', 'x,-y+1/2,z+1/2', '-x+1/2,y,z+1/2'],
          conditions: { special: { c: 'hkl: k, l = 2n', d: 'hkl: k, l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,0' },
            { letter: 'b', mult: 4, rep: '0,0,1/2' },
            { letter: 'c', mult: 8, rep: '1/4,0,1/4' },
            { letter: 'd', mult: 8, rep: '0,1/4,1/4' },
            { letter: 'e', mult: 8, rep: 'x,0,0' },
            { letter: 'f', mult: 8, rep: '0,y,0' },
            { letter: 'g', mult: 8, rep: '0,0,z' },
            { letter: 'h', mult: 8, rep: '1/4,1/4,z' },
            { letter: 'i', mult: 16, rep: 'x,y,z' },
          ],
        },
      ],
    },
    69: {
      settings: [
        {
          id: 'Fmmm', symbol: 'Fmmm', full: 'F 2/m 2/m 2/m', note: 'origin at mmm', centring: 'F',
          generators: ['-x,-y,z', '-x,y,-z', 'x,-y,-z', '-x,-y,-z', 'x,y,-z', 'x,-y,z', '-x,y,z'],
          conditions: { general: { hkl: 'h+k, h+l, k+l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,0' },
            { letter: 'b', mult: 4, rep: '0,0,1/2' },
            { letter: 'c', mult: 8, rep: '0,1/4,1/4' },
            { letter: 'd', mult: 8, rep: '1/4,0,1/4' },
            { letter: 'e', mult: 8, rep: '1/4,1/4,0' },
            { letter: 'f', mult: 8, rep: '1/4,1/4,1/4' },
            { letter: 'g', mult: 8, rep: 'x,0,0' },
            { letter: 'h', mult: 8, rep: '0,y,0' },
            { letter: 'i', mult: 8, rep: '0,0,z' },
            { letter: 'j', mult: 16, rep: '1/4,1/4,z' },
            { letter: 'k', mult: 16, rep: '1/4,y,1/4' },
            { letter: 'l', mult: 16, rep: 'x,1/4,1/4' },
            { letter: 'm', mult: 16, rep: '0,y,z' },
            { letter: 'n', mult: 16, rep: 'x,0,z' },
            { letter: 'o', mult: 16, rep: 'x,y,0' },
            { letter: 'p', mult: 32, rep: 'x,y,z' },
          ],
        },
      ],
    },
    70: {
      settings: [
        {
          id: 'Fddd:2', symbol: 'Fddd', full: 'F 2/d 2/d 2/d', badge: 'origin 2', note: 'origin choice 2 (at 1̄)', centring: 'F',
          generators: ['-x+3/4,-y+3/4,z', '-x+3/4,y,-z+3/4', 'x,-y+3/4,-z+3/4', '-x,-y,-z', 'x+1/4,y+1/4,-z', 'x+1/4,-y,z+1/4', '-x,y+1/4,z+1/4'],
          conditions: { general: { hkl: 'h+k, h+l, k+l = 2n', '0kl': 'k+l = 4n, k, l = 2n', h0l: 'h+l = 4n, h, l = 2n', hk0: 'h+k = 4n, h, k = 2n' }, special: { a: 'hkl: h = 2n+1 or h+k+l = 4n', b: 'hkl: h = 2n+1 or h+k+l = 4n', c: 'hkl: h = 2n+1 or h, k, l = 4n+2 or h, k, l = 4n', d: 'hkl: h = 2n+1 or h, k, l = 4n+2 or h, k, l = 4n', e: 'hkl: h = 2n+1 or h+k+l = 4n', f: 'hkl: h = 2n+1 or h+k+l = 4n', g: 'hkl: h = 2n+1 or h+k+l = 4n' } },
          wyckoff: [
            { letter: 'a', mult: 8, rep: '1/8,1/8,1/8' },
            { letter: 'b', mult: 8, rep: '1/8,1/8,5/8' },
            { letter: 'c', mult: 16, rep: '0,0,0' },
            { letter: 'd', mult: 16, rep: '1/2,1/2,1/2' },
            { letter: 'e', mult: 16, rep: 'x,1/8,1/8' },
            { letter: 'f', mult: 16, rep: '1/8,y,1/8' },
            { letter: 'g', mult: 16, rep: '1/8,1/8,z' },
            { letter: 'h', mult: 32, rep: 'x,y,z' },
          ],
        },
        {
          id: 'Fddd:1', symbol: 'Fddd', full: 'F 2/d 2/d 2/d', badge: 'origin 1', note: 'origin choice 1 (at 222)', centring: 'F',
          generators: ['-x,-y,z', '-x,y,-z', 'x,-y,-z', '-x+1/4,-y+1/4,-z+1/4', 'x+1/4,y+1/4,-z+1/4', 'x+1/4,-y+1/4,z+1/4', '-x+1/4,y+1/4,z+1/4'],
          conditions: { general: { hkl: 'h+k, h+l, k+l = 2n', '0kl': 'k+l = 4n, k, l = 2n', h0l: 'h+l = 4n, h, l = 2n', hk0: 'h+k = 4n, h, k = 2n' }, special: { a: 'hkl: h = 2n+1 or h+k+l = 4n', b: 'hkl: h = 2n+1 or h+k+l = 4n', c: 'hkl: h = 2n+1 or h, k, l = 4n+2 or h, k, l = 4n', d: 'hkl: h = 2n+1 or h, k, l = 4n+2 or h, k, l = 4n', e: 'hkl: h = 2n+1 or h+k+l = 4n', f: 'hkl: h = 2n+1 or h+k+l = 4n', g: 'hkl: h = 2n+1 or h+k+l = 4n' } },
          wyckoff: [
            { letter: 'a', mult: 8, rep: '0,0,0' },
            { letter: 'b', mult: 8, rep: '0,0,1/2' },
            { letter: 'c', mult: 16, rep: '1/8,1/8,1/8' },
            { letter: 'd', mult: 16, rep: '5/8,5/8,5/8' },
            { letter: 'e', mult: 16, rep: 'x,0,0' },
            { letter: 'f', mult: 16, rep: '0,y,0' },
            { letter: 'g', mult: 16, rep: '0,0,z' },
            { letter: 'h', mult: 32, rep: 'x,y,z' },
          ],
        },
      ],
    },
    71: {
      settings: [
        {
          id: 'Immm', symbol: 'Immm', full: 'I 2/m 2/m 2/m', note: 'origin at mmm', centring: 'I',
          generators: ['-x,-y,z', '-x,y,-z', 'x,-y,-z', '-x,-y,-z', 'x,y,-z', 'x,-y,z', '-x,y,z'],
          conditions: { special: { k: 'hkl: k, l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 2, rep: '0,0,0' },
            { letter: 'b', mult: 2, rep: '0,1/2,1/2' },
            { letter: 'c', mult: 2, rep: '1/2,1/2,0' },
            { letter: 'd', mult: 2, rep: '1/2,0,1/2' },
            { letter: 'e', mult: 4, rep: 'x,0,0' },
            { letter: 'f', mult: 4, rep: 'x,1/2,0' },
            { letter: 'g', mult: 4, rep: '0,y,0' },
            { letter: 'h', mult: 4, rep: '0,y,1/2' },
            { letter: 'i', mult: 4, rep: '0,0,z' },
            { letter: 'j', mult: 4, rep: '1/2,0,z' },
            { letter: 'k', mult: 8, rep: '1/4,1/4,1/4' },
            { letter: 'l', mult: 8, rep: '0,y,z' },
            { letter: 'm', mult: 8, rep: 'x,0,z' },
            { letter: 'n', mult: 8, rep: 'x,y,0' },
            { letter: 'o', mult: 16, rep: 'x,y,z' },
          ],
        },
      ],
    },
    72: {
      settings: [
        {
          id: 'Ibam', symbol: 'Ibam', full: 'I 2/b 2/a 2/m', note: 'origin at 2/m', centring: 'I',
          generators: ['-x,-y,z', '-x+1/2,y+1/2,-z', 'x+1/2,-y+1/2,-z', '-x,-y,-z', 'x,y,-z', 'x+1/2,-y+1/2,z', '-x+1/2,y+1/2,z'],
          conditions: { special: { e: 'hkl: k, l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,1/4' },
            { letter: 'b', mult: 4, rep: '1/2,0,1/4' },
            { letter: 'c', mult: 4, rep: '0,0,0' },
            { letter: 'd', mult: 4, rep: '1/2,0,0' },
            { letter: 'e', mult: 8, rep: '1/4,1/4,1/4' },
            { letter: 'f', mult: 8, rep: 'x,0,1/4' },
            { letter: 'g', mult: 8, rep: '0,y,1/4' },
            { letter: 'h', mult: 8, rep: '0,0,z' },
            { letter: 'i', mult: 8, rep: '0,1/2,z' },
            { letter: 'j', mult: 8, rep: 'x,y,0' },
            { letter: 'k', mult: 16, rep: 'x,y,z' },
          ],
        },
      ],
    },
    73: {
      settings: [
        {
          id: 'Ibca', symbol: 'Ibca', full: 'I 21/b 21/c 21/a', note: 'origin at 1̄', centring: 'I',
          generators: ['-x+1/2,-y,z+1/2', '-x,y+1/2,-z+1/2', 'x+1/2,-y+1/2,-z', '-x,-y,-z', 'x+1/2,y,-z+1/2', 'x,-y+1/2,z+1/2', '-x+1/2,y+1/2,z'],
          conditions: { special: { a: 'hkl: k, l = 2n', b: 'hkl: k, l = 2n' } },
          wyckoff: [
            { letter: 'a', mult: 8, rep: '0,0,0' },
            { letter: 'b', mult: 8, rep: '1/4,1/4,1/4' },
            { letter: 'c', mult: 8, rep: 'x,0,1/4' },
            { letter: 'd', mult: 8, rep: '1/4,y,0' },
            { letter: 'e', mult: 8, rep: '0,1/4,z' },
            { letter: 'f', mult: 16, rep: 'x,y,z' },
          ],
        },
      ],
    },
    74: {
      settings: [
        {
          id: 'Imma', symbol: 'Imma', full: 'I 21/m 21/m 21/a', note: 'origin at 2/m', centring: 'I',
          generators: ['-x,-y+1/2,z', '-x,y+1/2,-z', 'x,-y,-z', '-x,-y,-z', 'x,y+1/2,-z', 'x,-y+1/2,z', '-x,y,z'],
          wyckoff: [
            { letter: 'a', mult: 4, rep: '0,0,0' },
            { letter: 'b', mult: 4, rep: '0,0,1/2' },
            { letter: 'c', mult: 4, rep: '1/4,1/4,1/4' },
            { letter: 'd', mult: 4, rep: '1/4,1/4,3/4' },
            { letter: 'e', mult: 4, rep: '0,1/4,z' },
            { letter: 'f', mult: 8, rep: 'x,0,0' },
            { letter: 'g', mult: 8, rep: '1/4,y,1/4' },
            { letter: 'h', mult: 8, rep: '0,y,z' },
            { letter: 'i', mult: 8, rep: 'x,1/4,z' },
            { letter: 'j', mult: 16, rep: 'x,y,z' },
          ],
        },
      ],
    },
  };

  SGX.data = {
    catalogue: CATALOGUE.map(([number, symbol, pointGroup]) => ({
      number, symbol, pointGroup,
      full: fullSymbol(number, symbol),
      system: systemOf(number),
      laue: LAUE[pointGroup],
      available: !!DETAIL[number],
      settings: DETAIL[number] ? DETAIL[number].settings : [],
    })),
  };
})(typeof window !== 'undefined' ? window : globalThis);
