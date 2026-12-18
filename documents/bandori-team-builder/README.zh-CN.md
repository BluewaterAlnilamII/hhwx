# Bandori 组队计算器

English version: [README.md](README.md)

HHWX 提供两种 Bandori 组队计算器：

- **单曲组队计算器**为一首歌选择一支五人队伍，可以优化歌曲分数或已支持的活动Pt目标；
- **组曲组队计算器**为三首顺序固定的歌曲分别选择一支五人队伍，三队共用一套区域道具；搜索正常完成时，它会证明所得方案的平均分总和最优。

两个计算器都从 HHWX 游戏档案和 Bandori 主数据／谱面出发，共享组曲规范化、参数和精确区间计分基础，并在同一个 Rust/WASM 包内交付。两种模式都按技能顺序加权并使用排队触发。组曲逐曲结算，在三队物理卡互斥的约束下最大化总分。见[全局最优性证明](medley-search.zh-CN.md#86-全局最优性的-lean-证明)。

精确搜索的保证有明确前提：`exact` 证明在已校验的规范输入和文档规定的计分规则内最优；`incomplete` 只报告截至停止时找到的最好方案（如果有）。这一保证不能独立认证上游数据或尚未建模的游戏机制。

## 阅读顺序

了解单曲计算器，请阅读[单曲组队算法](single-song-algorithm.zh-CN.md)。

单曲活动控分会规划精确到达目标的队伍、火数和演出局数。使用方法、搜索规则和验收入口见[活动 Pt 控分](score-control.zh-CN.md)。产品取舍与示例见[需求草案](score-control-requirements.zh-CN.md)。

了解组曲计算器，请依次阅读：

1. [组曲规则与计分](medley-foundation.zh-CN.md)：用户可见行为、输入、卡牌参数、谱面转换和精确计分；
2. [组曲精确搜索](medley-search.zh-CN.md)：搜索空间、上界、剪枝证明、失败语义和资源模型；
3. [组曲测试与验证](medley-testing.zh-CN.md)：仓库内可运行检查，以及可选的私有真实档案回归测试。

三个 Rust crate README 提供更短的实现入口：

- [`bandori-medley-model`](../../crates/bandori-medley-model/README.md) 定义规范化的固定队计分契约；
- [`bandori-medley-reference`](../../crates/bandori-medley-reference/README.md) 是刻意保持直接、便于核对的参考计分器；
- [`bandori-medley-search`](../../crates/bandori-medley-search/README.md) 负责完整卡池的精确搜索和结果补算。

## 基本术语

- **卡牌主数据 ID**用于标识 Bandori 主数据中的一种卡牌。
- **物理卡实例**是规范卡池中一张实际可用的卡；同一实例不能同时出现在两支组曲队伍里。
- **角色不重复**指一支队伍内的五张卡必须属于五个不同角色。同一角色的不同卡仍可分别用于不同歌曲。
- **队长**是在第六次技能触发时再次发动技能的成员。组曲规范输出中的成员索引 2 是队长。
- **道具配置**是一套合法且已经持有的乐团、属性及参数区域道具组合；组曲三队共同使用搜索选出的同一套配置。
- **精确结果**表示每个合法备选都已经计算，或者被具有安全证明的上界排除。它表示搜索完整，不只是“当前分数很高”。
- **未完成结果**表示超时、取消、搜索存储不足，或内部算术／不变量错误等受控搜索中止打断了证明。界面仍可显示当前最好方案，但不能称其为最优解；输入或补算失败则属于请求错误。
- **保留候选**在单曲搜索完成时，是按所选目标排出的全局前 N 支不同五卡队伍（N 为 1–50）。符合条件的队伍不足 N 支时全部返回。组曲搜索证明第一名，并保留途中发现的至多十个方案用于展示和最高分补算。

## 组曲数据流

```text
HHWX 档案 + Bandori 主数据 + 三张谱面 + 活动设置
    -> TypeScript 校验和规范化
    -> 带版本的 Rust 搜索输入
    -> 编译为 WebAssembly 的 Rust 精确搜索
    -> 对保留的完整方案补算详细结果
    -> Web Worker 发送进度和最终结果
    -> 组队计算器页面
```

前端提供所选档案、临时卡与卡牌偏好设置、顺序固定的三首歌、活动设置、PERFECT 率和时间限制；Worker 再取得所需主数据和谱面。前端不提供三支队伍、队长或最终道具配置；这些都由搜索产生。Web Worker 让高开销搜索离开浏览器主线程，并负责超时检查和进度发送。

## 浏览器偏好

所选档案按当前登录的 HHWX 账号在本地记忆，记录档案来源与 ID。重新加载档案列表时优先保留仍有效的当前选择，再尝试保存的选择，最后回退到首个云端或本地档案。不会仅凭存储记录恢复已经不可访问的档案。

演出类型和谱面难度只记忆用户主动选择。活动限制和缺少相应难度的谱面只改变当前实际生效的输入，不覆盖这些偏好；组曲的三个歌曲槽位分别保留各自的首选难度。界面、谱面预加载和搜索请求使用同一份实际生效值。

协力技能条件开关默认开启，已明确保存的开关选择会保留。搜索目标、结果数量、时限、结果页的火罐／CP／名次／胜负以及临时卡不持久化。这些前端偏好规则不改变计分或搜索算法。

控分的两项用火许可和竞演的预设结算名次保存在现有演出偏好中，同一浏览器内跨档案使用。默认允许手动逼近用火、关闭自动收尾用火、竞演按第 4 名结算。活动不支持 AUTO 或次数为 0 时，只限制当前计算，保留原有开关选择。刷新后模式回到最大化，当前 Pt 回到 0，目标 Pt 留空，路线需重新计算。

剩余 AUTO 次数按 HHWX 账号、档案来源与 ID、服务器分别保存。同一游戏日内恢复最近一次有效输入（0～100），规划路线不会扣次数。下个游戏日回到 10，页面保持打开时也会更新。国服和台服在 UTC+8 的 04:00 日切，日服在 UTC+9 的 04:00，国际服在 08:00 UTC。[服务器配置](score-control-requirements.zh-CN.md#游戏内的自动演出追加需求) · [国际服官方 FAQ](https://bang-dream-gbp-en.bushiroad.com/faq/)

运行 `node --test tests/bandori-team-builder-preferences.test.mjs` 可执行偏好恢复和异步加载竞争的专项检查。

## 源码位置

- [`src/lib/bandori/team-builder/`](../../src/lib/bandori/team-builder) 实现单曲计算器。
- [`src/lib/bandori/medley-foundation/`](../../src/lib/bandori/medley-foundation) 把 HHWX 档案和主数据转换成规范的组曲契约。
- [`crates/bandori-medley-model/`](../../crates/bandori-medley-model) 校验固定队计分输入。
- [`crates/bandori-medley-reference/`](../../crates/bandori-medley-reference) 提供直接枚举 120 种顺序的参考计算，用于核对计分。
- [`crates/bandori-medley-search/`](../../crates/bandori-medley-search) 实现生产计分、精确搜索、诊断统计和结果补算。
- [`crates/bandori-medley-wasm/`](../../crates/bandori-medley-wasm) 把搜索和补算能力暴露给浏览器。
- [`team-search-worker.ts`](../../src/app/%5Blocale%5D/bandori/teambuilder/team-search-worker.ts) 加载 WebAssembly，并把结果转换为前端契约。

## 最小验证入口

以下检查只使用 Git 仓库内的文件：

```bash
npm run test:medley-foundation:source
npm run test:medley-foundation:binding
npm run test:medley-foundation
npm run check:medley-foundation:wasm
```

如果修改了会发布到浏览器的 Rust 代码，还必须执行 `npm run build:medley-foundation:wasm`；所用 `wasm-bindgen-cli` 必须与锁定的 Rust crate 版本一致。普通 Next.js 构建只会使用已经提交的 WebAssembly 产物，不会自动重新生成或执行它；浏览器运行验证仍是另一项发布检查。

私有档案、历史成绩报告和单次基准测试输出继续保存在被 Git 忽略的 `temp/` 路径。它们用于补充公开检查，但外部协作者不依赖这些资料也应能理解产品契约并审查正确性证明。

控分回归样本保存在主工作区的 `temp/score-control-fixtures/2026-11-27/`。其中有十份匿名国服档案、固定版本的主数据和谱面，以及 `scenarios.json` 中的十个场景。在仓库根目录运行 `node --import tsx temp/score-control-fixtures/2026-11-27/verify.mjs`，即可离线复算参考队伍的得分和路线 Pt。样本目录内的说明写明了如何将相同输入交给控分规划器。
