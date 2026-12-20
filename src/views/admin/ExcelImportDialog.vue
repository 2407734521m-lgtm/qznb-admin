<!-- 工单 #55 第 8 批（473~480）通用 Excel 导入弹窗：活动报名 / 招聘申请共用。
  流程（复用成员导入 081 同款）：下载模板 → 选 .xlsx → 干跑校验 → 逐行结果 →
  切“正式导入”二次确认 → 写库并展示汇总（inserted / skipped / failed + 审计 id）。
  模板生成 / 文件解析用 ExcelJS（MIT 开源库）；字段清单与校验规则从
  get_excel_import_spec 拿，与导入 RPC 用同一份接口。 -->
<template>
  <ElDialog
    :model-value="modelValue"
    :title="dialogTitle"
    width="720px"
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <p v-if="eventTitle" class="text-sm text-g-500" style="margin: -4px 0 10px">导入到：{{ eventTitle }}</p>
    <p class="text-xs text-g-500" style="margin: 0 0 12px">
      模板与文件解析使用 ExcelJS（MIT 开源库）；字段清单与校验规则从后端接口实时取，与导入校验用同一份。
    </p>

    <div v-if="specError" class="err-text">{{ specError }}</div>
    <div v-else-if="spec" class="toolbar" style="margin-bottom: 10px">
      <ElButton size="small" :loading="templateBusy" @click="() => void downloadTemplate()">下载模板</ElButton>
      <ElButton size="small" type="primary" :loading="parsing" @click="triggerFile">选择 .xlsx 文件</ElButton>
      <input ref="fileInputRef" type="file" accept=".xlsx" style="display: none" @change="onFileChange" />
      <span class="text-xs text-g-500">
        {{ spec.fields.map((f) => f.header + (f.required ? '（必填）' : '')).join('、') }}；最多 500 行。
      </span>
    </div>
    <p v-else class="text-sm text-g-500">正在读取导入字段…</p>

    <p v-if="fileError" class="err-text">{{ fileError }}</p>

    <!-- 475 干跑开关：复用成员导入 081 的两段式切换，默认干跑 -->
    <div v-if="validation" class="result-block">
      <div class="flex-cb">
        <strong style="font-size: 13px">
          校验结果：{{ validation.fileName }} · 共 {{ validation.total }} 行 · 通过 {{ validation.valid }} 行 · 失败
          {{ validation.invalid }} 行
        </strong>
        <ElButton size="small" @click="clearResults">清除校验结果</ElButton>
      </div>
      <div class="toolbar mt-3">
        <ElButton :type="importMode === 'dry' ? 'primary' : 'default'" size="small" @click="importMode = 'dry'">
          干跑校验
        </ElButton>
        <ElButton :type="importMode === 'real' ? 'primary' : 'default'" size="small" @click="importMode = 'real'">
          正式导入
        </ElButton>
        <span class="text-xs text-g-500">
          {{
            importMode === 'dry'
              ? '干跑校验模式：只校验预览，不写入任何数据。'
              : '正式导入模式：通过的行会写入数据库，重复的行跳过，失败的行不中断整批。'
          }}
        </span>
      </div>
      <ElTable :data="validation.rows" size="small" stripe max-height="320" style="margin-top: 8px">
        <ElTableColumn label="Excel 行" width="90">
          <template #default="{ row }">{{ row.row_no + 1 }}</template>
        </ElTableColumn>
        <ElTableColumn label="结果" width="80">
          <template #default="{ row }">
            <ElTag :type="row.ok ? 'success' : 'danger'">{{ row.ok ? '通过' : '失败' }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="失败原因" min-width="160">
          <template #default="{ row }">{{ row.ok ? '—' : row.errors.join('；') }}</template>
        </ElTableColumn>
        <ElTableColumn label="内容" min-width="200">
          <template #default="{ row }">{{ summarizeImportRow(spec!, row.row) || '—' }}</template>
        </ElTableColumn>
      </ElTable>
      <div class="toolbar mt-3">
        <ElButton
          v-if="importMode === 'real' && validation.valid > 0"
          size="small"
          type="primary"
          :loading="importing"
          @click="() => void runFormalImport()"
        >
          {{ importing ? '正在导入…' : `开始正式导入（${validation.valid} 行）` }}
        </ElButton>
        <ElButton
          v-if="validation.invalid > 0"
          size="small"
          :disabled="!spec"
          @click="() => void exportValidationFailed()"
        >
          导出失败行 CSV（{{ validation.invalid }} 行）
        </ElButton>
      </div>
    </div>

    <!-- 476 正式导入汇总 -->
    <div v-if="importRun" class="result-block">
      <strong style="font-size: 13px">
        正式导入结果：{{ importRun.fileName }} · 已导入 {{ importRun.inserted }} 行 · 跳过 {{ importRun.skipped }} 行 ·
        失败 {{ importRun.failed }} 行
        <template v-if="importRun.audit_log_id != null"> · 审计记录 #{{ importRun.audit_log_id }}</template>
      </strong>
      <ElTable :data="importRun.rows" size="small" stripe max-height="320" style="margin-top: 8px">
        <ElTableColumn label="Excel 行" width="90">
          <template #default="{ row }">{{ row.row_no + 1 }}</template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="90">
          <template #default="{ row }">
            <ElTag :type="row.status === 'inserted' ? 'success' : row.status === 'skipped' ? 'warning' : 'danger'">
              {{ row.status === 'inserted' ? '已导入' : row.status === 'skipped' ? '已跳过' : '失败' }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="原因" min-width="160">
          <template #default="{ row }">{{ row.errors.length ? row.errors.join('；') : '—' }}</template>
        </ElTableColumn>
        <ElTableColumn label="内容" min-width="200">
          <template #default="{ row }">{{ summarizeImportRow(spec!, row.row) || '—' }}</template>
        </ElTableColumn>
      </ElTable>
      <div class="toolbar mt-3">
        <ElButton v-if="importRun.failed > 0" size="small" @click="() => void exportImportFailed()">
          导出失败行 CSV（{{ importRun.failed }} 行）
        </ElButton>
        <ElButton size="small" @click="() => void closeAfterImport()">关闭</ElButton>
      </div>
    </div>
  </ElDialog>
</template>

<script setup lang="ts">
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    buildExcelImportTemplate,
    exportFailedRowsCsv,
    getExcelImportSpec,
    importEventRegistrations,
    importRecruitApplications,
    parseExcelImportFile,
    summarizeImportRow,
    validateImportRows,
    type ExcelImportKind,
    type ExcelImportSpec,
    type ImportResult,
    type ValidateResult
  } from '@/utils/excelImport'

  const props = defineProps<{
    modelValue: boolean
    kind: ExcelImportKind
    eventId: number | null
    eventTitle: string
  }>()
  const emit = defineEmits<{
    'update:modelValue': [value: boolean]
    imported: []
  }>()

  interface ValidationState extends ValidateResult {
    fileName: string
  }
  interface ImportRunState extends ImportResult {
    fileName: string
  }

  const spec = ref<ExcelImportSpec | null>(null)
  const specError = ref('')
  const templateBusy = ref(false)
  const parsing = ref(false)
  const fileError = ref('')
  const fileInputRef = ref<HTMLInputElement | null>(null)
  const parsedRows = ref<Record<string, string>[]>([])
  const sourceName = ref('')
  const validation = ref<ValidationState | null>(null)
  const importMode = ref<'dry' | 'real'>('dry')
  const importing = ref(false)
  const importRun = ref<ImportRunState | null>(null)

  const dialogTitle = computed<string>(() =>
    spec.value ? spec.value.title : props.kind === 'event_registration' ? '活动报名导入' : '招聘申请导入'
  )

  async function loadSpec() {
    spec.value = null
    specError.value = ''
    try {
      spec.value = await getExcelImportSpec(props.kind)
    } catch (e) {
      specError.value = e instanceof Error ? e.message : '读取导入字段失败。'
    }
  }

  function reset() {
    specError.value = ''
    fileError.value = ''
    parsedRows.value = []
    sourceName.value = ''
    validation.value = null
    importMode.value = 'dry'
    importRun.value = null
    importing.value = false
  }

  watch(
    () => props.modelValue,
    (open) => {
      if (!open) return
      reset()
      void loadSpec()
    }
  )

  async function downloadTemplate() {
    if (!spec.value || templateBusy.value) return
    templateBusy.value = true
    try {
      await buildExcelImportTemplate(spec.value)
      ElMessage.success('模板已下载：黄色表头为必填列，数据从第 2 行开始填。')
    } catch (e) {
      ElMessage.error(e instanceof Error ? e.message : '模板生成失败。')
    } finally {
      templateBusy.value = false
    }
  }

  function triggerFile() {
    if (!spec.value) return
    fileInputRef.value?.click()
  }

  async function onFileChange(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0]
    ;(e.target as HTMLInputElement).value = ''
    if (!file || !spec.value) return
    fileError.value = ''
    validation.value = null
    importRun.value = null
    parsing.value = true
    try {
      const rows = await parseExcelImportFile(file, spec.value)
      parsedRows.value = rows
      sourceName.value = file.name
      const result = await validateImportRows(props.kind, rows, props.eventId)
      validation.value = { ...result, fileName: file.name }
      ElMessage.success(`校验完成：共 ${result.total} 行，通过 ${result.valid} 行，失败 ${result.invalid} 行。`)
    } catch (err) {
      fileError.value = err instanceof Error ? err.message : '文件解析或校验失败。'
    } finally {
      parsing.value = false
    }
  }

  function clearResults() {
    validation.value = null
    importRun.value = null
    parsedRows.value = []
    sourceName.value = ''
  }

  async function confirmIt(message: string, danger = false, confirmText = '确认'): Promise<boolean> {
    try {
      await ElMessageBox.confirm(message, '确认操作', {
        confirmButtonText: confirmText,
        cancelButtonText: '取消',
        type: danger ? 'warning' : 'info'
      })
      return true
    } catch {
      return false
    }
  }

  async function runFormalImport() {
    if (!validation.value || validation.value.valid === 0 || importing.value) return
    const target =
      props.kind === 'event_registration' ? `活动「${props.eventTitle || '当前活动'}」` : '招聘申请'
    if (
      !(await confirmIt(
        `正式导入将把校验通过的 ${validation.value.valid} 行写入${target}；重复的行跳过，失败的行不中断整批。确认开始导入吗？`,
        true,
        '确认正式导入'
      ))
    )
      return
    importing.value = true
    try {
      const result =
        props.kind === 'event_registration'
          ? await importEventRegistrations(props.eventId ?? 0, parsedRows.value, false, sourceName.value)
          : await importRecruitApplications(parsedRows.value, false, sourceName.value)
      importRun.value = { ...result, fileName: sourceName.value }
      ElMessage.success(
        `正式导入完成：已导入 ${result.inserted} 行，跳过 ${result.skipped} 行，失败 ${result.failed} 行。`
      )
      emit('imported')
    } catch (err) {
      ElMessage.error(err instanceof Error ? err.message : '正式导入失败。')
    } finally {
      importing.value = false
    }
  }

  function exportValidationFailed() {
    if (!spec.value || !validation.value) return
    exportFailedRowsCsv(
      spec.value,
      validation.value.rows
        .filter((r) => !r.ok)
        .map((r) => ({ excelRow: r.row_no + 1, errors: r.errors, row: r.row })),
      props.kind === 'event_registration' ? '活动报名导入' : '招聘申请导入'
    )
  }

  function exportImportFailed() {
    if (!spec.value || !importRun.value) return
    exportFailedRowsCsv(
      spec.value,
      importRun.value.rows
        .filter((r) => r.status === 'failed')
        .map((r) => ({ excelRow: r.row_no + 1, errors: r.errors, row: r.row })),
      props.kind === 'event_registration' ? '活动报名导入' : '招聘申请导入'
    )
  }

  function closeAfterImport() {
    emit('update:modelValue', false)
  }
</script>

<style scoped>
  .toolbar {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    align-items: center;
  }

  .result-block {
    border: 1px solid var(--el-border-color);
    border-radius: 10px;
    padding: 10px;
    margin-top: 10px;
    background: var(--el-bg-color);
  }

  .err-text {
    font-size: 12px;
    color: #b0404f;
    margin: 4px 0 8px;
  }
</style>
