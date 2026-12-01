# Bird Audio Expansion Pilot · 试听指南

本机已生成完整试听页。只需 Python 3 和支持 Web AudioWorklet 的本机浏览器。以下命令在项目根目录运行，打开浏览器后断网仍可用。音频服务器只监听本机。

    python3 -m http.server 8765 --bind 127.0.0.1 --directory artifacts/audio-expansion-pilot/listening

另开终端执行 open http://127.0.0.1:8765/，或在 Chrome 地址栏打开 [本机试听页](http://127.0.0.1:8765/)。在服务器终端按 Ctrl+C 可结束。直接用文件方式打开 HTML 时浏览器可能拒绝加载 Worklet，使用本机地址即可。

## 推荐试听顺序

- 先选珠颈斑鸠。原始独立台北栖枝声、上游生产合成及 Birdscape 拟合在页内并列。三路短鸣句均按相同数字 RMS 目标匹配。Birdscape 原拟合是展示叫声，上游训练叫型不确定，结果仍适合作为声音差异对照。
- 黑顶林莺和叽喳柳莺有原录音、Birdscape 原试制、固定频谱权重重拟合，以及按多组录音鸣句调度。两种频谱重拟合的验证结果另附。
- 在「连续森林声景」里固定总音量和耳机，分别选「纯物理合成」「纯真实鸣句」「混合森林」。每次停止后再开始下一组。种子、鸟种与空间分层相同。建议记录最先听到的电子感、每次重复的明显程度、近远鸟是否独立及背景是否适合长时间播放。
- 「声景范围」可选单种，方便分辨同一种的调度、短鸣句和合成。珠颈斑鸠只参加单鸟对照。四种森林鸟按相同生态组合进入三组长测。
- 「上游生产参数」提供五种例句和包括离群项的逐音节播放器。东方喜鹊没有同批核实的图谱，保留音频。其它缺档的来源在 [逐物种比较](SPECIES_COMPARISON.tsv) 标出。

完整原录音控件保留其原电平。判断哪组更自然应优先比较电平匹配过的短鸣句或相同音量的森林模式。持续播放中的占空比和停顿本身属于对照，不能只用整体电平决定好坏。

## 复现生成与测试

Node 24 和 FFmpeg 在 PATH 上时运行下列命令。准备器读取 V0.3.1 的现有归档、试验许可审计产物及图谱引用。它在 artifacts 下生成浏览器资产，已经生成的本机试听不需要再次准备。

    node experiments/bird-audio-expansion/prepare.mjs
    node experiments/bird-audio-expansion/benchmark.mjs artifacts/audio-expansion-pilot/listening 1800 artifacts/audio-expansion-pilot/benchmark-replay

如需核对纯试听页，可用 25 秒并附加 --verify-listening。测试使用已安装的 Chrome 和项目的 Playwright，并拦截外部请求。最终测量用静音浏览器，人工试听由用户完成。macOS 可仅在测试进程生命周期使用 caffeinate -i，用户可以正常手动休眠或退出。

最终 25 秒页面复验通过。53 个音频控件、8 幅图谱均成功解码，还通过实际页面控制启动和停止了珠颈斑鸠独立声景。 [浏览器实测截图](../../artifacts/audio-expansion-pilot/listening-validation/listening.png) · [验证日志](../../artifacts/audio-expansion-pilot/listening-validation/run.log)
