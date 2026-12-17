# Bandori Master 与 Asset 统一契约

English version: [bandori-master-asset-contract.md](bandori-master-asset-contract.md).

本文统一说明 HHWX 对外提供的 Events、Cards、Costumes、Degrees、Stamps、Music 数据契约。各数据集的业务字段可以不同，但传输格式、四服槽位、发布方式和资源查找规则应当遵循同一套约定。领域名称统一使用 `degree`；“称号/title”只作为 UI 文案。

## 共通规则

- 公开 Master 列表 API 成功响应为 `{ "success": true, "data": { id: record } }`，详情 API 的 `data` 直接放记录；错误响应为 `{ "success": false, "error": { "code", "message" } }` 并使用非 2xx 状态码。
- 服务器数组固定为 `jp`、`en`、`tw`、`cn` 四槽。API 与 index 的具名服务器 map 使用这些名称；数字 `0`、`1`、`2`、`3` 只用于 Cards 和 Costumes 的 `server` 查询参数及用户/档案设置。
- 缺失的服务器字符串使用 `""`；Degree 数字槽缺失时使用 `0`；业务上允许“未知”的标量（例如 Stamp `characterId`）使用 `null`；缺失的可选结构直接省略。
- Master API 只承载游戏语义数据；公开 asset discovery index 只承载构造 CDN URL 所需的内容 hash，独立的 Music meta root 承载派生计分系数和精确的配对 index 身份。API 不公开 pointer、pack key、generation、来源 hash 或私有对象路径。
- 可变 API 与 index 使用 snapshot 缓存；所有被 index 引用的媒体对象（包括 Music 媒体和谱面 JSON）都以 SHA-256 命名并使用一年 immutable 缓存。读取失败时关闭，不回退 Bestdori 或旧公开 artifact。
- 未支持的查询参数统一返回 `400 BANDORI_MASTER_QUERY_INVALID`，不重定向，也不静默忽略。

## 数据集矩阵

| 数据集 | Master API | 详情 API | 公开 asset index | 主要关联键 | 服务器结构 | 缓存档位 |
| --- | --- | --- | --- | --- | --- | --- |
| Events | `/api/bandori/master/events` | `/api/bandori/master/events/{eventId}` | `/bandori/events/index.json` | 数字 event ID | Master 四槽字段及本地 `stampRewardId`；标量 `stampCharacterId`；banner/team image 四槽 | fast-mutable API；snapshot index |
| Cards | `/api/bandori/master/cards` | `/api/bandori/master/cards/{cardId}` | `/bandori/cards/index.json` | `resourceSetName` | 四槽文本和显式 `serverExtensions`；图片按内容 hash 跨服共享 | snapshot API 与 index |
| Stories | `/api/bandori/master/stories/{category}` | 按入口从索引取脚本 | `/bandori/stories/index.json` | 本类 ID 或分话组合键 | 四槽文案和存在性，脚本分服选择 | 八类目录与 schema 1 索引 |
| Costumes | `/api/bandori/master/costumes` | `/api/bandori/master/costumes/{costumeId}` | `/bandori/costumes/index.json`; `/bandori/costumes/livesd/index.json` | `assetBundleName`; 各记录自己的 `sdResourceName` | 四字符串槽及显式存在性；详情可覆盖 `cards` | snapshot API 与 schema 1 index |
| Degrees | `/api/bandori/master/degrees` | 无 | `/bandori/degrees/index.json` | 元数据使用数字 degree ID；资源使用派生资源名 | 八个固定四槽 Master 字段及可选四槽 `serverExtensions`，缺服 `null`、有服无扩展 `{}`、仅 CN 可含 `degreeEffect`；独立选择 base、rank、icon 与 effect 资源 | snapshot API 与 schema 2 index |
| Stamps | `/api/bandori/master/stamps` | 无 | `/bandori/stamps/index.json` | 数字 stamp ID | 四槽 `imageName`、`characterId`、图片、语音与 Changed variant | snapshot API 与 index |
| Music | `/api/bandori/master/music` | `/api/bandori/master/music/{musicId}` | `/bandori/music/index.json` | 数字 music ID | 歌名 `musicTitle` 与读音 `ruby` 等四槽服务器元数据，以及共享的谱面和音频派生字段，难度键为 `0` 到 `4` | snapshot API 与 index |
| Music 计分 meta | `/api/bandori/master/music/meta` | 无 | `/bandori/music/meta.json` | music ID、难度、技能时长 | 无服务器槽；每个难度为 `{total: [普通, FEVER], covered: {时长: [普通, FEVER]}}` | snapshot API 与 index |

Cards 与 Music 列表都采用一次下载、整个 SPA 会话复用的完整 map；Cards 与 Costumes 的列表/详情均支持可选的 `server=0|1|2|3` 物化查询。Event 的 `cnSchedule` 保持为可选 overlay，因为它可能独立于 immutable event snapshot 变化。Music 的 `difficulty`、`notes` 与 `bpm` 键表示谱面难度，而不是服务器槽位。Music 计分 meta 是供前端实时计算分数与排名使用的独立最小数据集，不含歌曲展示字段、预计算分数、排名或内部发布元数据。

活动、歌曲和卡牌均支持按 ID 查询单条详情。概览已包含所需字段时，站内组件复用共享列表，避免逐条请求详情。需要额外字段时，按 ID 请求相应详情并复用请求缓存。

以卡牌为例，主页头像、封面和收藏卡墙直接按 ID 查找共享概览。概览中的 `stat.episodes` 提供属性加成。查看某张卡的剧情标题和脚本标识时，读取单卡详情中的 `episodes.entries`。部分动画条目的 `scenarioId` 为空。服务端校验仍可直接从快照读取单条记录。

活动的 `stampRewardId` 按日服、国际服、台服、国服的顺序保存各服自己的表情 ID。没有奖励的服务器保留 `null`，历史来源中的十进制字符串 ID 会转为整数。每个有奖励的服务器都必须能从 Stamps API 对应槽位找到图片和角色。不同服务器可以发放不同的表情或角色。活动的 `stampCharacterId` 按上述顺序取第一个有奖励的服务器所发的角色，四服都无奖励时为 `null`。

表情图片、动画和变体规则按服保留。普通表情的 `voiceName` 相同，或变体的 `changeSoundBundleName` 和 `changeSoundName` 都相同时，多个服务器可以共用同一份语音文件。消费端只读取对应服务器已发布的引用。

新音乐摘要按原顺序复制同一首歌详情里的四个 `ruby` 读音槽，包括缺少读音的槽位。先部署兼容旧摘要的 Web 读取器，再由 Bandori 后端刷新私有音乐快照。发布前，将 `BANDORI_MUSIC_API_CANDIDATE_STORE_ROOT` 指向待发布的本地目录，运行 `node --import tsx scripts/test-bandori-music-api-reader.mjs`，逐首核对摘要与详情的读音。发布后，公开接口审计会检查每首歌的读音槽类型，并对照抽查歌曲的摘要和详情。

Degree Master 记录按 degree ID 组织，且恰好包含八个四槽字段：字符串字段 `degreeType`、`iconImageName`、`baseImageName`、`rank`、`degreeName`、`description`，以及非负整数字段 `seq`、`characterId`。`rank` 保持字符串类型。公开资源 index 按资源名组织：base 使用 `baseImageName`；rank 使用 `rank_none` 或 `{degreeType}_{rank}`；icon 使用 `icon_none` 或 `{iconImageName}_{rank}`。这样多个 degree ID 或多个角色共享媒体时不会重复记录 hash。资源类型由名称在所有服务器固定：`ani_degree*` 资源只能包含 `animations: { server: { manifest, atlas } }`，其他资源只能包含 `images: [jp, en, tw, cn]`。即使静态和动态形式出现在不同服务器也会被拒绝，同时不允许跨服回退。浏览器 catalog resolver 返回这些资源名和 `{key, sha256}` descriptor；只有实际读取图片、manifest 或 atlas 时才构造 URL。

Degree 动画 manifest 固定使用 `hhwx-bandori-degree-animation-v1`，显式包含 `frameRate: 30`、`loop: true`、图集尺寸，以及使用左上角坐标的有序 `{ name, rect }` 帧。帧名必须零填充、按字典序排列且连续。Stamp 动画使用独立的精简 `hhwx-bandori-stamp-animation-v1` 合约，显式包含正数 `frameRate`、图集尺寸和有序 `{ name, cssRect }` 帧；不再使用 12 FPS 或 `unityRect` fallback。Bundle 来源只属于诊断元数据，不进入不可变播放 manifest。新写入的 Stamp 根描述符只包含 `manifest` 与 `atlas`；Web reader 仅为旧根描述符兼容而校验并丢弃可选的 `frameRate`、`frameCount`。

## 剧情目录和逐句语音

`GET /api/bandori/master/stories/{category}` 按类别返回 ID 到记录的映射，不接受查询参数。主线 `main`、乐队 `bands`、区域行为 `actions`、演出后对话 `afterLive` 直接用本类 ID。乐队章节 `chapters` 和区域 `areas` 只提供分组信息。活动 `events` 包含按 `seq` 排序的 `stories`，卡牌 `cards` 包含按 `episodeId` 排序的 `episodes`。活动可能没有分话，动画条目可能没有脚本。卡牌、活动和歌曲详情接口继续可用。

文案与时间为四字符串槽。记录或子话上的 `serverExtensions` 省略时四服共有，存在时各槽为缺失的 `null`、存在的 `{}` 或本服差异字段。访问某服前先检查存在性，再合并该槽字段。

在 CDN 读取 `/bandori/stories/index.json`，取 `stories[category][key][serverSlot]`。活动键为 `eventId/seq`，卡牌键为 `situationId/episodeId`，另外四类使用本类 ID。日服活动 332 的序章使用 `stories.events["332/0"][0]`。空槽或缺键表示没有可用脚本。

脚本路径为 `/bandori/stories/scripts/{sha256}.json`，含 `schemaVersion: 1`、`scenario` 和 `voices`。按 `scenario.snippets` 读取演出顺序，保留对白、动作、表情和资源引用。超出安全整数范围的 Unity 标识为字符串。用 `scenario.talkData[].voices[].voiceId` 精确查找 `voices[voiceId]`，有哈希时读取 `/bandori/stories/voices/{sha256}.mp3`。允许无声对白和一条对白引用多个音轨。索引不承诺独立的背景、模型或特效文件。

脚本按所选服务器读取。同一剧情资源中相同语音 ID 的录音按日服、国际服、台服、国服顺序共享。只有首选来源缺少的语音才会从同样引用它的其他来源补充。没有映射的 ID 表示暂无已发布的音频。不能仅凭语音 ID 跨剧情查找录音。

## Costumes API 与资源

`GET /api/bandori/master/costumes` 返回 `{success:true,data:{id:summary}}`；
`GET /api/bandori/master/costumes/{costumeId}` 返回 `{success:true,data:record}`。
两者均接受一个可选 `server=0|1|2|3`；重复、未知参数或非法服务器返回 400。
未知 ID 或该服不存在的详情返回 404。成功沿用 snapshot 缓存策略，错误使用 `no-store`。

列表字段为 `characterId`、`assetBundleName`、`description`、`publishedAt`；
详情增加 `sdResourceName` 和排序去重的 `cards`。两个文本字段始终是 JP/EN/TW/CN
四个字符串，缺失填 `""`。未指定 `server` 时，`serverExtensions` 用四槽记录存在性：
`null` 为不存在，`{}` 为存在；详情只允许覆盖 `cards`。指定 `server` 后过滤不存在的记录，
物化扩展并移除 `serverExtensions`。三种身份字段 `characterId`、`assetBundleName`、
`sdResourceName` 的跨服差异阻止发布。v1 不含 `howToGet`，API 不暴露媒体 hash 或私有存储描述。

canonical `cards` 按 Cards API 相同的 JP/EN/TW/CN 优先级确定每张卡的服装后反向聚合；
地区覆盖保留本地卡牌 ID。它既不是首个存在服务器的服装卡牌列表，也不是地区 ID 并集。
手动 seed 的私有 EN 基线仅在官方 EN 服装缺失且官方 JP 身份已核实时补回历史 `description`。
官方已有字段和当前服务器存在性保持权威。正常构建及请求不访问 Bestdori；完整缓存对照
排除 `howToGet`/KR 并规范化四槽文本后，要求业务字段差异为零。

列表和详情读取同一个私有完整 pack。上限为压缩 4 MiB、解压 16 MiB、10,000 条记录，
同时核对压缩和语义 SHA-256。本地开发可用 `BANDORI_COSTUMES_API_LOCAL_STORE_ROOT`；
生产模式要求签名读取私有 R2，不接受本地文件覆盖。

资源统一使用 `bandori/costumes/`：schema 1 的 `index.json` 以 `assetBundleName`
映射 `images`、`live2d` 四字符串 hash 槽；`livesd/index.json` 以 `sdResourceName`
映射四字符串 `images` 槽。空槽不允许跨服补位。缩略图位于 `images/{sha256}.png`，
SD 位于 `livesd/images/{sha256}.png`，保留完整透明原图。Cards 与 Costumes 各自
使用自己的 `sdResourceName`；抓取库存为两个来源表声明的并集，不从 ID 推导。
Costume 声明的 SD 必须完整；仅由 Cards 声明且官方 AssetBundleInfo 未收录的
名称记录为不可用并跳过提取，不伪造 hash 或替换图片。目录请求、下载及解包失败
仍须阻止发布。

同一 `assetBundleName` 按日服、国际服、台服、国服顺序选择首个已上架的服务器，
所有已上架的槽位共用该服的缩略图和整套 Live2D manifest，未上架的槽位保持为空。
可用动作和表情可能与本服游戏客户端不同。静态 SD 按各自的 `sdResourceName`
在有资源的登记服中按相同顺序独立选源。只有卡牌声明且本服缺包时，保留原槽位。
消费端始终读取所选服务器的槽位。

Live2D 使用 `live2d/{kind}/{sha256}.{ext}`：kind 包括 `manifests`、`models`、
`textures`、`motions`、`expressions`、`physics`、`transitions`。
扩展名除 model `.moc`、texture `.png`、motion `.mtn` 外均为 JSON。
schema 1 manifest 声明 `format: "cubism2-moc"`、模型 hash、有序纹理 hash、
可选 physics/transition hash（缺失为 `""`）、命名动作和表情 hash，以及
`paramGeneralA`/`paramLoop` 配置。名称及顺序来自官方 `buildData`，包括重复纹理槽位；
旧式无扩展名纹理/transition 引用在声明的 bundle 中补为 `.png`/`.asset`。
同 basename 的 Live2D 纹理遵循已核实的 Unity 原生查找规则，选择完整 container
路径按字节字典序排列的第一项；其他引用仍要求唯一解析。
hash 对应最终发布字节，独立于游戏 bundle ID。
先发布依赖、再 manifest，最后分别提交两个 index，不保证两根跨对象原子切换。
该资源合同不定义浏览器播放行为。

## 固定 JSON 顺序

公开 index 使用确定性序列化，便于 hash 稳定和人工检查：

- 根字段为 `schemaVersion`、`updatedAt`，然后是数据集 map；
- Cards 先排列标准 resource name，再排列 `bili_` 名称；
- Costumes/SD 资源按资源名排序，资源字段先 `images` 后 `live2d`；
- Degrees 先排列普通资源名，再排列 `ani_degree` 名称；单个资源先写 `images`，再写 `animations`；
- Stamps 根字段为 `schemaVersion`、`updatedAt`、`stamps`、`changedStampGroups`；
- Music 单曲字段为 `files`、`notes`、`bpm`、`length`；文件字段依次为 `jacket`、`thumb`、可选 `additionalJackets`（按 master 顺序存放其余封面，每项含 `name`、`jacket` 和 `thumb`）、可选 `audio`、`charts`；
- Music 计分 meta 根字段为 `schemaVersion`、`updatedAt`、`musicIndexSha256`、`durations`、`songs`；服务端校验其绑定的精确 Music index bytes，API 只投影 `durations` 与 `songs`；
- 具名服务器 map 固定按 `jp`、`en`、`tw`、`cn`；
- 数字 ID 按数值升序。

字段顺序不是应用身份，但如果 mutable index 的规范字节发生变化，即使解析后的语义相同，builder 也会重写该 index。

## Changed Stamp 关联

Changed Stamp 的语义与媒体刻意分开：

- 私有 Master snapshot 把 variant 发布为有序的 `{ imageName, soundName }`；
- 公开 index 把对应媒体发布为有序的 `{ image?, audio? }`；
- 两个 builder 都在发布前按 `(imageName, soundName)` 排列每个服务器槽内的 variant；
- 浏览器按 stamp ID、服务器槽和数组下标关联；若两侧长度不一致，则不展示 Changed 形态。

这种紧凑的位置身份避免在公开 index 中重复规则 ID 或资源名。完整 Changed manifest 仍会被 index 收录，但当前 picker 不依赖它。

## 验证

修改后运行对应单元测试；部署后运行只读线上审计。审计复用生产 schema 2 Music Meta parser，并检查歌曲/难度覆盖，旧 API/index 即使彼此相等也不能通过。reader/root 不兼容迁移发布前必须满足 [Music Meta 切换要求](bandori-asset-cdn-setup.zh-CN.md#music-meta-schema-切换)：

```bash
npm run test:bandori-events
npm run test:bandori-cards
npm run test:bandori-degrees
npm run test:bandori-stamps
npm run test:bandori-music
npm run test:music-player
npm run test:bandori-public-assets
npm run audit:bandori-contracts
```

Music Player 测试会验证 Music 到播放器的适配、可持久化队列与偏好快照、从头重播和循环行为，以及工具栏输入决策。线上审计会验证响应 envelope、固定四槽、Event 与 Stamp 的语义对应、index 字段顺序、API 与 index 覆盖关系、Changed Stamp 位置数组长度、缓存头，以及未知 Master 查询参数必须被拒绝。可通过 `HHWX_BANDORI_API_BASE_URL` 与 `HHWX_BANDORI_ASSET_BASE_URL` 审计其他环境。
