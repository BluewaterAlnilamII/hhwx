# HHWX

English version: [README.md](README.md)

HHWX 是一个基于 Next.js App Router 的社区工具和实验项目，当前包含：

- 致敬 SOS 团网站的 HHW 团复古首页，保留随机装饰计数；窄屏下入口与邮箱打开导航，桌面端入口无动作，邮箱链接到当前页面；
- 位于 `/othello`（英文 `/en/othello`）的角色互动黑白棋，保留原有本地存档与游戏内留言；
- BanG Dream! 国服活动日历；
- BanG Dream! 活动追踪数据展示；
- BanG Dream! 游戏档案导入、同步、卡牌、道具和组队工具；
- 基于 Supabase 的账号、邮箱、密码、评论和已验证用户流程。

HHWX 是非官方粉丝/工具项目，不隶属于、未获得、也不代表 BanG Dream!、Bushiroad、Craft Egg、Bestdori、Bilibili、Cloudflare、Supabase 或其他被提及的第三方。第三方名称、商标、游戏数据和媒体素材均归各自权利方所有。

## 支持项目

如果你喜欢 HHWX，可以通过[爱发电](https://afdian.com/a/bluewatera2)支持项目的持续开发与日常运营。

赞助完全自愿，所有功能均免费开放。

## 状态

本仓库适合本地开发和 Web 应用自托管，但部分生产能力依赖外部或私有服务：

- Supabase 提供认证、数据库、realtime 和服务端 service-role 访问。
- Cloudflare Turnstile 可选，用于保护敏感流程。
- `cdn.hhwx.org` 是当前生产静态资源和 Bandori 资源镜像 CDN。自托管部署应使用自己的 CDN 或资源服务，不应把生产域名视为开源许可的一部分。
- 生产数据采集、资源镜像和游戏账号同步服务属于 HHWX 私有运维能力，不包含在本仓库中。自托管部署如果需要这些流程，必须自行提供兼容私有服务；否则应视为相关功能不可用。

## 需求

- 推荐使用 Node.js 26，CI 也使用该版本；最低支持版本仍为 Node.js 22。
- 推荐使用 npm 11.20；原生依赖安装脚本的许可保存在项目中，见[贡献指南](CONTRIBUTING.zh-CN.md)。
- rustup（仓库会锁定组曲计分与搜索所使用的 Rust 工具链）
- 重建浏览器包时，需要与 workspace 中 `wasm-bindgen` 锁定版本一致的 `wasm-bindgen-cli`（当前安装命令为 `cargo install wasm-bindgen-cli --version 0.2.127 --locked`）
- 用于账号功能的 Supabase 项目
- 可选：Cloudflare Turnstile site key 和 secret key
- 可选/私有：兼容的 HHWX user fetcher endpoint，用于游戏账号绑定和手动同步。本仓库不包含该服务。

## 快速开始

```bash
npm ci
cp .env.example .env.local
npm run dev
```

默认本地地址是 `http://localhost:3000`。

公开 Bandori 元数据页面只需要 public 环境变量即可渲染。账号相关页面和写入 API 需要配置 Supabase schema 和 service key。

## 环境变量

复制 [.env.example](.env.example) 为 `.env.local`，并填入你自己的部署值。

重要规则：

- `NEXT_PUBLIC_*` 会暴露给浏览器。
- `SUPABASE_SECRET_KEY`、`TURNSTILE_SECRET_KEY` 和 `HHWX_USER_FETCHER_TOKEN` 是服务端密钥，不能提交。
- `NEXT_PUBLIC_SITE_ASSET_CDN_BASE_URL` 和 `NEXT_PUBLIC_BANDORI_ASSET_CDN_BASE_URL` 应指向你自己的 CDN。生产 `cdn.hhwx.org` 只是公开静态资源主机，不授予任何第三方游戏素材权利。
- `public/res` 下的静态文件会使用长期 immutable 缓存；替换资源内容时应更换文件名或路径。
- 首页图片位于 `public/res/home/v1/`：`hhwtitle.png`、`post_no.png`，以及独立于 favicon 资源的 `logo.png`。内容变更应使用新的版本化 URL。
- 资源和 CDN 示例只描述部署配置。本仓库只定义 Web 应用期望的 URL 契约，不包含用于填充 HHWX 生产镜像的私有采集工具。镜像、缓存或再分发第三方游戏内容前，请阅读 [NOTICE.zh-CN.md](NOTICE.zh-CN.md)。

`GET /api/status` 提供四类 Bandori 后端服务在 JP/EN/TW/CN 的最新状态。Node 服务端复用现有私有 user-fetcher 配置，每 60 秒采集一次。响应契约与部署要求见[服务状态](documents/service-status.zh-CN.md)。

CSP 在生产构建中强制执行，开发和测试环境使用 Report-Only 模式。策略边界、违规报告、验证、回滚和既有缓存行为见 [CSP 观察与上线](documents/content-security-policy.zh-CN.md)。

国服档案导入可在兼容私有服务配置后使用官方浏览器登录，流程及发布开关见[浏览器登录与档案同步](documents/game-profile-sync.zh-CN.md)。构建时功能开关默认关闭。

`/api/ournotes/master/` 提供 member/support 卡牌列表与详情、角色及乐队的只读接口。需配置独立的服务端 `OURNOTES_*` 存储变量，详见 [OurNotes master API 合同](documents/ournotes-master-api.zh-CN.md)。这些 API 的 master 读取独立于图片提供流程。

`/api/ournotes/tracker/` 使用统一 JSON 封装提供 JP/EN/TW/KR 的普通档线与 TOP10 活动历史。字段、公开 bucket 签名读取及本地验收见 [OurNotes 分数 API 合同](documents/ournotes-tracker-api.zh-CN.md)。

## 脚本

```bash
npm run dev
npm run lint
npm run test:othello
npm run test:comments
npm run test:team-builder
npm run build
npm run start
npm run format:medley-foundation
npm run lint:medley-foundation
npm run test:medley-foundation
npm run check:medley-foundation:wasm
```

Bandori 单曲与组曲计算器的契约、算法及验证入口见 [documents/bandori-team-builder](documents/bandori-team-builder/README.zh-CN.md)。

Kaoru AI 通过打包后的模块 Worker 运行，与同步兜底共用同一份实现。页面与生成的 Worker 文件需要一起部署；页面不再请求 `/kaoru.worker.js`。`test:othello` 检查保留落子结果和 Worker 消息协议；`test:comments` 在不使用真实凭据的情况下检查可选读取身份及写入认证要求。

## 更新 PM2 部署

已有名为 `hhwx` 的 PM2 进程时，使用该进程所属用户运行纳入版本管理的部署脚本：

```bash
./deploy.sh
```

脚本会进入自身所在的检出目录，以仅快进方式拉取 `origin/main`，通过 `npm ci` 安装锁定依赖，使用 1024 MB 的 Node.js 堆内存上限完成构建，并在这些步骤全部成功后重启 `hhwx`。该用户的 `PATH` 中需要有 Node.js、npm、PM2 以及上文列出的构建工具；部署环境变量保存在检出目录中不纳入版本管理的 `.env.local`。脚本直接更新现有检出目录，因此应在允许服务中断的维护窗口运行。

## Supabase 设置

新 schema 变更只有一个 source of truth：[supabase/migrations](supabase/migrations)。[supabase/schema](supabase/schema) 下的文件是 legacy/reference snapshot，`documents/**/*.sql` 用于 maintenance、backfill、compatibility 或 reference。设置和复查说明见 [documents/supabase-setup.zh-CN.md](documents/supabase-setup.zh-CN.md)；两类 snapshot/reference 区域都不是独立的 migration history。

## 仓库结构

```text
hhwx/
|-- crates/         # Bandori 组曲模型、参考计分器、精确搜索与浏览器绑定
|-- documents/      # 产品/设置说明及维护、回填、兼容、参考 SQL
|-- public/         # 由 Next.js 直接提供的静态资源
|-- src/
|   |-- app/        # App Router 页面、布局、元数据和 API 路由
|   |-- components/ # 共享 React UI 组件
|   |-- hooks/      # 可复用 hooks
|   |-- lib/        # 服务端和共享业务逻辑
|   `-- store/      # 客户端状态
|-- supabase/       # canonical migrations 与 legacy/reference schema snapshots
|-- Cargo.toml      # Bandori 组曲实现的 Rust workspace 定义
`-- package.json    # 脚本和依赖入口
```

更多说明见 [documents/layout.zh-CN.md](documents/layout.zh-CN.md)。

## 文档语言

公开项目文档和部署说明以英文为 canonical。重要协作文档同时维护 `.zh-CN.md` 中文翻译。修改 README、贡献、安全、声明、设置、CDN 或目录结构文档时，应同步更新或明确复查对应中文文档。

用户可见产品文案、中国区运维说明和主要服务现有受众的历史设计说明可以继续使用中文。

## 安全

请私下报告安全问题，不要开公开 issue。见 [SECURITY.zh-CN.md](SECURITY.zh-CN.md)。

## 贡献

贡献时请确保不提交密钥，不在公开文档中写入私有部署细节。提交评审前，根据受影响的行为和风险选择检查，见 [CONTRIBUTING.zh-CN.md](CONTRIBUTING.zh-CN.md)。

## 许可证

Copyright (c) 2026 BluewaterAlnilamII.

本仓库中的代码、文档和原创项目材料使用 GNU Affero General Public License v3.0 only 授权。见 [LICENSE](LICENSE)。

AGPL 允许学习、修改、再分发和自托管部署。如果你修改本软件并通过网络向用户提供服务，AGPL 要求你向这些用户提供对应源代码。

该许可证不授予任何不属于本仓库的第三方游戏素材、媒体、商标或 CDN 托管内容的权利。见 [NOTICE.zh-CN.md](NOTICE.zh-CN.md)。
