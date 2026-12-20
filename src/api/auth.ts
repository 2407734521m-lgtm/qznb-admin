import request from '@/utils/http'
import { supabase } from '@/utils/supabase'

/**
 * 登录（旧演示接口，已停用：新后台登录走 Supabase，见登录页）。
 * 保留导出仅为兼容未搬迁的示例页类型检查， reachable 路由不再调用。
 * @param params 登录参数
 * @returns 登录响应
 */
export function fetchLogin(params: Api.Auth.LoginParams) {
  return request.post<Api.Auth.LoginResponse>({
    url: '/api/auth/login',
    params
  })
}

/**
 * 获取用户信息（真实数据，不再走演示接口）。
 * 从 Supabase 会话取当前用户，my_role 决定管理角色：
 * super_admin 对应 R_SUPER，admin 对应 R_ADMIN；其余角色拿不到菜单。
 */
export async function fetchGetUserInfo(): Promise<Api.Auth.UserInfo> {
  const {
    data: { user }
  } = await supabase.auth.getUser()
  if (!user) throw new Error('未登录')

  const { data: role } = await supabase.rpc('my_role')
  const roles = role === 'super_admin' ? ['R_SUPER'] : role === 'admin' ? ['R_ADMIN'] : []

  let userName = user.email ?? ''
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name, username, avatar_path')
    .eq('id', user.id)
    .maybeSingle()
  if (profile?.username) userName = profile.username as string

  return {
    buttons: [],
    roles,
    userId: user.id,
    userName,
    email: user.email ?? '',
    avatar: (profile?.avatar_path as string | null) ?? undefined
  }
}
