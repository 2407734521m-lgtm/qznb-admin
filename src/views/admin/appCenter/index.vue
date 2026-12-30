<template>
  <div class="admin-appcenter-page">
    <!-- 应用列表：多应用一览 + 四段式导航（口径与旧站 AdminAppCenter.tsx 一致） -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">应用列表</h3>
          <p class="text-xs text-g-500 mt-1">主站 App 与管理版 App 各走独立的版本号与强制更新策略，互不影响。</p>
        </div>
        <ElButton :loading="loading" @click="() => void load()">刷新</ElButton>
      </div>
      <div class="stat-grid">
        <div class="art-card deai-card stat-card" role="button" tabindex="0" @click="scrollToId('opsx-app-publish')" @keydown.enter="scrollToId('opsx-app-publish')">
          <div class="stat-value">{{ saved.app_version_name || '未设置' }}</div>
          <div class="stat-label">主站 App</div>
          <div class="stat-hint">序号 {{ saved.app_version_code || '0' }} · {{ saved.app_force_update === 'true' ? '强制更新开' : '强制更新关' }} · 点卡片去发布</div>
        </div>
        <div class="art-card deai-card stat-card" role="button" tabindex="0" @click="scrollToId('opsx-app-admin')" @keydown.enter="scrollToId('opsx-app-admin')">
          <div class="stat-value">{{ saved.admin_app_version_name || '未设置' }}</div>
          <div class="stat-label">管理版 App · 青春管理</div>
          <div class="stat-hint">序号 {{ saved.admin_app_version_code || '0' }} · {{ saved.admin_app_force_update === 'true' ? '强制更新开' : '强制更新关' }} · 点卡片去发布</div>
        </div>
      </div>
      <div class="chip-row">
        <ElButton size="small" @click="scrollToId('opsx-app-publish')">版本推送</ElButton>
        <ElButton size="small" @click="scrollToId('opsx-app-history')">发布历史</ElButton>
        <ElButton size="small" @click="scrollToId('opsx-app-rollback')">回滚</ElButton>
        <ElButton size="small" @click="scrollToId('opsx-app-ops')">软件公告与成员</ElButton>
      </div>
      <p class="text-xs text-g-500 mt-4">专属公告与网页版/移动端成员列表沿用本站现有结构，统一在本页下方（软件运营区）。</p>
    </div>

    <!-- 应用管理 · 线上状态 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <h3 class="text-base font-bold">应用管理 · 线上状态</h3>
        <ElButton size="small" :loading="loading" @click="() => void load()">刷新</ElButton>
      </div>
      <dl class="detail-list">
        <div class="detail-row"><span>线上最新版本</span><span><b>{{ saved.app_version_name || '（未设置）' }}</b>（序号 {{ saved.app_version_code || '0' }}）</span></div>
        <div class="detail-row"><span>强制更新</span><span>{{ saved.app_force_update === 'true' ? '开（所有旧版必须更新）' : '关' }}</span></div>
        <div class="detail-row"><span>最低可用序号</span><span>{{ saved.app_min_code && saved.app_min_code !== '0' ? `${saved.app_min_code}（低于它的版本打开就必须更新）` : '不限' }}</span></div>
        <div class="detail-row"><span>下载地址</span><span class="break-all">{{ savedUrl || '（未设置）' }}</span></div>
      </dl>
      <div class="toolbar">
        <ElButton size="small" :loading="reach === 'checking'" @click="() => void checkReach()">
          {{ reach === 'checking' ? '检测中…' : '检测下载地址' }}
        </ElButton>
        <span v-if="reach === 'ok'" class="text-xs" style="color: #178a68">能连上（粗略检测，不保证文件就是最新包）</span>
        <span v-if="reach === 'fail'" class="text-xs" style="color: var(--deai-danger)">连不上，请检查地址是否填错</span>
      </div>
    </div>

    <!-- 版本推送（主站） -->
    <div id="opsx-app-publish" class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">版本推送</h3>
      <p class="text-xs text-g-500 mt-1 mb-4">同学打开应用时，应用拿自己的序号和这里比：这里更大就弹更新框。填写完成后点击下方「确认发布移动端版本」，系统会保存并生成版本记录。</p>
      <div class="field">
        <label>最新版本号（如 1.1）</label>
        <ElInput v-model="vals.app_version_name" placeholder="1.1" />
      </div>
      <div class="field">
        <label>版本序号（整数，必须比上一版大，推送只认序号）</label>
        <ElInput v-model="vals.app_version_code" inputmode="numeric" placeholder="2" @input="vals.app_version_code = (vals.app_version_code || '').replace(/[^0-9]/g, '')" />
      </div>
      <div class="field">
        <label>安装包下载地址</label>
        <ElInput v-model="vals.app_apk_url" placeholder="https://qianzhi.pw/app/qingchun-dangan.apk" />
      </div>
      <div class="field">
        <label>更新说明（显示在更新框里，可多行）</label>
        <ElInput v-model="vals.app_update_notes" type="textarea" :rows="5" placeholder="比如：&#10;新增了……&#10;修复了……" />
      </div>
      <div class="field">
        <label>最低可用序号（低于它的应用打开就必须更新，填 0 表示不限）</label>
        <ElInput v-model="vals.app_min_code" inputmode="numeric" placeholder="0" @input="vals.app_min_code = (vals.app_min_code || '').replace(/[^0-9]/g, '')" />
      </div>
      <div class="toolbar">
        <span class="text-sm">强制更新（所有旧版都不能忽略）</span>
        <ElButton size="small" :type="draftForce ? 'primary' : 'default'" @click="() => void toggleForce('main')">
          {{ draftForce ? '开' : '关' }}
        </ElButton>
      </div>
    </div>

    <!-- 发布此版本 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">发布此版本</h3>
      <p class="text-xs text-g-500 mt-1 mb-4">版本号、序号、安装包地址、更新说明和强制更新配置会作为一次完整发布保存，并写入版本历史。发布后只向移动端软件成员推送。</p>
      <ElButton type="primary" :loading="releaseBusy" @click="() => void publishRelease()">
        {{ releaseBusy ? '发布中…' : '确认发布移动端版本' }}
      </ElButton>
    </div>

    <!-- 更新框预览 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">更新框预览</h3>
      <p class="text-xs text-g-500 mt-1 mb-4">按上面正在填的内容实时预览，同学在应用里看到的就是这样（旧版本号 1.0 为示意）。</p>
      <div class="update-preview">
        <div class="update-card">
          <div class="update-head">
            <span class="update-icon" aria-hidden="true"><ArtSvgIcon icon="ri:arrow-up-line" /></span>
            <span class="update-title">版本更新</span>
            <span v-if="!(draftForce || draftMin > 0)" class="update-close" aria-hidden="true">×</span>
          </div>
          <div class="update-ver">1.0 <ArtSvgIcon icon="ri:arrow-right-line" class="flow-icon" /> {{ (vals.app_version_name || '').trim() || '（未填）' }}</div>
          <div class="update-notes">{{ previewNotes }}</div>
          <div class="update-actions">
            <span class="update-btn-primary">更新</span>
            <span v-if="!(draftForce || draftMin > 0)" class="update-btn-ghost">忽略</span>
          </div>
          <p v-if="draftForce || draftMin > 0" class="update-force-tip">当前设置下是强制更新，框上没有忽略和关闭。</p>
        </div>
      </div>
    </div>

    <!-- 下载与分享 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">下载与分享</h3>
      <p class="text-xs text-g-500 mt-1 mb-4">把链接或二维码发到班群，同学点开/扫码就能装最新版；已经装了旧版的直接覆盖安装，不用卸载。</p>
      <div class="note-block break-all">{{ savedUrl || '（先在上面填写下载地址并发布版本）' }}</div>
      <div class="toolbar">
        <ElButton type="primary" size="small" @click="() => void copyUrl()">复制链接</ElButton>
        <img
          v-if="savedUrl"
          :src="`https://api.qrserver.com/v1/create-qr-code/?size=176x176&margin=8&data=${encodeURIComponent(savedUrl)}`"
          alt="应用下载二维码"
          title="点一下记一次二维码查看（软件点击统计）"
          width="176"
          height="176"
          class="qr-img"
          @click="() => logAppClick('main', 'qr_view', 'admin_app_center', { appVersionName: saved.app_version_name, appVersionCode: saved.app_version_code ? Number(saved.app_version_code) : undefined })"
        />
      </div>
      <p class="text-xs text-g-500 mt-4">注意：低于最低可用序号的旧版收不到推送，得靠这个链接/二维码手动装一次 {{ saved.app_version_name || '最新版' }}；装上新版后就能在上面收到推送了。</p>
    </div>

    <!-- 管理版应用 · 青春管理 -->
    <div id="opsx-app-admin" class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">管理版应用 · 青春管理</h3>
      <p class="text-xs text-g-500 mt-1 mb-4">管理版使用独立版本号、安装包、更新说明和强制更新策略，不会影响学生版。填写完毕后统一发布，系统会保存版本历史。</p>
      <dl class="detail-list">
        <div class="detail-row"><span>线上最新版本</span><span><b>{{ saved.admin_app_version_name || '（未设置）' }}</b>（序号 {{ saved.admin_app_version_code || '0' }}）</span></div>
        <div class="detail-row"><span>强制更新</span><span>{{ saved.admin_app_force_update === 'true' ? '开启' : '关闭' }}</span></div>
        <div class="detail-row"><span>下载地址</span><span class="break-all">{{ (saved.admin_app_apk_url || '').trim() || '（未设置）' }}</span></div>
      </dl>
      <div class="field">
        <label>最新版本号（如 1.1）</label>
        <ElInput v-model="vals.admin_app_version_name" placeholder="1.1" />
      </div>
      <div class="field">
        <label>版本序号（必须大于线上版本）</label>
        <ElInput v-model="vals.admin_app_version_code" inputmode="numeric" placeholder="2" @input="vals.admin_app_version_code = (vals.admin_app_version_code || '').replace(/[^0-9]/g, '')" />
      </div>
      <div class="field">
        <label>安装包下载地址（HTTPS）</label>
        <ElInput v-model="vals.admin_app_apk_url" placeholder="https://qianzhi.pw/app/qingchun-dangan-admin.apk" />
      </div>
      <div class="field">
        <label>更新说明（显示在管理版更新弹窗中）</label>
        <ElInput v-model="vals.admin_app_update_notes" type="textarea" :rows="4" placeholder="例如：&#10;修复后台问题&#10;优化更新体验" />
      </div>
      <div class="field">
        <label>最低可用序号（低于此序号必须更新，0 表示不限）</label>
        <ElInput v-model="vals.admin_app_min_code" inputmode="numeric" placeholder="0" @input="vals.admin_app_min_code = (vals.admin_app_min_code || '').replace(/[^0-9]/g, '')" />
      </div>
      <div class="toolbar">
        <span class="text-sm">强制更新（旧版不能忽略）</span>
        <ElButton size="small" :type="draftAdminForce ? 'primary' : 'default'" @click="() => void toggleForce('admin')">
          {{ draftAdminForce ? '开' : '关' }}
        </ElButton>
      </div>
      <ElButton type="primary" :loading="adminReleaseBusy" @click="() => void publishAdminRelease()">
        {{ adminReleaseBusy ? '发布中…' : '确认发布管理版' }}
      </ElButton>
      <p class="text-xs text-g-500 mt-4">发布会一次性保存版本号、序号、APK 地址、更新说明和强制更新策略，并写入独立版本历史。不会修改学生版配置。</p>
    </div>

    <!-- 主站发布历史 -->
    <div id="opsx-app-history" class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">主站发布历史</h3>
      <template v-if="appReleases.length">
        <div v-for="item in appReleases.slice(0, 10)" :key="item.id" class="history-row">
          <div class="flex-cb">
            <strong>{{ item.version_name }} · #{{ item.version_code }}</strong>
            <span class="text-xs text-g-500">{{ item.force_update ? '强制更新' : '普通更新' }}</span>
          </div>
          <div class="text-xs text-g-500">{{ fmtTime(item.published_at) }} · 最低序号 {{ item.min_code }}</div>
          <div class="text-xs text-g-500 break-all">{{ item.apk_url }}</div>
          <div v-if="item.update_notes" class="text-xs text-g-500 break-all whitespace-pre-wrap">{{ item.update_notes }}</div>
        </div>
      </template>
      <p v-else class="text-xs text-g-500 mt-2">暂无主站发布记录。首次发布后会自动显示在这里。</p>
    </div>

    <!-- 管理版发布历史 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">管理版发布历史</h3>
      <template v-if="adminReleases.length">
        <div v-for="item in adminReleases.slice(0, 10)" :key="item.id" class="history-row">
          <div class="flex-cb">
            <strong>{{ item.version_name }} · #{{ item.version_code }}</strong>
            <span class="text-xs text-g-500">{{ item.force_update ? '强制更新' : '普通更新' }}</span>
          </div>
          <div class="text-xs text-g-500">{{ fmtTime(item.published_at) }} · 最低序号 {{ item.min_code }}</div>
          <div class="text-xs text-g-500 break-all">{{ item.apk_url }}</div>
          <div v-if="item.update_notes" class="text-xs text-g-500 break-all whitespace-pre-wrap">{{ item.update_notes }}</div>
        </div>
      </template>
      <p v-else class="text-xs text-g-500 mt-2">暂无管理版发布记录。首次发布后会自动显示在这里。</p>
    </div>

    <!-- 回滚：用旧版内容填表再发布；序号不能改回旧值，只能发更高序号的新版 -->
    <div id="opsx-app-rollback" class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">回滚</h3>
      <p class="text-xs text-g-500 mt-1 mb-4">点“用此版本填表”，会把该版本的内容（版本号、安装包地址、更新说明、强制策略）填进上方发布表单，序号自动填为当前序号 +1；确认后点对应的「确认发布」即完成回滚。不会删除任何历史记录。</p>
      <h4 class="text-sm font-bold mb-2">主站 App</h4>
      <template v-if="appReleases.length > 1">
        <div v-for="item in appReleases.slice(1, 6)" :key="item.id" class="rollback-row">
          <div class="min-w-0">
            <div class="text-xs font-bold">{{ item.version_name }} · #{{ item.version_code }}</div>
            <div class="text-xs text-g-500">{{ fmtTime(item.published_at) }}</div>
          </div>
          <ElButton size="small" @click="prefillRollback(item, 'main')">用此版本填表</ElButton>
        </div>
      </template>
      <p v-else class="text-xs text-g-500">暂无可回滚的主站旧版（至少发布两版后这里才有上一版）。</p>
      <h4 class="text-sm font-bold mt-4 mb-2">管理版 App</h4>
      <template v-if="adminReleases.length > 1">
        <div v-for="item in adminReleases.slice(1, 6)" :key="item.id" class="rollback-row">
          <div class="min-w-0">
            <div class="text-xs font-bold">{{ item.version_name }} · #{{ item.version_code }}</div>
            <div class="text-xs text-g-500">{{ fmtTime(item.published_at) }}</div>
          </div>
          <ElButton size="small" @click="prefillRollback(item, 'admin')">用此版本填表</ElButton>
        </div>
      </template>
      <p v-else class="text-xs text-g-500">暂无可回滚的管理版旧版（至少发布两版后这里才有上一版）。</p>
    </div>

    <!-- 发新版的步骤 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">发新版的步骤</h3>
      <ol class="steps">
        <li>先把新版安装包放好（替换网站里的安装包文件，或拿到新的直链）。</li>
        <li>在「版本推送」里把版本号和版本序号一起改大，序号必须比现在的大。</li>
        <li>学生版和管理版分别使用各自的发布按钮，发布后会生成对应版本记录。</li>
        <li>想先自己验一遍：把序号临时再多加 1，打开自己的应用（装的得是旧一版）看弹不弹框；发布后立即生效并写入版本历史，序号改不回旧值，只能再发更高序号的版本。</li>
        <li>重要版本可以打开强制更新，或把最低可用序号设成新版序号，老版本就必须更了。</li>
      </ol>
    </div>

    <!-- 软件运营区：软件成员与平台（口径与旧站 AdminSoftwareOperations.tsx 一致） -->
    <div id="opsx-app-ops" class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">软件成员与平台</h3>
          <p class="text-xs text-g-500 mt-1">显示每位成员最近一次登录时使用的客户端类型。</p>
        </div>
        <ElButton size="small" :loading="opsLoading" @click="() => void load()">刷新</ElButton>
      </div>
      <div class="count-grid">
        <div class="count-box"><div class="text-xs" style="color: #178a68">移动端软件</div><strong class="count-num">{{ counts.mobile }}</strong></div>
        <div class="count-box"><div class="text-xs" style="color: #4567a9">网页版</div><strong class="count-num">{{ counts.web }}</strong></div>
        <div class="count-box"><div class="text-xs" style="color: #8b6b35">待识别</div><strong class="count-num">{{ counts.unknown }}</strong></div>
      </div>
      <div class="chip-row">
        <ElButton v-for="f in FILTERS" :key="f.value" size="small" :type="filter === f.value ? 'primary' : 'default'" @click="filter = f.value">{{ f.label }}</ElButton>
      </div>
      <!-- wo55-217 软件待更新成员清单：只展示、不改数据；与上方平台筛选无关，始终按全部软件成员统计 -->
      <div class="outdated-box">
        <div class="text-xs font-bold">待更新成员（低于最新版 #{{ latestVersionCode ?? '未统计' }}）· {{ latestVersionCode === null ? '未统计' : outdatedMembers.length + ' 位' }}</div>
        <p v-if="latestVersionCode === null" class="text-xs text-g-500 mt-1">暂无已发布版本记录，无法判断哪些成员待更新。</p>
        <p v-else-if="outdatedMembers.length === 0" class="text-xs text-g-500 mt-1">全部已上报版本的软件成员都已是最新版。</p>
        <div v-else class="mt-1">
          <div v-for="m in outdatedMembers" :key="m.id" class="text-xs text-g-500 outdated-row">
            {{ m.display_name || m.username }} · 当前 {{ m.app_version_name || '旧版 / 未上报' }} #{{ m.app_version_code }} <ArtSvgIcon icon="ri:arrow-right-line" class="flow-icon" /> 最新 #{{ latestVersionCode }}
          </div>
        </div>
      </div>
      <template v-if="visibleMembers.length">
        <div v-for="m in visibleMembers" :key="m.id" class="member-row">
          <div class="min-w-0 flex-1">
            <div class="text-sm font-bold break-all">{{ m.display_name || m.username }}</div>
            <div class="text-xs text-g-500">@{{ m.username }} · {{ m.device || '设备信息待采集' }}</div>
            <div class="text-xs text-g-500">最近活动：{{ fmtTime(m.presence_updated_at) }}</div>
            <div v-if="m.client_platform === 'mobile'" class="text-xs text-g-500">软件版本：{{ m.app_version_name || '旧版 / 未上报' }} · {{ m.app_version_code ?? '—' }}</div>
          </div>
          <ElTag :type="m.client_platform === 'mobile' ? 'success' : m.client_platform === 'web' ? 'info' : 'warning'" effect="plain">
            {{ platformName(m.client_platform) }}
          </ElTag>
        </div>
      </template>
      <p v-else-if="!opsLoading" class="text-xs text-g-500 mt-2">当前筛选下没有成员。</p>
    </div>

    <!-- 发布软件公告 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">发布软件公告</h3>
      <p class="text-xs text-g-500 mt-1 mb-4">公告只发送给最近使用移动端软件的正式成员；网页版用户不会收到这类软件专属公告。</p>
      <div class="field">
        <label>公告标题</label>
        <ElInput v-model="annTitle" :maxlength="100" placeholder="例如：移动端新版本已开放" />
      </div>
      <div class="field">
        <label>公告内容</label>
        <ElInput v-model="annBody" type="textarea" :rows="5" :maxlength="3000" placeholder="填写公告内容…" />
      </div>
      <div class="toolbar">
        <ElSwitch v-model="annPopup" active-text="弹窗提醒：开启" inactive-text="弹窗提醒：关闭（仅消息通知）" />
      </div>
      <div class="chip-row">
        <ElSelect v-model="annVisualStyle" size="small" style="width: 130px" placeholder="弹窗样式">
          <ElOption v-for="o in VISUAL_STYLE_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
        </ElSelect>
        <ElSelect v-model="annExpDays" size="small" style="width: 110px" placeholder="有效期">
          <ElOption v-for="o in EXP_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
        </ElSelect>
        <ElSelect v-model="annWhenMode" size="small" style="width: 110px" placeholder="发布时间">
          <ElOption v-for="o in WHEN_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
        </ElSelect>
      </div>
      <div v-if="annWhenMode === 'later'" class="field mt-4">
        <label>发布时间</label>
        <ElDatePicker v-model="annStartAt" type="datetime" placeholder="选择日期和时间" :disabled-date="disablePastDate" style="width: 260px" />
        <p class="text-xs text-g-500 mt-1">到点自动发出，不用守着。</p>
      </div>
      <div class="field">
        <label>图片 HTTPS 地址（可选）</label>
        <ElInput v-model="annImageUrl" :maxlength="1000" placeholder="https://…" />
      </div>
      <div class="field">
        <label>跳转站内路径（可选）</label>
        <ElInput v-model="annActionUrl" :maxlength="300" placeholder="/discover" />
      </div>
      <div v-if="annActionUrl.trim()" class="field">
        <label>跳转按钮文字</label>
        <ElInput v-model="annActionLabel" :maxlength="20" placeholder="查看详情" />
      </div>
      <div class="flex justify-end mt-4">
        <ElButton type="primary" :loading="annBusy" @click="() => void publishAnnouncement()">
          {{ annBusy ? '发布中…' : '发布给软件成员' }}
        </ElButton>
      </div>
    </div>

    <!-- 软件公告记录 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">软件公告记录</h3>
      <template v-if="announcements.length">
        <article v-for="item in announcements" :key="item.id" class="history-row">
          <div class="flex-cb">
            <strong class="text-sm">{{ item.title }}</strong>
            <span class="text-xs" :style="{ color: item.is_published ? '#178a68' : '#8a6470' }">{{ item.is_published ? '已发布' : '已撤下' }}</span>
          </div>
          <div class="text-xs text-g-500">{{ fmtTime(item.published_at || item.created_at) }} · {{ item.show_popup ? '弹窗公告' : '普通消息' }}<template v-if="item.visual_style"> · {{ VISUAL_STYLE_LABEL[item.visual_style] ?? item.visual_style }}</template><template v-if="item.starts_at"> · 定时 {{ fmtTime(item.starts_at) }}</template></div>
          <div v-if="item.image_url" class="text-xs text-g-500">含图片</div>
          <div v-if="item.action_url" class="text-xs text-g-500">跳转：{{ item.action_url }}</div>
          <p class="text-xs whitespace-pre-wrap break-all my-2" style="line-height: 1.7">{{ item.body }}</p>
          <ElButton size="small" :loading="annBusy" @click="() => void setAnnouncementStatus(item)">
            {{ item.is_published ? '撤下公告' : '重新发布' }}
          </ElButton>
          <ElButton size="small" type="danger" :loading="annBusy" @click="() => void deleteAnnouncement(item)">
            删除
          </ElButton>
        </article>
      </template>
      <p v-else class="text-xs text-g-500 mt-2">暂无软件公告。</p>
    </div>

    <!-- 软件版本发布历史（运营区完整列表） -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">软件版本发布历史</h3>
      <template v-if="appReleases.length">
        <div v-for="item in appReleases" :key="item.id" class="history-row">
          <div class="flex-cb">
            <strong class="text-sm">{{ item.version_name }} · #{{ item.version_code }}</strong>
            <span class="text-xs text-g-500">{{ fmtTime(item.published_at) }}</span>
          </div>
          <div class="text-xs text-g-500">{{ item.force_update ? '强制更新' : '普通更新' }} · 最低版本 {{ item.min_code }}</div>
          <div class="text-xs text-g-500 whitespace-pre-wrap">{{ item.update_notes || '无更新说明' }}</div>
        </div>
      </template>
      <p v-else class="text-xs text-g-500 mt-2">暂无通过新版发布操作生成的记录。</p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  /**
   * 应用管理：安卓 App 的版本推送独立成栏（原先在设置页里，现已移出）。
   * 功能：线上状态概览、版本推送六项设置、更新框实时预览、下载链接与二维码分享、
   * 发版步骤；下方软件运营区：专属公告与网页版/移动端成员列表。
   * 口径与旧站 AdminAppCenter.tsx + AdminSoftwareOperations.tsx（live main
   * 85c99c813719ff9499abe109ed041d01b9aae45b）一致：数据仍是 site_settings 的
   * app_* 键，应用端经 public_app_update() 读取，保存即生效；管理版
   * 「青春管理」另有一套 admin_app_* 键，经 public_admin_app_update() 读取，
   * 两边分开推送、互不影响。
   * 旧站的 setMsg 全局提示条在新后台没有对应基础设施，这里按新后台既有
   * 惯例（board / musicShared）改用 ElMessage 轻提示；校验文案与旧站一致。
   */

  const KEYS = [
    'app_version_name', 'app_version_code', 'app_apk_url', 'app_update_notes', 'app_force_update', 'app_min_code',
    'admin_app_version_name', 'admin_app_version_code', 'admin_app_apk_url', 'admin_app_update_notes', 'admin_app_force_update', 'admin_app_min_code'
  ]

  interface AppRelease {
    id: number
    version_name: string
    version_code: number
    apk_url: string
    update_notes: string
    force_update: boolean
    min_code: number
    published_at: string
  }

  interface ClientMember {
    id: string
    username: string
    display_name: string | null
    client_platform: 'mobile' | 'web' | 'unknown'
    device: string | null
    app_version_name: string | null
    app_version_code: number | null
    presence_updated_at: string | null
  }

  interface AppAnnouncement {
    id: number
    title: string
    body: string
    show_popup: boolean
    is_published: boolean
    published_at: string | null
    expires_at: string | null
    created_at: string
    // 以下 5 个字段由 DB 线给 admin_list_app_announcements() 加的新列；
    // 迁移落地前 RPC 不返回它们，全部按缺失处理。
    visual_style?: string | null
    image_url?: string | null
    action_url?: string | null
    action_label?: string | null
    starts_at?: string | null
  }

  type Filter = 'all' | 'mobile' | 'web' | 'unknown'

  const FILTERS = [
    { value: 'all', label: '全部' },
    { value: 'mobile', label: '移动端软件' },
    { value: 'web', label: '网页版' },
    { value: 'unknown', label: '待识别' }
  ] as const

  const VISUAL_STYLE_OPTIONS = [
    { value: 'standard', label: '标准样式' },
    { value: 'highlight', label: '重点提醒' },
    { value: 'compact', label: '紧凑样式' },
    { value: 'update', label: '版本更新' },
    { value: 'hero', label: '大图横幅' },
    { value: 'urgent', label: '紧急提醒' },
    { value: 'celebration', label: '庆祝' },
    { value: 'glass', label: '毛玻璃' }
  ]
  const VISUAL_STYLE_LABEL: Record<string, string> = {
    standard: '标准样式', highlight: '重点提醒', compact: '紧凑样式', update: '版本更新',
    hero: '大图横幅', urgent: '紧急提醒', celebration: '庆祝', glass: '毛玻璃'
  }
  const EXP_OPTIONS = [
    { value: '0', label: '不过期' },
    { value: '1', label: '1 天' },
    { value: '3', label: '3 天' },
    { value: '7', label: '7 天' }
  ]
  const WHEN_OPTIONS = [
    { value: 'now', label: '立即发布' },
    { value: 'later', label: '定时发布' }
  ]

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  function fmtTime(value?: string | null): string {
    if (!value) return '暂无记录'
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return '暂无记录'
    return d.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
  }

  function platformName(value: ClientMember['client_platform']): string {
    return value === 'mobile' ? '移动端软件' : value === 'web' ? '网页版' : '待识别'
  }

  // 定时发布不让选过去的时间（旧站 DateTimeField 的 min=nowLocalMin 同款约束）。
  function disablePastDate(d: Date): boolean {
    return d.getTime() < Date.now() - 60000
  }

  // 软件点击统计埋点：旧站 lib/appClicks.ts 的 logAppClick 原样搬入
  // （新后台没有这套工具函数）。只调 SECURITY DEFINER 的 log_app_click()，
  // 失败静默，绝不影响原功能。
  function logAppClick(
    app: 'main' | 'admin' | 'musicdl' | 'radio' | 'realworld' | 'music' | 'signature',
    event: 'entry_click' | 'download_click' | 'update_prompt_shown' | 'update_click' | 'update_ignored' | 'copy_link' | 'qr_view',
    source: string,
    extra?: { appVersionName?: string; appVersionCode?: number }
  ): void {
    try {
      const ua = navigator.userAgent
      const clientPlatform = /QianzhiMusicDL\//.test(ua) ? 'musicdl' : /QianzhiAdmin\//.test(ua) ? 'admin' : /QianzhiApp\//.test(ua) ? 'app' : 'web'
      const deviceLabel = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : 'Desktop'
      void (supabase as any).rpc('log_app_click', {
        p_app: app,
        p_event: event,
        p_source: source,
        p_app_version_name: extra?.appVersionName ?? null,
        p_app_version_code: extra?.appVersionCode ?? null,
        p_client_platform: clientPlatform,
        p_device_label: deviceLabel,
        p_user_agent: ua.slice(0, 500)
      }).then(({ error }: { error?: unknown }) => {
        if (error) console.debug('app click log failed', error)
      })
    } catch (error) {
      console.debug('app click log failed', error)
    }
  }

  const vals = reactive<Record<string, string>>({})
  const saved = reactive<Record<string, string>>({})
  const loading = ref(false)
  const opsLoading = ref(false)
  const reach = ref<'idle' | 'checking' | 'ok' | 'fail'>('idle')
  const releaseBusy = ref(false)
  const adminReleaseBusy = ref(false)
  const appReleases = ref<AppRelease[]>([])
  const adminReleases = ref<AppRelease[]>([])

  const members = ref<ClientMember[]>([])
  const announcements = ref<AppAnnouncement[]>([])
  const filter = ref<Filter>('all')
  const annTitle = ref('')
  const annBody = ref('')
  const annPopup = ref(true)
  const annVisualStyle = ref('standard')
  const annImageUrl = ref('')
  const annActionUrl = ref('')
  const annActionLabel = ref('查看详情')
  const annWhenMode = ref('now')
  const annStartAt = ref<Date | null>(null)
  const annExpDays = ref('0')
  const annBusy = ref(false)

  const draftForce = computed(() => vals.app_force_update === 'true')
  const draftAdminForce = computed(() => vals.admin_app_force_update === 'true')
  const draftMin = computed(() => Number(vals.app_min_code || 0) || 0)
  const previewNotes = computed(() => (vals.app_update_notes ?? '').trim() || '修复了一些问题，体验更流畅了。')
  const savedUrl = computed(() => (saved.app_apk_url ?? '').trim())

  const counts = computed(() => ({
    mobile: members.value.filter((item) => item.client_platform === 'mobile').length,
    web: members.value.filter((item) => item.client_platform === 'web').length,
    unknown: members.value.filter((item) => item.client_platform === 'unknown').length
  }))
  const visibleMembers = computed(() =>
    filter.value === 'all' ? members.value : members.value.filter((item) => item.client_platform === filter.value)
  )

  // wo55-217 软件待更新成员清单：软件成员 app_version_code 低于已发布版本
  // 最高 version_code 者单独成组并计数；只展示、不改数据。未上报版本号
  // （null）的成员无法比较，不计入；无版本记录时写「未统计」。
  const latestVersionCode = computed(() =>
    appReleases.value.length ? Math.max(...appReleases.value.map((r) => r.version_code)) : null
  )
  const outdatedMembers = computed(() =>
    latestVersionCode.value === null
      ? []
      : members.value.filter((item) =>
          item.client_platform === 'mobile'
          && item.app_version_code !== null
          && item.app_version_code < (latestVersionCode.value as number))
  )

  function scrollToId(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  async function load(): Promise<void> {
    loading.value = true
    opsLoading.value = true
    try {
      const { data, error } = await supabase.from('site_settings').select('key, value').in('key', KEYS)
      if (error) {
        ElMessage.error('应用设置读取失败：' + errMsg(error))
      } else {
        const o: Record<string, string> = {}
        ;(data ?? []).forEach((x: { key: string; value: string | null }) => { o[x.key] = x.value ?? '' })
        Object.keys(vals).forEach((k) => delete vals[k])
        Object.assign(vals, o)
        Object.keys(saved).forEach((k) => delete saved[k])
        Object.assign(saved, o)
      }
      const [adminHistory, mainHistory, memberResult, announcementResult] = await Promise.all([
        supabase.rpc('admin_list_admin_app_releases'),
        supabase.rpc('admin_list_app_releases'),
        supabase.rpc('admin_client_platform_members'),
        supabase.rpc('admin_list_app_announcements')
      ])
      if (!adminHistory.error) adminReleases.value = Array.isArray(adminHistory.data) ? (adminHistory.data as AppRelease[]) : []
      if (!mainHistory.error) appReleases.value = Array.isArray(mainHistory.data) ? (mainHistory.data as AppRelease[]) : []
      members.value = (memberResult.data ?? []) as ClientMember[]
      announcements.value = (announcementResult.data ?? []) as AppAnnouncement[]
      const errors = [memberResult.error, announcementResult.error].filter(Boolean)
      if (errors.length) ElMessage.error('软件管理数据读取失败：' + errors.map((e) => errMsg(e)).join('；'))
    } finally {
      loading.value = false
      opsLoading.value = false
    }
  }

  async function toggleForce(kind: 'main' | 'admin'): Promise<void> {
    const key = kind === 'main' ? 'app_force_update' : 'admin_app_force_update'
    const current = vals[key] === 'true'
    const next = current ? 'false' : 'true'
    if (next === 'true') {
      try {
        await ElMessageBox.confirm(
          kind === 'main'
            ? '开启强制更新后，所有旧版应用一打开就被更新框挡住，只能更新、不能忽略。确定开启？'
            : '开启强制更新后，所有旧版管理版一打开就会被更新框挡住，只能更新、不能忽略。确定开启？',
          '确认开启',
          { confirmButtonText: '确认开启', cancelButtonText: '取消', type: 'warning' }
        )
      } catch {
        return
      }
    }
    vals[key] = next
  }

  async function publishAdminRelease(): Promise<void> {
    const name = (vals.admin_app_version_name ?? '').trim()
    const codeText = (vals.admin_app_version_code ?? '').trim()
    const code = Number(codeText)
    const currentCode = Number(saved.admin_app_version_code || 0) || 0
    const url = (vals.admin_app_apk_url ?? '').trim()
    const notes = vals.admin_app_update_notes ?? ''
    const minCode = Number(vals.admin_app_min_code || 0) || 0
    if (!name || name.length > 40) { ElMessage.warning('请填写管理版 1～40 个字符的版本名称。'); return }
    if (!/^\d+$/.test(codeText) || !Number.isSafeInteger(code) || code <= currentCode) {
      ElMessage.warning('管理版新版本序号必须是大于当前版本的正整数。'); return
    }
    if (!/^https:\/\//i.test(url) || url.length > 1000) { ElMessage.warning('管理版安装包地址必须使用 HTTPS。'); return }
    if (!Number.isSafeInteger(minCode) || minCode < 0 || minCode > code) { ElMessage.warning('管理版最低可用序号必须在 0 到新版本序号之间。'); return }
    if (notes.length > 4000) { ElMessage.warning('管理版更新说明不能超过 4000 个字符。'); return }
    adminReleaseBusy.value = true
    try {
      const { error } = await (supabase as any).rpc('admin_publish_admin_app_release', {
        p_version_name: name,
        p_version_code: code,
        p_apk_url: url,
        p_notes: notes,
        p_force_update: vals.admin_app_force_update === 'true',
        p_min_code: minCode
      })
      if (error) throw error
      await logAdminAction('admin_app_release_publish', { version_name: name, version_code: code, force_update: vals.admin_app_force_update === 'true', min_code: minCode })
      ElMessage.success('已发布青春管理 ' + name + '，管理版下次启动或切回前台时会检查更新。')
      await load()
    } catch (error) {
      ElMessage.error('管理版发布失败：' + errMsg(error))
    } finally {
      adminReleaseBusy.value = false
    }
  }

  async function publishRelease(): Promise<void> {
    const name = (vals.app_version_name ?? '').trim()
    const codeText = (vals.app_version_code ?? '').trim()
    const code = Number(codeText)
    const currentCode = Number(saved.app_version_code || 0) || 0
    const url = (vals.app_apk_url ?? '').trim()
    const notes = vals.app_update_notes ?? ''
    const minCode = Number(vals.app_min_code || 0) || 0
    if (!name || name.length > 40) { ElMessage.warning('请填写 1～40 个字符的版本名称。'); return }
    if (!/^\d+$/.test(codeText) || !Number.isSafeInteger(code) || code <= currentCode) { ElMessage.warning('新版本序号必须是大于当前版本的正整数。'); return }
    if (!/^https:\/\//i.test(url) || url.length > 1000) { ElMessage.warning('安装包地址必须使用 HTTPS。'); return }
    if (!Number.isSafeInteger(minCode) || minCode < 0 || minCode > code) { ElMessage.warning('最低可用序号必须是 0 到新版本序号之间的整数。'); return }
    if (notes.length > 4000) { ElMessage.warning('更新说明不能超过 4000 个字符。'); return }
    releaseBusy.value = true
    try {
      const { error } = await (supabase as any).rpc('admin_publish_app_release', {
        p_version_name: name,
        p_version_code: code,
        p_apk_url: url,
        p_notes: notes,
        p_force_update: vals.app_force_update === 'true',
        p_min_code: minCode
      })
      if (error) throw error
      await logAdminAction('app_release_publish', { version_name: name, version_code: code, force_update: vals.app_force_update === 'true', min_code: minCode })
      ElMessage.success('已发布 ' + name + '，移动端软件成员下次打开或切回应用时会检查更新。')
      await load()
    } catch (error) {
      ElMessage.error('版本发布失败：' + errMsg(error))
    } finally {
      releaseBusy.value = false
    }
  }

  async function checkReach(): Promise<void> {
    const url = savedUrl.value
    if (!url) { ElMessage.warning('还没填下载地址。'); return }
    reach.value = 'checking'
    try {
      await fetch(url, { method: 'HEAD', mode: 'no-cors', cache: 'no-store' })
      reach.value = 'ok'
    } catch {
      reach.value = 'fail'
    }
  }

  async function copyUrl(): Promise<void> {
    const url = savedUrl.value
    if (!url) { ElMessage.warning('还没填下载地址。'); return }
    // 管理员复制一次下载链接记一次（软件点击统计）；扫码本身无法统计，
    // 只能记管理员点开二维码那一下，见上面二维码 onClick。
    logAppClick('main', 'copy_link', 'admin_app_center', {
      appVersionName: saved.app_version_name,
      appVersionCode: saved.app_version_code ? Number(saved.app_version_code) : undefined
    })
    try {
      await navigator.clipboard.writeText(url)
      ElMessage.success('下载链接已复制，去班群粘贴发送即可。')
    } catch {
      ElMessage.error('自动复制失败，链接在上面，长按就能复制。')
    }
  }

  // 回滚：本站没有“把序号改回旧值”的接口，回滚 = 用旧版内容（安装包地址、
  // 更新说明、强制策略）填好发布表单，序号自动取当前序号 +1，再走正常发布流程。
  function prefillRollback(release: AppRelease, kind: 'main' | 'admin'): void {
    const p = kind === 'main' ? 'app_' : 'admin_app_'
    const currentCode = Number(saved[p + 'version_code'] || 0) || 0
    vals[p + 'version_name'] = release.version_name
    vals[p + 'version_code'] = String(currentCode + 1)
    vals[p + 'apk_url'] = release.apk_url
    vals[p + 'update_notes'] = release.update_notes
    vals[p + 'force_update'] = String(release.force_update)
    vals[p + 'min_code'] = String(release.min_code)
    ElMessage.success(
      '已用 ' + release.version_name + '（#' + release.version_code + '）的内容填好'
      + (kind === 'main' ? '主站' : '管理版') + '发布表单，序号已自动填为 ' + (currentCode + 1)
      + '。确认无误后点对应的「确认发布」即可回滚到该版本内容。'
    )
    scrollToId(kind === 'main' ? 'opsx-app-publish' : 'opsx-app-admin')
  }

  async function publishAnnouncement(): Promise<void> {
    const cleanTitle = annTitle.value.trim()
    const cleanBody = annBody.value.trim()
    if (!cleanTitle || cleanTitle.length > 100) { ElMessage.warning('公告标题需要在 1～100 个字符之间。'); return }
    if (!cleanBody || cleanBody.length > 3000) { ElMessage.warning('公告内容需要在 1～3000 个字符之间。'); return }
    let startsAtIso: string | null = null
    if (annWhenMode.value === 'later') {
      if (!annStartAt.value) { ElMessage.warning('定时发布要先选发布时间。'); return }
      const at = new Date(annStartAt.value)
      if (Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) { ElMessage.warning('发布时间要晚于现在。'); return }
      startsAtIso = at.toISOString()
    }
    if (annImageUrl.value.trim() && !/^https:\/\//i.test(annImageUrl.value.trim())) { ElMessage.warning('图片地址必须使用 HTTPS。'); return }
    if (annActionUrl.value.trim() && (!annActionUrl.value.trim().startsWith('/') || annActionUrl.value.trim().startsWith('//'))) { ElMessage.warning('跳转地址只能填写站内路径，例如 /discover。'); return }
    const days = Number(annExpDays.value)
    // 有效期从发布时间起算：定时发布按预约时间往后数天，立即发布按现在往后数天。
    const baseTime = startsAtIso ? new Date(startsAtIso).getTime() : Date.now()
    const expiresAtIso = days > 0 ? new Date(baseTime + days * 864e5).toISOString() : undefined
    try {
      await ElMessageBox.confirm(
        '这条公告仅发给最近使用移动端软件的正式成员。当前识别到 ' + counts.value.mobile + ' 位'
        + (startsAtIso ? '，将于 ' + fmtTime(startsAtIso) + ' 定时发布' : '')
        + '，确认发布吗？',
        '确认发布',
        { confirmButtonText: '发布给软件成员', cancelButtonText: '取消' }
      )
    } catch {
      return
    }
    annBusy.value = true
    try {
      // 新参数（p_visual_style / p_image_url / p_action_url / p_action_label / p_starts_at）
      // 由 DB 线给 admin_create_app_announcement 加，全部可选；这里先把整包组装成变量
      // 再传（非字面量不触发多余属性检查），database.types.ts 重生成后无需改动这里。
      const args = {
        p_title: cleanTitle,
        p_body: cleanBody,
        p_show_popup: annPopup.value,
        p_expires_at: expiresAtIso,
        p_visual_style: annVisualStyle.value,
        p_image_url: annImageUrl.value.trim() || undefined,
        p_action_url: annActionUrl.value.trim() || undefined,
        p_action_label: annActionLabel.value.trim() || undefined,
        p_starts_at: startsAtIso ?? undefined
      }
      const { data, error } = await (supabase as any).rpc('admin_create_app_announcement', args)
      if (error) throw error
      const result = data && typeof data === 'object' && !Array.isArray(data)
        ? data as Record<string, unknown>
        : {}
      const recipientCount = typeof result.recipient_count === 'number' ? result.recipient_count : 0
      annTitle.value = ''
      annBody.value = ''
      annVisualStyle.value = 'standard'
      annImageUrl.value = ''
      annActionUrl.value = ''
      annActionLabel.value = '查看详情'
      annWhenMode.value = 'now'
      annStartAt.value = null
      annExpDays.value = '0'
      await load()
      await logAdminAction('app_announcement_create', { title: cleanTitle, recipient_count: recipientCount, starts_at: startsAtIso })
      ElMessage.success(startsAtIso
        ? '软件公告已预约，将于 ' + fmtTime(startsAtIso) + ' 发布。'
        : '软件公告已发布，已向 ' + recipientCount + ' 位软件成员发送站内消息。')
    } catch (error) {
      ElMessage.error('发布失败：' + errMsg(error))
    } finally {
      annBusy.value = false
    }
  }

  async function setAnnouncementStatus(item: AppAnnouncement): Promise<void> {
    const next = !item.is_published
    try {
      await ElMessageBox.confirm(
        next ? '重新发布这条软件公告？' : '撤下这条公告？撤下后软件端不再显示弹窗。',
        '确认',
        { confirmButtonText: next ? '重新发布' : '撤下公告', cancelButtonText: '取消', type: next ? undefined : 'warning' }
      )
    } catch {
      return
    }
    annBusy.value = true
    try {
      const { error } = await supabase.rpc('admin_set_app_announcement_status', {
        p_announcement_id: item.id,
        p_is_published: next
      })
      if (error) throw error
      await logAdminAction('app_announcement_status', { id: item.id, is_published: next })
      ElMessage.success(next ? '公告已重新发布。' : '公告已撤下。')
      await load()
    } catch (error) {
      ElMessage.error('公告状态更新失败：' + errMsg(error))
    } finally {
      annBusy.value = false
    }
  }

  /**
   * 2026-12-31 工单 #55 第 16 批回收站（wo55-549）：删公告进回收站。
   * 调 trash_delete_content('announcement', id)，公告进回收站、30 天内可在
   * 「回收站」页恢复；不是硬删。成员端无公告删除入口（后端 42501）。
   */
  async function deleteAnnouncement(item: AppAnnouncement): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `删除这条软件公告「${item.title}」？公告会进回收站，30 天内可在「回收站」页恢复；超过 30 天自动彻底删除。`,
        '确认删除公告',
        { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    annBusy.value = true
    try {
      const { error } = await supabase.rpc('trash_delete_content', {
        p_kind: 'announcement',
        p_original_id: String(item.id)
      })
      if (error) throw error
      await logAdminAction('app_announcement_delete', { id: item.id })
      ElMessage.success('公告已进回收站，30 天内可恢复。')
      await load()
    } catch (error) {
      ElMessage.error('公告删除失败：' + errMsg(error))
    } finally {
      annBusy.value = false
    }
  }

  onMounted(() => {
    void load()
  })
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--deai-space-2);
    margin-top: var(--deai-space-2);
  }

  @media (max-width: 700px) {
    .stat-grid {
      grid-template-columns: 1fr;
    }
  }

  .stat-card {
    padding: var(--deai-space-2);
    cursor: pointer;
  }

  .stat-value {
    font-size: 24px;
    font-weight: 800;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  .stat-label {
    font-size: 13px;
    font-weight: 700;
    margin-top: 4px;
  }

  .stat-hint {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    margin-top: 2px;
  }

  .chip-row {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    margin-top: var(--deai-space-2);
  }

  .field {
    margin-bottom: var(--deai-space-2);
  }

  .field label {
    display: block;
    font-size: 13px;
    font-weight: 600;
    margin-bottom: var(--deai-space-1);
  }

  .toolbar {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    margin-top: var(--deai-space-1);
  }

  .detail-list {
    margin: 0;
  }

  .detail-row {
    display: flex;
    justify-content: space-between;
    gap: var(--deai-space-2);
    padding: var(--deai-space-1) 0;
    font-size: 13px;
    border-bottom: 1px solid var(--deai-border-subtle);
  }

  .detail-row span:first-child {
    color: var(--el-text-color-secondary);
    flex-shrink: 0;
  }

  .detail-row span:last-child {
    text-align: right;
    overflow-wrap: anywhere;
  }

  .note-block {
    font-size: 13px;
    background: var(--el-fill-color-light);
    border: 1px solid var(--deai-border-subtle);
    border-radius: var(--deai-radius-card);
    padding: var(--deai-space-1) var(--deai-space-2);
  }

  .qr-img {
    border-radius: var(--deai-radius-card);
    border: 1px solid var(--deai-border-subtle);
    background: #fff;
    cursor: pointer;
  }

  .history-row {
    padding: var(--deai-space-1) 0;
    border-bottom: 1px solid var(--deai-border-subtle);
  }

  .history-row:last-child {
    border-bottom: none;
  }

  .rollback-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--deai-space-2);
    padding: var(--deai-space-1) 0;
    border-bottom: 1px solid var(--deai-border-subtle);
  }

  .steps {
    font-size: 13.5px;
    line-height: 1.9;
    margin: 0;
    padding-left: var(--deai-space-2);
  }

  .count-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--deai-space-1);
    margin-top: var(--deai-space-2);
  }

  .count-box {
    background: var(--el-fill-color-light);
    border: 1px solid var(--deai-border-subtle);
    border-radius: var(--deai-radius-card);
    padding: var(--deai-space-1);
  }

  .count-num {
    display: block;
    font-size: 21px;
    margin-top: 2px;
    font-variant-numeric: tabular-nums;
  }

  .outdated-box {
    margin-top: var(--deai-space-2);
    border: 1px solid var(--deai-border-subtle);
    border-radius: var(--deai-radius-card);
    padding: var(--deai-space-1);
    background: #fffbeb;
  }

  .outdated-row {
    padding: 4px 0;
    border-top: 1px solid #fef3c7;
  }

  .member-row {
    display: flex;
    align-items: center;
    gap: var(--deai-space-1);
    padding: var(--deai-space-1) 0;
    border-top: 1px solid var(--deai-border-subtle);
  }

  /* 更新框预览：按旧站内联样式一比一还原的手机更新弹窗示意 */
  .update-preview {
    max-width: 340px;
    margin: 0 auto;
    background: #eef1f6;
    border-radius: 22px;
    padding: var(--deai-space-2);
  }

  .update-card {
    background: #fff;
    border-radius: 20px;
    padding: var(--deai-space-2);
    box-shadow: 0 14px 34px rgba(10, 25, 50, 0.16);
    color: #1c2733;
  }

  .update-head {
    display: flex;
    align-items: center;
    gap: var(--deai-space-1);
  }

  .update-icon {
    width: 34px;
    height: 34px;
    border-radius: var(--deai-radius-card);
    display: grid;
    place-items: center;
    background: linear-gradient(140deg, #e8f1ff, #d3e4fd);
    color: #2456c8;
    font-weight: 800;
    font-size: 15px;
  }

  .update-title {
    font-size: 16px;
    font-weight: 700;
    flex: 1;
  }

  .update-close {
    color: #98a2b3;
    font-size: 20px;
    line-height: 1;
  }

  .update-ver {
    margin: var(--deai-space-1) 0;
    font-size: 12.5px;
    color: #7a8494;
  }

  .update-notes {
    background: #f4f6f9;
    border-radius: var(--deai-radius-card);
    padding: var(--deai-space-1) var(--deai-space-2);
    font-size: 12.5px;
    line-height: 1.7;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    max-height: 130px;
    overflow-y: auto;
  }

  .update-actions {
    display: flex;
    gap: var(--deai-space-1);
    margin-top: var(--deai-space-2);
  }

  .update-btn-primary {
    flex: 1;
    height: 42px;
    border-radius: 999px;
    background: linear-gradient(135deg, #de8f3e, #bf671f);
    color: #fff;
    font-size: 14.5px;
    font-weight: 650;
    display: grid;
    place-items: center;
  }

  .update-btn-ghost {
    flex: 1;
    height: 42px;
    border-radius: 999px;
    background: #fff;
    border: 1px solid var(--deai-border-subtle);
    color: #5d6575;
    font-size: 14.5px;
    display: grid;
    place-items: center;
  }

  .flow-icon {
    vertical-align: -2px;
  }

  .update-force-tip {
    font-size: 11.5px;
    color: var(--deai-danger);
    margin: var(--deai-space-1) 0 0;
  }
</style>
