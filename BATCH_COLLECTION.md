# Birdscape V0.3.5 批量馆藏

本轮以 `c16b2ea` 的资源为基线，沿用此后的一分钟轮播修复和 Electron 43.8.13。V0.3.4 剩余的 23 个候选均完成逐项筛选，7 个独立精选数据包已在本机入库。用户对这 7 个指定版本的连续样本均评价「可以接受」，结果与各自参数文件的 SHA-256 一起保存。公开 1.0 馆藏继续使用 13 个合成条目和 11 幅图谱。

| 范围 | 可合成条目 | 有配对图谱 | 本轮增加 |
| --- | ---: | ---: | ---: |
| 公开 Distribution | 13 | 11 | 0 |
| 本机 Personal | 8 | 8 | 7 |
| 本机全部可用馆藏 | 21 | 19 | 7 |

## 启动和试听

在已准备个人馆藏的本机工作区，双击 `artifacts/v035/打开个人馆藏.command`，在「馆藏」选「全部馆藏」或「个人馆藏」。「全部馆藏」已沿用随机轮播和 60 秒换展。打开本机的 `artifacts/v035/listening/index.html` 可试听精选版、原录音对照及候选研究样本。红耳鹎的精选版等待人工试听。白头鹎、蓝矶鸫和鹊鸲还需复核同叫型对照。

GitHub 源码提供工具、审核摘要和归属记录。本机启动文件、个人包、原录音及完整听审存档保存在本机工作区。

## 批量准入

| 鸟种 | 训练录音 | 录音许可 | 精选范围 |
| --- | --- | --- | --- |
| 画眉 *Garrulax canorus* | INAT112139、INAT112141 | CC BY-NC 4.0 | 保留一类清晰中频音节，按四套实测时序调度 |
| 红嘴相思鸟 *Leiothrix lutea* | INAT112267 | CC BY-NC 4.0 | 保留两类音节与四套时序 |
| 黑喉噪鹛 *Pterorhinus chinensis* | INAT112374 | CC BY-NC 4.0 | 保留两类音节及四次双音节组合 |
| 黑枕黄鹂 *Oriolus chinensis* | INAT126974 | CC BY-NC 4.0 | 保留两类音节与四套时序，使用 Gould 与 Hart 图谱 |
| 白胸翡翠 *Halcyon smyrnensis* | INAT57408 | CC BY 4.0 | 保留三类中高频音节及四套时序，排除低频类型 |
| 红头穗鹛 *Cyanoderma ruficeps* | INAT176767、INAT176781 | CC BY-NC 4.0 | 保留约 2.07 kHz 类型，移除缺乏可靠对应依据的约 434 Hz 类型 |
| 杂色山雀 *Sittiparus varius* | INAT137160 | CC BY-NC 4.0 | 保留约 4.73 kHz 类型和四套时序，配《Fauna Japonica》图谱 |

40 条已核录音的归属和逐条许可从旧台账复用，另核对两条 Commons 录音。黑枕黄鹂与杂色山雀各增一幅公有领域图谱。每个精选包保存实际训练录音、版权人、许可、音节聚类成员、连续音节起点、校准表及排除原因。鸣句从同一原件的连续分段重建，保留原始相对间隔。上游汇总语法及新拟合的汇总语法均未装入精选包。 [逐鸟状态与署名](data/pilots/personal-review-v035.json) · [新增来源核查](data/pilots/batch-source-review-v035.json) · [黑枕黄鹂图版](https://historical-bird-plates.wells.ee/gould-asia/ii-72/) · [杂色山雀图版鉴定](https://rmda.kulib.kyoto-u.ac.jp/item/rb00000005/explanation/01) · [《Fauna Japonica》许可](https://www.biodiversitylibrary.org/bibliography/124951)

三窗音高与原录音的频谱指标用于挑选子集。个人馆藏的听感评价用于屏保使用。旧科研验收结果照原记录保留。黑喉噪鹛、红头穗鹛、画眉和杂色山雀尚无经同叫型确认的独立录音结论。白胸翡翠保留的新子集对独立参考的频谱覆盖为 0.539，物种和归属已核，叫型作用仍未核实。

## 其余 16 种

| 状态 | 鸟种及证据 |
| --- | --- |
| 精选版待试听 | 红耳鹎。使用 Ashwin Baindur 的 CC BY-SA 4.0 录音，保留约 2.9 kHz 类型，两个独立样本覆盖分别为 0.498 和 0.490。 |
| 精选版叫型待复核 | 白头鹎独立频谱覆盖至多 0.114，电平也偏低。蓝矶鸫的西班牙参考覆盖为 0.294，其他可获取样本包含背景鸟。鹊鸲改用 Sudipto Roy 的 XC126472 重新拟合后，两个对照覆盖分别为 0.347、0.212。 |
| 缺已核训练原件 | 灰背鸫、黄喉鹀。 |
| 样本不足或许可不同 | 普通翠鸟、红嘴蓝鹊、灰山椒鸟、红头长尾山雀、白氏地鸫。逐条仍有分割数量、来源直链或许可范围的差异。 |
| 拟合仍不足或身份待核 | 东方喜鹊、棕背伯劳、黑脸噪鹛、斑背燕尾、赤胸拟啄木鸟。斑背燕尾残留的约 474 Hz 类型仍可能是流水背景。 |

各鸟的具体阻塞及旧版指标见 [全部 23 项](data/pilots/personal-review-v035.json)。本次仍低于新增 10～20 种的目标。

## 重建本机馆藏

在项目根目录使用 Node.js 24 执行。`artifacts/v035` 下的原录音和试制数据作为本机审核存档。

```sh
node scripts/bird-data/curate-batch.mjs artifacts/v035/curation.json artifacts/v035/user-hearing.json
BIRDSCAPE_DATA_OUTPUT=artifacts/v035 node scripts/bird-data/stage.mjs --personal
node scripts/bird-data/listen.mjs --batch
```

[验收记录](TEST_REPORT.md)
