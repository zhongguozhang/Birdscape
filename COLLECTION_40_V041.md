# V0.4.1 Collection 40

## 启动和听评

在当前本机工作区，先退出正在运行的旧 Birdscape，再打开以下入口。V0.4.1 使用独立配置目录，以 V0.4 的设置为起点。当前保留 60 秒随机换展、已有音量和各项用户选择。

- 本机应用位于 `artifacts/v041/打开V0.4.1鸟类博物馆.command`。
- 集中试听位于 `artifacts/v041/listening/index.html`。顶部依次为欧亚鸲、黑顶林莺、普通䴓、叽喳柳莺和白头鹎。原 V0.4 的第三种是普通䴓（*Sitta europaea*）。新增欧歌鸫（*Turdus philomelos*）另列。白头鹎已换成响度更一致的新版鸣句，其他四种保留原有鸣句指纹。
- 每种可独立填写自然、可以接受、不自然或暂未试听。导出 JSON 后保存在本机。正面评价绑定当时各鸣句的 SHA-256、增益、时长和声音类型。
- 正式本机应用在「全部馆藏」显示 40 个完整展品，在「个人馆藏」可筛选个人条目。三种声音来源均可切换。独立试听页保留本轮所有候选及评价。

用户已确认组合后的混合森林整体更自然。混合模式已在中英文界面标为推荐。用户对本轮集中试听回复「都可以」，记录为这批具体鸣句的「可以接受」。混合森林的背景间歇现在有 118 秒的缓慢起伏，在原有独立活动周期之上轻微调整等待间隔。每个录音虚拟个体避开最多三条最近的鸣句。原有近、中、远声场和声部上限保留。

## 馆藏数量

| 范围 | 可播放条目 | 有匹配图谱 | 仅合成 | 仅录音 | 双来源 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 默认源码构建 Distribution | 13 | 12 | 13 | 0 | 0 |
| 正式本机合计 | 41 | 40 | 20 | 20 | 1 |
| 本机试听库合计 | 50 | 49 | 20 | 29 | 1 |

Personal 共 28 个完整条目，本轮从 8 增至 28。计数按鸟种去重，十姐妹计一个家养型条目。20 种录音独有的物种经审核加入，其中 5 种来自 V0.4 的候选，15 种来自本轮新增候选。珠颈斑鸠新增录音来源，与原有合成版共计一个条目。达到 40 个正式完整馆藏后停止入库，其余 9 种继续留在独立试听库。

## 新增试听物种

| 中文名 | English | 学名 | 独立鸣句 | 录音许可 | 本机馆藏 |
| --- | --- | --- | ---: | --- | --- |
| 麻雀（树麻雀） | Eurasian Tree Sparrow | *Passer montanus* | 10 | CC BY-NC-SA 4.0 | 已核入 |
| 云雀 | Eurasian Skylark | *Alauda arvensis* | 7 | CC BY-NC-SA 4.0 | 已核入 |
| 青山雀（蓝山雀） | Eurasian Blue Tit | *Cyanistes caeruleus* | 15 | CC BY-NC-SA 4.0 | 已核入 |
| 大斑啄木鸟 | Great Spotted Woodpecker | *Dendrocopos major* | 5 | CC BY-NC-SA 4.0 | 已核入 |
| 欧歌鸫 | Song Thrush | *Turdus philomelos* | 15 | CC BY-NC-SA 4.0、CC0 | 已核入 |
| 欧亚红尾鸲 | Common Redstart | *Phoenicurus phoenicurus* | 8 | CC BY-NC-SA 4.0 | 已听评，保留试听 |
| 欧柳莺 | Willow Warbler | *Phylloscopus trochilus* | 11 | CC BY 4.0、CC BY-NC-SA 4.0 | 已核入 |
| 红额金翅雀 | European Goldfinch | *Carduelis carduelis* | 11 | CC BY-NC-SA 4.0 | 已听评，保留试听 |
| 欧金翅雀 | European Greenfinch | *Chloris chloris* | 15 | CC BY-NC-SA 4.0 | 已听评，保留试听 |
| 黄鹀 | Yellowhammer | *Emberiza citrinella* | 10 | CC BY-NC-SA 4.0 | 已听评，保留试听 |
| 苍头燕雀 | Eurasian Chaffinch | *Fringilla coelebs* | 9 | CC BY-NC-SA 4.0 | 已听评，保留试听 |
| 欧亚大山雀 | Great Tit | *Parus major* | 14 | CC BY-NC-SA 4.0 | 已听评，保留试听 |
| 林岩鹨 | Dunnock | *Prunella modularis* | 7 | CC BY-NC-SA 4.0 | 已听评，保留试听 |
| 旋木雀 | Eurasian Treecreeper | *Certhia familiaris* | 10 | CC BY-NC-SA 4.0 | 已听评，保留试听 |
| 蓝矶鸫 | Blue Rock Thrush | *Monticola solitarius* | 6 | CC BY-NC-SA 4.0 | 已听评，保留试听 |
| 虎斑地鸫 | White's Thrush | *Zoothera aurea* | 10 | CC BY-NC-SA 4.0 | 已核入 |
| 普通翠鸟 | Common Kingfisher | *Alcedo atthis* | 9 | CC BY-NC-SA 4.0 | 已核入 |
| 鹊鸲 | Oriental Magpie-Robin | *Copsychus saularis* | 5 | CC BY-SA 3.0 | 已核入 |
| 红嘴蓝鹊 | Red-billed Blue Magpie | *Urocissa erythroryncha* | 15 | CC BY-NC-SA 4.0 | 已核入 |
| 灰山椒鸟 | Ashy Minivet | *Pericrocotus divaricatus* | 12 | CC BY-NC-SA 4.0 | 已核入 |
| 黄喉鹀 | Yellow-throated Bunting | *Emberiza elegans* | 8 | CC BY-NC-SA 4.0 | 已核入 |
| 红耳鹎 | Red-whiskered Bulbul | *Pycnonotus jocosus* | 20 | CC BY-NC-SA 4.0、CC BY-SA 4.0 | 已核入 |
| 黄眉姬鹟 | Narcissus Flycatcher | *Ficedula narcissina* | 11 | CC BY-NC-SA 4.0 | 已核入 |
| 日本歌鸲 | Japanese Robin | *Larvivora akahige* | 5 | CC BY-NC-SA 4.0 | 已核入 |

## 资源来源与审核

完整试听库有 281 段本机单声道 Opus 鸣句，录音文件合计 4,539,216 字节。正式本机库含 191 段。试听库的 67 条原始录音记录包含 2 条 CC0、1 条 CC BY 4.0、4 条 CC BY-SA 4.0、3 条 CC BY-SA 3.0 和 57 条 CC BY-NC-SA 4.0。署名、原录音链接、原件哈希、片段时间边界、后处理与每个可播片段的哈希保存在 `artifacts/v041/samples/manifest.json`。这批录音包仍限定独立本机使用。

xeno-canto 查询使用已有本机配置。挑选有明确可加工许可的录音，优先 CC0 与 CC BY。根据录音者备注筛掉明确带背景物种、警戒及其他不适合的声音，再按高低频能量、间隙和边界筛选鸣句。保留原速度与音高。编码复核排除 8 段未过质量阈值的切片和 5 段重复音频。技术筛选之后以实际听评确认自然程度。

图版以 Gould 历史合集为主，另采用 McGill 的红耳鹎、Naturalis 的日本歌鸲以及《日本动物志》黄眉姬鹟图版。现代物种、馆藏英文及中文名按 IOC 15.2 核对。东方喜鹊录音已取得，旧图谱对应的是近缘种，东方喜鹊留待准确图版。斑胸草雀仍须核对上游引用的笼养种群在现代分类拆分下的身份，再选择对应图版。 [IOC 名录](https://www.worldbirdnames.org/new/ioc-lists/master-list-2/) · [候选逐条来源和切分](data/pilots/collection-v041.json) · [许可](THIRD_PARTY_LICENSES.md)

## 按实际听评入库

本机保留 30 个录音物种的听评与 21 个录音版的准入文件。用已选好的评价文件复跑以下命令。正式应用只载入已核入素材。

```bash
python3 scripts/bird-data/prepare-hybrid.py --directory artifacts/v041/samples --review-existing --hearing artifacts/v041/hearing-admission.json --approved-output artifacts/v041/approved/samples
BIRDSCAPE_DATA_OUTPUT=artifacts/v041/approved node scripts/bird-data/stage.mjs --personal --hybrid
python3 scripts/bird-data/listen-hybrid.py --output artifacts/v041 --hearing artifacts/v041/hearing-all.json
```

上一版回退点为 `956427b`。现有 V0.4 本机启动文件仍位于 `artifacts/v04/打开混合鸟鸣博物馆.command`，V0.3.5 回退点为 `f110635`。 [测试及性能](TEST_REPORT.md)
