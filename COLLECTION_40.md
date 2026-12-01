# Birdscape V0.3.3 · Collection 40

本轮沿用 V0.3.2（`7cae53b`）的流水线、固定上游 `37fa8b1bad4b6012013182fa1f78ac3288aa1a77` 和原始 Worklet。新增的 16 种候选均来自上游生产参数，沿用其音节和鸣句，本轮没有重新拟合。原有博物馆及近景、中景、远景声景继续使用同一套引擎。

## 实际可用范围

| 范围 | 可生成鸟鸣的条目 | 有匹配图谱的条目 | 本轮新增 |
| --- | ---: | ---: | ---: |
| Distribution，现有非商业正式库 | 13 | 11 | 0 |
| Personal，明确允许个人非商业屏保使用 | 0 | 0 | 0 |
| Experimental，本机实验试听 | 24 | 17 | 16 |

实验数量已包含珠颈斑鸠 V0.1.0 研究包。默认 Electron 设置和随机轮播只载入正式库。30–40 种正式可用馆藏尚未达成。

## 启动与试听

在项目目录中启动正式屏保。

```sh
./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron .
```

本机已生成 [离线试听页](artifacts/v033/listening/index.html)。每种提供经响度校准的 Worklet 渲染鸣句、学名和录音归属。已取得原录音的物种提供独立播放器，拟合所用原始录音也有标注。模拟或独立录音只用于对照，屏保声音仍由 Worklet 实时生成。

珠颈斑鸠可在隔离研究版中进行固定单鸟和森林声景试听，使用单独的本地设置。

```sh
preview_dir="$(python3 -c 'import json; print(json.load(open("artifacts/v033/preview-app.json"))["stage"])')"
./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron "$preview_dir" --user-data-dir="$PWD/artifacts/v033/private-profile"
```

## 来源查核

- 续查 72 条待核的 xeno-canto 录音。56 条通过原有物种与许可校验，14 条包含 ND，1 条使用 CC BY-NC-SA 3.0 且不在当前允许列表，1 条物种错误。XC148528 对应三趾啄木鸟，仍与上游的大斑啄木鸟标记冲突。[原批次核查表](artifacts/v032/recordings.tsv) · [XC148528](https://xeno-canto.org/148528)
- 四批共核查 30 个新物种、88 条物种录音关联。53 条通过归属元数据初筛，29 条需许可或署名审核，5 条需分类审核，1 条网络请求未完成。16 个物种的各条来源通过初筛并已渲染鸣句。逐种数据和未入选的原因见 [筛查明细](artifacts/v033/batch-sources.tsv)。
- 对来源初筛全通过的 24 种候选，按归档训练编号反查 57 条公开原始观察，以学名、录音者、许可证、时间和地点交叉验证。确认 42 条唯一匹配，10 条未找到，3 条结果不唯一，2 条缺必要元数据。白胸翡翠和红头穗鹛的拟合录音已全部定位。珠颈斑鸠已恢复三条中的两条。[原始观察台账](artifacts/v033/source-review.tsv) · [iNaturalist Sounds 使用条款](https://github.com/visipedia/inat_sounds/blob/bd52ecde5d9d7434f6167bbac823d152c3823ccd/2024/README.md#terms-of-use) · [白胸翡翠原始观察](https://www.inaturalist.org/observations/37582405)
- 部分来源含 ND、历史分类不一致或原始记录未找全。CC 4.0 ND 对非商业私下改编和分享改编物设有不同条件。上游参数的生成材料及下载数据的使用范围仍须逐项确认。[CC BY-NC-ND 4.0 条款](https://creativecommons.org/licenses/by-nc-nd/4.0/legalcode.en) · [固定上游 NOTICE](https://github.com/sha5b/Lyrebird/blob/37fa8b1bad4b6012013182fa1f78ac3288aa1a77/NOTICE.md)

## 质量与图谱

已有珠颈斑鸠留出录音的三窗音高误差中位数 **2.29%**、频谱覆盖量 **0.8724** 保留。第二条独立录音中，38 个通过提取门槛的片段的典型基频约 660 Hz，95 分位约 740 Hz，覆盖量 **0.863**，包络重合约 **0.944**。上游代表鸣句中仍含两次约 2.1 kHz 的 L01 类型。它的一个拟合原件中，580–790 Hz 与 1.94–2.29 kHz 两个频带的包络相关系数为 0.16，较强高频峰也未稳定落在低频峰的三倍位置，同叫型仍待确认。用户已确认珠颈斑鸠的听感可接受。第三条拟合来源直链和个人屏保使用范围仍待核实，维持研究试听。[第二条独立录音](https://commons.wikimedia.org/wiki/File:Spotted_dove_(Spilopelia_chinensis)_20190902_080122.wav) · [拟合原件之一](https://www.inaturalist.org/observations/102068920) · [频带实测](artifacts/v033/dove-call-type.ndjson)

白胸翡翠合成对上游目标的三窗最差类型中位误差为 2.25%。另用一条未参加拟合的野外录音对照，64 个可测片段的覆盖量仅 0.511，包络重合约 0.898。叫型可能有差异，暂未通过声音验收。红耳鹎、白头鹎等声学对照和样本出处可在 [试听页](artifacts/v033/listening/index.html) 核对。自动声学指标和用户听审分别记录。[白胸翡翠独立录音](https://commons.wikimedia.org/wiki/File:W.B.Kingfisher.ogg)

每张实验图版均按现代学名复查，图版文件按 SHA-256 核对。本轮补了 12 幅，包括 11 个新增候选及已有候选画眉。古尔德图版保存历史题字、作者、出版区间及 BHL 扫描出处。未核准的物种不配近似图片。[候选档案](scripts/bird-data/profiles.json) · [Edwards 画眉图版](https://www.nga.gov/artworks/62708-brown-bird-butterfly)

### 实验试听完整名单

三窗偏差按每种最差音节类型的中位数列出，以 Worklet 输出比对拟合目标音高。可用范围仍取决于独立叫型、实际听感、图版、资料与许可。本轮先维护分组中已核准的资料，缺失字段保留待审。

| 物种 | 音节 | 原始录音已定位 | 图谱 | 三窗偏差 |
| --- | ---: | ---: | --- | ---: |
| 珠颈斑鸠 · *Spilopelia chinensis* | 3 | 2/3 | 有 | 3.45% |
| 东方喜鹊 · *Pica serica* | 2 | 3/3 | 待核 | 0.94% |
| 白头鹎 · *Pycnonotus sinensis* | 8 | 2/3 | 有 | 19.84% |
| 普通翠鸟 · *Alcedo atthis* | 8 | 2/3 | 有 | 26.39% |
| 红嘴蓝鹊 · *Urocissa erythroryncha* | 8 | 1/3 | 有 | 50.00% |
| 画眉 · *Garrulax canorus* | 5 | 2/2 | 有 | 5.97% |
| 黑枕黄鹂 · *Oriolus chinensis* | 5 | 2/3 | 待核 | 42.73% |
| 鹊鸲 · *Copsychus saularis* | 5 | 3/3 | 有 | 10.30% |
| **本轮新增** | | | | |
| 白胸翡翠 · *Halcyon smyrnensis* | 2 | 1/1 | 有 | 2.25% |
| 棕背伯劳 · *Lanius schach* | 6 | 2/3 | 有 | 192.90% |
| 红嘴相思鸟 · *Leiothrix lutea* | 14 | 3/3 | 有 | 45.97% |
| 灰山椒鸟 · *Pericrocotus divaricatus* | 3 | 1/2 | 有 | 12.13% |
| 黑喉噪鹛 · *Pterorhinus chinensis* | 4 | 1/2 | 有 | 20.61% |
| 黑脸噪鹛 · *Pterorhinus perspicillatus* | 3 | 3/3 | 待核 | 69.80% |
| 红耳鹎 · *Pycnonotus jocosus* | 7 | 2/3 | 有 | 42.59% |
| 灰背鸫 · *Turdus hortulorum* | 14 | 0/3 | 待核 | 24.91% |
| 红头长尾山雀 · *Aegithalos concinnus* | 4 | 2/3 | 待核 | 82.13% |
| 红头穗鹛 · *Cyanoderma ruficeps* | 2 | 2/2 | 有 | 2.15% |
| 黄喉鹀 · *Emberiza elegans* | 2 | 0/1 | 有 | 48.19% |
| 杂色山雀 · *Sittiparus varius* | 3 | 1/1 | 待核 | 89.05% |
| 斑背燕尾 · *Enicurus maculatus* | 8 | 1/1 | 有 | 36.40% |
| 蓝矶鸫 · *Monticola solitarius* | 4 | 2/2 | 有 | 11.66% |
| 白氏地鸫 · *Zoothera aurea* | 3 | 2/2 | 有 | 48.58% |
| 赤胸拟啄木鸟 · *Psilopogon haemacephalus* | 2 | 2/2 | 待核 | 578.63% |

白头鹎、红耳鹎和蓝矶鸫的独立录音频谱覆盖约为 0.592、0.495 和 0.291，鹊鸲的独立原录音没有片段通过原有信噪比门槛。已匹配的 17 幅图谱均由实机浏览器离线解码。[独立声学对照明细](artifacts/v033/independent-comparisons.ndjson) · [浏览器验收](artifacts/v033/listening-validation.log)

24 条代表鸣句使用现有 0.5–2.8 倍校准范围。有效鸣叫区间 RMS 为 0.017–0.060，中位数 0.040，单鸟最高样本峰值 0.227。该结果用于对照样本，森林整体输出另见 [实机测试](TEST_REPORT.md)。

未渲染的 14 个新增候选按首要问题保留在筛查台账。固定库中的 `Sylvia communis` 和 `Sylvia curruca` 需复核历史属名与归档分类。普通䴓另有一条网络请求失败。其余 11 个物种至少有一条录音的许可或署名待核。对五个候选另查到逐条允许的独立对照录音元数据，公开音频下载超时，未列为有效试听对照。[新增来源筛查](artifacts/v033/batch-sources.tsv)

## 复跑本轮资产

沿用 [V0.3.2 流水线](BIRD_DATA_PIPELINE.md)，将 `BIRDSCAPE_DATA_OUTPUT` 设为 `artifacts/v033`。各批次继续用原来的来源核查、Worklet 渲染与科学图谱哈希校验；参数、公开录音、本机试听文件与测试样本保存在 Git 忽略的目录下。逐种结果在 [合并清单](artifacts/v033/pack-summary.json)。

本地 Personal 构建使用 `BIRDSCAPE_DATA_OUTPUT=artifacts/v033 node scripts/bird-data/stage.mjs --personal`。它从 `artifacts/v033/personal-packs` 读取具有明确个人使用审查、同叫型听审、匹配物种和完整哈希的生产包。该入口已用隔离测试样本验证。本轮尚无可供这个入口安装的真实包。
