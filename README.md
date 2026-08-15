# PromptHub · AI 提示词收藏站

> 单页面 Web 应用 + Cloudflare Workers 后端 API 的端到端演示项目，
> 覆盖「独立开发者穷鬼套餐（2026 版）」15 类工具链。

收藏、搜索、分享优质 AI Prompt，覆盖**写作 / 编程 / 绘画 / 数据分析 / 办公**五大场景。
复制即用，人人可提交；无需登录即可收藏（localStorage）。

---

## 一、功能清单（MVP）

| 功能 | 说明 | 实现 |
| --- | --- | --- |
| 首页 | 精选（按点赞）+ 最新 Prompts | D1 读取，热门走 KV 缓存 |
| 分类页 | 按 5 大分类浏览 | 分类列表走 KV 缓存 |
| 搜索 | 关键词搜索 | D1 LIKE 查询，前端 seed 兜底 |
| 详情页 | 查看完整 Prompt + 一键复制 | 剪贴板 API |
| 收藏 | 无需登录，localStorage | 纯前端 |
| 提交 | 用户提交新 Prompt | `POST /api/prompts` |
| 订阅 | 邮箱订阅新 Prompt 通知 | `POST /api/subscribe`（D1 + Resend） |
| 上传 | 头像 / 封面图上传 | `POST /api/upload`（R2） |
| 埋点 | 前端错误监控 + 流量分析 | Sentry + GA4 |
| 日志 | Workers 请求日志 | Axiom |

**离线兜底**：后端（D1/KV/R2/Resend）全部不可用时，首页 / 分类 / 详情自动降级到前端种子数据（`src/data/seed.ts`，12 条高质量 Prompt），浏览器仍可正常浏览。

---

## 二、穷鬼套餐工具清单与本项目对接点

| # | 工具 | 本项目对接点 |
| --- | --- | --- |
| 1 | Step1（UI 设计） | 用 Step1 生成页面设计稿，导出 `page-design-token` 后参考 `src/components/*` 与 `tailwind.config.js` 落地样式 |
| 2 | VS Code + Cline / Roo Code | `.vscode/settings.json` + `.vscode/extensions.json`；Cline prompt 模板见下方 |
| 3 | GitHub | `.gitignore`、MIT `LICENSE`、`README.md` |
| 4 | GitHub Actions | `.github/workflows/deploy.yml` 自动构建 + 部署到 CF Pages/Workers |
| 5 | 阿里云 com 域名 | CNAME 到 `xxx.pages.dev`，见 README「域名绑定」 |
| 6 | Resend 邮件 | `workers/src/email.ts`：订阅欢迎邮件 + 新 Prompt 通知，无 key 自动 no-op |
| 7 | Cloudflare Pages | 前端 SPA 部署到 CF Pages（`dist/`） |
| 8 | Cloudflare R2 | `workers/src/storage.ts`：封面图上传 + `/api/files/*` 访问 |
| 9 | Cloudflare D1 | `workers/migrations/0001_init.sql`：prompts / subscribers / categories 三表 |
| 10 | Cloudflare KV | `workers/src/cache.ts`：缓存分类列表、热门 Prompts |
| 11 | Upstash | 可选，本期不强制；预留升级路径（可替换 KV 缓存层） |
| 12 | Axiom | `workers/src/axiom.ts`：请求日志写入 dataset，无 token 自动 no-op |
| 13 | Sentry | `src/lib/sentry.ts`：前端错误上报，无 DSN 自动跳过 |
| 14 | GA | `src/lib/analytics.ts`：GA4 page_view + 自定义事件 |
| 15 | Appark | 用 Appark 调研 Prompt 趋势，指导选题与分类运营，见 docs/TOOLCHAIN.md |

详细对接见 [docs/TOOLCHAIN.md](docs/TOOLCHAIN.md)。

---

## 三、技术栈

- **前端**：React 18 + Vite 5 + TypeScript（严格模式）+ Tailwind CSS + React Router 6
- **后端**：Cloudflare Workers + Hono 4 + TypeScript
- **数据**：Cloudflare D1（SQLite）+ KV（缓存）+ R2（图片）
- **第三方**：Resend（邮件）、Sentry（前端错误）、Axiom（日志）、GA4（流量）
- **CI/CD**：GitHub Actions → Cloudflare Pages + Workers
- **包管理**：pnpm（npm 亦可，脚本不依赖 pnpm 特有命令）
- **Node**：≥ 18

---

## 四、目录结构

```
prompt-hub/
├── .github/workflows/deploy.yml   # CI/CD 自动部署
├── .vscode/                       # 编辑器配置（Cline/Roo 推荐扩展）
├── src/                           # 前端
│   ├── lib/                       # api / analytics / sentry / storage
│   ├── components/                # Header / PromptCard / SearchBar 等
│   ├── pages/                     # Home / Category / Detail / Submit / Subscribe
│   └── data/seed.ts               # 前端兜底种子数据
├── workers/                       # 后端 Cloudflare Workers
│   ├── wrangler.toml              # D1 / KV / R2 / 环境变量绑定
│   ├── migrations/0001_init.sql   # D1 schema
│   └── src/                       # index / db / cache / storage / email / axiom / seed
└── docs/                          # ARCHITECTURE / DEPLOY / TOOLCHAIN
```

---

## 五、本地开发

```bash
# 0) 安装依赖（pnpm workspace 一次装完前端 + Workers）
pnpm install

# 1) 终端 A：启动前端（默认 http://localhost:5173，/api 代理到 8787）
pnpm dev

# 2) 终端 B：启动 Workers（本地模拟 D1/KV/R2，需先在 wrangler.toml 填占位 ID）
cd workers
pnpm dev
```

前端环境变量（可选，复制 `.env.example` 为 `.env`）：

```bash
VITE_API_BASE_URL=          # 留空走 Vite 代理 /api；生产填 Workers 地址
VITE_SENTRY_DSN=            # 可选
VITE_GA_MEASUREMENT_ID=     # 可选
```

> 本地没有外部服务也能浏览首页：前端自动使用 `src/data/seed.ts` 兜底。

---

## 六、部署到 Cloudflare（完整步骤）

详细命令见 [docs/DEPLOY.md](docs/DEPLOY.md)，这里给速览：

```bash
# 1. 安装并登录 wrangler
pnpm add -g wrangler
wrangler login

# 2. 创建 D1 / KV / R2（把返回的 ID 填进 workers/wrangler.toml）
wrangler d1 create prompt-hub-db
wrangler kv namespace create CACHE
wrangler r2 bucket create prompt-hub-assets

# 3. 初始化 D1 表结构
cd workers && pnpm db:migrate

# 4. 配置生产密钥（可选，不配则自动降级 no-op）
wrangler secret put RESEND_API_KEY
wrangler secret put AXIOM_TOKEN

# 5. 部署 Workers + 前端
cd .. && pnpm build
cd workers && pnpm deploy
cd .. && npx wrangler pages deploy dist --project-name=prompt-hub

# 6. 首次部署后触发种子数据（幂等）
curl -X POST https://prompt-hub-worker.你的账号.workers.dev/api/admin/seed
```

### GitHub Actions 自动部署

1. 把代码推到 GitHub 仓库（main 分支）。
2. 在仓库 **Settings → Secrets and variables → Actions** 配置：
   - `CLOUDFLARE_API_TOKEN`：Cloudflare 账户 API Token（需 Workers Scripts、Pages、D1、KV、R2 权限）
   - `CLOUDFLARE_ACCOUNT_ID`：Cloudflare 控制台右侧边栏的账户 ID
3. push 到 main 后自动执行 `.github/workflows/deploy.yml`：构建前端 → 类型检查 → 部署 Workers → 部署 Pages。

### 阿里云 com 域名绑定

1. 在 Cloudflare Pages 项目 → **Custom domains** → 添加 `www.你的域名.com`。
2. 在阿里云 DNS 解析中添加记录：
   - 类型：`CNAME`
   - 主机记录：`www`（或 `@` 用 A 记录指向 Pages 提供的 IP）
   - 记录值：`prompt-hub.pages.dev`
3. 等待 DNS 生效（几分钟到几小时），Cloudflare 自动签发 HTTPS 证书。

---

## 七、外部服务开通与免费额度

| 服务 | 用途 | 开通步骤 | 免费额度 |
| --- | --- | --- | --- |
| Resend | 邮件订阅通知 | resend.com 注册 → API Keys 创建 key → 代码里用 `onboarding@resend.dev` 或绑定自有域名 | 100 封/天，3000 封/月 |
| Sentry | 前端错误监控 | sentry.io 注册 → 创建 React 项目 → 复制 DSN 到 `.env` | 5k 错误/月 |
| Axiom | Workers 日志 | axiom.co 注册 → 创建 dataset → 生成 token 填入 secret | 500GB/月（个人） |
| GA4 | 流量分析 | analytics.google.com 创建 GA4 媒体资源 → 复制 Measurement ID | 免费 |
| Step1 | UI 设计稿 | 用 Step1 生成设计稿，导出 page-design-token 供前端参考 | 视套餐 |
| Appark | Prompt 趋势调研 | 用 Appark 分析热词，指导选题 | 视套餐 |

---

## 八、Cline / Roo Code 使用提示（.vscode）

本项目已内置 `.vscode/extensions.json`，安装扩展时 VS Code 会自动推荐
**Claude Dev（saoudrizwan.claude-dev）**、**Cloudflare Wrangler**、**Tailwind**、**ESLint**、**Prettier**。

在 Cline 中加载本项目时可直接使用如下 prompt 模板：

```text
你是资深全栈工程师。请阅读 prompt-hub 项目（React + Vite + TS 前端，
Cloudflare Workers + Hono 后端）。任务：
1. 先读 docs/ARCHITECTURE.md 了解架构；
2. 改动前先读相关文件，保持现有命名与风格（camelCase 对外、snake_case 存 D1）；
3. 前端改动后运行 `npm run build`，后端改动后运行 `cd workers && npx tsc --noEmit`；
4. 不要引入新的重型依赖；涉及外部 API 时必须保留无 key 的 no-op 降级。
```

---

## 九、常见问题

- **前端能打开但列表为空？** 检查 Workers 是否在线、`VITE_API_BASE_URL` 是否正确；仍不可用会自动显示种子数据。
- **`wrangler dev` 报 D1/KV ID 占位错误？** 需要先创建资源并把 ID 填入 `workers/wrangler.toml`。
- **Resend/Sentry/Axiom 没配 key 会报错吗？** 不会，代码里全部做了 no-op 降级。
- **部署后改了 D1 schema？** 在 `workers/migrations/` 新增 `0002_xxx.sql` 并执行 `wrangler d1 migrations apply prompt-hub-db`。

---

## License

[MIT](LICENSE) © 2026 PromptHub Contributors
