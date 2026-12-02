# 第三方许可审查

## V0.4.2.1 本机诊断包

沿用 V0.4.2 已审的本机馆藏、191 段 Opus 鸣句、欧亚鸲应用图标和固定 Lyrebird Worklet。打包时再次逐文件核对批准清单的 SHA-256。 [V0.4.2.1 本机使用说明](docs/V0421_MEMORY.md)

## V0.4.2 本机应用及图标

- macOS 图标采用 John Gould、Henry Constantine Richter 的《The Birds of Great Britain》卷二第 48 幅欧亚鸲（历史学名 `Erythaca rubecula`）。原图为公有领域。封装仅改变取景及图标边框。 [图标出处及制作记录](docs/BIRD_ICON.md)
- 本机应用封装已审核的 21 个录音版，191 个 Opus 鸣句及对应的 44 条录音来源。`Contents/Resources/app/licenses/recordings.json` 附每条署名、许可证、裁剪及哈希。随应用保存 8 份个人合成包的来源文件和固定 Lyrebird 许可。Electron 与 Chromium 许可位于 `Contents/Resources`。
- `scripts/package-personal.py` 仅接受已审核资源及其哈希，与公开 `scripts/package-release.py` 采用各自的资源白名单。公开打包仅接受 Distribution 数据。

## V0.4.1 本机馆藏录音

- 新版试听清单含 67 条原始录音及 281 段鸣句，正式本机包含 21 个录音版、44 条原始录音及 191 段鸣句，覆盖 CC0、CC BY、CC BY-SA 及 CC BY-NC-SA。保留每条源许可、署名和衍生边界。公开发行构建继续隔离录音与个人馆藏。 [逐种许可](COLLECTION_40_V041.md) · [候选来源和哈希](data/pilots/collection-v041.json)
- 新图版来自已确认物种的历史馆藏，采用公版扫描。各图版的原作、档案与许可链接随候选计划保存。

## V0.4 本机录音及图版

- 首批本机试听保留六条原始录音的录音者、权利人、原始链接、许可、原音哈希和每条鸣句裁切时间与哈希。三条英国图书馆录音为 CC BY-SA 4.0，黑顶林莺和珠颈斑鸠录音为 CC BY-SA 3.0，白头鹎录音为 CC0 1.0。剪辑保持相应源许可，独立本机使用。 [逐项归属](HYBRID_BIRDSCAPE.md) · 本机片段清单（`artifacts/v04/samples/manifest.json`）
- 五幅首批录音图版使用已核对的 Gould 公版画。十姐妹采用 Kuwagata Keisai 的 1789 年木版画原图，藏品号 JP534，Public Domain。物种映射由原藏品标题和 MAK 同题作品的学名支持。 [The Met 许可及藏品](https://www.metmuseum.org/art/collection/search/36985) · [MAK 学名记录](https://sammlung.mak.at/en/collect/bengalese-finch-and-peony_196005)
- 常规构建没有真实鸣句数据。录音和 Personal 产物有独立本机构建入口，公开发行脚本会拒绝带这些资源的构建。

## V0.3.5 本机精选包

新增七个个人使用包采用逐条核实的直接录音。白胸翡翠原件为 CC BY 4.0，其余六个均为 CC BY-NC 4.0。保留对应录音作者、原件地址、许可证和改编记录。原录音存于本机试听目录。黑枕黄鹂及杂色山雀配公有领域图谱。红耳鹎和鹊鸲新增独立试制素材分别为 CC BY-SA 4.0 和 CC BY-SA 3.0，范围为本机试验。公开分发仍按独立流程核查。 [逐项来源](data/pilots/personal-review-v035.json) · [补充录音归属](data/pilots/batch-source-review-v035.json) · [CC BY 4.0 法律文本](https://creativecommons.org/licenses/by/4.0/legalcode.en) · [CC BY-NC 4.0 法律文本](https://creativecommons.org/licenses/by-nc/4.0/legalcode.en)

## 1.0.0 发行包

Electron 43.8.13 采用 MIT，发布包随附官方 Electron 许可证及 Chromium 第三方许可清单。正式发行包仅含 Distribution 馆藏的合成参数、匹配图谱及相应署名。原始 Worklet 及上游版本保持原样。 [Electron 43.8.13 许可证](https://github.com/electron/electron/blob/v43.8.13/LICENSE)

Lyrebird 自有代码、文本及手工编写的 `data/inventory.json` 适用 CC BY-NC-SA 4.0。采用其代码和参数的 Birdscape 衍生版本须保留署名、许可和修改说明，并遵循非商业与相同方式共享条件。见 [上游许可证](https://github.com/sha5b/Lyrebird/blob/37fa8b1bad4b6012013182fa1f78ac3288aa1a77/LICENSE) 和 [NOTICE](https://github.com/sha5b/Lyrebird/blob/37fa8b1bad4b6012013182fa1f78ac3288aa1a77/NOTICE.md)。

上游 NOTICE 记录了生产语料的许可与署名缺口。录音及其衍生参数的逐条许可和署名应随资产保留，其中部分来源含 ND 或竞赛条款。V0.1 计划使用手工清单，生产语料、原始录音和模型权重均在预定分发范围之外。桌面依赖的实际版本及许可在集成后补录。

## 本次集成

- Birdscape 的原始 Worklet 与手工清单保持上游字节一致。新增封装负责加载、增益、调度和生命周期。署名见 `vendor/lyrebird/CITATION.cff`。生成的手工语料仅用于本地复现，来源仍是同一 CC BY-NC-SA 4.0 上游。
- Electron 40.10.0、Svelte 5.59.2、SvelteKit 2.70.4、adapter-static 3.0.11、Vite 8.4.0、svelte-check 4.7.8 和 vite-plugin-svelte 7.3.2 采用 MIT。Electron 发行物还包含 Chromium/Node 等第三方许可，随官方发行物提供。
- TypeScript 6.0.3 和 Playwright 1.65.1 采用 Apache-2.0。精确前端依赖见 `pnpm-lock.yaml`。
- 上游 Python 基础构建环境保留在临时目录，其依赖及第三方条款见上游 NOTICE 和各 wheel 元数据，未放入桌面运行时。

## V0.1.1 名称及音频包

- 9 个中英文名称配对摘自 Gill、Donsker 和 Rasmussen 编辑的 IOC World Bird List 15.2 多语表（DOI 10.14344/IOC.ML.15.2），表内简体中文栏署名 Jian Mei。应用仅收录涉及的名称条目。 [IOC 官方名称表](https://www.worldbirdnames.org/ioc-lists/master-list-2/)
- 日本山雀采用香港环境保护署公开报告附录中的 `Parus minor`，保留上游物种概念并将传统字转换为简体。 [2025 年 1 月报告](https://www.epd.gov.hk/eia/files/applications/en/pp_176/fep_4994/progress/action_165697/emar202501.pdf)
- Bengalese finch 和 Zebra finch 保留上游英文与学名。IOC 的白腰文鸟条目不能直接代替家养型，IOC 15.2 的两种斑胸草雀须进一步核对上游使用的分类范围。
- 新增鸟类 **0**。生产拟合数据缺少逐条来源，详见上游 NOTICE 及来源审查。无新增录音、无外部运行时依赖。

## V0.2 历史图谱

`static/museum/` 内六张 WebP 为历史图版的展陈裁切版。原作品来自 John Gould 的《The Birds of Europe》《The Birds of Great Britain》和《The Birds of Asia》。具体图版作者包括 Elizabeth Gould 和 Henry Constantine Richter，服从各图版原印署名。扫描由 Smithsonian Libraries and Archives 提供，经 Biodiversity Heritage Library 与 Historical Bird Plates 索引收录。索引标注图版为 Public Domain、其现代索引数据为 CC0。馆藏记录为每幅图保存索引页、原始文件、BHL 扫描页和展陈下载地址。 [索引权利说明](https://historical-bird-plates.wells.ee/about/) · [馆藏清单](data/museum.json)

图版公有领域状态与 Birdscape 中 Lyrebird 的 CC BY-NC-SA 4.0 音频合成代码及手工清单分别适用。本版继续使用已有可追溯的手工参数。

## V0.3 图谱与音频试制

| 条目 | 资产、归属及许可 |
| --- | --- |
| 北噪鸦 | 《The Birds of Europe》1837 年版 215 号，Edward Lear 绘制和石印、C. Hullmandel 印刷。馆藏采用 Smithsonian/BHL 扫描的展图裁切，Public Domain。[BHL 权利说明](https://www.biodiversitylibrary.org/part/317396) |
| 黑顶山雀 | Audubon 绘、Robert Havell Jr. 刻制，1837 年第 353 版。依据图中编号 3、4 裁出同种雄雌各一只，保留完整头尾。来源为美国国家艺廊 NGA 32494 公版扫描。[原版及权利](https://www.nga.gov/artworks/32494-chestnut-backed-titmouse-black-capped-titmouse-and-chestnut-crowned-titmouse) |
| 日本树莺、日本绣眼鸟 | 《Fauna Japonica · Aves》1850 年合订本第 XIX、XXII 版，第 XIX 图版可见 Joseph Wolf 签名，两图所在卷由 C. J. Temminck、H. Schlegel 编著。Harvard Museum of Comparative Zoology／BHL 扫描转为图版裁切。原图只裁边和缩放。Public Domain。[原始 PDF 及其权利记录](https://commons.wikimedia.org/wiki/File:Fauna_japonica,_sive,_Descriptio_animalium,_quae_in_itinere_per_Japoniam,_jussu_et_auspiciis,_superiorum,_qui_summum_in_India_Batava_imperium_tenent,_suscepto,_annis_1823-1830_(IA_faunajaponicasi4sieb).pdf) |

[馆藏清单](data/museum.json) 随对应图谱保存原版、扫描、下载地址及学名映射。[欧洲林地拟合试制清单](data/pilots/european-woodland.json) 记录 8 条素材的逐条录音者、权利人、CC BY-SA 3.0／4.0 原始链接与 SHA‑256。原始录音、拟合 JSON 和生成 WAV 留在本地试制目录，应用包继续只使用 CC BY-NC-SA 4.0 的手工库。将来收录衍生音频包时需要随包携带源录音归属及适用的原版或兼容许可，不能给 BY-SA 内容附加 NC 条款。

## V0.3.1 录音、衍生参数及图谱

- 戴胜 `Upupa epops` 正式音频参数据 Fernand Deroussen 的 XC135728 录音拟合，源文件由 Wikimedia Commons 提供，CC BY-SA 3.0。独立对照由 Vladimir Yu. Arkhipov 录制，CC BY-SA 3.0。独立录音用于评测。`data/collections/european-woodland/inventory.json` 的衍生参数及对应鸣句遵循 CC BY-SA 3.0。原录音及试听 WAV 位于本地试制区。 [拟合来源](https://commons.wikimedia.org/wiki/File:Upupa_epops_%C2%B7_XC135728.ogg) · [独立录音](https://commons.wikimedia.org/wiki/File:Upupa_epops.ogg) · [逐条归属](data/collections/european-woodland/credits.json) · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- 戴胜图版为 Gould《The Birds of Great Britain》第二卷第 12 版，John Gould 与 Henry Constantine Richter 绘制和石印，Walter 印刷，卷本 1873 年，Smithsonian Libraries and Archives／BHL 扫描。图版刻字即 `Upupa epops`。展陈采用 Historical Bird Plates 提供的 WebP 裁切，许可为 Public Domain。 [图版页](https://historical-bird-plates.wells.ee/gould-britain/ii-12/) · [扫描记录](https://www.biodiversitylibrary.org/page/53020378) · [公版说明](https://historical-bird-plates.wells.ee/about/)
- 树麻雀的 Vladimir Yu. Arkhipov 录音、云雀的 Guido Gerding 录音采用 CC BY-SA 3.0。云雀另有 Lawrence Shove 录音，权利人为 The British Library Board，CC BY-SA 4.0。珠颈斑鸠的 Peter Russell 示爱叫声录音为 CC BY-SA 4.0，Ianbu 的台北栖枝对照为 CC BY-SA 3.0。三种仍在试制，未随应用构建。 [两轮逐条清单](data/pilots/eurasian-gardens-followup-sources-v031.json)
- 欧洲林地四个既有试制物种沿用八条原始 CC BY-SA 3.0／4.0 录音。分割和拟合属于派生，测试试听页保留每条原件归属。四种拟合未随应用构建。 [原始逐条清单](data/pilots/european-woodland.json) · [拟合与独立对照划分](data/pilots/european-woodland-v031.json)
- 基础应用及 Lyrebird 手工模型仍为 CC BY-NC-SA 4.0。戴胜包中的 BY-SA 参数、原始录音与公版图版分别保留各自条款。

## V0.3.2 上游生产数据与本机试用

- 生产分片须携带拟合所用的录音归属。珠颈斑鸠本机包根据 iNatSounds 2024 归档核对三条 CC BY-NC 4.0 记录，非商业研究范围内合成试听。任何原始训练录音均未进入数据包。原观察直链及独立分发范围仍待核实。初步核对结果和许可 URI 保存在包内逐条台账。 [上游 NOTICE](https://github.com/sha5b/Lyrebird/blob/37fa8b1bad4b6012013182fa1f78ac3288aa1a77/NOTICE.md) · [归档发布者条款](https://github.com/visipedia/inat_sounds/blob/main/2024/README.md#terms-of-use)
- Ianbu 的独立对照录音继续按 CC BY-SA 3.0 署名，只在独立本机试听区供对照。珠颈斑鸠采用 McGill 收藏的 Elizabeth Gwillim 历史水彩。鹊鸲新增 Gould 与 Richter 亚洲卷 III.24 公版候选图谱，保留原作者、BHL 扫描及双重学名核对。 [独立录音](https://commons.wikimedia.org/wiki/File:%E6%96%91%E9%B4%BF%E5%92%A7%E5%8F%AB%E7%9A%84%E8%81%B2.ogg) · [McGill 图版](https://archivalcollections.library.mcgill.ca/index.php/spotted-dove-streptopelia-chinensis) · [鹊鸲图版](https://historical-bird-plates.wells.ee/gould-asia/iii-24/)

## V0.3.3 Collection 40

- 正式包沿用原有各自许可。Experimental 生产分片及衍生试听存放在本机试验目录。Personal 构建必须具有明确适用范围的书面审查记录、审核人、日期和带哈希的证据。公开分发另核查兼容性及原始链接。直接找回原始录音仅补足归属证据。 [上游 NOTICE 第 3 节](https://github.com/sha5b/Lyrebird/blob/37fa8b1bad4b6012013182fa1f78ac3288aa1a77/NOTICE.md#3-the-harvested-recordings--not-ours-to-relicense)
- 本轮新增图版的作者、扫描件、版权声明和学名保存在候选档案。独立试听中的原录音各自遵循其逐条许可，本机试听入口随曲目显示出处和署名。 [图版档案](scripts/bird-data/profiles.json) · [试听录音清单](artifacts/v033/references/manifest.json) · [本轮来源审查](COLLECTION_40.md)

## V0.3.4 个人馆藏

- 珠颈斑鸠精选版依 Peter Russell 的 XC497557 录音和旧 V0.3.1 的单来源拟合，保留录音署名与 CC BY-SA 4.0，附上本轮节奏标注和选取说明。纯合成资源与原录音分开，原录音留在试听区。Elizabeth Gwillim 的图谱沿用麦吉尔大学档案馆来源。固定 Worklet 的代码许可按原许可单独处理。 [XC497557 原件](https://commons.wikimedia.org/wiki/File:Spilopelia_chinensis_-_Spotted_Dove_XC497557.mp3) · [图版档案](https://archivalcollections.library.mcgill.ca/index.php/spotted-dove-streptopelia-chinensis) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en)
- 范围限制以包内记录为准，本轮批准本机个人使用。旧上游生产版的 INAT55263 按训练归档标为 CC BY-NC 4.0，原始观察尚未定位，保留研究状态。 [逐种复核](data/pilots/personal-review-v034.json)
