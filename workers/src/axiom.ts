/**
 * axiom.ts — Axiom 日志工具
 *
 * 未配置 AXIOM_TOKEN / AXIOM_DATASET 时自动降级为 no-op，
 * 保证本地开发 / 无外部服务时 Workers 也能正常构建与运行。
 */

export interface AxiomEntry {
  _time: string;
  service: string;
  environment: string;
  method: string;
  url: string;
  status: number;
  durationMs: number;
  userAgent: string;
}

/** HonoRequest 的最小形状，避免强依赖 */
interface RequestLike {
  method: string;
  url: string;
  header(name: string): string | undefined;
}

/** 构造一条请求日志 */
export function makeRequestEntry(
  req: RequestLike,
  status: number,
  durationMs: number,
  env: { ENVIRONMENT?: string },
): AxiomEntry {
  return {
    _time: new Date().toISOString(),
    service: 'prompt-hub-worker',
    environment: env.ENVIRONMENT ?? 'unknown',
    method: req.method,
    url: req.url,
    status,
    durationMs,
    userAgent: req.header('user-agent') ?? '',
  };
}

/**
 * 批量写入 Axiom dataset
 * 失败只打日志，绝不阻塞业务请求。
 */
export async function logToAxiom(
  env: { AXIOM_TOKEN?: string; AXIOM_DATASET?: string },
  entries: AxiomEntry[],
): Promise<void> {
  if (!env.AXIOM_TOKEN || !env.AXIOM_DATASET) return;
  try {
    await fetch(`https://api.axiom.co/v1/datasets/${env.AXIOM_DATASET}/ingest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.AXIOM_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(entries),
    });
  } catch (err) {
    console.error('[axiom] 日志上报失败（不阻塞请求）', err);
  }
}
