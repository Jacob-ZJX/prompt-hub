/**
 * index.ts — PromptHub Worker 入口（Hono）
 *
 * 路由一览：
 *   GET  /api/health                    健康检查
 *   GET  /api/categories                分类列表（KV 缓存 5 分钟）
 *   GET  /api/prompts?category=&q=&sort=&limit=  Prompt 列表（支持分类/搜索/排序，热门走 KV 缓存）
 *   GET  /api/prompts/:id               Prompt 详情
 *   POST /api/prompts                   提交新 Prompt（输入校验 + 写 D1 + 新 Prompt 邮件通知）
 *   POST /api/prompts/:id/like          点赞 +1
 *   POST /api/subscribe                 邮箱订阅（写 D1 + Resend 欢迎邮件，无 key 时 no-op）
 *   POST /api/upload                    R2 图片上传
 *   GET  /api/files/*                   R2 文件访问
 *   POST /api/admin/seed                手动触发种子数据（幂等）
 *
 * 所有请求经 axiom.ts 记录日志（无 AXIOM_TOKEN 时 no-op）。
 * D1 / KV / R2 通过 wrangler.toml 的 env.DB / env.CACHE / env.ASSETS 绑定注入。
 */
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { cacheKey, getCached, setCached } from './cache';
import {
  addSubscriber,
  createPrompt,
  getPromptById,
  incrementPromptLikes,
  listCategories,
  listPrompts,
  type Category,
  type Prompt,
} from './db';
import { uploadImage } from './storage';
import { sendNewPromptNotification, sendWelcomeEmail } from './email';
import { logToAxiom, makeRequestEntry } from './axiom';
import { seedCategories, seedDatabase } from './seed';

/** wrangler.toml 绑定的环境变量 */
export interface Env {
  DB: D1Database;
  CACHE: KVNamespace;
  ASSETS: R2Bucket;
  RESEND_API_KEY: string;
  AXIOM_TOKEN: string;
  AXIOM_DATASET: string;
  ENVIRONMENT: string;
}

const app = new Hono<{ Bindings: Env }>();

// ---------- 中间件：CORS ----------
app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  }),
);

// ---------- 中间件：Axiom 请求日志（无 token 时自动 no-op） ----------
app.use('*', async (c, next) => {
  const start = Date.now();
  await next();
  const status = c.res.status;
  await logToAxiom(c.env, [makeRequestEntry(c.req, status, Date.now() - start, c.env)]);
});

// ---------- 输入校验工具 ----------
const ALLOWED_CATEGORIES = new Set(['writing', 'coding', 'painting', 'data', 'office']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isEmail(value: unknown): value is string {
  return typeof value === 'string' && EMAIL_RE.test(value);
}

/** 清洗文本：必须是字符串、trim 后非空且不超过最大长度 */
function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text.length === 0 || text.length > maxLength) return null;
  return text;
}

/** 若 D1 为空则写入种子数据（幂等），保证首次部署即可浏览 */
async function ensureSeeded(env: Env): Promise<void> {
  try {
    await seedDatabase(env.DB);
  } catch (err) {
    console.error('[prompt-hub] 种子数据写入失败（不阻塞请求）', err);
  }
}

// ---------- 健康检查 ----------
app.get('/api/health', (c) =>
  c.json({ ok: true, service: 'prompt-hub-worker', time: new Date().toISOString() }),
);

// ---------- 分类列表（KV 缓存，D1 失败时用种子分类兜底） ----------
app.get('/api/categories', async (c) => {
  const key = cacheKey('categories', 'v1');
  const cached = await getCached<Category[]>(c.env.CACHE, key);
  if (cached && cached.length > 0) {
    return c.json({ data: cached, source: 'cache' });
  }

  let cats: Category[];
  try {
    cats = await listCategories(c.env.DB);
  } catch (err) {
    console.error('[categories] D1 读取失败，使用种子分类兜底', err);
    cats = seedCategories();
  }
  if (cats.length === 0) cats = seedCategories();

  await setCached(c.env.CACHE, key, cats, 300);
  return c.json({ data: cats, source: 'db' });
});

// ---------- Prompt 列表（分类 / 搜索 / 排序） ----------
app.get('/api/prompts', async (c) => {
  const q = c.req.query('q');
  const category = c.req.query('category');
  // 兼容 new|hot 与 latest|popular 两种排序写法
  const rawSort = c.req.query('sort') ?? 'latest';
  const sort: 'popular' | 'latest' =
    rawSort === 'hot' || rawSort === 'popular' ? 'popular' : 'latest';
  const limit = Number(c.req.query('limit') ?? '12');

  // 热门列表（无筛选条件）走 KV 缓存 2 分钟
  if (!q && !category && sort === 'popular') {
    const key = cacheKey('prompts', 'popular', 'v1');
    const cached = await getCached<Prompt[]>(c.env.CACHE, key);
    if (cached && cached.length > 0) {
      return c.json({ data: cached, source: 'cache' });
    }
    let rows = await listPrompts(c.env.DB, { sort: 'popular', limit });
    if (rows.length === 0) {
      await ensureSeeded(c.env);
      rows = await listPrompts(c.env.DB, { sort: 'popular', limit });
    }
    await setCached(c.env.CACHE, key, rows, 120);
    return c.json({ data: rows, source: 'db' });
  }

  let rows = await listPrompts(c.env.DB, { q, category, sort, limit });
  // 空库兜底：无筛选时自动写入种子数据
  if (rows.length === 0 && !q && !category) {
    await ensureSeeded(c.env);
    rows = await listPrompts(c.env.DB, { sort, limit });
  }
  return c.json({ data: rows, source: 'db' });
});

// ---------- Prompt 详情 ----------
app.get('/api/prompts/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ error: '无效的 Prompt id' }, 400);
  }
  const prompt = await getPromptById(c.env.DB, id);
  if (!prompt) {
    return c.json({ error: 'Prompt 不存在' }, 404);
  }
  return c.json({ data: prompt });
});

// ---------- 提交新 Prompt ----------
app.post('/api/prompts', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: '请求体必须是合法的 JSON' }, 400);
  }

  const input = body as Record<string, unknown>;
  const title = cleanText(input.title, 100);
  const content = cleanText(input.content, 20000);
  const category = cleanText(input.category, 50);
  const author = cleanText(input.author, 50) ?? '匿名';
  const coverUrl = typeof input.coverUrl === 'string' ? input.coverUrl.slice(0, 500) : undefined;

  if (!title || !content || !category) {
    return c.json({ error: 'title / content / category 为必填字段' }, 400);
  }
  if (!ALLOWED_CATEGORIES.has(category)) {
    return c.json({ error: 'category 只能是 writing / coding / painting / data / office' }, 400);
  }

  const prompt = await createPrompt(c.env.DB, { title, content, category, author, coverUrl });
  // 新 Prompt 邮件通知（未配置 Resend key 时自动跳过）
  await sendNewPromptNotification(c.env, prompt);
  return c.json({ data: prompt, message: '提交成功' }, 201);
});

// ---------- 点赞 ----------
app.post('/api/prompts/:id/like', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ error: '无效的 Prompt id' }, 400);
  }
  const likes = await incrementPromptLikes(c.env.DB, id);
  if (likes === null) {
    return c.json({ error: 'Prompt 不存在' }, 404);
  }
  return c.json({ data: { id: String(id), likes } });
});

// ---------- 邮箱订阅 ----------
app.post('/api/subscribe', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: '请求体必须是合法的 JSON' }, 400);
  }

  const email =
    typeof (body as Record<string, unknown>).email === 'string'
      ? ((body as Record<string, unknown>).email as string).trim()
      : '';
  if (!isEmail(email)) {
    return c.json({ error: '邮箱格式不正确' }, 400);
  }

  try {
    await addSubscriber(c.env.DB, email);
  } catch {
    // 唯一约束冲突 = 已订阅过
    return c.json({ data: { email, alreadySubscribed: true }, message: '该邮箱已订阅过' }, 200);
  }

  const mailResult = await sendWelcomeEmail(c.env, email);
  return c.json(
    {
      data: { email, emailSent: mailResult.ok && !mailResult.skipped },
      message: '订阅成功',
    },
    201,
  );
});

// ---------- R2 图片上传 ----------
app.post('/api/upload', async (c) => {
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: '请使用 multipart/form-data 上传' }, 400);
  }

  const file = form.get('file');
  if (typeof file === 'string' || !file) {
    return c.json({ error: '缺少 file 字段' }, 400);
  }

  try {
    const result = await uploadImage(c.env.ASSETS, file);
    return c.json({ data: result }, 201);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '上传失败' }, 400);
  }
});

// ---------- R2 文件访问 ----------
app.get('/api/files/*', async (c) => {
  const key = c.req.path.split('/api/files/')[1] ?? '';
  if (!key) {
    return c.json({ error: '缺少文件 key' }, 400);
  }
  const obj = await c.env.ASSETS.get(key);
  if (!obj) {
    return c.json({ error: '文件不存在' }, 404);
  }
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('etag', obj.httpEtag);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  return new Response(obj.body, { headers });
});

// ---------- 手动触发种子数据（幂等） ----------
app.post('/api/admin/seed', async (c) => {
  const result = await seedDatabase(c.env.DB);
  return c.json({ data: result, message: '种子数据初始化完成（幂等）' });
});

// ---------- 全局错误处理 ----------
app.onError((err, c) => {
  console.error('[prompt-hub] 未捕获异常:', err);
  return c.json({ error: '服务器内部错误' }, 500);
});

app.notFound((c) => c.json({ error: '接口不存在' }, 404));

export default app;
