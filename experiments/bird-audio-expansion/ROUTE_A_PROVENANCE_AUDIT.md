# 路线 A · 上游生产参数来源审计

审计时间为 2026-12-01（Asia/Shanghai）。GitHub 的公开 main 与 Birdscape 固定版本均为 37fa8b1bad4b6012013182fa1f78ac3288aa1a77。公开站点的 manifest、物种索引、points.json、校准表和 12 个候选物种分片逐项与固定 Git blob 比较。公开站点记录构建时间 2026-08-05T13:38:36Z、2,489 个物种、444,213 个点。仓库没有公开 Release 或 tag。生产 manifest 的可见提交历史有 77a925d4b7eb25397de17956100cae80b1d3c922（2026-08-06）。data 另有 learned-inventory、pre-respfit、respfit、pre-fricative、final 等快照。各快照归属需要逐套复核，本轮证据只覆盖当前公开构建。 [上游仓库](https://github.com/sha5b/Lyrebird/tree/37fa8b1bad4b6012013182fa1f78ac3288aa1a77) · [公开 manifest](https://lyrebird.variable.gallery/lyrebird/manifest.json) · [Releases](https://github.com/sha5b/Lyrebird/releases)

## 能恢复的关联

1. 站点的物种索引和独立分片均可直接公开取得。分片保留音节、每类成员数、旋律轮廓、例句、起始状态、转移概率、间隔，部分含鸣唱段类型。例句和推导语法用于重现已有模型。
2. 分片没有录音编号或作者。固定构建的 points.json 却保留列式元数据。只取 source 为 field 的行，使用 speciesId、syllableId 连接分片。字段 songId 此时是录音 ID。12 个物种的录音数、切分数，以及每个已拟合类型的成员数，与生产分片记录逐项一致。该表包含类型的全部已匹配成员信息，不能据此审计其它版本或在发布时省略署名。
3. harvest 的保存操作将采集库中的 recording ID、作者、许可和 URL 写入本地 CREDITS.md。learn 写 typing.json，按物种、录音及音节序号关联类型。build 从该采集库重建类型行，把录音编号写入发布点位。上游 Git 树未找到生产 CREDITS.md，公开站点的两种常见位置均为 HTTP 404，生产路径的 Git 查询未见文件历史。
4. INAT 编号可回接 iNatSounds 2024 训练标注中的 audio.id，作者取 rights_holder，许可取每条音频的 license 引用，再经 annotations 校验学名。只读取 56 MB 解压后的标注 JSON。大体积录音档案未取用。XC 编号本身足以定位录音，当前环境没有 XC_API_KEY，尚未对所有 XC 项逐一确认作者和许可。

[点位索引](https://lyrebird.variable.gallery/lyrebird/points.json) · [原始存储与 CREDITS](https://github.com/sha5b/Lyrebird/blob/37fa8b1bad4b6012013182fa1f78ac3288aa1a77/pipeline/src/lyrebird_pipeline/harvest.py) · [录音索引映射](https://github.com/sha5b/Lyrebird/blob/37fa8b1bad4b6012013182fa1f78ac3288aa1a77/pipeline/src/lyrebird_pipeline/sources.py) · [官方调查记录](https://github.com/sha5b/Lyrebird/blob/37fa8b1bad4b6012013182fa1f78ac3288aa1a77/docs/DOC-AUDIT-FINDINGS.md)

## 许可边界与独立使用

Lyrebird 自有代码、文档和手工清单为 CC BY-NC-SA 4.0。上游 NOTICE 要求生产录音的作者和逐条许可随拟合音节、描述符等派生资产保留。不能只给生产分片附上项目许可证。iNatSounds 的训练归档准许非商业研究和教育使用，并限制归档录音再分发。本试验用公开标注恢复署名和许可，试听使用原 Worklet 在本地生成的声波。后续如将生产模型作为正式屏保的数据包分发，须核对逐条许可、该场景是否落在数据集范围内及具体派生条款。带有 SA 的 BY-SA 与 BY-NC-SA 不能简单以统一的 NC 条款覆盖。即使一组条目的录音全部有可复核来源，也需要单独确认独立发布范围和音质，再谈正式合并。

XC v3 需用户自己申请账号和 API Key。可在 xeno-canto 的账户页完成，库外设置环境变量 XC_API_KEY 供固定 pipeline 使用。密钥不上 Git，不写入日志。本轮未发起需要密钥的查询。 [上游 NOTICE](https://github.com/sha5b/Lyrebird/blob/37fa8b1bad4b6012013182fa1f78ac3288aa1a77/NOTICE.md) · [iNatSounds 2024](https://github.com/visipedia/inat_sounds/tree/main/2024) · [Creative Commons 许可条款](https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode.en) · [xeno-canto 账户页](https://xeno-canto.org/account)

## 可复验输出

审计脚本的输入是固定 Git tree、公开 manifest、索引、点位、校准表、12 个分片及公开训练标注压缩包。实际输入保留在本机 artifacts/audio-expansion-pilot/route-a/public-audit。此目录只有本次所需的数据和公开归属证据，不包含 iNatSounds 录音。命令从项目根目录重跑。

    pilot=artifacts/audio-expansion-pilot
    evidence="$pilot/route-a/public-audit"
    python3 experiments/bird-audio-expansion/audit-upstream.py "$evidence" "$pilot" \
      --inat "$evidence/inat-train-verified.tar.gz" --calibration "$evidence/live-calibration.json"

route-a-audit.json 保存每种的逐类型归属计数。route-a-ready.json 给试听准备器提供已确认逐条归属且纳入本地试验的名单。

## 逐条结果与实际合成

12 种共有 104 条可从点位定位的录音，32 条 iNatSounds 录音的署名及许可已回接，72 条 XC 录音仍需逐条核验。画眉、黑枕黄鹂、鹊鸲及下列五种共 8 种可恢复生产所用全部条目的署名和许可。iNatSounds 标注的 rights_holder 是归属名，不能独立证明署名者是现场操作者。标注还保留归档相对路径和音频 ID，未给出每条录音原 iNaturalist 观察页。以原始观察直链为条件的正式核验尚需补充。 [逐项状态](SPECIES_COMPARISON.tsv) · [逐条许可](LICENSE_MANIFEST.json)

选择五种做本地非商业研究试听。未采集、重新拟合或复制其 iNatSounds 原始音频。用与生产完全相同的校准表和固定 Worklet 渲染全部 29 个音节及各物种例句，验证音节引用、序列间隔及语法转移，29 个信号均有限、非空且低于满幅。不同叫型、不同原始录音以及主观听感尚不能统一判断。

| 物种 | 实际合成音节 | 中点音高相对目标偏差中位数 | 中点最差 | 样本峰值 |
| --- | ---: | ---: | ---: | ---: |
| 珠颈斑鸠 | 3 | 0.39% | 4.03% | 0.306 |
| 东方喜鹊 | 2 | 3.02% | 4.36% | 0.269 |
| 白头鹎 | 8 | 2.40% | 23.39% | 0.434 |
| 普通翠鸟 | 8 | 10.26% | 19.63% | 0.745 |
| 红嘴蓝鹊 | 8 | 15.25% | 69.62% | 0.635 |

表用固定上游零交叉式中点测量，强调可重现与定位离群。谐波强时零交叉估计不能直接证明基频差异，不能据此把5个物种算作音质通过。真实耳听尚待验收。 [29 个音节的测量](../../artifacts/audio-expansion-pilot/route-a/worklet.ndjson)

珠颈斑鸠另用相同 13 个台北独立观测做频谱检查。采用三窗谱峰测量，生产合成的最差类型中位偏差为 3.45%，本地旧拟合为 9.26%。独立频谱覆盖分别为 0.872 和 0.958，匹配包络相似度分别为 0.907 和 0.924。生产模型用了配套表，Birdscape 归档采用正式版的解析回退，且训练叫型不等价。这个例子说明两路有可听的对照价值，单项音高精度不能代表整条路线更自然。 [上游留出对照](../../artifacts/audio-expansion-pilot/route-a/dove-holdout.ndjson) · [Birdscape 留出对照](../../artifacts/v031/spotted-dove/holdout.ndjson)

试验结论为可在已回接许可的物种上跳过重复拟合，先做隔离听审。当前不把任何生产参数加入正式库。若需和作者确认，再核对生产 CREDITS.md 或等价台账、typing.json 与原件直链，以及独立发布参数和校准表的范围。 [英文邮件草稿](AUTHOR_REQUEST_DRAFT.md)

兼容性复验用 Node 24 的 48 kHz 原 Worklet 测试宿主一次渲染 29 个音节和 5 套例句，实际墙钟 0.38 秒。这个值反映本机数值合成和写文件的成本。许可核验、获取和耳听的工时另计。 [机器计时](../../artifacts/audio-expansion-pilot/route-a/timed-worklet.log)

提供试听的五个物种涉及 15 条 iNatSounds 录音，14 条 CC BY-NC 4.0，另有普通翠鸟的一条 CC BY 4.0。具体历史标注 URL 随每条记录保留。iNatSounds 官方 2024 README 的使用条款已通过 GitHub 的公开内容接口复查，要求非商业研究与教育用途及限制录音再分发。本机试听不写入生产可分发目录。 [逐条归属和文件路径](LICENSE_MANIFEST.json) · [发布者条款](https://github.com/visipedia/inat_sounds/blob/main/2024/README.md#terms-of-use)

为分辨校准表的作用，另用同一张生产校准表重放既有的 Birdscape 珠颈斑鸠参数。自拟合的最差类型中位偏差变成 5.92%，独立频谱覆盖仍为 0.953，包络变成 0.871。相同校准下，生产模型保持较小的音高偏差，自拟合仍有较高频谱覆盖，包络排序改变。此项仅重放已有参数，保持同样留出素材和测量标准。 [同校准表复测](../../artifacts/audio-expansion-pilot/route-a/own-dove-matched-holdout.ndjson)

另试查云雀的 XC123169、XC123170、XC158166 和大斑啄木鸟的 XC148528、XC72629、XC98172 六个普通公开页面。结果为页面不可取、缓存缺失或访问拒绝，未得到可核验的来源字段。其记录继续标为缺失，没有尝试绕开站点限制。
