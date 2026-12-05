# three.js, vendored once for the whole site

three.js **r186** (npm `three@0.186.1`), MIT — see `LICENSE`. Every 3D game loads this one
copy: its `index.html` has an import map

```html
<script type="importmap">
  { "imports": { "three": "../vendor/three/three.module.min.js", "three/addons/": "../vendor/three/addons/" } }
</script>
```

so its modules say `import * as THREE from 'three'` and
`import { OrbitControls } from 'three/addons/controls/OrbitControls.js'`. The site keeps no
build step and no runtime dependency: the page loads these files as they are. (Until
2026-12-04 each game carried its own copy; they were all the same release.)

- `three.module.min.js` — `build/three.module.js` and the `three.core.js` it imports,
  bundled into one ES module and minified. r186 no longer ships a minified build.
- `addons/` — unmodified copies from `examples/jsm/`, in the same folders, only the ones a
  page uses: `controls/OrbitControls` (Creator Rooms, Pocket Express),
  `objects/MarchingCubes` and `exporters/STLExporter` (Machine Imaginaire),
  `loaders/GLTFLoader` with the `utils/BufferGeometryUtils` it imports, and
  `utils/SkeletonUtils` (Wizz Delivery's Kenney models). They `import ... from 'three'`,
  which the page's import map resolves. To add one, copy it from `examples/jsm/` into the
  matching folder here.

To update (every 3D game moves with it, so run their tests afterwards), outside the repo —
npm is only a way to fetch the files, never a dependency of the site:

```sh
npm install three esbuild
npx esbuild node_modules/three/build/three.module.js --bundle --minify --format=esm \
  --legal-comments=inline --outfile=three.module.min.js
# then copy each file listed under addons/ above from node_modules/three/examples/jsm/
```
