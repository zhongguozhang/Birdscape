# Birdscape V0.3.2 · 鸟鸣数据流水线

以专项试验提交 `0832ebf` 和 V0.3.1 正式验收 `b725339` 为基线。继续使用 Lyrebird `37fa8b1bad4b6012013182fa1f78ac3288aa1a77` 的原始 Worklet。生产参数复用是本阶段主线。已有拟合改进记录和录音混合试听保留在专项试验目录。 [既有专项结果](experiments/bird-audio-expansion/REPORT.md)

## 结果一览

| 项目 | 本阶段结果 |
| --- | --- |
| 正式库 | 13 个可合成条目、11 幅匹配图谱。保留原有基础包和戴胜增量包。正式新增 0 种。 |
| 新数据包 | 1 个可验证的珠颈斑鸠本机研究试听包，版本 `0.1.0`。公开分发资格 0 个。 |
| 录音溯源 | 12 个目标物种、104 个录音编号与拟合音节成员计数匹配。复核 32 条归档记录的物种、署名及许可。72 条 xeno-canto 录音待查。32 条归档记录的原始观察页都尚未核实。 |
| 批量试制 | 8 个来源可关联的物种完成原 Worklet 合成，共 44 个候选音节和 8 个上游示例鸣句。试制图谱共 5 幅。 |

## 运行流水线

从项目根目录运行。工具使用 Python 3、Apple Silicon 版 Node.js 24 和项目已有依赖。网络只用于首次填充公开来源缓存或主动核验 xeno-canto，生成和运行可从本地缓存完成。

```sh
python3 scripts/bird-data/provenance.py 'Spilopelia chinensis'
node scripts/bird-data/pack.mjs 'Spilopelia chinensis'
node scripts/bird-data/verify-pack.mjs
node scripts/bird-data/stage.mjs
```

- 支持多个带引号的物种学名。`provenance.py --pilot-roster` 核对专项试验的 12 种。给 `provenance.py` 加 `--fetch-public` 可补齐缓存所缺的固定上游资料。如公开站有更新，工具尝试固定提交的公开文件并核对 Git blob。`pack.mjs --fetch-plates` 只获取人工确认的图谱网址，并校验文件哈希。
- 固定 Git 树校验生产索引、点位、物种分片与鸣管校准表。点位按物种、音节类型和有效录音 ID 连接，逐种检查参与录音数、切分总数与每个拟合类型的成员数。缓存保留逐录音进度，再次执行只请求缺失项。失败状态按物种和录音 ID 写入报告。
- `profiles.json` 是人工可审查的资料入口，保留名称、学名、分类、双语分布与栖地、图版映射及来源。自动流程只使用人工确认的图版与资料，缺项进待审清单。已存在的正式物种或重复包会被拒绝。 [候选档案](scripts/bird-data/profiles.json)
- `pack.mjs` 调用现有 Worklet 测试宿主生成逐音节与鸣句 WAV，记录中点频率偏差、有效帧 RMS、峰值和实际音量校正。设置 `BIRDSCAPE_QUALITY_PYTHON` 为固定 Lyrebird pipeline 的 Python 路径可启用三窗频谱基频检查。具备独立录音时可用既有切分流程重测频谱覆盖与包络，此步骤不拟合模型。缓存根据切分规则和原件哈希定位。未配置该 Python 时可沿用同一参数分片的已存测量，如证据缺失则需人工补齐。
- 包版本、来源、参数、图版、分类、响度、质量和依赖各有版本化记录。写入时先将文件按内容寻址，再原子切换清单。`stage.mjs` 构建隔离的 Electron 应用，只对该目录启用私人研究包。默认正式构建读取 `data/collections/`。 [数据包规范](data/collections/README.md)

### xeno-canto v3 密钥

V0.3.2 初验时尚未配置密钥，后续实测见本页末尾。Lyrebird 固定 pipeline 原生读取 `XC_API_KEY`，也支持存放在上游项目的 `pipeline/.env`。Birdscape 流水线读取 `XC_API_KEY`，或读取权限为 `600` 的 `${XDG_CONFIG_HOME:-$HOME/.config}/birdscape/xc-api-key`。`BIRDSCAPE_XC_KEY_FILE` 可指向其他私有文件。不要把密钥发送到聊天或写进命令参数。 [xeno-canto 账户入口](https://xeno-canto.org/account) · [上游密钥配置实现](https://github.com/sha5b/Lyrebird/blob/37fa8b1bad4b6012013182fa1f78ac3288aa1a77/pipeline/src/lyrebird_pipeline/cli.py)

在 **zsh** 获取密钥后，可在终端隐藏输入并保存到项目外：

```zsh
birdscape_config_dir="${XDG_CONFIG_HOME:-$HOME/.config}/birdscape"
mkdir -p "$birdscape_config_dir"
read -rs 'birdscape_xc?输入 xeno-canto API Key：'
(umask 077; print -r -- "$birdscape_xc" > "$birdscape_config_dir/xc-api-key")
chmod 600 "$birdscape_config_dir/xc-api-key"
unset birdscape_xc birdscape_config_dir
python3 scripts/bird-data/provenance.py --pilot-roster --fetch-xc
```

工具用官方 v3 HTTPS 端点按 `nr:` 查询，核对返回录音 ID、录音者、科学名、记录页和逐条许可，只缓存所需元数据。遇到无效授权、访问拒绝或限流会停止继续请求未缓存条目。程序和报告只记状态，成功的公开元数据也不含请求凭据。定向查询、缓存复用、禁止衍生条款筛查及凭据处理已通过模拟响应测试。初验时待查的 72 条随后已完成实时查询。 [运行结果](artifacts/v032/provenance-summary.json) · [逐物种台账](artifacts/v032/audits/) · [104 条录音核对表](artifacts/v032/recordings.tsv)

## 珠颈斑鸠 0.1.0

- 本地包保存原生产分片、3 个音节、1 套六音节示例和原语法。对 41 个田野切分完整恢复三条训练记录及逐音节对应关系。归档署名为 lifeisamazing、Box Hill North Cubs、Joel Poyitt，三条均标为 CC BY-NC 4.0。原观察页仍缺。试听包限定本机非商业研究。 [包清单](artifacts/v032/private-packs/spilopelia_chinensis/manifest.json) · [录音台账](artifacts/v032/audits/spilopelia_chinensis.json)
- 独立对照是 Ianbu 在台北记录的栖枝声，CC BY-SA 3.0。原件及听审曲目只在本机试听区。新数据包的模型评测重新跑了 13 个观测。三窗基频相对目标的中位误差 2.29%，最差类型中位误差 3.45%，独立录音频谱覆盖 0.8724，包络相似度 0.9065。上游训练叫型不能确认，仍缺同叫型独立样本及真人听审。 [对照原录音](https://commons.wikimedia.org/wiki/File:%E6%96%91%E9%B4%BF%E5%92%A7%E5%8F%AB%E7%9A%84%E8%81%B2.ogg) · [质量报告](artifacts/v032/candidates/spilopelia_chinensis/quality.json)
- 鸣句按正式林地源增益 0.65 初测有效 RMS `0.04395`，应用物种响度系数 `0.91013` 后为 `0.04004`，合成峰值 `0.20724`。生产鸟鸣参数和配套校准表均保持原值。原 Worklet 将整张校准表应用于其全部声部，因此每一层只在首次播放生产参数时增设校准 Worklet，使基础库的解析路径与正式声景保持一致。三层混音、限制器和暂停调度沿用现有实现。
- 展签为珠颈斑鸠 / Spotted Dove、`Spilopelia chinensis`、鸽形目／鸠鸽科。采用 Elizabeth Gwillim 的历史水彩，McGill 档案 `CA RBD MSG BW003-1-096`。档案认定的 `Streptopelia chinensis` 对应现代学名，原图题字为 `Turtur suratensis`。范围及栖息地双语资料来自同一物种的官方或机构资料。 [McGill 图版](https://archivalcollections.library.mcgill.ca/index.php/spotted-dove-streptopelia-chinensis) · [香港康文署](https://www.lcsd.gov.hk/sc/green/birds/overview/bird_1.html) · [新加坡国家公园局](https://www.nparks.gov.sg/florafaunaweb/fauna/3/1/31) · [台湾鸟类名录](https://species123.naturedb.org/taxon/t0086298)

## 首批候选验收与分发

| 物种 | 实测音节 | 中点最大偏差 | 三窗最差类型中位偏差 | 已核对配图 | 当前限制 |
| --- | ---: | ---: | ---: | --- | --- |
| 珠颈斑鸠 *Spilopelia chinensis* | 3 | 4.03% | 3.45% | Gwillim 096 | 本机预览通过。公开范围、直链、同叫型复核与听审待完成。 |
| 东方喜鹊 *Pica serica* | 2 | 4.36% | 0.94% | 待核查 | 已整理双语资料。Gould 的 *Pica leucoptera* 属欧亚喜鹊，保留配图缺项。 |
| 白头鹎 *Pycnonotus sinensis* | 8 | 23.39% | 19.84% | Gould 亚洲卷 III.11 | 音高离群，同种独立录音和听审待完成。 |
| 普通翠鸟 *Alcedo atthis* | 8 | 19.63% | 26.39% | Gould 亚洲卷 I.53 | 音高离群，同种独立录音和听审待完成。 |
| 红嘴蓝鹊 *Urocissa erythroryncha* | 8 | 69.62% | 50.00% | Gould 亚洲卷 V.48 | 三窗检查仍有显著离群，听审待完成。 |
| 画眉 *Garrulax canorus* | 5 | 6.59% | 5.97% | 待核查 | 同种独立录音、图谱及听审待完成。 |
| 黑枕黄鹂 *Oriolus chinensis* | 5 | 98.74% | 42.73% | 待核查 | 三窗检查仍有显著离群，图谱和听审待完成。 |
| 鹊鸲 *Copsychus saularis* | 5 | 9.96% | 10.30% | Gould 亚洲卷 III.24 | 新核对公版图谱。独立录音和听审待完成。 |

中点偏差以零交叉估计为初筛，强泛音可能造成倍频或半频误判。生成有效信号只确认参数可用，人工音色与自然度仍为 `NOT_VERIFIED`。逐条归属和可公开分发是独立要求。正式发布校验另外要求明确的公开使用审查、记录原始直链、审核者、日期、证据和独立质量审查。当前 0 个新包满足这些条件。 [首批结果](artifacts/v032/pack-summary.json) · [东方喜鹊分类拆分](https://www.birds.cornell.edu/clementschecklist/introduction/updateindex/august-2018/updates-corrections-2018/) · [鹊鸲新图版](https://historical-bird-plates.wells.ee/gould-asia/iii-24/)

本机流水线的暖缓存复跑中，12 种来源扫描约 0.88 秒。八种候选合成、三窗检查与包处理合计 25.02 秒，平均 3.13 秒/种。包含独立录音复测的珠颈斑鸠耗时 3.70 秒，首次切分并测完约 7.89 秒。以上为机器时间，人工筛查、获取和许可核验未单独计时，不能按此估算正式扩容耗时。

## 试听和复验

```sh
node scripts/bird-data/listen.mjs
open artifacts/v032/listening/index.html
```

本机页面可直接听首批 8 种生产参数合成和珠颈斑鸠独立原录音。需要连续森林声景时，使用隔离 Electron 构建，然后在设置页把珠颈斑鸠设为固定单鸟或纳入收藏轮播。

```sh
preview_dir="$(python3 -c 'import json; print(json.load(open("artifacts/v032/preview-app.json"))["stage"])')"
./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron "$preview_dir" --user-data-dir="$PWD/artifacts/v032/private-profile"
```

默认 `pnpm build` 和项目根目录 Electron 启动仍使用 13 条正式鸟鸣及 11 幅图谱。详细实测见 [验收记录](TEST_REPORT.md) 的 V0.3.2 小节。当前 30–40 种正式馆藏仍待分批通过质量、许可和图谱三个条件。

## xeno-canto 实时续查

本机密钥配置后，72 条待查录音均已取得官方 API 元数据，含录音编号、录音者、返回学名、许可和记录页。56 条同时通过物种与当前许可列表校验，均为 CC BY-NC-SA 4.0。15 条仅因许可留待审查，其中 14 条带 ND，1 条采用当前校验器未支持的 CC BY-NC-SA 3.0。另有 1 条物种不符。上游将 XC148528 关联为大斑啄木鸟，API 返回三趾啄木鸟（Picoides tridactylus）。这些记录仍保留在逐条台账。四个相关物种都仍有待审记录，暂无新增公开分发资格。 [最新逐条核查](artifacts/v032/recordings.tsv)
