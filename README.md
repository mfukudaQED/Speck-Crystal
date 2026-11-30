# Speck Crystal

**Interactive crystal and molecular visualization with analytic impostors and progressive ambient occlusion.**

[Launch Speck Crystal](https://mfukudaqed.github.io/Speck-Crystal/) (P1 preview)

Speck Crystal extends [Speck](https://github.com/wwwtyro/speck) by Rye Terrell for interactive structural visualization, including non-orthogonal crystal cells and direct structure transfer from PQViewer 3DXR.

| Feature | P1 |
| --- | --- |
| Analytic spheres and cylinders | Native Speck renderer |
| Ambient occlusion | Progressive multi-view AO |
| Atom styles | Individual color and base radius; consistent bond endpoints |
| Structure input | XYZ, extended XYZ, Speck Crystal model JSON |
| Crystallographic view | Real-space [uvw] and reciprocal-space (hkl) |
| Export | PNG with transparent or solid background |
| Navigation | Mouse rotation, Shift-drag pan, scroll zoom; touch gestures |
| PQViewer | Explicit one-way structure transfer |

## Quick start

Open the Pages viewer. Choose **Structure** to load an XYZ file or a sample, and **Render** to adjust styles, the crystal view, AO, and background. Use **Share** to save a PNG. The share URL contains structure data: share it only intentionally.

For a local build:

```bash
npm install
npm run build
python3 -m http.server 8000
```

Open http://localhost:8000/. The distributed bundle is ready to serve without building.

## Send from PQViewer

Use the existing **Send to speck** button in the standalone 3D Viewer. Both Pages apps must be on the approved origin. The transfer uses the committed visible structure, stable atom/image IDs and an explicit opener handshake. No server upload or storage relay is required. P1 fits the transferred model rather than reproducing the source camera. Live sync, field data, isosurfaces and mesh layers are not included. A sampling domain is not transferred as a crystal lattice.

## Status

P1 beta.2 restores the original Speck FXAA alpha filtering and outline shader. Basic operation and the silhouette/outline correction were checked with Chromium/SwiftShader; physical-device touch and final image-quality evaluation remain pending. The PQViewer sender must be a compatible version; its release is managed separately. Cube and FieldCube are deliberately excluded until user review of P1.

## License

New contributions: MIT (Masahiro Fukuda). Original Speck code and other third-party components retain their respective licenses. See [LICENSE](LICENSE), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [LICENSES](LICENSES/).
