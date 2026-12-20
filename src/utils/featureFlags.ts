/**
 * 全站功能开关共享常量（V2 重组抽取）。
 *
 * 原在 src/views/admin/settings/index.vue 内联定义（key / 文案与旧站
 * FEATURE_FLAGS 一字不差）；抽到这里后设置页与功能开关中心页共用同一份，
 * 两处行为一字不改。开关状态存在 site_settings，键为 `feature_<key>`，
 * 值为 'true' / 'false'（缺键视为开放）。
 */

export const FEATURE_FLAGS = [
  { key: 'posts', label: '动态与日常发帖', detail: '暂停新帖子发布；已有内容仍可浏览。' },
  { key: 'comments', label: '评论与回复', detail: '暂停新评论提交；已有评论仍可浏览。' },
  { key: 'likes', label: '点赞', detail: '暂停新增点赞；已有点赞保留，成员仍可取消自己的点赞。' },
  { key: 'albums', label: '创建相册', detail: '暂停创建新相册。' },
  { key: 'album_photos', label: '相册照片上传', detail: '暂停向相册添加新照片。' },
  { key: 'media_uploads', label: '共享媒体上传', detail: '暂停动态、日常、相册及表白墙等共享媒体存储桶的新上传。' },
  { key: 'video_uploads', label: '视频上传', detail: '暂停 videos 存储桶的新上传；已有视频仍可读取。' },
  { key: 'chat', label: '私聊消息', detail: '暂停发送新私聊消息及聊天附件；历史消息仍可查看。' },
  { key: 'greetings', label: '留言功能', detail: '暂停发布新留言。' },
  { key: 'love_wall', label: '表白墙', detail: '暂停发布表白、评论及相关媒体提交。' },
  { key: 'songs', label: '歌声墙', detail: '暂停发布新歌声内容。' },
  { key: 'board_posts', label: '普通公告留言', detail: '暂停成员发布普通留言；管理员公告不受影响。' }
] as const

export type FeatureFlagDef = (typeof FEATURE_FLAGS)[number]
export type FeatureFlagKey = FeatureFlagDef['key']

/** 按 key 取开关定义；未收录返回 undefined。 */
export function featureFlagDef(key: string): FeatureFlagDef | undefined {
  return FEATURE_FLAGS.find((item) => item.key === key)
}
