-- ============================================================
-- PromptHub D1 初始化 schema (migration 0001)
-- 执行方式：cd workers && pnpm db:migrate
-- ============================================================

-- Prompts 表：AI 提示词主表
CREATE TABLE IF NOT EXISTS prompts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  content    TEXT NOT NULL,
  category   TEXT NOT NULL,
  author     TEXT NOT NULL DEFAULT '匿名',
  cover_url  TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  likes      INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_prompts_category ON prompts(category);
CREATE INDEX IF NOT EXISTS idx_prompts_created_at ON prompts(created_at);
CREATE INDEX IF NOT EXISTS idx_prompts_title ON prompts(title);

-- 订阅者表：新 Prompt 邮件通知
CREATE TABLE IF NOT EXISTS subscribers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  email      TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  confirmed  INTEGER NOT NULL DEFAULT 0
);

-- 分类表：slug 为前端路由与 API 参数
CREATE TABLE IF NOT EXISTS categories (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  slug  TEXT NOT NULL UNIQUE,
  name  TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0
);
