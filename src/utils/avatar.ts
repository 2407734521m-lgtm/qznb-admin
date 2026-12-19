import { supabase } from '@/utils/supabase'

/**
 * 头像地址解析（口径与主站一致）：
 * avatars 桶是私有桶，显示走 1 小时签名 URL，不用公开地址；
 * 主站现行代码里没有 thumbPathFor / _128 小图口径（头像原图直出），
 * 新后台只做上传原图 + 更新 avatar_path，显示同样走签名 URL。
 */
export async function resolveAvatarUrl(path?: string | null): Promise<string | null> {
  if (!path) return null
  if (/^https?:\/\//.test(path)) return path
  const { data, error } = await supabase.storage.from('avatars').createSignedUrl(path, 3600)
  if (error || !data?.signedUrl) return null
  return data.signedUrl
}
