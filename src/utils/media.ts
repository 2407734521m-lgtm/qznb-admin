import { supabase } from './supabase'

/**
 * 私有 bucket 签名 URL（口径与旧站 src/lib/media.ts 的 getSignedUrls 一致）：
 * createSignedUrls 有效期 3600 秒，同一资源在有效期内不重复签名；
 * 已是 http(s) 绝对地址的路径直接原样返回。
 */
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>()

export async function getSignedUrls(
  bucket: string,
  paths: Array<string | null | undefined>
): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => !!p && !/^https?:\/\//.test(p)))]
  const result: Record<string, string> = {}
  const missing: string[] = []
  const now = Date.now()
  unique.forEach((path) => {
    const cached = signedUrlCache.get(bucket + ':' + path)
    if (cached && cached.expiresAt > now + 60_000) result[path] = cached.url
    else missing.push(path)
  })
  if (missing.length) {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrls(missing, 3600)
    if (error) throw error
    ;(data ?? []).forEach((item) => {
      if (!item.path || !item.signedUrl) return
      result[item.path] = item.signedUrl
      signedUrlCache.set(bucket + ':' + item.path, { url: item.signedUrl, expiresAt: now + 3_500_000 })
    })
  }
  paths.forEach((path) => {
    if (path && /^https?:\/\//.test(path)) result[path] = path
  })
  return result
}

/** 单个路径的签名 URL；无路径或签名失败时返回 null，不抛错。 */
export async function getSignedUrl(bucket: string, path?: string | null): Promise<string | null> {
  if (!path) return null
  if (/^https?:\/\//.test(path)) return path
  try {
    const urls = await getSignedUrls(bucket, [path])
    return urls[path] ?? null
  } catch {
    return null
  }
}
