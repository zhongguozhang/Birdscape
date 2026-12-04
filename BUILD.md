# Build from source · 源码构建

Use Node 24, pnpm 11 and Python 3.9+ on an Apple Silicon Mac. Dependency installation and the first Electron runtime download need network access. The app runs using its packaged files.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm check
pnpm verify:collections
pnpm verify:synth
python3 scripts/package-release.py --target darwin-arm64
```

The packaging script verifies Electron's upstream SHA-256 and writes the requested DMG or ZIP packages plus `SHA256SUMS.txt` in `artifacts/release-0.5.2/dist/`. The source tree and packages have a separate hash inventory. To repeat an offline build, seed pnpm's package store and supply the same verified Electron ZIP and upstream checksum manifest to the output's runtime cache.

在 Apple Silicon Mac 安装 Node 24、pnpm 11 和 Python 3.9 或更新版本后执行上述命令。首次安装依赖和下载 Electron 需要网络。安装成品运行时读取随包资源。

Run `python3 scripts/package-release.py` on macOS to build the Apple Silicon, Intel Mac, and Windows x64 downloads. 不带平台参数即可在 macOS 上构建三种下载包。
