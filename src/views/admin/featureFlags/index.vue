<template>
  <div class="admin-feature-flags-page">
    <AdminPageHeader title="功能开关中心" description="全站功能开放状态与维护提示 · 与设置页共用同一份开关定义，切换即写 site_settings 并记审计">
      <template #actions>
        <ElButton :loading="loading" @click="() => void load()">刷新</ElButton>
      </template>
    </AdminPageHeader>

    <p v-if="loadError" class="text-sm mb-4" style="color: var(--deai-danger)">读取失败：{{ loadError }}</p>

    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <h3 class="text-base font-bold">维护模式</h3>
        <ElButton type="primary" link size="small" @click="() => go('Settings')">去设置页管理维护</ElButton>
      </div>
      <p class="text-sm">
        当前：{{ maintenanceOn ? '维护中' : '正常开放' }} · 定时计划：{{ scheduleText }}
      </p>
      <p class="text-xs text-g-500 mt-2">维护开关与维护计划只在本页展示状态，编辑只在设置页做，不在这里重复造一个编辑器。</p>
    </div>

    <div class="art-card deai-card p-4">
      <h3 class="text-base font-bold mb-1">功能开关（12 个）</h3>
      <p class="text-xs text-g-500 mb-4">关闭即暂停对应功能的新提交或上传，历史内容不受影响；暂停前会二次确认，每次切换都记审计。</p>
      <div class="flag-list">
        <div v-for="flag in FEATURE_FLAGS" :key="flag.key" class="flag-item">
          <div class="flag-text">
            <p class="text-sm font-bold">{{ flag.label }}</p>
            <p class="text-xs text-g-500 mt-1">{{ flag.detail }}</p>
          </div>
          <ElSwitch
            :model-value="featureFlags[flag.key] !== false"
            :disabled="featureBusy === flag.key"
            :loading="featureBusy === flag.key"
            @change="(v: boolean) => void saveFeatureFlag(flag.key, v)"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { FEATURE_FLAGS, featureFlagDef, type FeatureFlagKey } from '@/utils/featureFlags'
  import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'

  /**
   * 功能开关中心（V2 新建，/admin/settings/featureFlags，仅超管）。
   * 复用设置页已有的能力，不新增后端：
   * - 开关定义：src/utils/featureFlags.ts 的 FEATURE_FLAGS（与设置页共用同一份）。
   * - 读状态：site_settings 的 feature_<key> 键（缺键视为开放），与设置页同款读法。
   * - 切换：site_settings upsert + 暂停前二次确认 + logAdminAction('feature_flag_changed')，
   *   与设置页 saveFeatureFlag 同款写法；失败时开关恢复原值，不谎报成功。
   * - 维护模式与维护计划只展示状态并链接回设置页，不重复造编辑器。
   */

  const router = useRouter()
  const loading = ref(false)
  const loadError = ref('')
  const featureFlags = ref<Record<string, boolean>>({})
  const featureBusy = ref<string | null>(null)
  const maintenanceOn = ref(false)
  const scheduleText = ref('未设置')

  function go(routeName: string): void {
    void router.push({ name: routeName })
  }

  function errText(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  async function load(): Promise<void> {
    loading.value = true
    loadError.value = ''
    const { data, error } = await supabase.from('site_settings').select('key, value')
    loading.value = false
    if (error) {
      loadError.value = '设置读取失败：' + errText(error)
      return
    }
    const o: Record<string, string> = {}
    ;(data ?? []).forEach((x: { key: string; value: string }) => {
      o[x.key] = x.value
    })
    featureFlags.value = Object.fromEntries(
      FEATURE_FLAGS.map(({ key }) => [key, o['feature_' + key] !== 'false'])
    )
    maintenanceOn.value = o.maintenance === 'true'
    try {
      const schedule = JSON.parse(o.maintenance_schedule || '{}') as {
        start_at?: string
        end_at?: string
        enabled?: boolean
      }
      if (schedule.enabled && schedule.start_at && schedule.end_at) {
        scheduleText.value = `已启用：${new Date(schedule.start_at).toLocaleString()} 至 ${new Date(schedule.end_at).toLocaleString()}`
      } else {
        scheduleText.value = '未启用'
      }
    } catch {
      scheduleText.value = '未设置'
    }
  }

  async function saveFeatureFlag(key: FeatureFlagKey, enabled: boolean): Promise<void> {
    const feature = featureFlagDef(key)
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
        ElMessage.error('功能开关保存失败：' + errText(error))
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
      ElMessage.error('功能开关保存失败：' + errText(e))
    } finally {
      featureBusy.value = null
    }
  }

  onMounted(() => void load())
</script>

<style scoped>
  .admin-feature-flags-page {
    min-width: 0;
  }

  .flag-list {
    display: flex;
    flex-direction: column;
  }

  .flag-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--deai-space-2);
    padding: var(--deai-space-2) 0;
    border-bottom: 1px solid var(--deai-border-subtle);
  }

  .flag-item:last-child {
    border-bottom: none;
  }

  .flag-text {
    min-width: 0;
  }
</style>
