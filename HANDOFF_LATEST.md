# 最新交接

## V0.5.2 正式公开版 / Public release

从 `main` 运行 `pnpm check`、`pnpm verify:collections` 和 `pnpm verify:synth`，在 macOS 上用 `python3 scripts/package-release.py` 制作三个平台的下载包。资源来自本仓库的 Distribution 清单，不依赖个人工作区。发布页保留 SHA-256 下载校验。 [构建](BUILD.md) · [下载](https://github.com/zhongguozhang/Birdscape/releases/tag/v0.5.2)

## V0.4.2.1 正式公开版

公开下载为 `v0.4.2.1`，包含 Apple Silicon 和 Intel Mac DMG、Windows x64 便携 ZIP、校验文件及双语使用说明。默认产物路径 `artifacts/release-0.4.2.1/dist/`。公开构建仅使用 Distribution 馆藏，使用 `scripts/package-release.py` 构建，以及 `scripts/verify-release.mjs` 验证成品。 [正式发布页](https://github.com/zhongguozhang/Birdscape/releases/tag/v0.4.2.1) · [1.0.0 历史版](https://github.com/zhongguozhang/Birdscape/releases/tag/v1.0.0)

## V0.4.2.1 本机内存与可靠性

双击 `artifacts/v0421/Birdscape.app`。本机签名身份 `org.birdscape.personal` 和首选项目录保持相同。旧包仍在 `artifacts/v042/Birdscape.app`，对应 `e44126a`。 [启动、回退和现场检查](docs/V0421_MEMORY.md)

原始日志、CSV 和趋势图在 `artifacts/v0421/`。四组 30 分钟文件以 `before-` 开头，配对 20 分钟文件以 `cache-` 开头，最小解码复现以 `primitive-` 开头。用 `scripts/verify-memory.mjs` 和 `scripts/summarize-memory.py` 复跑。实际测试见 [验收报告](TEST_REPORT.md)。

最终签名版的两小时数据为 `final-2h.ndjson`，趋势汇总为 `endurance-2h-summary.json`。暂存签名包与交付副本使用相同的资源签名。下一次长测可对照 `worklet-*.ndjson` 细分持续合成的原生分配。8 小时及真实系统验收保持待测。

重建时仍从 `artifacts/v041/approved` 加载本机批准资源，使用 `BIRDSCAPE_LOCAL_VERSION=0.4.2.1` 和 `scripts/bird-data/stage.mjs --personal --hybrid` 构建独立暂存目录。向 `scripts/package-personal.py` 提供该暂存目录及新的 `Birdscape.app` 输出路径。现有实例退出后再启动另一版，可沿用原设置和收藏。

## V0.4.2 本机独立 Mac 版

双击 `artifacts/v042/Birdscape.app`。本机签名身份为 `org.birdscape.personal`，采用 ad-hoc 签名。原 V0.4.1 应用、个人配置和候选评价均保留。回退至 `561c204` 或双击 `artifacts/v041/打开V0.4.1鸟类博物馆.command`。 [本机使用及现场验收](docs/V042_PERSONAL_MAC.md)

重建时先使用 `scripts/bird-data/stage.mjs --personal --hybrid`，指定 `BIRDSCAPE_DATA_SOURCE=artifacts/v041/approved`、`BIRDSCAPE_DATA_OUTPUT=artifacts/v042/staging` 与 `BIRDSCAPE_LOCAL_VERSION=0.4.2`。然后用 `python3 scripts/package-personal.py --settings artifacts/v041/personal-profile/settings.json --output /path/to/fresh/Birdscape.app` 打包至新的目的地。原始运行时和校验表由既有 Electron 缓存提供。测试原始采样位于 `artifacts/v042/`，测试脚本列于 [测试报告](TEST_REPORT.md)。

最终签名版两小时报告为 `artifacts/v042/final-2h-summary.json`。音频缓存、调度及窗口退出验证通过。调试渲染进程内存时可对照 `memory-visual.ndjson`、`memory-physical.ndjson`、`memory-mixed.ndjson` 和 `native-footprint.ndjson`。真实锁屏、休眠唤醒、物理断网、注销登录和外接双屏仍按现场清单验收。

## V0.4.1 Collection 40

使用 `artifacts/v041/打开V0.4.1鸟类博物馆.command` 启动。本机集中试听页位于 `artifacts/v041/listening/index.html`。批量核入后正式馆藏有 41 个条目、40 幅图版。另有 9 种保留在试听页。逐种听评保存在 `artifacts/v041/hearing-all.json`。V0.4 回退点为 `956427b`，V0.3.5 为 `f110635`。 [逐种信息、许可及复跑](COLLECTION_40_V041.md)

## V0.4 混合鸟鸣博物馆

本机从 `artifacts/v04/打开混合鸟鸣博物馆.command` 启动，运行配置独立。用户可在 `artifacts/v04/listening/index.html` 集中试听并导出评价。已有的 V0.3.5 个人精选包保留在原目录，源码回退点为 `f110635`。

后续以 `artifacts/v04/samples/manifest.json` 里已试听的版本指纹与用户回复核对入库。五种新录音和珠颈斑鸠录音版待核入。运行与来源见 [V0.4 说明](HYBRID_BIRDSCAPE.md)。

## V0.3.5 批量个人馆藏

在已准备个人馆藏的本机工作区，双击 `artifacts/v035/打开个人馆藏.command`。含珠颈斑鸠，共 8 个 Personal 包。默认个人配置为「全部馆藏」、随机、60 秒。全部 23 个候选可从本机 `artifacts/v035/listening/index.html` 访问。完整听审存档保存在本机 `artifacts/v035/user-hearing.json`。导入和核查方式见 [批量馆藏](BATCH_COLLECTION.md)。

## 1.0.0

按 [使用说明](docs/USER_GUIDE.md) 下载并运行对应平台包。使用 Node.js 24、pnpm 11 和 Python 3.9+，先执行 `pnpm install --frozen-lockfile --ignore-scripts`，再在 macOS 执行 `python3 scripts/package-release.py` 重建三份发行包。脚本下载或复用官方 Electron 归档并校验，校验清单与安装文件在 `artifacts/release-1.0/dist/`。本机个人馆藏沿用其独立构建流程。

## V0.3.4 Personal Museum

珠颈斑鸠精选配方已通过个人使用审核及用户听感评价。用 [本机个人馆藏启动流程](PERSONAL_MUSEUM.md) 打开独立构建，配置位于 `artifacts/v034/personal-profile`。正式构建为 13 个合成条目、11 幅图谱，个人版另有珠颈斑鸠。候选可在 [离线试听页](artifacts/v034/listening/index.html) 查看来源与评价。两套构建分别从各自的馆藏目录获取资源。

重建精选包时使用 `artifacts/v034/dove-fit-source/fit.json` 和 `fit.log` 及原聚类成员台账，同时提供对应的独立对照与用户听审记录。研究版素材仍保存在 V0.3.3 隔离目录。

## V0.3.3 Collection 40

正式库仍为 13 条实时合成鸟鸣与 11 幅图谱。当前工作区增加 16 个实验候选，共 24 个，个人可用库尚无通过双重审核的物种。当前构建可按 [README](README.md) 原命令启动。实验鸣句、图版和原录音对照集中在 [离线试听页](artifacts/v033/listening/index.html)。

珠颈斑鸠在隔离 Electron 研究版中仍可播放。启动命令、第一批未通过原因、使用范围及来源台账入口见 [Collection 40](COLLECTION_40.md)。原项目运行库与固定上游均保留。数据生产生成的试听文件、归档审计、截图及长测日志保存在 `artifacts/v033/`。

当前工作树用固定的 Lyrebird Worklet 和手工清单实现浏览器试听、Electron 全屏和本地设置。启动及复验命令见 [README.md](README.md)。

原版基础构建在 `/tmp/birdscape-review/Lyrebird-main/pipeline` 执行，输出 `app/static/lyrebird/`。只使用默认依赖及手工清单。发现临时目录已清理时可按 [UPSTREAM_PROVENANCE.md](UPSTREAM_PROVENANCE.md) 中的固定 SHA 重新获取源码并执行 `uv sync --locked` 与 `uv run lyrebird-pipeline build`。原版生成资源对桌面启动无依赖。

实机关注项及数值证据见 [TEST_REPORT.md](TEST_REPORT.md)。

## V0.1.1 交接

入口仍为 `pnpm build` 和 `pnpm start`。界面内「试听对照」可听原声、增强、单鸟持续或多鸟持续声景。合成与输出在 `src/lib/audio.ts` 和 `src/lib/output.ts`，自然调度与可注入随机源在 `src/lib/natural.ts`。当时使用 `data/packs.json`。V0.3.1 已迁移至 `data/collections/`。扩包需要已拟合条目的逐条归属或可审查的新来源，详见路线图。

若 Electron 长测遇到宿主窗口中断，可通过本机静态服务器提供 `build/`，设置 `BIRDSCAPE_DEV_URL` 后执行 `node scripts/verify-headless-endurance.mjs`。Chrome 备用测试的结果仅代表实际 Web Audio 运行及资源释放。

30 分钟 Chrome 与 Electron 525 秒重试的具体读数见 [TEST_REPORT.md](TEST_REPORT.md)。先用桌面试听原声和增强同一鸣句，再试听单鸟和多鸟持续模式。长测保留了实际系统中断记录。

## V0.1.1.1 启动热修复

先完全退出打开的实例，然后在项目根目录运行 `./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron .`。本工作区的 `build/` 已更新。可用 `BIRDSCAPE_TRACE=1` 记录首帧与渲染器就绪、屏保退出事件。

使用独立 Node 运行 `node scripts/verify-startup.mjs` 可复验冷启动、自然音频、全屏返回和原配置兼容。设置 `BIRDSCAPE_IDLE_ONLY=1` 仅跑真实空闲，使用临时配置的 1 分钟阈值。测试读取原配置作为副本，变更仅写入测试目录。截图和日志在 `artifacts/hotfix/`。

原始持续纯白的具体触发条件仍未知。若再现，保留当时的窗口截图、启动日志和是否在进入全屏，并注明是首次启动还是已有实例被激活。

## V0.2 交接

用原 Electron 命令在项目根目录启动。博物馆是默认屏保，可以在设置里关闭以返回自然声景。馆藏元数据和图谱分别位于 `data/museum.json` 和 `static/museum/`，加入条目前先核对历史名称与音频库存的学名。设置默认值共用 `data/museum-defaults.json`。

展陈组件为 `src/lib/Museum.svelte`，支持候选图谱解码失败时略过该图版。其音频沿用 `BirdscapeAudio.startNatural`。切换前清除旧定时事件并释放音频上下文。验收脚本会将 Worklet 收到的音节形状与展签选定物种比对。局部运行截图及原始采样保留在 `artifacts/museum/`。

博物馆 30 分钟 Chrome 长测以及 Electron 原生短测见 [TEST_REPORT.md](TEST_REPORT.md)。截图 `artifacts/museum/electron-museum.png` 和 `artifacts/museum/settings.png` 由实际 Electron 窗口采集。

## V0.3 交接

按 [README.md](README.md) 的直接命令启动工作区中已构建的应用。设置内可选欧乌鸫，固定系统设备及音量，对比 V0.2 单鸟、V0.3 单鸟和 V0.3 森林。实验拟合可从 `artifacts/v03/pilot-2/` 单独试听，每个文件以学名开头。

`ForestAudio` 在 `src/lib/forest.ts` 管理一个持续的混音图。音层容量合计等于 4–6 个声部配置，初始默认 5。每个声层 Worklet 仍用原生逐声部声像。 `Museum.svelte` 屏保只在同一实例更新前景，出场旧前景时先减音量并停止排程。跨区更新中、远层。应用退出沿用 Electron 关窗和电源事件停止处理。

试制以 `data/pilots/european-woodland.json` 作为唯一素材入口，运行方式、获取记录与冒烟核对见 [UPSTREAM_PROVENANCE.md](UPSTREAM_PROVENANCE.md)。正式发布的参数、资料与图谱需要共同验收。证据集中在 `artifacts/v03/`，包含 Electron 原始采样、拟合日志和实际窗口截图。

最终实测路径为实际 Electron 隔离窗口 1,803.6 秒，以及独立原生全屏和空闲测试。看 [TEST_REPORT.md](TEST_REPORT.md) 的 V0.3 部分。真机音量与自然感在「试听对照」中完成，实际锁屏、休眠唤醒与物理断网留待现场复验。

## V0.3.1 交接

- 桌面依旧使用 [README.md](README.md) 的 Electron 直接启动命令。「森林声景」选择场景，「森林活跃度」切换静谧、自然、热闹。总音量相同时可继续用现有「试听对照」比较旧版单鸟、新版单鸟及森林。
- [欧洲林地试听](artifacts/v031/refit/index.html) 对照 4 种鸟的原录音、独立录音、派生音节、鸣句和自然生成，并保留 V0.3 鸣句。[第二批试听](artifacts/v031/gardens/index.html) 涵盖树麻雀、云雀、珠颈斑鸠的第一次试制。样本保存于本地，[戴胜正式版对照](artifacts/v031/hoopoe/index.html)包含已收录的两套三音节鸣句。应用设置和展陈内均可选到。另有[珠颈斑鸠独立录音对照](artifacts/v031/spotted-dove/index.html)。正式库中 13 个条目和 11 幅图谱可离线使用。
- 审查及试制脚本运行前可检查固定上游 SHA。来源清单及录音散列在 `data/pilots/`，试制结果、失败样本和机测日志在 `artifacts/v031/`。独立数据包的安装格式见 [data/collections/README.md](data/collections/README.md)。
- 人工听感、系统实际锁屏和休眠唤醒、物理断网仍需现场验收。V0.3 仍可回退到 `71db8a9`。
- 最终构建的 Electron 30 分钟声景长测与原生全屏退出均通过。[戴胜全屏截图](artifacts/v031/release-native-hoopoe/electron-museum.png)。主日志为 `artifacts/v031/stable-endurance.ndjson`，复验配置和性能详情见 [TEST_REPORT.md](TEST_REPORT.md)。

## Bird Audio Expansion Pilot V0.1 交接

- 试验源码和报告在 [experiments/bird-audio-expansion](experiments/bird-audio-expansion/REPORT.md)。本机生成区为 artifacts/audio-expansion-pilot/listening。按 [试听指南](experiments/bird-audio-expansion/LISTENING_GUIDE.md) 启动本机播放器。试验模式与已发布 V0.3.1 的应用分开运行。
- 上游先核对逐条署名、原始出处和派生参数分发范围，再决定订正归属与正式数据包。XC_API_KEY 本机未配置。已有未发送的 [英文询问草稿](experiments/bird-audio-expansion/AUTHOR_REQUEST_DRAFT.md)。建议先用珠颈斑鸠完成跨路线耳听，并单独试听纯合成、纯真实鸣句和混合三组森林。
- 三种模式均完成 30 分钟实测。合成组 Chrome 进程树 RSS 首尾增加约 223 MiB，复验时按进程和堆采样。三组各自的日志保存在 artifacts/audio-expansion-pilot/benchmark。上游可复验输入已移入本机长期生成区，试听重建无需依赖临时下载目录。 [技术记录](experiments/bird-audio-expansion/ROUTE_C_HYBRID_PILOT.md)

## V0.3.2 交接

- 正式启动仍用项目根目录 Electron。开发者按 [流水线说明](BIRD_DATA_PIPELINE.md) 运行来源核对、包生成、验证及隔离构建。珠颈斑鸠私人构建目录见 `artifacts/v032/preview-app.json`，用户设置应指定 `--user-data-dir` 指向独立的本机预览配置。
- [首批本机试听](artifacts/v032/listening/index.html)有八种合成和一条独立原录音。珠颈斑鸠试验包含图版、训练台账、校准及独立录音指标，公开权限、同叫型对照和人工听审仍待完成。只需配置文件即可续查 72 条 xeno-canto 条目。
- 最终原生全屏和 30 分钟 Electron 隔离长测均通过，正式应用 5 次冷启动无白屏。已按 PID 和页面堆拆解长测内存变化。旧试验的 +223 MiB 仍待对同一环境进一步定位。 [性能摘要](artifacts/v032/electron-endurance-summary.json) · [实际珠颈斑鸠全屏](artifacts/v032/native-dove.png)
