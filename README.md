<p align="center">
  <a href="https://openzilo.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="assets/wordmark.svg">
      <img src="docs/wordmark-dark.svg" width="146" alt="OpenZilo">
    </picture>
  </a>
</p>

<h1 align="center">🎄 OpenZilo Christmas Tree</h1>

<p align="center">Conduct a 3D dot-matrix Christmas tree and stardust nebula directly in your browser with an OpenZilo ring — pure frontend, zero backend, Web Bluetooth.</p>

<p align="center">
  <a href="https://ziloai.github.io/openzilo-xmas-tree/"><img src="https://img.shields.io/badge/Live%20Demo-Try%20Online-0a7ea4?logo=googlechrome&amp;logoColor=white" alt="Live Demo"></a>
  <a href="#connect-a-ring"><img src="https://img.shields.io/badge/Web%20Bluetooth-BLE-0082FC?logo=bluetooth&amp;logoColor=white" alt="Web Bluetooth"></a>
  <a href="https://github.com/ziloai/OpenZilo"><img src="https://img.shields.io/badge/OpenZilo-SDK-161b22?logo=github&amp;logoColor=white" alt="OpenZilo SDK"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MPL--2.0-555" alt="License MPL-2.0"></a>
  <a href="https://discord.gg/pTJZ3RMHA5"><img src="https://img.shields.io/badge/Discord-join-5865F2?logo=discord&amp;logoColor=white" alt="Join the OpenZilo Discord"></a>
</p>

<p align="center">
  <img src="docs/preview-ring.png" alt="OpenZilo dot-matrix ring intro" width="48%" />
  <img src="docs/preview-tree.png" alt="3D Emerald Fir Christmas tree" width="48%" />
</p>
<p align="center">
  <img src="docs/preview-nebula.png" alt="3D stardust particle nebula" width="48%" />
  <img src="docs/preview-mono.png" alt="Frost Silver-Ice Christmas tree theme" width="48%" />
</p>

<p align="center">
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="https://ziloai.github.io/openzilo-xmas-tree/">Live Demo</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#connect-a-ring">Connect a ring</a> ·
  <a href="#controls">Controls</a>
</p>

## Live Demo

Open the hosted static app directly in your browser — no installation required:

👉 **[https://ziloai.github.io/openzilo-xmas-tree/](https://ziloai.github.io/openzilo-xmas-tree/)**

Drag on the canvas to orbit, click **Ignite** to light up the tree, switch between **Emerald**, **Rose**, and **Frost** themes, or click **Connect Ring** in Chrome / Edge to conduct the scene with a real [OpenZilo](https://openzilo.com) ring over Web Bluetooth.

## Quick start

This is a **100% pure-frontend** static web app (ES modules + vendored Three.js, zero build step, zero server dependencies). Serve the repository root with any static HTTP server:

```bash
python3 -m http.server 8765
# or
npx serve .
```

Then open `http://localhost:8765` in **Chrome** or **Edge** (Web Bluetooth requires `https://` or `http://localhost`).

The interface supports both **English** and **简体中文** — click `中文` / `EN` in the top-right bar or press `L` at any time.

## Connect a ring

1. Wake your [OpenZilo](https://openzilo.com) ring and open the page in a Web Bluetooth-capable browser (**Chrome**, **Edge**, or **Brave** on macOS, Windows, Linux, or Android).
2. Click **Connect Ring** in the top-left bar and choose your OpenZilo ring from the browser Bluetooth picker.
3. Once connected, hold your hand still in a natural posture for **2 seconds** while the calibration bar fills. That neutral pose becomes `0°` for 1:1 gimbal-smooth 3D orbit and gentle camera tilt.
4. Click **Zero** or press `C` to realign after switching hands or rotating the ring. Click the status pill again at any time to disconnect.

The browser speaks OpenZilo Protocol v4 directly over Nordic UART Service (`6e400001-b5a3-f393-e0a9-e50e24dcca9e`), requesting 100 Hz with a 4-sample low-latency FIFO watermark (`0x0608`, ~40 ms/pkt) with automatic fallback on older firmware.

## Controls

| Action | Ring | Keyboard / UI |
| --- | --- | --- |
| Connect / disconnect ring | — | Click **Connect Ring** |
| Lock neutral 0° pose (2s hold) | Automatic on connect | `C` or **Zero** |
| Orbit 3D tree or stardust nebula | Turn / tilt hand (6-axis IMU) | Drag canvas or `←` / `→` |
| Ignite tree / light wave / focus photo or fireworks | Single-press side button | `Space`, **Ignite**, or click photo |
| Toggle **Christmas Tree ↔ 3D Stardust Nebula** | Quick wrist flick or double-tap ring | `T` or **Scatter / Assemble** |
| Switch theme (**Emerald** → **Rose** → **Frost**) | Double-press side button | `M` or theme button |
| Sparkle burst / wish fireworks | — | `W` / `F` |
| Toggle procedural holiday music box & beat pulse | — | `S` or **Sound** |
| Upload local photos / clear photos | — | `U`, **Photos**, or drag & drop |
| Switch language (**English** ↔ **简体中文**) | — | `L` or `中文` / `EN` |
| Switch stage directly (Ring / Tree / Nebula) | — | `1` / `2` / `3` |
| Auto demo / clean cinema view | — | `D` / `H` / `Esc` |

You can also open the page with query parameters for recording or kiosk displays:

- `?lang=zh` or `?lang=en` — force initial UI language
- `?mode=ring|tree|nebula` — start directly in a specific stage
- `?theme=holiday|rose|mono` — start in Emerald, Rose, or Frost theme
- `?hud=0` — start in clean cinema view (press `H` or `Esc` to restore UI)
- `?demo=1` — start automatic showcase playback

## How it works and privacy

Everything runs locally inside your browser tab:

- [js/ring-ble.js](js/ring-ble.js) implements OpenZilo Protocol v4 framing, CRC-16, and NUS Web Bluetooth streaming directly in JavaScript.
- [js/ring-input.js](js/ring-input.js) runs the 2-second zero-pose lock, 6-axis Mahony AHRS orientation filter, wrist-flick detector, and Catmull-Rom cubic playout buffer.
- [js/tree-scene.js](js/tree-scene.js) renders the Three.js dot-matrix ring, botanical particle fir tree, spiral light ribbon, aurora backdrop, butterflies, fireworks, and stardust nebula.
- [js/audio.js](js/audio.js) synthesizes the procedural Web Audio holiday music box and beat pulse.

No telemetry, no external CDN requests, and no server-side processing — your Bluetooth data and any local photos you drop into the nebula (loaded via `URL.createObjectURL` in browser memory only) never leave your device.

## License

Project code is licensed under [MPL-2.0](LICENSE). Vendored [Three.js](vendor/three/LICENSE) is MIT-licensed, and bundled [Inter](assets/inter-license.txt) and [IBM Plex Mono](assets/plex-license.txt) fonts are licensed under the SIL Open Font License 1.1. MPL-2.0 does not grant rights to the OpenZilo trademarks or wordmark.
