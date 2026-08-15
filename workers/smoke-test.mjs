/**
 * smoke-test.mjs — PromptHub Worker 冒烟测试（miniflare 3 API）
 * 运行：node smoke-test.mjs
 * 验证：/api/health、/api/categories、/api/prompts、POST /api/prompts 输入校验
 */
import { Miniflare } from 'miniflare';
import { readFileSync } from 'node:fs';

// 内存版绑定：D1 / KV / R2 全部用本地模拟
const mf = new Miniflare({
  modules: true,
  scriptPath: './.smoke/worker.mjs',
  compatibilityDate: '2024-08-01',
  bindings: {
    RESEND_API_KEY: '',
    AXIOM_TOKEN: '',
    AXIOM_DATASET: 'prompt-hub-test',
    ENVIRONMENT: 'test',
  },
  d1Databases: ['DB'],
  kvNamespaces: ['CACHE'],
  r2Buckets: ['ASSETS'],
});

// 在内存 D1 上执行 migration（建表）——miniflare D1 无 exec，先逐行去注释再按分号拆成单语句 batch 执行
const db = await mf.getD1Database('DB');
const sql = readFileSync('./migrations/0001_init.sql', 'utf8')
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n');
const statements = sql
  .split(';')
  .map((s) => s.trim())
  .filter((s) => s.length > 0);
await db.batch(statements.map((s) => db.prepare(s)));

const results = [];
async function check(name, fn) {
  try {
    const r = await fn();
    results.push({ name, pass: true, detail: r });
    console.log(`✅ ${name} → ${r}`);
  } catch (e) {
    results.push({ name, pass: false, detail: e.message });
    console.log(`❌ ${name} → ${e.message}`);
  }
}

// 1. 健康检查
await check('GET /api/health', async () => {
  const res = await mf.dispatchFetch('http://localhost/api/health');
  if (res.status !== 200) throw new Error(`status ${res.status}`);
  const body = await res.json();
  return `ok=${body.ok} service=${body.service}`;
});

// 2. 分类列表（空库时用种子兜底）
await check('GET /api/categories', async () => {
  const res = await mf.dispatchFetch('http://localhost/api/categories');
  if (res.status !== 200) throw new Error(`status ${res.status}`);
  const body = await res.json();
  if (!body.data || body.data.length === 0) throw new Error('空分类');
  return `${body.data.length} 个分类 (${body.data.map((c) => c.slug).join(',')})`;
});

// 3. Prompt 列表（空库自动 seed）
await check('GET /api/prompts', async () => {
  const res = await mf.dispatchFetch('http://localhost/api/prompts?limit=5');
  if (res.status !== 200) throw new Error(`status ${res.status}`);
  const body = await res.json();
  if (!body.data) throw new Error('无 data');
  return `${body.data.length} 条 (seed 后)`;
});

// 4. 热门排序
await check('GET /api/prompts?sort=hot', async () => {
  const res = await mf.dispatchFetch('http://localhost/api/prompts?sort=hot&limit=3');
  if (res.status !== 200) throw new Error(`status ${res.status}`);
  const body = await res.json();
  return `${body.data.length} 条热门`;
});

// 5. 提交 Prompt（合法）
await check('POST /api/prompts (合法)', async () => {
  const res = await mf.dispatchFetch('http://localhost/api/prompts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: '冒烟测试 Prompt',
      content: '这是一条测试内容',
      category: 'writing',
      author: 'QA 严过关',
    }),
  });
  if (res.status !== 201) throw new Error(`status ${res.status}`);
  const body = await res.json();
  return `id=${body.data.id}`;
});

// 6. 提交 Prompt（非法分类 → 应 400）
await check('POST /api/prompts (非法分类→400)', async () => {
  const res = await mf.dispatchFetch('http://localhost/api/prompts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'x', content: 'y', category: 'bad-cat' }),
  });
  if (res.status !== 400) throw new Error(`期望 400 实际 ${res.status}`);
  return '正确拒绝';
});

// 7. 订阅（合法邮箱）
await check('POST /api/subscribe (合法)', async () => {
  const res = await mf.dispatchFetch('http://localhost/api/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'qa@example.com' }),
  });
  if (res.status !== 201 && res.status !== 200) throw new Error(`status ${res.status}`);
  const body = await res.json();
  return body.message;
});

// 8. 订阅（非法邮箱 → 400）
await check('POST /api/subscribe (非法→400)', async () => {
  const res = await mf.dispatchFetch('http://localhost/api/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email' }),
  });
  if (res.status !== 400) throw new Error(`期望 400 实际 ${res.status}`);
  return '正确拒绝';
});

// 9. 详情（不存在 → 404）
await check('GET /api/prompts/99999 (不存在→404)', async () => {
  const res = await mf.dispatchFetch('http://localhost/api/prompts/99999');
  if (res.status !== 404) throw new Error(`期望 404 实际 ${res.status}`);
  return '正确返回 404';
});

// 10. 未知路由 → 404
await check('GET /api/unknown (→404)', async () => {
  const res = await mf.dispatchFetch('http://localhost/api/nope');
  if (res.status !== 404) throw new Error(`期望 404 实际 ${res.status}`);
  return '正确返回 404';
});

await mf.dispose();

const failed = results.filter((r) => !r.pass);
console.log(`\n===== 冒烟测试结果: ${results.length - failed.length}/${results.length} 通过 =====`);
if (failed.length > 0) {
  console.log('失败项:', failed.map((f) => f.name).join(' | '));
  process.exit(1);
}
console.log('IS_PASS: YES');
