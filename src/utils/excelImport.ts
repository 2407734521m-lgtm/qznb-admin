import ExcelJS from 'exceljs'
import { supabase } from '@/utils/supabase'

/**
 * 工单 #55 第 8 批（473~480）全站通用 Excel 导入导出。
 * 后端契约：主站 qznb 仓迁移 supabase/migrations/20261220093000_excel_import.sql，
 * 详见 docs/excel-import.md。RPC 名与参数逐字按契约来，不自拟。
 * 模板生成 / 文件解析用 ExcelJS（MIT，4.4.0）；页面文案与
 * THIRD_PARTY_NOTICES.md 均已标明来源。
 */

export type ExcelImportKind = 'event_registration' | 'recruit_application'

export interface ExcelImportField {
  key: string
  header: string
  required: boolean
  format: string
  options: string[]
  max_length: number | null
  note: string
}

export interface ExcelImportSpec {
  kind: ExcelImportKind
  title: string
  fields: ExcelImportField[]
}

export interface ValidateRow {
  row_no: number
  ok: boolean
  errors: string[]
  reason_code: 'duplicate' | 'invalid' | null
  row: Record<string, string>
  resolved: Record<string, unknown>
}

export interface ValidateResult {
  kind: ExcelImportKind
  total: number
  valid: number
  invalid: number
  rows: ValidateRow[]
}

export interface ImportRow {
  row_no: number
  status: 'inserted' | 'skipped' | 'failed'
  errors: string[]
  reason_code: 'duplicate' | 'invalid' | null
  row: Record<string, string>
  inserted_id: string | null
}

export interface ImportResult {
  kind: ExcelImportKind
  dry_run: boolean
  total: number
  inserted: number
  skipped: number
  failed: number
  audit_log_id: number | null
  rows: ImportRow[]
}

export const EXCEL_IMPORT_MAX_ROWS = 500

export function excelImportErrorMessage(error: unknown): string {
  const code =
    error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : ''
  const message =
    error && typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : ''
  if (code === '42501')
    return '没有导入权限：活动导入仅管理员可用，招聘导入仅超级管理员可用；未完成二级 PIN 验证的管理员同样会被拦住，请重新登录验证后再试。'
  if (code === '22023') return '导入被后端拒绝：' + (message || '参数或业务校验失败（导入类型不明、行数超限、活动不存在或未选活动）。')
  return message || '导入失败，请稍后重试。'
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function dateSuffix(): string {
  return new Date().toISOString().slice(0, 10)
}

function sheetNameOf(title: string): string {
  return title.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || '导入模板'
}

function displayWidth(text: string): number {
  let width = 0
  for (const ch of text) width += ch.codePointAt(0)! > 0xff ? 2 : 1
  return width
}

/** 473：按 spec 生成带样式的 .xlsx 模板（表头、列宽、必填标色、下拉校验）。 */
export async function buildExcelImportTemplate(spec: ExcelImportSpec): Promise<void> {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Class Memory'
  const sheet = workbook.addWorksheet(sheetNameOf(spec.title))
  sheet.views = [{ state: 'frozen', ySplit: 1 }]

  const headerRow = sheet.addRow(spec.fields.map((f) => f.header))
  headerRow.height = 24
  spec.fields.forEach((field, index) => {
    const cell = headerRow.getCell(index + 1)
    const required = field.required
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: required ? 'FFFDE68A' : 'FFF1F5F9' }
    }
    cell.font = {
      bold: true,
      color: { argb: required ? 'FF7C2D12' : 'FF334155' },
      size: 12
    }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
    }
    const widthByContent = displayWidth(field.header) + 6
    const widthByLimit =
      field.max_length != null && field.max_length >= 2000 ? 42 : field.format === 'email' ? 30 : 20
    sheet.getColumn(index + 1).width = Math.min(42, Math.max(14, widthByContent, widthByLimit))
    if (field.options.length > 0) {
      const list = '"' + field.options.map((o) => String(o).replace(/"/g, '""')).join(',') + '"'
      for (let r = 2; r <= EXCEL_IMPORT_MAX_ROWS + 1; r++) {
        sheet.getCell(r, index + 1).dataValidation = {
          type: 'list',
          allowBlank: !field.required,
          formulae: [list],
          showErrorMessage: true,
          errorTitle: '请从下拉里选',
          error: `「${field.header}」只能填：${field.options.join('、')}`
        }
      }
    }
  })
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: spec.fields.length }
  }

  // 填写说明页：必填标色只在表头，说明页逐字段列清校验规则。
  const noteSheet = workbook.addWorksheet('填写说明')
  noteSheet.getColumn(1).width = 16
  noteSheet.getColumn(2).width = 10
  noteSheet.getColumn(3).width = 22
  noteSheet.getColumn(4).width = 60
  const titleRow = noteSheet.addRow([`${spec.title} · 填写说明`])
  titleRow.font = { bold: true, size: 13 }
  noteSheet.addRow(['第 1 行是表头请勿改动；数据从第 2 行开始填，最多 500 行。黄色表头为必填列。'])
  noteSheet.addRow(['模板由 ExcelJS（MIT 开源库）生成；字段清单与校验规则与后端导入 RPC 用同一份接口。'])
  noteSheet.addRow(['字段', '必填', '格式 / 长度', '说明'])
  spec.fields.forEach((f) => {
    const limit = f.max_length != null ? `最长 ${f.max_length} 字` : '长度不限'
    const options = f.options.length > 0 ? `；可选值：${f.options.join('、')}` : ''
    noteSheet.addRow([f.header, f.required ? '是' : '否', `${f.format}（${limit}）${options}`, f.note || '—'])
  })

  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${spec.title}模板-${dateSuffix()}.xlsx`
  )
}

/** 474：解析用户上传的 .xlsx，按 spec 表头把行拼成行对象（key 即 spec 字段 key）。 */
export async function parseExcelImportFile(file: File, spec: ExcelImportSpec): Promise<Record<string, string>[]> {
  const buffer = await file.arrayBuffer()
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(buffer)
  const sheet = workbook.worksheets[0]
  if (!sheet) throw new Error('这个文件里没有工作表，请用下载的模板填写后再传。')
  const headerRow = sheet.getRow(1)
  const columnOfKey = new Map<string, number>()
  headerRow.eachCell((cell, colNumber) => {
    const text = cellText(cell.value).trim()
    const field = spec.fields.find((f) => f.header === text)
    if (field && !columnOfKey.has(field.key)) columnOfKey.set(field.key, colNumber)
  })
  if (columnOfKey.size === 0)
    throw new Error('模板表头对不上：请用本页「下载模板」拿到的模板填写，表头不要改动。')
  const rows: Record<string, string>[] = []
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return
    const obj: Record<string, string> = {}
    let anyValue = false
    spec.fields.forEach((field) => {
      const col = columnOfKey.get(field.key)
      const value = col != null ? cellText(row.getCell(col).value).trim() : ''
      obj[field.key] = value
      if (value) anyValue = true
    })
    if (anyValue) rows.push(obj)
  })
  if (rows.length === 0) throw new Error('文件里没有可导入的数据行（第 2 行起填数据）。')
  if (rows.length > EXCEL_IMPORT_MAX_ROWS)
    throw new Error(`一次最多导入 ${EXCEL_IMPORT_MAX_ROWS} 行，本文件有 ${rows.length} 行，请拆成多个文件。`)
  return rows
}

function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'object') {
    if ('text' in value && typeof (value as { text: unknown }).text === 'string')
      return (value as { text: string }).text
    if ('result' in value) return cellText((value as { result: ExcelJS.CellValue }).result)
    return ''
  }
  return String(value)
}

/** 473/480：get_excel_import_spec(p_kind)。 */
export async function getExcelImportSpec(kind: ExcelImportKind): Promise<ExcelImportSpec> {
  const { data, error } = await supabase.rpc('get_excel_import_spec', { p_kind: kind })
  if (error) throw new Error(excelImportErrorMessage(error))
  return data as unknown as ExcelImportSpec
}

/** 474：validate_import_rows(p_kind, p_rows, p_event_id)。 */
export async function validateImportRows(
  kind: ExcelImportKind,
  rows: Record<string, string>[],
  eventId: number | null
): Promise<ValidateResult> {
  const { data, error } = await supabase.rpc('validate_import_rows', {
    p_kind: kind,
    p_rows: rows,
    p_event_id: eventId
  })
  if (error) throw new Error(excelImportErrorMessage(error))
  return data as unknown as ValidateResult
}

/** 475/476/477：import_event_registrations(p_event_id, p_rows, p_dry_run, p_source_name)。 */
export async function importEventRegistrations(
  eventId: number,
  rows: Record<string, string>[],
  dryRun: boolean,
  sourceName: string
): Promise<ImportResult> {
  const { data, error } = await supabase.rpc('import_event_registrations', {
    p_event_id: eventId,
    p_rows: rows,
    p_dry_run: dryRun,
    p_source_name: sourceName
  })
  if (error) throw new Error(excelImportErrorMessage(error))
  return data as unknown as ImportResult
}

/** 475/476/478：import_recruit_applications(p_rows, p_dry_run, p_source_name)。 */
export async function importRecruitApplications(
  rows: Record<string, string>[],
  dryRun: boolean,
  sourceName: string
): Promise<ImportResult> {
  const { data, error } = await supabase.rpc('import_recruit_applications', {
    p_rows: rows,
    p_dry_run: dryRun,
    p_source_name: sourceName
  })
  if (error) throw new Error(excelImportErrorMessage(error))
  return data as unknown as ImportResult
}

/** 479：失败明细导出 CSV（失败行带完整原始 row 与失败原因，不另建导出 RPC）。 */
export function exportFailedRowsCsv(
  spec: ExcelImportSpec,
  failed: Array<{ excelRow: number; errors: string[]; row: Record<string, string> }>,
  filenamePrefix: string
): void {
  const header = ['Excel 行号', '失败原因', ...spec.fields.map((f) => f.header)]
  const body = failed.map((f) => [
    String(f.excelRow),
    f.errors.join('；'),
    ...spec.fields.map((field) => f.row[field.key] ?? '')
  ])
  const csv =
    '\uFEFF' +
    [header, ...body]
      .map((row) => row.map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(','))
      .join('\r\n')
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `${filenamePrefix}-失败行-${dateSuffix()}.csv`)
}

/** 原始行摘要（校验/导入结果表里“内容”列用）。 */
export function summarizeImportRow(spec: ExcelImportSpec, row: Record<string, string>): string {
  return spec.fields
    .map((f) => ({ header: f.header, value: (row[f.key] ?? '').trim() }))
    .filter((c) => c.value)
    .map((c) => `${c.header}：${c.value}`)
    .join('；')
}
