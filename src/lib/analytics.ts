/**
 * analytics.ts — Google Analytics 4 埋点
 *
 * 未配置 VITE_GA_MEASUREMENT_ID 时所有函数自动 no-op。
 * 动态注入 gtag 脚本，避免在 index.html 写死第三方依赖。
 */

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

const GA_ID = import.meta.env.VITE_GA_MEASUREMENT_ID;

let initialized = false;

/** 初始化 GA4（幂等） */
export function initAnalytics(): void {
  if (!GA_ID || initialized || typeof window === 'undefined') return;
  initialized = true;

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(script);

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag(...args: unknown[]) {
    window.dataLayer?.push(args);
  };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID);
}

/** 页面浏览埋点（SPA 路由切换时调用） */
export function trackPageView(path: string): void {
  if (!GA_ID || !window.gtag) return;
  window.gtag('event', 'page_view', {
    page_path: path,
    page_location: window.location.href,
    page_title: document.title,
  });
}

/** 自定义事件埋点 */
export function trackEvent(name: string, params: Record<string, unknown> = {}): void {
  if (!GA_ID || !window.gtag) return;
  window.gtag('event', name, params);
}
