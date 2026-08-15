/**
 * cache.ts — Cloudflare KV 缓存工具
 * 用于缓存分类列表、热门 Prompts，减少 D1 读取压力。
 */

/** 各缓存键的 TTL（秒） */
export const CACHE_TTL = {
  categories: 300, // 5 分钟
  popular: 120,    // 2 分钟
} as const;

/** 拼接缓存键：cacheKey('prompts', 'popular', 'v1') => 'prompts:popular:v1' */
export function cacheKey(prefix: string, ...parts: Array<string | number | undefined>): string {
  const suffix = parts.filter((p) => p !== undefined && p !== '').join(':');
  return suffix ? `${prefix}:${suffix}` : prefix;
}

/** 读取缓存，解析失败视为 miss */
export async function getCached<T>(kv: KVNamespace, key: string): Promise<T | null> {
  try {
    const raw = await kv.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** 写入缓存，失败不阻塞主流程 */
export async function setCached<T>(
  kv: KVNamespace,
  key: string,
  value: T,
  ttlSeconds: number,
): Promise<void> {
  try {
    await kv.put(key, JSON.stringify(value), { expirationTtl: ttlSeconds });
  } catch {
    // 缓存写入失败不影响主流程
  }
}
