/**
 * storage.ts — Cloudflare R2 图片上传工具
 * 用于头像 / 封面图上传，返回可公开访问的 /api/files/:key 地址。
 */

export interface UploadResult {
  key: string;
  url: string;
}

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);
const MAX_SIZE = 5 * 1024 * 1024; // 5MB

/** MIME 类型 -> 文件扩展名 */
function extOf(mime: string): string {
  const map: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/avif': 'avif',
  };
  return map[mime] ?? 'bin';
}

/**
 * 上传图片到 R2
 * 校验：必须是允许的图片类型、大小不超过 5MB。
 */
export async function uploadImage(bucket: R2Bucket, file: File): Promise<UploadResult> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('仅支持 PNG / JPG / WebP / GIF / AVIF 图片');
  }
  if (file.size > MAX_SIZE) {
    throw new Error('图片大小不能超过 5MB');
  }

  const key = `uploads/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extOf(file.type)}`;
  const data = await file.arrayBuffer();
  await bucket.put(key, data, { httpMetadata: { contentType: file.type } });

  return { key, url: `/api/files/${key}` };
}
