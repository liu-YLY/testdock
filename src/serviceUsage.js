export function budgetWarning(usage) {
  if (!usage) return ''
  const pct = (100 * usage.used) / usage.limit
  if (pct >= 100) return '今日预算已用完，可切回本地模拟。'
  if (pct >= 95) return '已使用至少 95%，已暂停自动监听。请仅刷新必要的记录。'
  if (pct >= 85) return '已使用至少 85%，建议停止监听，改为手动刷新。'
  if (pct >= 70) return '已使用至少 70%，建议优先使用本地模拟。'
  return ''
}
