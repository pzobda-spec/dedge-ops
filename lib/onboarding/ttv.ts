import type { OnboardingProject } from '@/lib/zoho/projectsClient'

export function getTtvSample(project: OnboardingProject) {
  const startDate = project.firstInProgressDate ?? project.startDate
  if (!startDate || !project.actualGoLiveDate) return null

  const liveTime = Date.parse(`${project.actualGoLiveDate}T00:00:00Z`)
  const days = (liveTime - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000
  if (!Number.isFinite(days) || days < 0) return null

  return { startDate, liveTime, days, usesFallback: !project.firstInProgressDate }
}

export function getTtvMedian(days: readonly number[]): number | null {
  if (days.length === 0) return null
  const sorted = [...days].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle]
}
