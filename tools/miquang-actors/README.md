# Actor model tools

Source FBX files stay outside the repository. Put `character-zombiegirl.fbx` and `clip-{idle,walk,run,scream,capture,death,turn}.fbx` in one folder, then run from the repo root:

```sh
MIXAMO_RAW=/path/to/raw node --preserve-symlinks tools/miquang-actors/mixamo/convert.mjs
MIXAMO_RAW=/path/to/raw node --preserve-symlinks tools/miquang-actors/mixamo/pack.mjs
node tools/miquang-actors/manifest.mjs
node tools/miquang-actors/verify.mjs
```

Conversion runs Three's FBXLoader and GLTFExporter in headless Chromium. It merges the meshes by material, prunes unused bones, removes walk and run root motion, and sets playback rates; `pack.mjs` resizes the textures for the High and Low files.

`verify.mjs` parses the shipped GLBs on the CPU and checks budgets, skin weights, motion, lifecycle and cleanup. It says nothing about GPU cost or how the model looks. `verify-street.mjs` is an optional boundary check against the street module.
