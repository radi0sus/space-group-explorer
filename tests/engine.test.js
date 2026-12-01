/*
 * engine.test.js — checks the symmetry engine against known reference facts.
 * Run with:  node tests/engine.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const base = path.join(__dirname, '..', 'js');
['core/math.js', 'core/symop.js', 'core/geometry.js', 'core/group.js', 'data/groups.js'].forEach((f) =>
  vm.runInThisContext(fs.readFileSync(path.join(base, f), 'utf8'), { filename: f }));

const { SGX } = globalThis;
let failures = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'ok  ' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
  if (!cond) failures++;
};

const make = (id) => {
  const info = SGX.data.catalogue.find((g) => g.settings.some((s) => s.id === id));
  return new SGX.SpaceGroup(info, info.settings.find((s) => s.id === id));
};

// Reference values (standard facts for No. 14).
const REF = {
  'P1': { ops: ['x,y,z'], general: {}, special: null, shelx: 'LATT -1', inv: 0 },
  'P-1': { ops: ['x,y,z', '-x,-y,-z'], general: {}, special: '', shelx: 'LATT 1', inv: 27 },
  'P121': { ops: ['x,y,z', '-x,y,-z'], general: {}, special: '', shelx: 'LATT -1\nSYMM -X, Y, -Z', inv: 0 },
  'P1211': { ops: ['x,y,z', '-x,y+1/2,-z'], general: { '0k0': 'k = 2n' }, special: null, shelx: 'LATT -1\nSYMM -X, 1/2+Y, -Z', inv: 0 },
  'P12/m1': { ops: ['x,y,z', '-x,y,-z', '-x,-y,-z', 'x,-y,z'], general: {}, special: '', shelx: 'LATT 1\nSYMM -X, Y, -Z', inv: 27 },
  'P121/m1': { ops: ['x,y,z', '-x,y+1/2,-z', '-x,-y,-z', 'x,-y+1/2,z'], general: { '0k0': 'k = 2n' }, special: { a: 'k = 2n', b: 'k = 2n', c: 'k = 2n', d: 'k = 2n', e: '' }, shelx: 'LATT 1\nSYMM -X, 1/2+Y, -Z', inv: 27 },
  'P1m1': { ops: ['x,y,z', 'x,-y,z'], general: {}, special: '', shelx: 'LATT -1\nSYMM X, -Y, Z', inv: 0 },
  'P1c1': { ops: ['x,y,z', 'x,-y,z+1/2'], general: { h0l: 'l = 2n', '00l': 'l = 2n' }, special: null, shelx: 'LATT -1\nSYMM X, -Y, 1/2+Z', inv: 0 },
  'C1m1': { ops: ['x,y,z', 'x,-y,z'], general: { hkl: 'h+k = 2n', '0kl': 'k = 2n', h0l: 'h = 2n', hk0: 'h+k = 2n', h00: 'h = 2n', '0k0': 'k = 2n' }, special: '', shelx: 'LATT -7\nSYMM X, -Y, Z', inv: 0 },
  'C1c1': { ops: ['x,y,z', 'x,-y,z+1/2'], general: { hkl: 'h+k = 2n', '0kl': 'k = 2n', h0l: 'h, l = 2n', hk0: 'h+k = 2n', h00: 'h = 2n', '0k0': 'k = 2n', '00l': 'l = 2n' }, special: null, shelx: 'LATT -7\nSYMM X, -Y, 1/2+Z', inv: 0 },
  'P12/c1': { ops: ['x,y,z', '-x,y,-z+1/2', '-x,-y,-z', 'x,-y,z+1/2'], general: { h0l: 'l = 2n', '00l': 'l = 2n' },
    special: { a: 'l = 2n', b: 'l = 2n', c: 'l = 2n', d: 'l = 2n', e: '', f: '' }, shelx: 'LATT 1\nSYMM -X, Y, 1/2-Z', inv: 27 },
  'C121': { ops: ['x,y,z', '-x,y,-z'], general: { hkl: 'h+k = 2n', '0kl': 'k = 2n', h0l: 'h = 2n', hk0: 'h+k = 2n', h00: 'h = 2n', '0k0': 'k = 2n' }, special: '', shelx: 'LATT -7\nSYMM -X, Y, -Z', inv: 0 },
  'C12/m1': { ops: ['x,y,z', '-x,y,-z', '-x,-y,-z', 'x,-y,z'], general: { hkl: 'h+k = 2n', '0kl': 'k = 2n', h0l: 'h = 2n', hk0: 'h+k = 2n', h00: 'h = 2n', '0k0': 'k = 2n' },
    special: { a: '', b: '', c: '', d: '', e: 'h = 2n', f: 'h = 2n', g: '', h: '', i: '' }, shelx: 'LATT 7\nSYMM -X, Y, -Z', inv: 39, coords: { e: '1/4,1/4,0 | 3/4,1/4,0' } },
  'C12/c1': { ops: ['x,y,z', '-x,y,-z+1/2', '-x,-y,-z', 'x,-y,z+1/2'], general: { hkl: 'h+k = 2n', '0kl': 'k = 2n', h0l: 'h, l = 2n', hk0: 'h+k = 2n', h00: 'h = 2n', '0k0': 'k = 2n', '00l': 'l = 2n' },
    special: { a: 'l = 2n', b: 'l = 2n', c: 'k+l = 2n', d: 'k+l = 2n', e: '' }, shelx: 'LATT 7\nSYMM -X, Y, 1/2-Z', inv: 39, coords: { c: '1/4,1/4,0 | 3/4,1/4,1/2', d: '1/4,1/4,1/2 | 3/4,1/4,0' } },
  'P121/c1': {
    ops: ['x,y,z', '-x,y+1/2,-z+1/2', '-x,-y,-z', 'x,-y+1/2,z+1/2'],
    general: { h0l: 'l = 2n', '0k0': 'k = 2n', '00l': 'l = 2n' },
    special: 'k+l = 2n',
    shelx: 'LATT 1\nSYMM -X, 1/2+Y, 1/2-Z',
  },
  'P121/n1': {
    ops: ['x,y,z', '-x+1/2,y+1/2,-z+1/2', '-x,-y,-z', 'x+1/2,-y+1/2,z+1/2'],
    general: { h0l: 'h+l = 2n', h00: 'h = 2n', '0k0': 'k = 2n', '00l': 'l = 2n' },
    special: 'h+k+l = 2n',
  },
  'P121/a1': {
    ops: ['x,y,z', '-x+1/2,y+1/2,-z', '-x,-y,-z', 'x+1/2,-y+1/2,z'],
    general: { h0l: 'h = 2n', h00: 'h = 2n', '0k0': 'k = 2n' },
    special: 'h+k = 2n',
  },
  // orthorhombic 16–29 (cross-checked against the tables)
  'P222': { ops: ["x,y,z","-x,-y,z","-x,y,-z","x,-y,-z"], general: {}, special: {"a":"","b":"","c":"","d":"","e":"","f":"","g":"","h":"","i":"","j":"","k":"","l":"","m":"","n":"","o":"","p":"","q":"","r":"","s":"","t":""}, shelx: "LATT -1\nSYMM -X, -Y, Z\nSYMM -X, Y, -Z\nSYMM X, -Y, -Z", inv: 0 },
  'P2221': { ops: ["x,y,z","-x,-y,z+1/2","-x,y,-z+1/2","x,-y,-z"], general: {"00l":"l = 2n"}, special: {"a":"0kl: l = 2n","b":"0kl: l = 2n","c":"h0l: l = 2n","d":"h0l: l = 2n"}, shelx: "LATT -1\nSYMM -X, -Y, 1/2+Z\nSYMM -X, Y, 1/2-Z\nSYMM X, -Y, -Z", inv: 0 },
  'P21212': { ops: ["x,y,z","-x,-y,z","-x+1/2,y+1/2,-z","x+1/2,-y+1/2,-z"], general: {"h00":"h = 2n","0k0":"k = 2n"}, special: {"a":"hk0: h+k = 2n","b":"hk0: h+k = 2n"}, shelx: "LATT -1\nSYMM -X, -Y, Z\nSYMM 1/2-X, 1/2+Y, -Z\nSYMM 1/2+X, 1/2-Y, -Z", inv: 0 },
  'P212121': { ops: ["x,y,z","-x+1/2,-y,z+1/2","-x,y+1/2,-z+1/2","x+1/2,-y+1/2,-z"], general: {"h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: null, shelx: "LATT -1\nSYMM 1/2-X, -Y, 1/2+Z\nSYMM -X, 1/2+Y, 1/2-Z\nSYMM 1/2+X, 1/2-Y, -Z", inv: 0 },
  'C2221': { ops: ["x,y,z","-x,-y,z+1/2","-x,y,-z+1/2","x,-y,-z"], general: {"hkl":"h+k = 2n","0kl":"k = 2n","h0l":"h = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"0kl: l = 2n","b":"h0l: l = 2n"}, shelx: "LATT -7\nSYMM -X, -Y, 1/2+Z\nSYMM -X, Y, 1/2-Z\nSYMM X, -Y, -Z", inv: 0 },
  'C222': { ops: ["x,y,z","-x,-y,z","-x,y,-z","x,-y,-z"], general: {"hkl":"h+k = 2n","0kl":"k = 2n","h0l":"h = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n"}, special: {"a":"","b":"","c":"","d":"","e":"","f":"","g":"","h":"","i":"","j":"","k":"hk0: h = 2n"}, shelx: "LATT -7\nSYMM -X, -Y, Z\nSYMM -X, Y, -Z\nSYMM X, -Y, -Z", inv: 0 },
  'F222': { ops: ["x,y,z","-x,-y,z","-x,y,-z","x,-y,-z"], general: {"hkl":"h+k, h+l, k+l = 2n","0kl":"k, l = 2n","h0l":"h, l = 2n","hk0":"h, k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"","b":"","c":"","d":"","e":"","f":"","g":"","h":"","i":"","j":""}, shelx: "LATT -4\nSYMM -X, -Y, Z\nSYMM -X, Y, -Z\nSYMM X, -Y, -Z", inv: 0 },
  'I222': { ops: ["x,y,z","-x,-y,z","-x,y,-z","x,-y,-z"], general: {"hkl":"h+k+l = 2n","0kl":"k+l = 2n","h0l":"h+l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"","b":"","c":"","d":"","e":"","f":"","g":"","h":"","i":"","j":""}, shelx: "LATT -2\nSYMM -X, -Y, Z\nSYMM -X, Y, -Z\nSYMM X, -Y, -Z", inv: 0 },
  'I212121': { ops: ["x,y,z","-x+1/2,-y,z+1/2","-x,y+1/2,-z+1/2","x+1/2,-y+1/2,-z"], general: {"hkl":"h+k+l = 2n","0kl":"k+l = 2n","h0l":"h+l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"0kl: k = 2n","b":"h0l: h = 2n","c":"hk0: h = 2n"}, shelx: "LATT -2\nSYMM 1/2-X, -Y, 1/2+Z\nSYMM -X, 1/2+Y, 1/2-Z\nSYMM 1/2+X, 1/2-Y, -Z", inv: 0 },
  'Pmm2': { ops: ["x,y,z","-x,-y,z","x,-y,z","-x,y,z"], general: {}, special: {"a":"","b":"","c":"","d":"","e":"","f":"","g":"","h":""}, shelx: "LATT -1\nSYMM -X, -Y, Z\nSYMM X, -Y, Z\nSYMM -X, Y, Z", inv: 0 },
  'Pmc21': { ops: ["x,y,z","-x,-y,z+1/2","x,-y,z+1/2","-x,y,z"], general: {"h0l":"l = 2n","00l":"l = 2n"}, special: {"a":"","b":""}, shelx: "LATT -1\nSYMM -X, -Y, 1/2+Z\nSYMM X, -Y, 1/2+Z\nSYMM -X, Y, Z", inv: 0 },
  'Pcc2': { ops: ["x,y,z","-x,-y,z","x,-y,z+1/2","-x,y,z+1/2"], general: {"0kl":"l = 2n","h0l":"l = 2n","00l":"l = 2n"}, special: {"a":"hkl: l = 2n","b":"hkl: l = 2n","c":"hkl: l = 2n","d":"hkl: l = 2n"}, shelx: "LATT -1\nSYMM -X, -Y, Z\nSYMM X, -Y, 1/2+Z\nSYMM -X, Y, 1/2+Z", inv: 0 },
  'Pma2': { ops: ["x,y,z","-x,-y,z","x+1/2,-y,z","-x+1/2,y,z"], general: {"h0l":"h = 2n","h00":"h = 2n"}, special: {"a":"hkl: h = 2n","b":"hkl: h = 2n","c":""}, shelx: "LATT -1\nSYMM -X, -Y, Z\nSYMM 1/2+X, -Y, Z\nSYMM 1/2-X, Y, Z", inv: 0 },
  'Pca21': { ops: ["x,y,z","-x,-y,z+1/2","x+1/2,-y,z","-x+1/2,y,z+1/2"], general: {"0kl":"l = 2n","h0l":"h = 2n","h00":"h = 2n","00l":"l = 2n"}, special: null, shelx: "LATT -1\nSYMM -X, -Y, 1/2+Z\nSYMM 1/2+X, -Y, Z\nSYMM 1/2-X, Y, 1/2+Z", inv: 0 },
  // orthorhombic 30–43 (cross-checked against the tables)
  'Pnc2': { ops: ["x,y,z","-x,-y,z","x,-y+1/2,z+1/2","-x,y+1/2,z+1/2"], general: {"0kl":"k+l = 2n","h0l":"l = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: k+l = 2n","b":"hkl: k+l = 2n"}, shelx: "LATT -1\nSYMM -X, -Y, Z\nSYMM X, 1/2-Y, 1/2+Z\nSYMM -X, 1/2+Y, 1/2+Z", inv: 0 },
  'Pmn21': { ops: ["x,y,z","-x+1/2,-y,z+1/2","x+1/2,-y,z+1/2","-x,y,z"], general: {"h0l":"h+l = 2n","h00":"h = 2n","00l":"l = 2n"}, special: {"a":""}, shelx: "LATT -1\nSYMM 1/2-X, -Y, 1/2+Z\nSYMM 1/2+X, -Y, 1/2+Z\nSYMM -X, Y, Z", inv: 0 },
  'Pba2': { ops: ["x,y,z","-x,-y,z","x+1/2,-y+1/2,z","-x+1/2,y+1/2,z"], general: {"0kl":"k = 2n","h0l":"h = 2n","h00":"h = 2n","0k0":"k = 2n"}, special: {"a":"hkl: h+k = 2n","b":"hkl: h+k = 2n"}, shelx: "LATT -1\nSYMM -X, -Y, Z\nSYMM 1/2+X, 1/2-Y, Z\nSYMM 1/2-X, 1/2+Y, Z", inv: 0 },
  'Pna21': { ops: ["x,y,z","-x,-y,z+1/2","x+1/2,-y+1/2,z","-x+1/2,y+1/2,z+1/2"], general: {"0kl":"k+l = 2n","h0l":"h = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: null, shelx: "LATT -1\nSYMM -X, -Y, 1/2+Z\nSYMM 1/2+X, 1/2-Y, Z\nSYMM 1/2-X, 1/2+Y, 1/2+Z", inv: 0 },
  'Pnn2': { ops: ["x,y,z","-x,-y,z","x+1/2,-y+1/2,z+1/2","-x+1/2,y+1/2,z+1/2"], general: {"0kl":"k+l = 2n","h0l":"h+l = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: h+k+l = 2n","b":"hkl: h+k+l = 2n"}, shelx: "LATT -1\nSYMM -X, -Y, Z\nSYMM 1/2+X, 1/2-Y, 1/2+Z\nSYMM 1/2-X, 1/2+Y, 1/2+Z", inv: 0 },
  'Cmm2': { ops: ["x,y,z","-x,-y,z","x,-y,z","-x,y,z"], general: {"hkl":"h+k = 2n","0kl":"k = 2n","h0l":"h = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n"}, special: {"a":"","b":"","c":"hkl: h = 2n","d":"","e":""}, shelx: "LATT -7\nSYMM -X, -Y, Z\nSYMM X, -Y, Z\nSYMM -X, Y, Z", inv: 0 },
  'Cmc21': { ops: ["x,y,z","-x,-y,z+1/2","x,-y,z+1/2","-x,y,z"], general: {"hkl":"h+k = 2n","0kl":"k = 2n","h0l":"h, l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":""}, shelx: "LATT -7\nSYMM -X, -Y, 1/2+Z\nSYMM X, -Y, 1/2+Z\nSYMM -X, Y, Z", inv: 0 },
  'Ccc2': { ops: ["x,y,z","-x,-y,z","x,-y,z+1/2","-x,y,z+1/2"], general: {"hkl":"h+k = 2n","0kl":"k, l = 2n","h0l":"h, l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: l = 2n","b":"hkl: l = 2n","c":"hkl: k+l = 2n"}, shelx: "LATT -7\nSYMM -X, -Y, Z\nSYMM X, -Y, 1/2+Z\nSYMM -X, Y, 1/2+Z", inv: 0 },
  'Amm2': { ops: ["x,y,z","-x,-y,z","x,-y,z","-x,y,z"], general: {"hkl":"k+l = 2n","0kl":"k+l = 2n","h0l":"l = 2n","hk0":"k = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"","b":"","c":"","d":"","e":""}, shelx: "LATT -5\nSYMM -X, -Y, Z\nSYMM X, -Y, Z\nSYMM -X, Y, Z", inv: 0 },
  'Aem2': { ops: ["x,y,z","-x,-y,z","x,-y+1/2,z","-x,y+1/2,z"], general: {"hkl":"k+l = 2n","0kl":"k, l = 2n","h0l":"l = 2n","hk0":"k = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: k = 2n","b":"hkl: k = 2n","c":""}, shelx: "LATT -5\nSYMM -X, -Y, Z\nSYMM X, 1/2-Y, Z\nSYMM -X, 1/2+Y, Z", inv: 0 },
  'Ama2': { ops: ["x,y,z","-x,-y,z","x+1/2,-y,z","-x+1/2,y,z"], general: {"hkl":"k+l = 2n","0kl":"k+l = 2n","h0l":"h, l = 2n","hk0":"k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: h = 2n","b":""}, shelx: "LATT -5\nSYMM -X, -Y, Z\nSYMM 1/2+X, -Y, Z\nSYMM 1/2-X, Y, Z", inv: 0 },
  'Aea2': { ops: ["x,y,z","-x,-y,z","x+1/2,-y+1/2,z","-x+1/2,y+1/2,z"], general: {"hkl":"k+l = 2n","0kl":"k, l = 2n","h0l":"h, l = 2n","hk0":"k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: h+k = 2n"}, shelx: "LATT -5\nSYMM -X, -Y, Z\nSYMM 1/2+X, 1/2-Y, Z\nSYMM 1/2-X, 1/2+Y, Z", inv: 0 },
  'Fmm2': { ops: ["x,y,z","-x,-y,z","x,-y,z","-x,y,z"], general: {"hkl":"h+k, h+l, k+l = 2n","0kl":"k, l = 2n","h0l":"h, l = 2n","hk0":"h, k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"","b":"hkl: h = 2n","c":"","d":""}, shelx: "LATT -4\nSYMM -X, -Y, Z\nSYMM X, -Y, Z\nSYMM -X, Y, Z", inv: 0 },
  'Fdd2': { ops: ["x,y,z","-x,-y,z","x+1/4,-y+1/4,z+1/4","-x+1/4,y+1/4,z+1/4"], general: {"hkl":"h+k, h+l, k+l = 2n","0kl":"k+l = 4n, k, l = 2n","h0l":"h+l = 4n, h, l = 2n","hk0":"h, k = 2n","h00":"h = 4n","0k0":"k = 4n","00l":"l = 4n"}, special: {"a":"hkl: h = 2n+1 or h+k+l = 4n"}, shelx: "LATT -4\nSYMM -X, -Y, Z\nSYMM 1/4+X, 1/4-Y, 1/4+Z\nSYMM 1/4-X, 1/4+Y, 1/4+Z", inv: 0 },
  // orthorhombic 44–74 (cross-checked against the tables; 48, 50, 59, 68, 70 with both origin choices)
  'Imm2': { ops: ["x,y,z","-x,-y,z","x,-y,z","-x,y,z"], general: {"hkl":"h+k+l = 2n","0kl":"k+l = 2n","h0l":"h+l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"","b":"","c":"","d":""}, shelx: "LATT -2\nSYMM -X, -Y, Z\nSYMM X, -Y, Z\nSYMM -X, Y, Z", inv: 0 },
  'Iba2': { ops: ["x,y,z","-x,-y,z","x+1/2,-y+1/2,z","-x+1/2,y+1/2,z"], general: {"hkl":"h+k+l = 2n","0kl":"k, l = 2n","h0l":"h, l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: l = 2n","b":"hkl: l = 2n"}, shelx: "LATT -2\nSYMM -X, -Y, Z\nSYMM 1/2+X, 1/2-Y, Z\nSYMM 1/2-X, 1/2+Y, Z", inv: 0 },
  'Ima2': { ops: ["x,y,z","-x,-y,z","x+1/2,-y,z","-x+1/2,y,z"], general: {"hkl":"h+k+l = 2n","0kl":"k+l = 2n","h0l":"h, l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: h = 2n","b":""}, shelx: "LATT -2\nSYMM -X, -Y, Z\nSYMM 1/2+X, -Y, Z\nSYMM 1/2-X, Y, Z", inv: 0 },
  'Pmmm': { ops: ["x,y,z","-x,-y,z","-x,y,-z","x,-y,-z","-x,-y,-z","x,y,-z","x,-y,z","-x,y,z"], general: {}, special: {"a":"","b":"","c":"","d":"","e":"","f":"","g":"","h":"","i":"","j":"","k":"","l":"","m":"","n":"","o":"","p":"","q":"","r":"","s":"","t":"","u":"","v":"","w":"","x":"","y":"","z":""}, shelx: "LATT 1\nSYMM -X, -Y, Z\nSYMM -X, Y, -Z\nSYMM X, -Y, -Z", inv: 27 },
  'Pnnn:2': { ops: ["x,y,z","-x+1/2,-y+1/2,z","-x+1/2,y,-z+1/2","x,-y+1/2,-z+1/2","-x,-y,-z","x+1/2,y+1/2,-z","x+1/2,-y,z+1/2","-x,y+1/2,z+1/2"], general: {"0kl":"k+l = 2n","h0l":"h+l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: h+k+l = 2n","b":"hkl: h+k+l = 2n","c":"hkl: h+k+l = 2n","d":"hkl: h+k+l = 2n","e":"hkl: h+k, h+l, k+l = 2n","f":"hkl: h+k, h+l, k+l = 2n","g":"hkl: h+k+l = 2n","h":"hkl: h+k+l = 2n","i":"hkl: h+k+l = 2n","j":"hkl: h+k+l = 2n","k":"hkl: h+k+l = 2n","l":"hkl: h+k+l = 2n"}, shelx: "LATT 1\nSYMM 1/2-X, 1/2-Y, Z\nSYMM 1/2-X, Y, 1/2-Z\nSYMM X, 1/2-Y, 1/2-Z", inv: 27 },
  'Pnnn:1': { ops: ["x,y,z","-x,-y,z","-x,y,-z","x,-y,-z","-x+1/2,-y+1/2,-z+1/2","x+1/2,y+1/2,-z+1/2","x+1/2,-y+1/2,z+1/2","-x+1/2,y+1/2,z+1/2"], general: {"0kl":"k+l = 2n","h0l":"h+l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: h+k+l = 2n","b":"hkl: h+k+l = 2n","c":"hkl: h+k+l = 2n","d":"hkl: h+k+l = 2n","e":"hkl: h+k, h+l, k+l = 2n","f":"hkl: h+k, h+l, k+l = 2n","g":"hkl: h+k+l = 2n","h":"hkl: h+k+l = 2n","i":"hkl: h+k+l = 2n","j":"hkl: h+k+l = 2n","k":"hkl: h+k+l = 2n","l":"hkl: h+k+l = 2n"}, shelx: "LATT 1\nREM  note: inversion centre is not at the origin\nSYMM -X, -Y, Z\nSYMM -X, Y, -Z\nSYMM X, -Y, -Z", inv: 8 },
  'Pccm': { ops: ["x,y,z","-x,-y,z","-x,y,-z+1/2","x,-y,-z+1/2","-x,-y,-z","x,y,-z","x,-y,z+1/2","-x,y,z+1/2"], general: {"0kl":"l = 2n","h0l":"l = 2n","00l":"l = 2n"}, special: {"a":"hkl: l = 2n","b":"hkl: l = 2n","c":"hkl: l = 2n","d":"hkl: l = 2n","e":"hkl: l = 2n","f":"hkl: l = 2n","g":"hkl: l = 2n","h":"hkl: l = 2n","i":"hkl: l = 2n","j":"hkl: l = 2n","k":"hkl: l = 2n","l":"hkl: l = 2n","m":"hkl: l = 2n","n":"hkl: l = 2n","o":"hkl: l = 2n","p":"hkl: l = 2n","q":""}, shelx: "LATT 1\nSYMM -X, -Y, Z\nSYMM -X, Y, 1/2-Z\nSYMM X, -Y, 1/2-Z", inv: 27 },
  'Pban:2': { ops: ["x,y,z","-x+1/2,-y+1/2,z","-x+1/2,y,-z","x,-y+1/2,-z","-x,-y,-z","x+1/2,y+1/2,-z","x+1/2,-y,z","-x,y+1/2,z"], general: {"0kl":"k = 2n","h0l":"h = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n"}, special: {"a":"hkl: h+k = 2n","b":"hkl: h+k = 2n","c":"hkl: h+k = 2n","d":"hkl: h+k = 2n","e":"hkl: h, k = 2n","f":"hkl: h, k = 2n","g":"hkl: h+k = 2n","h":"hkl: h+k = 2n","i":"hkl: h+k = 2n","j":"hkl: h+k = 2n","k":"hkl: h+k = 2n","l":"hkl: h+k = 2n"}, shelx: "LATT 1\nSYMM 1/2-X, 1/2-Y, Z\nSYMM 1/2-X, Y, -Z\nSYMM X, 1/2-Y, -Z", inv: 27 },
  'Pban:1': { ops: ["x,y,z","-x,-y,z","-x,y,-z","x,-y,-z","-x+1/2,-y+1/2,-z","x+1/2,y+1/2,-z","x+1/2,-y+1/2,z","-x+1/2,y+1/2,z"], general: {"0kl":"k = 2n","h0l":"h = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n"}, special: {"a":"hkl: h+k = 2n","b":"hkl: h+k = 2n","c":"hkl: h+k = 2n","d":"hkl: h+k = 2n","e":"hkl: h, k = 2n","f":"hkl: h, k = 2n","g":"hkl: h+k = 2n","h":"hkl: h+k = 2n","i":"hkl: h+k = 2n","j":"hkl: h+k = 2n","k":"hkl: h+k = 2n","l":"hkl: h+k = 2n"}, shelx: "LATT 1\nREM  note: inversion centre is not at the origin\nSYMM -X, -Y, Z\nSYMM -X, Y, -Z\nSYMM X, -Y, -Z", inv: 12 },
  'Pmma': { ops: ["x,y,z","-x+1/2,-y,z","-x,y,-z","x+1/2,-y,-z","-x,-y,-z","x+1/2,y,-z","x,-y,z","-x+1/2,y,z"], general: {"hk0":"h = 2n","h00":"h = 2n"}, special: {"a":"hkl: h = 2n","b":"hkl: h = 2n","c":"hkl: h = 2n","d":"hkl: h = 2n","e":"","f":"","g":"hkl: h = 2n","h":"hkl: h = 2n","i":"","j":"","k":""}, shelx: "LATT 1\nSYMM 1/2-X, -Y, Z\nSYMM -X, Y, -Z\nSYMM 1/2+X, -Y, -Z", inv: 27 },
  'Pnna': { ops: ["x,y,z","-x+1/2,-y,z","-x+1/2,y+1/2,-z+1/2","x,-y+1/2,-z+1/2","-x,-y,-z","x+1/2,y,-z","x+1/2,-y+1/2,z+1/2","-x,y+1/2,z+1/2"], general: {"0kl":"k+l = 2n","h0l":"h+l = 2n","hk0":"h = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: h, k+l = 2n","b":"hkl: h, k+l = 2n","c":"hkl: h+k+l = 2n","d":"hkl: h+l = 2n"}, shelx: "LATT 1\nSYMM 1/2-X, -Y, Z\nSYMM 1/2-X, 1/2+Y, 1/2-Z\nSYMM X, 1/2-Y, 1/2-Z", inv: 27 },
  'Pmna': { ops: ["x,y,z","-x+1/2,-y,z+1/2","-x+1/2,y,-z+1/2","x,-y,-z","-x,-y,-z","x+1/2,y,-z+1/2","x+1/2,-y,z+1/2","-x,y,z"], general: {"h0l":"h+l = 2n","hk0":"h = 2n","h00":"h = 2n","00l":"l = 2n"}, special: {"a":"hkl: h+l = 2n","b":"hkl: h+l = 2n","c":"hkl: h+l = 2n","d":"hkl: h+l = 2n","e":"hkl: h+l = 2n","f":"hkl: h+l = 2n","g":"hkl: h = 2n","h":""}, shelx: "LATT 1\nSYMM 1/2-X, -Y, 1/2+Z\nSYMM 1/2-X, Y, 1/2-Z\nSYMM X, -Y, -Z", inv: 27 },
  'Pcca': { ops: ["x,y,z","-x+1/2,-y,z","-x,y,-z+1/2","x+1/2,-y,-z+1/2","-x,-y,-z","x+1/2,y,-z","x,-y,z+1/2","-x+1/2,y,z+1/2"], general: {"0kl":"l = 2n","h0l":"l = 2n","hk0":"h = 2n","h00":"h = 2n","00l":"l = 2n"}, special: {"a":"hkl: h, l = 2n","b":"hkl: h, l = 2n","c":"hkl: h+l = 2n","d":"hkl: l = 2n","e":"hkl: l = 2n"}, shelx: "LATT 1\nSYMM 1/2-X, -Y, Z\nSYMM -X, Y, 1/2-Z\nSYMM 1/2+X, -Y, 1/2-Z", inv: 27 },
  'Pbam': { ops: ["x,y,z","-x,-y,z","-x+1/2,y+1/2,-z","x+1/2,-y+1/2,-z","-x,-y,-z","x,y,-z","x+1/2,-y+1/2,z","-x+1/2,y+1/2,z"], general: {"0kl":"k = 2n","h0l":"h = 2n","h00":"h = 2n","0k0":"k = 2n"}, special: {"a":"hkl: h+k = 2n","b":"hkl: h+k = 2n","c":"hkl: h+k = 2n","d":"hkl: h+k = 2n","e":"hkl: h+k = 2n","f":"hkl: h+k = 2n","g":"","h":""}, shelx: "LATT 1\nSYMM -X, -Y, Z\nSYMM 1/2-X, 1/2+Y, -Z\nSYMM 1/2+X, 1/2-Y, -Z", inv: 27 },
  'Pccn': { ops: ["x,y,z","-x+1/2,-y+1/2,z","-x,y+1/2,-z+1/2","x+1/2,-y,-z+1/2","-x,-y,-z","x+1/2,y+1/2,-z","x,-y+1/2,z+1/2","-x+1/2,y,z+1/2"], general: {"0kl":"l = 2n","h0l":"l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: h+k, h+l, k+l = 2n","b":"hkl: h+k, h+l, k+l = 2n","c":"hkl: l = 2n","d":"hkl: l = 2n"}, shelx: "LATT 1\nSYMM 1/2-X, 1/2-Y, Z\nSYMM -X, 1/2+Y, 1/2-Z\nSYMM 1/2+X, -Y, 1/2-Z", inv: 27 },
  'Pbcm': { ops: ["x,y,z","-x,-y,z+1/2","-x,y+1/2,-z+1/2","x,-y+1/2,-z","-x,-y,-z","x,y,-z+1/2","x,-y+1/2,z+1/2","-x,y+1/2,z"], general: {"0kl":"k = 2n","h0l":"l = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: k, l = 2n","b":"hkl: k, l = 2n","c":"hkl: l = 2n","d":""}, shelx: "LATT 1\nSYMM -X, -Y, 1/2+Z\nSYMM -X, 1/2+Y, 1/2-Z\nSYMM X, 1/2-Y, -Z", inv: 27 },
  'Pnnm': { ops: ["x,y,z","-x,-y,z","-x+1/2,y+1/2,-z+1/2","x+1/2,-y+1/2,-z+1/2","-x,-y,-z","x,y,-z","x+1/2,-y+1/2,z+1/2","-x+1/2,y+1/2,z+1/2"], general: {"0kl":"k+l = 2n","h0l":"h+l = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: h+k+l = 2n","b":"hkl: h+k+l = 2n","c":"hkl: h+k+l = 2n","d":"hkl: h+k+l = 2n","e":"hkl: h+k+l = 2n","f":"hkl: h+k+l = 2n","g":""}, shelx: "LATT 1\nSYMM -X, -Y, Z\nSYMM 1/2-X, 1/2+Y, 1/2-Z\nSYMM 1/2+X, 1/2-Y, 1/2-Z", inv: 27 },
  'Pmmn:2': { ops: ["x,y,z","-x+1/2,-y+1/2,z","-x,y+1/2,-z","x+1/2,-y,-z","-x,-y,-z","x+1/2,y+1/2,-z","x,-y+1/2,z","-x+1/2,y,z"], general: {"hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n"}, special: {"a":"","b":"","c":"hkl: h, k = 2n","d":"hkl: h, k = 2n","e":"","f":""}, shelx: "LATT 1\nSYMM 1/2-X, 1/2-Y, Z\nSYMM -X, 1/2+Y, -Z\nSYMM 1/2+X, -Y, -Z", inv: 27 },
  'Pmmn:1': { ops: ["x,y,z","-x,-y,z","-x+1/2,y+1/2,-z","x+1/2,-y+1/2,-z","-x+1/2,-y+1/2,-z","x+1/2,y+1/2,-z","x,-y,z","-x,y,z"], general: {"hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n"}, special: {"a":"","b":"","c":"hkl: h, k = 2n","d":"hkl: h, k = 2n","e":"","f":""}, shelx: "LATT 1\nREM  note: inversion centre is not at the origin\nSYMM -X, -Y, Z\nSYMM 1/2-X, 1/2+Y, -Z\nSYMM 1/2+X, 1/2-Y, -Z", inv: 12 },
  'Pbcn': { ops: ["x,y,z","-x+1/2,-y+1/2,z+1/2","-x,y,-z+1/2","x+1/2,-y+1/2,-z","-x,-y,-z","x+1/2,y+1/2,-z+1/2","x,-y,z+1/2","-x+1/2,y+1/2,z"], general: {"0kl":"k = 2n","h0l":"l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: h+k, l = 2n","b":"hkl: h+k, l = 2n","c":"hkl: h+k = 2n"}, shelx: "LATT 1\nSYMM 1/2-X, 1/2-Y, 1/2+Z\nSYMM -X, Y, 1/2-Z\nSYMM 1/2+X, 1/2-Y, -Z", inv: 27 },
  'Pbca': { ops: ["x,y,z","-x+1/2,-y,z+1/2","-x,y+1/2,-z+1/2","x+1/2,-y+1/2,-z","-x,-y,-z","x+1/2,y,-z+1/2","x,-y+1/2,z+1/2","-x+1/2,y+1/2,z"], general: {"0kl":"k = 2n","h0l":"l = 2n","hk0":"h = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: h+k, h+l, k+l = 2n","b":"hkl: h+k, h+l, k+l = 2n"}, shelx: "LATT 1\nSYMM 1/2-X, -Y, 1/2+Z\nSYMM -X, 1/2+Y, 1/2-Z\nSYMM 1/2+X, 1/2-Y, -Z", inv: 27 },
  'Pnma': { ops: ["x,y,z","-x+1/2,-y,z+1/2","-x,y+1/2,-z","x+1/2,-y+1/2,-z+1/2","-x,-y,-z","x+1/2,y,-z+1/2","x,-y+1/2,z","-x+1/2,y+1/2,z+1/2"], general: {"0kl":"k+l = 2n","hk0":"h = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: h+l, k = 2n","b":"hkl: h+l, k = 2n","c":""}, shelx: "LATT 1\nSYMM 1/2-X, -Y, 1/2+Z\nSYMM -X, 1/2+Y, -Z\nSYMM 1/2+X, 1/2-Y, 1/2-Z", inv: 27 },
  'Cmcm': { ops: ["x,y,z","-x,-y,z+1/2","-x,y,-z+1/2","x,-y,-z","-x,-y,-z","x,y,-z+1/2","x,-y,z+1/2","-x,y,z"], general: {"hkl":"h+k = 2n","0kl":"k = 2n","h0l":"h, l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: l = 2n","b":"hkl: l = 2n","c":"","d":"hkl: k, l = 2n","e":"hkl: l = 2n","f":"","g":""}, shelx: "LATT 7\nSYMM -X, -Y, 1/2+Z\nSYMM -X, Y, 1/2-Z\nSYMM X, -Y, -Z", inv: 39 },
  'Cmce': { ops: ["x,y,z","-x,-y+1/2,z+1/2","-x,y+1/2,-z+1/2","x,-y,-z","-x,-y,-z","x,y+1/2,-z+1/2","x,-y+1/2,z+1/2","-x,y,z"], general: {"hkl":"h+k = 2n","0kl":"k = 2n","h0l":"h, l = 2n","hk0":"h, k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: k+l = 2n","b":"hkl: k+l = 2n","c":"hkl: k, l = 2n","d":"hkl: k+l = 2n","e":"hkl: h = 2n","f":""}, shelx: "LATT 7\nSYMM -X, 1/2-Y, 1/2+Z\nSYMM -X, 1/2+Y, 1/2-Z\nSYMM X, -Y, -Z", inv: 39 },
  'Cmmm': { ops: ["x,y,z","-x,-y,z","-x,y,-z","x,-y,-z","-x,-y,-z","x,y,-z","x,-y,z","-x,y,z"], general: {"hkl":"h+k = 2n","0kl":"k = 2n","h0l":"h = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n"}, special: {"a":"","b":"","c":"","d":"","e":"hkl: h = 2n","f":"hkl: h = 2n","g":"","h":"","i":"","j":"","k":"","l":"","m":"hkl: h = 2n","n":"","o":"","p":"","q":""}, shelx: "LATT 7\nSYMM -X, -Y, Z\nSYMM -X, Y, -Z\nSYMM X, -Y, -Z", inv: 39 },
  'Cccm': { ops: ["x,y,z","-x,-y,z","-x,y,-z+1/2","x,-y,-z+1/2","-x,-y,-z","x,y,-z","x,-y,z+1/2","-x,y,z+1/2"], general: {"hkl":"h+k = 2n","0kl":"k, l = 2n","h0l":"h, l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: l = 2n","b":"hkl: l = 2n","c":"hkl: l = 2n","d":"hkl: l = 2n","e":"hkl: k+l = 2n","f":"hkl: k+l = 2n","g":"hkl: l = 2n","h":"hkl: l = 2n","i":"hkl: l = 2n","j":"hkl: l = 2n","k":"hkl: k+l = 2n","l":""}, shelx: "LATT 7\nSYMM -X, -Y, Z\nSYMM -X, Y, 1/2-Z\nSYMM X, -Y, 1/2-Z", inv: 39 },
  'Cmme': { ops: ["x,y,z","-x,-y+1/2,z","-x,y+1/2,-z","x,-y,-z","-x,-y,-z","x,y+1/2,-z","x,-y+1/2,z","-x,y,z"], general: {"hkl":"h+k = 2n","0kl":"k = 2n","h0l":"h = 2n","hk0":"h, k = 2n","h00":"h = 2n","0k0":"k = 2n"}, special: {"a":"hkl: h = 2n","b":"hkl: h = 2n","c":"hkl: h = 2n","d":"hkl: h = 2n","e":"hkl: h = 2n","f":"hkl: h = 2n","g":"","h":"hkl: h = 2n","i":"hkl: h = 2n","j":"hkl: h = 2n","k":"hkl: h = 2n","l":"hkl: h = 2n","m":"","n":""}, shelx: "LATT 7\nSYMM -X, 1/2-Y, Z\nSYMM -X, 1/2+Y, -Z\nSYMM X, -Y, -Z", inv: 39 },
  'Ccce:2': { ops: ["x,y,z","-x+1/2,-y,z","-x,y,-z+1/2","x+1/2,-y,-z+1/2","-x,-y,-z","x+1/2,y,-z","x,-y,z+1/2","-x+1/2,y,z+1/2"], general: {"hkl":"h+k = 2n","0kl":"k, l = 2n","h0l":"h, l = 2n","hk0":"h, k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: k+l = 2n","b":"hkl: k+l = 2n","c":"hkl: k, l = 2n","d":"hkl: k, l = 2n","e":"hkl: k+l = 2n","f":"hkl: k+l = 2n","g":"hkl: k+l = 2n","h":"hkl: l = 2n"}, shelx: "LATT 7\nSYMM 1/2-X, -Y, Z\nSYMM -X, Y, 1/2-Z\nSYMM 1/2+X, -Y, 1/2-Z", inv: 39 },
  'Ccce:1': { ops: ["x,y,z","-x+1/2,-y+1/2,z","-x,y,-z","x+1/2,-y+1/2,-z","-x,-y+1/2,-z+1/2","x+1/2,y,-z+1/2","x,-y+1/2,z+1/2","-x+1/2,y,z+1/2"], general: {"hkl":"h+k = 2n","0kl":"k, l = 2n","h0l":"h, l = 2n","hk0":"h, k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: k+l = 2n","b":"hkl: k+l = 2n","c":"hkl: k, l = 2n","d":"hkl: k, l = 2n","e":"hkl: k+l = 2n","f":"hkl: k+l = 2n","g":"hkl: k+l = 2n","h":"hkl: l = 2n"}, shelx: "LATT 7\nREM  note: inversion centre is not at the origin\nSYMM 1/2-X, 1/2-Y, Z\nSYMM -X, Y, -Z\nSYMM 1/2+X, 1/2-Y, -Z", inv: 24 },
  'Fmmm': { ops: ["x,y,z","-x,-y,z","-x,y,-z","x,-y,-z","-x,-y,-z","x,y,-z","x,-y,z","-x,y,z"], general: {"hkl":"h+k, h+l, k+l = 2n","0kl":"k, l = 2n","h0l":"h, l = 2n","hk0":"h, k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"","b":"","c":"hkl: h = 2n","d":"hkl: h = 2n","e":"hkl: h = 2n","f":"hkl: h = 2n","g":"","h":"","i":"","j":"hkl: h = 2n","k":"hkl: h = 2n","l":"hkl: h = 2n","m":"","n":"","o":""}, shelx: "LATT 4\nSYMM -X, -Y, Z\nSYMM -X, Y, -Z\nSYMM X, -Y, -Z", inv: 63 },
  'Fddd:2': { ops: ["x,y,z","-x+3/4,-y+3/4,z","-x+3/4,y,-z+3/4","x,-y+3/4,-z+3/4","-x,-y,-z","x+1/4,y+1/4,-z","x+1/4,-y,z+1/4","-x,y+1/4,z+1/4"], general: {"hkl":"h+k, h+l, k+l = 2n","0kl":"k+l = 4n, k, l = 2n","h0l":"h+l = 4n, h, l = 2n","hk0":"h+k = 4n, h, k = 2n","h00":"h = 4n","0k0":"k = 4n","00l":"l = 4n"}, special: {"a":"hkl: h = 2n+1 or h+k+l = 4n","b":"hkl: h = 2n+1 or h+k+l = 4n","c":"hkl: h = 2n+1 or h, k, l = 4n+2 or h, k, l = 4n","d":"hkl: h = 2n+1 or h, k, l = 4n+2 or h, k, l = 4n","e":"hkl: h = 2n+1 or h+k+l = 4n","f":"hkl: h = 2n+1 or h+k+l = 4n","g":"hkl: h = 2n+1 or h+k+l = 4n"}, shelx: "LATT 4\nSYMM 3/4-X, 3/4-Y, Z\nSYMM 3/4-X, Y, 3/4-Z\nSYMM X, 3/4-Y, 3/4-Z", inv: 63 },
  'Fddd:1': { ops: ["x,y,z","-x,-y,z","-x,y,-z","x,-y,-z","-x+1/4,-y+1/4,-z+1/4","x+1/4,y+1/4,-z+1/4","x+1/4,-y+1/4,z+1/4","-x+1/4,y+1/4,z+1/4"], general: {"hkl":"h+k, h+l, k+l = 2n","0kl":"k+l = 4n, k, l = 2n","h0l":"h+l = 4n, h, l = 2n","hk0":"h+k = 4n, h, k = 2n","h00":"h = 4n","0k0":"k = 4n","00l":"l = 4n"}, special: {"a":"hkl: h = 2n+1 or h+k+l = 4n","b":"hkl: h = 2n+1 or h+k+l = 4n","c":"hkl: h = 2n+1 or h, k, l = 4n+2 or h, k, l = 4n","d":"hkl: h = 2n+1 or h, k, l = 4n+2 or h, k, l = 4n","e":"hkl: h = 2n+1 or h+k+l = 4n","f":"hkl: h = 2n+1 or h+k+l = 4n","g":"hkl: h = 2n+1 or h+k+l = 4n"}, shelx: "LATT 4\nREM  note: inversion centre is not at the origin\nSYMM -X, -Y, Z\nSYMM -X, Y, -Z\nSYMM X, -Y, -Z", inv: 32 },
  'Immm': { ops: ["x,y,z","-x,-y,z","-x,y,-z","x,-y,-z","-x,-y,-z","x,y,-z","x,-y,z","-x,y,z"], general: {"hkl":"h+k+l = 2n","0kl":"k+l = 2n","h0l":"h+l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"","b":"","c":"","d":"","e":"","f":"","g":"","h":"","i":"","j":"","k":"hkl: k, l = 2n","l":"","m":"","n":""}, shelx: "LATT 2\nSYMM -X, -Y, Z\nSYMM -X, Y, -Z\nSYMM X, -Y, -Z", inv: 35 },
  'Ibam': { ops: ["x,y,z","-x,-y,z","-x+1/2,y+1/2,-z","x+1/2,-y+1/2,-z","-x,-y,-z","x,y,-z","x+1/2,-y+1/2,z","-x+1/2,y+1/2,z"], general: {"hkl":"h+k+l = 2n","0kl":"k, l = 2n","h0l":"h, l = 2n","hk0":"h+k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: l = 2n","b":"hkl: l = 2n","c":"hkl: l = 2n","d":"hkl: l = 2n","e":"hkl: k, l = 2n","f":"hkl: l = 2n","g":"hkl: l = 2n","h":"hkl: l = 2n","i":"hkl: l = 2n","j":""}, shelx: "LATT 2\nSYMM -X, -Y, Z\nSYMM 1/2-X, 1/2+Y, -Z\nSYMM 1/2+X, 1/2-Y, -Z", inv: 35 },
  'Ibca': { ops: ["x,y,z","-x+1/2,-y,z+1/2","-x,y+1/2,-z+1/2","x+1/2,-y+1/2,-z","-x,-y,-z","x+1/2,y,-z+1/2","x,-y+1/2,z+1/2","-x+1/2,y+1/2,z"], general: {"hkl":"h+k+l = 2n","0kl":"k, l = 2n","h0l":"h, l = 2n","hk0":"h, k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: k, l = 2n","b":"hkl: k, l = 2n","c":"hkl: h = 2n","d":"hkl: k = 2n","e":"hkl: l = 2n"}, shelx: "LATT 2\nSYMM 1/2-X, -Y, 1/2+Z\nSYMM -X, 1/2+Y, 1/2-Z\nSYMM 1/2+X, 1/2-Y, -Z", inv: 35 },
  'Imma': { ops: ["x,y,z","-x,-y+1/2,z","-x,y+1/2,-z","x,-y,-z","-x,-y,-z","x,y+1/2,-z","x,-y+1/2,z","-x,y,z"], general: {"hkl":"h+k+l = 2n","0kl":"k+l = 2n","h0l":"h+l = 2n","hk0":"h, k = 2n","h00":"h = 2n","0k0":"k = 2n","00l":"l = 2n"}, special: {"a":"hkl: k = 2n","b":"hkl: k = 2n","c":"hkl: h = 2n","d":"hkl: h = 2n","e":"","f":"hkl: k = 2n","g":"hkl: h = 2n","h":"","i":""}, shelx: "LATT 2\nSYMM -X, 1/2-Y, Z\nSYMM -X, 1/2+Y, -Z\nSYMM X, -Y, -Z", inv: 35 },
};

for (const [id, ref] of Object.entries(REF)) {
  console.log(`\n=== ${id}`);
  const g = make(id);
  const ops = g.ops.map((o) => o.toTriplet('ascii'));
  check('operations', JSON.stringify(ops) === JSON.stringify(ref.ops), ops.join(' | '));
  g.descr.forEach((d, i) => console.log(`      (${i + 1}) ${SGX.geometry.shortLabel(d)}  ·  ${SGX.geometry.sentence(d)}`));

  const issues = g.verifyWyckoff();
  check('Wyckoff table consistent with computed positions', issues.length === 0, issues.join('; '));
  g.wyckoff.forEach((w) => {
    const sc = g.specialConditions(w);
    console.log(`      ${w.mult}${w.letter}  site ${w.site.padEnd(3)}  ${w.coords.map((c) => c.map.toTriplet('ascii')).join('  ')}   → ${sc.text}`);
    if (w.dof === 3) return check(`${w.mult}${w.letter} no extra condition`, sc.none);
    const exp = ref.special === undefined ? null : typeof ref.special === 'object' && ref.special !== null ? ref.special[w.letter] : ref.special;
    if (exp === '' ) check(`${w.mult}${w.letter} no extra condition`, sc.none, sc.text);
    else if (exp) check(`${w.mult}${w.letter} extra condition`, sc.text === (exp.includes(':') ? exp : 'hkl: ' + exp), sc.text);
  });

  if (ref.coords) Object.entries(ref.coords).forEach(([l, exp]) => {
    const got = g.wyckoff.find((w) => w.letter === l).coords.map((c) => c.map.toTriplet('ascii')).join(' | ');
    check(`coordinates of ${l}`, got === exp, got);
  });
  const gc = g.generalConditions();
  const got = {};
  gc.forEach((c) => (got[c.cls] = c.text));
  gc.forEach((c) => console.log(`      ${c.cls}: ${c.text}${c.impliedBy ? `  (follows from ${c.impliedBy})` : ''}  [${c.conds.map((x) => x.causes.join('/')).join(', ')}]`));
  check('general reflection conditions', JSON.stringify(got) === JSON.stringify(ref.general), JSON.stringify(got));

  const els = g.elementsInCell();
  const count = (k) => els.filter((e) => e.d.kind === k).length;
  console.log(`      elements in cell: inversion ${count('inversion')}, screw ${count('screw')}, glide ${count('glide')}`);
  check(`${ref.inv ?? 27} inversion centres on [0,1]³`, count('inversion') === (ref.inv ?? 27), String(count('inversion')));
  if (ref.shelx) check('SHELX cards', g.shelxCards() === ref.shelx, JSON.stringify(g.shelxCards()));

  // locate & snap (only meaningful where a 2-fold special position exists)
  if (!['P121/c1', 'P121/n1', 'P121/a1', 'P-1'].includes(id)) continue;
  const loc = g.locate([0.5, 0.5, 0.5]);
  check('locate(½,½,½) finds a special position', loc && loc.wyckoff.mult === g.order / 2, loc ? loc.wyckoff.mult + loc.wyckoff.letter : 'none');
  const sn = g.snap([0.49, 0.02, 0.51]);
  check('snap near (½,0,½)', sn && sn.wyckoff.mult === g.order / 2, sn ? sn.p.map((x) => x.toFixed(3)).join(',') : 'none');
}

// a stored table wording that disagrees with the computation must be reported
{
  const info = SGX.data.catalogue.find((g) => g.number === 32);
  const bad = { ...info.settings[0], conditions: { general: { '0kl': 'k+l = 2n' }, special: { a: 'hkl: h = 2n' } } };
  const issues = new SGX.SpaceGroup(info, bad).verifyWyckoff();
  check('wrong table wordings are flagged', issues.length === 2, issues.join('; '));
}

// parser edge cases
const p = SGX.SymOp.parse('1/2+y, -x, z-1/4');
check('parse SHELX-style terms', p.toTriplet('ascii') === 'y+1/2,-x,z-1/4', p.toTriplet('ascii'));

// Patterson: symmetry symbols as in the tables, Harker vectors, and the
// bookkeeping origin + centring + Harker peaks = N² for every setting
{
  const sym = (id) => { const s = make(id).pattersonSymbol(); return s.symbol + (s.alt ? ` (${s.alt})` : ''); };
  check('Patterson symmetry P-1', sym('P-1') === 'P-1');
  check('Patterson symmetry P21/c', sym('P121/c1') === 'P 1 2/m 1');
  check('Patterson symmetry C2/c', sym('C12/c1') === 'C 1 2/m 1');
  check('Patterson symmetry Aem2', sym('Aem2') === 'Ammm (Cmmm)');
  check('Patterson symmetry Pnma', sym('Pnma') === 'Pmmm');

  const fam = (id) => make(id).harker().families.map((f) => `${f.map.toTriplet('ascii')}|${f.kind}|${f.peaks}x${f.weight}`);
  const h14 = fam('P121/c1');
  check('Harker vectors P21/c', JSON.stringify(h14) === JSON.stringify(['2x,1/2,2z+1/2|plane|2x2', '2x,2y,2z|general|4x1', '0,2y+1/2,1/2|line|2x2']), h14.join('; '));
  const h19 = fam('P212121');
  check('Harker planes P212121', h19.every((f) => f.includes('|plane|4x1')) && h19.length === 3, h19.join('; '));

  const bad = [];
  SGX.data.catalogue.forEach((info) => info.settings.forEach((s) => {
    const h = new SGX.SpaceGroup(info, s).harker();
    if (h.total !== h.N * h.N) bad.push(`${s.id}: ${h.total} ≠ ${h.N * h.N}`);
  }));
  check('Patterson vectors add up to N² in every setting', !bad.length, bad.join('; '));
}

// Dragging snaps by the distance in the drawing plane: an atom dragged next
// to an inversion centre at the wrong height still lands on it
{
  const g = make('P-1');
  const I = g.allOps[0].op;
  const r = g.snapDrag([0.51, 0.49, 0.31], I, 2);
  const loc = r && g.locate(r.map((x) => SGX.math.mod1(x)));
  check('drag snap onto inversion centre (P-1 along c)', loc && loc.wyckoff.dof === 0, JSON.stringify(r));
  const g2 = make('Pnma');
  const r2 = g2.snapDrag([0.3, 0.4, 0.31], g2.allOps[0].op, 2);
  check('no snap onto a mirror parallel to the drawing at the wrong height (Pnma along c)', r2 === null, JSON.stringify(r2));
}

// Dragging a Harker peak: the atom is recalculated so that the peak sits where it was put
{
  const bad = [];
  SGX.data.catalogue.forEach((info) => info.settings.forEach((s) => {
    const g = new SGX.SpaceGroup(info, s);
    const p = [0.18, 0.12, 0.31];
    g.pattersonPeaks(p).forEach((pk) => {
      if (g.pattersonLatticePoint(pk.pos) >= 0) return;
      const hd = g.peakHandle(pk.pos, p);
      if (!hd) { bad.push(`${s.id}: no handle`); return; }
      const want = {};
      [0, 1, 2].forEach((i) => { if (!g.peakFixed(hd, i)) want[i] = SGX.math.mod1(pk.pos[i] + 0.037 * (i + 1)); });
      const q = g.peakAt(hd, g.atomForPeak(hd, p, want));
      Object.entries(want).forEach(([i, v]) => { if (!SGX.math.isInt(q[+i] - v, 1e-6)) bad.push(`${s.id} ${pk.pos}`); });
    });
  }));
  check('dragging a Harker peak puts it where wanted (all peaks, all settings)', !bad.length, bad.slice(0, 5).join('; '));
}

// Harker section map: every Harker plane layer is recognised and holds peaks;
// summed over all layers along one axis, the section shows all N² vectors.
{
  ['ui/format.js', 'ui/diagram.js'].forEach((f) => vm.runInThisContext(fs.readFileSync(path.join(base, f), 'utf8'), { filename: f }));
  const D = SGX.diagram, M = SGX.math;
  const bad = [];
  const p = [0.1372, 0.2913, 0.4187];
  SGX.data.catalogue.filter((i) => i.available).forEach((info) => info.settings.forEach((set) => {
    const g = new SGX.SpaceGroup(info, set);
    D.harkerLayers(g).forEach((l) => {
      const r = D.section({ group: g, axis: l.axis, level: l.level, atom: p, beta: 104 });
      if (l.kind === 'plane' && !r.onPlane) bad.push(`${set.id} ${'uvw'[l.axis]}=${l.level}: not a plane`);
      if (!r.inLayer) bad.push(`${set.id} ${'uvw'[l.axis]}=${l.level}: empty`);
    });
    [0, 1, 2].forEach((axis) => {
      const levels = [...new Set(g.pattersonPeaks(p).map((pk) => M.mod1(pk.pos[axis]).toFixed(5)))].map(Number);
      const sum = levels.reduce((s, level) => s + D.section({ group: g, axis, level, atom: p, beta: 104 }).weightIn, 0);
      const N = g.orbit(p).length;
      if (sum !== N * N) bad.push(`${set.id} axis ${axis}: ${sum} ≠ ${N * N}`);
    });
  }));
  check('Harker sections: layers recognised, all N² vectors found layer by layer', !bad.length, bad.slice(0, 5).join('; '));
}

// Patterson group: centrosymmetric, no screw axes or glide planes, and its
// elements can be drawn in every view, as projection and as section
{
  const D = SGX.diagram, G = SGX.geometry;
  const bad = [];
  SGX.data.catalogue.filter((i) => i.available).forEach((info) => info.settings.forEach((set) => {
    const g = new SGX.SpaceGroup(info, set);
    const pg = g.pattersonGroup();
    if (!pg.centrosymmetric) bad.push(`${set.id}: not centrosymmetric`);
    if (pg.ops.length !== g._pattersonRotations().length) bad.push(`${set.id}: order`);
    // screws and glides arise only from a centring (as in C2/m), never in a P lattice
    if (set.centring === 'P' && pg.elementsInCell().some((e) => e.d.kind === 'screw' || e.d.kind === 'glide')) bad.push(`${set.id}: screw/glide`);
    [0, 1, 2].forEach((view) => {
      try {
        const p = [0.1372, 0.2913, 0.4187];
        const r1 = D.render({ group: g, view, beta: 104, atom: p, patterson: true, showElements: true });
        const r2 = D.render({ group: g, view, beta: 104, atom: p, patterson: true, showElements: true, secLevel: 0.5 });
        if (!r1.used.has('p-els') || !r2.used.has('p-els')) bad.push(`${set.id} view ${view}: no elements`);
      } catch (e) { bad.push(`${set.id} view ${view}: ${e.message}`); }
    });
  }));
  check('Patterson group: centrosymmetric, symmorphic, elements drawn in all views', !bad.length, bad.slice(0, 5).join('; '));
}

// Vector table: each cell r_i − r_j is Patterson-equivalent to the Harker
// vector of the family of its operation k; zero only on the diagonal; every
// row and column holds each operation once (group table)
{
  const M = SGX.math, bad = [];
  const p = [0.1372, 0.2913, 0.4187];
  SGX.data.catalogue.filter((i) => i.available).forEach((info) => info.settings.forEach((set) => {
    const g = new SGX.SpaceGroup(info, set);
    const T = g.vectorTable(), h = g.harker(), n = g.ops.length;
    T.forEach((row, i) => {
      if (new Set(row).size !== n || new Set(T.map((r) => r[i])).size !== n) bad.push(`${set.id}: row/col ${i} not a permutation`);
      row.forEach((k, j) => {
        const d = M.sub(g.ops[i].apply(p), g.ops[j].apply(p)).map(M.mod1);
        if ((k === 0) !== (i === j)) bad.push(`${set.id} (${i},${j}): k=${k}`);
        if (k === 0) return;
        const f = h.families.find((ff) => ff.ops.includes(k));
        const ok = f && g.pattersonOrbit(f.map.apply(p).map(M.mod1)).some((q) => q.every((x, c) => M.isInt(x - d[c], 1e-6)));
        if (!ok) bad.push(`${set.id} (${i + 1}) − (${j + 1}) not in family of (${k + 1})`);
      });
    });
  }));
  check('Vector table: cells match their Harker families, group-table structure', !bad.length, bad.slice(0, 5).join('; '));
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
