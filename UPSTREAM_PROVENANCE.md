# 上游来源

- 仓库：[sha5b/Lyrebird](https://github.com/sha5b/Lyrebird)
- 基线：`main`，GitHub 提交接口返回 `37fa8b1bad4b6012013182fa1f78ac3288aa1a77`，上游前端包版本 `0.0.1`。
- 合成实现：`app/src/lib/audio/worklets/syrinx-processor.js`。
- 浏览器封装：`app/src/lib/audio/engine.ts`，包含 Worklet 加载、分析器、混响、主增益和合唱调度。
- 合成测试入口：`app/scripts/render-syllable.mjs`，读取 `data/inventory.json` 并通过 Worklet 测试宿主渲染 PCM。

`vendor/lyrebird/` 收录未修改的测试所需文件、LICENSE、NOTICE 和 CITATION。所有收录文件均已与该提交的 Git blob SHA 核对。未收录上游生产语料。

## V0.1 资源边界

- 合成所需：原始 `syrinx-processor.js` 和音节参数。原版 DSP 在没有校准表时支持解析回退，Birdscape 当前采用该路径。
- 调度所需：清单中的鸟类 ID、名称、歌曲序列和间隔。Birdscape 原样传递音节参数，以 Web Audio 时钟调度。
- 原版研究可视化：`manifest.json`、星图点位及描述符、聚类、索引与分片。官方基础构建生成了这些文件，仅用于本地上游复现。
- 原版白皮书、站点图标和 SEO 文件属于文档及站点资源。Birdscape 运行时没有这些依赖。

上一轮的 manifest 缺失来自临时检出不完整，下载未覆盖 `app/static/lyrebird/`，也尚未执行本地 pipeline。固定提交的树确有生产版 manifest。此次从手工清单生成真实基础 manifest。

## V0.1.1 参数库审查

固定提交的 `data/learned-inventory-final.json`（56,489,143 字节）和 `app/static/lyrebird/inventory/` 确有已拟合的参数。抽查通过 GitHub API 下载的 `pica_pica.json` 含 6 种音节、1 套鸣句及 grammar。清单摘要称源于 4 条录音的 78 个切分音节。拟合元数据含样本数、余弦相似度及 F0 误差，未提供逐条录音归属。

`harvest.py` 把录音 ID、学名、作者、许可证及来源 URL 写入本地采集库的 `CREDITS.md`。固定提交中没有该归属表。`learn.py` 拟合音节和序列、合并手工和采集参数，`build` 可组合手工合成、采集描述符及本地语料，生产分片没有跟随原始采集记录。V0.1.1 沿用 12 个手工条目和既有基础构建结果。生产数据未复制进应用。

固定提交存在这些候选参数文件，仍待逐条归属与试听。东方喜鹊 `Pica serica`、欧亚喜鹊 `Pica pica`、树麻雀 `Passer montanus`、画眉 `Garrulax canorus`、云雀 `Alauda arvensis`、珠颈斑鸠 `Spilopelia chinensis`、白头鹎 `Pycnonotus sinensis`、鹊鸲 `Copsychus saularis`、普通翠鸟 `Alcedo atthis`、大山雀 `Parus major`、黑枕黄鹂 `Oriolus chinensis`、红嘴蓝鹊 `Urocissa erythroryncha`、戴胜 `Upupa epops`、家燕 `Hirundo rustica`、大斑啄木鸟 `Dendrocopos major`、小嘴乌鸦 `Corvus corone`。已有乌鸫模型按上游学名 `Turdus merula` 展示为欧乌鸫。大杜鹃 `Cuculus canorus` 已收录。

V0.1.1 使用的音频包注册表随该版本保留。V0.3.1 将其迁移到 [独立数据包清单](data/collections/README.md)，继续通过审核过的学名关系关联声学参数和名称元数据。

## V0.2 馆藏与音频对应

`data/museum.json` 每条包含稳定物种 ID、双语名、现用及历史学名、目、科、可核对的资料、图谱与合成 ID。Parus minor 图版只匹配原音库的日本山雀概念，未把其他亚洲山雀套用同一合成参数。Philomela luscinia 仅用 Gould 欧洲卷第 116 版对应 Luscinia megarhynchos，与邻版 Thrush Nightingale 区分。大杜鹃用欧洲卷的单物种图版。

北噪鸦、日本树莺、日本绣眼鸟、黑顶山雀均有候选历史资料，首批未收录。家养型白腰文鸟和斑胸草雀继续保留音频，历史图像的家养型或分类范围未核定。每幅入馆图谱有对应的已验证鸣库 ID，旧版全部 12 种仍可在试听和自然声景使用。

## V0.3 从公开录音到独立试制

固定 SHA 的 `README.md` 和 `NOTICE.md` 说明上游手工库、生产库与录音权利的范围。`data/inventory.json` 的 `species[]` 有 ID、学名、`syllables`、`songs`（`sequence`、`gaps`）和可选 `grammar`。`learn.py` 从切分观测拟合物理参数、估计转移概率和停顿。其输出 `grammar.start` 和 `transitions` 表达拟合的行为候选，自动生成的 `learned_bout` 也可能带有 `invented` 标记。正式声景继续使用原有手工序列及已提供的语法。

| 路径 | 实际审查结果 |
| --- | --- |
| 固定上游已拟合参数 | 树上现有完整或分片数据，缺逐条采集署名表。本轮沿用前次文件核验，未重新下载生产语料。 |
| `harvest.py` 与本地输入 | 原版 CLI 的本地入口为 `harvest --from-dir DIR --store PATH --species ID --max-seconds N`。为保留许可、录音者和来源，试制脚本使用固定版本 `sources._ingest_staged` 逐条调用原有 `ingest_file`。上游 `CREDITS.md` 及完整 JSON 一并写入新库。 |
| xeno-canto | v3 在 `harvest.py` 中读取 `XC_API_KEY`，本机没有该变量。北欧及东亚候选后续可筛选正常鸣唱或明确联系叫，优先独立录音者及较清晰、少背景物种的片段。 |
| `sources.py` 备选 | Internet Archive 的 xccoverbl 有 `xcmeta.csv` 和分文件方案，本轮下载元数据未成功。iNatSounds 数据规模偏大，XCDC 出处在归档级，BirdSet/竞赛源需要另行核实逐条条款，warblr/ff1010 主要是有鸟／无鸟标签。GBIF 可无凭据查到素材许可，本次德国 Tierstimmenarchiv 的欧亚鸲查询返回 219 条，抽取第一条媒体链接最终重定向至 HTML 404。 |
| Wikimedia Commons／British Library | 逐条核对物种、鸣声描述、录音者及允许衍生的许可。通过公开文件页面获取 8 条素材，含有公开镜像的两条 XC 录音。避开来源注明混种或只能确认飞行叫声的候选文件。 |

[xeno-canto 注册入口](https://xeno-canto.org/account) · [API v3 说明](https://xeno-canto.org/explore/api)。注册并取得密钥后，可在 zsh 用 `read -rs 'XC_API_KEY?xeno-canto API key: '` 读取，然后执行 `export XC_API_KEY`。密钥留在当前会话环境。先逐条审核当次素材的许可和叫型，再采用独立试制流程分析通过的文件。

从目标提交检出的 pipeline 目录使用 `uv sync --locked`。正式 app 不需要此环境。用分批下载并核对过 SHA‑256 的本地文件运行以下命令：

```sh
BIRDSCAPE_LYREBIRD_BIN=/tmp/birdscape-review/Lyrebird-main/pipeline/.venv/bin
BIRDSCAPE_PILOT_DIR=/tmp/birdscape-v03-pilot
"$BIRDSCAPE_LYREBIRD_BIN/python" scripts/stage-bird-recordings.py \
  data/pilots/european-woodland.json "$BIRDSCAPE_PILOT_DIR" "$BIRDSCAPE_PILOT_DIR/new-store"
"$BIRDSCAPE_LYREBIRD_BIN/lyrebird-pipeline" learn \
  --store "$BIRDSCAPE_PILOT_DIR/new-store" --inventory vendor/lyrebird/data/inventory.json \
  --out "$BIRDSCAPE_PILOT_DIR/new-learned.json" --calibration-dir "$BIRDSCAPE_PILOT_DIR/calibration" \
  --learned-only --jobs 1 --types 4 --seed 0
"$BIRDSCAPE_LYREBIRD_BIN/lyrebird-pipeline" build \
  --inventory "$BIRDSCAPE_PILOT_DIR/new-learned.json" --harvest-store "$BIRDSCAPE_PILOT_DIR/new-store" \
  --out "$BIRDSCAPE_PILOT_DIR/new-build"
node scripts/verify-pilot.mjs "$BIRDSCAPE_PILOT_DIR/new-learned.json" \
  data/pilots/european-woodland.json artifacts/v03/new-pilot
"$BIRDSCAPE_LYREBIRD_BIN/python" scripts/score-pilot-spectra.py \
  "$BIRDSCAPE_PILOT_DIR/new-store" artifacts/v03/new-pilot
```

正式馆藏的画、名称与音频均经学名核对。四个试制物种的候选图谱另查到 Gould 英国卷 II.48（欧亚鸲）、II.66（叽喳柳莺）、II.60（黑顶林莺）、II.22（普通䴓），只作为后续审核索引。 [Gould 英国卷图谱目录](https://historical-bird-plates.wells.ee/gould-britain/)

声景的分组依据为地理范围和栖息环境。欧洲组的昼景使用有欧洲林地范围的欧乌鸫、鹪鹩、大杜鹃和部分主题中的新疆歌鸲。夜间背景使用西灰林鸮和新疆歌鸲。日本组昼景使用日本山雀、日本树莺、日本绣眼鸟或大杜鹃。当前库覆盖不足的地区或时段保留所选展出鸟。层级、距离、渐变、延迟回应及鸟群数量均为体验参数，未按地点或季节拟合共同出现频率。 [Cornell eBird 物种分布](https://science.ebird.org/en/status-and-trends/species/eurbla/range-map) · [日本林地鸟类记录](https://www.mlit.go.jp/tagengo-db/R1-02826.html) · [日本山雀栖息环境](https://www.mlit.go.jp/kankocho/content/001473849.pdf)

夜间组的依据包括普通夜莺昼夜皆会鸣唱、西灰林鸮的夜行习性和林地栖息。大杜鹃在日本的季节性与疏林、河谷适用范围以日本国土交通省记录为参考。 [RSPB 夜莺资料](https://www.rspb.org.uk/birds-and-wildlife/nightingale) · [BTO 西灰林鸮资料](https://www.bto.org/learn/about-birds/birdfacts/tawny-owl) · [日本国土交通省大杜鹃资料](https://www.thr.mlit.go.jp/iwate/iport/kitakami/sizen/ikimono/bird/kakko.html)

固定版本 CLI 的 `harvest --help` 本地读取型参数如上，API 处理还有 `--dry-run`、`--query`、`--clean-only`、`--per-species`（该提交默认 20）和 `--max-pages`。试制采用每种两条独立录音。

若后续用 xeno-canto 扩展东亚样本，可先查树麻雀 `Passer montanus`、东方喜鹊 `Pica serica`、大斑啄木鸟 `Dendrocopos major`、普通翠鸟 `Alcedo atthis` 在东亚的录音。每种先筛选少量鸣唱或明确联系叫记录，选相互独立的录音另留一条作为对照。需要逐条的学名、叫型、录音者、原文件许可及可获取原始音频。再根据切分和拟合效果决定是否继续取样。本轮的四种欧洲试制由公开文件完成，无须密钥。

## V0.3.1 分批拟合与正式数据包

使用固定提交中的本地采集库、音节切分及 `learn`／`build`。阶段 1 的四个欧洲林地物种分成各一条拟合录音和一条独立录音。阶段 2 对树麻雀、戴胜、珠颈斑鸠和云雀各试制一条。第二轮给戴胜和云雀补上另一名录音者的录音，重新进行分离评测。随后增加 Ianbu 的台北珠颈斑鸠栖枝叫声，作为与澳洲展示叫声不同叫型的独立诊断。所有原件逐条保存作者、权利人、许可、URL 和 SHA-256；应用只读取正式数据包里的参数与图版。 [第一批筛选规则](data/pilots/european-woodland-v031.json) · [第二批源录音](data/pilots/eurasian-gardens-followup-sources-v031.json)

复跑时使用固定上游 `uv sync --locked` 的环境。从 Birdscape 根目录设定 `PIPELINE_BIN` 指向该环境的 `bin`，将已审核的源文件下载到独立目录并保持原文件名。`ORIGINALS` 和 `TRIAL` 分别指向该目录和一个新的临时输出路径。下列命令复跑戴胜与云雀的留出试验。

```sh
"$PIPELINE_BIN/python" scripts/review-bird-recordings.py \
  data/pilots/eurasian-gardens-followup-v031.json "$ORIGINALS" "$TRIAL"
"$PIPELINE_BIN/lyrebird-pipeline" learn \
  --store "$TRIAL/fit" --out "$TRIAL/learned.json" \
  --inventory vendor/lyrebird/data/inventory.json \
  --calibration-dir "$CALIBRATION_DIR" --types 6 --learned-only --cpu
"$PIPELINE_BIN/lyrebird-pipeline" build \
  --inventory "$TRIAL/learned.json" --harvest-store "$TRIAL/fit" \
  --out "$TRIAL/build" --projection pca --no-compare-projections --no-relations
"$PIPELINE_BIN/python" scripts/curate-hoopoe.py \
  "$TRIAL/learned.json" "$TRIAL/fit" "$TRIAL/holdout" "$TRIAL/hoopoe.json"
node scripts/verify-pilot.mjs "$TRIAL/hoopoe.json" \
  data/pilots/eurasian-gardens-followup-sources-v031.json "$TRIAL/listening"
"$PIPELINE_BIN/python" scripts/compare-pilot-holdout.py \
  "$TRIAL/hoopoe.json" "$TRIAL/listening" "$TRIAL/holdout" \
  --review data/pilots/eurasian-gardens-followup-v031.json --originals "$ORIGINALS"
node scripts/pilot-listening.mjs "$TRIAL/hoopoe.json" \
  data/pilots/eurasian-gardens-followup-sources-v031.json "$ORIGINALS" \
  "$TRIAL/listening" fallback data/pilots/eurasian-gardens-followup-v031.json
```

`CALIBRATION_DIR` 指向固定上游 `build` 生成 `syrinx-calibration.json` 的目录。评测正式拟合时使用应用原有的解析回退路径。`verify-pilot.mjs` 可选校准表路径用于对比实验。原始峰值归一化只用于听审 WAV。四个既有物种的试验可替换第一步的规则文件，之后用原始拟合全套输出进行留出评估。第二批最初的四条用 `stage-bird-recordings.py` 和 `data/pilots/eurasian-gardens-v031.json` 复跑。没有引入新的模型或更改固定 Worklet。

本机 `XC_API_KEY` 未设置。本次使用 Commons 上已明确授权的原件，未调用 xeno-canto API。后续如需搜索扩大候选范围，可由用户登录 xeno-canto 账号页申请 API Key，把它设置为仅本地环境变量 `XC_API_KEY`，再使用固定上游已支持的采集参数。开始前逐条审查可作衍生的许可和目标叫型。 [xeno-canto 账号页](https://xeno-canto.org/account)

### 试制物种的备选图谱

以下题名和页码用于后续馆藏核查。正式数据包当前只收录戴胜的图谱。

| 物种 | 候选图版 |
| --- | --- |
| 欧亚鸲 `Erithacus rubecula` | [Gould 英国卷 II.48](https://historical-bird-plates.wells.ee/gould-britain/ii-48/) |
| 叽喳柳莺 `Phylloscopus collybita` | [Gould 英国卷 II.66](https://historical-bird-plates.wells.ee/gould-britain/ii-66/) |
| 黑顶林莺 `Sylvia atricapilla` | [Gould 英国卷 II.60](https://historical-bird-plates.wells.ee/gould-britain/ii-60/) |
| 普通䴓 `Sitta europaea` | [Gould 英国卷 II.22](https://historical-bird-plates.wells.ee/gould-britain/ii-22/) |
| 树麻雀 `Passer montanus` | [Gould 欧洲卷 184](https://historical-bird-plates.wells.ee/gould-europe/184/)，与家麻雀同版，需单独核对并裁切 |
| 云雀 `Alauda arvensis` | [Gould 英国卷 III.15](https://historical-bird-plates.wells.ee/gould-britain/iii-15/) |
| 珠颈斑鸠 `Spilopelia chinensis` | [阿姆斯特丹大学 Iconographia Zoologica `Turtur chinensis` 索引](https://commons.wikimedia.org/wiki/Category:Spilopelia_chinensis_(illustrations))，后续核验具体扫描与许可 |

## V0.3.2 固定生产分片

复用 `37fa8b1bad4b6012013182fa1f78ac3288aa1a77` 的生产索引、点位 `songId` 和音节类型成员表。校准表 SHA-256 核为 `ad4ae530beb1eb15002f62d111c4b83965993481ff1d4749ef0a82e8adb451f2`。来源工具沿用公开归档索引，逐物种核对点数、录音数、每种类型成员数和实际分片。用 Python 标准库缓存必要的 xeno-canto API 元数据，可离线续跑。不执行采集、训练或重新拟合。 [先前来源审计](experiments/bird-audio-expansion/ROUTE_A_PROVENANCE_AUDIT.md) · [本阶段流程与凭据配置](BIRD_DATA_PIPELINE.md)
