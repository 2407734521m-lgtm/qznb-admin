/**
 * 去 AI 味图表主题（第一批，2026-12-20）
 *
 * ECharts 的配色 / 网格线 / 数字格式集中在这里，useChart.ts 复用它，不要另起一套。
 * 来源：docs/deai-audit.md 第8节（g）。
 */

/** 主色粉紫（与 --deai-primary 同值，来源：config/index.ts systemMainColor 预设 #B48DF3） */
export const DEAI_CHART_PRIMARY = '#b48df3'
/** 轴标签 / 次要文字（与 --deai-text-secondary 同值） */
export const DEAI_CHART_AXIS_LABEL = '#7987a1'
/** 细网格线颜色（与 --deai-border-subtle 同值） */
export const DEAI_CHART_SPLIT_LINE = '#e6eaeb'
/** 提示框边框（与 --deai-border 同值） */
export const DEAI_CHART_TOOLTIP_BORDER = '#e6eaeb'
/** 提示框文字（与 --deai-text 同值） */
export const DEAI_CHART_TOOLTIP_TEXT = '#323251'

/**
 * 图表配色：主色粉紫单色 + 中性灰，禁用多彩。
 * 第一位是 Element Plus 主色浅色变体（运行时由 systemThemeColor 派生，现为粉紫系），
 * 其余为粉紫主色与中性灰阶；多系列时也只用这一组，不引入蓝 / 绿 / 橙。
 */
export function deaiChartColors(primaryLight1: string): string[] {
  return [primaryLight1, DEAI_CHART_PRIMARY, '#949eb7', '#7987a1', '#e6eaeb']
}

/** 数字千分位：1234 -> "1,234"；非数字原样返回 */
export function formatChartNumber(value: number | string): string {
  if (typeof value === 'string') {
    const n = Number(value)
    return Number.isFinite(n) ? n.toLocaleString('en-US') : value
  }
  return Number.isFinite(value) ? value.toLocaleString('en-US') : String(value)
}

/** ECharts tooltip valueFormatter：千分位，可选单位后缀（总览两图传 '人'） */
export function deaiTooltipValueFormatter(unit = '') {
  return (value: number | string): string => {
    const text = formatChartNumber(value)
    return unit ? `${text} ${unit}` : text
  }
}
