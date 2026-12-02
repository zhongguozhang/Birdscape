# Birdscape V0.4.2.1 本机版

## 打开与回退

先从菜单栏退出正运行的 Birdscape，再在 Finder 中双击 `artifacts/v0421/Birdscape.app`。这是 Apple Silicon 的本机 ad-hoc 签名应用。新版和 V0.4.2 共享 `~/Library/Application Support/Birdscape Personal/` 的设置、收藏和登录启动偏好。若在系统登录项固定了之前的应用位置，需要时用新版界面的登录选项重新注册自己打算使用的副本。

本机馆藏仍包含 40 幅图谱、41 个可播放条目和三种鸟鸣模式。原 V0.4.2 包和 V0.4.1 数据继续保留。需要回退时，退出新版后双击 `artifacts/v042/Birdscape.app`。对应源码为 `e44126a`，V0.4.1 对应 `561c204`。应用运行时标识为 `0.4.2.1`，macOS 的三段式短版本号为 `0.4.2`、构建号为 `0.4.21`。 [Apple 的 Bundle 版本字段说明](https://developer.apple.com/documentation/BundleResources/Information-Property-List/CFBundleShortVersionString)

## 现场操作

下面的项目需要在 Mac 上实际操作。已完成的自动化测试见 [验收报告](../TEST_REPORT.md)。

1. **键鼠与停声**。启动混合森林预览，听到鸟鸣后，分别用真实鼠标移动、鼠标点击、普通按键或 Escape 结束预览。每次退出后确认立即恢复桌面，旧鸣句和后续鸣声均停止。
2. **断网冷启动**。完全退出应用，关闭 Wi-Fi，断开网线及其他网络连接。双击新版，验证三种声音、图谱和收藏，再恢复网络。
3. **锁屏与休眠**。预览有声展品，依次从苹果菜单锁定屏幕和进入睡眠。检查锁定与休眠时停声，解锁或唤醒后保持安静，到设定的空闲间隔才自动开启。可用手动预览验证音频正常恢复。
4. **注销与登录**。在新版主动开启「登录 Mac 时自动启动 Birdscape」，准备好后注销并重新登录。确认从菜单栏可以打开设置，再按需要关闭登录选项。
5. **双显示器**。接入真实外接屏，验证「仅主显示器」和「所有显示器展示同一种鸟」。观察两屏换展同步、只有一套音频，任一屏退出时一起关闭。切换主显示器或断开外屏后再预览。

## 复跑内存取样

`scripts/verify-memory.mjs` 在实际签名 Electron 应用中运行 1440×900 后台窗口。应用音轨在扬声器端静音，在 Web Audio 中仍实时合成和播放。命令使用临时偏好，默认按 60 秒轮播，音量 80%、清晨森林、热闹档、关闭屏幕波形。纯录音组以欧亚鸲替换欧乌鸫，两者与珠颈斑鸠搭配，相关区域的伴唱鸟群由各模式实际可用物种决定。

```sh
clang -o /tmp/birdscape-memory-probe scripts/macos-memory-probe.c
BIRDSCAPE_APP="$PWD/artifacts/v0421/Birdscape.app" \
BIRDSCAPE_MEMORY_PROBE=/tmp/birdscape-memory-probe \
BIRDSCAPE_MAX_CACHE_MIB=64 \
node scripts/verify-memory.mjs mixed 7200 > artifacts/v0421/retest-mixed.ndjson
```

将 `mixed` 替换为 `visual`、`physical` 或 `sample` 可以复跑单组。四组对照均使用真实 Electron，`visual` 从无声镜像视图轮播图版。若需跟踪 Chromium 节点事件，添加 `--graph`。`BIRDSCAPE_RANDOM_SEED` 可复用配对测试的随机种子。控制台记录单进程 RSS、内核物理占用、应用管理的音频资源、JS 堆、CPU、整机 GPU 取样和 `memory_pressure -Q`。测试在渲染进程实占达到 1 GiB、进程合计 RSS 达到 2 GiB 或系统内存可用指标连续两次不高于 10% 时停止并记录原因。

原始采样位于 `artifacts/v0421/`，用 `scripts/summarize-memory.py` 可导出时间序列 CSV、汇总 JSON 和趋势图。复跑 V0.4.2 时将 `BIRDSCAPE_APP` 指向旧包，并使用 12 MiB 的缓存验收上限。
