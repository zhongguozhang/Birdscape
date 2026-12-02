# V0.4 混合鸟鸣博物馆

GitHub 提供播放器源码、项目说明及录音归属。下面的试听页、已准备的录音和个人数据包由独立本机工作区提供。

## 打开、比较、回退

1. 在本机打开 混合鸟鸣博物馆（`artifacts/v04/打开混合鸟鸣博物馆.command`）。它使用独立的 V0.4 配置目录。首次打开选择「全部馆藏」和「混合自然森林」，按「预览屏保」进入博物馆。随机换展默认间隔 60 秒。按 Esc 退出。
2. 在「鸟鸣来源」依次选择纯物理合成、纯真实鸣句和混合自然森林。每次选择相同的森林场景、活跃度、主角、背景和总音量，再按「播放鸟鸣」重开试听。珠颈斑鸠在三种模式都可作为同一主角。伴唱从该模式有声音的同地区物种中筛选，三组伴唱实际名单会有差别。
3. 对照珠颈斑鸠时，在「试听对照」选「V0.3 单鸟纯净试听」，在纯物理合成、纯真实鸣句间切换并重播。其余几种在集中试听页（`artifacts/v04/listening/index.html`）可逐条试听录音鸣句。用页面导出按钮保留听感评价，评价绑定具体鸣句版本。
4. 退出 V0.4 后，可以打开 V0.3.5 个人馆藏（`artifacts/v035/打开个人馆藏.command`）。源码回退点是 `f110635`。V0.4 构建和个人试听存放在 `artifacts/v04/`，V0.3.5 配置、个人精选包和之前的用户评价保留在原位置。

本机命令行也可启动。

```bash
./artifacts/v04/打开混合鸟鸣博物馆.command
```

## 馆藏与来源

| 范围 | 可播放条目 | 有图版的展品 | 声音来源 |
| --- | ---: | ---: | --- |
| Distribution 源码馆藏 | 13 | 12 | 13 个物理合成条目，包含新补十姐妹图版 |
| Personal 已核入 | 8 | 8 | 8 个物理合成条目 |
| 本机已核入合计 | 21 | 20 | 原有声音库，新增一个对应图版 |
| 本机「全部馆藏」含首批试听 | 26 | 25 | 20 个合成独有、5 个录音独有、1 个兼有 |

26 个条目包含家养型十姐妹和原库按既有命名标明的斑胸草雀，统计使用稳定的馆藏 ID。珠颈斑鸠的录音和合成共用一个条目。五种新声音和珠颈斑鸠的录音版本均处于本机试听阶段。新增数据资源需要按版本完成用户听审后才能进入「个人馆藏」。

| 本机试听 | 学名 | 录音鸣句 | 录音来源及许可 |
| --- | --- | ---: | --- |
| 欧亚鸲 / European Robin | *Erithacus rubecula* | 4 | Lawrence Shove / The British Library Board，CC BY-SA 4.0。[W1CDR0001425 BD16](https://commons.wikimedia.org/wiki/File:European_Robin_%28Erithacus_rubecula%29_%28W1CDR0001425_BD16%29.ogg) |
| 黑顶林莺 / Eurasian Blackcap | *Sylvia atricapilla* | 3 | Vladimir Yu. Arkhipov，CC BY-SA 3.0。[原录音](https://commons.wikimedia.org/wiki/File:Sylvia_atricapilla.ogg) |
| 普通䴓 / Eurasian Nuthatch | *Sitta europaea* | 4 | Aubrey John Williams / The British Library Board，CC BY-SA 4.0。[W1CDR0001520 BD24](https://commons.wikimedia.org/wiki/File:Eurasian_Nuthatch_%28Sitta_europaea%29_%28W1CDR0001520_BD24%29.ogg) |
| 叽喳柳莺 / Common Chiffchaff | *Phylloscopus collybita* | 4 | Aubrey John Williams / The British Library Board，CC BY-SA 4.0。[W1CDR0001497 BD9](https://commons.wikimedia.org/wiki/File:Chiffchaff_%28Phylloscopus_collybita%29_%28W1CDR0001497_BD9%29.ogg) |
| 白头鹎 / Light-vented Bulbul | *Pycnonotus sinensis* | 4 | The Nature Box，CC0 1.0。[原录音](https://commons.wikimedia.org/wiki/File:Pycnonotus_sinensis_call.ogg) |
| 珠颈斑鸠 / Spotted Dove，补录音版 | *Spilopelia chinensis* | 3 | Ianbu，CC BY-SA 3.0。[原录音](https://commons.wikimedia.org/wiki/File:%E6%96%91%E9%B4%BF%E5%92%A7%E5%8F%AB%E7%9A%84%E8%81%B2.ogg) |

五幅新增试听图版沿用专项试验中有确切物种对应的 Gould 公版原作。十姐妹补用大都会艺术博物馆标注为公版的 1789 年木版画。斑胸草雀尚缺能够确认与固定合成档案分类范围相同的历史图版。Gould 的第 87 号图版明确是澳洲种群，合成清单采用广义旧名，其引证的实验资料只注明家养斑胸草雀。保留原有合成试听。 [试验图版来源](experiments/bird-audio-expansion/plates.json) · [十姐妹原作](https://www.metmuseum.org/art/collection/search/36985) · [Gould 澳洲图版](https://media.australian.museum/media/dd/documents/Gould_Birds_Australia_Vol03_PDF_lowres.4892a40.pdf#page=181) · [斑胸草雀合成档案引用的研究](https://www.nature.com/articles/s41467-018-06394-9)

## 音频架构及资源

`PhysicalVoice` 和 `SampleVoice` 向同一个 `Soundscape` 提供鸣句。每个独立个体继续使用原有的活动状态、停顿、回应和层级声部上限。物理合成沿用固定 Lyrebird Worklet。录音鸣句保留切分前的音高、速度和鸣句顺序，在单个个体上回避紧邻重复。两条输出共用分层滤波、距离层级、总音量和峰值保护。录音使用每声部增益和声像，录音参与的模式将房间混响发送降低至原来的 35%。鸣叫回应是体验调度。

只在声部需要相应鸣句时经本机协议读取单声道 Ogg Opus。解码至多 3 条并发，缓存上限 12 MiB。结束后取消后续事件、断开录音节点、清理缓存并关闭音频上下文。录音本地包保留原始录音哈希、录音者、原始许可、裁切时间、加工和片段哈希。共享类许可随对应录音鸣句保留。公开打包会拒绝包含录音或本机馆藏的构建。 录音清单（`artifacts/v04/samples/manifest.json`） · 音质测量（`artifacts/v04/samples/measurements.json`）

## 复跑

以下命令在本机留存了此前试验资源的项目中执行。准备素材用 FFmpeg。重新编码保持相同录音哈希，正式导入听评时使用实际试听的版本指纹。上游固定提交仍为 `37fa8b1bad4b6012013182fa1f78ac3288aa1a77`。

```bash
python3 scripts/bird-data/prepare-hybrid.py
BIRDSCAPE_DATA_OUTPUT=artifacts/v04 node scripts/bird-data/stage.mjs --personal --hybrid
python3 scripts/bird-data/listen-hybrid.py
export BIRDSCAPE_ELECTRON="$PWD/artifacts/v035/runtime/Electron.app/Contents/MacOS/Electron"
node scripts/verify-hybrid.mjs mixed 1800
```

继续扩充以首批听审为前提。现有完整试听范围为 25 项，离 30 项还差 5 项。先核对已审计的鹊鸲、红耳鹎、普通翠鸟和红嘴蓝鹊的独立录音与图版，来源或同种确认不足的条目继续留在研究区。
