/**
 * email.ts — Resend 邮件工具
 *
 * 未配置 RESEND_API_KEY 时自动降级为 no-op（模拟模式），
 * 保证本地开发 / 无外部服务时 Workers 也能正常构建与运行。
 */
import { listSubscribers } from './db';

export interface EmailResult {
  ok: boolean;
  skipped: boolean;
  id?: string;
  error?: string;
}

/** Resend 免费额度默认发件人；生产环境建议换成自己的域名（如 notify@你的域名.com） */
function fromAddress(): string {
  return 'PromptHub <onboarding@resend.dev>';
}

/** 统一发送入口：无 key 直接返回 skipped */
async function send(env: { RESEND_API_KEY?: string }, payload: unknown): Promise<EmailResult> {
  if (!env.RESEND_API_KEY) {
    return { ok: true, skipped: true };
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return { ok: false, skipped: false, error: `Resend HTTP ${res.status}: ${await res.text()}` };
    }
    const json = (await res.json()) as { id?: string };
    return { ok: true, skipped: false, id: json.id };
  } catch (err) {
    return { ok: false, skipped: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** 发送订阅欢迎邮件 */
export async function sendWelcomeEmail(
  env: { RESEND_API_KEY?: string },
  email: string,
): Promise<EmailResult> {
  return send(env, {
    from: fromAddress(),
    to: [email],
    subject: '欢迎订阅 PromptHub',
    html: [
      '<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px">',
      '<h2 style="color:#4f46e5">欢迎订阅 PromptHub</h2>',
      '<p>你已成功订阅「AI 提示词收藏站」。每当有新的优质 Prompt 上线，',
      '我们都会第一时间邮件通知你。</p>',
      '<p style="color:#94a3b8;font-size:13px">—— PromptHub 团队</p>',
      '</div>',
    ].join(''),
  });
}

/** 新 Prompt 上线通知（演示版：只通知最新 20 位订阅者，避免批量超限） */
export async function sendNewPromptNotification(
  env: { RESEND_API_KEY?: string; DB?: D1Database },
  prompt: { id: string; title: string },
): Promise<EmailResult> {
  if (!env.RESEND_API_KEY || !env.DB) {
    return { ok: true, skipped: true };
  }
  const emails = await listSubscribers(env.DB, 20);
  if (emails.length === 0) {
    return { ok: true, skipped: true };
  }
  return send(env, {
    from: fromAddress(),
    to: emails,
    subject: `新 Prompt 上线：${prompt.title}`,
    html: [
      '<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px">',
      '<h2 style="color:#4f46e5">PromptHub 有新内容啦</h2>',
      `<p>新上线 Prompt：<strong>${prompt.title}</strong></p>`,
      `<p><a href="https://prompt-hub.pages.dev/prompt/${prompt.id}">立即查看 →</a></p>`,
      '<p style="color:#94a3b8;font-size:13px">—— PromptHub 团队</p>',
      '</div>',
    ].join(''),
  });
}
