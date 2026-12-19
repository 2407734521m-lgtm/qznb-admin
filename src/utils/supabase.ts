import { createClient } from '@supabase/supabase-js'

const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

// 同源接口（照搬主站 src/lib/supabase.ts 的判断）：在 qianzhi.pw /
// www.qianzhi.pw / admin.qianzhi.pw 上时，接口走本站的 /api（Cloudflare
// 路由到 qznb-api），和页面同源，不再发跨域预检请求。其他域名（如
// GitHub Pages 预览）没有 /api 路由，仍走环境变量里的地址。
const host = window.location.hostname.toLowerCase()
const sameOriginApi =
  host === 'qianzhi.pw' || host === 'www.qianzhi.pw' || host === 'admin.qianzhi.pw'
    ? window.location.origin + '/api'
    : undefined

export const supabaseBaseUrl =
  (window as unknown as { __SUPABASE_URL?: string }).__SUPABASE_URL ||
  sameOriginApi ||
  envUrl
export const supabaseAnonKey = key
export const configured = Boolean(supabaseBaseUrl && key)

// 管理后台用独立的会话存储键（与旧 React 后台一致：qznb-admin-auth-v1），
// 域名切过去后会话可延续，且不碰主站成员的会话。
export const supabase = createClient(supabaseBaseUrl ?? 'http://localhost', key ?? 'missing', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey: 'qznb-admin-auth-v1'
  }
})
