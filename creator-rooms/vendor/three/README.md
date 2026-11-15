# three.js, vendored

three.js **r186** (npm `three@0.186.1`), MIT — see `LICENSE`. Creator Rooms' own copy, the same
files as `machine-imaginaire/vendor/three/` (that folder's README says how they were
fetched and bundled, and how to update them).

- `three.module.min.js` — the whole library as one minified ES module.
- `addons/OrbitControls.js` — unmodified from `examples/jsm/controls/`. It does
  `import ... from 'three'`, which the import map in `../../index.html` points at
  `three.module.min.js`.
