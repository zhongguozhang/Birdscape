# Birdscape 应用图标

图标以历史自然博物学展签为参考，使用公有领域的欧亚鸲（*Erithacus rubecula*）图版。《The Birds of Great Britain》卷 II 图版 48，John Gould 与 Henry Constantine Richter，1862–1873 年。这份裁切来自本机已经通过物种配对核验的馆藏素材。图标保留图版左侧成鸟，以米白底色和细边框重新排版。

[历史图版](https://historical-bird-plates.wells.ee/gould-britain/ii-48/) · [档案及许可](https://historical-bird-plates.wells.ee/about/)

用 AppKit 和 Core Graphics 生成标准 16 至 512 像素及 Retina 双倍尺寸的 iconset，再用 macOS 自带工具生成 `desktop/Birdscape.icns`。

```bash
swift scripts/make-mac-icon.swift artifacts/v041/approved/samples/erithacus_rubecula.webp /tmp/Birdscape.iconset
iconutil -c icns /tmp/Birdscape.iconset -o desktop/Birdscape.icns
```

## macOS 菜单栏图标

菜单栏采用 Birdscape 原创的侧面鸣禽剪影。16 × 16 和 32 × 32 两份透明图用于普通和 Retina 显示器。macOS 会按菜单栏外观设定剪影颜色。原始轮廓由 `scripts/make-tray-icon.swift` 绘制，采用项目许可。

```sh
swift scripts/make-tray-icon.swift
```
