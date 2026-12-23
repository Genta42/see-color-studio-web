# Wall finder: model and runtime

Used by `js/autowall-worker.js` for the user's own photos. Runs on the device; photos are never sent anywhere.
Downloaded on 2026-12-23 with ∆'s OK.

| Files | What | Source | Licence |
| --- | --- | --- | --- |
| `slim/*.onnx` | SlimSAM-77 (uniform), a small version of Meta's Segment Anything | https://huggingface.co/Xenova/slimsam-77-uniform (revision `5850ab45f587c112167512ffef949107115e26a0`), from https://github.com/czg1225/SlimSAM | Apache-2.0 |
| `ort/*` | ONNX Runtime Web 1.31.1 | https://www.npmjs.com/package/onnxruntime-web | MIT |

The two `.js` files in `ort/` are the package's `.mjs` files renamed, contents unchanged: some app wrappers serve `.mjs` with the wrong type.
Both licences allow commercial use. Keep this file with the models.
