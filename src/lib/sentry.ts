/**
 * sentry.ts — 前端 Sentry 初始化
 *
 * 未配置 VITE_SENTRY_DSN 时静默跳过，不影响本地开发与构建。
 */
import * as Sentry from '@sentry/react';

/** 初始化 Sentry（幂等） */
export function initSentry(): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    tracesSampleRate: 0.2,
  });
}
