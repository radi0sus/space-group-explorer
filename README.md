# Space Group Explorer

Interactive explorer for space groups (so far: No. 14 in the settings P2₁/c, P2₁/n, P2₁/a, unique axis b).
Works offline: open `index.html` in a browser, no server or build step needed.

## Features
- Projection of the unit cell along a, b or c with symmetry elements; drag any atom image,
  it snaps onto special positions (multiplicity and site symmetry update live).
- Symmetry operations as triplet, augmented matrix and plain-language description;
  tap one to highlight its element and the image it produces. Group table and SHELX LATT/SYMM cards.
- Wyckoff positions with computed coordinates, site symmetries and extra reflection conditions.
- Reflection conditions (general and special), reciprocal-lattice layers coloured by absence cause,
  and a structure-factor phasor diagram for any reflection.
- Dark/light theme, tablet-friendly touch targets, printable A4 reference sheet.

## How it works
Only generators, the centring letter and the Wyckoff letters with one representative
triplet each are stored (`js/data/groups.js`). Everything else is computed in `js/core/`:

| File | Purpose |
|---|---|
| `core/math.js` | fractions, 3×3 algebra, affine solver |
| `core/symop.js` | (R \| t) operations, parsing and formatting |
| `core/geometry.js` | geometric interpretation (axis, plane, screw/glide part, location) |
| `core/group.js` | group generation, orbits, site symmetry, Wyckoff check, elements in the cell, reflection conditions |
| `ui/*.js`, `main.js` | rendering and interaction |

The Wyckoff table is cross-checked against the special positions computed from the operations;
the result is shown under *Positions*.

## Adding a group
Add an entry to `DETAIL` in `js/data/groups.js` (generators + Wyckoff letters/representatives),
then run `node tests/engine.test.js` after adding reference values for it.

## Tests
`node tests/engine.test.js` — checks operations, Wyckoff positions, general and special
reflection conditions and SHELX cards against known values.
