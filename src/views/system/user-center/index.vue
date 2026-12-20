<!-- 个人中心页面（真实数据，不再是 Art 演示页） -->
<template>
  <div class="w-full h-full p-0 bg-transparent border-none shadow-none">
    <ElAlert v-if="loadError" type="error" :title="loadError" show-icon class="mb-4" />
    <p v-else-if="loading" class="mt-10 text-center text-sm text-g-500">资料加载中…</p>
    <div v-else class="relative flex-b mt-2.5 max-md:block max-md:mt-1">
      <div class="w-112 mr-5 max-md:w-full max-md:mr-0">
        <div class="art-card-sm relative p-9 pb-6 overflow-hidden text-center">
          <div
            class="absolute top-0 left-0 w-full h-50 bg-gradient-to-br from-[#f6c9d8] via-[#e8c8f0] to-[#c9d8f6]"
            aria-hidden="true"
          />
          <div class="relative z-10 w-20 h-20 mt-30 mx-auto">
            <img
              v-if="avatarUrl"
              class="w-20 h-20 object-cover border-2 border-white rounded-full"
              :src="avatarUrl"
              alt="avatar"
              @error="avatarUrl = null"
            />
            <div
              v-else
              class="flex-cc w-20 h-20 border-2 border-white rounded-full bg-theme text-3xl text-white"
            >
              {{ avatarInitial }}
            </div>
            <button
              class="absolute bottom-0 right-0 flex-cc size-7 rounded-full bg-theme text-white c-p border-2 border-white"
              title="更换头像"
              @click="pickAvatar"
            >
              <ArtSvgIcon icon="ri:camera-line" class="text-base" />
            </button>
            <input
              ref="fileInputRef"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="hidden"
              @change="onAvatarFile"
            />
          </div>
          <h2 class="mt-5 text-xl font-normal">{{ profile.username || '—' }}</h2>
          <p class="mt-2 text-sm text-g-500">{{ roleLabel }}</p>

          <div class="w-75 mx-auto mt-7.5 text-left">
            <div class="mt-2.5">
              <ArtSvgIcon icon="ri:mail-line" class="text-g-700" />
              <span class="ml-2 text-sm">{{ profile.email || '—' }}</span>
            </div>
            <div class="mt-2.5">
              <ArtSvgIcon icon="ri:user-3-line" class="text-g-700" />
              <span class="ml-2 text-sm">{{ profile.displayName || '未设置显示名' }}</span>
            </div>
            <div class="mt-2.5">
              <ArtSvgIcon icon="ri:calendar-line" class="text-g-700" />
              <span class="ml-2 text-sm">加入于 {{ profile.joined || '—' }}</span>
            </div>
          </div>

          <p v-if="avatarMsg" class="mt-6 text-xs" :class="avatarMsgOk ? 'text-success' : 'text-danger'">
            {{ avatarMsg }}
          </p>
          <p v-if="uploading" class="mt-6 text-xs text-g-500">头像上传中…</p>
        </div>
      </div>
      <div class="flex-1 overflow-hidden max-md:w-full max-md:mt-3.5">
        <div class="art-card-sm">
          <h1 class="p-4 text-xl font-normal border-b border-g-300">基本设置</h1>

          <ElForm
            :model="form"
            class="box-border p-5"
            ref="ruleFormRef"
            :rules="rules"
            label-width="86px"
            label-position="top"
          >
            <ElFormItem label="用户名" prop="username">
              <ElInput v-model="form.username" disabled />
            </ElFormItem>

            <ElFormItem label="显示名" prop="displayName">
              <ElInput v-model="form.displayName" :disabled="!isEdit" placeholder="站内显示的名字" />
            </ElFormItem>

            <ElFormItem label="邮箱" prop="email">
              <ElInput v-model="form.email" disabled />
            </ElFormItem>

            <p class="mb-4 text-xs text-g-500">
              用户名与邮箱是登录账号，不在这里改；显示名保存后全站同步。
            </p>

            <div class="flex-c justify-end [&_.el-button]:!w-27.5">
              <ElButton type="primary" class="w-22.5" v-ripple :loading="saving" @click="edit">
                {{ isEdit ? '保存' : '编辑' }}
              </ElButton>
            </div>
            <p v-if="saveMsg" class="mt-3 text-right text-xs" :class="saveMsgOk ? 'text-success' : 'text-danger'">
              {{ saveMsg }}
            </p>
          </ElForm>
        </div>

        <div class="art-card-sm my-5">
          <h1 class="p-4 text-xl font-normal border-b border-g-300">密码与安全</h1>
          <div class="box-border p-5">
            <p class="text-sm text-g-600">
              登录密码、后台独立密码与二级 PIN 不在这里改，请前往「账户安全」页签处理。
            </p>
            <div class="flex-c justify-end mt-4">
              <ElButton type="primary" v-ripple @click="goSecurity">前往账户安全</ElButton>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useRouter } from 'vue-router'
  import { supabase } from '@/utils/supabase'
  import { resolveAvatarUrl } from '@/utils/avatar'
  import { logAdminAction } from '@/utils/overview'
  import { useUserStore } from '@/store/modules/user'
  import type { FormInstance, FormRules } from 'element-plus'

  defineOptions({ name: 'UserCenter' })

  const router = useRouter()
  const userStore = useUserStore()

  const loading = ref(true)
  const loadError = ref('')
  const uid = ref('')
  const avatarUrl = ref<string | null>(null)
  const avatarInitial = computed(() => (profile.username || '?').slice(0, 1).toUpperCase())
  const uploading = ref(false)
  const avatarMsg = ref('')
  const avatarMsgOk = ref(false)
  const fileInputRef = ref<HTMLInputElement>()

  const profile = reactive({
    username: '',
    displayName: '',
    email: '',
    role: '',
    joined: '',
    avatarPath: null as string | null
  })

  const roleLabel = computed(() => {
    if (profile.role === 'super_admin') return '超级管理员'
    if (profile.role === 'admin') return '管理员'
    return profile.role || '—'
  })

  const isEdit = ref(false)
  const saving = ref(false)
  const saveMsg = ref('')
  const saveMsgOk = ref(false)
  const ruleFormRef = ref<FormInstance>()

  /**
   * 基本设置表单（只读用户名 / 邮箱，可改显示名）
   */
  const form = reactive({
    username: '',
    displayName: '',
    email: ''
  })

  const rules = reactive<FormRules>({
    displayName: [
      { required: true, message: '请输入显示名', trigger: 'blur' },
      { min: 1, max: 50, message: '长度在 1 到 50 个字符', trigger: 'blur' }
    ]
  })

  onMounted(() => {
    void loadProfile()
  })

  /**
   * 读当前登录管理员的真实资料（Supabase 会话 + profiles 表）
   */
  async function loadProfile() {
    loading.value = true
    loadError.value = ''
    try {
      const {
        data: { user }
      } = await supabase.auth.getUser()
      if (!user) {
        loadError.value = '未登录，请重新登录。'
        return
      }
      uid.value = user.id
      const { data, error } = await supabase
        .from('profiles')
        .select('username, display_name, role, created_at, avatar_path')
        .eq('id', user.id)
        .maybeSingle()
      if (error) {
        loadError.value = `资料读取失败：${error.message}`
        return
      }
      profile.username = (data?.username as string) ?? ''
      profile.displayName = (data?.display_name as string) ?? ''
      profile.email = user.email ?? ''
      profile.role = (data?.role as string) ?? ''
      // profiles.joined 是布尔值（是否已入班），不是日期；入班日期取 created_at。
      const joinedRaw = (data?.created_at as string | null) ?? ''
      profile.joined = joinedRaw ? String(joinedRaw).slice(0, 10) : ''
      profile.avatarPath = (data?.avatar_path as string | null) ?? null
      form.username = profile.username
      form.displayName = profile.displayName
      form.email = profile.email
      avatarUrl.value = await resolveAvatarUrl(profile.avatarPath)
    } catch (e) {
      loadError.value = `资料读取失败：${e instanceof Error ? e.message : '未知错误'}`
    } finally {
      loading.value = false
    }
  }

  /**
   * 保存显示名（只改本人的 profiles 行）
   */
  const edit = async () => {
    if (!isEdit.value) {
      isEdit.value = true
      return
    }
    const valid = await ruleFormRef.value?.validate().catch(() => false)
    if (!valid) return
    saving.value = true
    saveMsg.value = ''
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: form.displayName.trim() })
      .eq('id', uid.value)
    saving.value = false
    if (error) {
      saveMsgOk.value = false
      saveMsg.value = `保存失败：${error.message}`
      return
    }
    profile.displayName = form.displayName.trim()
    saveMsgOk.value = true
    saveMsg.value = '已保存。'
    isEdit.value = false
    void logAdminAction('admin_update_own_profile', { display_name: profile.displayName })
  }

  const goSecurity = () => {
    void router.push('/admin/system/security')
  }

  function pickAvatar() {
    avatarMsg.value = ''
    fileInputRef.value?.click()
  }

  /**
   * 换头像（口径与主站 MyProfile 一致：avatars 桶 + profiles.avatar_path，
   * 只改本人；上传原图，不生成小图；成功后删旧头像文件）。
   */
  async function onAvatarFile(e: Event) {
    const input = e.target as HTMLInputElement
    const f = input.files?.[0]
    input.value = ''
    if (!f || !uid.value) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) {
      avatarMsgOk.value = false
      avatarMsg.value = '仅支持 JPG / PNG / WebP'
      return
    }
    if (f.size > 2 * 1024 * 1024) {
      avatarMsgOk.value = false
      avatarMsg.value = '图片不能超过 2MB'
      return
    }
    uploading.value = true
    avatarMsg.value = ''
    try {
      const ext = f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg'
      const path = `${uid.value}/${crypto.randomUUID()}.${ext}`
      const { error: upErr } = await supabase.storage
        .from('avatars')
        .upload(path, f, { contentType: f.type })
      if (upErr) {
        avatarMsgOk.value = false
        avatarMsg.value = `上传失败：${upErr.message}`
        return
      }
      const { error } = await supabase
        .from('profiles')
        .update({ avatar_path: path })
        .eq('id', uid.value)
      if (error) {
        await supabase.storage.from('avatars').remove([path])
        avatarMsgOk.value = false
        avatarMsg.value = `保存失败：${error.message}`
        return
      }
      const oldPath = profile.avatarPath
      profile.avatarPath = path
      avatarUrl.value = await resolveAvatarUrl(path)
      const current = userStore.getUserInfo
      userStore.setUserInfo({
        buttons: current.buttons ?? [],
        roles: current.roles ?? [],
        userId: current.userId ?? '',
        userName: current.userName ?? profile.username,
        email: current.email ?? profile.email,
        avatar: path
      })
      if (oldPath) await supabase.storage.from('avatars').remove([oldPath])
      avatarMsgOk.value = true
      avatarMsg.value = '头像已更新。'
      void logAdminAction('admin_update_own_avatar', { avatar_path: path })
    } finally {
      uploading.value = false
    }
  }
</script>
