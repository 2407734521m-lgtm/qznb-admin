<template>
  <div class="admin-settings-page">
    <div class="settings-layout">
      <nav class="settings-nav art-card" aria-label="设置分组">
        <button
          v-for="g in SETTING_GROUPS"
          :key="g.id"
          type="button"
          :aria-current="activeGroup === g.id ? 'page' : undefined"
          :class="{ 'is-active': activeGroup === g.id }"
          @click="scrollToGroup(g.id)"
        >
          {{ g.label }}
        </button>
      </nav>

      <div class="settings-main">
        <!-- 外观壁纸：旧站 AdminWallpaperSettings.tsx 全量搬迁。
             site_settings.admin_wallpaper，预设三款 + 自定义图片上传到 site-assets/admin-wallpapers/。
             注意：新壳目前还没有消费 qz:admin-wallpaper-changed 事件的逻辑，
             保存成功后只落库 + 发事件，壁纸在新壳视觉上生效需壳侧接线（见文件底注释）。 -->
        <section id="set-wallpaper" class="art-card p-5 mb-4">
          <div class="flex-cb mb-2">
            <div>
              <h3 class="text-base font-bold">后台壁纸</h3>
              <p class="text-xs text-g-500 mt-1">为所有管理员统一设置后台背景。只影响管理员控制台，不会改变普通用户页面。</p>
            </div>
            <ElTag type="info">管理员共享</ElTag>
          </div>

          <div class="wallpaper-preview-wrap">
            <div class="wallpaper-preview" :class="{ 'has-preview': !!previewBackground }" :style="previewBackground ? { backgroundImage: previewBackground } : undefined">
              <div class="wallpaper-preview-top">
                <span class="wallpaper-preview-mark">Q</span>
                <span>管理控制台</span>
                <span class="wallpaper-preview-pill">预览</span>
              </div>
              <div class="wallpaper-preview-content">
                <div class="wallpaper-preview-card">
                  <small>运营概览</small>
                  <strong>欢迎回来，管理员</strong>
                  <span>清晰 · 简洁 · 轻量</span>
                </div>
                <div class="wallpaper-preview-stats"><i /><i /><i /></div>
              </div>
            </div>
            <p class="text-xs text-g-500 mt-2">预览仅展示壁纸与面板的叠加效果；上传后会自动降低图片亮度，确保文字和数据卡片清晰可读。</p>
          </div>

          <div class="mt-4">
            <div class="text-xs text-g-500 mb-2">预设背景</div>
            <div class="wallpaper-presets">
              <button
                v-for="preset in WALLPAPER_PRESETS"
                :key="preset.id"
                type="button"
                class="wallpaper-preset"
                :class="{ 'is-selected': draft.type === 'preset' && draft.id === preset.id }"
                :aria-pressed="draft.type === 'preset' && draft.id === preset.id"
                @click="choosePreset(preset.id)"
              >
                <span class="wallpaper-preset-swatch" :style="{ backgroundImage: preset.background }" />
                <strong>{{ preset.label }}</strong>
                <small>{{ preset.description }}</small>
              </button>
            </div>
          </div>

          <div class="wallpaper-upload-row mt-4">
            <div>
              <strong class="text-sm">使用自己的图片</strong>
              <p class="text-xs text-g-500 mt-1">支持 JPG、PNG、WebP、AVIF，最大 5 MB。图片上传到现有 site-assets 存储桶，上传前压到最宽 1600。</p>
            </div>
            <label class="wallpaper-upload-button">
              选择图片
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                :disabled="wallpaperSaving"
                @change="onWallpaperFile"
              />
            </label>
          </div>
          <p v-if="wallpaperFile" class="text-xs mt-2">已选择：{{ wallpaperFile.name }}</p>
          <p v-else-if="draft.type === 'image' && !wallpaperFile && currentWallpaper.type === 'image'" class="text-xs mt-2">当前图片壁纸已选中。</p>

          <div class="flex gap-2 mt-4">
            <ElButton :disabled="wallpaperSaving || (draft.type === 'none' && !wallpaperFile)" @click="resetWallpaperDraft">恢复默认背景</ElButton>
            <ElButton type="primary" :loading="wallpaperSaving" :disabled="wallpaperLoading || !wallpaperDirty" @click="() => void saveWallpaper()">保存并应用</ElButton>
          </div>
          <p v-if="wallpaperLoading" class="text-xs text-g-500 mt-2">正在读取当前后台壁纸…</p>
        </section>

        <!-- 站点设置 -->
        <section id="set-site" class="art-card p-5 mb-4">
          <h3 class="text-base font-bold mb-4">全站设置</h3>

          <label class="field-label">网站标题</label>
          <div class="field-row">
            <ElInput v-model="vals.site_title" />
            <ElButton size="small" :loading="!!savingKeys.site_title" @click="() => void saveSetting('site_title', vals.site_title ?? '')">保存</ElButton>
          </div>
          <label class="field-label">副标题</label>
          <div class="field-row">
            <ElInput v-model="vals.site_subtitle" />
            <ElButton size="small" :loading="!!savingKeys.site_subtitle" @click="() => void saveSetting('site_subtitle', vals.site_subtitle ?? '')">保存</ElButton>
          </div>

          <div class="setting-row">
            <span class="text-sm">注册强制邀请码</span>
            <ElButton size="small" :type="vals.require_invite === 'true' ? 'primary' : 'default'" :loading="!!savingKeys.require_invite" @click="() => void saveSetting('require_invite', vals.require_invite === 'true' ? 'false' : 'true')">
              {{ vals.require_invite === 'true' ? '开' : '关' }}
            </ElButton>
          </div>

          <div class="setting-row">
            <div>
              <div class="text-sm font-bold">关闭登录入口</div>
              <p class="text-xs text-g-500 mt-1">关闭后，未登录访客不能从网站登录或注册；已有账号不会被强制退出。</p>
            </div>
            <ElButton size="small" :type="vals.close_login_entry === 'true' ? 'danger' : 'default'" :loading="!!savingKeys.close_login_entry" @click="() => void toggleCloseLogin()">
              {{ vals.close_login_entry === 'true' ? '已关闭' : '开放中' }}
            </ElButton>
          </div>

          <div class="setting-row">
            <div>
              <div class="text-sm font-bold">跳过登录界面（访客浏览）</div>
              <p class="text-xs text-g-500 mt-1">访客仅能查看公开首页与管理员公告，不会获得成员身份，也不能写入内容。</p>
            </div>
            <ElButton size="small" :type="vals.skip_login_screen === 'true' ? 'primary' : 'default'" :loading="!!savingKeys.skip_login_screen" @click="() => void toggleSkipLogin()">
              {{ vals.skip_login_screen === 'true' ? '开启' : '关闭' }}
            </ElButton>
          </div>

          <div class="setting-row">
            <div>
              <div class="text-sm font-bold">维护模式</div>
              <p class="text-xs text-g-500 mt-1">开启后，主站访客进入维护页；管理员仍可从独立后台继续管理。</p>
              <p class="text-xs mt-1" :class="vals.maintenance === 'true' ? 'text-danger' : 'text-ok'">
                {{ vals.maintenance === 'true' ? '当前：维护中' : '当前：正常开放' }}
              </p>
            </div>
            <ElSwitch
              :model-value="vals.maintenance === 'true'"
              :disabled="!!savingKeys.maintenance"
              :loading="!!savingKeys.maintenance"
              active-text="已开启"
              inactive-text="已关闭"
              @change="() => void toggleMaintenance()"
            />
          </div>

          <div class="setting-row setting-row--nested">
            <div>
              <div class="text-sm font-bold">允许访客使用临时通行码</div>
              <p class="text-xs text-g-500 mt-1">关闭时，维护页不再显示六位数验证码入口；只有管理员能从独立后台进入。需要临时放行访客时再打开。</p>
              <p class="text-xs mt-1">{{ vals.maintenance_access_codes_enabled === 'true' ? '当前：允许临时访问' : '当前：不开放临时访问' }}</p>
            </div>
            <ElSwitch
              :model-value="vals.maintenance_access_codes_enabled === 'true'"
              :disabled="!!savingKeys.maintenance_access_codes_enabled"
              :loading="!!savingKeys.maintenance_access_codes_enabled"
              active-text="已开启"
              inactive-text="已关闭"
              @change="() => void saveSetting('maintenance_access_codes_enabled', vals.maintenance_access_codes_enabled === 'true' ? 'false' : 'true')"
            />
          </div>

          <div class="sub-box">
            <div class="text-sm font-bold mb-1">定时开启与关闭</div>
            <p class="text-xs text-g-500 mb-3">按当前设备时区设置。计划启用后优先于手动开关：到开启时间自动进入维护模式，到关闭时间自动恢复网站；取消计划后恢复手动控制。</p>
            <label class="field-label">自动开启时间</label>
            <ElDatePicker v-model="scheduleStart" type="datetime" placeholder="选择自动开启时间" style="width: 100%; max-width: 320px; margin-bottom: 10px" />
            <label class="field-label">自动关闭时间</label>
            <ElDatePicker v-model="scheduleEnd" type="datetime" placeholder="选择自动关闭时间" style="width: 100%; max-width: 320px; margin-bottom: 12px" />
            <div class="flex gap-2 flex-wrap">
              <ElButton type="primary" :loading="scheduleBusy" @click="() => void saveMaintenanceSchedule()">保存并启用计划</ElButton>
              <ElButton :disabled="scheduleBusy || !scheduleEnabled" @click="() => void clearMaintenanceSchedule()">取消定时计划</ElButton>
            </div>
            <p v-if="scheduleEnabled" class="text-xs mt-2 text-ok">
              定时计划已启用 · {{ scheduleStart ? scheduleStart.toLocaleString() : '未设置' }} 至 {{ scheduleEnd ? scheduleEnd.toLocaleString() : '未设置' }}
            </p>
          </div>

          <label class="field-label mt-4">维护标题</label>
          <div class="field-row">
            <ElInput v-model="vals.maintenance_title" placeholder="默认：系统维护中" />
            <ElButton size="small" :loading="!!savingKeys.maintenance_title" @click="() => void saveSetting('maintenance_title', vals.maintenance_title ?? '')">保存</ElButton>
          </div>
          <label class="field-label">维护提示语</label>
          <div class="field-row">
            <ElInput v-model="vals.maintenance_msg" placeholder="默认：系统维护中，稍后再来" />
            <ElButton size="small" :loading="!!savingKeys.maintenance_msg" @click="() => void saveSetting('maintenance_msg', vals.maintenance_msg ?? '')">保存</ElButton>
          </div>

          <div class="sub-box mt-4">
            <div class="text-sm font-bold mb-1">恢复邮件通知</div>
            <p class="text-xs text-g-500 mb-3">维护期间在维护页登记邮箱的访客（当前 {{ notifyCount }} 人）。关闭维护后点发送，系统会给他们每人发一封「网站已恢复」邮件；发送成功的人会自动从名单移除，失败的保留待重试。</p>
            <ElButton type="primary" :loading="notifyBusy" :disabled="notifyCount === 0" @click="() => void sendNotify()">
              {{ notifyBusy ? '发送中…' : notifyConfirm ? `确认发送给 ${notifyCount} 人？` : `发送恢复通知（${notifyCount} 人）` }}
            </ElButton>
          </div>
        </section>

        <!-- 功能开关 -->
        <section id="set-features" class="art-card p-5 mb-4">
          <div class="flex-cb mb-2">
            <h3 class="text-base font-bold">全站功能开关中心</h3>
            <span class="text-xs text-g-500">数据库权限强制执行</span>
          </div>
          <p class="text-xs text-g-500 mb-4">暂停后，数据库会拦截对应的新提交或上传；历史内容不会删除。每次修改都会记录管理员操作，管理员公告保留独立权限。</p>
          <div class="feature-list">
            <div v-for="feature in FEATURE_FLAGS" :key="feature.key" class="feature-item">
              <div class="min-w-0">
                <div class="text-sm font-bold">{{ feature.label }}</div>
                <div class="text-xs text-g-500">{{ feature.detail }}</div>
                <div class="text-xs mt-1" :class="featureFlags[feature.key] !== false ? 'text-ok' : 'text-danger'">
                  {{ featureFlags[feature.key] !== false ? '当前开放' : '当前暂停' }}
                </div>
              </div>
              <ElButton
                size="small"
                :type="featureFlags[feature.key] !== false ? 'default' : 'primary'"
                :loading="featureBusy === feature.key"
                :disabled="featureBusy !== null"
                style="min-width: 76px; flex-shrink: 0"
                @click="() => void saveFeatureFlag(feature.key, !(featureFlags[feature.key] !== false))"
              >
                {{ featureBusy === feature.key ? '保存中…' : featureFlags[feature.key] !== false ? '暂停功能' : '恢复开放' }}
              </ElButton>
            </div>
          </div>
          <p class="text-xs text-g-500 mt-3">说明：暂停只拦截对应的新提交或上传，不删除历史数据。点赞暂停后仍可取消自己的点赞；媒体和视频暂停后，已有文件仍可读取。</p>
        </section>

        <!-- 临时通行码 -->
        <section v-if="vals.maintenance_access_codes_enabled === 'true'" id="set-access" class="art-card p-5 mb-4">
          <h3 class="text-base font-bold mb-2">六位数临时通行码</h3>
          <p class="text-xs text-g-500 mb-4">独立于管理员登录。仅绕过维护页面，不授予管理员权限；撤销后已进入的临时会话也会失效。</p>
          <div class="flex gap-3 flex-wrap items-center mb-4">
            <label class="text-xs text-g-500 flex items-center gap-2">有效期
              <ElSelect v-model="codeMinutes" style="width: 112px">
                <ElOption v-for="o in MINUTE_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
              </ElSelect>
            </label>
            <label class="text-xs text-g-500 flex items-center gap-2">可使用次数
              <ElSelect v-model="codeMaxUses" style="width: 100px">
                <ElOption v-for="o in USES_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
              </ElSelect>
            </label>
          </div>
          <div class="flex gap-2 flex-wrap">
            <ElButton type="primary" :loading="codeBusy" @click="() => void generateCode()">生成六位数验证码</ElButton>
            <ElButton :disabled="codeBusy" @click="() => void revokeCodes()">立即撤销</ElButton>
          </div>
          <div v-if="generatedCode" class="code-box">
            <div class="text-xs mb-2" style="color: rgba(255,255,255,.65)">新验证码（仅本次显示）</div>
            <div class="flex items-center gap-3 flex-wrap">
              <strong class="code-digits">{{ generatedCode }}</strong>
              <ElButton size="small" @click="() => void copyCode()">复制</ElButton>
            </div>
            <p v-if="codeExpiresAt" class="text-xs mt-2" style="color: rgba(255,255,255,.65)">有效期至：{{ new Date(codeExpiresAt).toLocaleString() }}</p>
          </div>
        </section>
        <section v-else id="set-access" class="art-card p-5 mb-4">
          <h3 class="text-base font-bold mb-2">临时通行码管理</h3>
          <p class="text-xs text-g-500">当前已关闭访客临时通行码。开启上方开关后，才会显示生成、复制和撤销通行码的管理工具。</p>
        </section>

        <!-- 健康检查 -->
        <section id="set-health" class="art-card p-5 mb-4">
          <h3 class="text-base font-bold mb-3">健康检查</h3>
          <ElButton type="primary" :loading="healthBusy" @click="() => void checkHealth()">开始检查</ElButton>
          <div v-if="health" class="text-sm mt-3" style="line-height: 2">
            <div>数据库：{{ health.db }}</div>
            <div>存储桶：{{ health.storage }}</div>
            <div>邮件函数：{{ health.notify }}</div>
          </div>
        </section>

        <!-- 数据导出 -->
        <section id="set-export" class="art-card p-5 mb-4">
          <h3 class="text-base font-bold mb-2">数据库数据导出</h3>
          <p class="text-xs text-g-500 mb-3">逐表分页导出全部业务数据并校验行数，同时记录 Storage 文件清单。当前导出不包含照片、音频、视频等文件本体，也不是事务级快照，不能代替完整灾备。</p>
          <ElButton type="primary" :loading="exportBusy" @click="() => void runBackup()">导出数据库数据与文件清单</ElButton>
          <p v-if="exportBusy" class="text-xs text-g-500 mt-2">正在逐表导出，请勿关闭页面…</p>
          <div class="mt-3">
            <div v-for="b in backups" :key="b.id" class="backup-row">
              {{ (b.created_at || '').slice(0, 16).replace('T', ' ') }} · {{ b.scope }} · {{ b.status === 'ok' ? '成功' : '失败' }}{{ b.note ? ` · ${b.note}` : '' }}
            </div>
            <p v-if="backups.length === 0" class="text-xs text-g-500">暂无备份记录</p>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase, supabaseBaseUrl, supabaseAnonKey } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  /**
   * 设置：旧站 src/pages/admin/Settings.tsx（live main 85c99c81）全量搬迁。
   * 仅超管（旧站 Admin.tsx TABS_ALL 第三列 true；路由 roles 由协调员接线为 ['R_SUPER']）。
   * 分组照旧站 src/lib/adminNavigation.ts：归「系统与发布」。
   * 口径说明：
   * - 全部读写直连 site_settings（upsert onConflict key）+ 审计 log_admin_action，
   *   与旧站一致，不改权限口径：生产策略下非标题键对普通成员/未验证管理员恒为空，
   *   但本页仅超管可见，不绕过该口径。
   * - 本页没有版本展示区（旧站 Settings.tsx 也没有）；版本数据如需展示应走
   *   public_app_downloads()，绝不能直读 site_settings。
   * - 壁纸保存后照旧站发 qz:admin-wallpaper-changed 事件；新壳目前没有消费该事件
   *   的逻辑，壁纸在新壳视觉生效需壳侧接线（读 admin_wallpaper 键并应用背景）。
   */

  const SETTING_GROUPS = [
    { id: 'wallpaper', label: '外观壁纸' },
    { id: 'site', label: '站点设置' },
    { id: 'features', label: '功能开关' },
    { id: 'access', label: '临时通行码' },
    { id: 'health', label: '健康检查' },
    { id: 'export', label: '数据导出' }
  ] as const

  // 12 个功能开关：key / 文案与旧站 FEATURE_FLAGS 一字不差。
  const FEATURE_FLAGS = [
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

  const MINUTE_OPTIONS = [
    { value: '5', label: '5 分钟' },
    { value: '15', label: '15 分钟' },
    { value: '30', label: '30 分钟' },
    { value: '60', label: '1 小时' },
    { value: '360', label: '6 小时' },
    { value: '1440', label: '24 小时' }
  ]
  const USES_OPTIONS = [
    { value: '1', label: '1 次' },
    { value: '3', label: '3 次' },
    { value: '5', label: '5 次' },
    { value: '10', label: '10 次' },
    { value: '30', label: '30 次' },
    { value: '100', label: '100 次' }
  ]

  // ---- 壁纸（旧站 src/lib/adminWallpaper.ts）：key 与三款预设背景原样照搬 ----
  type AdminWallpaper =
    | { type: 'none' }
    | { type: 'preset'; id: 'warm-light' | 'soft-gray' | 'ivory' }
    | { type: 'image'; url: string; path: string }
  const ADMIN_WALLPAPER_KEY = 'admin_wallpaper'
  const WALLPAPER_PRESETS: Array<{ id: 'warm-light' | 'soft-gray' | 'ivory'; label: string; description: string; background: string }> = [
    {
      id: 'warm-light',
      label: '柔和暖光',
      description: '白灰底色与轻微暖黄色',
      background:
        'radial-gradient(ellipse at 82% 12%, rgba(243, 204, 127, .42), transparent 38%), radial-gradient(ellipse at 8% 88%, rgba(208, 220, 232, .42), transparent 42%), linear-gradient(140deg, #fbfcfc 0%, #f1f3f5 100%)'
    },
    {
      id: 'soft-gray',
      label: '雾灰',
      description: '安静的浅灰层次',
      background:
        'radial-gradient(ellipse at 75% 18%, rgba(210, 220, 228, .48), transparent 42%), linear-gradient(145deg, #f9fafb 0%, #e9edf0 100%)'
    },
    {
      id: 'ivory',
      label: '柔白',
      description: '接近纯白的细腻暖调',
      background:
        'radial-gradient(ellipse at 88% 8%, rgba(245, 226, 188, .34), transparent 38%), linear-gradient(145deg, #fffefd 0%, #f6f5f1 100%)'
    }
  ]
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024
  const ALLOWED_IMAGE_TYPES: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/avif': 'avif'
  }

  function safeHttpsUrl(value: string): string | null {
    try {
      const parsed = new URL(value)
      return parsed.protocol === 'https:' ? parsed.href : null
    } catch {
      return null
    }
  }

  function parseAdminWallpaper(value: unknown): AdminWallpaper {
    let candidate: unknown = value
    if (typeof value === 'string') {
      try {
        candidate = JSON.parse(value)
      } catch {
        return { type: 'none' }
      }
    }
    if (!candidate || typeof candidate !== 'object') return { type: 'none' }
    const data = candidate as Record<string, unknown>
    if (data.type === 'preset' && WALLPAPER_PRESETS.some((item) => item.id === data.id)) {
      return { type: 'preset', id: data.id as 'warm-light' | 'soft-gray' | 'ivory' }
    }
    if (data.type === 'image' && typeof data.url === 'string') {
      const url = safeHttpsUrl(data.url)
      if (!url) return { type: 'none' }
      return { type: 'image', url, path: typeof data.path === 'string' ? data.path : '' }
    }
    return { type: 'none' }
  }

  function errMsg(e: unknown, fallback = '操作失败，请重试。'): string {
    if (e && typeof e === 'object' && 'message' in e) {
      const m = String((e as { message: unknown }).message)
      return m || fallback
    }
    return String(e ?? fallback)
  }

  const activeGroup = ref<string>('site')
  const vals = ref<Record<string, string>>({})
  const savingKeys = ref<Record<string, boolean>>({})
  const featureFlags = ref<Record<string, boolean>>({})
  const featureBusy = ref<string | null>(null)
  const myId = ref('')

  const scheduleStart = ref<Date | null>(null)
  const scheduleEnd = ref<Date | null>(null)
  const scheduleEnabled = ref(false)
  const scheduleBusy = ref(false)

  const notifyCount = ref(0)
  const notifyBusy = ref(false)
  const notifyConfirm = ref(false)

  const health = ref<{ db: string; storage: string; notify: string } | null>(null)
  const healthBusy = ref(false)

  const backups = ref<Array<{ id: string; created_at: string | null; scope: string | null; status: string | null; note: string | null }>>([])
  const exportBusy = ref(false)

  // ---- 壁纸 state ----
  const currentWallpaper = ref<AdminWallpaper>({ type: 'none' })
  const wallpaperDraft = ref<AdminWallpaper>({ type: 'none' })
  const wallpaperFile = ref<File | null>(null)
  const wallpaperPreviewUrl = ref('')
  const wallpaperLoading = ref(true)
  const wallpaperSaving = ref(false)

  // ---- 通行码 state ----
  const codeMinutes = ref('15')
  const codeMaxUses = ref('1')
  const generatedCode = ref('')
  const codeExpiresAt = ref('')
  const codeBusy = ref(false)

  const draft = computed(() => wallpaperDraft.value)
  const wallpaperDirty = computed(
    () => JSON.stringify(currentWallpaper.value) !== JSON.stringify(wallpaperDraft.value) || wallpaperFile.value !== null
  )
  const previewBackground = computed(() => {
    const d = wallpaperDraft.value
    if (d.type === 'preset') return WALLPAPER_PRESETS.find((item) => item.id === d.id)?.background
    if (d.type === 'image') {
      if (wallpaperPreviewUrl.value) return `linear-gradient(rgba(255,255,255,.28),rgba(255,255,255,.38)), url("${wallpaperPreviewUrl.value}")`
      if (d.url) return `linear-gradient(rgba(255,255,255,.28),rgba(255,255,255,.38)), url("${d.url}")`
      return undefined
    }
    return undefined
  })

  function scrollToGroup(id: string): void {
    activeGroup.value = id
    document.getElementById('set-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  async function load(): Promise<void> {
    const { data } = await supabase.from('site_settings').select('key, value')
    const o: Record<string, string> = {}
    ;(data ?? []).forEach((x: { key: string; value: string }) => {
      o[x.key] = x.value
    })
    vals.value = o
    featureFlags.value = Object.fromEntries(
      FEATURE_FLAGS.map(({ key }) => [key, o['feature_' + key] !== 'false'])
    )
    try {
      const schedule = JSON.parse(o.maintenance_schedule || '{}') as {
        start_at?: string
        end_at?: string
        enabled?: boolean
      }
      scheduleStart.value = schedule.start_at ? new Date(schedule.start_at) : null
      scheduleEnd.value = schedule.end_at ? new Date(schedule.end_at) : null
      scheduleEnabled.value = schedule.enabled === true
    } catch {
      scheduleStart.value = null
      scheduleEnd.value = null
      scheduleEnabled.value = false
    }
    const { data: bl } = await supabase
      .from('backup_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(10)
    backups.value = (bl ?? []) as typeof backups.value
  }

  async function loadWallpaper(): Promise<void> {
    wallpaperLoading.value = true
    try {
      const { data, error } = await supabase
        .from('site_settings')
        .select('value')
        .eq('key', ADMIN_WALLPAPER_KEY)
        .maybeSingle()
      if (!error && data?.value) {
        const value = parseAdminWallpaper(data.value)
        currentWallpaper.value = value
        wallpaperDraft.value = value
      }
    } finally {
      wallpaperLoading.value = false
    }
  }

  async function loadNotifyCount(): Promise<void> {
    const { count } = await supabase
      .from('maintenance_notify_emails')
      .select('id', { count: 'exact', head: true })
    notifyCount.value = count ?? 0
  }

  async function saveSetting(key: string, value: string): Promise<void> {
    savingKeys.value = { ...savingKeys.value, [key]: true }
    try {
      const { error } = await supabase.from('site_settings').upsert({ key, value }, { onConflict: 'key' })
      if (error) {
        ElMessage.error('设置保存失败：' + errMsg(error))
        return
      }
      vals.value = { ...vals.value, [key]: value }
      await logAdminAction('setting_change', { key, value })
      ElMessage.success(
        key === 'maintenance'
          ? value === 'true'
            ? '维护模式已开启，主站访客将看到维护页面。'
            : '维护模式已关闭，主站已恢复正常访问。'
          : '设置已保存。'
      )
      await load()
    } catch (e) {
      ElMessage.error('设置保存失败：' + errMsg(e, '网络异常，请重试。'))
    } finally {
      savingKeys.value = { ...savingKeys.value, [key]: false }
    }
  }

  async function toggleCloseLogin(): Promise<void> {
    const next = vals.value.close_login_entry === 'true' ? 'false' : 'true'
    if (next === 'true') {
      try {
        await ElMessageBox.confirm(
          '关闭后，网站普通登录和注册入口将隐藏；已有登录会话不受影响，管理员后台入口仍保留。确定继续？',
          '确认关闭',
          { confirmButtonText: '确认关闭', cancelButtonText: '取消', type: 'warning' }
        )
      } catch {
        return
      }
    }
    await saveSetting('close_login_entry', next)
  }

  async function toggleSkipLogin(): Promise<void> {
    const next = vals.value.skip_login_screen === 'true' ? 'false' : 'true'
    if (next === 'true') {
      try {
        await ElMessageBox.confirm(
          '开启后，未登录访客可直接查看公开首页和管理员公告；成员资料、动态、私聊、个人中心及所有互动仍需登录。确定开启？',
          '确认开启',
          { confirmButtonText: '确认开启', cancelButtonText: '取消', type: 'warning' }
        )
      } catch {
        return
      }
    }
    await saveSetting('skip_login_screen', next)
  }

  async function toggleMaintenance(): Promise<void> {
    const next = vals.value.maintenance === 'true' ? 'false' : 'true'
    if (next === 'true') {
      try {
        await ElMessageBox.confirm(
          '开启维护模式？普通访客将看到维护页面，管理员仍可进入独立后台。',
          '开启维护',
          { confirmButtonText: '开启维护', cancelButtonText: '取消', type: 'warning' }
        )
      } catch {
        return
      }
    }
    await saveSetting('maintenance', next)
  }

  async function saveFeatureFlag(key: string, enabled: boolean): Promise<void> {
    const feature = FEATURE_FLAGS.find((item) => item.key === key)
    if (!feature) return
    if (!enabled) {
      try {
        await ElMessageBox.confirm(
          `暂停「${feature.label}」？对应的新提交或上传将被数据库拦截，历史内容不会删除。`,
          '确认暂停',
          { confirmButtonText: '确认暂停', cancelButtonText: '取消', type: 'warning' }
        )
      } catch {
        return
      }
    }
    featureBusy.value = key
    try {
      const { error } = await supabase
        .from('site_settings')
        .upsert({ key: 'feature_' + key, value: String(enabled) }, { onConflict: 'key' })
      if (error) {
        ElMessage.error('功能开关保存失败：' + errMsg(error))
        return
      }
      featureFlags.value = { ...featureFlags.value, [key]: enabled }
      let auditNote = ''
      try {
        await logAdminAction('feature_flag_changed', { feature: key, enabled })
      } catch {
        auditNote = '（开关已保存，但审计日志写入失败）'
      }
      ElMessage.success(`「${feature.label}」已${enabled ? '恢复开放' : '暂停'}。数据库写入权限已同步更新。${auditNote}`)
    } catch (e) {
      ElMessage.error('功能开关保存失败：' + errMsg(e, '网络异常，请重试。'))
    } finally {
      featureBusy.value = null
    }
  }

  async function saveMaintenanceSchedule(): Promise<void> {
    if (!scheduleStart.value || !scheduleEnd.value) {
      ElMessage.error('请同时设置自动开启和自动关闭时间。')
      return
    }
    const start = scheduleStart.value
    const end = scheduleEnd.value
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      ElMessage.error('时间格式无效，请重新选择。')
      return
    }
    if (end <= start) {
      ElMessage.error('自动关闭时间必须晚于自动开启时间。')
      return
    }
    if (end <= new Date()) {
      ElMessage.error('自动关闭时间必须晚于当前时间。')
      return
    }
    const value = JSON.stringify({ enabled: true, start_at: start.toISOString(), end_at: end.toISOString() })
    scheduleBusy.value = true
    const { error } = await supabase
      .from('site_settings')
      .upsert({ key: 'maintenance_schedule', value }, { onConflict: 'key' })
    scheduleBusy.value = false
    if (error) {
      ElMessage.error('定时计划保存失败：' + errMsg(error))
      return
    }
    scheduleEnabled.value = true
    vals.value = { ...vals.value, maintenance_schedule: value }
    await logAdminAction('maintenance_schedule_saved', { start_at: start.toISOString(), end_at: end.toISOString() })
    ElMessage.success('定时维护计划已启用。到达设定时间后会自动开启，并在结束时间自动关闭。')
  }

  async function clearMaintenanceSchedule(): Promise<void> {
    try {
      await ElMessageBox.confirm(
        '取消当前定时维护计划？不会改变手动维护开关的设置。',
        '确认取消',
        { confirmButtonText: '确认取消', cancelButtonText: '取消' }
      )
    } catch {
      return
    }
    scheduleBusy.value = true
    const value = JSON.stringify({ enabled: false, start_at: null, end_at: null })
    const { error } = await supabase
      .from('site_settings')
      .upsert({ key: 'maintenance_schedule', value }, { onConflict: 'key' })
    scheduleBusy.value = false
    if (error) {
      ElMessage.error('取消计划失败：' + errMsg(error))
      return
    }
    scheduleEnabled.value = false
    scheduleStart.value = null
    scheduleEnd.value = null
    vals.value = { ...vals.value, maintenance_schedule: value }
    await logAdminAction('maintenance_schedule_cleared', {})
    ElMessage.success('定时维护计划已取消，维护模式恢复由手动开关控制。')
  }

  async function sendNotify(): Promise<void> {
    if (!notifyConfirm.value) {
      notifyConfirm.value = true
      return
    }
    notifyConfirm.value = false
    notifyBusy.value = true
    try {
      const { data, error } = await supabase.functions.invoke('maintenance-notify', { body: {} })
      if (error) {
        let detail = errMsg(error)
        try {
          const payload = await (error as { context?: { clone: () => { json: () => Promise<{ error?: string }> } } }).context
            ?.clone()
            .json()
          if (payload?.error) detail = payload.error
        } catch {
          /* 保持原始 Functions 错误信息。 */
        }
        ElMessage.error('发送失败：' + detail)
        return
      }
      const res = data as { error?: string; sent?: number; failed?: number; detail?: string } | null
      if (res?.error) {
        ElMessage.error('发送失败：' + res.error)
        return
      }
      ElMessage.success(
        `恢复通知已发送：成功 ${res?.sent ?? 0} 人，失败 ${res?.failed ?? 0} 人。${res?.detail ? '失败原因：' + res.detail : ''}`
      )
      await loadNotifyCount()
    } finally {
      notifyBusy.value = false
    }
  }

  // ---- 健康检查：口径与旧站 checkHealth + lib/healthProbe.classifyNotifyProbe 一致 ----
  function classifyNotifyProbe(status: number | null): { state: string; label: string } {
    if (status === null) return { state: 'fail', label: '异常（网络不可达）' }
    if (status === 405) return { state: 'ok', label: '正常（邮件函数可达）' }
    if (status >= 200 && status < 300) return { state: 'ok', label: '正常' }
    if (status === 400 || status === 422) return { state: 'ok', label: '正常（邮件函数可达）' }
    if (status === 401 || status === 403) return { state: 'fail', label: '异常（未授权，探针密钥或函数权限有问题）' }
    if (status === 404) return { state: 'fail', label: '异常（邮件函数不存在）' }
    if (status === 503) return { state: 'warn', label: '警告（邮件服务未配置）' }
    if (status >= 500) return { state: 'fail', label: `异常（函数错误 ${status}）` }
    return { state: 'warn', label: `警告（意外状态 ${status}）` }
  }

  async function checkHealth(): Promise<void> {
    healthBusy.value = true
    const r: { db: string; storage: string; notify: string } = { db: '异常', storage: '异常', notify: '异常' }
    try {
      const t0 = Date.now()
      const { error } = await supabase.from('profiles').select('id', { head: true }).limit(1)
      r.db = error ? '异常' : `正常（${Date.now() - t0}ms）`
    } catch {
      r.db = '异常'
    }
    try {
      const { data } = await supabase.storage.listBuckets()
      r.storage = (data ?? []).map((b: { name: string }) => b.name).join('、') || '无'
    } catch {
      r.storage = '异常'
    }
    try {
      // GET 探针：email-dispatch 对非 POST 直接回 405（在鉴权与发信之前），
      // 405 即证明函数已部署且可达，探针不会触发发信。
      const { data: { session } } = await supabase.auth.getSession()
      const resp = await fetch(`${supabaseBaseUrl}/functions/v1/email-dispatch`, {
        method: 'GET',
        headers: {
          apikey: supabaseAnonKey ?? '',
          Authorization: `Bearer ${session?.access_token ?? supabaseAnonKey ?? ''}`
        }
      })
      r.notify = classifyNotifyProbe(resp.status).label
    } catch {
      r.notify = classifyNotifyProbe(null).label
    }
    health.value = r
    healthBusy.value = false
    await logAdminAction('health_check', r)
  }

  // ---- 壁纸：上传前压到最宽 1600（旧站 board/index.vue 的内联 downscaleImage 同款） ----
  async function downscaleImage(file: File, maxWidth: number, quality: number): Promise<File> {
    const bitmap = await createImageBitmap(file)
    if (bitmap.width <= maxWidth) {
      bitmap.close()
      return file
    }
    const scale = maxWidth / bitmap.width
    const canvas = document.createElement('canvas')
    canvas.width = maxWidth
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      bitmap.close()
      return file
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, file.type || 'image/jpeg', quality))
    if (!blob) return file
    return new File([blob], file.name, { type: blob.type })
  }

  function choosePreset(id: 'warm-light' | 'soft-gray' | 'ivory'): void {
    wallpaperFile.value = null
    wallpaperDraft.value = { type: 'preset', id }
  }

  function resetWallpaperDraft(): void {
    wallpaperFile.value = null
    wallpaperDraft.value = { type: 'none' }
  }

  function onWallpaperFile(event: Event): void {
    const input = event.currentTarget as HTMLInputElement
    const nextFile = input.files?.[0]
    input.value = ''
    if (!nextFile) return
    if (!ALLOWED_IMAGE_TYPES[nextFile.type]) {
      ElMessage.error('图片格式不支持，请使用 JPG、PNG、WebP 或 AVIF。')
      return
    }
    if (nextFile.size > MAX_IMAGE_BYTES) {
      ElMessage.error('壁纸图片不能超过 5 MB。')
      return
    }
    wallpaperFile.value = nextFile
    wallpaperDraft.value = { type: 'image', url: '', path: '' }
    wallpaperPreviewUrl.value = URL.createObjectURL(nextFile)
  }

  async function saveWallpaper(): Promise<void> {
    wallpaperSaving.value = true
    let newlyUploadedPath = ''
    try {
      let next = wallpaperDraft.value
      if (wallpaperDraft.value.type === 'image' && wallpaperFile.value) {
        const uploadFile = await downscaleImage(wallpaperFile.value, 1600, 0.85)
        const extension = ALLOWED_IMAGE_TYPES[uploadFile.type] ?? 'jpg'
        const path = `admin-wallpapers/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${extension}`
        const { error: uploadError } = await supabase.storage.from('site-assets').upload(path, uploadFile, {
          cacheControl: '3600',
          contentType: uploadFile.type,
          upsert: false
        })
        if (uploadError) throw new Error('壁纸上传失败：' + errMsg(uploadError))
        newlyUploadedPath = path
        const { data } = supabase.storage.from('site-assets').getPublicUrl(path)
        next = parseAdminWallpaper({ type: 'image', url: data.publicUrl, path })
      }

      const { error } = await supabase
        .from('site_settings')
        .upsert({ key: ADMIN_WALLPAPER_KEY, value: JSON.stringify(next) }, { onConflict: 'key' })
      if (error) throw new Error('壁纸设置保存失败：' + errMsg(error))

      if (
        currentWallpaper.value.type === 'image' &&
        currentWallpaper.value.path.startsWith('admin-wallpapers/') &&
        currentWallpaper.value.path !== (next.type === 'image' ? next.path : '')
      ) {
        try {
          await supabase.storage.from('site-assets').remove([currentWallpaper.value.path])
        } catch {
          /* 旧图清理尽力而为，不影响已保存的设置。 */
        }
      }

      currentWallpaper.value = next
      wallpaperDraft.value = next
      wallpaperFile.value = null
      if (wallpaperPreviewUrl.value) {
        URL.revokeObjectURL(wallpaperPreviewUrl.value)
        wallpaperPreviewUrl.value = ''
      }
      window.dispatchEvent(new CustomEvent('qz:admin-wallpaper-changed', { detail: next }))
      try {
        await logAdminAction('admin_wallpaper_changed', {
          type: next.type,
          preset: next.type === 'preset' ? next.id : undefined,
          path: next.type === 'image' ? next.path : undefined
        })
      } catch {
        /* 壁纸已保存，审计失败不回滚。 */
      }
      ElMessage.success(next.type === 'none' ? '已恢复默认后台背景。' : '管理员后台壁纸已保存并应用。')
    } catch (e) {
      if (newlyUploadedPath) {
        try {
          await supabase.storage.from('site-assets').remove([newlyUploadedPath])
        } catch {
          /* 失败清理不掩盖原始保存错误。 */
        }
      }
      ElMessage.error(errMsg(e, '后台壁纸保存失败，请重试。'))
    } finally {
      wallpaperSaving.value = false
    }
  }

  // ---- 临时通行码：RPC 与旧站 MaintenanceAccessManager.tsx 一致 ----
  async function generateCode(): Promise<void> {
    codeBusy.value = true
    generatedCode.value = ''
    const { data, error } = await supabase.rpc('admin_create_maintenance_code', {
      p_valid_minutes: Number(codeMinutes.value),
      p_max_uses: Number(codeMaxUses.value)
    })
    codeBusy.value = false
    const payload =
      data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : {}
    if (error || typeof payload.code !== 'string' || !payload.code) {
      ElMessage.error('验证码生成失败：' + errMsg(error, '请检查数据库迁移是否已执行'))
      return
    }
    generatedCode.value = payload.code
    codeExpiresAt.value = typeof payload.expires_at === 'string' ? payload.expires_at : ''
    ElMessage.success('临时通行码已生成。请及时复制并发送给需要进入的人。')
    await logAdminAction('maintenance_code_created', {
      valid_minutes: Number(codeMinutes.value),
      max_uses: Number(codeMaxUses.value)
    })
  }

  async function copyCode(): Promise<void> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(generatedCode.value)
        ElMessage.success('验证码已复制。')
        return
      }
      throw new Error('clipboard api unavailable')
    } catch {
      // 内置浏览器常没有 Clipboard API：用临时 textarea + execCommand 回退。
      try {
        const ta = document.createElement('textarea')
        ta.value = generatedCode.value
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(ta)
        if (ok) ElMessage.success('验证码已复制。')
        else ElMessage.error('复制失败，请照着数字手动输入。')
      } catch {
        ElMessage.error('复制失败，请照着数字手动输入。')
      }
    }
  }

  async function revokeCodes(): Promise<void> {
    try {
      await ElMessageBox.confirm(
        '立即撤销当前所有临时通行码？已通过该码进入的访问会话也会失效。',
        '确认撤销',
        { confirmButtonText: '确认撤销', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    codeBusy.value = true
    const { data, error } = await supabase.rpc('admin_revoke_maintenance_codes')
    codeBusy.value = false
    if (error) {
      ElMessage.error('撤销失败：' + errMsg(error))
      return
    }
    generatedCode.value = ''
    codeExpiresAt.value = ''
    const payload =
      data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : {}
    ElMessage.success(payload.ok === true ? '已立即撤销，相关临时访问会话也已失效。' : '当前没有有效通行码。')
    await logAdminAction('maintenance_codes_revoked', {})
  }

  // ---- 数据导出：39 张表 + 主键 + admin_export_time_capsules，与旧站 backup() 一致 ----
  const EXPORT_TABLES = [
    'profiles', 'profile_emails', 'profile_privacy', 'profile_contacts',
    'posts', 'comments', 'post_likes', 'favorites', 'timelines',
    'albums', 'album_photos', 'board_messages', 'board_reads',
    'friendships', 'conversations', 'conversation_members', 'messages',
    'notifications', 'reports', 'feedbacks', 'invite_codes',
    'admin_audit_logs', 'backup_logs', 'site_settings', 'app_settings',
    'hot_snippets', 'greetings', 'wishes', 'events', 'event_regs',
    'game_profiles', 'love_wall_posts', 'love_wall_media', 'love_wall_comments',
    'song_posts', 'song_audio_uploads', 'member_presence', 'time_capsules',
    'maintenance_notify_emails'
  ]
  const EXPORT_PRIMARY_KEYS: Record<string, string[]> = {
    profiles: ['id'], profile_emails: ['profile_id'], profile_privacy: ['profile_id'], profile_contacts: ['profile_id'],
    posts: ['id'], comments: ['id'], post_likes: ['post_id', 'profile_id'], favorites: ['profile_id', 'target_type', 'target_id'],
    timelines: ['id'], albums: ['id'], album_photos: ['id'], board_messages: ['id'], board_reads: ['profile_id'],
    friendships: ['id'], conversations: ['id'], conversation_members: ['conversation_id', 'profile_id'], messages: ['id'],
    notifications: ['id'], reports: ['id'], feedbacks: ['id'], invite_codes: ['id'], admin_audit_logs: ['id'],
    backup_logs: ['id'], site_settings: ['key'], app_settings: ['id'], hot_snippets: ['id'], greetings: ['id'],
    wishes: ['id'], events: ['id'], event_regs: ['event_id', 'profile_id'], game_profiles: ['id'],
    love_wall_posts: ['id'], love_wall_media: ['id'], love_wall_comments: ['id'], song_posts: ['id'],
    song_audio_uploads: ['path'], member_presence: ['profile_id'], time_capsules: ['id'],
    maintenance_notify_emails: ['id']
  }

  async function runBackup(): Promise<void> {
    try {
      await ElMessageBox.confirm(
        '导出全部业务数据库数据与存储文件清单？此版本不包含照片、音频、视频等文件本体；不能替代 Supabase 完整备份。',
        '确认导出',
        { confirmButtonText: '确认导出', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    exportBusy.value = true
    ElMessage.info('正在逐表导出，请勿关闭页面…')
    const pageSize = 500
    const tables: Record<string, { expected_rows: number; exported_rows: number; rows: unknown[] }> = {}
    try {
      for (const table of EXPORT_TABLES) {
        // 胶囊标题与内容列已对 authenticated 收紧，直连 select('*') 会被拒；
        // 管理员备份改走 SECURITY DEFINER 的 admin_export_time_capsules()，
        // 返全部行全部列（仅 admin/super_admin 可调）。
        if (table === 'time_capsules') {
          const { data, error } = await supabase.rpc('admin_export_time_capsules')
          if (error) throw new Error('time_capsules 导出失败：' + errMsg(error))
          const capsuleRows = (data as unknown[] | null) ?? []
          tables[table] = { expected_rows: capsuleRows.length, exported_rows: capsuleRows.length, rows: capsuleRows }
          continue
        }
        const rows: unknown[] = []
        let expected: number | null = null
        for (let offset = 0; ; offset += pageSize) {
          let request = supabase.from(table).select('*', { count: 'exact' })
          for (const key of EXPORT_PRIMARY_KEYS[table]) request = request.order(key, { ascending: true })
          const { data, error, count } = await request.range(offset, offset + pageSize - 1)
          if (error) throw new Error(table + ' 导出失败：' + errMsg(error))
          if (expected === null) {
            if (count === null) throw new Error(table + ' 无法取得总行数，不能验证完整性。')
            expected = count
          }
          rows.push(...(data ?? []))
          if (!data || data.length < pageSize) break
        }
        if (rows.length !== expected) {
          throw new Error(table + ' 行数校验失败：数据库报告 ' + expected + ' 行，实际导出 ' + rows.length + ' 行。请在数据稳定后重试。')
        }
        tables[table] = { expected_rows: expected, exported_rows: rows.length, rows }
      }

      const { data: buckets, error: bucketError } = await supabase.storage.listBuckets()
      if (bucketError) throw new Error('读取存储桶失败：' + errMsg(bucketError))
      const storageManifest: Record<string, unknown[]> = {}
      async function listFolder(bucket: string, folder: string): Promise<unknown[]> {
        const entries: unknown[] = []
        for (let offset = 0; ; offset += 100) {
          const { data, error } = await supabase.storage.from(bucket).list(folder, {
            limit: 100,
            offset,
            sortBy: { column: 'name', order: 'asc' }
          })
          if (error) throw new Error('读取存储桶 ' + bucket + '/' + folder + ' 失败：' + errMsg(error))
          const page = data ?? []
          for (const item of page) {
            const path = folder ? folder + '/' + item.name : item.name
            if (item.id == null) entries.push(...(await listFolder(bucket, path)))
            else
              entries.push({
                path,
                id: item.id,
                created_at: item.created_at ?? null,
                updated_at: item.updated_at ?? null,
                last_accessed_at: item.last_accessed_at ?? null,
                metadata: item.metadata ?? null
              })
          }
          if (page.length < 100) break
        }
        return entries
      }
      for (const bucket of buckets ?? []) {
        storageManifest[bucket.name] = await listFolder(bucket.name, '')
      }

      const exportedAt = new Date().toISOString()
      const totalRows = Object.values(tables).reduce((sum, item) => sum + item.exported_rows, 0)
      const storageObjects = Object.values(storageManifest).reduce((sum, items) => sum + items.length, 0)
      const payload = {
        format: 'qznb-database-export-v2',
        backup_at: exportedAt,
        scope: 'all-public-business-tables-and-storage-manifest',
        completeness: {
          database_tables: EXPORT_TABLES.length,
          database_rows: totalRows,
          storage_buckets: Object.keys(storageManifest).length,
          storage_objects: storageObjects,
          storage_file_bodies_included: false,
          transactional_snapshot: false
        },
        warning:
          '本文件包含全部已列入清单的 public 业务表数据及 Storage 文件清单，但不包含文件二进制内容，也不是同一事务时间点的数据库快照。真正灾备仍需 Supabase 数据库备份及 Storage 文件本体归档。',
        tables,
        storage_manifest: storageManifest
      }
      const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = '班级数据库导出_' + exportedAt.slice(0, 10) + '.json'
      a.click()
      URL.revokeObjectURL(url)

      const note =
        '业务表 ' + EXPORT_TABLES.length + ' 张；数据行 ' + totalRows + '；存储桶 ' + Object.keys(storageManifest).length + ' 个；文件清单 ' + storageObjects + ' 项；未含文件本体'
      const { error: logError } = await supabase.from('backup_logs').insert({
        created_by: myId.value,
        scope: 'database+storage-manifest',
        status: 'ok',
        note
      })
      await logAdminAction('database_export', {
        tables: EXPORT_TABLES.length,
        rows: totalRows,
        storage_objects: storageObjects
      })
      ElMessage.success(
        logError
          ? '数据导出完成，但备份日志写入失败：' + errMsg(logError) + '。注意：未包含媒体文件本体。'
          : '数据库数据导出完成：' + EXPORT_TABLES.length + ' 张表、' + totalRows + ' 行、' + storageObjects + ' 个文件清单项。注意：未包含媒体文件本体，不能视为完整灾备。'
      )
      await load()
    } catch (e) {
      const message = errMsg(e, String(e))
      ElMessage.error('导出中止，未生成成功备份：' + message)
      try {
        await supabase.from('backup_logs').insert({
          created_by: myId.value,
          scope: 'database+storage-manifest',
          status: 'fail',
          note: message.slice(0, 1000)
        })
      } catch {
        /* 失败日志写入失败时，仍以导出中止的报错为准。 */
      }
    } finally {
      exportBusy.value = false
    }
  }

  onMounted(async () => {
    const { data: { session } } = await supabase.auth.getSession()
    myId.value = session?.user.id ?? ''
    await Promise.all([load(), loadWallpaper(), loadNotifyCount()])
  })
</script>

<style scoped>
  .settings-layout {
    display: flex;
    gap: 16px;
    align-items: flex-start;
  }

  .settings-nav {
    position: sticky;
    top: 16px;
    flex: 0 0 148px;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .settings-nav button {
    text-align: left;
    padding: 9px 12px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--el-text-color-regular);
    font-size: 13.5px;
    cursor: pointer;
  }

  .settings-nav button:hover {
    background: var(--el-fill-color-light);
  }

  .settings-nav button.is-active {
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
    font-weight: 700;
  }

  .settings-main {
    flex: 1;
    min-width: 0;
  }

  @media (max-width: 760px) {
    .settings-layout {
      flex-direction: column;
    }

    .settings-nav {
      position: static;
      flex: none;
      width: 100%;
      flex-direction: row;
      flex-wrap: wrap;
    }
  }

  .field-label {
    display: block;
    font-size: 12.5px;
    color: var(--el-text-color-secondary);
    margin: 0 0 6px;
  }

  .field-row {
    display: flex;
    gap: 8px;
    margin-bottom: 10px;
    align-items: center;
  }

  .field-row :deep(.el-input) {
    flex: 1;
  }

  .setting-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 0;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .setting-row--nested {
    padding-left: 12px;
    border-left: 3px solid var(--el-border-color);
  }

  .sub-box {
    margin-top: 14px;
    padding: 12px;
    border-radius: 12px;
    background: var(--el-fill-color-light);
    border: 1px solid var(--el-border-color-lighter);
  }

  .text-ok {
    color: #178a68;
  }

  .text-danger {
    color: #be123c;
  }

  .feature-list {
    display: grid;
    gap: 8px;
  }

  .feature-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 11px 12px;
    border-radius: 12px;
    border: 1px solid var(--el-border-color-lighter);
    background: var(--el-bg-color);
  }

  .code-box {
    margin-top: 14px;
    padding: 14px;
    border-radius: 12px;
    background: #202632;
    border: 1px solid #202632;
  }

  .code-digits {
    font-size: 30px;
    letter-spacing: 8px;
    color: #fff;
    font-variant-numeric: tabular-nums;
  }

  .backup-row {
    font-size: 12.5px;
    padding: 6px 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
    overflow-wrap: anywhere;
  }

  /* ---- 壁纸 ---- */
  .wallpaper-preview-wrap {
    margin-top: 4px;
  }

  .wallpaper-preview {
    border-radius: 14px;
    border: 1px solid var(--el-border-color-lighter);
    background: var(--el-fill-color-light);
    background-size: cover;
    background-position: center;
    padding: 16px;
    min-height: 168px;
    box-sizing: border-box;
  }

  .wallpaper-preview-top {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 700;
  }

  .wallpaper-preview-mark {
    width: 26px;
    height: 26px;
    border-radius: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: #ec4899;
    color: #fff;
  }

  .wallpaper-preview-pill {
    margin-left: auto;
    font-size: 11px;
    font-weight: 400;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.7);
    border: 1px solid var(--el-border-color-lighter);
  }

  .wallpaper-preview-content {
    margin-top: 18px;
    display: flex;
    gap: 12px;
    align-items: flex-end;
  }

  .wallpaper-preview-card {
    background: rgba(255, 255, 255, 0.82);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 12px;
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .wallpaper-preview-card small {
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }

  .wallpaper-preview-card strong {
    font-size: 14px;
  }

  .wallpaper-preview-card span {
    font-size: 11.5px;
    color: var(--el-text-color-secondary);
  }

  .wallpaper-preview-stats {
    display: flex;
    gap: 6px;
  }

  .wallpaper-preview-stats i {
    width: 34px;
    height: 8px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.75);
    border: 1px solid var(--el-border-color-lighter);
  }

  .wallpaper-presets {
    display: grid;
    gap: 10px;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
  }

  .wallpaper-preset {
    text-align: left;
    padding: 10px;
    border-radius: 12px;
    border: 1px solid var(--el-border-color);
    background: var(--el-bg-color);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .wallpaper-preset.is-selected {
    border-color: var(--el-color-primary);
    box-shadow: 0 0 0 1px var(--el-color-primary);
  }

  .wallpaper-preset-swatch {
    height: 56px;
    border-radius: 8px;
    background-size: cover;
    border: 1px solid var(--el-border-color-lighter);
  }

  .wallpaper-preset strong {
    font-size: 13px;
  }

  .wallpaper-preset small {
    font-size: 11.5px;
    color: var(--el-text-color-secondary);
  }

  .wallpaper-upload-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .wallpaper-upload-button {
    display: inline-block;
    padding: 8px 16px;
    border-radius: 8px;
    border: 1px solid var(--el-border-color);
    background: var(--el-bg-color);
    font-size: 13.5px;
    cursor: pointer;
    white-space: nowrap;
  }

  .wallpaper-upload-button input {
    display: none;
  }
</style>
