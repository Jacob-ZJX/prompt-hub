# PromptHub 架构说明

## 1. 总体架构

```mermaid
flowchart LR
  subgraph Client["浏览器（前端 SPA）"]
    A[React Router 页面] --> B[lib/api.ts]
    B --> C[lib/storage.ts 收藏 localStorage]
    A --> D[lib/analytics.ts GA4]
    A --> E[lib/sentry.ts Sentry]
  end

  subgraph CF["Cloudflare Edge"]
    subgraph W["Workers (Hono)"]
      F["index.ts 路由 + 校验"]
      G["db.ts D1 访问层"]
      H["cache.ts KV 缓存"]
      I["storage.ts R2 上传"]
      J["email.ts Resend 邮件"]
      K["axiom.ts 日志"]
    end
    L[(D1 SQLite)]
    M[(KV)]
    N[(R2)]
  end

  subgraph SaaS["第三方 SaaS"]
    O[Resend]
    P[Axiom]
    Q[Sentry]
    R[GA4]
  end

  A --> F
  F --> G --> L
  F --> H --> M
  F --> I --> N
  F --> J --> O
  F --> K --> P
  B -. API 不可用 .-> S[src/data/seed.ts 兜底]
  A --> Q
  A --> R
```

## 2. 数据流

### 读路径（首页 / 分类 / 搜索）

```
前端 getPrompts() / getCategories()
  → GET /api/prompts?category=&q=&sort=
  → Hono 路由（index.ts）
  → 热门/分类列表：先查 KV（cache.ts），miss 再查 D1（db.ts）并回填 KV
  → D1 空库时自动 seedDatabase()（seed.ts，幂等）
  → 返回 camelCase JSON
  → 前端失败则降级到 seed.ts 本地过滤
```

### 写路径（提交 / 订阅 / 上传）

```
前端 createPrompt() / subscribe() / uploadImage()
  → POST /api/prompts | /api/subscribe | /api/upload
  → 手写校验（cleanText / isEmail / 文件类型与大小）
  → D1 INSERT（subscribers 唯一约束冲突 = 已订阅）
  → Resend 发欢迎邮件 / 新 Prompt 通知（无 key 时 no-op）
  → R2 put 图片，返回 /api/files/:key 可访问 URL
```

### 可观测性

```
每个请求：
  → Axiom 中间件记录 { method, url, status, durationMs, userAgent }
  → 无 AXIOM_TOKEN 时直接跳过（不阻塞请求）
前端：
  → Sentry 捕获未处理错误（无 DSN 跳过）
  → GA4 上报 page_view / search / copy_prompt / toggle_favorite / submit_prompt / subscribe
```

## 3. 目录结构说明

| 路径 | 职责 |
| --- | --- |
| `src/lib/api.ts` | 统一 API 客户端；失败自动降级种子数据 |
| `src/lib/analytics.ts` | GA4 初始化与埋点（幂等，无 ID 时 no-op） |
| `src/lib/sentry.ts` | Sentry 初始化（无 DSN 时 no-op） |
| `src/lib/storage.ts` | localStorage 收藏（读/写均 try/catch） |
| `src/data/seed.ts` | 12 条种子 Prompt + 5 个分类（前端兜底） |
| `src/components/` | Header / PromptCard / CategoryFilter / SearchBar / Footer / Icons / States |
| `src/pages/` | HomePage / CategoryPage / PromptDetailPage / SubmitPage / SubscribePage |
| `workers/src/index.ts` | Hono 路由入口 + 输入校验 + 全局错误处理 |
| `workers/src/db.ts` | D1 数据访问层（snake_case → camelCase 映射） |
| `workers/src/cache.ts` | KV 缓存读写（TTL 5min 分类 / 2min 热门） |
| `workers/src/storage.ts` | R2 上传（类型/大小校验，生成唯一 key） |
| `workers/src/email.ts` | Resend 邮件（无 key 降级 skipped） |
| `workers/src/axiom.ts` | Axiom 日志（无 token 降级 no-op） |
| `workers/src/seed.ts` | D1 种子数据（幂等写入） |
| `workers/migrations/` | D1 schema 迁移 |

## 4. 关键设计决策

1. **前后端类型对齐**：D1 行是 snake_case，`db.ts` 统一映射为 camelCase 的 `Prompt`，前端无需感知存储细节。
2. **降级优先**：所有外部依赖（D1/KV/R2/Resend/Axiom/Sentry/GA）无配置时都自动 no-op，保证「无外部服务可浏览」与本地构建。
3. **缓存策略**：分类列表 KV TTL 300s，热门列表 TTL 120s；搜索与详情直连 D1，保证新鲜度。
4. **收藏本地化**：MVP 不做登录，收藏存 localStorage，后续可平滑迁移到账号体系。
5. **安全与校验**：所有写接口手写校验（长度、格式、白名单），避免依赖额外校验库。

## 5. 扩展点

- 全文搜索：D1 目前用 LIKE，可升级 Cloudflare D1 FTS5 或引入 Meilisearch/Typesense。
- Upstash：可将 KV 缓存层替换为 Upstash Redis（接口不变）。
- 登录/点赞服务端化：把 localStorage 收藏与 `POST /api/prompts/:id/like` 关联到用户。
- 图片处理：R2 上传后接 Cloudflare Images 做缩略图/WebP 转换。
