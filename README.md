# Space Group Explorer

Interactive explorer for the space groups 1–74 (standard settings; No. 14 also as P2₁/n and P2₁/a; Nos. 48, 50, 59, 68 and 70 with both origin choices).
Runs offline: open `index.html` in a browser.

## Features
- **Diagram** – projection along a, b or c with symmetry elements and atom images. Drag an atom; it snaps onto special positions.
- **Operations** – every operation as triplet, matrix and plain description. Tap one to highlight its element and image.
- **Positions** – Wyckoff positions with site symmetry and coordinates; centring sets fold away.
- **Reflections** – general and special conditions, reciprocal-lattice layers and a phasor diagram for any reflection.
- **Patterson** – Patterson symmetry, Harker planes and lines, all vectors with their weights, live for the current atom.
  Switch the diagram to *Patterson* to see the peaks and Harker sections in the cell.
- Light and dark theme, works on tablet and phone, printable A4 sheet.

## Tests
`node tests/engine.test.js`
