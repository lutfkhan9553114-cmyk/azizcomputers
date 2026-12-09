# three.js r187 (only the parts the homepage showcase uses)

`three-r187.min.js` is three.js 0.187.0 (MIT licence, see `LICENSE`) cut down to the classes
`assets/js/showroom-3d.js` uses, so visitors download about 146 KB (compressed) instead of 196 KB.
It is only fetched when a visitor scrolls near the 3D showcase.

If you use another three.js class in `showroom-3d.js` (`THREE.Something`), rebuild this file,
otherwise that class is `undefined`. `npm test` warns you when that happens.

How to rebuild (in any empty folder, not in the site):

```
npm install three@0.187.0 esbuild
```

Make `entry.js` with every `THREE.` name used in `showroom-3d.js`, plus the add-ons:

```js
export { WebGLRenderer, Scene, /* ...every THREE.Name used... */ } from 'three';
export { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
export { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
export { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
export { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
export { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
```

then

```
npx esbuild entry.js --bundle --format=esm --minify --legal-comments=none --outfile=three-r187.min.js
```

and put the three.js licence header back at the top of the file. A new three.js version gets a new
file name (`three-r188.min.js`, and the `import` line in `showroom-3d.js`), so browsers never mix an
old copy with new code.
