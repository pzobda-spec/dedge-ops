import type { OnboardingProject } from '@/lib/zoho/projectsClient'
import { getTtvMedian, getTtvSample } from './ttv'

export interface OnboardingOverviewMetrics {
  active: number
  inProgress: number
  pending: number
  blocked: number
  standby: number
  starts: number
  goLives: number
  averageTtvDays: number | null
  medianTtvDays: number | null
  ttvSamples: number
  ttvFallbackSamples: number
  ttvExcludedOverSixMonths: number
}

/** Current Zoho statuses, plus a go-live cohort based on the Zoho Live date field. */
export function getOnboardingOverviewMetrics(
  projects: readonly OnboardingProject[],
  month: string,
): OnboardingOverviewMetrics {
  const metrics: OnboardingOverviewMetrics = {
    active: 0,
    inProgress: 0,
    pending: 0,
    blocked: 0,
    standby: 0,
    starts: 0,
    goLives: 0,
    averageTtvDays: null,
    medianTtvDays: null,
    ttvSamples: 0,
    ttvFallbackSamples: 0,
    ttvExcludedOverSixMonths: 0,
  }
  let ttvTotalDays = 0
  const ttvDays: number[] = []

  for (const project of projects) {
    switch (project.status) {
      case 'in_progress': metrics.inProgress += 1; metrics.active += 1; break
      case 'pending_client': metrics.pending += 1; metrics.active += 1; break
      case 'blocked': metrics.blocked += 1; break
      case 'standby': metrics.standby += 1; break
    }

    if (project.startDate?.startsWith(`${month}-`)) metrics.starts += 1

    if (!project.actualGoLiveDate?.startsWith(`${month}-`)) continue
    metrics.goLives += 1

    const sample = getTtvSample(project)
    if (!sample) continue
    const [year, monthNumber, day] = sample.startDate.split('-').map(Number)
    const lastDayOfCutoffMonth = new Date(Date.UTC(year, monthNumber + 6, 0)).getUTCDate()
    const sixMonthCutoff = Date.UTC(year, monthNumber + 5, Math.min(day, lastDayOfCutoffMonth))
    if (sample.liveTime > sixMonthCutoff) {
      metrics.ttvExcludedOverSixMonths += 1
      continue
    }
    ttvTotalDays += sample.days
    ttvDays.push(sample.days)
    metrics.ttvSamples += 1
    if (sample.usesFallback) metrics.ttvFallbackSamples += 1
  }

  if (metrics.ttvSamples > 0) metrics.averageTtvDays = ttvTotalDays / metrics.ttvSamples
  metrics.medianTtvDays = getTtvMedian(ttvDays)
  return metrics
}
