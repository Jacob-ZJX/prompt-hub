# PromptHub 部署指南（Cloudflare 全流程实操）

> 目标：把前端部署到 Cloudflare Pages、后端 API 部署到 Cloudflare Workers，
> 数据落在 D1/KV/R2，并接入 GitHub Actions 自动部署。

## 0. 前置条件

- Node.js ≥ 18（建议 20）
- pnpm（`npm i -g pnpm`）或 npm
- Cloudflare 账号（免费）
- wrangler CLI：`pnpm add -g wrangler` 或 `npm i -g wrangler`

```bash
# 登录 Cloudflare（浏览器授权）
wrangler login
```

## 1. 创建云端资源

```bash
# D1 数据库（返回 database_id）
wrangler d1 create prompt-hub-db

# KV 命名空间（返回 id）
wrangler kv namespace create CACHE

# R2 存储桶
wrangler r2 bucket create prompt-hub-assets
```

把返回的 ID 填入 `workers/wrangler.toml`：

```toml
[[d1_databases]]
binding = "DB"
database_name = "prompt-hub-db"
database_id = "粘贴你的 database_id"
migrations_dir = "migrations"

[[kv_namespaces]]
binding = "CACHE"
id = "粘贴你的 KV namespace id"

[[r2_buckets]]
binding = "ASSETS"
bucket_name = "prompt-hub-assets"
```

## 2. 初始化 D1 schema 与种子数据

```bash
cd workers
pnpm install

# 应用迁移（建表）
pnpm db:migrate
# 等价命令：wrangler d1 execute prompt-hub-db --file=./migrations/0001_init.sql

# 启动本地开发（可选，需要上面的 ID 已填）
pnpm dev
```

种子数据有两种触发方式（幂等，重复执行不会重复插入）：

1. 部署后手动触发：
   ```bash
   curl -X POST https://prompt-hub-worker.你的账号.workers.dev/api/admin/seed
   ```
2. 无需手动：`GET /api/prompts` 发现 D1 为空时自动写入。

## 3. 配置生产密钥（可选）

未配置的服务自动降级 no-op，但生产建议配置：

```bash
wrangler secret put RESEND_API_KEY    # Resend API Key
wrangler secret put AXIOM_TOKEN       # Axiom API Token
# AXIOM_DATASET 已在 wrangler.toml [vars] 中配置为 prompt-hub
```

## 4. 部署 Workers API

```bash
cd workers
pnpm deploy
# 等价命令：wrangler deploy
```

成功后得到 Worker 地址：`https://prompt-hub-worker.你的账号.workers.dev`

## 5. 构建并部署前端到 Cloudflare Pages

```bash
cd ..   # 回到项目根目录
pnpm install
pnpm build   # 产出 dist/

# 创建 Pages 项目并部署（首次会要求选择账户）
npx wrangler pages deploy dist --project-name=prompt-hub
```

- 首次部署会生成预览地址：`https://<hash>.prompt-hub.pages.dev`
- 生产分支地址：`https://prompt-hub.pages.dev`

### 前端如何连后端

- 本地开发：`VITE_API_BASE_URL` 留空，Vite 代理 `/api → localhost:8787`。
- 生产：构建时设置环境变量指向 Worker 地址：

  ```bash
  # 在部署机器/CI 上构建前设置
  export VITE_API_BASE_URL=https://prompt-hub-worker.你的账号.workers.dev
  pnpm build
  ```

  也可以在 Pages 项目 → Settings → Environment variables 里配置 `VITE_API_BASE_URL` 后由 Pages 自动构建。

## 6. GitHub Actions 自动部署

1. 代码推到 GitHub（main 分支）。
2. 仓库 **Settings → Secrets and variables → Actions → New repository secret**：

   | Secret | 值 |
   | --- | --- |
   | `CLOUDFLARE_API_TOKEN` | Cloudflare API Token（My Profile → API Tokens → Create Token，权限勾选 Workers Scripts:Edit、Pages:Edit、D1:Edit、KV:Edit、R2:Edit，或直接用 "Edit Cloudflare Workers" 模板再补权限） |
   | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 控制台首页右侧栏的 Account ID |

3. push 到 main 后，`.github/workflows/deploy.yml` 自动执行：
   `checkout → pnpm install → 前端构建 → Workers 类型检查 → wrangler deploy → pages deploy dist`。
4. 在 Actions 页面查看运行日志。

## 7. 阿里云 com 域名绑定（CNAME）

假设你在阿里云购买并备案了 `example.com`：

1. Cloudflare Pages 项目 → **Custom domains** → **Set up a custom domain** → 输入 `www.example.com` → Continue。
2. 记下 Cloudflare 提示的 DNS 记录（CNAME 指向 `prompt-hub.pages.dev`）。
3. 登录阿里云控制台 → 云解析 DNS → 选择 `example.com` → 添加记录：
   - 记录类型：`CNAME`
   - 主机记录：`www`
   - 记录值：`prompt-hub.pages.dev`
   - TTL：10 分钟（默认即可）
4. 如需 `example.com` 根域名：在 Cloudflare Pages 添加根域，按提示用 A/AAAA 记录指向 Pages 提供的 IP（或使用 Cloudflare 的 CNAME flattening）。
5. 等待生效（几分钟到数小时），Cloudflare 自动签发/续期 HTTPS 证书。

> 若域名 NS 已托管在 Cloudflare（迁移 DNS），则直接在 Cloudflare Dashboard 添加 DNS 记录，无需在阿里云操作。

## 8. 验证清单

- [ ] `https://prompt-hub.pages.dev` 能打开首页并看到种子数据
- [ ] `https://prompt-hub-worker.你的账号.workers.dev/api/health` 返回 `{ ok: true }`
- [ ] 分类页 / 详情页 / 搜索正常
- [ ] 提交新 Prompt 后出现在列表（D1 有数据）
- [ ] 订阅邮箱收到欢迎邮件（配置了 Resend 时）
- [ ] GA4 实时报告中能看到 page_view（配置了 Measurement ID 时）
- [ ] Axiom dataset 中有请求日志（配置了 token 时）

## 9. 常见问题

| 问题 | 处理 |
| --- | --- |
| `wrangler d1 execute` 提示找不到数据库 | 确认 `database_id` 已填入 wrangler.toml |
| Pages 部署后 404 | 检查 `dist` 目录是否生成；SPA 路由需确认 Pages 无额外配置（本项目用 BrowserRouter，静态托管即可） |
| 前端列表为空 | 检查 Worker 是否已部署、`VITE_API_BASE_URL` 是否正确；仍失败会自动显示种子数据 |
| 邮件没收到 | Resend 免费账号只能发给已核验邮箱；先用 `onboarding@resend.dev` 发给自己测试 |
| CI 中 `wrangler deploy` 401 | 检查 `CLOUDFLARE_API_TOKEN` 权限是否包含 Workers/Pages 编辑权限 |
