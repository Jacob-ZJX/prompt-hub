/**
 * db.ts — D1 数据访问层
 *
 * 所有 SQL 操作集中在这里，路由层只调用这些函数。
 * 注意：D1 返回的行是 snake_case，对外统一映射为 camelCase。
 */

export interface Prompt {
  id: string;
  title: string;
  content: string;
  category: string;
  author: string;
  coverUrl: string | null;
  createdAt: string;
  likes: number;
}

export interface Category {
  slug: string;
  name: string;
  count: number;
}

export interface PromptInput {
  title: string;
  content: string;
  category: string;
  author: string;
  coverUrl?: string;
}

export interface ListPromptsOptions {
  q?: string;
  category?: string;
  sort?: 'popular' | 'latest';
  limit?: number;
}

/** 把 D1 的 snake_case 行映射为前端友好的 camelCase 对象 */
function mapPrompt(row: Record<string, unknown>): Prompt {
  return {
    id: String(row.id),
    title: String(row.title),
    content: String(row.content),
    category: String(row.category),
    author: String(row.author ?? '匿名'),
    coverUrl: row.cover_url ? String(row.cover_url) : null,
    createdAt: String(row.created_at),
    likes: Number(row.likes ?? 0),
  };
}

/** 安全地把 all() 结果转成行数组 */
function toRows(results: unknown): Array<Record<string, unknown>> {
  return Array.isArray(results) ? (results as Array<Record<string, unknown>>) : [];
}

/**
 * 查询 Prompt 列表
 * - q: 关键词 LIKE 搜索（标题 + 内容）
 * - category: 分类 slug 过滤
 * - sort: popular 按点赞排序 / latest 按时间排序
 */
export async function listPrompts(
  db: D1Database,
  opts: ListPromptsOptions = {},
): Promise<Prompt[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (opts.category) {
    conditions.push('category = ?');
    params.push(opts.category);
  }
  if (opts.q) {
    conditions.push('(title LIKE ? OR content LIKE ?)');
    const kw = `%${opts.q}%`;
    params.push(kw, kw);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const order = opts.sort === 'popular' ? 'ORDER BY likes DESC' : 'ORDER BY created_at DESC';
  const limit = Math.min(Math.max(opts.limit ?? 12, 1), 100);

  const sql = `SELECT * FROM prompts ${where} ${order} LIMIT ${limit}`;
  const { results } = await db.prepare(sql).bind(...params).all();
  return toRows(results).map(mapPrompt);
}

/** 按 id 查询单个 Prompt */
export async function getPromptById(db: D1Database, id: number): Promise<Prompt | null> {
  const row = (await db.prepare('SELECT * FROM prompts WHERE id = ?').bind(id).first()) as
    | Record<string, unknown>
    | null;
  return row ? mapPrompt(row) : null;
}

/** 查询分类列表 */
export async function listCategories(db: D1Database): Promise<Category[]> {
  const { results } = await db.prepare('SELECT slug, name, count FROM categories ORDER BY id ASC').all();
  return toRows(results).map((row) => ({
    slug: String(row.slug),
    name: String(row.name),
    count: Number(row.count ?? 0),
  }));
}

/** 新增 Prompt，并同步分类计数 */
export async function createPrompt(db: D1Database, input: PromptInput): Promise<Prompt> {
  const createdAt = new Date().toISOString();
  const result = await db
    .prepare(
      'INSERT INTO prompts (title, content, category, author, cover_url, created_at, likes) VALUES (?, ?, ?, ?, ?, ?, 0)',
    )
    .bind(input.title, input.content, input.category, input.author, input.coverUrl ?? null, createdAt)
    .run();

  await db.prepare('UPDATE categories SET count = count + 1 WHERE slug = ?').bind(input.category).run();

  const id = Number(result.meta.last_row_id);
  return {
    id: String(id),
    title: input.title,
    content: input.content,
    category: input.category,
    author: input.author,
    coverUrl: input.coverUrl ?? null,
    createdAt,
    likes: 0,
  };
}

/** 新增订阅者（email 唯一约束冲突时抛错，由调用方处理） */
export async function addSubscriber(db: D1Database, email: string): Promise<void> {
  await db
    .prepare('INSERT INTO subscribers (email, created_at, confirmed) VALUES (?, ?, 0)')
    .bind(email, new Date().toISOString())
    .run();
}

/** 查询最新订阅者邮箱（演示版最多取 20 个） */
export async function listSubscribers(db: D1Database, limit = 20): Promise<string[]> {
  const { results } = await db
    .prepare('SELECT email FROM subscribers ORDER BY id DESC LIMIT ?')
    .bind(limit)
    .all();
  return toRows(results).map((row) => String(row.email));
}

/** 点赞 +1，返回最新点赞数；Prompt 不存在返回 null */
export async function incrementPromptLikes(db: D1Database, id: number): Promise<number | null> {
  const row = (await db.prepare('SELECT likes FROM prompts WHERE id = ?').bind(id).first()) as
    | Record<string, unknown>
    | null;
  if (!row) return null;
  const next = Number(row.likes ?? 0) + 1;
  await db.prepare('UPDATE prompts SET likes = ? WHERE id = ?').bind(next, id).run();
  return next;
}
