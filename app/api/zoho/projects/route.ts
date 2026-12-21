import { unstable_cache } from 'next/cache'
import { NextRequest, NextResponse } from 'next/server'
import { fetchAllZohoProjects, fetchProjects } from '@/lib/zoho/projectsClient'
import { getFirstInProgressDates } from '@/lib/onboarding/events'
import { ZOHO_PROJECTS_CACHE_SECONDS } from '@/lib/zoho/constants'
import { getCRMAccountsMap } from '@/lib/zoho/accountCache'
import { enrichProjectsWithClients } from '@/lib/onboarding/clientResolver'
import { normalizeOnboardingProjectOwner } from '@/lib/onboarding/constants'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const getProjectsData = unstable_cache(
  async (status: string) => fetchProjects({ status: status || undefined }),
  ['zoho-projects'],
  { revalidate: ZOHO_PROJECTS_CACHE_SECONDS, tags: ['zoho-projects'] }
)

const getAllProjectsData = unstable_cache(
  fetchAllZohoProjects,
  ['zoho-projects-with-archives'],
  { revalidate: ZOHO_PROJECTS_CACHE_SECONDS, tags: ['zoho-projects'] }
)

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl
    const status = searchParams.get('status') ?? ''
    const includeMetrics = !status && searchParams.get('view') === 'metrics'
    const [projects, crmAccounts, firstInProgressDates] = await Promise.all([
      includeMetrics ? getAllProjectsData() : getProjectsData(status),
      getCRMAccountsMap().catch(error => {
        console.warn(
          '[zoho/projects] CRM enrichment unavailable:',
          error instanceof Error ? error.message : String(error),
        )
        return new Map()
      }),
      includeMetrics ? getFirstInProgressDates() : null,
    ])
    // Normalize after the cached read as well as inside the Zoho mapper. This
    // prevents legacy cached payloads containing "W" or "Wilini" from leaking
    // into owner dropdowns or labels after a deployment.
    const normalizedProjects = projects.map(normalizeOnboardingProjectOwner)
    const enriched = enrichProjectsWithClients(normalizedProjects, crmAccounts)
    return NextResponse.json({
      projects: firstInProgressDates
        ? enriched.projects.map(project => ({ ...project, firstInProgressDate: firstInProgressDates.get(project.id) ?? null }))
        : enriched.projects,
      meta: { clientLinkage: enriched.meta },
    })
  } catch (err) {
    console.error('[zoho/projects] GET error:', err)
    return NextResponse.json(
      { error: 'Erreur lors de la récupération des projets Zoho' },
      { status: 500 },
    )
  }
}
