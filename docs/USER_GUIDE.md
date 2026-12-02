# Birdscape 0.4.2.1 使用说明 / User Guide

Birdscape（鸟境）是一款离线桌面屏保。它用历史科学图谱介绍鸟类，并实时合成鸟鸣。公开发行版收录 13 个可合成鸟鸣条目，其中 12 个配有对应图谱，可在博物馆轮播中展示。

## 下载和打开

[正式发布页](https://github.com/zhongguozhang/Birdscape/releases/tag/v0.4.2.1)

| 电脑 | 下载文件 | 系统要求 |
| --- | --- | --- |
| Intel Mac | `Birdscape-0.4.2.1-macos-x64.dmg` | macOS Monterey 12 或更高版本 |
| Apple Silicon Mac（M 系列） | `Birdscape-0.4.2.1-macos-arm64.dmg` | macOS Monterey 12 或更高版本 |
| Windows x64 | `Birdscape-0.4.2.1-windows-x64.zip` | 64 位 Windows 10 或 11 |

- **Mac**　点击苹果菜单 →「关于本机」查看芯片。打开对应的 DMG，把 Birdscape 拖入「应用程序」，再从「应用程序」打开。
- **Windows**　将整个 ZIP 解压到本地文件夹，然后进入 `Birdscape` 文件夹运行 `Birdscape.exe`。此版本是便携版，运行时需要保留同目录的文件。Windows ARM64 和 32 位系统未提供原生版本。

当前 macOS 发布包没有 Apple Developer ID 签名或公证，Windows 发布包没有 Authenticode 签名。系统可能提示开发者无法验证或限制启动。请从 GitHub Releases 获取官方文件，并使用同页的 `SHA256SUMS.txt` 校验下载。

- macOS 在下载目录运行 `shasum -a 256 -c SHA256SUMS.txt`，仅下载一个文件时也可以对该文件运行 `shasum -a 256 文件名` 并手动比对。
- Windows 在 PowerShell 运行 `Get-FileHash .\Birdscape-0.4.2.1-windows-x64.zip -Algorithm SHA256`，将结果与 `SHA256SUMS.txt` 的 Windows 条目对照。

从 1.0.0 更新时，先从菜单栏或通知区域退出旧版。Mac 将新版复制到「应用程序」后选择替换，Windows 将新版解压到单独文件夹启动。公开版沿用原设置目录。 [历史版 1.0.0](https://github.com/zhongguozhang/Birdscape/releases/tag/v1.0.0)

## 启用、预览和关闭

1. 打开 Birdscape，点「预览屏保」立即查看。鼠标移动、点击、滚动或按键可退出全屏。
2. 如果顶部按钮显示「设为屏保」，点击即可开启空闲启动。显示「取消屏保」表示已经开启，再点一次可关闭。默认空闲时间是 5 分钟，可在同一窗口调整。
3. 关闭设置窗口后，Birdscape 会继续驻留。用 macOS 菜单栏图标或 Windows 任务栏通知区域图标重新打开设置。Windows 可右键图标打开菜单。要结束运行，请从图标菜单选择「退出」。

Birdscape 由应用自身检测空闲，macOS 和 Windows 的锁屏与休眠仍由系统管理。重新登录系统后，需要再次打开 Birdscape 才会重新监听空闲。

## 让图谱每分钟换一只鸟

在「鸟类博物馆」勾选「使用博物馆屏保」，将「轮播方式」设为「随机」，将「展陈时长」设为「60 秒」。当前展品切换时，图谱、鸟名和近景主角的鸟鸣一起更新。森林场景可能有同一地区的其他鸟在远处鸣叫。如只想听画面中的鸟，把「森林场景」设为「单鸟纯净试听」。

需要安静时可静音，也可独立调节总音量、主角音量和背景音量。设置窗口的「语言」影响界面，「展签语言」控制图谱说明，可分别选择中文、英文或中英双语。设置保存在本机，下次打开自动恢复。


## English

Birdscape 0.4.2.1 is an offline museum screensaver with 13 synthesized birdsong entries and 12 matching historical plates. Download the DMG for your Mac’s chip, or the portable Windows x64 ZIP. [Official downloads](https://github.com/zhongguozhang/Birdscape/releases/tag/v0.4.2.1)

- On Mac, open the DMG and drag Birdscape to Applications. On Windows, extract the entire ZIP and run `Birdscape.exe` from the Birdscape folder. The Mac app is ad-hoc signed and has no Developer ID signature or notarization. The Windows executable has no Authenticode signature. Use the release’s `SHA256SUMS.txt` to verify downloads.
- Quit 1.0.0 from the menu bar or notification area before upgrading. Replace the Mac app in Applications or extract the new Windows ZIP to a separate folder. The public editions use the same settings location.
- Choose **Preview screensaver** for an immediate preview or **Set as screensaver** to enable idle launch while Birdscape is running. In the museum settings, select **Random** and **60 sec** to change the plate and featured voice each minute. Move the mouse or press Escape to exit. Use the menu bar or notification area to reopen settings or quit.
