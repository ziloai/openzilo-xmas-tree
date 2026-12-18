<p align="center">
  <a href="https://openzilo.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="assets/wordmark.svg">
      <img src="docs/wordmark-dark.svg" width="146" alt="OpenZilo">
    </picture>
  </a>
</p>

<h1 align="center">🎄 OpenZilo 圣诞树</h1>

<p align="center">纯前端浏览器直连 OpenZilo 智能戒指，用 6 轴体感挥手操控 3D 点阵圣诞树与星尘星云——无需后端、无需安装，支持 Web Bluetooth。</p>

<p align="center">
  <a href="https://ziloai.github.io/openzilo-xmas-tree/"><img src="https://img.shields.io/badge/在线体验-Live%20Demo-0a7ea4?logo=googlechrome&amp;logoColor=white" alt="在线体验"></a>
  <a href="#连接戒指"><img src="https://img.shields.io/badge/Web%20Bluetooth-BLE-0082FC?logo=bluetooth&amp;logoColor=white" alt="Web Bluetooth"></a>
  <a href="https://github.com/ziloai/OpenZilo"><img src="https://img.shields.io/badge/OpenZilo-SDK-161b22?logo=github&amp;logoColor=white" alt="OpenZilo SDK"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MPL--2.0-555" alt="License MPL-2.0"></a>
  <a href="https://discord.gg/pTJZ3RMHA5"><img src="https://img.shields.io/badge/Discord-加入社区-5865F2?logo=discord&amp;logoColor=white" alt="加入 OpenZilo Discord"></a>
</p>

<p align="center">
  <img src="docs/preview-ring.png" alt="OpenZilo 3D 点阵戒指引导页" width="48%" />
  <img src="docs/preview-tree.png" alt="翡翠冷杉 3D 圣诞树" width="48%" />
</p>
<p align="center">
  <img src="docs/preview-nebula.png" alt="3D 星尘粒子星云" width="48%" />
  <img src="docs/preview-mono.png" alt="冰霜银蓝圣诞树主题" width="48%" />
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="https://ziloai.github.io/openzilo-xmas-tree/">在线体验</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#连接戒指">连接戒指</a> ·
  <a href="#交互控制">交互控制</a>
</p>

## 在线体验

打开在线链接即可直接体验，无需安装任何环境：

👉 **[https://ziloai.github.io/openzilo-xmas-tree/](https://ziloai.github.io/openzilo-xmas-tree/)**

在画布上拖动即可旋转视角，点击 **点亮** 展开 3D 圣诞树，自由切换 **翡翠 / 玫瑰 / 冰霜** 三套主题；在 Chrome 或 Edge 浏览器中点击左上角 **连接戒指**，即可通过 Web Bluetooth 直连 [OpenZilo](https://openzilo.com) 戒指进行体感操控。

## 快速开始

本项目为 **100% 纯前端** 静态应用（原生 ES Modules + 内置 Three.js，无需构建、无需后端）。在仓库根目录启动任意静态文件服务器即可本地运行：

```bash
python3 -m http.server 8765
# 或
npx serve .
```

在 **Chrome** 或 **Edge** 中访问 `http://localhost:8765`（Web Bluetooth 仅在 `https://` 或 `http://localhost` 安全上下文下可用）。

界面支持 **简体中文** 与 **English** 实时切换——随时点击右上角 `EN` / `中文` 或按 `L` 键。

## 连接戒指

1. 唤醒你的 [OpenZilo](https://openzilo.com) 戒指，并在支持 Web Bluetooth 的浏览器（macOS / Windows / Linux / Android 上的 **Chrome**、**Edge** 或 **Brave**）中打开页面。
2. 点击左上角 **连接戒指**，在浏览器弹出的蓝牙设备列表中选择你的 OpenZilo 戒指。
3. 连接成功后，保持手部自然放松静止 **2 秒** 等待校准进度条走满，当前姿态将锁定为 `0°` 零位，实现 1:1 丝滑云台跟随。
4. 换手或转动佩戴角度后，点击右上角 **归零** 或按 `C` 键即可重新校准；再次点击状态胶囊可随时断开连接。

前端通过 Nordic UART Service (`6e400001-b5a3-f393-e0a9-e50e24dcca9e`) 直接与戒指执行 OpenZilo Protocol v4 通信，默认请求 100 Hz、4 帧低延迟 FIFO 水位（`0x0608`，约 40 ms/包），旧版固件会自动平滑回退。

## 交互控制

| 动作 | 戒指操作 | 键盘 / 界面 |
| --- | --- | --- |
| 连接 / 断开戒指 | — | 点击 **连接戒指** |
| 锁定 0° 零位（静止 2 秒） | 连接后自动触发 | `C` 或 **归零** |
| 旋转 3D 圣诞树 / 星尘星云 | 转动 / 倾斜手腕（6 轴 IMU） | 拖动画布或 `←` / `→` |
| 点亮圣诞树 / 光波脉动 / 聚焦照片或释放烟花 | 单击侧键 | `Space`、**点亮** 或点击照片 |
| 切换 **圣诞树 ↔ 3D 星尘星云** | 快速甩腕或双击戒指 | `T` 或 **星云 / 聚合** |
| 切换主题（**翡翠** → **玫瑰** → **冰霜**） | 双击侧键 | `M` 或主题按钮 |
| 星火脉冲 / 许愿烟花 | — | `W` / `F` |
| 开关八音盒配乐与节拍脉动 | — | `S` 或 **音乐** |
| 上传本地照片 / 清空照片 | — | `U`、**上传照片** 或直接拖入窗口 |
| 切换语言（**简体中文** ↔ **English**） | — | `L` 或 `中文` / `EN` |
| 直接切换场景（戒指 / 圣诞树 / 星云） | — | `1` / `2` / `3` |
| 自动演示 / 纯净影院模式 | — | `D` / `H` / `Esc` |

支持通过 URL 参数快速定制录屏或展示模式：

- `?lang=zh` 或 `?lang=en` — 指定初始界面语言
- `?mode=ring|tree|nebula` — 直接进入指定阶段
- `?theme=holiday|rose|mono` — 指定初始主题（翡翠 / 玫瑰 / 冰霜）
- `?hud=0` — 启动纯净影院模式（按 `H` 或 `Esc` 恢复界面）
- `?demo=1` — 自动循环展示

## 架构与隐私

全部逻辑均在本地浏览器标签页内运行：

- [js/ring-ble.js](js/ring-ble.js)：纯 JavaScript 实现的 OpenZilo Protocol v4 帧编解码、CRC-16 校验与 Web Bluetooth NUS 通信。
- [js/ring-input.js](js/ring-input.js)：2 秒静止零位校准、6 轴 Mahony AHRS 姿态解算、甩腕检测与 Catmull-Rom 三次插值缓冲。
- [js/tree-scene.js](js/tree-scene.js)：Three.js 渲染引擎，包含点阵戒指、松针圣诞树、螺旋光带、极光夜空、光蝶、烟花与星尘星云。
- [js/audio.js](js/audio.js)：基于 Web Audio API 的程序化圣诞八音盒与节拍脉动合成器。

无统计上报、无外部 CDN 依赖、无任何服务器传输——蓝牙数据以及你拖入星云的本地照片（仅通过 `URL.createObjectURL` 加载在浏览器内存中）全程仅留在你的设备本地。

## 开源协议

项目代码采用 [MPL-2.0](LICENSE) 协议开源。内置的 [Three.js](vendor/three/LICENSE) 采用 MIT 协议，内置字体 [Inter](assets/inter-license.txt) 与 [IBM Plex Mono](assets/plex-license.txt) 采用 SIL Open Font License 1.1 协议。MPL-2.0 不授予 OpenZilo 商标或文字标识的使用权。
