# Birdscape V0.3.4 · 个人馆藏

继承 V0.3.3 的资源审核提交 `638da7f` 和随后三条界面修复。V0.3.2 回退点为 `7cae53b`，Lyrebird 固定提交为 `37fa8b1bad4b6012013182fa1f78ac3288aa1a77`。上游 Worklet、原有正式录音参数及图谱保留。

| 范围 | 不重复鸟鸣物种 | 有匹配图谱 | 本轮新增 |
| --- | ---: | ---: | ---: |
| Distribution | 13 | 11 | 0 |
| Personal | 1 | 1 | 1 |
| 可实际使用总计 | 14 | 12 | 1 |
| Experimental | 24 | 17 | 0 |

同一只珠颈斑鸠有旧研究版和新精选版。两种声音配方独立审核，物种总数只计一次。30～40 种完整馆藏仍未达到。

## 启动本机个人馆藏

```sh
personal_dir="$(python3 -c 'import json; print(json.load(open("artifacts/v034/personal-app.json"))["stage"])')"
./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron "$personal_dir" --user-data-dir="$PWD/artifacts/v034/personal-profile"
```

可直接用 [本机启动脚本](artifacts/v034/打开个人馆藏.command)。此入口使用独立设置。选择「全部馆藏」可让正式鸟种和珠颈斑鸠一起轮播。本机已设为「随机」、每张 60 秒。点「预览屏保」可立即查看。也可单独选择「个人馆藏」或「正式馆藏」。正式构建只读 `data/collections`，个人包留在 Git 忽略的 `artifacts/v034/personal-packs`。

统一 [本机试听页](artifacts/v034/listening/index.html) 提供原有候选的代表鸣句、40 秒连续鸣唱、已核准图谱、可取得的原录音和逐条署名。每条配方按「自然／可以接受／明显不自然／暂未试听」分别评价。选择可保存在当前浏览器或导出 JSON，来源许可由独立记录决定。珠颈斑鸠精选版的听审是另一条记录。

## 产品使用标准

| 核验 | 个人馆藏准入 |
| --- | --- |
| 物种与图谱 | 参数、独立对照和历史图谱核对到同一现代学名。 |
| 来源权限 | 每条训练来源有直接出处、署名和逐条许可。拟合、聚类、节奏及语法依赖均要有记录。个人使用和公开分发分别审核。 |
| 客观信号 | 实际 Worklet 产生有限信号，无异常峰值和削波。记录音高、频谱与包络对照和原录音。 |
| 听感 | 听当前配方的连续样本，记录自然度、明显杂音或失真、音高及节奏。至少有「可以接受」评价。 |
| 连续鸣唱 | 实测调度产生合理停顿及变化。精选配方注明保留范围、淘汰的材料和淘汰理由。 |

产品验收不要求为每类鸣叫赋予行为学功能。V0.3.1 和 V0.3.3 科研样本、原始指标和原判定保留。精选版范围限两类低频音节与两个鸣句节奏。

## 珠颈斑鸠的证据

- 旧版 `INAT55242`、`INAT55246` 已定位公开原观察。`INAT55263`（Joel Poyitt，训练归档标为 CC BY-NC 4.0）的原始观察仍未定位。使用公开 API 按作者和学名复核新条件后超时。它参与旧版 L02 的 3 个成员、L03 的 7 个成员和高频 L01 的 6 个成员。固定上游的语法以汇总观察生成，删掉 L01 仍会保留该录音对低音节和语法的影响。旧版继续为隔离研究用。 [旧版来源台账](artifacts/v033/source-review.tsv) · [归档条款](https://raw.githubusercontent.com/visipedia/inat_sounds/bd52ecde5d9d7434f6167bbac823d152c3823ccd/2024/README.md#terms-of-use)
- 精选版仅沿用 V0.3.1 以 Peter Russell 的直接公开录音 XC497557 拟合的两个音色。重新核对聚类成员表，低音型 17 条、高一点的重音型 10 条，均来自该录音。高频约 2.1 kHz 的上游音节未进入版本。两套节奏从原录音约 56.88～58.38 秒和 61.24～62.58 秒的音节位置标注，合成播放使用现有自然调度器。旧上游及 V0.3.1 的自动语法均被省略。V0.3.1 的拟合相似度 0.183／0.367 仍保留在原研究报告。 [XC497557 及逐条许可](https://commons.wikimedia.org/wiki/File:Spilopelia_chinensis_-_Spotted_Dove_XC497557.mp3)
- 两类音节的三窗音高误差中值为 0.51% 和 5.91%。Ianbu 的独立参考有 13 个音节，覆盖 0.9533，包络重合 0.8714。60 秒样本产生 10 个鸣句，两种节奏均出现，混前绝对峰值 0.126。用户对这一精选版评价「可以接受」。展签隐藏未经证实的叫型功能。 [声音实测](artifacts/v034/dove-curated/quality.json) · [独立参考](https://commons.wikimedia.org/wiki/File:%E6%96%91%E9%B4%BF%E5%92%A7%E5%8F%AB%E7%9A%84%E8%81%B2.ogg) · [听审记录](artifacts/v034/dove-curated/user-hearing.json)
- XC497557 的 CC BY-SA 4.0 允许改编。精选参数作为独立本机数据包保留该录音的许可和署名，沿用固定 Worklet 自有的代码许可。公开分发仍按单独的包与许可审查流程管理。 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en) · [上游 NOTICE](https://github.com/sha5b/Lyrebird/blob/37fa8b1bad4b6012013182fa1f78ac3288aa1a77/NOTICE.md)

## 其余候选

[逐物种清单](data/pilots/personal-review-v034.json) 保存 24 个学名、实际阻塞项、图谱、指标、许可与录音编号。沿用既有 72 条 xeno-canto 核查和 42 条 iNaturalist 映射。24 个旧拟合的个人用途均仍未确认。12 种的拟合录音已全部定位，7 种仍缺已核准图谱。除本轮已单独审核的珠颈斑鸠外，其他 23 种等待对各自连续鸣唱的用户评价。

接近入选的物种包括红头穗鹛、画眉和白胸翡翠。红头穗鹛的 INAT176767 和 INAT176781 均为 CC BY-NC 4.0。两条原录音分别检出 418–487 Hz 和约 2.08 kHz 的主要音节，旧版代表鸣句只用前一种。物种对应已查，叫型或低频干扰仍需区分。画眉的 INAT112139、INAT112141 均标为 CC BY-NC 4.0，已有图谱和 5.97% 的三窗最差类型指标。白胸翡翠的 INAT57408 为 CC BY 4.0，独立录音频谱覆盖 0.511，需复核叫型或拟合表现。东方喜鹊还缺已核准历史图谱。[红头穗鹛频带核对](artifacts/v034/rufous-capped-review.ndjson)

本轮为 12 种取得额外的逐条授权原录音，19 种已有可在本机播放的对照。试听导出会归一化文件峰值，运行时继续使用原有音量、空间处理和软限幅。

## 重建

```sh
node scripts/bird-data/curate-dove.mjs artifacts/v034/dove-fit-source/fit.json artifacts/v034/dove-fit-source/fit.log artifacts/v034/dove-curated/user-hearing.json
BIRDSCAPE_DATA_OUTPUT=artifacts/v034 node scripts/bird-data/stage.mjs --personal
node scripts/bird-data/listen.mjs --product
```

精选包校验还会读取原拟合的聚类成员台账和套用到同一库存哈希的独立录音报告。未提供听审记录时，精选配方只能生成隔离研究包。

已生成的可试听资源与应用运行证据见 [验收记录](TEST_REPORT.md)。
