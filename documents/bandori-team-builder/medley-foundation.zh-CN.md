# Bandori 组曲组队计算器：规则与计分

English version: [medley-foundation.md](medley-foundation.md)

单曲复用这里的基础，另加加权站位与活动规则，见[单曲组队计算器](single-song-algorithm.zh-CN.md)。下文三曲组曲规则保持不变。

## 1. 用途

组曲组队计算器为三首顺序固定的歌曲分别选择一支五人队伍。三队共用一套区域道具，同一物理卡不能跨队复用，每队还必须包含五个不同角色。优化目标是三支队伍平均歌曲分数之和。

问题不只是找到一个高分方案。搜索成功时，还必须证明不存在分数更高的合法分配。[组曲精确搜索](medley-search.zh-CN.md)说明这个证明如何成立；本文则定义证明不得改变的合法输入和计分规则。

计算器采用 HHWX 明确记录、与 Bestdori 兼容的期望分模型，而不是逐帧模拟原生游戏客户端。第 8 节列出已知差异，避免把“兼容”误解为“完全相同”。

## 2. 用户输入与结果

用户选择：

- 一份 HHWX 游戏档案；
- 可选的临时卡牌；
- 严格按照预定顺序排列的三首歌曲及难度；
- 一个组曲活动、PERFECT 率，以及卡牌排除或持有卡参数覆盖设置。当前页面只有选中组曲类型活动时才进入组曲模式；底层固定队契约仍允许 `eventBonus = null`，供独立计分测试使用；
- 搜索时间限制。当前浏览器界面接受 1 至 3,600 秒。

浏览器适配器读取档案中的持有卡、卡牌成长状态、区域道具和角色加成，再取得所需的 Bandori 卡牌、角色、技能、区域道具、歌曲、活动和谱面记录。规范化从这些原始记录开始，不接受调用方预先计算的卡牌综合力或队伍总值。

前端**不提供**三支队伍、队长或最终道具配置；这些都是搜索输出。

每个返回候选都会给出三队共用的区域道具，并对每个歌曲槽列出五张卡、队长、算出的队伍综合力和分数细节，同时给出组曲合计。正式目标是平均分总和最高的方案。

搜索期间，引擎还会保留自然遇到且已经完整计分的至多十个不同方案。搜索停止后，再为这些方案补算最低分、平均分、最高分和最佳顺序信息。这是为了支持结果展示，并不表示这十个方案是经过证明的全局前十名。

补算会保留平均分搜索已经选定的队长，只枚举前五个技能窗口的 120 种顺序。在这些保留候选内部，界面还可能单独展示补算最高分最大的方案，但只有它的最高分严格高于平均分冠军的最高分时才会单列。这个结果只是保留集合内部的比较，不是对全局最高分队伍的搜索或证明。

例如，引擎已经完整算出 9,000,000、9,100,000 和 9,050,000 分的三个方案，它们都可能被保留。之后某个上界证明一整条尚未展开的分支不可能超过 9,100,000，于是该分支不会再被进入，也不会额外产生候选。9,100,000 分的冠军仍可能被证明为精确最优解，但第二至第十名并没有因此得到全局名次证明。

### 精确与未完成结果

- `exact` 表示每个合法分配都已经计算，或者被安全上界排除。如果精确结果中的 `best` 为空，表示穷尽搜索证明没有合法组曲。
- `incomplete` 表示搜索已经开始，但超时、取消、搜索存储不足、算术或计数／索引错误、计分器不一致、搜索内部发现的数据矛盾，或其他受控内部错误中断了证明。`bestSoFar` 和保留候选仍可作为诊断结果，但不能称为最优解。页面上的「停止」会终止本次计算的 Worker，并保留界面已收到的候选队伍。手动停止的候选尚未证明最优。
- 档案解码、来源规范化和规范输入解码发生在搜索前，结果补算发生在搜索后。这些边界出错时会作为请求错误返回，而不是伪装成 `incomplete` 搜索结果，也不承诺返回保留候选。
- 如果 Worker、进程或页面被直接终止，就无法产生最终结果；这种终止绝不可能被报告为 `exact`。

Worker 在搜索开始十秒后才允许首次发送更好的结果，之后最多每五秒发送一次。间隔内出现的改进会合并；即使没有更新的改进，待发送的最新结果也会在下一次允许发送的进度检查中发出。

`timeToBestScoreMs` 记录最后一次平均分严格提高发生的时间。搜索耗时在结果补算前截止，补算耗时另行记录；结果页用“搜索总耗时减去找到最好分用时”显示后续证明时间。这个差值表示找到最后一次最好结果后，继续搜索或尝试证明所用的时间，不包含随后补算详情的开销。只有结果为 `exact` 时，才能进一步确认这确实是最终冠军分数，且后续时间完成了最优性证明。

## 3. 档案与来源数据

这条输入链只接受 HHWX 自己的档案格式。档案中历史遗留的 `bestdoriProfile` 字段保存 compression-v2 卡牌和区域道具状态，它不是第二种 Bestdori 导入格式。角色加成只读档案顶层的 `characterPotentials` 和 `characterMissionBonuses`。

计算器 Worker 在单曲或组曲搜索前，用计算器明确设置的 `excludedCardIds` 偏好覆盖档案中的排除标记，避免导入的排除状态悄悄移除候选卡。已保存的档案和编解码器仍保留这些标记以维持兼容；底层搜索适配器仍遵守收到的有效输入中的排除标记。

临时卡牌以卡牌主数据 ID 标识。再次选择相同 ID 时会编辑已有临时卡，而不是增加一张重复卡。首次选中时，界面会填入该卡允许的最高可选参数，用户随后可以修改。计算时，临时卡覆盖档案中相同主数据 ID 的卡牌。计算器的排除设置只作用于该档案卡，因此不会排除覆盖它的临时卡。临时卡只属于当前会话输入：既不写入已保存的游戏档案，也不写入本地卡牌偏好；刷新页面或切换档案都会将其清除。

卡牌记录按档案所在游戏服务器解析；如果该服务器没有卡牌槽而 JP 槽存在，则沿用现有的 JP 存在性回退。计分效果和统一加成百分比优先读取档案所在服务器，只有该槽位不存在时才回退 JP，显式零仍然是零；技能时长使用同一服务器回退，但最终必须是正数。区域道具倍率只读取档案所在服务器，并向下寻找不高于持有等级的最近有效等级。

档案压缩损坏、必需主数据缺失、引用错误、不支持的外层字段或 schema／规则版本，都会返回稳定的错误码和字段位置。输入错误不等于“没有合法队伍”。原始主数据可以包含计算器未使用的字段，因为适配器只读取计分契约需要的部分。

### 带版本的边界

整条输入链使用 [`contracts.ts`](../../src/lib/bandori/medley-foundation/contracts.ts) 定义的四种带版本结构。两种 `source` 结构是 TypeScript 适配器输入；对应的规范化 `input` 结构才会进入 Rust：

- `hhwx-medley-search-source-v1` 接受产品搜索使用的完整卡池和原始来源记录；
- `hhwx-medley-search-input-v1` 包含供 Rust 搜索使用的规范卡牌、已解析技能条件、合法持有道具配置和规范谱面；
- `hhwx-medley-foundation-source-v1` 接受三支显式固定队和一套道具，用于小规模固定队验算；
- `hhwx-medley-scoring-input-v1` 是上述验算适配器生成的 Rust 固定队计分输入。

固定队验算入口不是第二个产品搜索接口。它让计分器能够在不同时测试卡池枚举和剪枝的情况下单独接受核对。因为队伍已经显式指定，档案排除标记不会改变固定队分数；只有产品搜索构造候选时才会执行排除。

## 4. 合法组曲与区域道具

合法结果必须同时满足：

1. 歌曲槽 0、1、2 保持用户输入顺序。允许同一歌曲重复出现。
2. 每支队伍恰好包含五个物理卡实例，并对应五个不同角色 ID。
3. 有效搜索输入中标记为排除的卡牌不是合法候选。在计算器中，这个标记仅来自明确设置的排除偏好，不排除覆盖档案卡的临时卡。
4. 同一物理卡实例最多用于一支队伍。同一角色的不同卡实例可以分别用于不同歌曲。
5. 成员索引 2 是队长。队长由引擎选择，不是前端输入。
6. 三支队伍使用引擎选出的同一套区域道具配置。

来源适配器从已持有道具中枚举合法配置：一个乐团道具组、一个属性道具组和一个参数道具。只有档案完全没有某类可用道具时，该类才为空。如果已经有可用参数道具，就不会额外加入“不装备”的选择。全部支持道具均已持有时，共有 `9 个乐团组 * 4 种属性 * 3 种参数道具 = 108` 套配置。国服仅元数据使用的区域道具 ID 59、68、72 不在本计算器契约中。

## 5. 卡牌与队伍参数

每张卡包含演出（`P`）、技巧（`T`）和形象（`V`）三项参数。来源适配器按以下顺序计算：

1. 使用主数据中的一级和最高级参数、Bestdori 稀有度成长曲线以及 JavaScript `Math.round`，还原所选等级的参数。
2. 每项加上 `50 * 稀有度 * 星光等级`。
3. 已特训时加入特训参数，再加入每篇已完成故事的参数。
4. 对每项参数，先将上一步所得参数乘以潜能解放倍率并向下取整；再独立将同一参数乘以“收集任务加成 + 培养任务加成”倍率并向下取整，最后相加得到两项整数加成之和。
5. 把所得角色加成加入卡牌，得到 `characterParameter`。
6. 再以此计算匹配的区域道具和活动贡献。

例如，某项参数为 1,530，潜能解放为 3%，收集与培养任务合计为 9%，则：

```text
角色加成 = floor(1,530 * 0.03) + floor(1,530 * 0.09) = 45 + 137 = 182
角色参数 = 1,530 + 182 = 1,712
```

潜能解放和任务加成分别向下取整；收集与培养任务倍率先合计，再进行任务加成的取整。即使 P/T/V 三项恰好相同，也不会切换到另一种规则。

当前计分规则版本为 `hhwx-medley-bestdori-v5`。它保留 `v4` 引入的参数分别取整，并修正效果字段经过排序后的连续 PERFECT 技能解析。原 `v3` 在取整前合并潜能与任务倍率，可能高估卡牌参数及后续区域道具／活动加成。旧规范输入需要从原始档案和主数据重新生成；仅改版本标签不能修正预先计算的值。存档格式保持不变。TypeScript 转换器与重新生成的 WASM 包需一同部署，确保两者的规则版本一致。

活动贡献对每张卡的每项参数分别计算。适配器按来源顺序，从活动的属性、角色、指定卡牌（`situationId`，即卡牌主数据 ID）、以及“稀有度 + 星光等级”列表中各取第一项匹配百分比，再把四项倍率相加。只有匹配到的属性百分比和角色百分比都大于零时，才继续加入活动统一的 `parameterPercent`，以及演出／技巧／形象各自的房间倍率。最终倍率乘以卡牌的 `characterParameter`；这部分贡献不单独取整。

完整队伍的综合力为：

```text
deckTotalParameter = 卡牌角色参数之和
                   + 匹配的区域道具贡献
                   + 匹配的活动贡献
```

区域道具和活动贡献保留 JavaScript 数值运算顺序，在加入总和前不分别取整。

## 6. 技能与谱面规范化

全队统一加成值可能取决于五名成员，因此技能要在完整队伍确定后解析。只有一项已识别计分效果时，它就是主要效果。若同时有 `score_continued_note_judge` 和普通 `score`，则无论序列化字段顺序如何，持续 PERFECT 都是主要效果，`score` 是降档效果。若同时有 `score_over_life` 和 `score_under_life`，现有无生命状态模型固定选择 `score_over_life`。其他计分效果组合与未知的 `score*` 效果直接报错。每项已识别效果都必须有可解析、非负的服务器数值；显式零仍然有效。合法的统一加成值在乐团或属性条件与完整队伍匹配时，只覆盖主要效果的百分比。规范行为包括：

- `neutral`；
- 普通 `score`；
- `score_on_perfect`；
- `perfect_only`；
- 同时保存正常与降档倍率的 `continued_perfect`；
- `great_or_worse_half`。

普通计分技能还可以带 `isRateUpWithPerfect`；每个 PERFECT 的增量和上限由计分规则固定，不由调用方输入。模型没有生命输入和生命状态；含生命名称的计分效果作为普通计分效果使用，不检查生命阈值。

谱面规范化保留：

- Single 和 Directional 音符；
- Long 音符的两个端点；
- Slide 音符的两个端点，以及所有没有 `hidden` 属性的中间节点；中间节点只要带有该属性就会被排除，即使值是 `false`。

其他实体（包括 System）不计分。只要存在 `skill` 属性就表示技能触发，即使其值是 `false`。每首歌必须恰好有六次触发。

已识别的计分实体会先校验再转换：每个保留节点必须是对象，且 `beat` 为有限数值；Long 和 Slide 必须提供至少含两个端点的数组；每条 BPM 的 `beat` 必须有限，`bpm` 必须有限且大于零。允许有限数字和非空数字字符串，拒绝缺失值、空白字符串、`null`、布尔值及非有限值。Long 内部数据、带 `hidden` 的 Slide 中间节点，以及未知／非计分实体仍会忽略；这里不对未使用字段实施完整谱面 schema 校验。

必需数据损坏时返回 `INVALID_CHART`，并保留原始来源路径，例如 `sourceInput.songs[0].chart[7].beat` 或 `chart[8].connections[1].beat`。固定队评估与组队搜索共用这一转换器。即使六个合法触发仍然存在，损坏的普通音符或 BPM 也必须在计分／搜索前拒绝；静默删除它会让程序证明另一张谱面的最优解。此校验不改变合法规范谱面的输出。

音符按拍数排序；同拍时，触发音符排在其他音符之前。时间从最近的前一个 BPM 变化点计算：

```text
音符时间 = BPM 点时间 + (音符拍数 - BPM 点拍数) * (60 / BPM)
```

每颗计分音符所在拍或之前必须已有有效 BPM 变化点。缺少前置 BPM 属于非法谱面数据，规范化器不会臆造默认 BPM，也不会把前置音符一律放在零秒。

这种锚定计算可以避免逐音符累计误差影响技能窗口终点。

## 7. 分数计算

设 `p` 为 0 至 1 的 PERFECT 概率。HHWX 把所有非 PERFECT 判定视为 GREAT，不模拟 GOOD、BAD、MISS 或断 combo。

### 基础音符分

谱面有 `noteCount` 个计分音符，歌曲主数据等级为 `level` 时：

```text
判定倍率 = 1.1 * p + 0.8 * (1 - p)
谱面系数 = (3 + 0.03 * (level - 5)) / noteCount
base = deckTotalParameter * 谱面系数
基础音符分 = floor((base * combo 倍率) * 判定倍率)
```

Combo 在三首歌曲间连续：

```text
combo <= 20    : 1.00
combo <= 50    : 1.01
combo <= 100   : 1.02
combo <= 300   : 1.01 + floor((combo - 1) / 50)  * 0.01
combo <= 3000  : 1.04 + floor((combo - 1) / 100) * 0.01
其他           : 1.34
```

### 技能倍率

普通 `C`% 加分使用倍率 `1 + C / 100`。对 `isRateUpWithPerfect`，技能覆盖的音符序号 `n` 从一开始，并包含当前音符：

```text
C(n) = C + 0.5 * min(n, 100) * p
```

持续 PERFECT 技能的正常倍率为 `active`、降档倍率为 `fallback` 时，使用：

```text
fallback + p^n * (active - fallback)
```

区分 PERFECT 和 GREAT 的技能使用：

```text
(1.1 * PERFECT倍率 * p + 0.8 * GREAT倍率 * (1 - p)) / 判定倍率
```

`score_on_perfect` 的 GREAT 倍率为 1，`perfect_only` 为 0，`great_or_worse_half` 为 0.5。两个倍率相同时直接使用该共同倍率。

每个受技能覆盖的音符再进行第二次取整：

```text
技能音符分 = floor(基础音符分 * 技能倍率)
窗口增分 = 技能音符分 - 基础音符分
```

技能窗口从规范排序中触发音符的下一个音符开始，因此排在触发音符之后、但时间相同的音符也能获得加成。终点包含在窗口内：

```text
音符时间 <= 触发时间 + 技能时长
```

这里不加 epsilon。技能窗口重叠时，每个窗口分别计算并取整自身增分，最后再把增分相加；不会先合并倍率再取整。

### 技能顺序期望与队长

前五次触发等概率使用五个技能的全部 `5! = 120` 种排列；第六次触发再次使用队长技能。因此，每位成员都会在前五个窗口中的每一个位置出现 `4! = 24` 次。

设：

- `B` 为不含技能增分的歌曲整数基础分；
- `E[w][m]` 为成员 `m` 进入窗口 `w` 时产生的整数增分；
- `leader` 为在窗口 5 再次触发的队长。

120 种顺序的平均值可以精确化简为：

```text
歌曲分数 = floor(
  (5 * (B + E[5][leader]) + sum(E[w][m], w=0..4, m=0..4)) / 5
)
```

因此，生产计分不需要为每个候选真的枚举 120 种顺序。分子先使用有符号 `i128` 精确累加，只转换一次 binary64，除以五后立即向下取整。每首歌独立结算，组曲总分再按 `(歌曲0 + 歌曲1) + 歌曲2` 相加。

对一个完整五卡集合，计分器会计算五种队长选择。歌曲最高分相同时，保留物理实例 ID 最小的队长。

### 组曲技能发动机制的后续方向

组曲后续有两项技能发动规则待按组曲演出核实。卡牌站位是否影响各发动顺序的概率？若触发时已有技能生效，下一次发动是否要等到上一技能结束 0.75 秒后？前者影响期望分，后者影响哪些音符获得加成。当前计算器采用上文的 120 种等概率顺序和固定触发窗口。若组曲证据支持其中一项改动，调整范围限于对应的技能发动规则，仍保留组曲的中央队长第六次发动、跨曲连击、逐曲取整和三曲活动 Pt 公式。[单曲与组曲现行规则对照](single-song-algorithm.zh-CN.md#单曲组曲对齐审计)

### 只用于显示的组曲活动Pt

最大化模式的目标为「分数/活动Pt」。选中组曲后再切换到分数和活动Pt可分别选择的活动，目标会选中活动Pt。组曲的进度和结果以活动Pt展示主数值，结果明细列出三曲平均分总和。固定火耗时，平均分总和越高，活动Pt越高或持平，因此搜索仍按平均分总和排序。完整三曲的结算加分固定为 100：

```text
活动Pt = (floor(平均分总和 / 18,500) + 100) * Live Boost 倍率
```

界面显示 0/3/6/9 总火，对应倍率 3/15/30/45，默认选择 9 火。例如平均分总和为 9,250,000，则 `floor(9,250,000 / 18,500) = 500`；9 火显示 `(500 + 100) * 45 = 27,000` 活动Pt。

## 8. 兼容依据与明确差异

计分公式和谱面时间转换已对照固定的 [Bestdori 主程序包](https://bestdori.com/js/app.d390adb1.js) 模块 `c0f0`（SHA-256 `ac84605d7889e53c0144ab7c41e379c174b94b8dc31edae07f3483b8a0610778`）以及 [ToolTeamBuilder 包](https://bestdori.com/js/ToolTeamBuilder.6367a448.js)（SHA-256 `060930307c802accbd754ac2a6b87eb6294e66cb44646e4cfdff9784670e659b`），复核日期为 2026-08-31。这条路径是平均判定倍率、音符两次取整、持续技能、逐 PERFECT 增长和 BPM 锚定时间的依据。

2026-09-14 重新获取线上程序包，哈希与上述记录一致。`ToolTeamBuilder` 先设置 `entry.bp = Math.floor(sum(card.power))`，搜索估分使用这个整数，详细计分也把它传给 `c0f0` 的导出 `e`（`ct`）。导出的计分函数本身接受带小数的综合力，并在乘法后对音符分数取整，但产品调用方提供的是已向下取整的全队综合力。直接给该导出函数传入小数，不能代表工具完整输入链的实际行为。

Bestdori 的上述路径是单曲计算器。HHWX 为满足组曲产品规则，在以下位置采用不同处理：

- 音符计分前保留综合力的小数部分；Bestdori 单曲组队工具的调用方会先对综合力向下取整；
- combo 跨三首歌继续累计；
- 成员索引 2 是队长；
- 重叠技能窗口分别取整增分后相加；
- 每首歌的平均值先取整，再相加三首歌曲；
- 保留来源顺序中首个识别的计分行和显式零；
- 即使固定上游函数不识别 `score_only_perfect`，HHWX 仍把它表示为 GREAT 倍率为零的 `perfect_only`。

对 JP 原生客户端 10.1.3、主数据版本 `20260805110509` 和技能效果 SHA-256 `d98e76c0198a6a714be1d38e4696a044242c8384b905426a311c8c2b0961aebc` 的审计还发现了本计算器模型之外的行为：有偏随机技能顺序抽样、单精度计分、combo 主数据表、生命条件触发，以及逐帧处理技能窗口冲突。组曲不模拟这些行为；迁移后的单曲计算器单独考虑有偏技能顺序。若改变这项边界，需要建立新的计分规则版本和对应参考用例。

### 国服原生综合力显示与计分边界（2026-09-14）

国服 APK 的 manifest 标明包名 `com.bilibili.star.bili`、版本 `9.4.4`、版本号 `105`。本次审计使用其中的 ARM64 IL2CPP 二进制和元数据，通过 Il2CppDumper 6.7.46 解析方法名：

| 文件 | SHA-256 |
| --- | --- |
| APK | `71235d006db432a5dafdd276c76ec82a24a766ea63f3fbebd8a1c5c279e15926` |
| `lib/arm64-v8a/libil2cpp.so` | `1d798715a62f804cfa6696b02a8fc3e060abbb2e04877a50c26fc7ad6c7f2a02` |
| `global-metadata.dat` | `9dc9035e60aab33b06cea09c3f8264e1c62e9ae50b75b89f550448f9d2652ee1` |

旧本地分析目录名为 `cn-9.4.3-arm64`，其中二进制和元数据与上述 APK 条目逐字节一致。审计版本以 manifest 和哈希为准，不能根据目录名推断。下列地址是 ELF 虚拟地址／RVA，不是文件偏移。这些结论描述 APK 内置的原生方法体；入口的 IFix 分派可以调用运行时替换，本次静态审计未取得这些替换内容。

| 边界 | 原生证据 | 取整行为 |
| --- | --- | --- |
| 单队综合力 | `DeckParamDetail.get_TotalParameterIncludeAreaItemAndEventBuff`，`0x339cc78` | 读取 `float` 类型的原始、区域道具、活动总量，以 `fadd s` 先加原始值与道具值，再加活动值，没有转整数。 |
| 单队显示 | `MedleyEventDifficultySelectPageMusicInfoController.UpdateDeckInfo`，`0x35f9a10` | 在 `0x35f9a8c` 调用上述 getter；`0x35f9aa4` 的 `fcvtzs w9, d0` 截去小数，再调用 `Int32.ToString` 和 `UILabel.set_text`。 |
| 三队总显示 | `MedleyEventCategorySelectController.updateMedleyBandTotalParam`，`0x35f7764`；`AssignmentMedleyController.get_deckTotalParam`，`0x35f4468`；`FreeMedleyController.get_deckTotalParam`，`0x35f4b3c` | 三条路径均选择同一浮点 getter，先调用 `Enumerable.Sum`，再转整数。对应的截断指令分别位于 `0x35f78a4`、`0x35f45a0`、`0x35f4c74`。求和内部没有逐队截断。 |
| 求和精度 | 带 selector 的重载 `0x408344c` 调用 float 重载 `0x563a018` | 每个 float 先转 double（`0x563a1ac`），加入 double 累加器（`0x563a1b0`）；最终总和转回 float（`0x563a22c`），调用方随后才截去小数。 |
| 计分输入 | `ScoreUtility.calcTotalParameter`，`0x33745e4`；`InitBaseScore`，`0x3374c38`；`calculateBaseScore`，`0x3374e4c` | 分别累加 P/T/V 浮点值，再按 `T + (P + V)` 合计。所得 float 直接参与基础分乘除，没有先转为整数。 |

对于有限、非负的原生单队综合力 `p0`、`p1`、`p2`，显示边界可以用 JavaScript 表达为：

```js
// 输入已经是原生 float32 单队综合力，只是以 JS number 保存。
const teamLabels = [p0, p1, p2].map(Math.trunc);
const totalLabel = Math.trunc(Math.fround((p0 + p1) + p2));
```

总显示重新合计浮点综合力，不合计 `teamLabels`。以构造数值 `100.5`、`200.5`、`300.5` 为例，单队显示相加为 `600`，原生总显示为 `601`，而总和四舍五入会得到 `602`。最终转回 float32 也可能跨过整数边界，因此只截断 double 总和不能完整模拟原生显示路径。

组曲确实进入了上述计分路径：`MedleyLiveStartProcessExecutor.executeTransitionInGameProcess`（`0x360999c`）在 `0x3609a70` 调用 `DeckUtility.SetupRhythmGameDeckUserSituation`（`0x34171a4`），传入所选组曲队伍和区域道具。Setup 把 `DeckParamDetail` 的卡牌数组交给 `RhythmGameStartData`。之后 `ScoreUtility.InitBaseScore` 在 `0x3374cc8` 调用 `calcTotalParameter`，在 `0x3374cf8` 把所得 float 交给 `calculateBaseScore`。后者使用单精度指令计算 `(综合力 * 等级倍率 / 音符数) * 3`。显示 getter 与计分器的累加顺序不同，本次审计不声称两者浮点结果逐位相同。

在 HHWX 提交 `a622ca6dd5a6df88d2aa010d465e977927d8abd8`（`hhwx-medley-bestdori-v4`）中，组曲结果页把单队综合力及原始综合力总和交给使用 `Math.round` 的 `formatLocalizedInteger`，与上述显示规则不同。原生证据**不支持**在计分前对单队综合力取整，也不支持把各队取整值相加作为总显示。修正显示时应保留第 5、7 节的浮点计分契约；修改通用整数格式化函数还会影响无关数值。完整还原原生 float32 参数运算属于另一项兼容性变更，不能靠把 HHWX 最终的双精度总量转成 float32 来补回中间运算差异。

### 网页综合力显示规则

[`power-display.ts`](../../src/lib/bandori/power-display.ts) 现在只在展示时把综合力转换为 float32 并截去小数。合计函数先将 float32 贡献值以 JavaScript number 累加，再将结果转为 float32 并截断。这些函数不修改原始值、计分、搜索排序或计分规则版本。它们以 HHWX 算出的综合力复现已确认的数值转换边界，不代表此前所有原生 float32 运算都已还原。

| 页面 | 综合力来源与显示 |
| --- | --- |
| 组曲结果，包括保留方案中的最高分候选 | 单队对其 float32 综合力截断；总值合计浮点队伍贡献，不相加单队的整数显示。 |
| [玩家查询](../bandori-player-search.zh-CN.md) | 主队合计含当前启用道具的浮点单卡综合力，再截断；卡片数字独立截断。两者都不加入活动加成。 |
| 单曲组队计算器 | 迁移后的 Rust 搜索保留综合力小数参与计分，显示值与组曲共用 float32 转换后截断函数。 |
| 单曲支援乐队 | 每张卡的三项属性分别按单精度乘支援倍率并截断。选卡、展示和活动 Pt 换算共用整数支援力。见[单曲计分范围](single-song-algorithm.zh-CN.md#计分范围)。 |
| 卡牌详情、档案卡牌列表／编辑器、临时卡及支援卡缩略图 | 基础单卡综合力已经是角色参数的整数和。共用缩略图使用同一显示函数，并保留不公开／不可用状态；卡牌详情直接显示原有整数。 |

通用 `formatLocalizedInteger` 仍对其他数值四舍五入。综合力使用方先按自身规则转换，再调用它；修改这个全局函数还会影响分数、评级与无关计数。

## 9. 实现与验证

固定队验证路径和卡池搜索路径共用相同的档案、参数、技能与谱面基础规则，随后分别构造不同的规范输入：前者接收已经选好的三支队伍，后者构造有限卡池和区域道具配置搜索空间。

单曲与组曲计算都按顺序对档案卡牌应用满等级／满故事／满特训、按稀有度设置满星光、按稀有度设置满技能。最后一个可选步骤将所有稀有度中仍为 0 的星光等级提升至 1；前面已提升至 4 的卡牌保持 4。该选项默认关闭，读取旧偏好时也按关闭处理，并与其他计算器偏好一起按档案保存。这些步骤仅影响计算副本，不改写已保存的档案，也不影响临时卡牌，包括替代同 ID 档案卡的临时卡牌。

| 阶段 | 主要实现 | 代码实际完成的工作 |
| --- | --- | --- |
| 带版本的契约 | [`contracts.ts`](../../src/lib/bandori/medley-foundation/contracts.ts) 和 [`bandori-medley-model`](../../crates/bandori-medley-model/src/lib.rs) | 定义 TypeScript 来源请求，以及规范化后的 Rust 计分／搜索数据。 |
| HHWX 档案 | [`profile.ts`](../../src/lib/bandori/medley-foundation/profile.ts) 的 `decodeMedleyProfile` | 从 HHWX 档案读取所选游戏服务器、持有卡牌、排除标记、持有区域道具、潜能解放和角色任务加成。 |
| 游戏服务器来源解析 | [`source-masters.ts`](../../src/lib/bandori/medley-foundation/source-masters.ts) 的 `resolveSourceCardMaster`；[`skills.ts`](../../src/lib/bandori/medley-foundation/skills.ts) 的 `regionalNumber`、`readDuration`；[`parameters.ts`](../../src/lib/bandori/medley-foundation/parameters.ts) 的 `calculateProfileAreaItem` | 按本文规则处理卡牌存在性和技能字段的 JP 回退，同时让区域道具等级严格使用档案所在游戏服务器的数据。 |
| 临时卡牌与持有卡覆盖 | [`game-profile-card.ts`](../../src/lib/bandori/cards/game-profile-card.ts) 的 `createMaxGameProfileCard`；[`page.tsx`](../../src/app/%5Blocale%5D/bandori/teambuilder/page.tsx) 的 `selectTemporaryCard`；[`card-preferences.ts`](../../src/app/%5Blocale%5D/bandori/teambuilder/card-preferences.ts) 的 `readCardPreferences`、`writeCardPreferences`；[`team-search-worker.ts`](../../src/app/%5Blocale%5D/bandori/teambuilder/team-search-worker.ts) 的 `applyOwnedCardParameterPreferences`、`runSearchAttempt` | 新选临时卡默认使用最高可选参数，再次选择同 ID 时进入编辑；本地偏好读写都会排除临时卡。持有卡参数和排除设置只作用于未被覆盖的档案卡；同 ID 临时卡替代档案卡，并且不受这两项设置影响。 |
| 卡牌与队伍参数 | [`parameters.ts`](../../src/lib/bandori/medley-foundation/parameters.ts) 的 `calculateProfileCard`、`calculateCardEventParameter`、`calculateFixedTeamParameters`；[`parameters.rs`](../../crates/bandori-medley-search/src/parameters.rs) 的 `calculate_team_parameters` | 两条路径共用卡牌级规则，随后分别在 TypeScript 中结算固定队，或在生产 Rust 计分器中合并搜索卡牌、活动与区域道具数值。 |
| 技能、谱面与仅展示的活动Pt | [`skills.ts`](../../src/lib/bandori/medley-foundation/skills.ts) 的 `resolveBestdoriScoreSkill`；[`chart.ts`](../../src/lib/bandori/medley-foundation/chart.ts) 的 `normalizeBestdoriScoringChart`；[`event-point.ts`](../../src/lib/bandori/medley-foundation/event-point.ts) 的 `calculateMedleyEventPoint` | 解析依赖完整队伍条件的分数技能，把原始谱面转换成计分音符与触发点，并独立换算用于展示的活动Pt。 |
| 固定队输入 | [`evaluation.ts`](../../src/lib/bandori/medley-foundation/evaluation.ts) 的 `buildFixedMedleyEvaluationInput`；[`scoring.rs`](../../crates/bandori-medley-reference/src/scoring.rs) 的 `evaluate_fixed_medley` | 校验调用方给出的三支队伍，执行直接枚举 120 种顺序的参考计分，并生成用于核对公式的追踪数据。 |
| 搜索输入与生产计分 | [`search-source.ts`](../../src/lib/bandori/medley-foundation/search-source.ts) 的 `buildMedleySearchInput`；[`exact_score.rs`](../../crates/bandori-medley-search/src/exact_score.rs) 的 `PreparedSong`；[`candidate.rs`](../../crates/bandori-medley-search/src/candidate.rs) 的 `evaluate_candidate` | 构造每套合法且已拥有的区域道具配置，解析所有可搜索卡牌的技能条件，并用优化后的精确计分器计算完整候选。 |
| 浏览器交付 | [`lib.rs`](../../crates/bandori-medley-wasm/src/lib.rs) 的 `run_medley_search_json`；[`team-search-worker.ts`](../../src/app/%5Blocale%5D/bandori/teambuilder/team-search-worker.ts) 的 `runMedleySearch`；[`hydration.rs`](../../crates/bandori-medley-search/src/hydration.rs) 的 `hydrate_medley_search_solutions` | Worker 在主线程之外启动 Rust。Rust 在搜索期间发送进度，记录搜索结束时间，再补算保留方案并返回；Worker 最后发布最终状态。 |

参考计分器刻意逐音符计算全部 120 种顺序，并返回详细数值轨迹。生产计分使用上面的代数化简，并合并可复用的音符和窗口工作。极小固定样本核对这两条路径，另有搜索测试把精确搜索与完整穷举比较。可运行命令和证据边界见[组曲测试与验证](medley-testing.zh-CN.md)。
