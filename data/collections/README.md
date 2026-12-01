# Birdscape 离线数据包

基础数据包 `base.json` 固定引用 Lyrebird 手工清单。中国常见鸟类、亚洲森林、欧洲森林、夜间鸟类可各自使用独立目录，按地域和声景分别列出声源 ID。同一声学物种只由一个包提供，可列入多个场景。

1. 创建 `data/collections/<pack-id>/manifest.json`。根字段包括 `schema: 1`、`parameterFormat: "lyrebird-inventory-v1"`、`version`（三段数字）、`id`、`status: "released"`、`source`、`attribution`、`license`、`species`、`files` 和 `images`。`species` 的顺序与 `inventory` 一致。
2. `files` 用 `{ "path": "相对路径", "sha256": "小写十六进制哈希" }` 引用 `inventory`（Lyrebird 音节及鸣句）、`names`（`entries` 物种名列表）、`calibration`（按物种 ID 的增益系数）、`exhibits`（双语展签）和 `credits`。`images` 以物种 ID 引用包内图像，支持 WebP、PNG 和 JPEG。可按需添加 `files.forest`，按地域和 `day`／`afternoon`／`valley`／`night` 列出本包的物种 ID。使用与现有区域相同的 key 可加入相同背景鸟群。
3. 展签结构可参照 `data/museum.json`。展签、名称、物种参数使用同一个稳定 ID 和已核实的现代学名。名称附分类来源和版本，展签附双语分布与栖地、图谱作者、原始扫描及许可。多物种图版需要为展出的物种做明确裁切和识别记录。
4. `credits.recordings` 逐条记录 `scientific`、`source`、`recordist`、`rightsHolder`、`sha256` 和 SPDX 形式的 `license`，另附原始文件地址、录音日期或编号、叫型、使用区间和处理说明。`credits.quality` 每个物种记录 `approved` 与包内审核报告 `evidence: {path, sha256}`。审核报告需包含独立录音对照、实际 Worklet 信号、频谱和音高结果，以及听审结果。尚待听审的项目应记录状态。试听录音按原件与衍生版本各自署名。声学清单、图谱和应用代码按各自许可处理。
5. 运行 `pnpm verify:collections`、`pnpm build`。构建前校验包内资源及哈希、重复物种、音节格式和归属，再生成 `data/catalog.generated.json` 与 `static/collection-assets/`。应用按本地协议加载展陈。测试及试制文件继续留在 `data/pilots/` 与 `artifacts/`。

安装或移除数据包都通过本地重新构建完成。验证器可检查文件和引用的一致性，声学质量、分类关系及许可兼容性由数据审核决定。

## 固定上游生产分片包

使用 `sourceKind: "lyrebird-production"`。每个包包含一种物种，另提供 `files.originalShard`、`files.provenance` 和 `files.syrinxCalibration`。记录保留 `metadataSha256` 与 `originalSourceVerified`。归档元数据的哈希作为归属证据，原件未取得时不要记录原件哈希。原分片与运行库存以及每个音节的录音成员数均需吻合。生产分片的 `level` 上限 `1.35` 来自固定上游的拟合网格，基础库仍用原上限。生产参数使用固定校准表，在已有音频层内独立路由。

`private-preview` 包生成于 `artifacts/v032/private-packs/`。正式目录拒绝这种状态，只有单独构建才可加载。审核记录里的私人试听权限与公开分发资格分别检查。正式纳入还要求 `quality.approved`、逐条原始录音链接、审核人、日期和带哈希的公开许可审查证据。 [生成、验证及预览命令](../../BIRD_DATA_PIPELINE.md)

V0.3.3 的 Experimental 使用已有 `private-preview` 格式，仅支持隔离构建。个人非商业屏保使用的 Personal 包采用 `status: "personal"`，放在 `$BIRDSCAPE_DATA_OUTPUT/personal-packs/<pack-id>/`。包内 `credits.rights[物种ID]` 用 `personalUse: "approved"`、`reviewedBy`、`reviewedAt` 和 `evidence` 记录适用的使用依据。`credits.quality[物种ID]` 需包含 `personalApproved: true`、`evidence` 和 `hearing`。后者记录 `sameCall: true`、`result: "accepted"`、`reviewedBy`、`reviewedAt` 和 `evidence`。证据均是包内文件路径与 SHA-256。用 `node scripts/bird-data/stage.mjs --personal` 从当前已审核的资源构建隔离的本机应用。默认 `pnpm build` 只读 Distribution。

V0.3.4 的精选包使用 `sourceKind: "birdscape-curated"`。它另含 `fitInventory`、`fitTyping`、校准表、来源和实测鸣句依据。校验器核对原拟合的每个参数、聚类成员及鸣句节奏的来源，精选配方省略旧汇总语法。个人准入使用 `quality[物种ID].product`，其中 `standard: "birdscape-personal-v1"`、`continuous: true` 和 `hearing` 共同记录产品听审。听感仍须达到「自然」或「可以接受」，并携带审核人、日期及证据。若个人目录没有合格包，隔离构建提供空馆藏提示。 [产品标准和实际包](../../PERSONAL_MUSEUM.md)
