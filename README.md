# Birdscape · 鸟境

Birdscape 1.0 是一款离线鸟类博物馆屏保，结合历史科学图谱、双语展签和实时合成鸟鸣。正式版有 13 个可合成鸟鸣条目和 11 幅匹配图谱。

Birdscape is an offline birdsong museum screensaver for macOS and Windows. It pairs historical scientific illustrations and bilingual exhibit labels with live birdsong synthesis.

## 下载与使用

在 GitHub Releases 下载对应文件，并按使用说明安装和设置。 [下载 Birdscape 1.0](https://github.com/zhongguozhang/Birdscape/releases/tag/v1.0.0) · [使用说明](docs/USER_GUIDE.md)

| 系统 | 文件 |
| --- | --- |
| macOS Monterey 12+（Intel） | `Birdscape-1.0.0-macos-x64.dmg` |
| macOS Monterey 12+（Apple Silicon） | `Birdscape-1.0.0-macos-arm64.dmg` |
| Windows 10／11 x64 | `Birdscape-1.0.0-windows-x64.zip`（便携版） |

打开应用后可「预览屏保」或「设为屏保」。在「鸟类博物馆」选择「随机」和「60 秒」，图谱与近景主角的鸣声就会随展品一起更新。系统锁屏和休眠由系统独立管理。

本机个人馆藏已完成新一批鸟种筛选与验收。审核、录音署名和测试摘要可在源码仓库查看。 [批量馆藏记录](BATCH_COLLECTION.md)

## 构建与运行

使用 Node.js 24 和 pnpm 11，从项目根目录运行以下命令。

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm start
```

首次安装需要联网，桌面运行资源在本地。发布打包还需 Python 3.9 或更新版本。构建 macOS DMG 需要 macOS。发布脚本校验 Electron 官方运行时的 SHA-256，产物在 `artifacts/release-1.0/dist/`。

```sh
python3 scripts/package-release.py
# 仅制作 Windows 便携版
python3 scripts/package-release.py --target win32-x64
```

应用及 Birdscape 的改动采用 [CC BY-NC-SA 4.0](LICENSE)。独立素材与运行时的许可见 [第三方许可](THIRD_PARTY_LICENSES.md)。发布包使用 Distribution 馆藏。个人馆藏与研究试听的构建方式见 [个人馆藏启动与来源](PERSONAL_MUSEUM.md)。

## 浏览器试听与测试

在本工作区可离线打开 [24 种候选试听](artifacts/v034/listening/index.html)，其中有实际 Worklet 渲染的代表鸣句和连续样本、匹配图谱、原录音对照及听感评价。正式屏保沿用正式库，需使用独立个人构建才能选择个人馆藏。

```sh
pnpm dev
```

打开终端给出的本机地址，点「播放鸟鸣」试听所选鸟类，或点「预览屏保」试听原有自然声景。保持开发服务器运行即可用 `pnpm verify:browser` 在本机 Chrome 验证音频。原始 DSP 数值测试用 `pnpm verify:synth`。

## Living Bird Museum

默认「清晨森林」用实时合成的主角鸟鸣和近、中、远三个声场展示馆藏。设置中也有「林间午后」「山林溪谷」「夜间森林」和「单鸟纯净试听」。森林活跃度可选「静谧森林」（最多 2 声部）、「自然森林」（4–6 声部，默认 5）和「热闹森林」（最多 8 声部）。可独立调整总音量、主角与背景音量和空间纵深。相同地区换展时伴唱继续，跨地区时平滑换入新鸟群。主题属于生态风格演绎。

## 鸟鸣试制与独立数据包

在浏览器打开[欧洲林地试听](artifacts/v031/refit/index.html)和[欧亚林地与庭园试听](artifacts/v031/gardens/index.html)和[戴胜正式版对照](artifacts/v031/hoopoe/index.html)，可比较带归属的原始录音、合成音节、鸣句和自然连续鸣唱样本。试制试听及其录音保存在本地 `artifacts/v031/`。复跑步骤、质量结果与收录限制见 [TEST_REPORT.md](TEST_REPORT.md) 和 [UPSTREAM_PROVENANCE.md](UPSTREAM_PROVENANCE.md)。

将审核通过的数据包放到 `data/collections/<pack-id>/`，再本地执行 `pnpm build`。包清单声明版本、物种、合成格式、归属与各文件 SHA-256。构建将素材转入应用的离线资源，添加数据包无需修改核心应用代码。结构和收录条件见 [数据包规范](data/collections/README.md)。

对照时，在「试听鸟类」选欧乌鸫，固定 macOS 输出设备、系统音量和 Birdscape 音量。依次试听「V0.2 博物馆单鸟」「V0.3 单鸟纯净试听」「V0.3 森林声景」。切换试听档后按「播放鸟鸣」，每档留出时间听完整鸣句及停顿。

珠颈斑鸠研究包可在独立 Electron 构建中听审，也可直接打开本机试听页比较 24 种候选。 [实验范围及操作说明](COLLECTION_40.md) · [本机试听](artifacts/v033/listening/index.html)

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
