# Birdscape · 鸟境

[简体中文](#简体中文) · [English](#english) · [下载 / Downloads](#下载与使用--downloads)

## 简体中文

鸟境是 macOS 和 Windows 上的离线鸟类博物馆屏保。它将历史鸟类图谱、中英双语展签与实时合成鸟鸣放在同一场展览里。近景主角的鸣声随图谱一起切换，中景与远景的鸟鸣构成空间声景。

- **正式下载版 Birdscape 0.4.2.1** 支持 Apple Silicon Mac、Intel Mac 和 Windows x64，包含 13 个合成鸟鸣条目和 12 幅匹配图谱。 [公开版说明](docs/USER_GUIDE.md)
- **V0.4.2.1 本机个人馆藏**含 40 个完整展品、41 个可播放条目，可切换纯合成、真实鸣句和混合森林。馆藏媒体由本机工作区提供。 [本机使用说明](docs/V0421_MEMORY.md)

## English

Birdscape is an offline bird museum screensaver for macOS and Windows. It pairs historical bird illustrations and bilingual exhibit labels with live birdsong synthesis. The featured bird's voice follows the plate on screen, with other birds calling from the middle and far distance.

- **Birdscape 0.4.2.1 downloads** cover Apple Silicon Macs, Intel Macs, and Windows x64. They include 13 synthesized birdsong entries and 12 matching plates. [Public release guide](docs/USER_GUIDE.md#english)
- **The V0.4.2.1 local personal collection** has 40 complete exhibits and 41 playable entries, with synthesis, recorded phrases, and a mixed forest. The collection media comes from a prepared local workspace. [Local Mac guide](docs/V0421_MEMORY.md)

## 下载与使用 / Downloads

在 GitHub Releases 下载对应安装包。 Download the package for your system from GitHub Releases. [Birdscape 0.4.2.1](https://github.com/zhongguozhang/Birdscape/releases/tag/v0.4.2.1) · [使用说明 / User guide](docs/USER_GUIDE.md) · [历史版 / Archive 1.0.0](https://github.com/zhongguozhang/Birdscape/releases/tag/v1.0.0)

| 系统 / System | 文件 / Package |
| --- | --- |
| macOS Monterey 12+ (Intel) | [Birdscape-0.4.2.1-macos-x64.dmg](https://github.com/zhongguozhang/Birdscape/releases/download/v0.4.2.1/Birdscape-0.4.2.1-macos-x64.dmg) |
| macOS Monterey 12+ (Apple Silicon) | [Birdscape-0.4.2.1-macos-arm64.dmg](https://github.com/zhongguozhang/Birdscape/releases/download/v0.4.2.1/Birdscape-0.4.2.1-macos-arm64.dmg) |
| Windows 10 / 11 x64 | [Birdscape-0.4.2.1-windows-x64.zip](https://github.com/zhongguozhang/Birdscape/releases/download/v0.4.2.1/Birdscape-0.4.2.1-windows-x64.zip) |

打开应用后可「预览屏保」或「设为屏保」。在「鸟类博物馆」选择「随机」和「60 秒」，图谱与近景主角的鸣声就会随展品一起更新。系统锁屏和休眠由系统独立管理。

On macOS, open the DMG and drag Birdscape into Applications. On Windows, extract the entire ZIP and launch `Birdscape.exe`. Choose **Preview screensaver** to try it or **Set as screensaver** to enable idle start while Birdscape is running. For one-minute changes, set the museum rotation to **Random** and the time per plate to **60 sec**.

## 构建与运行

使用 Node.js 24 和 pnpm 11，从项目根目录运行以下命令。

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm start
```

首次安装需要联网，桌面运行资源在本地。发布打包还需 Python 3.9 或更新版本。构建 macOS DMG 需要 macOS。发布脚本校验 Electron 官方运行时的 SHA-256，产物在 `artifacts/release-0.4.2.1/dist/`。

```sh
python3 scripts/package-release.py
# 仅制作 Windows 便携版
python3 scripts/package-release.py --target win32-x64
```

应用及 Birdscape 的改动采用 [CC BY-NC-SA 4.0](LICENSE)。独立素材与运行时的许可见 [第三方许可](THIRD_PARTY_LICENSES.md)。发布包使用 Distribution 馆藏。个人馆藏与研究试听的构建方式见 [个人馆藏启动与来源](PERSONAL_MUSEUM.md)。

## 浏览器试听与测试

在本工作区可离线打开 24 种候选试听（`artifacts/v034/listening/index.html`），其中有实际 Worklet 渲染的代表鸣句和连续样本、匹配图谱、原录音对照及听感评价。正式屏保沿用正式库，需使用独立个人构建才能选择个人馆藏。

```sh
pnpm dev
```

打开终端给出的本机地址，点「播放鸟鸣」试听所选鸟类，或点「预览屏保」试听原有自然声景。保持开发服务器运行即可用 `pnpm verify:browser` 在本机 Chrome 验证音频。原始 DSP 数值测试用 `pnpm verify:synth`。

## Living Bird Museum

默认「清晨森林」用实时合成的主角鸟鸣和近、中、远三个声场展示馆藏。设置中也有「林间午后」「山林溪谷」「夜间森林」和「单鸟纯净试听」。森林活跃度可选「静谧森林」（最多 2 声部）、「自然森林」（4–6 声部，默认 5）和「热闹森林」（最多 8 声部）。可独立调整总音量、主角与背景音量和空间纵深。相同地区换展时伴唱继续，跨地区时平滑换入新鸟群。主题属于生态风格演绎。

## V0.4 本机混合试听

本机版的主角和背景鸟鸣使用同一套空间调度。Electron 混合森林通过 30 分钟连续测试及 30 次换展。个人馆藏和真实鸣句素材保存在独立本机工作区。 [混合试听、物种及来源](HYBRID_BIRDSCAPE.md) · [验收和性能记录](TEST_REPORT.md)

The mixed forest uses one spatial scheduler for both audio sources. The Electron preview completed a 30-minute run with 30 exhibit changes. Personal collection packs and field recordings are stored in the local workspace. [Local collection audit](BATCH_COLLECTION.md)

## V0.4.1 馆藏试听 / Collection audition

本机版新增 24 种有对应历史图版的录音候选，经听评后达到 40 个完整本机馆藏。混合森林标为推荐。集中试听、逐种评价和录音归属见 [本机馆藏](COLLECTION_40_V041.md)。

The local build reaches 40 complete exhibits after auditioning a batch of 24 additional recorded species with matching historical plates. Mixed forest is marked as the recommended mode. The [collection notes](COLLECTION_40_V041.md) list the listening workflow and recording credits.

## V0.4.2 稳定性 / Stability

Apple Silicon 本机版完成 5 次冷启动、20 次自动化全屏进出和 2 小时混合森林测试，保留 44/44 原始音节回归。运行期间进程合计 RSS 持续增长，应用管理的解码缓存保持有界。真实锁屏、系统休眠、物理断网、实际登录启动和外接双屏仍待现场验收。 [验收报告](TEST_REPORT.md)

The local Apple Silicon build passed five cold starts, 20 automated screensaver exit cycles, a two-hour mixed-forest run, and all 44 original syllable checks. Combined process RSS continued to rise during playback, while the app-managed decode cache stayed within its limit. Physical lock, sleep, network disconnection, login launch, and multi-monitor behavior still need hands-on verification. [Test report](TEST_REPORT.md)

## V0.4.2.1 内存与可靠性 / Memory & Reliability

本机版以 64 MiB 有界缓存减少重复鸟鸣解码。20 分钟纯录音对照中，解码次数从 1,682 降至 191，渲染进程实占峰值从 282 MiB 降至 144 MiB。最终签名版通过两小时混合森林长测，共完成 120 次换展。两小时末的进程合计 RSS 从旧版约 910 MiB 降到约 768 MiB。渲染进程实占仍缓慢增长，八小时长测与真实系统验收待完成。 [内存与验收报告](TEST_REPORT.md)

The local build uses a bounded 64 MiB cache to reduce repeat birdsong decoding. In the 20-minute recorded-phrase comparison, decodes fell from 1,682 to 191 and peak renderer physical footprint fell from 282 MiB to 144 MiB. The signed build passed a two-hour mixed-forest run with 120 exhibit changes. Combined process RSS at the end fell from about 910 MiB to 768 MiB. Renderer footprint still rose gradually. Eight-hour and hands-on system tests are pending. [Memory and test report](TEST_REPORT.md)

## 鸟鸣试制与独立数据包

在浏览器打开欧洲林地试听（`artifacts/v031/refit/index.html`）和欧亚林地与庭园试听（`artifacts/v031/gardens/index.html`）和戴胜正式版对照（`artifacts/v031/hoopoe/index.html`），可比较带归属的原始录音、合成音节、鸣句和自然连续鸣唱样本。试制试听及其录音保存在本地 `artifacts/v031/`。复跑步骤、质量结果与收录限制见 [TEST_REPORT.md](TEST_REPORT.md) 和 [UPSTREAM_PROVENANCE.md](UPSTREAM_PROVENANCE.md)。

将审核通过的数据包放到 `data/collections/<pack-id>/`，再本地执行 `pnpm build`。包清单声明版本、物种、合成格式、归属与各文件 SHA-256。构建将素材转入应用的离线资源，添加数据包无需修改核心应用代码。结构和收录条件见 [数据包规范](data/collections/README.md)。

对照时，在「试听鸟类」选欧乌鸫，固定 macOS 输出设备、系统音量和 Birdscape 音量。依次试听「V0.2 博物馆单鸟」「V0.3 单鸟纯净试听」「V0.3 森林声景」。切换试听档后按「播放鸟鸣」，每档留出时间听完整鸣句及停顿。

珠颈斑鸠研究包可在独立 Electron 构建中听审，也可直接打开本机试听页比较 24 种候选。 [实验范围及操作说明](COLLECTION_40.md) · 本机试听（`artifacts/v033/listening/index.html`）

## 鸟类清单

Japanese great tit、Black-capped chickadee、Siberian jay、Bengalese finch、Zebra finch、Japanese bush warbler (uguisu)、Common blackbird、Common nightingale、Eurasian wren、Common cuckoo、Tawny owl、Japanese white-eye (mejiro)，以及 V0.3.1 收录的 Eurasian Hoopoe。前十二个名称取自原始清单。

## 项目结构

- `src/lib/audio.ts` 保留旧输出链路和试听对照。
- `src/lib/forest.ts` 管理博物馆空间声场、近景主角和背景过渡。
- `src/lib/natural.ts` 根据原始音节、序列及语法生成自然鸣句。
- `data/museum.json` 和 `static/museum/` 保存馆藏元数据及本地图谱。
- `src/routes/` 提供试听、设置和全屏视图。
- `desktop/` 管理菜单栏、窗口、电源事件及配置持久化。
- `vendor/lyrebird/` 保存固定版本的算法、手工清单和许可材料。
- `scripts/` 包含可复跑的 Chrome 和 Electron 验收。

详见 [资源与验收](TEST_REPORT.md)、[来源](UPSTREAM_PROVENANCE.md) 和 [许可证](THIRD_PARTY_LICENSES.md)。

## V0.1.1 鸟鸣体验

「试听对照」提供 V0.1 原始声音、V0.1.1 增强声音、单鸟自然鸣唱和多鸟自然声景。对比前两项时选择同一鸟种并保持音量滑杆位置。增强对照默认使用 +6 dB 档，选高响度时使用 +12 dB 档。声音同时受 macOS 当前输出设备和系统音量影响。

「预览屏保」按声景模式与播放时长启动。单鸟模式优先使用多选列表中的第一种，未选择时使用试听鸟类。其他模式使用多选列表或随机组合。关闭博物馆屏保时可选择这些模式。默认森林合唱，无限持续，鸣唱段之间保留休息。

界面支持简体中文、English 或跟随系统。基础鸟类名称来源见 `data/bird-names.json`。运行 `pnpm verify:collections` 验证数据包的收录与拒绝分支，运行 `pnpm verify:natural` 验证数据与调度，运行 `pnpm verify:endurance` 实测 30 分钟 Electron 播放。

## 博物馆展签与轮播

在设置页选择「预览屏保」即可打开博物馆。默认随机轮播，每张图谱展示 120 秒。应用运行期间，随机模式每次预览会避开上一张展出的图谱。也可选择顺序、收藏和固定单鸟。主角鸟鸣随图谱切换。如需只听画面中物种的鸣声，可将森林声景设为「单鸟纯净试听」。展签语言可单独选择简体中文、English 或中英双语，布局可自动适配、居中或左右排列。亮度、科普信息、声波和时钟均可调整。取消「使用博物馆屏保」可返回原有自然声景画面。

本地馆藏有 Gould、Audubon 及《Fauna Japonica》的图谱。展签、图谱与近景主角使用同一馆藏 ID。选择「单鸟纯净试听」可辨认主角的声音。图谱及鸣叫资源均在本地。 [馆藏清单](data/museum.json) · [图像与音频许可](THIRD_PARTY_LICENSES.md)

构建后可用 `node scripts/verify-museum.mjs` 验证 Electron。环境变量 `BIRDSCAPE_MUSEUM_TARGET=electron-window` 选择静音隔离窗口运行 30 分钟的 Electron 长测，`BIRDSCAPE_MUSEUM_MS` 指定毫秒数。运行 `node scripts/verify-forest.mjs` 验证声场。
