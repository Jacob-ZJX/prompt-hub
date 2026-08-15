# PromptHub · 穷鬼套餐（2026 版）工具对接详解

> 本文档把「独立开发者穷鬼套餐」15 类工具逐一展开：每类工具讲清楚
> **用途 / 本项目接入点（具体文件）/ 配置步骤 / 费用说明**。
> 目标：照着本文档就能把整套工具链从零跑通，且**所有免费额度用满**。

---

## 1. Step1（UI 设计）

- **用途**：AI 生成网页设计稿，输出可复用的设计 token（颜色、字号、间距），让前端不靠猜。
- **本项目接入点**：
  - 用 Step1 生成首页 / 分类页 / 详情页 / 提交页 / 订阅页 5 张设计稿；
  - 导出 `page-design-token`（JSON）后对照落地到：
    - `tailwind.config.js`（theme.extend 颜色、字体）
    - `src/components/*`（Header、PromptCard、CategoryFilter、SearchBar 等）
    - `src/pages/*`（页面布局与间距）
  - 本项目的设计语言已在代码中固化：品牌色 `indigo-600`、卡片圆角 `rounded-2xl`、中性背景 `slate-50`。
- **配置步骤**：
  1. 在 Step1 中新建项目 → 选择「Web 应用」模板；
  2. 输入需求：「AI 提示词收藏站，单页应用，5 个分类，卡片列表 + 详情页」；
  3. 生成后导出 `page-design-token`；
  4. 把 token 中的主色 / 次色 / 字体族同步到 `tailwind.config.js`。
- **费用**：按套餐（通常新用户有免费额度）；导出 token 不额外收费。

---

## 2. VS Code + Cline / Roo Code

- **用途**：AI 结对编程，让 Cline / Roo 在仓库内完成「读代码 → 改代码 → 自检」闭环。
- **本项目接入点**：
  - `.vscode/extensions.json`：推荐 `saoudrizwan.claude-dev`（Cline 兼容）、`cloudflare.cloudflare-wrangler`、`bradlc.vscode-tailwindcss`、`dbaeumer.vscode-eslint`、`esbenp.prettier-vscode`；
  - `.vscode/settings.json`：`editor.formatOnSave`、TS 严格校验开启、Tailwind 文件关联；
  - `package.json` / `workers/package.json` 提供 `build`、`typecheck` 脚本供 AI 自检。
- **配置步骤**：
  1. VS Code 打开项目根目录，按提示安装推荐扩展；
  2. 安装 Cline（或 Roo Code）扩展并配置 API Key；
  3. 在对话中使用 README「八、Cline / Roo Code 使用提示」的 prompt 模板。
- **费用**：VS Code 免费；Cline/Roo 消耗你自己的大模型 API 额度。

---

## 3. GitHub

- **用途**：代码托管、开源协议、协作与 CI 触发源。
- **本项目接入点**：
  - `.gitignore`：忽略 node_modules / dist / .wrangler / .env 等；
  - `LICENSE`：MIT 开源协议；
  - `README.md`：项目说明 + 部署手册。
- **配置步骤**：
  1. `git init` → 添加远程仓库 → push；
  2. 在仓库 Settings 配置 Actions Secrets（见第 4 节）。
- **费用**：免费（公开仓库无限；私有仓库有免费额度）。

---

## 4. GitHub Actions（CI/CD）

- **用途**：push 到 main 自动构建 + 部署到 Cloudflare。
- **本项目接入点**：`.github/workflows/deploy.yml`
  - `checkout → pnpm/action-setup → setup-node 20 → pnpm install → pnpm --filter prompt-hub build → pnpm --filter prompt-hub-worker typecheck → wrangler deploy（Workers）→ wrangler pages deploy dist（Pages）`；
  - 需要 Secrets：`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`。
- **配置步骤**：
  1. Cloudflare My Profile → API Tokens → Create Token，勾选 Workers Scripts:Edit、Pages:Edit、D1:Edit、KV:Edit、R2:Edit；
  2. GitHub 仓库 → Settings → Secrets and variables → Actions → 新增上述两个 Secret；
  3. push 到 main 触发，Actions 页面查看日志。
- **费用**：公开仓库免费（2000 分钟/月）；私有仓库有免费额度。

---

## 5. 阿里云 com 域名

- **用途**：把 Pages 的 `xxx.pages.dev` 换成人话域名。
- **本项目接入点**：无代码文件，纯 DNS 配置；README「六、域名绑定」+ docs/DEPLOY.md「7」。
- **配置步骤**：
  1. 阿里云购买 `.com` 域名并完成实名/备案（国内解析需备案）；
  2. Cloudflare Pages → Custom domains → 添加 `www.example.com`；
  3. 阿里云云解析 DNS 添加 `CNAME www → prompt-hub.pages.dev`；
  4. 等待生效，Cloudflare 自动签发 HTTPS。
- **费用**：`.com` 域名约 ¥60-80/年；备案免费。

---

## 6. Resend（邮件）

- **用途**：发送订阅欢迎邮件 + 新 Prompt 上线通知。
- **本项目接入点**：
  - `workers/src/email.ts`：`sendWelcomeEmail` / `sendNewPromptNotification`；
  - 无 `RESEND_API_KEY` 时返回 `{ ok: true, skipped: true }`（no-op 降级）；
  - 路由：`POST /api/subscribe`（index.ts）在写入 D1 后调用。
- **配置步骤**：
  1. resend.com 注册 → API Keys → 创建 key；
  2. `cd workers && wrangler secret put RESEND_API_KEY`；
  3. 测试发信用默认发件人 `onboarding@resend.dev`；正式发信在 Resend 绑定自己的域名（添加 DNS 记录验证）。
- **费用**：免费 100 封/天、3000 封/月（测试发件人只能发给已核验邮箱）；超出按量付费。

---

## 7. Cloudflare Pages（前端托管）

- **用途**：托管 React SPA 静态产物。
- **本项目接入点**：
  - `vite.config.ts`：`build.outDir = 'dist'`；
  - `index.html` 为 SPA 入口；
  - 部署命令：`npx wrangler pages deploy dist --project-name=prompt-hub`（或走 CI）。
- **配置步骤**：见 docs/DEPLOY.md 第 5 节；生产环境在 Pages 项目配置 `VITE_API_BASE_URL` 指向 Worker。
- **费用**：免费（无限静态请求；500 次/天 Functions 调用，本项目前端不用 Functions）。

---

## 8. Cloudflare R2（对象存储）

- **用途**：头像 / 封面图等二进制文件存储，无出口流量费。
- **本项目接入点**：
  - `workers/src/storage.ts`：`uploadImage` 校验类型（png/jpeg/webp/gif/avif）与大小（≤5MB），生成 `uploads/<时间戳>-<随机>.ext` key，写入 R2；
  - `workers/src/index.ts`：`POST /api/upload` 上传；`GET /api/files/*` 流式返回文件；
  - `workers/wrangler.toml`：`[[r2_buckets]] binding = "ASSETS"`。
- **配置步骤**：
  1. `wrangler r2 bucket create prompt-hub-assets`；
  2. 把 bucket 名写入 wrangler.toml；
  3. 前端 `src/lib/api.ts` 的 `uploadImage(file)` 已对接。
- **费用**：免费 10GB 存储 / 每月 100 万次读 / 100 万次写（2026 免费额度），出站流量免费。

---

## 9. Cloudflare D1（SQLite 数据库）

- **用途**：Prompts / 订阅者 / 分类的持久化存储。
- **本项目接入点**：
  - `workers/migrations/0001_init.sql`：三张表 `prompts`、`subscribers`、`categories`；
  - `workers/src/db.ts`：全部 SQL 访问层（列表 / 详情 / 新增 / 订阅 / 点赞 / 分类）；
  - `workers/src/seed.ts`：空库自动写入 12 条种子数据（幂等）；
  - `workers/wrangler.toml`：`[[d1_databases]] binding = "DB"`。
- **配置步骤**：
  1. `wrangler d1 create prompt-hub-db` → 填 `database_id`；
  2. `cd workers && pnpm db:migrate`（执行 `0001_init.sql`）；
  3. 首次请求自动 seed，或 `curl -X POST .../api/admin/seed`。
- **费用**：免费 5GB 存储 / 500 万行读 / 10 万行写每日（随免费套餐额度变动，够演示与个人项目）。

---

## 10. Cloudflare KV（键值缓存）

- **用途**：缓存分类列表、热门 Prompts，减少 D1 压力。
- **本项目接入点**：
  - `workers/src/cache.ts`：`cacheKey` / `getCached` / `setCached`，TTL 分类 300s、热门 120s；
  - `workers/src/index.ts`：`GET /api/categories` 与 `GET /api/prompts?sort=popular` 走 KV，响应带 `source: 'cache' | 'db'`；
  - `workers/wrangler.toml`：`[[kv_namespaces]] binding = "CACHE"`。
- **配置步骤**：
  1. `wrangler kv namespace create CACHE` → 填 `id`；
  2. 无需其他配置，代码自动读写。
- **费用**：免费 10 万次读/日、1000 次写/日（演示足够）。

---

## 11. Upstash（Redis，可选）

- **用途**：无服务器 Redis，适合做限流、排行榜、会话、更灵活的缓存。
- **本项目接入点**：**本期未使用**，保留升级路径：
  - 若需把 KV 缓存换成 Upstash，只需在 `workers/src/cache.ts` 内把 `kv.get/kv.put` 换成 REST 调用，接口签名不变；
  - 或用于「点赞排行榜」「搜索热词」等实时数据。
- **配置步骤**（若启用）：
  1. upstash.com 注册 → 创建 Redis 数据库 → 复制 REST URL 与 Token；
  2. `wrangler secret put UPSTASH_REDIS_REST_URL`、`UPSTASH_REDIS_REST_TOKEN`；
  3. 在 `workers/src/cache.ts` 增加 Upstash 分支。
- **费用**：免费 5000 次/日命令（个人够用）。

---

## 12. Axiom（日志）

- **用途**：集中收集 Workers 请求日志，替代零散的 `console.log`。
- **本项目接入点**：
  - `workers/src/axiom.ts`：`makeRequestEntry` 构造日志、`logToAxiom` 批量写入 dataset；
  - `workers/src/index.ts`：全局中间件对每个请求记录 `{ method, url, status, durationMs, userAgent }`；
  - 无 `AXIOM_TOKEN` / `AXIOM_DATASET` 时直接跳过（不阻塞请求）。
- **配置步骤**：
  1. axiom.co 注册 → 创建 dataset（如 `prompt-hub`）；
  2. 生成 API Token；
  3. `cd workers && wrangler secret put AXIOM_TOKEN`（`AXIOM_DATASET` 已在 wrangler.toml `[vars]` 配置）；
  4. 在 Axiom 控制台用 SQL 查询日志。
- **费用**：免费 500GB/月摄取（个人够用），保留期约 30 天。

---

## 13. Sentry（前端错误监控）

- **用途**：捕获浏览器端 JS 异常、性能数据，避免用户报 bug 才被动发现。
- **本项目接入点**：
  - `src/lib/sentry.ts`：`initSentry()` 在 `src/main.tsx` 启动时调用，无 `VITE_SENTRY_DSN` 自动跳过；
  - 依赖：`@sentry/react`（package.json）；
  - 页面切换 / 关键操作另有 GA 埋点（见第 14 节）。
- **配置步骤**：
  1. sentry.io 注册 → 创建项目（Platform: React）→ 复制 DSN；
  2. 根目录 `.env`：`VITE_SENTRY_DSN=https://xxx@sentry.io/yyy`；
  3. 重新构建部署。
- **费用**：免费 5000 错误/月。

---

## 14. Google Analytics 4（流量分析）

- **用途**：统计 PV / UV、来源渠道、关键行为漏斗。
- **本项目接入点**：
  - `src/lib/analytics.ts`：动态注入 gtag 脚本、`initAnalytics()`、`trackPageView()`、`trackEvent()`；
  - `src/App.tsx`：路由切换时上报 `page_view`；
  - 关键事件：`search`、`copy_prompt`、`toggle_favorite`、`filter_category`、`submit_prompt`、`subscribe`；
  - 无 `VITE_GA_MEASUREMENT_ID` 时全部 no-op。
- **配置步骤**：
  1. analytics.google.com → 创建 GA4 媒体资源 → 复制 Measurement ID（`G-XXXXXXXXXX`）；
  2. 根目录 `.env`：`VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX`；
  3. 重新构建部署；GA 实时报告验证。
- **费用**：免费（标准版）。

---

## 15. Appark（Prompt 趋势调研）

- **用途**：调研 AI Prompt 市场趋势 / 热词 / 竞品选题，指导内容运营。
- **本项目接入点**：无代码文件，属运营侧工具：
  - 用 Appark 分析「AI 提示词」「Midjourney 提示词」「Excel 提示词」等关键词趋势；
  - 用结论决定 `src/data/seed.ts` 与 D1 种子数据的选题方向、分类权重；
  - 可结合本项目的 GA4 事件数据（search 关键词）交叉验证。
- **配置步骤**：
  1. 注册 Appark 并授权数据源；
  2. 建「提示词」主题监控，设置关键词与时间范围；
  3. 定期导出报告，更新站点内容。
- **费用**：按套餐（通常有新用户免费额度）。

---

## 附：免费额度速查表

| 工具 | 免费额度（约） |
| --- | --- |
| GitHub | 公开仓库免费 |
| GitHub Actions | 公开仓库 2000 分钟/月 |
| Cloudflare Pages / Workers | 10 万请求/日（Workers 免费档） |
| Cloudflare R2 | 10GB 存储 + 100 万次读/月 |
| Cloudflare D1 | 5GB + 500 万行读/日 |
| Cloudflare KV | 10 万次读/日 |
| Resend | 100 封/天 |
| Sentry | 5000 错误/月 |
| Axiom | 500GB/月 |
| GA4 | 免费 |
| Upstash | 5000 次命令/日 |
